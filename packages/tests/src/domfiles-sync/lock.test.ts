import { spawnSync } from 'node:child_process';
import {
	appendFile,
	chmod,
	cp,
	lstat,
	mkdir,
	mkdtempDisposable,
	readdir,
	readFile,
	readlink,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { expect, test, vi } from 'vite-plus/test';
import {
	createFixture,
	createUpstreamFixture,
	GIT_ENV,
	listChildProcesses,
	LOCK_TEST_TIMEOUT,
	LOCK_WAITING_MESSAGE,
	omitSignalNotices,
	readLog,
	readSyncHolder,
	runCommand,
	runGit,
	stageEvents,
	startCommand,
	waitForLine,
	waitForOutput,
	writeExecutable,
} from './fixtures.ts';

// Log every `brew` command as the fixture normally does. When `BREW_GATE` names
// a log, pause the first call until `BREW_RELEASE` exists.
const BREW_GATE_STUB = `#!/bin/sh
printf 'brew %s\\n' "$*" >> "$COMMAND_LOG"

if [ -n "\${BREW_GATE-}" ] && [ ! -e "$BREW_GATE.done" ]; then
  : > "$BREW_GATE.done"
  printf 'gate\\n' >> "$BREW_GATE"

  until [ -e "$BREW_RELEASE" ]; do
    command -p sleep 0.05
  done
fi
`;

const FAILABLE_PS_STUB = `#!/bin/sh
if [ -e "$PS_FAILURE" ]; then
  printf 'failed\\n' >> "$PS_LOG"
  exit 1
fi

PATH="\${PATH#*:}" exec ps "$@"
`;

// Count the checkout’s commit lookups in `LOOKUP_LOG` and fail lookup number
// `FAILING_LOOKUP`. Answer the other lookups as `FIXTURE_GIT_STUB` would.
const FAILING_LOOKUP_GIT_STUB = `#!/bin/sh
printf 'git %s\\n' "$*" >> "$COMMAND_LOG"

case "$*" in
  *' rev-parse HEAD')
    printf 'lookup\\n' >> "$LOOKUP_LOG"

    if [ "$(($(wc -l < "$LOOKUP_LOG")))" -eq "$FAILING_LOOKUP" ]; then
      exit 128
    fi

    printf '%s\\n' 0123456789abcdef0123456789abcdef01234567
    exit 0
    ;;
esac

exit 1
`;

const FAILING_STUB = '#!/bin/sh\nexit 1\n';

// On the first upstream fetch, write `gate` to `FETCH_GATE` and wait for
// `FETCH_RELEASE` before serving the fetch.
const UPLOAD_PACK_GATE_STUB = `#!/bin/sh
if [ ! -e "$FETCH_GATE.done" ]; then
  : > "$FETCH_GATE.done"
  printf 'gate\\n' >> "$FETCH_GATE"

  until [ -e "$FETCH_RELEASE" ]; do
    command -p sleep 0.05
  done
fi

exec git-upload-pack "$@"
`;

async function createLockFixture(directory: string) {
	await createFixture(directory);

	const gate = join(directory, 'gate');
	const log = join(directory, 'stages.log');

	await writeFile(log, '');

	return { env: { STAGE_GATE: gate, STAGE_LOG: log }, gate, log };
}

// Make the `install` stage depend on a new `domlib` helper so mixed revisions
// fail. Pause the first upstream fetch until the test calls `release`.
async function createChangedCodeFixture(directory: string) {
	const { env, gate, log } = await createLockFixture(directory);
	const { checkout, update } = await createUpstreamFixture(
		directory,
		'master'
	);
	const fetchGate = join(directory, 'fetch.log');
	const fetchRelease = join(directory, 'fetch.release');
	const stagePath = 'home/.local/share/domfiles/sync/install';
	const stage = await readFile(join(update, stagePath), 'utf8');

	await appendFile(
		join(update, 'home/.local/share/domlib'),
		"\n__fixture_helper() {\n  printf 'helper\\n'\n}\n"
	);
	await writeFile(
		join(update, stagePath),
		stage.replace(
			'sync_install() (\n',
			'sync_install() (\n  __fixture_helper\n'
		)
	);
	runGit(update, ['commit', '--quiet', '--all', '--message=bar']);
	runGit(update, ['push', '--quiet']);
	await writeFile(fetchGate, '');
	await writeExecutable(
		join(directory, 'stubs/upload-pack'),
		UPLOAD_PACK_GATE_STUB
	);
	runGit(checkout, [
		'config',
		'remote.origin.uploadpack',
		join(directory, 'stubs/upload-pack'),
	]);

	return {
		env: {
			...GIT_ENV,
			FETCH_GATE: fetchGate,
			FETCH_RELEASE: fetchRelease,
			STAGE_LOG: env.STAGE_LOG,
		},
		fetchGate,
		gate,
		log,
		release: async () => {
			await writeFile(fetchRelease, '');
		},
	};
}

async function waitForGate(path: string, pid: number | undefined) {
	let gatePid = 0;

	await vi.waitFor(
		async () => {
			const lines = await readLog(path);
			const start = lines.indexOf(`start core ${pid}`);
			const gate = lines
				.slice(start + 1)
				.find((line) => line.startsWith('gate '));

			expect(start).toBeGreaterThanOrEqual(0);
			expect(gate).toBeDefined();

			gatePid = Number(gate?.split(' ')[1]);
		},
		{ interval: 50, timeout: LOCK_TEST_TIMEOUT }
	);

	return gatePid;
}

async function createSystemPath(directory: string, excluded: string[]) {
	const path = join(directory, 'system-bin');

	await mkdir(path);

	for (const source of ['/usr/bin', '/bin', '/usr/sbin', '/sbin']) {
		const entries = await readdir(source).catch(() => []);

		for (const entry of entries) {
			if (!excluded.includes(entry)) {
				await symlink(join(source, entry), join(path, entry)).catch(
					(error: unknown) => {
						if (
							(error as NodeJS.ErrnoException).code !== 'EEXIST'
						) {
							throw error;
						}
					}
				);
			}
		}
	}

	return path;
}

function listFixtureProcesses(directory: string) {
	const result = spawnSync('ps', ['-A', '-o', 'pid=,command='], {
		encoding: 'utf8',
	});

	return result.stdout
		.split('\n')
		.filter((line) => line.includes(basename(directory)));
}

function isProcessLive(pid: number) {
	const result = spawnSync('ps', ['-o', 'stat=', '-p', String(pid)], {
		encoding: 'utf8',
	});
	const state = result.stdout.trim();

	return state !== '' && !state.startsWith('Z');
}

test.each([
	{
		failStage: '',
		label: 'success',
		status: 0,
		stderr: '',
		stdout: '\n· Syncing domfiles on <host>\n▴ Waiting for another sync to finish\n✓ An identical sync succeeded. Skipping this run\n',
	},
	{
		failStage: 'core',
		label: 'failure',
		status: 1,
		stderr: '× An identical sync failed. Exiting with status 1\n',
		stdout: '\n· Syncing domfiles on <host>\n▴ Waiting for another sync to finish\n',
	},
])(
	'passes the owner’s $label to an identical waiter without running it',
	{ timeout: LOCK_TEST_TIMEOUT },
	async ({ failStage, status, stderr, stdout }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, gate, log } = await createLockFixture(directory.path);
		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				...env,
				FAIL_STAGE: failStage,
			}
		);

		await waitForLine(log, `start core ${owner.pid}`);

		const waiter = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);
		await writeFile(gate, '');

		const ownerResult = await owner.done;
		const waiterResult = await waiter.done;

		expect(ownerResult.status).toBe(status);
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(ownerResult.stderr).toBe('');
		expect(waiterResult.status).toBe(status);
		expect(waiterResult.stdout).toBe(stdout);
		expect(waiterResult.stderr).toBe(stderr);
		expect(stageEvents(await readLog(log))).toStrictEqual([
			`start core ${owner.pid}`,
			`end core ${owner.pid}`,
		]);
	}
);

