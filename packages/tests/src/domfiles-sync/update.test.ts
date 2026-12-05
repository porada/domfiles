import { spawnSync } from 'node:child_process';
import {
	appendFile,
	copyFile,
	lstat,
	mkdir,
	mkdtempDisposable,
	readFile,
	rename,
	rm,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vite-plus/test';
import {
	createFixture,
	createRecoveryFixture,
	createUpstreamFixture,
	GIT_ENV,
	injectFailure,
	interruptSync,
	LOCK_POLL_SLEEP_STUB,
	numberedLines,
	readCheckoutState,
	readUpdatedState,
	readUpdateId,
	readUpdateLeftovers,
	readUpdatePhase,
	RECOVERY_TEST_TIMEOUT,
	runCommand,
	runGit,
	startGatedSync,
	writeExecutable,
} from './fixtures.ts';

const HANGING_TRANSPORT = `#!/bin/sh
printf '%s\\n' "$$" "$PPID" >> "$TRANSPORT_PIDS"
exec tail -f /dev/null
`;

// Let the first one-minute timer expire once the transport starts. Later
// one-minute timers must keep waiting.
const LIMIT_SLEEP_STUB = `#!/bin/sh
if [ "$1" != 60 ]; then
  exit
fi

if [ -e "$LIMIT_REACHED" ]; then
  exec tail -f /dev/null
fi

until [ -s "$TRANSPORT_PIDS" ]; do
  command -p sleep 0.1
done

: > "$LIMIT_REACHED"
`;

const REPOSITORY_TEST_TIMEOUT = 10_000;

const TERM_IGNORING_TRANSPORT = `#!/bin/sh
trap '' TERM
printf '%s\\n' "$$" "$PPID" >> "$TRANSPORT_PIDS"
exec tail -f /dev/null
`;

function isRunning(pid: number) {
	try {
		process.kill(pid, 0);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ESRCH') {
			return false;
		}

		throw error;
	}

	return true;
}

async function readPids(path: string) {
	const content = await readFile(path, 'utf8');

	return content.split('\n').filter(Boolean).map(Number);
}

// Use the Git command log to tell when sync reaches the index lock check.
async function waitForIndexLockLookup(readCommands: () => Promise<string>) {
	await vi.waitFor(
		async () => {
			await expect(readCommands()).resolves.toMatch(
				/^rev-parse --path-format=absolute --git-path index\.lock$/m
			);
		},
		{ interval: 50, timeout: RECOVERY_TEST_TIMEOUT }
	);
}

