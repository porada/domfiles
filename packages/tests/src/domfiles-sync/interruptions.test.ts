import type { GatedSync, Interruption } from './fixtures.ts';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, vi } from 'vite-plus/test';
import {
	createRecoveryFixture,
	createTestDirectory,
	GIT_ENV,
	interruptSync,
	numberedLines,
	omitSignalNotices,
	readCheckoutState,
	readSyncHolder,
	readUpdatedState,
	readUpdateId,
	readUpdateLeftovers,
	RECOVERY_TEST_TIMEOUT,
	runCommand,
	runGit,
	startCommand,
	waitForOutput,
} from './fixtures.ts';

const INTERRUPTIONS = [
	{ signal: 'SIGTERM', status: 143, target: 'process' },
	{ signal: 'SIGTERM', status: 143, target: 'group' },
	{ signal: 'SIGKILL', status: undefined, target: 'process' },
	{ signal: 'SIGKILL', status: undefined, target: 'group' },
] as const;

const RECOVERY_WAITING_MESSAGE =
	'Waiting for the previous repository update to release the checkout lock';

// The sync lock holder may take a second to notice its owner has exited. Wait
// for it to exit so recovery can take the sync lock immediately. Return once
// recovery blocks on the checkout lock held by the surviving Git command.
async function startBlockedRecovery(directory: string) {
	const holder = await readSyncHolder(directory);

	await vi.waitFor(
		() => {
			expect(() => process.kill(holder, 0)).toThrow('ESRCH');
		},
		{ interval: 50, timeout: RECOVERY_TEST_TIMEOUT }
	);

	const recovery = startCommand(
		directory,
		'domfiles',
		['sync', 'install'],
		GIT_ENV
	);

	await waitForOutput(
		recovery,
		RECOVERY_WAITING_MESSAGE,
		RECOVERY_TEST_TIMEOUT
	);

	return recovery;
}

// Run the `install` stage to trigger recovery. If `SIGKILL` stopped only the
// sync process, start recovery before releasing its surviving Git command.
async function recoverInterruptedSync(
	directory: string,
	gated: GatedSync,
	{ signal, target }: Interruption
) {
	if (signal === 'SIGKILL' && target === 'process') {
		const recovery = await startBlockedRecovery(directory);

		await gated.release();

		return {
			interrupted: await gated.run.done,
			recovered: await recovery.done,
		};
	}

	if (target === 'process') {
		await gated.release();
	}

	const interrupted = await gated.run.done;
	const recovered = await runCommand(
		directory,
		'domfiles',
		['sync', 'install'],
		GIT_ENV
	);

	return { interrupted, recovered };
}