test.each([
	{
		checkout: 'domfiles',
		label: 'a different request',
		params: ['sync', 'setup'],
		stage: 'setup',
		stdout: '\n· Syncing domfiles on <host>\n▴ Waiting for another sync to finish\nstage setup\n',
	},
	{
		checkout: 'domfiles-copy',
		label: 'the same request from another checkout',
		params: ['sync', '--core'],
		stage: 'core',
		stdout: '\n· Syncing domfiles on <host>\n▴ Waiting for another sync to finish\nSkipping repository update because `HEAD` does not reference a branch\nstage core\n',
	},
])(
	'queues $label and runs it after the owner finishes',
	{ timeout: LOCK_TEST_TIMEOUT },
	async ({ checkout, params, stage, stdout }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, gate, log } = await createLockFixture(directory.path);

		await cp(
			join(directory.path, 'domfiles'),
			join(directory.path, 'domfiles-copy'),
			{ recursive: true }
		);

		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);

		await waitForLine(log, `start core ${owner.pid}`);

		const waiter = startCommand(
			directory.path,
			'domfiles',
			params,
			env,
			checkout
		);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);
		await writeFile(gate, '');

		const ownerResult = await owner.done;
		const waiterResult = await waiter.done;

		expect(ownerResult.status).toBe(0);
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(ownerResult.stderr).toBe('');
		expect(waiterResult.status).toBe(0);
		expect(waiterResult.stdout).toBe(stdout);
		expect(waiterResult.stderr).toBe('');
		expect(stageEvents(await readLog(log))).toStrictEqual([
			`start core ${owner.pid}`,
			`end core ${owner.pid}`,
			`start ${stage} ${waiter.pid}`,
			`end ${stage} ${waiter.pid}`,
		]);
	}
);

