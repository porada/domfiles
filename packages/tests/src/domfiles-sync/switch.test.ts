import { lstat, mkdir, mkdtempDisposable, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vite-plus/test';
import {
	createRecoveryFixture,
	GIT_ENV,
	injectFailure,
	interruptSync,
	LOCK_POLL_SLEEP_STUB,
	numberedLines,
	omitSignalNotices,
	readCheckoutState,
	readLog,
	readUpdatedState,
	readUpdateId,
	readUpdateLeftovers,
	RECOVERY_TEST_TIMEOUT,
	runCommand,
	runGit,
	startCommand,
	startGatedSync,
	writeExecutable,
} from './fixtures.ts';

// Pause the first smudge on a temporary index while Git holds its lock.
const SMUDGE_GATE_STUB = `#!/bin/sh
if [ -n "\${SMUDGE_LOG-}" ] && [ -n "\${GIT_INDEX_FILE-}" ] && [ ! -e "$SMUDGE_LOG.done" ]; then
  : > "$SMUDGE_LOG.done"
  printf 'smudge %s\\n' "$$" >> "$SMUDGE_LOG"

  until [ -e "$SMUDGE_RELEASE" ]; do
    command -p sleep 0.05
  done
fi

exec cat
`;

// Pause sync after the switch updates the working tree, before it writes the
// checkout’s index.
const SWITCH_GATE = 'read-tree [0-9a-f]*';

test(
	'restores the checkout when `SIGKILL` leaves a temporary index locked',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const log = join(directory.path, 'smudge.log');
		const smudge = join(directory.path, 'smudge');

		await writeExecutable(smudge, SMUDGE_GATE_STUB);
		await writeFile(log, '');
		await writeFile(
			join(checkout, '.git/info/attributes'),
			'foo filter=gate\n'
		);
		runGit(checkout, ['config', 'filter.gate.smudge', smudge]);

		const before = readCheckoutState(checkout);
		const env = {
			...GIT_ENV,
			SMUDGE_LOG: log,
			SMUDGE_RELEASE: join(directory.path, 'smudge.release'),
		};
		const run = startCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			env
		);

		await vi.waitFor(
			async () => {
				await expect(readLog(log)).resolves.toHaveLength(1);
			},
			{ interval: 50, timeout: RECOVERY_TEST_TIMEOUT }
		);
		process.kill(-(run.pid ?? 0), 'SIGKILL');
		await run.done;

		const lock = join(
			directory.path,
			`home/.local/state/domfiles/update-${await readUpdateId(checkout)}.tmp/index.w0.lock`
		);

		await expect(lstat(lock)).resolves.toBeDefined();

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			env
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Recovering from an interrupted repository update
			✓ Checkout restored to its state before the update

			· Restarting the sync with the restored checkout

			· Syncing domfiles on <host>
			stage install
			"
		`);
		expect(result.stderr).toBe('$ domfiles sync install\n');
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.each(['index.check', 'index.w0', 'index.w1'])(
	'restores the checkout past a stale `%s.lock` left by an interrupted switch',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async (index) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);

		const { run } = await interruptSync(
			directory.path,
			['sync', '--core'],
			SWITCH_GATE,
			{ signal: 'SIGKILL', target: 'group' }
		);

		await run.done;
		await writeFile(
			join(
				directory.path,
				`home/.local/state/domfiles/update-${await readUpdateId(checkout)}.tmp/${index}.lock`
			),
			''
		);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Recovering from an interrupted repository update
			✓ Checkout restored to its state before the update

			· Restarting the sync with the restored checkout

			· Syncing domfiles on <host>
			stage install
			"
		`);
		expect(result.stderr).toBe('$ domfiles sync install\n');
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.each(['original', 'saved', 'updated'])(
	'updates the repository past a stale lock of the private `%s` ref',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async (name) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const refs = join(
			checkout,
			`.git/refs/domfiles-sync/${await readUpdateId(checkout)}`
		);

		await mkdir(refs, { recursive: true });
		await writeFile(join(refs, `${name}.lock`), '');
		await writeExecutable(
			join(directory.path, 'stubs/sleep'),
			LOCK_POLL_SLEEP_STUB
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
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
		await expect(lstat(join(refs, `${name}.lock`))).rejects.toMatchObject({
			code: 'ENOENT',
		});
	}
);