// Cover both signals for each target before and during the switch. A sync that
// handles `SIGTERM` rolls back its own switch. Only a switch interrupted by
// `SIGKILL` needs the next sync to roll back and restart.
test.each([
	// Interrupt the sync while it prepares the update.
	{
		gate: 'temp-index stash create',
		restarts: 0,
		signal: 'SIGTERM',
		status: 143,
		step: 'saving the uncommitted changes',
		target: 'group',
	},
	{
		gate: 'worktree add *',
		restarts: 0,
		signal: 'SIGKILL',
		status: undefined,
		step: 'adding its worktree',
		target: 'process',
	},
	{
		gate: 'rebase *',
		restarts: 0,
		signal: 'SIGKILL',
		status: undefined,
		step: 'rebasing',
		target: 'group',
	},
	{
		gate: 'stash apply *',
		restarts: 0,
		signal: 'SIGTERM',
		status: 143,
		step: 'reapplying the changes',
		target: 'process',
	},

	// Interrupt the sync while it switches the checkout.
	{
		gate: 'temp-index read-tree -m -u *',
		restarts: 0,
		signal: 'SIGTERM',
		status: 143,
		step: 'writing the working tree',
		target: 'process',
	},
	{
		gate: 'temp-index read-tree -m -u *',
		restarts: 1,
		signal: 'SIGKILL',
		status: undefined,
		step: 'writing the working tree',
		target: 'group',
	},
	{
		gate: 'read-tree [0-9a-f]*',
		restarts: 0,
		signal: 'SIGTERM',
		status: 143,
		step: 'writing the index',
		target: 'group',
	},
	{
		gate: 'update-ref -m * refs/heads/master *',
		restarts: 1,
		signal: 'SIGKILL',
		status: undefined,
		step: 'moving `master`',
		target: 'process',
	},
] as const)(
	'restores the checkout after `$signal` to the sync $target while $step',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async ({ gate, restarts, status, ...interruption }) => {
		await using directory = await createTestDirectory();
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);

		const gated = await interruptSync(
			directory.path,
			['sync', '--core'],
			gate,
			interruption
		);
		const { interrupted, recovered } = await recoverInterruptedSync(
			directory.path,
			gated,
			interruption
		);

		expect(interrupted.status).toBe(status);
		expect(interrupted.stdout).toMatchSnapshot();
		expect(omitSignalNotices(interrupted.stderr)).toMatchSnapshot();
		expect(recovered.status).toBe(0);
		expect(recovered.stdout).toMatchSnapshot();
		expect(
			recovered.stdout.match(/Resuming with the restored checkout/g) ?? []
		).toHaveLength(restarts);
		expect(recovered.stderr).toBe('');
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test.each(INTERRUPTIONS)(
	'keeps a finished update after `$signal` to the sync $target while it cleans up',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async ({ status, ...interruption }) => {
		await using directory = await createTestDirectory();
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);

		const gated = await interruptSync(
			directory.path,
			['sync', '--core'],
			'update-ref -d *',
			interruption
		);
		const { interrupted, recovered } = await recoverInterruptedSync(
			directory.path,
			gated,
			interruption
		);

		expect(interrupted.status).toBe(status);
		expect(interrupted.stdout).toMatchSnapshot();
		expect(omitSignalNotices(interrupted.stderr)).toMatchSnapshot();
		expect(recovered.status).toBe(0);
		expect(recovered.stdout).toMatchSnapshot();
		expect(recovered.stderr).toBe('');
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
	'waits for a Git command left by a killed sync before restoring the checkout',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);

		const gated = await interruptSync(
			directory.path,
			['sync', '--core'],
			'temp-index read-tree -m -u *',
			{ signal: 'SIGKILL', target: 'process' }
		);
		const recovery = await startBlockedRecovery(directory.path);

		await gated.release();

		const interrupted = await gated.run.done;
		const result = await recovery.done;

		expect(interrupted.status).toBeUndefined();
		expect(interrupted.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync --core · <host>

			Repository
			  Updating the repository
			  The repository contains uncommitted changes

			"
		`);
		expect(interrupted.stderr).toMatchInlineSnapshot(`
			"  $ git -C <directory>/domfiles fetch --quiet
			  $ git -C <directory>/domfiles stash create
			  $ git -C ~/.local/state/domfiles/update-<id>.worktree rebase --fork-point refs/remotes/origin/master

			Rebasing (1/1)
			Successfully rebased and updated detached HEAD.
			  $ git -C ~/.local/state/domfiles/update-<id>.worktree stash apply --index --quiet <commit>
			"
		`);
		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync install · <host>

			Repository
			  Recovering from an interrupted repository update
			  Waiting for the previous repository update to release the checkout lock
			  ✓ Checkout restored to its state before the update
			  Resuming with the restored checkout
			stage install

			✓ Sync complete · <time>
			"
		`);
		expect(result.stderr).toBe('');
		expect(readCheckoutState(checkout)).toStrictEqual(before);
	}
);