test.each(['SIGKILL', 'SIGTERM'] as const)(
	'lets a waiter take over from an owner killed with `%s`',
	{ timeout: LOCK_TEST_TIMEOUT },
	async (signal) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, gate, log } = await createLockFixture(directory.path);
		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);
		const gatePid = await waitForGate(log, owner.pid);
		const waiter = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);
		process.kill(owner.pid!, signal);
		process.kill(gatePid, 'SIGKILL');
		await waitForLine(log, `start core ${waiter.pid}`);
		await writeFile(gate, '');

		const ownerResult = await owner.done;
		const waiterResult = await waiter.done;
		const laterResult = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);

		expect(ownerResult.status).toBeUndefined();
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(omitSignalNotices(ownerResult.stderr)).toBe('');
		expect(waiterResult.status).toBe(0);
		expect(waiterResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish
			The previous sync left no result. Starting this run
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(waiterResult.stderr).toBe('');
		expect(laterResult.status).toBe(0);
		expect(laterResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(laterResult.stderr).toBe('');
	}
);

test(
	'runs queued requests one at a time after the owner dies',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, gate, log } = await createLockFixture(directory.path);
		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);
		const gatePid = await waitForGate(log, owner.pid);
		const stages = ['install', 'migrate', 'setup'];
		const waiters = stages.map((stage) =>
			startCommand(directory.path, 'domfiles', ['sync', stage], env)
		);

		await Promise.all(
			waiters.map(async (waiter) =>
				waitForOutput(waiter, LOCK_WAITING_MESSAGE)
			)
		);
		process.kill(owner.pid!, 'SIGKILL');
		process.kill(gatePid, 'SIGKILL');
		await writeFile(gate, '');

		const ownerResult = await owner.done;
		const results = await Promise.all(
			waiters.map(async (waiter) => waiter.done)
		);
		const events = stageEvents(await readLog(log));
		const starts = events
			.slice(1)
			.filter((line) => line.startsWith('start '));
		const takeoverStage = starts[0]?.split(' ')[1];

		expect(ownerResult.status).toBeUndefined();
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(omitSignalNotices(ownerResult.stderr)).toBe('');
		expect(results.map((result) => result.status)).toStrictEqual([0, 0, 0]);

		// Only the first waiter to take over reports the dead owner’s result.
		expect(results.map((result) => result.stdout)).toStrictEqual(
			stages.map((stage) =>
				stage === takeoverStage
					? `\n· Syncing domfiles on <host>\n▴ Waiting for another sync to finish\nThe previous sync left no result. Starting this run\nstage ${stage}\n`
					: `\n· Syncing domfiles on <host>\n▴ Waiting for another sync to finish\nstage ${stage}\n`
			)
		);
		expect(results.map((result) => result.stderr)).toStrictEqual([
			'',
			'',
			'',
		]);
		expect(events[0]).toBe(`start core ${owner.pid}`);
		expect(events.slice(1)).toStrictEqual(
			starts.flatMap((line) => [line, line.replace(/^start/, 'end')])
		);
		expect(
			starts
				.map((line) => line.replace(/^start (\S+) .*$/, '$1'))
				.toSorted((first, second) => first.localeCompare(second))
		).toStrictEqual(stages);
	}
);

