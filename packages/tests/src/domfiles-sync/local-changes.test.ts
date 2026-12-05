import type { FailureCase } from './fixtures.ts';
import {
	appendFile,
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
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import {
	createArgumentFailureStub,
	createRecoveryFixture,
	GIT_ENV,
	injectFailure,
	interruptSync,
	IS_ROOT,
	numberedLines,
	pushUpstreamChange,
	readCheckoutState,
	readUpdatedState,
	readUpdateLeftovers,
	RECOVERY_TEST_TIMEOUT,
	restrictModes,
	runCommand,
	runGit,
	startGatedSync,
	writeExecutable,
} from './fixtures.ts';

const CASE_RENAMES = [
	{ added: 'Grault', from: 'grault', to: 'Grault' },
	{ added: 'Garply/waldo', from: 'garply', to: 'Garply' },
];

// Check the fixture filesystem directly to see whether names that differ only
// in case refer to the same file.
const FOLDS_CASE = await (async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-sync-')
	);

	await writeFile(join(directory.path, 'foo'), '');

	try {
		await lstat(join(directory.path, 'FOO'));

		return true;
	} catch {
		return false;
	}
})();

async function readEntry(path: string) {
	const stats = await lstat(path);

	return stats.isSymbolicLink()
		? { link: await readlink(path) }
		: { content: await readFile(path, 'utf8') };
}

// Git can leave a directory’s old spelling on disk when it holds an ignored
// file. Reproduce that state with `Garply` in the index and `garply` on disk.
// Upstream has renamed the directory and added `Garply/plugh`.
async function createRespelledFixture(directory: string) {
	const checkout = await createRecoveryFixture(directory);

	await pushUpstreamChange(directory, async (update) => {
		runGit(update, ['mv', 'garply', 'thud']);
		runGit(update, ['mv', 'thud', 'Garply']);
		await writeFile(join(update, 'Garply/plugh'), 'plugh\n');
	});

	respellTrackedEntry(checkout, 'garply', 'Garply');

	return checkout;
}

// Rename the top-level entry from `from` to `to` in the commit and index. Keep
// the old spelling on disk.
function respellTrackedEntry(checkout: string, from: string, to: string) {
	const listing = runGit(checkout, ['ls-tree', 'HEAD']);
	const tree = runGit(
		checkout,
		['mktree'],
		listing.replace(`\t${from}\n`, `\t${to}\n`)
	).trim();
	const commit = runGit(checkout, [
		'commit-tree',
		tree,
		'-p',
		'HEAD',
		'-m',
		'thud',
	]).trim();
	const entries = runGit(checkout, ['ls-files', '--stage', '--', from])
		.split('\n')
		.filter(Boolean);

	runGit(checkout, ['update-ref', 'refs/heads/master', commit]);

	for (const entry of entries) {
		const [info = '', path = ''] = entry.split('\t');
		const [mode = '', blob = ''] = info.split(' ');

		runGit(checkout, ['rm', '--cached', '--quiet', '--', path]);
		runGit(checkout, [
			'update-index',
			'--add',
			'--cacheinfo',
			`${mode},${blob},${to}${path.slice(from.length)}`,
		]);
	}
}

async function readGarplySpellings(checkout: string) {
	const entries = await readdir(checkout);

	return entries.filter((entry) => entry.toLowerCase() === 'garply');
}

// Git names a skipped commit by an abbreviated ID, which changes between runs.
function replaceSkippedCommit(stderr: string) {
	return stderr.replace(
		/(?<=^warning: skipped previously applied commit )[\da-f]+$/m,
		'<commit>'
	);
}

async function skipsSwitchWithoutCheckoutChange({
	change,
	failure,
	local,
	modes,
}: FailureCase) {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-sync-')
	);
	const checkout = await createRecoveryFixture(directory.path);

	if (change) {
		await pushUpstreamChange(directory.path, change);
	}

	await local?.(checkout);

	const before = readCheckoutState(checkout);
	const injected = await injectFailure(directory.path, failure);
	const gated = await startGatedSync(
		directory.path,
		['sync', '--core'],
		'rebase *',
		'gate',
		injected.env
	);

	// Apply the case’s file modes once core sync has saved the changes.
	const restore = await restrictModes(checkout, modes);

	await gated.release();

	const result = await gated.run.done.finally(restore);

	expect(result.status).toBe(0);
	expect(result.stderr).toMatchSnapshot();
	expect(result.stdout).toMatchSnapshot();
	expect(readCheckoutState(checkout)).toStrictEqual(before);
	await expect(injected.readFailures()).resolves.toHaveLength(
		injected.failures
	);
	await expect(injected.readCommands()).resolves.not.toMatch(
		/^temp-index read-tree -m -u /m
	);
	await expect(
		readUpdateLeftovers(directory.path, checkout)
	).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
}