test.each([
	{ command: 'domfiles sync', params: ['sync'] },
	{ command: 'domfiles sync --core', params: ['sync', '--core'] },
])(
	'restarts `$command` after an update repairs a broken stage',
	{ timeout: REPOSITORY_TEST_TIMEOUT },
	async ({ params }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const checkout = join(directory.path, 'domfiles');
		const stagePath = 'home/.local/share/domfiles/sync/install';
		const stage = await readFile(join(checkout, stagePath), 'utf8');

		await writeFile(
			join(checkout, stagePath),
			'sync_install() (\n  if then\n)\n'
		);

		const { update } = await createUpstreamFixture(
			directory.path,
			'master'
		);

		await writeFile(join(update, stagePath), stage);
		runGit(update, ['commit', '--quiet', '--all', '--message=bar']);
		runGit(update, ['push', '--quiet']);

		const result = await runCommand(
			directory.path,
			'domfiles',
			params,
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchSnapshot();
		expect(result.stderr).toMatchSnapshot();
		expect(result.commands).toBe('brew --version\nbrew --version\n');
		expect(runGit(checkout, ['log', '-1', '--format=%s'])).toBe('bar\n');
	}
);

test(
	'updates the repository on `master` when a tag shares its name',
	{ timeout: REPOSITORY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const { checkout, update } = await createUpstreamFixture(
			directory.path,
			'master'
		);

		runGit(checkout, ['tag', 'master']);
		runGit(update, ['commit', '--quiet', '--allow-empty', '--message=bar']);
		runGit(update, ['push', '--quiet']);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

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
		expect(runGit(checkout, ['log', '-1', '--format=%s'])).toBe('bar\n');
	}
);

test.each([
	{
		branch: 'main',
		detach: false,
		label: 'on a branch other than `master`',
		message: 'Skipping repository update on branch `main`',
	},
	{
		branch: 'master',
		detach: true,
		label: 'with a detached `HEAD`',
		message:
			'Skipping repository update because `HEAD` does not reference a branch',
	},
])(
	'skips the repository update $label',
	{ timeout: REPOSITORY_TEST_TIMEOUT },
	async ({ branch, detach, message }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const { checkout, update } = await createUpstreamFixture(
			directory.path,
			branch
		);
		const remoteBranch = `refs/remotes/origin/${branch}`;
		const remoteRevision = runGit(checkout, ['rev-parse', remoteBranch]);

		if (detach) {
			runGit(checkout, ['checkout', '--quiet', '--detach']);
		}

		runGit(update, ['commit', '--quiet', '--allow-empty', '--message=bar']);
		runGit(update, ['push', '--quiet']);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toBe(
			`\n· Syncing domfiles on <host>\n${message}\nstage core\n`
		);
		expect(result.stderr).toBe('');
		expect(runGit(checkout, ['rev-parse', remoteBranch])).toBe(
			remoteRevision
		);
		expect(runGit(checkout, ['log', '-1', '--format=%s'])).toBe('foo\n');
	}
);

test.each([
	{ label: 'exits on `SIGTERM`', script: HANGING_TRANSPORT },
	{ label: 'ignores `SIGTERM`', script: TERM_IGNORING_TRANSPORT },
])(
	'stops a fetch at its time limit when the transport $label',
	{ timeout: REPOSITORY_TEST_TIMEOUT },
	async ({ script }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const { checkout } = await createUpstreamFixture(
			directory.path,
			'master'
		);
		const transport = join(directory.path, 'transport');
		const transportPids = join(directory.path, 'transport.pids');

		await writeFile(transportPids, '');
		await writeExecutable(transport, script);
		await writeExecutable(
			join(directory.path, 'stubs/sleep'),
			LIMIT_SLEEP_STUB
		);
		runGit(checkout, ['config', 'protocol.ext.allow', 'always']);
		runGit(checkout, ['remote', 'set-url', 'origin', `ext::${transport}`]);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				...GIT_ENV,
				LIMIT_REACHED: join(directory.path, 'limit-reached'),
				TRANSPORT_PIDS: transportPids,
			}
		);
		const pids = await readPids(transportPids);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes
			stage core
			"
		`);
		expect(result.stderr).toBe(
			`$ git -C <directory>/domfiles fetch --quiet\n× Failed to fetch the latest changes within 1 minute. Continuing with the local checkout\n`
		);
		expect(pids).toHaveLength(2);

		await vi.waitFor(
			() => {
				expect(pids.filter(isRunning)).toStrictEqual([]);
			},
			{ timeout: REPOSITORY_TEST_TIMEOUT }
		);
	}
);

test(
	'reports a fetch that Git ends with status 124 as an ordinary failure',
	{ timeout: REPOSITORY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);
		await createUpstreamFixture(directory.path, 'master');
		await writeExecutable(
			join(directory.path, 'stubs/git'),
			`#!/bin/sh
if [ "$3" = fetch ]; then
  exit 124
fi

PATH="\${PATH#*:}" exec git "$@"
`
		);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes
			stage core
			"
		`);
		expect(result.stderr).toBe(
			`$ git -C <directory>/domfiles fetch --quiet\n× Failed to fetch the latest changes. Continuing with the local checkout\n`
		);
	}
);

