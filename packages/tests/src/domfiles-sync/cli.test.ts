import { spawnSync } from 'node:child_process';
import { copyFile, mkdtempDisposable } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import {
	createFixture,
	REPOSITORY,
	runCommand,
	STAGES,
	writeExecutable,
} from './fixtures.ts';

test('defines a function for every accepted stage', () => {
	const result = spawnSync(
		'sh',
		[
			'-c',
			'directory="$1"; shift; for stage do . "$directory/$stage"; command -v "sync_$stage" || exit; done',
			'sh',
			join(REPOSITORY, 'home/.local/share/domfiles/sync'),
			...STAGES,
		],
		{ encoding: 'utf8' }
	);

	expect(result.status).toBe(0);
	expect(result.stdout).toBe(
		STAGES.map((stage) => `sync_${stage}\n`).join('')
	);
	expect(result.stderr).toBe('');
});

test('rejects a command that fails to launch', async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-sync-')
	);
	await createFixture(directory.path);
	await writeExecutable(
		join(directory.path, 'domfiles/home/.local/bin/foo'),
		'#!/nonexistent/sh\n'
	);

	let result: unknown;

	try {
		await runCommand(directory.path, 'foo', []);
	} catch (error) {
		result = error;
	}

	if (!(result instanceof Error)) {
		throw new TypeError('Expected a launch error');
	}

	expect((result as NodeJS.ErrnoException).code).toBe('ENOENT');
});

test.each([
	['domfiles', ['sync']],
	['domfiles-sync', []],
])('runs every stage in order through `%s`', async (command, params) => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-sync-')
	);
	await createFixture(directory.path);

	const result = await runCommand(directory.path, command, params);

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		· Syncing domfiles on <host>
		Skipping repository update because \`HEAD\` does not reference a branch
		stage migrate
		stage setup
		stage install
		stage macos
		stage update
		stage clean

		· Sync complete
		dependencies

		"
	`);
	expect(result.stderr).toBe('');
	expect(result.commands).toMatchInlineSnapshot(`
		"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
		brew --version
		git -C <directory>/domfiles rev-parse HEAD
		git -C <directory>/domfiles symbolic-ref --quiet HEAD
		"
	`);
});

test('runs only core setup through `domfiles sync --core`', async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-sync-')
	);
	await createFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles', [
		'sync',
		'--core',
	]);

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		· Syncing domfiles on <host>
		Skipping repository update because \`HEAD\` does not reference a branch
		stage core
		"
	`);
	expect(result.stderr).toBe('');
	expect(result.commands).toMatchInlineSnapshot(`
		"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
		brew --version
		git -C <directory>/domfiles rev-parse HEAD
		git -C <directory>/domfiles symbolic-ref --quiet HEAD
		"
	`);
});

test.each(STAGES)(
	'runs only the `%s` stage without checking for repository updates',
	async (stage) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const result = await runCommand(directory.path, 'domfiles', [
			'sync',
			stage,
		]);

		expect(result.status).toBe(0);
		expect(result.stdout).toBe(
			`\n· Syncing domfiles on <host>\nstage ${stage}\n`
		);
		expect(result.stderr).toBe('');
		expect(result.commands).toMatchInlineSnapshot(`
			"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
			brew --version
			git -C <directory>/domfiles rev-parse HEAD
			"
		`);
	}
);

test('runs only the `setup` stage through `domfiles-sync`', async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-sync-')
	);
	await createFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles-sync', ['setup']);

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		· Syncing domfiles on <host>
		stage setup
		"
	`);
	expect(result.stderr).toBe('');
	expect(result.commands).toMatchInlineSnapshot(`
		"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
		brew --version
		git -C <directory>/domfiles rev-parse HEAD
		"
	`);
});

test.each([
	['domfiles', ['sync', '--help']],
	['domfiles-sync', ['--help']],
])(
	'prints help through `%s` without running any command',
	async (command, params) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const result = await runCommand(directory.path, command, params);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"Usage: domfiles sync [--core | --help | clean | install | macos | migrate | setup | update]

			\`domfiles sync\` runs all stages.

			\`domfiles sync --core\` refreshes links and installs missing packages.

			Both commands check for repository updates only when the checkout is on \`master\`.

			\`domfiles sync <stage>\` runs one stage without checking for new updates.
			Sync handles an interrupted repository update before running any stage.
			"
		`);
		expect(result.stderr).toBe('');
		expect(result.commands).toBe('');
	}
);