test.each([
	{
		change: async (update: string) => {
			await mkdir(join(update, 'plugh'));
			await writeFile(join(update, 'plugh/xyzzy'), 'xyzzy\n');
		},
		label: 'adds a file in a new directory',
		path: 'plugh/xyzzy',
	},
	{
		change: async (update: string) => {
			await writeFile(join(update, 'garply/thud'), 'xyzzy\n');
		},
		label: 'adds a file in an existing directory',
		path: 'garply/thud',
	},
	{
		change: async (update: string) => {
			await rm(join(update, 'grault'));
			await mkdir(join(update, 'grault'));
			await writeFile(join(update, 'grault/xyzzy'), 'xyzzy\n');
		},
		label: 'replaces a tracked file with a directory',
		path: 'grault/xyzzy',
	},
	{
		change: async (update: string) => {
			await rm(join(update, 'garply'), { recursive: true });
			await writeFile(join(update, 'garply'), 'xyzzy\n');
		},
		label: 'replaces a directory of tracked files with a file',
		path: 'garply',
	},
	{
		change: async (update: string) => {
			await writeFile(join(update, 'plugh'), 'xyzzy\n');
		},
		label: 'replaces an empty local directory with a file',
		local: async (checkout: string) => {
			await mkdir(join(checkout, 'plugh/xyzzy'), { recursive: true });
		},
		path: 'plugh',
	},
])(
	'preserves local changes when the update $label',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async ({ change, local, path }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const stashes = runGit(checkout, ['stash', 'list', '--format=%H']);

		await pushUpstreamChange(directory.path, change);
		await local?.(checkout);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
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
		await expect(readFile(join(checkout, path), 'utf8')).resolves.toBe(
			'xyzzy\n'
		);
		expect(runGit(checkout, ['log', '--format=%s'])).toBe(
			'baz\nqux\nbar\nfoo\n'
		);
		expect(runGit(checkout, ['status', '--porcelain'])).toBe(
			' M bar\nMM baz\nM  foo\n?? fred\n'
		);
		expect(runGit(checkout, ['stash', 'list', '--format=%H'])).toBe(
			stashes
		);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.each([
	{
		change: async (update: string) => {
			await mkdir(join(update, 'plugh'));
			await writeFile(join(update, 'plugh/xyzzy'), 'xyzzy\n');
		},
		entry: 'plugh',
		label: 'an ignored file where the update needs a parent directory',
		local: async (checkout: string) => {
			await writeFile(join(checkout, 'plugh'), 'plugh\n');
		},
		message:
			'Creating a directory for `plugh/xyzzy` would overwrite the local file or symlink at `plugh`. Even if Git ignores it, move it outside the checkout and rerun your sync command',
	},
	{
		change: async (update: string) => {
			await mkdir(join(update, 'plugh'));
			await writeFile(join(update, 'plugh/xyzzy'), 'xyzzy\n');
		},
		entry: 'plugh',
		label: 'an ignored symlink to a directory where the update needs a parent directory',
		local: async (checkout: string, outside: string) => {
			await symlink(outside, join(checkout, 'plugh'));
		},
		message:
			'Creating a directory for `plugh/xyzzy` would overwrite the local file or symlink at `plugh`. Even if Git ignores it, move it outside the checkout and rerun your sync command',
	},
	{
		change: async (update: string) => {
			await rm(join(update, 'garply'), { recursive: true });
			await writeFile(join(update, 'garply'), 'xyzzy\n');
		},
		entry: 'garply/plugh',
		label: 'an ignored file inside a directory the update replaces',
		local: async (checkout: string) => {
			await writeFile(join(checkout, 'garply/plugh'), 'plugh\n');
		},
		message:
			'Replacing the directory `garply` with a file would delete the local file or symlink at `garply/plugh`. Even if Git ignores it, move it outside the checkout and rerun your sync command',
	},
	{
		change: async (update: string) => {
			await writeFile(join(update, 'plugh'), 'xyzzy\n');
		},
		entry: 'plugh',
		label: 'an ignored symlink at a path the update adds',
		local: async (checkout: string, outside: string) => {
			await symlink(outside, join(checkout, 'plugh'));
		},
		message:
			'The update would overwrite a local file or symlink at `plugh`. Even if Git ignores it, move it outside the checkout and rerun your sync command',
	},
	{
		change: async (update: string) => {
			await writeFile(join(update, 'pl*gh'), 'xyzzy\n');
		},
		entry: 'pl*gh',
		label: 'an untracked filename containing `*`',
		local: async (checkout: string) => {
			await writeFile(join(checkout, 'pl*gh'), 'plugh\n');
		},
		message:
			'The update would overwrite a local file or symlink at `pl*gh`. Even if Git ignores it, move it outside the checkout and rerun your sync command',
	},
	{
		change: async (update: string) => {
			await rm(join(update, 'garply'), { recursive: true });
			await writeFile(join(update, 'garply'), 'xyzzy\n');
		},
		entry: 'garply/plugh/xyzzy',
		label: 'a nested repository as a single untracked directory',
		local: async (checkout: string) => {
			await mkdir(join(checkout, 'garply/plugh'));
			runGit(join(checkout, 'garply/plugh'), ['init', '--quiet']);
			await writeFile(join(checkout, 'garply/plugh/xyzzy'), 'xyzzy\n');
		},
		message:
			'Replacing the directory `garply` with a file would delete the untracked directory `garply/plugh/` and its contents. Even if Git ignores it, move it outside the checkout and rerun your sync command',
	},
	{
		change: async (update: string) => {
			await rm(join(update, 'garply'), { recursive: true });
			await writeFile(join(update, 'garply'), 'xyzzy\n');
		},
		entry: 'garply/plugh\t',
		label: 'a filename ending in a tab inside a directory the update replaces',
		local: async (checkout: string) => {
			await writeFile(join(checkout, 'garply/plugh\t'), 'plugh\n');
		},
		message:
			'Replacing the directory `garply` with a file would delete the local file or symlink at `garply/plugh\t`. Even if Git ignores it, move it outside the checkout and rerun your sync command',
	},
	{
		change: async (update: string) => {
			await rm(join(update, 'garply'), { recursive: true });
			await writeFile(join(update, 'garply'), 'xyzzy\n');
		},
		entry: 'garply/\tplugh',
		label: 'a filename starting with a tab inside a directory the update replaces',
		local: async (checkout: string) => {
			await writeFile(join(checkout, 'garply/\tplugh'), 'plugh\n');
		},
		message:
			'Replacing the directory `garply` with a file would delete the local file or symlink at `garply/\tplugh`. Even if Git ignores it, move it outside the checkout and rerun your sync command',
	},
])(
	'reports $label and skips the switch',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async ({ change, entry, local, message }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const outside = join(directory.path, 'outside');

		await mkdir(outside);
		await pushUpstreamChange(directory.path, change);
		await local(checkout, outside);
		await appendFile(
			join(checkout, '.git/info/exclude'),
			'/plugh\n/garply/plugh\n'
		);

		const before = readCheckoutState(checkout);
		const entryBefore = await readEntry(join(checkout, entry));
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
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
		expect(result.stdout).toBe(`
· Syncing domfiles on <host>

· Fetching the latest changes

· Updating the repository
▴ The repository contains uncommitted changes
${message}
✓ Local changes kept
stage core
`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(readEntry(join(checkout, entry))).resolves.toStrictEqual(
			entryBefore
		);
		await expect(readdir(outside)).resolves.toStrictEqual([]);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.runIf(FOLDS_CASE).each(CASE_RENAMES)(
	'refuses to rename `$from` to `$to` on a case-insensitive filesystem',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async ({ added, from, to }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		await pushUpstreamChange(directory.path, async (update) => {
			await Promise.resolve();
			runGit(update, ['mv', from, 'thud']);
			runGit(update, ['mv', 'thud', to]);
		});

		const before = readCheckoutState(checkout);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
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
		expect(result.stdout).toBe(`
· Syncing domfiles on <host>

· Fetching the latest changes

· Updating the repository
▴ The repository contains uncommitted changes
Sync cannot add \`${added}\` because \`${to}\` has a different spelling on disk. Back up any ignored files you need because Git can overwrite them. Update this checkout directly with Git
✓ Local changes kept
stage core
`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.skipIf(FOLDS_CASE).each(CASE_RENAMES)(
	'renames `$from` to `$to` on a case-sensitive filesystem',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async ({ added, from, to }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		await pushUpstreamChange(directory.path, async (update) => {
			await Promise.resolve();
			runGit(update, ['mv', from, 'thud']);
			runGit(update, ['mv', 'thud', to]);
		});

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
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
		expect(runGit(checkout, ['ls-files', '--', from, to])).toBe(
			`${added}\n`
		);
		expect(runGit(checkout, ['log', '--format=%s'])).toBe(
			'baz\nqux\nbar\nfoo\n'
		);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'keeps the completed update if `SIGKILL` interrupts the write to `ORIG_HEAD`',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		runGit(checkout, ['update-ref', 'ORIG_HEAD', 'HEAD^']);

		const stale = runGit(checkout, ['rev-parse', 'ORIG_HEAD']);
		const update = await interruptSync(
			directory.path,
			['sync', '--core'],
			'update-ref ORIG_HEAD *',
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
		expect(result.stderr).toBe('');
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			· Syncing domfiles on <host>

			· Recovering from an interrupted repository update
			✓ Completed update kept
			stage install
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
		expect(runGit(checkout, ['rev-parse', 'ORIG_HEAD'])).toBe(stale);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.runIf(FOLDS_CASE)(
	'keeps the parent directory’s spelling on disk when adding a file',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRespelledFixture(directory.path);
		const stashes = runGit(checkout, ['stash', 'list', '--format=%H']);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			Rebasing (1/2)
			Rebasing (2/2)
			dropping <commit> thud -- patch contents already upstream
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
		expect(runGit(checkout, ['ls-files', '--', 'Garply'])).toBe(
			'Garply/plugh\nGarply/waldo\n'
		);
		await expect(readGarplySpellings(checkout)).resolves.toStrictEqual([
			'garply',
		]);
		await expect(
			readFile(join(checkout, 'garply/plugh'), 'utf8')
		).resolves.toBe('plugh\n');
		expect(runGit(checkout, ['log', '--format=%s'])).toBe(
			'baz\nqux\nbar\nfoo\n'
		);
		expect(runGit(checkout, ['status', '--porcelain'])).toBe(
			' M bar\nMM baz\nM  foo\n?? fred\n'
		);
		expect(runGit(checkout, ['stash', 'list', '--format=%H'])).toBe(
			stashes
		);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.runIf(FOLDS_CASE)(
	'keeps the parent directory’s spelling on disk when rolling back an added file',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRespelledFixture(directory.path);
		const before = readCheckoutState(checkout);

		const update = await interruptSync(
			directory.path,
			['sync', '--core'],
			'read-tree [0-9a-f]*',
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
		expect(result.stderr).toMatchInlineSnapshot(`
			"$ domfiles sync install
			"
		`);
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
		await expect(readGarplySpellings(checkout)).resolves.toStrictEqual([
			'garply',
		]);
		await expect(
			lstat(join(checkout, 'garply/plugh'))
		).rejects.toMatchObject({ code: 'ENOENT' });
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.runIf(FOLDS_CASE).each([
	{
		added: 'garply/waldo',
		label: 'at the added path',
		prepare: async (directory: string) => {
			const checkout = await createRecoveryFixture(directory);

			await pushUpstreamChange(directory, async (update) => {
				await Promise.resolve();
				runGit(update, ['mv', 'garply', 'thud']);
				runGit(update, ['mv', 'thud', 'Garply']);
			});
			await pushUpstreamChange(directory, async (update) => {
				await Promise.resolve();
				runGit(update, ['mv', 'Garply', 'thud']);
				runGit(update, ['mv', 'thud', 'garply']);
			});
			respellTrackedEntry(checkout, 'garply', 'Garply');

			return checkout;
		},
		tracked: 'garply/waldo',
	},
	{
		added: 'grault/xyzzy',
		label: 'where the update needs a parent directory',
		prepare: async (directory: string) => {
			const checkout = await createRecoveryFixture(directory);

			await pushUpstreamChange(directory, async (update) => {
				await Promise.resolve();
				runGit(update, ['mv', 'grault', 'thud']);
				runGit(update, ['mv', 'thud', 'Grault']);
			});
			await pushUpstreamChange(directory, async (update) => {
				await rm(join(update, 'Grault'));
				await mkdir(join(update, 'grault'));
				await writeFile(join(update, 'grault/xyzzy'), 'xyzzy\n');
			});
			respellTrackedEntry(checkout, 'grault', 'Grault');

			return checkout;
		},
		tracked: 'grault',
	},
])(
	'reports a possible spelling difference for a tracked file $label',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async ({ added, prepare, tracked }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await prepare(directory.path);
		const before = readCheckoutState(checkout);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(replaceSkippedCommit(result.stderr)).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			warning: skipped previously applied commit <commit>
			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			$ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			× Failed to update the repository
			"
		`);
		expect(result.stdout).toBe(`
· Syncing domfiles on <host>

· Fetching the latest changes

· Updating the repository
▴ The repository contains uncommitted changes
Sync cannot add \`${added}\` because \`${tracked}\` is in the way. Git did not list it as untracked and may track it under another spelling. Back up any ignored files you need because Git can overwrite them. Update this checkout directly with Git
✓ Local changes kept
stage core
`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'omits the cause when Git cannot list untracked paths',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		await writeFile(join(checkout, 'qux'), 'plugh\n');
		await writeExecutable(
			join(directory.path, 'stubs/git'),
			`#!/bin/sh
PATH="\${PATH#*:}"

for param do
  if [ "$param" = --others ]; then
    exit 128
  fi
done

exec git "$@"
`
		);

		const before = readCheckoutState(checkout);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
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
			✓ Local changes kept
			stage core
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

test.runIf(FOLDS_CASE)(
	'omits the cause when a line of an untracked filename matches a tracked path',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		await pushUpstreamChange(directory.path, async (update) => {
			await Promise.resolve();
			runGit(update, ['mv', 'grault', 'thud']);
			runGit(update, ['mv', 'thud', 'Grault']);
		});
		await pushUpstreamChange(directory.path, async (update) => {
			await rm(join(update, 'Grault'));
			await mkdir(join(update, 'grault'));
			await writeFile(join(update, 'grault/xyzzy'), 'xyzzy\n');
		});
		respellTrackedEntry(checkout, 'grault', 'Grault');
		await writeFile(join(checkout, 'plugh\ngrault'), 'plugh\n');

		const before = readCheckoutState(checkout);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(replaceSkippedCommit(result.stderr)).toMatchInlineSnapshot(`
			"$ git -C <directory>/domfiles fetch --quiet
			$ git -C <directory>/domfiles merge-base --is-ancestor '@{u}' HEAD
			$ git -C <directory>/domfiles stash create
			$ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master
			warning: skipped previously applied commit <commit>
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
			✓ Local changes kept
			stage core
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
	}
);

test(
	'omits the cause when Git lists an untracked filename containing a newline',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);

		await writeFile(join(checkout, 'qux'), 'plugh\n');
		await writeFile(join(checkout, 'plugh\nqux'), 'plugh\n');

		const before = readCheckoutState(checkout);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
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
			✓ Local changes kept
			stage core
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(readFile(join(checkout, 'qux'), 'utf8')).resolves.toBe(
			'plugh\n'
		);
	}
);

test(
	'omits the cause when a nested repository contains a filename with a newline',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		const checkout = await createRecoveryFixture(directory.path);
		const nested = join(checkout, 'garply/plugh');

		await pushUpstreamChange(directory.path, async (update) => {
			await rm(join(update, 'garply'), { recursive: true });
			await writeFile(join(update, 'garply'), 'xyzzy\n');
		});
		await mkdir(nested);
		runGit(nested, ['init', '--quiet']);
		await writeFile(join(nested, 'xyzzy\nthud'), 'xyzzy\n');

		const before = readCheckoutState(checkout);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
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
			✓ Local changes kept
			stage core
			"
		`);
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readFile(join(nested, 'xyzzy\nthud'), 'utf8')
		).resolves.toBe('xyzzy\n');
	}
);

test.each([
	{
		failure: { git: ['temp-index write-tree'] },
		label: 'Git cannot write a tree from the index copy',
	},
	{
		failure: { git: ['temp-index update-index -q --refresh'] },
		label: 'Git cannot refresh the comparison index',
	},
	{
		failure: {
			command: 'grep',
			stub: createArgumentFailureStub('*/dirty.w0'),
		},
		label: 'sync cannot look up a path in the recorded differences',
	},
	{
		change: async (update: string) => {
			await mkdir(join(update, 'plugh'));
			await writeFile(join(update, 'plugh/xyzzy'), 'xyzzy\n');
		},
		failure: {
			command: 'grep',
			stub: createArgumentFailureStub('*/switch.removed'),
		},
		label: 'sync cannot look up a parent in the list of removals',
		local: async (checkout: string) => {
			await writeFile(join(checkout, 'plugh'), 'plugh\n');
		},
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
		label: 'sync cannot look up a directory entry in the switch list',
	},
])(
	'skips the switch without reporting a checkout change when $label',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	skipsSwitchWithoutCheckoutChange
);

test.skipIf(IS_ROOT).each<FailureCase>([
	{
		change: async (update: string) => {
			await writeFile(join(update, 'plugh'), 'xyzzy\n');
		},
		failure: {
			command: 'mv',

			// Make the first `switch.untracked` file unreadable after `mv`
			// succeeds. Log that move in `FAILURE_LOG`.
			stub: `#!/bin/sh
PATH="\${PATH#*:}"
mv "$@" || exit

for param do
  target="$param"
done

case "$target" in
  */switch.untracked)
    if [ ! -s "$FAILURE_LOG" ]; then
      chmod 000 "$target"
      printf 'mv %s\\n' "$*" >> "$FAILURE_LOG"
    fi
    ;;
esac
`,
		},
		label: 'sync cannot read its list of untracked paths',
		local: async (checkout: string) => {
			await writeFile(join(checkout, 'plugh'), 'plugh\n');
		},
	},
	{
		change: async (update: string) => {
			await mkdir(join(update, 'plugh'));
			await writeFile(join(update, 'plugh/xyzzy'), 'xyzzy\n');
		},
		label: 'an added path’s parent is searchable but unreadable',
		local: async (checkout: string) => {
			await mkdir(join(checkout, 'plugh'));
			await writeFile(join(checkout, 'plugh/xyzzy'), 'plugh\n');
		},
		modes: [{ mode: 0o311, path: 'plugh' }],
	},
	{
		change: async (update: string) => {
			await mkdir(join(update, 'plugh'));
			await writeFile(join(update, 'plugh/xyzzy'), 'xyzzy\n');
		},
		label: 'an unreadable directory contains a file literally named `*`',
		local: async (checkout: string) => {
			await mkdir(join(checkout, 'plugh'));
			await writeFile(join(checkout, 'plugh/xyzzy'), 'plugh\n');
			await writeFile(join(checkout, 'plugh/*'), 'plugh\n');
		},
		modes: [{ mode: 0o311, path: 'plugh' }],
	},
	{
		change: async (update: string) => {
			await mkdir(join(update, 'plugh'));
			await writeFile(join(update, 'plugh/xyzzy'), 'xyzzy\n');
		},
		label: 'an added path’s parent lacks search permission',
		local: async (checkout: string) => {
			await mkdir(join(checkout, 'plugh'));
		},
		modes: [{ mode: 0o600, path: 'plugh' }],
	},
	{
		change: async (update: string) => {
			await writeFile(join(update, 'garply/waldo'), 'xyzzy\n');
		},
		label: 'a changed file’s parent lacks search permission',
		modes: [{ mode: 0o600, path: 'garply' }],
	},
	{
		change: async (update: string) => {
			await writeFile(join(update, 'grault'), 'xyzzy\n');
		},
		label: 'a changed file lacks read permission',
		modes: [{ mode: 0o000, path: 'grault' }],
	},
])(
	'skips the switch without reporting a checkout change when $label',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	skipsSwitchWithoutCheckoutChange
);