test.each(['original', 'saved', 'updated'])(
	'removes the private `%s` ref past a stale lock while recovery cleans up',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async (name) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);

		const { run } = await interruptSync(
			directory.path,
			['sync', '--core'],
			SWITCH_GATE,
			{ signal: 'SIGKILL', target: 'group' }
		);

		await run.done;
		await writeFile(
			join(
				checkout,
				`.git/refs/domfiles-sync/${await readUpdateId(checkout)}/${name}.lock`
			),
			''
		);
		await writeExecutable(
			join(directory.path, 'stubs/sleep'),
			LOCK_POLL_SLEEP_STUB
		);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Recovering from an interrupted repository update
			✓ Checkout restored to its state before the update

			· Restarting the sync with the restored checkout

			· Syncing domfiles on <host>
			stage install
			"
		`);
		expect(result.stderr).toBe('$ domfiles sync install\n');
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.each([
	{ signal: 'SIGHUP', status: 129 },
	{ signal: 'SIGINT', status: 130 },
] as const)(
	'restores the checkout after `$signal` to the sync group during the switch',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async ({ signal, status }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);

		const { run } = await interruptSync(
			directory.path,
			['sync', '--core'],
			SWITCH_GATE,
			{ signal, target: 'group' }
		);
		const result = await run.done;
		const stderr = omitSignalNotices(result.stderr);

		expect(result.status).toBe(status);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			✓ Checkout restored to its state before the update
			"
		`);
		expect(stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			× A signal interrupted the repository update
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.each([
	{
		label: 'an empty commit',
		readTree: (checkout: string) =>
			runGit(checkout, ['rev-parse', 'HEAD^{tree}']),
		status: ' M bar\nMM baz\nM  foo\n?? fred\n',
	},
	{
		label: 'a commit of the staged changes',
		readTree: (checkout: string) => runGit(checkout, ['write-tree']),
		status: ' M bar\n M baz\n?? fred\n',
	},
])(
	'keeps $label that moves `master` while the switch writes the index',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async ({ readTree, status }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const tree = readTree(checkout).trim();
		const stashes = runGit(checkout, ['stash', 'list', '--format=%H']);

		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			SWITCH_GATE
		);
		const commit = runGit(checkout, [
			'commit-tree',
			tree,
			'-p',
			'HEAD',
			'-m',
			'qux',
		]).trim();

		runGit(checkout, ['update-ref', 'refs/heads/master', commit]);
		await gated.release();

		const result = await gated.run.done;

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			✓ Changes restored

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
			fatal: update_ref failed for ref 'refs/heads/master': cannot lock ref 'refs/heads/master': is at <commit> but expected <commit>
			× \`master\` moved before sync could update it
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
			status,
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
	'stops recovery when it cannot read the tree of a moved `master`',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const injected = await injectFailure(directory.path, {
			git: ['rev-parse --quiet --verify refs/heads/master^{tree}'],
		});

		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			SWITCH_GATE,
			'gate',
			injected.env
		);
		const commit = runGit(checkout, [
			'commit-tree',
			'HEAD^{tree}',
			'-p',
			'HEAD',
			'-m',
			'qux',
		]).trim();

		runGit(checkout, ['update-ref', 'refs/heads/master', commit]);
		await gated.release();

		const result = await gated.run.done;

		expect(result.status).toBe(1);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			Sync could not compare the trees of \`master\` and the original commit
			The original commit is at \`refs/domfiles-sync/<id>/original\` and the updated working tree is at \`refs/domfiles-sync/<id>/updated\`
			In \`<directory>/domfiles\`, inspect the saved changes with
			git stash show -p refs/domfiles-sync/<id>/saved
			To reapply them on a clean checkout of the original commit, run
			git stash apply --index refs/domfiles-sync/<id>/saved
			To finish recovery, move unexpected files aside or resolve the reported issue, then rerun your sync command
			To keep the checkout as it is, remove \`~/.local/state/domfiles/update-<id>\` once you have verified your changes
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
			fatal: update_ref failed for ref 'refs/heads/master': cannot lock ref 'refs/heads/master': is at <commit> but expected <commit>
			× \`master\` moved before sync could update it
			× Recovery stopped before changing the checkout. Nothing was discarded
			"
		`);
		await expect(injected.readFailures()).resolves.toStrictEqual([
			'rev-parse --quiet --verify refs/heads/master^{tree}',
		]);
		expect(runGit(checkout, ['rev-parse', 'HEAD']).trim()).toBe(commit);
	}
);

