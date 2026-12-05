import type { FailureCase } from './fixtures.ts';
import {
	appendFile,
	lstat,
	mkdir,
	mkdtempDisposable,
	readdir,
	readFile,
	rename,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vite-plus/test';
import {
	createArgumentFailureStub,
	createRecoveryFixture,
	GIT_ENV,
	injectFailure,
	interruptSync,
	IS_ROOT,
	listChildProcesses,
	LOCK_WAITING_MESSAGE,
	numberedLines,
	pushUpstreamChange,
	readCheckoutState,
	readLog,
	readSyncHolder,
	readUpdatedState,
	readUpdateLeftovers,
	readUpdatePhase,
	RECOVERY_TEST_TIMEOUT,
	restrictModes,
	runCommand,
	runGit,
	stageEvents,
	startCommand,
	startGatedSync,
	waitForLine,
	waitForOutput,
	writeExecutable,
} from './fixtures.ts';

type IncompleteCheckCase = FailureCase & { message: string };

// Make `grep` report `garply` among the switch paths so recovery accepts the
// symlink there and leaves it for rollback. Other lookups use the real `grep`.
const FOREIGN_PARENT_GREP_STUB = `#!/bin/sh
PATH="\${PATH#*:}"

case "$*" in
  *' -- garply '*/switch.names)
    exit 0
    ;;
esac

exec grep "$@"
`;

// Match each line in which the shell, `find`, or Git reports an inaccessible
// path. Their wording and the number of lines differ between macOS and Linux.
const PERMISSION_DENIED_LINE = /^.*: Permission denied\n/gm;

// Recovery that stops before rollback prints `message`, then where the saved
// state is and how to finish or abandon recovery.
function formatStoppedRecovery(message: string) {
	return `
· Syncing domfiles on <host>

· Recovering from an interrupted repository update
${message}
The original commit is at \`refs/domfiles-sync/<id>/original\` and the updated working tree is at \`refs/domfiles-sync/<id>/updated\`
In \`<directory>/domfiles\`, inspect the saved changes with
git stash show -p refs/domfiles-sync/<id>/saved
To reapply them on a clean checkout of the original commit, run
git stash apply --index refs/domfiles-sync/<id>/saved
To finish recovery, move unexpected files aside or resolve the reported issue, then rerun your sync command
To keep the checkout as it is, remove \`~/.local/state/domfiles/update-<id>\` once you have verified your changes
`;
}

// Kill the core sync’s process group with `SIGKILL` at `gate`. By default the
// working tree has just been written. Apply any `local` edit before capturing
// the checkout state for the recovery assertions.
async function interruptSwitch(
	directory: string,
	{
		change,
		gate = 'read-tree [0-9a-f]*',
		local,
	}: {
		gate?: string;
		change?: (update: string) => Promise<void>;
		local?: (checkout: string) => Promise<void>;
	}
) {
	const checkout = await createRecoveryFixture(directory);

	if (change) {
		await pushUpstreamChange(directory, change);
	}

	const update = await interruptSync(directory, ['sync', '--core'], gate, {
		signal: 'SIGKILL',
		target: 'group',
	});

	await update.run.done;
	await local?.(checkout);

	return { checkout, interrupted: readCheckoutState(checkout) };
}

// Both checkouts start with an `install` stage that calls a `domlib` helper.
// Rename it upstream so either stage fails when paired with the other revision.
async function createRenamedHelperFixture(directory: string) {
	const checkout = await createRecoveryFixture(directory);
	const domlib = 'home/.local/share/domlib';
	const stagePath = 'home/.local/share/domfiles/sync/install';

	const addHelper = async (root: string) => {
		const stage = await readFile(join(root, stagePath), 'utf8');

		await appendFile(
			join(root, domlib),
			"\n__fixture_helper() {\n  printf 'helper old\\n'\n}\n"
		);
		await writeFile(
			join(root, stagePath),
			stage.replace(
				'sync_install() (\n',
				'sync_install() (\n  __fixture_helper\n'
			)
		);
	};

	await pushUpstreamChange(directory, addHelper);
	await addHelper(checkout);
	runGit(checkout, [
		'commit',
		'--quiet',
		'--only',
		'--message=qux',
		'--',
		domlib,
		stagePath,
	]);
	await pushUpstreamChange(directory, async (update) => {
		const library = await readFile(join(update, domlib), 'utf8');
		const stage = await readFile(join(update, stagePath), 'utf8');

		await writeFile(
			join(update, domlib),
			library.replace(
				"__fixture_helper() {\n  printf 'helper old\\n'\n}\n",
				"__fixture_helper_new() {\n  printf 'helper new\\n'\n}\n"
			)
		);
		await writeFile(
			join(update, stagePath),
			stage.replace('  __fixture_helper\n', '  __fixture_helper_new\n')
		);
	});

	return checkout;
}

// Locally, `plugh` points to `thud`, and `thud/xyzzy` is truncated. Upstream
// replaces the symlink with a directory. The file at `plugh/<added>` has the
// original contents of `thud/xyzzy`.
async function createSymlinkedParentFixture(directory: string, added: string) {
	const checkout = await createRecoveryFixture(directory);

	const addParent = async (root: string) => {
		await mkdir(join(root, 'thud'));
		await writeFile(join(root, 'thud/xyzzy'), 'xyzzy\nthud\n');
		await symlink('thud', join(root, 'plugh'));
	};

	await pushUpstreamChange(directory, addParent);
	await pushUpstreamChange(directory, async (update) => {
		await rm(join(update, 'plugh'));
		await mkdir(join(update, 'plugh'));
		await writeFile(join(update, 'plugh', added), 'xyzzy\nthud\n');
	});
	await addParent(checkout);
	runGit(checkout, ['add', '--', 'plugh', 'thud']);
	runGit(checkout, [
		'commit',
		'--quiet',
		'--only',
		'--message=qux',
		'--',
		'plugh',
		'thud',
	]);
	await writeFile(join(checkout, 'thud/xyzzy'), 'xyzzy\n');

	return checkout;
}

// Try recovery with the failure and file modes from `row`. Recovery must stop
// with `row.message` without naming a cause. The checkout and saved state must
// match their contents before the attempt.
async function stopsRecoveryWithoutCause(row: IncompleteCheckCase) {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-sync-')
	);
	const { checkout, interrupted } = await interruptSwitch(
		directory.path,
		row
	);
	const injected = await injectFailure(directory.path, row.failure);
	const restore = await restrictModes(checkout, row.modes);

	const result = await runCommand(
		directory.path,
		'domfiles',
		['sync', 'install'],
		injected.env
	).finally(restore);

	expect(result.status).toBe(1);
	expect(result.stderr.replaceAll(PERMISSION_DENIED_LINE, '')).toBe(
		'× Recovery stopped before changing the checkout. Nothing was discarded\n'
	);
	expect(result.stdout).toBe(formatStoppedRecovery(row.message));
	expect(readCheckoutState(checkout)).toStrictEqual(interrupted);
	await expect(injected.readFailures()).resolves.toHaveLength(
		injected.failures
	);
	await expect(
		readUpdateLeftovers(directory.path, checkout)
	).resolves.toMatchObject({
		files: expect.arrayContaining([
			expect.stringMatching(/^update-\d+-\d+$/),
		]),
		worktrees: 2,
	});
}