test(
	'keeps the lock across the restart after a repository update',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, gate, log } = await createLockFixture(directory.path);
		const { update } = await createUpstreamFixture(
			directory.path,
			'master'
		);

		runGit(update, ['commit', '--quiet', '--allow-empty', '--message=bar']);
		runGit(update, ['push', '--quiet']);

		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				...GIT_ENV,
				...env,
			}
		);

		await waitForLine(log, `start core ${owner.pid}`);

		const waiter = startCommand(
			directory.path,
			'domfiles',
			['sync', 'setup'],
			{
				...GIT_ENV,
				...env,
			}
		);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);
		await writeFile(gate, '');

		const ownerResult = await owner.done;
		const waiterResult = await waiter.done;
		const lines = await readLog(log);

		expect(ownerResult.status).toBe(0);
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			✓ Repository updated

			· Restarting the sync after the update

			· Syncing domfiles on <host>

			· Fetching the latest changes
			✓ Up to date
			stage core
			"
		`);
		expect(ownerResult.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Successfully rebased and updated detached HEAD.
			$ domfiles sync --core
			$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			"
		`);
		expect(waiterResult.status).toBe(0);
		expect(waiterResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish
			stage setup
			"
		`);
		expect(waiterResult.stderr).toBe('');
		expect(lines).not.toContainEqual(expect.stringMatching(/^holder \S/));
		expect(stageEvents(lines)).toStrictEqual([
			`start core ${owner.pid}`,
			`end core ${owner.pid}`,
			`start setup ${waiter.pid}`,
			`end setup ${waiter.pid}`,
		]);
	}
);

test.each([
	{ command: 'sync', params: ['sync'] },
	{ command: 'sync install', params: ['sync', 'install'] },
])(
	'runs `domfiles $command` with the updated code after waiting for the lock',
	{ timeout: LOCK_TEST_TIMEOUT },
	async ({ params }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, fetchGate, release } = await createChangedCodeFixture(
			directory.path
		);

		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);

		await waitForLine(fetchGate, 'gate');

		const waiter = startCommand(directory.path, 'domfiles', params, env);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);
		await release();

		const ownerResult = await owner.done;
		const waiterResult = await waiter.done;

		expect(ownerResult.status).toBe(0);
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			✓ Repository updated

			· Restarting the sync after the update

			· Syncing domfiles on <host>

			· Fetching the latest changes
			✓ Up to date
			stage core
			"
		`);
		expect(ownerResult.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Successfully rebased and updated detached HEAD.
			$ domfiles sync --core
			$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			"
		`);
		expect(waiterResult.status).toBe(0);
		expect(waiterResult.stdout).toMatchSnapshot();
		expect(waiterResult.stderr).toMatchSnapshot();
	}
);

test(
	'keeps the lock across the restart after the checkout changed during the wait',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, fetchGate, gate, log, release } =
			await createChangedCodeFixture(directory.path);
		const gatedEnv = { ...env, STAGE_GATE: gate };

		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);

		await waitForLine(fetchGate, 'gate');

		const waiter = startCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			gatedEnv
		);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);

		const holders = listChildProcesses(waiter.pid ?? 0);

		await release();
		await waitForLine(log, `start install ${waiter.pid}`);

		const holder = await readSyncHolder(directory.path);

		const third = startCommand(
			directory.path,
			'domfiles',
			['sync', 'setup'],
			gatedEnv
		);

		await waitForOutput(third, LOCK_WAITING_MESSAGE);
		await writeFile(gate, '');

		const ownerResult = await owner.done;
		const waiterResult = await waiter.done;
		const thirdResult = await third.done;
		const events = await readLog(log);

		expect(ownerResult.status).toBe(0);
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			✓ Repository updated

			· Restarting the sync after the update

			· Syncing domfiles on <host>

			· Fetching the latest changes
			✓ Up to date
			stage core
			"
		`);
		expect(ownerResult.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Successfully rebased and updated detached HEAD.
			$ domfiles sync --core
			$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			"
		`);
		expect(waiterResult.status).toBe(0);
		expect(waiterResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish

			· Restarting the sync with the updated checkout

			· Syncing domfiles on <host>
			helper
			stage install
			"
		`);
		expect(waiterResult.stderr).toMatchInlineSnapshot(`
			"$ domfiles sync install
			"
		`);
		expect(holders).toContain(holder);
		expect(thirdResult.status).toBe(0);
		expect(thirdResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish
			stage setup
			"
		`);
		expect(thirdResult.stderr).toBe('');
		expect(events).not.toContainEqual(expect.stringMatching(/^holder \S/));
		expect(stageEvents(events)).toStrictEqual([
			`start core ${owner.pid}`,
			`end core ${owner.pid}`,
			`start install ${waiter.pid}`,
			`end install ${waiter.pid}`,
			`start setup ${third.pid}`,
			`end setup ${third.pid}`,
		]);
	}
);

test(
	'restarts when an update finishes between loading the modules and the lock wait',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, fetchGate, gate, log, release } =
			await createChangedCodeFixture(directory.path);
		const brewGate = join(directory.path, 'brew.log');
		const brewRelease = join(directory.path, 'brew.release');

		await writeFile(brewGate, '');
		await writeExecutable(
			join(directory.path, 'stubs/brew'),
			BREW_GATE_STUB
		);

		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				...env,
				STAGE_GATE: gate,
			}
		);

		await waitForLine(fetchGate, 'gate');

		const waiter = startCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			{ ...env, BREW_GATE: brewGate, BREW_RELEASE: brewRelease }
		);

		await waitForLine(brewGate, 'gate');
		await release();
		await waitForLine(log, `start core ${owner.pid}`);
		await writeFile(brewRelease, '');
		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);
		await writeFile(gate, '');

		const ownerResult = await owner.done;
		const waiterResult = await waiter.done;

		expect(ownerResult.status).toBe(0);
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			✓ Repository updated

			· Restarting the sync after the update

			· Syncing domfiles on <host>

			· Fetching the latest changes
			✓ Up to date
			stage core
			"
		`);
		expect(ownerResult.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Successfully rebased and updated detached HEAD.
			$ domfiles sync --core
			$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			"
		`);
		expect(waiterResult.status).toBe(0);
		expect(waiterResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish

			· Restarting the sync with the updated checkout

			· Syncing domfiles on <host>
			helper
			stage install
			"
		`);
		expect(waiterResult.stderr).toMatchInlineSnapshot(`
			"$ domfiles sync install
			"
		`);
	}
);

