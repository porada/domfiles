import { spawnSync } from 'node:child_process';
import { copyFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import {
	createFixture,
	createTestDirectory,
	fixturePath,
	normalizeOutput,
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
	await using directory = await createTestDirectory();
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
	await using directory = await createTestDirectory();
	await createFixture(directory.path);

	const result = await runCommand(directory.path, command, params);

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync · <host>

		Repository
		  – Skipped the repository update on a detached HEAD
		stage migrate
		stage setup
		stage install
		stage macos
		stage update
		stage clean

		Environment
		  dependencies

		✓ Sync complete · <time>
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
	await using directory = await createTestDirectory();
	await createFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles', [
		'sync',
		'--core',
	]);

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync --core · <host>

		Repository
		  – Skipped the repository update on a detached HEAD
		stage core

		✓ Sync complete · <time>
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
		await using directory = await createTestDirectory();
		await createFixture(directory.path);

		const result = await runCommand(directory.path, 'domfiles', [
			'sync',
			stage,
		]);

		expect(result.status).toBe(0);
		expect(result.stdout).toBe(
			`\ndomfiles sync ${stage} · <host>\nstage ${stage}\n\n✓ Sync complete · <time>\n`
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
	await using directory = await createTestDirectory();
	await createFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles-sync', ['setup']);

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync setup · <host>
		stage setup

		✓ Sync complete · <time>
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

test('lists common commands with `domfiles --help` without starting sync', async () => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles', ['--help']);

	expect(result.status).toBe(0);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		domfiles --help

		Usage
		  domfiles [<command> [<argument>…]]
		  Run without arguments to list installed executables

		Commands
		  doctor  Check the local setup without changing it
		  format  Format selected files with Prettier
		  sync    Update the checkout and apply settings
		"
	`);
	expect(result.stderr).toBe('');
	expect(result.commands).toBe('');
});

test.each([
	['domfiles', ['sync', '--help']],
	['domfiles-sync', ['--help']],
])(
	'prints help through `%s` without running any command',
	async (command, params) => {
		await using directory = await createTestDirectory();
		await createFixture(directory.path);

		const result = await runCommand(directory.path, command, params);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchInlineSnapshot(`
			"
			domfiles sync --help

			Usage
			  domfiles sync [--core | <stage>]
			  Run all stages by default

			Options
			  --core   Refresh links and install missing packages
			  --help   Show this help

			Stages
			  clean    Prune caches and stale files
			  install  Upgrade packages and run setup hooks
			  macos    Apply preferences and restart affected apps
			  migrate  Remove retired packages and links
			  setup    Set up home files, skills, and SSH
			  update   Update skills and plugins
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
	await using directory = await createTestDirectory();
	await createFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles', [
		'sync',
		...params,
	]);

	expect(result.status).toBe(1);
	expect(result.stdout).toBe('');
	expect(result.stderr).toMatchInlineSnapshot(`
		"
		domfiles sync · <host>

		Usage
		  domfiles sync [--core | <stage>]
		  See \`domfiles sync --help\` for options and stages

		× Expected no arguments, one option, or one stage
		"
	`);
	expect(result.commands).toBe('');
});

test('skips the `macos` stage outside macOS', async () => {
	await using directory = await createTestDirectory();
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
		domfiles sync macos · <host>
		  – Skipped macOS settings on this system

		✓ Sync complete · <time>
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
		await using directory = await createTestDirectory();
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
	await using directory = await createTestDirectory();
	await createFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles', ['sync'], {
		FAIL_STAGE: 'install',
	});

	expect(result.status).toBe(1);
	expect(result.stdout).toMatchInlineSnapshot(`
		"
		domfiles sync · <host>

		Repository
		  – Skipped the repository update on a detached HEAD
		stage migrate
		stage setup
		stage install

		× Sync failed · <time>
		  Sync stopped before macOS settings, updates, and cleanup

		Next steps
		  1. Resolve the error, then retry the sync:

		domfiles sync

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

test.each(['doctor', 'format'])(
	'shows help for `%s` without running the command',
	async (command) => {
		await using directory = await createTestDirectory();
		await createFixture(directory.path);

		const result = await runCommand(directory.path, 'domfiles', [
			command,
			'--help',
		]);

		expect(result.status).toBe(0);
		expect(result.stdout).toMatchSnapshot();
		expect(result.stderr).toBe('');
		expect(result.commands).toBe('');
	}
);

test('rejects the retired `dependencies` command', async () => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles', [
		'dependencies',
	]);

	expect(result.status).toBe(1);
	expect(result.stdout).toBe('');
	expect(result.stderr).toMatchInlineSnapshot(`
		"
		domfiles · <host>

		Usage
		  domfiles [<command> [<argument>…]]
		  Run without arguments to list installed executables

		Commands
		  doctor  Check the local setup without changing it
		  format  Format selected files with Prettier
		  sync    Update the checkout and apply settings

		× Unknown command: \`dependencies\`
		"
	`);
	expect(result.commands).toBe('');
});

test.each([
	{
		answer: 'n\n',
		check: 0,
		label: 'lists the file once and skips formatting when the user declines',
		status: 0,
		write: 0,
	},
	{
		answer: '',
		check: 0,
		label: 'lists the file once and skips formatting on empty input',
		status: 0,
		write: 0,
	},
	{
		answer: ' y ',
		check: 1,
		label: 'lists the file once and formats it after confirmation',
		status: 0,
		write: 0,
	},
	{
		answer: 'y\n',
		check: 2,
		label: 'skips the write when Prettier cannot check the file',
		status: 2,
		write: 0,
	},
	{
		answer: 'y\n',
		check: 0,
		label: 'reports a failed write after the formatting check passes',
		status: 1,
		write: 1,
	},
])('$label', async ({ answer, check, status, write }) => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);
	const file = join(directory.path, 'a file.ts');
	await writeFile(file, '');
	await writeExecutable(
		join(directory.path, 'stubs/pnpm'),
		`#!/bin/sh
case "$*" in
  *' --check '*) printf 'check\\n' >&2; exit ${check} ;;
  *' --write '*) printf 'write\\n'; exit ${write} ;;
  *) exit 99 ;;
esac
`
	);

	const result = spawnSync(
		join(directory.path, 'domfiles/home/.local/bin/domfiles'),
		['format', file, file],
		{
			cwd: directory.path,
			encoding: 'utf8',
			env: {
				HOME: join(directory.path, 'home'),
				PATH: fixturePath(directory.path),
			},
			input: answer,
		}
	);

	expect(result.status).toBe(status);
	expect(normalizeOutput(result.stdout, directory.path)).toMatchSnapshot();
	expect(normalizeOutput(result.stderr, directory.path)).toMatchSnapshot();
});

test.each([
	{
		label: 'prints usage and an error on stderr for an unknown `doctor` option',
		params: ['doctor', '--invalid'],
		status: 1,
	},
	{
		label: 'reports a missing file on stderr without asking for confirmation',
		params: ['format', 'missing'],
		status: 1,
	},
	{
		label: 'lists available commands when `domfiles` runs without arguments',
		params: [],
		status: 0,
	},
])('$label', async ({ params, status }) => {
	await using directory = await createTestDirectory();
	await createFixture(directory.path);

	const result = await runCommand(directory.path, 'domfiles', params);

	expect(result.status).toBe(status);
	expect(result.stdout).toMatchSnapshot();
	expect(result.stderr).toMatchSnapshot();
	expect(result.commands).toBe('');
});