test.each([
	{ label: 'an unknown stage', params: ['foo'] },
	{ label: 'an empty argument', params: [''] },
	{ label: '`-h` in place of `--help`', params: ['-h'] },
	{ label: 'a sync module that isn’t a stage', params: ['repository'] },
	{ label: 'a stage name with a trailing space', params: ['install '] },
	{ label: 'an argument after a stage', params: ['install', 'foo'] },
	{ label: 'an argument after `--help`', params: ['--help', 'foo'] },
	{ label: 'a stage after `--core`', params: ['--core', 'install'] },
	{ label: '`--core` after a stage', params: ['install', '--core'] },
	{ label: '`--help` after `--core`', params: ['--core', '--help'] },
])('rejects $label before running any command', async ({ params }) => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-sync-')
	);
	await createFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles', [
		'sync',
		...params,
	]);

	expect(result.status).toBe(1);
	expect(result.stdout).toBe('');
	expect(result.stderr).toMatchInlineSnapshot(`
		"× Usage: domfiles sync [--core | --help | clean | install | macos | migrate | setup | update]
		"
	`);
	expect(result.commands).toBe('');
});

test('skips the `macos` stage outside macOS', async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-sync-')
	);
	await createFixture(directory.path);
	await copyFile(
		join(REPOSITORY, 'home/.local/share/domfiles/sync/macos'),
		join(directory.path, 'domfiles/home/.local/share/domfiles/sync/macos')
	);
	await writeExecutable(
		join(directory.path, 'stubs/uname'),
		"#!/bin/sh\nprintf 'Linux\\n'\n"
	);

	// Log unexpected macOS commands without running them on this machine.
	for (const command of ['chflags', 'defaults', 'killall', 'pmset', 'sudo']) {
		await writeExecutable(
			join(directory.path, 'stubs', command),
			`#!/bin/sh\nprintf '${command} %s\\n' "$*" >> "$COMMAND_LOG"\n`
		);
	}

	const result = await runCommand(directory.path, 'domfiles', [
		'sync',
		'macos',
	]);

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		· Syncing domfiles on <host>

		· Configuring macOS
		\`domfiles sync macos\` is a macOS-only command
		"
	`);
	expect(result.stderr).toBe('');
	expect(result.commands).toMatchInlineSnapshot(`
		"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
		brew --version
		git -C <directory>/domfiles rev-parse HEAD
		"
	`);
});

test.each([
	{ param: 'install', stage: 'install' },
	{ param: '--core', stage: 'core' },
])(
	'stops `domfiles sync $param` at its first failing command',
	async ({ param, stage }) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-sync-')
		);
		await createFixture(directory.path);

		const result = await runCommand(
			directory.path,
			'domfiles',
			['sync', param],
			{ FAIL_STAGE: stage }
		);

		expect(result.status).toBe(1);
		expect(result.stdout).toMatchSnapshot();
		expect(result.stderr).toBe('');
		expect(result.commands).toMatchSnapshot();
	}
);

test('stops a full sync at its first failing stage', async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-sync-')
	);
	await createFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles', ['sync'], {
		FAIL_STAGE: 'install',
	});

	expect(result.status).toBe(1);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		· Syncing domfiles on <host>
		Skipping repository update because \`HEAD\` does not reference a branch
		stage migrate
		stage setup
		stage install
		"
	`);
	expect(result.stderr).toBe('');
	expect(result.commands).toMatchInlineSnapshot(`
		"git -C <directory>/domfiles/home/.local/bin/../../.. rev-parse HEAD
		brew --version
		git -C <directory>/domfiles rev-parse HEAD
		git -C <directory>/domfiles symbolic-ref --quiet HEAD
		"
	`);
});