test.each([
	{ label: 'before it waits for the lock', lookup: 1 },
	{ label: 'once it holds the lock', lookup: 2 },
])(
	'stops when it cannot read the checkout’s commit $label',
	{ timeout: LOCK_TEST_TIMEOUT },
	async ({ lookup }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const log = join(directory.path, 'lookups.log');

		await writeFile(log, '');
		await writeExecutable(
			join(directory.path, 'stubs/git'),
			FAILING_LOOKUP_GIT_STUB
		);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'setup'],
			{ FAILING_LOOKUP: String(lookup), LOOKUP_LOG: log }
		);

		expect(result.status).toBe(1);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"× Failed to read \`HEAD\` in the domfiles checkout
			"
		`);
		await expect(readLog(log)).resolves.toHaveLength(lookup);
	}
);

test(
	'answers `--help` and usage errors without waiting for the lock',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, gate, log } = await createLockFixture(directory.path);
		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);

		await waitForLine(log, `start core ${owner.pid}`);

		const helpResult = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--help'],
			env
		);
		const usageResult = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'foo'],
			env
		);

		await writeFile(gate, '');

		const ownerResult = await owner.done;

		expect(helpResult.status).toBe(0);
		expect(helpResult.stdout).toMatchInlineSnapshot(`
			"Usage: domfiles sync [--core | --help | clean | install | macos | migrate | setup | update]

			\`domfiles sync\` runs all stages.

			\`domfiles sync --core\` refreshes links and installs missing packages.

			Both commands check for repository updates only when the checkout is on \`master\`.

			\`domfiles sync <stage>\` runs one stage without checking for new updates.
			Sync handles an interrupted repository update before running any stage.
			"
		`);
		expect(helpResult.stderr).toBe('');
		expect(usageResult.status).toBe(1);
		expect(usageResult.stdout).toBe('');
		expect(usageResult.stderr).toMatchInlineSnapshot(`
			"× Usage: domfiles sync [--core | --help | clean | install | macos | migrate | setup | update]
			"
		`);
		expect(ownerResult.status).toBe(0);
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(ownerResult.stderr).toBe('');
	}
);