test.each([
	{
		label: 'a commit that adds a file',
		listTree: (checkout: string) => {
			const blob = runGit(
				checkout,
				['hash-object', '-w', '--stdin'],
				'plugh\n'
			).trim();

			return `${runGit(checkout, ['ls-tree', 'HEAD'])}100644 blob ${blob}\tplugh\n`;
		},
	},
	{
		label: 'a commit of part of the staged changes',
		listTree: (checkout: string) => {
			const [info = ''] = runGit(checkout, [
				'ls-files',
				'--stage',
				'foo',
			]).split('\t');
			const [, blob = ''] = info.split(' ');

			return runGit(checkout, ['ls-tree', 'HEAD']).replace(
				/^(100644 blob )[0-9a-f]+(\tfoo)$/m,
				`$1${blob}$2`
			);
		},
	},
])(
	'stops recovery when `master` moves to $label while the switch writes the index',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async ({ listTree }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const id = await readUpdateId(checkout);
		const tree = runGit(checkout, ['mktree'], listTree(checkout)).trim();

		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			SWITCH_GATE
		);
		const commit = runGit(checkout, [
			'commit-tree',
			tree,
			'-p',
			'HEAD',
			'-m',
			'qux',
		]).trim();

		runGit(checkout, ['update-ref', 'refs/heads/master', commit]);
		await gated.release();

		const result = await gated.run.done;

		expect(result.status).toBe(1);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes
			The tree at the new tip of \`master\` differs from both the original tree and the saved index
			The original commit is at \`refs/domfiles-sync/<id>/original\` and the updated working tree is at \`refs/domfiles-sync/<id>/updated\`
			In \`<directory>/domfiles\`, inspect the saved changes with
			git stash show -p refs/domfiles-sync/<id>/saved
			To reapply them on a clean checkout of the original commit, run
			git stash apply --index refs/domfiles-sync/<id>/saved
			To finish recovery, move unexpected files aside or resolve the reported issue, then rerun your sync command
			To keep the checkout as it is, remove \`~/.local/state/domfiles/update-<id>\` once you have verified your changes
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
			fatal: update_ref failed for ref 'refs/heads/master': cannot lock ref 'refs/heads/master': is at <commit> but expected <commit>
			× \`master\` moved before sync could update it
			× Recovery stopped before changing the checkout. Nothing was discarded
			"
		`);
		expect(runGit(checkout, ['rev-parse', 'HEAD']).trim()).toBe(commit);

		const state = readCheckoutState(checkout);
		const rerun = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

		expect(rerun.status).toBe(1);
		expect(rerun.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Recovering from an interrupted repository update
			\`master\` points to a commit outside this update
			The original commit is at \`refs/domfiles-sync/<id>/original\` and the updated working tree is at \`refs/domfiles-sync/<id>/updated\`
			In \`<directory>/domfiles\`, inspect the saved changes with
			git stash show -p refs/domfiles-sync/<id>/saved
			To reapply them on a clean checkout of the original commit, run
			git stash apply --index refs/domfiles-sync/<id>/saved
			To finish recovery, move unexpected files aside or resolve the reported issue, then rerun your sync command
			To keep the checkout as it is, remove \`~/.local/state/domfiles/update-<id>\` once you have verified your changes
			"
		`);
		expect(rerun.stderr).toBe(
			'× Recovery stopped before changing the checkout. Nothing was discarded\n'
		);
		expect(readCheckoutState(checkout)).toStrictEqual(state);

		const { refs, ...leftovers } = await readUpdateLeftovers(
			directory.path,
			checkout
		);

		expect(leftovers).toStrictEqual({
			files: [`update-${id}`, `update-${id}.worktree`],
			worktrees: 2,
		});
		expect(refs.replaceAll(/^[\da-f]{40} /gm, '')).toBe(
			`commit\trefs/domfiles-sync/${id}/original\ncommit\trefs/domfiles-sync/${id}/saved\ncommit\trefs/domfiles-sync/${id}/updated\n`
		);
	}
);