test(
	'stops the SSH access check at its time limit',
	{ timeout: REPOSITORY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const { checkout } = await createUpstreamFixture(
			directory.path,
			'master'
		);
		const origin = 'https://github.com/foo/bar';
		const ssh = join(directory.path, 'home/.ssh');
		const transport = join(directory.path, 'transport');
		const transportPids = join(directory.path, 'transport.pids');

		await mkdir(ssh);
		await writeFile(join(ssh, 'id_ed25519'), 'foo\n');
		await writeFile(join(ssh, 'id_ed25519.pub'), 'foo\n');
		await writeFile(transportPids, '');
		await writeExecutable(transport, HANGING_TRANSPORT);
		await writeExecutable(
			join(directory.path, 'stubs/sleep'),
			LIMIT_SLEEP_STUB
		);
		runGit(checkout, ['config', 'protocol.https.allow', 'never']);
		runGit(checkout, ['remote', 'set-url', 'origin', origin]);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{
				...GIT_ENV,
				GIT_SSH_COMMAND: transport,
				GIT_SSH_VARIANT: 'simple',
				LIMIT_REACHED: join(directory.path, 'limit-reached'),
				TRANSPORT_PIDS: transportPids,
			}
		);
		const pids = await readPids(transportPids);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes
			stage core
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles ls-remote git@github.com:foo/bar HEAD
			× Failed to verify SSH access to \`git@github.com:foo/bar\` within 1 minute. Leaving \`origin\` as \`https://github.com/foo/bar\`
			$ git -C <directory>/domfiles fetch --quiet
			fatal: transport 'https' not allowed
			× Failed to fetch the latest changes. Continuing with the local checkout
			"
		`);
		expect(runGit(checkout, ['remote', 'get-url', 'origin'])).toBe(
			`${origin}\n`
		);
		expect(pids).toHaveLength(2);

		await vi.waitFor(
			() => {
				expect(pids.filter(isRunning)).toStrictEqual([]);
			},
			{ timeout: REPOSITORY_TEST_TIMEOUT }
		);
	}
);