test.each(['SIGHUP', 'SIGINT', 'SIGQUIT', 'SIGTERM'] as const)(
	'keeps the lock until a sync that survives `%s` to its group exits',
	{ timeout: LOCK_TEST_TIMEOUT },
	async (signal) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, gate, log } = await createLockFixture(directory.path);
		const sync = join(
			directory.path,
			'domfiles/home/.local/bin/domfiles-sync'
		);
		const source = await readFile(sync, 'utf8');

		await writeFile(
			sync,
			source.replace(
				/^.*\n/,
				(shebang) =>
					`${shebang}\ntrap 'printf "sync signaled %s\\n" "$$" >> "$STAGE_LOG"' HUP INT QUIT TERM\n`
			)
		);

		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);
		const gatePid = await waitForGate(log, owner.pid);
		const waiter = startCommand(
			directory.path,
			'domfiles',
			['sync', 'setup'],
			{
				...env,
				STAGE_OWNER: String(owner.pid),
			}
		);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);

		const holderPid = await readSyncHolder(directory.path);

		process.kill(-owner.pid!, signal);
		await waitForLine(log, `signaled ${gatePid}`);

		const holderLive = isProcessLive(holderPid);

		await writeFile(gate, '');

		const ownerResult = await owner.done;
		const waiterResult = await waiter.done;
		const lines = await readLog(log);

		expect(holderLive).toBe(true);
		expect(ownerResult.status).toBe(0);
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(omitSignalNotices(ownerResult.stderr)).toBe('');
		expect(waiterResult.status).toBe(0);
		expect(waiterResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish
			stage setup
			"
		`);
		expect(waiterResult.stderr).toBe('');
		expect(stageEvents(lines)).toStrictEqual([
			`start core ${owner.pid}`,
			`end core ${owner.pid}`,
			`start setup ${waiter.pid}`,
			`end setup ${waiter.pid}`,
		]);
		expect(lines).toContainEqual(
			expect.stringMatching(/^owner (?:Z\S*)?$/)
		);
	}
);

test(
	'runs an identical waiter whose owner died instead of reusing an older result',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, gate, log } = await createLockFixture(directory.path);

		await writeFile(gate, '');

		const firstResult = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);

		await rm(gate);

		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);
		const gatePid = await waitForGate(log, owner.pid);
		const waiter = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);
		process.kill(owner.pid!, 'SIGKILL');
		process.kill(gatePid, 'SIGKILL');
		await waitForLine(log, `start core ${waiter.pid}`);
		await writeFile(gate, '');

		const ownerResult = await owner.done;
		const waiterResult = await waiter.done;

		expect(firstResult.status).toBe(0);
		expect(firstResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(firstResult.stderr).toBe('');
		expect(ownerResult.status).toBeUndefined();
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(omitSignalNotices(ownerResult.stderr)).toBe('');
		expect(waiterResult.status).toBe(0);
		expect(waiterResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish
			The previous sync left no result. Starting this run
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(waiterResult.stderr).toBe('');
	}
);

test(
	'stops a sync started inside another sync without waiting for the lock',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { log } = await createLockFixture(directory.path);
		const nestedOutput = join(directory.path, 'nested.log');
		const run = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				NESTED_OUTPUT: nestedOutput,
				STAGE_LOG: log,
				STAGE_NESTED: 'setup',
			}
		);
		const result = await run.done;
		const nested = await readFile(nestedOutput, 'utf8');

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(result.stderr).toBe('');
		await expect(readLog(log)).resolves.toStrictEqual([
			`start core ${run.pid}`,
			'holder ',
			'nested 1',
			`end core ${run.pid}`,
		]);

		// The nested sync writes to a file, so replace its host name here.
		expect(nested.replace(/(?<=^· Syncing domfiles on ).+$/m, '<host>'))
			.toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			× \`domfiles sync\` cannot run inside another sync
			"
		`);
	}
);

