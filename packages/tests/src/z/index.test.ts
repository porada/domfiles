import { spawnSync } from 'node:child_process';
import {
	mkdir,
	mkdtempDisposable,
	realpath,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';

const FUNCTIONS = join(
	import.meta.dirname,
	'../../../../home/.config/fish/functions'
);

async function runZ(home: string, params: string[], input = '') {
	const root = await realpath(home);
	const projects = join(root, 'Projects');
	await mkdir(join(projects, '.hidden'), { recursive: true });
	await mkdir(join(projects, 'alpha/nested'), { recursive: true });
	await mkdir(join(projects, 'alpha beta'));
	await mkdir(join(projects, 'Łowicz'));
	await mkdir(join(projects, 'tool[1]'));
	await mkdir(join(projects, 'tool'));
	await mkdir(join(root, 'extra/alpha'), { recursive: true });
	await mkdir(join(root, 'extra/line\nbreak'));
	await writeFile(join(projects, 'file'), '');

	const result = spawnSync(
		'fish',
		[
			'--no-config',
			'--command',
			`
			set --prepend fish_function_path "$argv[1]"
			set --global DOMFILES_PROJECTS_DIR "$HOME/Projects"
			set --global z_extra_dirs "$HOME/extra/alpha" "$HOME/missing" "$HOME/Projects/alpha/"
			set --append z_extra_dirs "$HOME/extra/line\nbreak/"
			z $argv[2..]
			set result $status
			pwd
			exit $result
			`,
			'--',
			FUNCTIONS,
			...params,
		],
		{
			cwd: root,
			encoding: 'utf8',
			env: { HOME: root, PATH: process.env.PATH },
			input,
		}
	);

	return {
		status: result.status,
		stderr: result.stderr,
		stdout: result.stdout.replaceAll(root, '~'),
	};
}

test.each([
	{
		label: 'changes to the projects directory when called without arguments',
		params: [],
		target: '~/Projects',
	},
	{
		label: 'ignores case when matching part of a name with spaces',
		params: ['A B'],
		target: '~/Projects/alpha beta',
	},
	{
		label: 'matches a non-ASCII letter regardless of case',
		params: ['łow'],
		target: '~/Projects/Łowicz',
	},
	{
		label: 'finds hidden projects',
		params: ['.hidden'],
		target: '~/Projects/.hidden',
	},
	{
		label: 'preserves newlines when removing a trailing slash',
		params: ['break'],
		target: '~/extra/line\nbreak',
	},
	{
		label: 'prefers an exact name to a longer match',
		params: ['tool'],
		target: '~/Projects/tool',
	},
	{
		label: 'treats punctuation literally',
		params: ['[1]'],
		target: '~/Projects/tool[1]',
	},
])('$label', async ({ params, target }) => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-z-')
	);
	const result = await runZ(directory.path, params);

	expect(result.status).toBe(0);
	expect(result.stdout).toBe(`${target}\n`);
	expect(result.stderr).toBe('');
});

test('lists only exact matches by full path when projects share a name', async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-z-')
	);
	const result = await runZ(directory.path, ['alpha'], '2\n');

	expect(result.status).toBe(0);
	expect(result.stdout).toBe(
		'  1. ~/Projects/alpha\n  2. ~/extra/alpha\n~/extra/alpha\n'
	);
	expect(result.stderr).toBe('');
});

test.each(['file', 'missing', 'nested', '*'])(
	'keeps the current directory when `%s` matches no project',
	async (query) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-z-')
		);
		const result = await runZ(directory.path, [query]);

		expect(result.status).toBe(1);
		expect(result.stdout).toBe('~\n');
		expect(result.stderr).toBe(`× No project matches \`${query}\`\n`);
	}
);

test.each(['0', '3', '9999999999999999999999', 'foo'])(
	'rejects menu choice `%s` without changing directory',
	async (choice) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-z-')
		);
		const result = await runZ(directory.path, ['alpha'], `${choice}\n`);

		expect(result.status).toBe(1);
		expect(result.stdout).toBe(
			'  1. ~/Projects/alpha\n  2. ~/extra/alpha\n~\n'
		);
		expect(result.stderr).toBe('× Choose a number from the list\n');
	}
);

test('keeps the current directory when input ends before a selection', async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-z-')
	);
	const result = await runZ(directory.path, ['ool']);

	expect(result.status).toBe(1);
	expect(result.stdout).toBe(
		'  1. ~/Projects/tool\n  2. ~/Projects/tool[1]\n~\n'
	);
	expect(result.stderr).toBe('');
});

test.each([
	{ label: 'an empty project name', params: [''] },
	{ label: 'more than one project name', params: ['alpha', 'beta'] },
])('rejects $label', async ({ params }) => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-z-')
	);
	const result = await runZ(directory.path, params);

	expect(result.status).toBe(2);
	expect(result.stdout).toBe('~\n');
	expect(result.stderr).toBe(
		'× `z` accepts one non-empty project name or no arguments\n'
	);
});