test(
	'stops the fetch time limit once the fetch finishes',
	{ timeout: REPOSITORY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const { checkout, upstream } = await createUpstreamFixture(
			directory.path,
			'master'
		);
		const timerPids = join(directory.path, 'timer.pids');
		const transport = join(directory.path, 'transport');

		await writeFile(timerPids, '');
		await writeExecutable(
			join(directory.path, 'stubs/sleep'),
			'#!/bin/sh\nprintf \'%s\\n\' "$$" >> "$TIMER_PIDS"\nexec tail -f /dev/null\n'
		);
		await writeExecutable(
			transport,
			'#!/bin/sh\nuntil [ -s "$TIMER_PIDS" ]; do\n  command -p sleep 0.1\ndone\n\nexec git upload-pack "$1"\n'
		);
		runGit(checkout, ['config', 'protocol.ext.allow', 'always']);
		runGit(checkout, [
			'remote',
			'set-url',
			'origin',
			`ext::${transport} ${upstream}`,
		]);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			{ ...GIT_ENV, TIMER_PIDS: timerPids }
		);
		const pids = await readPids(timerPids);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes
			✓ Up to date
			stage core
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			"
		`);
		expect(pids).toHaveLength(1);

		await vi.waitFor(
			() => {
				expect(pids.filter(isRunning)).toStrictEqual([]);
			},
			{ timeout: REPOSITORY_TEST_TIMEOUT }
		);
	}
);

test(
	'restores uncommitted changes after an update without using the stash list',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		runGit(checkout, ['update-ref', 'ORIG_HEAD', 'HEAD^']);

		const before = readCheckoutState(checkout);
		const original = runGit(checkout, ['rev-parse', 'HEAD']);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			✓ Repository updated
			✓ Changes restored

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
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			$ domfiles sync --core
			$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			"
		`);
		expect(runGit(checkout, ['rev-parse', 'ORIG_HEAD'])).toBe(original);
		await expect(readUpdatedState(checkout)).resolves.toStrictEqual({
			branch: 'refs/heads/master\n',
			commits: 'baz\nbar\nfoo\n',
			files: {
				bar: 'grault\n',
				baz: 'waldo\n',
				foo: numberedLines('one', 'twenty'),
				stagedBaz: 'garply\n',
				stagedFoo: numberedLines('one', 'twenty'),
			},
			status: ' M bar\nMM baz\nM  foo\n?? fred\n',
		});
		expect(runGit(checkout, ['stash', 'list', '--format=%H'])).toBe(
			before.stashes
		);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'leaves the checkout unchanged when local commits conflict with the update',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		runGit(checkout, ['stash', 'push', '--quiet', '--message=bar']);
		await writeFile(join(checkout, 'foo'), numberedLines('1', 'plugh'));
		runGit(checkout, ['commit', '--quiet', '--all', '--message=qux']);
		runGit(checkout, ['stash', 'pop', '--index', '--quiet']);

		const before = readCheckoutState(checkout);
		const commit = runGit(checkout, ['rev-parse', '--short', 'HEAD']);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

		// The abbreviated ID of the local commit changes between runs.
		const stderr = result.stderr.replaceAll(commit.trim(), '<commit>');

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			Auto-merging foo
			CONFLICT (content): Merge conflict in foo

			✓ Local changes kept
			stage core
			"
		`);
		expect(stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/2)
			Rebasing (2/2)
			error: could not apply <commit>... qux
			Could not apply <commit>... # qux
			× Failed to update the repository
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'leaves the checkout unchanged when uncommitted changes conflict with the update',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		await writeFile(join(checkout, 'foo'), numberedLines('one', 'plugh'));

		const before = readCheckoutState(checkout);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes

			· Discarding the unsuccessful update
			✓ Checkout unchanged
			stage core
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			Index was not unstashed.
			× Failed to reapply the saved changes in the private worktree
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'stops recovery without removing a Git lock file that outlasts the wait',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);
		const lock = join(checkout, '.git/index.lock');

		const update = await interruptSync(
			directory.path,
			['sync', '--core'],
			'update-ref -m * refs/heads/master *',
			{ signal: 'SIGKILL', target: 'group' }
		);

		await update.run.done;
		await writeFile(lock, '');
		await writeExecutable(
			join(directory.path, 'stubs/sleep'),
			LOCK_POLL_SLEEP_STUB
		);

		const stopped = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		await expect(lstat(lock)).resolves.toMatchObject({ size: 0 });

		await rm(lock);

		const restored = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		expect(stopped.status).toBe(1);
		expect(stopped.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Recovering from an interrupted repository update
			The original commit is at \`refs/domfiles-sync/<id>/original\` and the updated working tree is at \`refs/domfiles-sync/<id>/updated\`
			In \`<directory>/domfiles\`, inspect the saved changes with
			git stash show -p refs/domfiles-sync/<id>/saved
			To reapply them on a clean checkout of the original commit, run
			git stash apply --index refs/domfiles-sync/<id>/saved
			To finish recovery, move unexpected files aside or resolve the reported issue, then rerun your sync command
			To keep the checkout as it is, remove \`~/.local/state/domfiles/update-<id>\` once you have verified your changes
			"
		`);
		expect(stopped.stderr).toMatchInlineSnapshot(`
			"× Git lock file \`<directory>/domfiles/.git/index.lock\` still exists after 5 seconds. Remove it only after confirming that no Git process is using it
			× Recovery could not finish restoring the checkout. The saved state is intact
			"
		`);
		expect(restored.status).toBe(0);
		expect(restored.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Recovering from an interrupted repository update
			✓ Checkout restored to its state before the update

			· Restarting the sync with the restored checkout

			· Syncing domfiles on <host>
			stage install
			"
		`);
		expect(restored.stderr).toMatchInlineSnapshot(`
			"$ domfiles sync install
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
	}
);