test.each([
	{
		failure: 'diff --quiet',
		label: 'the working tree with the index',
		stagedBaz: 'garply\n',
		status: ' M bar\nMM baz\nM  foo\n?? fred\n',
	},
	{
		failure: 'diff --cached --quiet',
		label: 'the index with `HEAD`',
		prepare: (checkout: string) => {
			runGit(checkout, ['add', '--update']);
		},
		stagedBaz: 'waldo\n',
		status: 'M  bar\nM  baz\nM  foo\n?? fred\n',
	},
])(
	'saves local changes without a warning when Git cannot compare $label',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async (row) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		row.prepare?.(checkout);

		const injected = await injectFailure(directory.path, {
			git: [row.failure],
		});

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			injected.env
		);

		expect(result.status).toBe(0);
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
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			✓ Repository updated
			✓ Changes restored

			· Restarting the sync after the update

			· Syncing domfiles on <host>

			· Fetching the latest changes
			✓ Up to date
			stage core
			"
		`);
		await expect(injected.readFailures()).resolves.toStrictEqual([
			row.failure,
		]);
		await expect(readUpdatedState(checkout)).resolves.toStrictEqual({
			branch: 'refs/heads/master\n',
			commits: 'baz\nbar\nfoo\n',
			files: {
				bar: 'grault\n',
				baz: 'waldo\n',
				foo: numberedLines('one', 'twenty'),
				stagedBaz: row.stagedBaz,
				stagedFoo: numberedLines('one', 'twenty'),
			},
			status: row.status,
		});
	}
);

test(
	'rolls back without claiming that `master` moved when Git cannot verify its tip',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);
		const injected = await injectFailure(directory.path, {
			git: [
				'update-ref -m * refs/heads/master *',
				'rev-parse --quiet --verify refs/heads/master',
			],
		});

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			injected.env
		);

		expect(result.status).toBe(0);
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
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Fetching the latest changes

			· Updating the repository
			▴ The repository contains uncommitted changes

			✓ Changes restored
			stage core
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(injected.readFailures()).resolves.toHaveLength(2);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.each<IncompleteCheckCase>([
	{
		failure: { git: ['symbolic-ref --quiet HEAD'] },
		label: 'Git cannot identify the branch named by `HEAD`',
		message: 'Sync could not identify the current branch',
	},
	{
		failure: { git: ['rev-parse --quiet --verify refs/heads/master'] },
		label: 'Git cannot resolve the tip of `master`',
		message: 'Sync could not resolve `master` to a commit',
	},
	{
		failure: {
			git: [
				'rev-parse --path-format=absolute --git-path CHERRY_PICK_HEAD *',
			],
		},
		label: 'Git cannot locate its operation markers',
		message:
			'Sync could not determine whether a Git operation is in progress',
	},
	{
		failure: { git: ['ls-files -v *'] },
		label: 'Git cannot check the index flags for skipped files',
		message: 'Sync could not check for files marked assume-unchanged',
	},
	{
		failure: { git: ['temp-index write-tree'] },
		label: 'Git cannot write a tree from the index copy',
		message: 'Sync could not verify the checkout’s index',
	},
	{
		failure: { git: ['diff-tree *'] },
		label: 'Git cannot compare the recorded working trees',
		message:
			'Sync could not compare the working tree with the versions saved by the update',
	},
	{
		failure: { git: ['cat-file --filters *', 'cat-file --filters *'] },
		label: 'Git cannot filter either saved version of a truncated file',
		local: async (checkout: string) => {
			await writeFile(join(checkout, 'foo'), 'one\n2\n3\n4');
		},
		message: 'Sync could not check `foo`',
	},
	{
		failure: {
			command: 'grep',
			stub: createArgumentFailureStub('*/dirty.w[01]'),
		},
		label: 'sync cannot look up a path in the recorded differences',
		message: 'Sync could not check `foo`',
	},
	{
		change: async (update: string) => {
			await rm(join(update, 'garply'), { recursive: true });
			await writeFile(join(update, 'garply'), 'xyzzy\n');
		},
		failure: {
			command: 'grep',
			stub: createArgumentFailureStub('*/switch.names'),
		},
		gate: 'temp-index read-tree -m -u *',
		label: 'sync cannot look up a directory entry in the switch list',
		message: 'Sync could not check `garply`',
	},
	{
		change: async (update: string) => {
			await writeFile(join(update, 'garply/thud'), 'xyzzy\n');
		},
		failure: {
			command: 'grep',
			stub: createArgumentFailureStub('*/switch.names'),
		},
		label: 'sync cannot check whether the switch changed a parent symlink',
		local: async (checkout: string) => {
			await rename(join(checkout, 'garply'), join(checkout, '../garply'));
			await symlink('../garply', join(checkout, 'garply'));
		},
		message: 'Sync could not check `garply/thud`',
	},
])(
	'stops before rollback and identifies the incomplete check when $label',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	stopsRecoveryWithoutCause
);

test.skipIf(IS_ROOT).each<IncompleteCheckCase>([
	{
		change: async (update: string) => {
			await writeFile(join(update, 'garply/thud'), 'xyzzy\n');
		},
		label: 'a switch path’s parent lacks search permission',
		message: 'Sync could not check `garply/thud`',
		modes: [{ mode: 0o600, path: 'garply' }],
	},
	{
		change: async (update: string) => {
			await rm(join(update, 'garply'), { recursive: true });
			await writeFile(join(update, 'garply'), 'xyzzy\n');
		},
		gate: 'temp-index read-tree -m -u *',
		label: 'a subdirectory of a switch path cannot be listed',
		local: async (checkout: string) => {
			await mkdir(join(checkout, 'garply/plugh'));
			await writeFile(join(checkout, 'garply/plugh/xyzzy'), 'xyzzy\n');
		},
		message: 'Sync could not check `garply`',
		modes: [{ mode: 0o300, path: 'garply/plugh' }],
	},
	{
		label: 'a file at a switch path is unreadable',
		message: 'Sync could not check `foo`',
		modes: [{ mode: 0o000, path: 'foo' }],
	},
])(
	'stops before rollback and names the switch path it cannot check when $label',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	stopsRecoveryWithoutCause
);

test.each([
	{
		label: '`HEAD` is detached',
		local: async (checkout: string) => {
			await Promise.resolve();
			runGit(checkout, ['update-ref', '--no-deref', 'HEAD', 'HEAD']);
		},
		message: 'The checkout is no longer on `master`',
	},
	{
		label: 'the tip of `master` matches neither recorded commit',
		local: async (checkout: string) => {
			await Promise.resolve();
			runGit(checkout, ['update-ref', 'refs/heads/master', 'HEAD^']);
		},
		message: '`master` points to a commit outside this update',
	},
	{
		label: 'Git’s merge marker is present',
		local: async (checkout: string) => {
			await writeFile(
				join(checkout, '.git/MERGE_HEAD'),
				runGit(checkout, ['rev-parse', 'HEAD'])
			);
		},
		message: 'Git may still have an operation in progress in this checkout',
	},
	{
		label: 'a tracked file is marked assume-unchanged',
		local: async (checkout: string) => {
			await Promise.resolve();
			runGit(checkout, ['update-index', '--assume-unchanged', 'bar']);
		},
		message:
			'The repository contains skipped files. Unskip them before restoring the original state',
	},
	{
		label: 'the index matches neither recorded tree',
		local: async (checkout: string) => {
			await Promise.resolve();
			runGit(checkout, ['add', 'fred']);
		},
		message: 'The index differs from both versions recorded by the update',
	},
	{
		change: async (update: string) => {
			await rm(join(update, 'garply'), { recursive: true });
			await writeFile(join(update, 'garply'), 'xyzzy\n');
		},
		gate: 'temp-index read-tree -m -u *',
		label: 'an unexpected file is inside a directory the switch would replace',
		local: async (checkout: string) => {
			await writeFile(join(checkout, 'garply/plugh'), 'plugh\n');
		},
		message:
			'`garply` contains a change the interrupted update cannot account for',
	},
	{
		change: async (update: string) => {
			await rm(join(update, 'garply'), { recursive: true });
			await writeFile(join(update, 'garply'), 'xyzzy\n');
		},
		gate: 'temp-index read-tree -m -u *',
		label: 'a filename with a newline is inside a directory the switch would replace',
		local: async (checkout: string) => {
			await writeFile(join(checkout, 'garply/waldo\nfoo'), 'plugh\n');
		},
		message:
			'`garply` contains a change the interrupted update cannot account for',
	},
	{
		change: async (update: string) => {
			await writeFile(join(update, 'garply/thud'), 'xyzzy\n');
		},
		label: 'an unexpected symlink occupies a parent directory',
		local: async (checkout: string) => {
			await rename(join(checkout, 'garply'), join(checkout, '../garply'));
			await symlink('../garply', join(checkout, 'garply'));
		},
		message:
			'Recovery expected a directory at `garply` and found a file or symlink there',
	},
])(
	'stops before rollback and reports why when $label',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async (row) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const { checkout, interrupted } = await interruptSwitch(
			directory.path,
			row
		);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		expect(result.status).toBe(1);
		expect(result.stderr).toBe(
			'× Recovery stopped before changing the checkout. Nothing was discarded\n'
		);
		expect(result.stdout).toBe(formatStoppedRecovery(row.message));
		expect(readCheckoutState(checkout)).toStrictEqual(interrupted);
	}
);

test.each(['xyzzy', 'waldo'])(
	'keeps a symlink target’s unstaged edit while rolling back an added `plugh/%s`',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async (added) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createSymlinkedParentFixture(
			directory.path,
			added
		);
		const before = readCheckoutState(checkout);

		const update = await interruptSync(
			directory.path,
			['sync', '--core'],
			'temp-index read-tree -m -u *',
			{ signal: 'SIGKILL', target: 'group' }
		);

		await update.run.done;

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stderr).toBe('$ domfiles sync install\n');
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
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readFile(join(checkout, 'thud/xyzzy'), 'utf8')
		).resolves.toBe('xyzzy\n');
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'restores the original directory and its file after the switch replaced them',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		await pushUpstreamChange(directory.path, async (update) => {
			await rm(join(update, 'garply'), { recursive: true });
			await writeFile(join(update, 'garply'), 'xyzzy\n');
		});

		const before = readCheckoutState(checkout);
		const update = await interruptSync(
			directory.path,
			['sync', '--core'],
			'read-tree [0-9a-f]*',
			{ signal: 'SIGKILL', target: 'group' }
		);

		await update.run.done;

		const interrupted = await lstat(join(checkout, 'garply'));
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		expect(interrupted.isFile()).toBe(true);
		expect(result.status).toBe(0);
		expect(result.stderr).toBe('$ domfiles sync install\n');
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
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readFile(join(checkout, 'garply/waldo'), 'utf8')
		).resolves.toBe('waldo\n');
	}
);

test(
	'rolls back a switch that stopped before creating an added file’s parent',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		await pushUpstreamChange(directory.path, async (update) => {
			await mkdir(join(update, 'plugh'));
			await writeFile(join(update, 'plugh/xyzzy'), 'xyzzy\n');
		});

		const before = readCheckoutState(checkout);
		const update = await interruptSync(
			directory.path,
			['sync', '--core'],
			'temp-index read-tree -m -u *',
			{ signal: 'SIGKILL', target: 'group' }
		);

		await update.run.done;

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stderr).toBe('$ domfiles sync install\n');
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
		expect(readCheckoutState(checkout)).toStrictEqual(before);
	}
);

test(
	'stops an active rollback before restoring a file through a parent symlink',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const moved = join(directory.path, 'garply');
		const { checkout } = await interruptSwitch(directory.path, {
			change: async (update) => {
				await rm(join(update, 'garply/waldo'));
				await mkdir(join(update, 'garply/waldo'));
				await writeFile(join(update, 'garply/waldo/xyzzy'), 'xyzzy\n');
			},
			local: async (root) => {
				await rename(join(root, 'garply'), moved);
				await symlink('../garply', join(root, 'garply'));
				await rm(join(moved, 'waldo/xyzzy'));
				await mkdir(join(moved, 'waldo/plugh'));
			},
		});

		await writeExecutable(
			join(directory.path, 'stubs/grep'),
			FOREIGN_PARENT_GREP_STUB
		);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);
		const parent = await lstat(join(checkout, 'garply'));

		expect(result.status).toBe(1);
		expect(result.stderr).toBe(
			'× Recovery could not finish restoring the checkout. The saved state is intact\n'
		);
		expect(result.stdout).toMatchInlineSnapshot(`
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
		expect(parent.isSymbolicLink()).toBe(true);
		await expect(readdir(join(moved, 'waldo'))).resolves.toStrictEqual([
			'plugh',
		]);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toMatchObject({
			files: expect.arrayContaining([
				expect.stringMatching(/^update-\d+-\d+$/),
			]),
			worktrees: 2,
		});
	}
);