test(
	'keeps the lock while `ps` fails during a run',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, gate, log } = await createLockFixture(directory.path);
		const psFailure = join(directory.path, 'ps-failure');
		const psLog = join(directory.path, 'ps.log');
		const psEnv = { ...env, PS_FAILURE: psFailure, PS_LOG: psLog };

		await writeFile(psLog, '');
		await writeExecutable(
			join(directory.path, 'stubs/ps'),
			FAILABLE_PS_STUB
		);

		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			psEnv
		);

		await waitForLine(log, `start core ${owner.pid}`);

		const waiter = startCommand(
			directory.path,
			'domfiles',
			['sync', 'setup'],
			psEnv
		);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);

		const holderPid = await readSyncHolder(directory.path);

		await writeFile(psFailure, '');
		await vi.waitFor(
			async () => {
				const calls = await readLog(psLog);

				expect(calls.length).toBeGreaterThanOrEqual(2);
			},
			{ interval: 50, timeout: LOCK_TEST_TIMEOUT }
		);

		const holderLive = isProcessLive(holderPid);

		await writeFile(gate, '');

		const ownerResult = await owner.done;
		const waiterResult = await waiter.done;

		expect(holderLive).toBe(true);
		expect(ownerResult.status).toBe(0);
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(ownerResult.stderr).toBe('');
		expect(waiterResult.status).toBe(0);
		expect(waiterResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish
			stage setup
			"
		`);
		expect(waiterResult.stderr).toBe('');

		await vi.waitFor(
			() => {
				expect(listFixtureProcesses(directory.path)).toStrictEqual([]);
			},
			{ interval: 50, timeout: LOCK_TEST_TIMEOUT }
		);

		expect(stageEvents(await readLog(log))).toStrictEqual([
			`start core ${owner.pid}`,
			`end core ${owner.pid}`,
			`start setup ${waiter.pid}`,
			`end setup ${waiter.pid}`,
		]);
	}
);

test(
	'stops a sync that would wait while `ps` fails',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, gate, log } = await createLockFixture(directory.path);
		const psFailure = join(directory.path, 'ps-failure');
		const psEnv = {
			...env,
			PS_FAILURE: psFailure,
			PS_LOG: join(directory.path, 'ps.log'),
		};

		await writeExecutable(
			join(directory.path, 'stubs/ps'),
			FAILABLE_PS_STUB
		);

		const owner = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			psEnv
		);

		await waitForLine(log, `start core ${owner.pid}`);
		await writeFile(psFailure, '');

		const waiterResult = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'setup'],
			psEnv
		);

		await writeFile(gate, '');

		const ownerResult = await owner.done;

		expect(waiterResult.status).toBe(1);
		expect(waiterResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			"
		`);
		expect(waiterResult.stderr).toMatchInlineSnapshot(`
			"× Failed to check whether this sync is nested. \`ps\` could not list processes
			"
		`);
		expect(ownerResult.status).toBe(0);
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(ownerResult.stderr).toBe('');
	}
);