test(
	'switches the working tree after the existing index lock is released',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const foo = await readFile(join(checkout, 'foo'), 'utf8');
		const lock = join(checkout, '.git/index.lock');
		const injected = await injectFailure(directory.path);
		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			'rebase *',
			'gate',
			injected.env
		);

		await writeFile(lock, '');
		await gated.release();
		await waitForIndexLockLookup(injected.readCommands);

		const phase = await readUpdatePhase(directory.path, checkout);
		const fooDuringWait = await readFile(join(checkout, 'foo'), 'utf8');
		const commandsDuringWait = await injected.readCommands();

		await rm(lock);

		const result = await gated.run.done;

		expect(phase).toBe('prepared');
		expect(fooDuringWait).toBe(foo);
		expect(commandsDuringWait).not.toMatch(/^temp-index read-tree -m -u /m);
		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			✓ Repository updated
			✓ Changes restored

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
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			$ domfiles sync --core
			$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			"
		`);
		await expect(readUpdatedState(checkout)).resolves.toStrictEqual({
			branch: 'refs/heads/master\n',
			commits: 'baz\nbar\nfoo\n',
			files: {
				bar: 'grault\n',
				baz: 'waldo\n',
				foo: numberedLines('one', 'twenty'),
				stagedBaz: 'garply\n',
				stagedFoo: numberedLines('one', 'twenty'),
			},
			status: ' M bar\nMM baz\nM  foo\n?? fred\n',
		});
	}
);

test(
	'skips the switch when the lock holder changes the index',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const commits = runGit(checkout, ['log', '--format=%H %s']);
		const lock = join(checkout, '.git/index.lock');
		const injected = await injectFailure(directory.path);
		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			'rebase *',
			'gate',
			injected.env
		);

		// Hold the lock as Git does, with a new index that stages `fred`.
		await copyFile(join(checkout, '.git/index'), lock);

		const staged = spawnSync('git', ['add', 'fred'], {
			cwd: checkout,
			env: {
				...GIT_ENV,
				GIT_INDEX_FILE: lock,
				PATH: process.env.PATH ?? '',
			},
		});

		await gated.release();
		await waitForIndexLockLookup(injected.readCommands);

		const phase = await readUpdatePhase(directory.path, checkout);

		await rename(lock, join(checkout, '.git/index'));

		const result = await gated.run.done;

		expect(staged.status).toBe(0);
		expect(phase).toBe('prepared');
		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			stage core
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			× The checkout changed while sync prepared the update. Sync skipped the switch
			"
		`);
		await expect(injected.readCommands()).resolves.not.toMatch(
			/^temp-index read-tree -m -u /m
		);
		expect(runGit(checkout, ['log', '--format=%H %s'])).toBe(commits);
		expect(runGit(checkout, ['status', '--porcelain'])).toBe(
			' M bar\nMM baz\nM  foo\nA  fred\n'
		);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'keeps the checkout and the Git lock when the wait times out before the switch',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);
		const lock = join(checkout, '.git/index.lock');
		const injected = await injectFailure(directory.path);
		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			'rebase *',
			'gate',
			injected.env
		);

		await writeFile(lock, '');
		await writeExecutable(
			join(directory.path, 'stubs/sleep'),
			LOCK_POLL_SLEEP_STUB
		);
		await gated.release();

		const result = await gated.run.done;
		const lockAfter = await lstat(lock);

		await rm(lock);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes

			✓ Local changes kept
			stage core
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			× Git lock file \`<directory>/domfiles/.git/index.lock\` still exists after 5 seconds. Remove it only after confirming that no Git process is using it
			× Failed to update the repository
			"
		`);
		expect(lockAfter.size).toBe(0);
		await expect(injected.readCommands()).resolves.not.toMatch(
			/^temp-index read-tree -m -u /m
		);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'waits for a new lock before writing the index during the switch',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const lock = join(checkout, '.git/index.lock');
		const injected = await injectFailure(directory.path);
		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			'temp-index read-tree -m -u *',
			'gate',
			injected.env
		);

		await writeFile(lock, '');
		await gated.release();
		await vi.waitFor(
			async () => {
				const commands = await injected.readCommands();

				expect(
					commands.match(
						/^rev-parse --path-format=absolute --git-path index\.lock$/gm
					)
				).toHaveLength(2);
			},
			{ interval: 50, timeout: RECOVERY_TEST_TIMEOUT }
		);
		await rm(lock);

		const result = await gated.run.done;

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			✓ Repository updated
			✓ Changes restored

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
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			$ domfiles sync --core
			$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			"
		`);
		expect(runGit(checkout, ['log', '--format=%s'])).toBe(
			'baz\nbar\nfoo\n'
		);
	}
);

test(
	'keeps a commit made on `master` during the rebase',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const stashes = runGit(checkout, ['stash', 'list', '--format=%H']);

		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			'rebase *'
		);

		runGit(checkout, [
			'commit',
			'--quiet',
			'--allow-empty',
			'--only',
			'--message=qux',
		]);
		await gated.release();

		const result = await gated.run.done;

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes

			· Restarting the sync after the update

			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			✓ Repository updated
			✓ Changes restored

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
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			× The checkout changed while sync prepared the update. Sync skipped the switch
			$ domfiles sync --core
			$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/2)
			Rebasing (2/2)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			$ domfiles sync --core
			$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			"
		`);
		await expect(readUpdatedState(checkout)).resolves.toStrictEqual({
			branch: 'refs/heads/master\n',
			commits: 'qux\nbaz\nbar\nfoo\n',
			files: {
				bar: 'grault\n',
				baz: 'waldo\n',
				foo: numberedLines('one', 'twenty'),
				stagedBaz: 'garply\n',
				stagedFoo: numberedLines('one', 'twenty'),
			},
			status: ' M bar\nMM baz\nM  foo\n?? fred\n',
		});
		expect(runGit(checkout, ['stash', 'list', '--format=%H'])).toBe(
			stashes
		);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'discards the update when a file it changes is edited during the rebase',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			'rebase *'
		);

		await writeFile(join(checkout, 'foo'), 'plugh\n');

		const before = readCheckoutState(checkout);

		await gated.release();

		const result = await gated.run.done;

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			Sync prepared the update using an earlier version of \`foo\`. Rerun your sync command to use your current changes
			✓ Local changes kept
			stage core
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			× Failed to update the repository
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'keeps an edit made during the rebase to a file the update leaves alone',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const stashes = runGit(checkout, ['stash', 'list', '--format=%H']);

		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			'rebase *'
		);

		await writeFile(join(checkout, 'bar'), 'plugh\n');
		await gated.release();

		const result = await gated.run.done;

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			✓ Repository updated
			✓ Changes restored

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
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			$ domfiles sync --core
			$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			"
		`);
		await expect(readUpdatedState(checkout)).resolves.toStrictEqual({
			branch: 'refs/heads/master\n',
			commits: 'baz\nbar\nfoo\n',
			files: {
				bar: 'plugh\n',
				baz: 'waldo\n',
				foo: numberedLines('one', 'twenty'),
				stagedBaz: 'garply\n',
				stagedFoo: numberedLines('one', 'twenty'),
			},
			status: ' M bar\nMM baz\nM  foo\n?? fred\n',
		});
		expect(runGit(checkout, ['stash', 'list', '--format=%H'])).toBe(
			stashes
		);
	}
);