test.each(['group', 'process'] as const)(
	'restores the checkout after `SIGKILL` to the sync %s interrupts the restoration',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async (target) => {
		await using directory = await createTestDirectory();
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);
		const interruption = { signal: 'SIGKILL', target } as const;

		const update = await interruptSync(
			directory.path,
			['sync', '--core'],
			'update-ref -m * refs/heads/master *',
			{ signal: 'SIGKILL', target: 'group' }
		);

		await update.run.done;

		const restoration = await interruptSync(
			directory.path,
			['sync', 'install'],
			'temp-index checkout-index *',
			interruption,
			'restoration'
		);
		const { interrupted, recovered } = await recoverInterruptedSync(
			directory.path,
			restoration,
			interruption
		);

		expect(interrupted.status).toBeUndefined();
		expect(interrupted.stdout).toMatchSnapshot();
		expect(interrupted.stderr).toBe('');
		expect(recovered.status).toBe(0);
		expect(recovered.stdout).toMatchSnapshot();
		expect(recovered.stderr).toMatchSnapshot();
		expect(readCheckoutState(checkout)).toStrictEqual(before);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'finishes the cleanup after a restoration without checking later edits',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const checkout = await createRecoveryFixture(directory.path);

		const update = await interruptSync(
			directory.path,
			['sync', '--core'],
			'update-ref -m * refs/heads/master *',
			{ signal: 'SIGKILL', target: 'group' }
		);

		await update.run.done;

		const cleanup = await interruptSync(
			directory.path,
			['sync', 'install'],
			'update-ref -d refs/domfiles-sync/*/saved',
			{ signal: 'SIGKILL', target: 'group' },
			'cleanup'
		);

		await cleanup.run.done;
		await writeFile(join(checkout, 'foo'), 'plugh\n');

		const edited = readCheckoutState(checkout);
		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync install · <host>

			Repository
			  Recovering from an interrupted repository update
			  ✓ Checkout restored to its state before the update
			stage install

			✓ Sync complete · <time>
			"
		`);
		expect(result.stderr).toBe('');
		expect(readCheckoutState(checkout)).toStrictEqual(edited);
		await expect(
			readUpdateLeftovers(directory.path, checkout)
		).resolves.toStrictEqual({ files: [], refs: '', worktrees: 1 });
	}
);

test(
	'restores files that the interrupted switch left cut short',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const checkout = await createRecoveryFixture(directory.path);
		const before = readCheckoutState(checkout);

		const update = await interruptSync(
			directory.path,
			['sync', '--core'],
			'read-tree [0-9a-f]*',
			{ signal: 'SIGKILL', target: 'group' }
		);

		await update.run.done;
		await writeFile(join(checkout, 'foo'), 'one\n2\n3\n4');
		await writeFile(join(checkout, 'qux'), '');

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync install · <host>

			Repository
			  Recovering from an interrupted repository update
			  ✓ Checkout restored to its state before the update
			  Resuming with the restored checkout
			stage install

			✓ Sync complete · <time>
			"
		`);
		expect(result.stderr).toBe('');
		expect(readCheckoutState(checkout)).toStrictEqual(before);
	}
);

test(
	'stops every sync without changes after an edit made during an interruption',
	{ timeout: RECOVERY_TEST_TIMEOUT },
	async () => {
		await using directory = await createTestDirectory();
		const checkout = await createRecoveryFixture(directory.path);
		const id = await readUpdateId(checkout);

		const update = await interruptSync(
			directory.path,
			['sync', '--core'],
			'read-tree [0-9a-f]*',
			{ signal: 'SIGKILL', target: 'group' }
		);

		await update.run.done;
		await writeFile(join(checkout, 'foo'), 'plugh\n');

		const interrupted = readCheckoutState(checkout);
		const first = await runCommand(
			directory.path,
			'domfiles',
			['sync', 'install'],
			GIT_ENV
		);
		const second = await runCommand(
			directory.path,
			'domfiles',
			['sync', '--core'],
			GIT_ENV
		);
		const leftovers = await readUpdateLeftovers(directory.path, checkout);

		expect(first.status).toBe(1);
		expect(first.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync install · <host>

			Repository
			  Recovering from an interrupted repository update
			  \`foo\` contains a change the interrupted update cannot account for
			  The original commit is at \`refs/domfiles-sync/<id>/original\` and the updated working tree is at \`refs/domfiles-sync/<id>/updated\`
			  To finish recovery, move unexpected files aside or resolve the reported issue, then rerun your sync command
			  To keep the checkout as it is, remove \`~/.local/state/domfiles/update-<id>\` once you have verified your changes

			× Sync failed · <time>
			  Sync stopped before any stages ran

			Next steps
			  1. Inspect the saved changes:

			git -C <directory>/domfiles stash show -p refs/domfiles-sync/<id>/saved

			  2. To restore them separately, switch to a clean worktree at \`refs/domfiles-sync/<id>/original\` and run this command there:

			git stash apply --index refs/domfiles-sync/<id>/saved

			  3. Resolve the error, then retry the sync:

			domfiles sync install

			"
		`);
		expect(first.stderr).toBe(
			'  × Recovery stopped before changing the checkout. Nothing was discarded\n'
		);
		expect(second.status).toBe(1);
		expect(second.stdout).toBe(
			first.stdout.replaceAll(
				'domfiles sync install',
				'domfiles sync --core'
			)
		);
		expect(second.stderr).toBe(first.stderr);
		expect(readCheckoutState(checkout)).toStrictEqual(interrupted);
		expect(leftovers.files.toSorted()).toStrictEqual([
			`update-${id}`,
			`update-${id}.worktree`,
		]);
		expect(
			runGit(checkout, [
				'for-each-ref',
				'--format=%(refname:lstrip=3)',
				`refs/domfiles-sync/${id}/`,
			])
		).toBe('original\nsaved\nupdated\n');
		expect(leftovers.worktrees).toBe(2);
	}
);