test(
	'runs the restarted sync while `ps` fails',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { env, gate, log } = await createLockFixture(directory.path);
		const { update } = await createUpstreamFixture(
			directory.path,
			'master'
		);

		runGit(update, ['commit', '--quiet', '--allow-empty', '--message=bar']);
		runGit(update, ['push', '--quiet']);
		await writeExecutable(join(directory.path, 'stubs/ps'), FAILING_STUB);
		await writeFile(gate, '');

		const run = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				...GIT_ENV,
				...env,
			}
		);
		const result = await run.done;

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			✓ Repository updated

			· Restarting the sync after the update

			· Syncing domfiles on <host>

			· Fetching the latest changes
			✓ Up to date
			stage core
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Successfully rebased and updated detached HEAD.
			$ domfiles sync --core
			$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			"
		`);
		expect(stageEvents(await readLog(log))).toStrictEqual([
			`start core ${run.pid}`,
			`end core ${run.pid}`,
		]);
	}
);

test(
	'runs a waiter without reporting a missing result after the owner finished',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { log } = await createLockFixture(directory.path);
		const linger = join(directory.path, 'linger');
		const psFailure = join(directory.path, 'ps-failure');

		await writeFile(psFailure, '');
		await writeExecutable(
			join(directory.path, 'stubs/ps'),
			FAILABLE_PS_STUB
		);

		const ownerResult = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				PS_FAILURE: psFailure,
				PS_LOG: join(directory.path, 'ps.log'),
				STAGE_LINGER: linger,
				STAGE_LOG: log,
			}
		);
		const waiter = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{ STAGE_LOG: log }
		);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);
		await writeFile(linger, '');

		const waiterResult = await waiter.done;

		expect(ownerResult.status).toBe(0);
		expect(ownerResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(ownerResult.stderr).toBe('');
		expect(waiterResult.status).toBe(0);
		expect(waiterResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(waiterResult.stderr).toBe('');
	}
);

test(
	'restricts the sync state directory to the user and keeps the mode of its parent',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const parent = join(directory.path, 'home/.local/state');

		await mkdir(parent, { recursive: true });
		await chmod(parent, 0o755);

		const result = await runCommand(directory.path, 'domfiles', [
			'sync',
			'--core',
		]);
		const parentStats = await lstat(parent);
		const stateStats = await lstat(join(parent, 'domfiles'));

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			Skipping repository update because \`HEAD\` does not reference a branch
			stage core
			"
		`);
		expect(result.stderr).toBe('');
		expect(stateStats.isDirectory()).toBe(true);
		expect(stateStats.mode % 0o1000).toBe(0o700);
		expect(parentStats.mode % 0o1000).toBe(0o755);
	}
);

test.each([
	{
		path: 'home/.local/state',
		stderr: 'mkdir: <message>\n× Failed to prepare the sync state directory `~/.local/state/domfiles`\n',
	},
	{
		path: 'home/.local/state/domfiles',
		stderr: '× The sync state path `~/.local/state/domfiles` must be a directory\n',
	},
])(
	'stops without changing a file at `$path`',
	{ timeout: LOCK_TEST_TIMEOUT },
	async ({ path, stderr: expectedStderr }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const file = join(directory.path, path);

		await mkdir(join(file, '..'), { recursive: true });
		await writeFile(file, 'foo\n');
		await chmod(file, 0o644);

		const result = await runCommand(directory.path, 'domfiles', [
			'sync',
			'--core',
		]);
		const stats = await lstat(file);

		// BSD and GNU `mkdir` word their errors differently.
		const stderr = result.stderr.replace(
			/^mkdir: .+$/m,
			'mkdir: <message>'
		);

		expect(result.status).toBe(1);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			"
		`);
		expect(stderr).toBe(expectedStderr);
		expect(stats.isFile()).toBe(true);
		expect(stats.mode % 0o1000).toBe(0o644);
		await expect(readFile(file, 'utf8')).resolves.toBe('foo\n');
	}
);

test(
	'stops without following a symlink at the sync state directory',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const link = join(directory.path, 'home/.local/state/domfiles');
		const target = join(directory.path, 'foo');

		await mkdir(target, { mode: 0o755 });
		await mkdir(join(link, '..'), { recursive: true });
		await symlink(target, link);

		const result = await runCommand(directory.path, 'domfiles', [
			'sync',
			'--core',
		]);

		expect(result.status).toBe(1);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"× Cannot use symlink \`~/.local/state/domfiles\` as the sync state directory
			"
		`);
		await expect(readlink(link)).resolves.toBe(target);
		await expect(readdir(target)).resolves.toStrictEqual([]);

		const stats = await lstat(target);

		expect(stats.mode % 0o1000).toBe(0o755);
	}
);

test(
	'stops before any stage without `lockf` or `flock`',
	{ timeout: LOCK_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const systemPath = await createSystemPath(directory.path, [
			'flock',
			'lockf',
		]);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{ PATH: `${join(directory.path, 'stubs')}:${systemPath}` }
		);

		expect(result.status).toBe(1);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"× The sync lock requires \`lockf\` or \`flock\`
			"
		`);
	}
);