test(
	'updates the repository after the marker of an interrupted update was removed',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const stashes = runGit(checkout, ['stash', 'list', '--format=%H']);

		const update = await interruptSync(
			directory.path,
			['sync', '--core'],
			'stash apply *',
			{ signal: 'SIGKILL', target: 'group' }
		);

		await update.run.done;
		await rm(
			join(
				directory.path,
				'home/.local/state/domfiles',
				`update-${await readUpdateId(checkout)}`
			)
		);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			✓ Repository updated
			✓ Changes restored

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
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			$ domfiles sync --core
			$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			"
		`);
		expect(runGit(checkout, ['log', '--format=%s'])).toBe(
			'baz\nbar\nfoo\n'
		);
		expect(runGit(checkout, ['stash', 'list', '--format=%H'])).toBe(
			stashes
		);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.each(['.gitignore', '.git/info/exclude'])(
	'keeps a file ignored through `%s` at a path the update adds',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async (ignoreFile) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		await appendFile(join(checkout, ignoreFile), 'qux\n');
		await writeFile(join(checkout, 'qux'), 'plugh\n');

		const before = readCheckoutState(checkout);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			The update would overwrite a local file or symlink at \`qux\`. Even if Git ignores it, move it outside the checkout and rerun your sync command
			✓ Local changes kept
			stage core
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			× Failed to update the repository
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(readFile(join(checkout, 'qux'), 'utf8')).resolves.toBe(
			'plugh\n'
		);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'leaves the checkout unchanged when the update adds a Git-quoted path',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const update = join(directory.path, 'update');

		await writeFile(join(update, 'corge"'), 'corge\n');
		runGit(update, ['add', '--all']);
		runGit(update, ['commit', '--quiet', '--message=qux']);
		runGit(update, ['push', '--quiet']);

		const before = readCheckoutState(checkout);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			Sync cannot update paths that Git lists in quotes, including "corge\\"". Back up any ignored files you need because Git can overwrite them. Update this checkout directly with Git
			✓ Local changes kept
			stage core
			"
		`);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			× Failed to update the repository
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
	}
);