test(
	'restarts after recovery moves `master` back to the commit the waiter sampled',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);
		const original = runGit(checkout, ['rev-parse', 'refs/heads/master']);
		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			'update-ref -m * refs/heads/master *'
		);
		const owner = gated.run.pid ?? 0;
		const waiter = startCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);

		// Let Git move `master` while the owner can’t write the `switched`
		// marker, then end the owner.
		process.kill(owner, 'SIGSTOP');
		await gated.release();
		await vi.waitFor(
			() => {
				expect(
					runGit(checkout, ['rev-parse', 'refs/heads/master'])
				).not.toBe(original);
			},
			{ interval: 50, timeout: RECOVERY_TEST_TIMEOUT }
		);
		process.kill(owner, 'SIGKILL');

		const result = await waiter.done;

		expect(result.status).toBe(0);
		expect(result.stderr).toBe('$ domfiles sync install\n');
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish
			The previous sync left no result. Starting this run

			· Recovering from an interrupted repository update
			✓ Checkout restored to its state before the update

			· Restarting the sync with the restored checkout

			· Syncing domfiles on <host>
			stage install
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
	}
);

test(
	'reloads the restored code after recovering a switch whose files it loaded',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRenamedHelperFixture(directory.path);
		const before = readCheckoutState(checkout);
		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			'update-ref -m * refs/heads/master *'
		);
		const library = await readFile(
			join(checkout, 'home/.local/share/domlib'),
			'utf8'
		);
		const waiter = startCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);
		process.kill(-(gated.run.pid ?? 0), 'SIGKILL');

		const result = await waiter.done;
		const second = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		expect(library).toContain('__fixture_helper_new');
		expect(result.status).toBe(0);
		expect(result.stderr).toBe('$ domfiles sync install\n');
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish
			The previous sync left no result. Starting this run

			· Recovering from an interrupted repository update
			✓ Checkout restored to its state before the update

			· Restarting the sync with the restored checkout

			· Syncing domfiles on <host>
			helper old
			stage install
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		expect(second.status).toBe(0);
		expect(second.stderr).toBe('');
		expect(second.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			helper old
			stage install
			"
		`);
	}
);

test(
	'skips the restart when an earlier recovery already rolled back the switch',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);
		const update = await interruptSync(
			directory.path,
			['sync', '--core'],
			'read-tree [0-9a-f]*',
			{ signal: 'SIGKILL', target: 'group' }
		);

		await update.run.done;

		const recovery = await interruptSync(
			directory.path,
			['sync', 'install'],
			'update-ref -d *',
			{ signal: 'SIGKILL', target: 'group' },
			'cleanup'
		);

		await recovery.run.done;

		const phase = await readUpdatePhase(directory.path, checkout);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		expect(phase).toBe('restored');
		expect(result.status).toBe(0);
		expect(result.stderr).toBe('');
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Recovering from an interrupted repository update
			✓ Checkout restored to its state before the update
			stage install
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'keeps the lock across the restart after recovery rolls back a switch',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);

		await createRecoveryFixture(directory.path);

		const gate = join(directory.path, 'stage.gate');
		const log = join(directory.path, 'stages.log');
		const env = { ...GIT_ENV, STAGE_GATE: gate, STAGE_LOG: log };

		await writeFile(log, '');

		const gated = await startGatedSync(
			directory.path,
			['sync', '--core'],
			'read-tree [0-9a-f]*'
		);
		const waiter = startCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			env
		);

		await waitForOutput(waiter, LOCK_WAITING_MESSAGE);

		const holders = listChildProcesses(waiter.pid ?? 0);

		process.kill(-(gated.run.pid ?? 0), 'SIGKILL');
		await waitForLine(log, `start install ${waiter.pid}`);

		const holder = await readSyncHolder(directory.path);
		const third = startCommand(
			directory.path,
			'domfiles',
			['sync', 'setup'],
			env
		);

		await waitForOutput(third, LOCK_WAITING_MESSAGE);
		await writeFile(gate, '');

		const result = await waiter.done;
		const thirdResult = await third.done;
		const events = await readLog(log);

		expect(result.status).toBe(0);
		expect(result.stderr).toBe('$ domfiles sync install\n');
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish
			The previous sync left no result. Starting this run

			· Recovering from an interrupted repository update
			✓ Checkout restored to its state before the update

			· Restarting the sync with the restored checkout

			· Syncing domfiles on <host>
			stage install
			"
		`);
		expect(holders).toContain(holder);
		expect(thirdResult.status).toBe(0);
		expect(thirdResult.stderr).toBe('');
		expect(thirdResult.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>
			▴ Waiting for another sync to finish
			stage setup
			"
		`);
		expect(events).not.toContainEqual(expect.stringMatching(/^holder \S/));
		expect(stageEvents(events)).toStrictEqual([
			`start install ${waiter.pid}`,
			`end install ${waiter.pid}`,
			`start setup ${third.pid}`,
			`end setup ${third.pid}`,
		]);
	}
);
