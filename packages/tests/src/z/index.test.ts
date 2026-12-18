import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
	mkdir,
	mkdtempDisposable,
	realpath,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { expect, onTestFinished, test } from 'vite-plus/test';

const FUNCTIONS = join(
	import.meta.dirname,
	'../../../../home/.config/fish/functions'
);

async function runZ(
	home: string,
	params: string[],
	input = '',
	{ columns = 80 } = {}
) {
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
			set --append z_extra_dirs "$HOME/extra\\\\copy/widget"
			z $argv[2..]
			set result $status
			string replace -- "$HOME" '~' "$PWD"
			exit $result
			`,
			'--',
			FUNCTIONS,
			...params,
		],
		{
			cwd: root,
			encoding: 'utf8',
			env: {
				COLUMNS: String(columns),
				HOME: root,
				PATH: process.env.PATH,
			},
			input,
		}
	);

	return {
		status: result.status,
		stderr: result.stderr,
		stdout: result.stdout,
	};
}

async function runTerminalPicker(
	count: number,
	input: string,
	redirect?: 'fish' | 'z'
) {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-z-')
	);
	const home = await realpath(directory.path);

	for (let number = 1; number <= count; number++) {
		await mkdir(join(home, `Projects/foo-${number}`), { recursive: true });
	}

	// On macOS, `script` needs a pipe instead of Node’s stdin socket.
	const command =
		process.platform === 'darwin'
			? 'cat | script -q /dev/null sh -c "$LAUNCH"'
			: 'exec script -qec "$LAUNCH" /dev/null';
	const terminal = spawn('sh', ['-c', command], {
		cwd: home,
		detached: true,
		env: {
			FUNCTIONS,
			HOME: home,
			LAUNCH: `exec fish --no-config -c "$PROGRAM" ${redirect === 'fish' ? '>/dev/null 2>&1' : ''}`,
			PATH: process.env.PATH,
			PROGRAM: `
				set --prepend fish_function_path "$FUNCTIONS"
				set --global DOMFILES_PROJECTS_DIR "$HOME/Projects"
				z foo ${redirect === 'z' ? '>/dev/null 2>&1' : ''}
				printf 'Result %s %s\\n' $status (string replace -- "$HOME" '~' "$PWD") >/dev/tty
			`,
			TERM: 'dumb',
		},
	});
	const done = once(terminal, 'close');

	async function stopTerminal() {
		const { pid } = terminal;

		if (pid && terminal.exitCode === null && terminal.signalCode === null) {
			// EOF alone won’t stop Fish after a partial line.
			const deadline = performance.now() + 1000;

			while (true) {
				try {
					process.kill(-pid, 'SIGKILL');
				} catch (error) {
					const { code } = error as NodeJS.ErrnoException;

					// macOS can report `EPERM` after the process group exits.
					if (code === 'ESRCH' || code === 'EPERM') {
						break;
					}

					throw error;
				}

				if (performance.now() > deadline) {
					throw new Error(`Terminal group ${pid} is still running`);
				}

				await delay(10);
			}
		}

		await done;
	}

	let shutdown: Promise<void> | undefined;

	async function stop() {
		shutdown ??= stopTerminal();
		await shutdown;
	}

	onTestFinished(stop);
	await using _terminal = { [Symbol.asyncDispose]: stop };

	let output = '';
	let sent = false;
	terminal.stdout.setEncoding('utf8');
	terminal.stdout.on('data', (text: string) => {
		output += text;

		if (!sent && output.includes('› ')) {
			sent = true;
			terminal.stdin.write(input);
		}

		if (output.includes('Result ') && !terminal.stdin.writableEnded) {
			terminal.stdin.end();
		}
	});

	const result = await Promise.race([
		done,
		delay(2000, undefined, { ref: false }),
	]);

	if (!result) {
		throw new Error(
			`Timed out waiting for the picker to exit. Output: ${output}`
		);
	}

	const [status] = result;

	// Fish redraws the line after each keystroke. On macOS, closing stdin can
	// add `^D` and two backspaces to the output.
	return {
		status,
		output: output
			.replaceAll('^D\b\b', '')
			.replaceAll(/\r+\n/g, '\n')
			.replaceAll(/[^\n\r]*\r/g, ''),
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

test('shows parent directories beside multiple exact matches', async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-z-')
	);
	const result = await runZ(directory.path, ['alpha'], '2\n');

	expect(result.status).toBe(0);
	expect(result.stdout).toBe(
		'\nz · 2 matches\n\n 1  alpha  ~/Projects\n 2  alpha  ~/extra\n~/extra/alpha\n'
	);
	expect(result.stderr).toBe('');
});

test.each([
	{
		columns: 80,
		label: 'aligns parent directories after the widest project name',
		rows: ' 1  alpha       ~/Projects\n 2  alpha beta  ~/Projects\n 3  alpha       ~/extra',
	},
	{
		columns: 24,
		label: 'puts every parent below its project when one row would wrap',
		rows: ' 1  alpha\n    ~/Projects\n 2  alpha beta\n    ~/Projects\n 3  alpha\n    ~/extra',
	},
	{
		columns: 1e20,
		label: 'ignores a terminal width too large for Fish arithmetic',
		rows: ' 1  alpha       ~/Projects\n 2  alpha beta  ~/Projects\n 3  alpha       ~/extra',
	},
])('$label', async ({ columns, rows }) => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-z-')
	);
	const result = await runZ(directory.path, ['alp'], '2\n', { columns });

	expect(result.status).toBe(0);
	expect(result.stdout).toBe(
		`\nz · 3 matches\n\n${rows}\n~/Projects/alpha beta\n`
	);
	expect(result.stderr).toBe('');
});

test('escapes a newline in a label and keeps it in the selected path', async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-z-')
	);
	await mkdir(join(directory.path, 'Projects/line'), { recursive: true });

	const result = await runZ(directory.path, ['lin'], '2\n');

	expect(result.status).toBe(0);
	expect(result.stdout).toBe(
		'\nz · 2 matches\n\n 1  line         ~/Projects\n 2  line\\nbreak  ~/extra\n~/extra/line\nbreak\n'
	);
	expect(result.stderr).toBe('');
});

test('abbreviates `$HOME` before escaping backslashes in parent paths', async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-z-')
	);
	await mkdir(join(directory.path, 'Projects/widget'), { recursive: true });
	await mkdir(join(directory.path, 'extra\\copy/widget'), {
		recursive: true,
	});

	const result = await runZ(directory.path, ['widget'], '2\n');

	expect(result.status).toBe(0);
	expect(result.stdout).toBe(
		'\nz · 2 matches\n\n 1  widget  ~/Projects\n 2  widget  ~/extra\\\\copy\n~/extra\\copy/widget\n'
	);
	expect(result.stderr).toBe('');
});

test.each([
	{
		count: 9,
		hint: '1–9 › 9',
		input: '9',
		label: 'selects a project with one keystroke when there are nine matches',
		selected: 9,
	},
	{
		count: 10,
		hint: '1–10 + Return › 10',
		input: '10\r',
		label: 'accepts a two-digit selection for ten matches',
		selected: 10,
	},
	{
		count: 10,
		hint: '1–10 + Return › 1',
		input: '10\x7F\r',
		label: 'lets the user edit a two-digit selection before pressing `Return`',
		selected: 1,
	},
])('$label', async ({ count, hint, input, selected }) => {
	const result = await runTerminalPicker(count, input);
	const numbers = Array.from({ length: count }, (_, index) => index + 1);
	const width = String(count).length;
	const rows = numbers.map(
		(number) => ` ${String(number).padStart(width)}  foo-${number}`
	);

	expect(result.status).toBe(0);
	expect(result.output).toBe(
		`\nz ·${' '.repeat(width)}${count} matches in ~/Projects\n\n${rows.join('\n')}\n\nWhich project?\n${hint}\nResult 0 ~/Projects/foo-${selected}\n`
	);
});

test.each(['fish', 'z'] as const)(
	'keeps the list and prompt together when `%s` has stdout and stderr redirected',
	async (redirect) => {
		const result = await runTerminalPicker(2, '2', redirect);

		expect(result.status).toBe(0);
		expect(result.output).toBe(
			'\nz · 2 matches in ~/Projects\n\n 1  foo-1\n 2  foo-2\n\nWhich project?\n1–2 › 2\nResult 0 ~/Projects/foo-2\n'
		);
	}
);

test.each(['fish', 'z'] as const)(
	'returns to the caller on `Ctrl-C` when `%s` has stdout and stderr redirected',
	async (redirect) => {
		const result = await runTerminalPicker(2, '\x03', redirect);

		expect(result.status).toBe(0);
		expect(result.output).toBe(
			'\nz · 2 matches in ~/Projects\n\n 1  foo-1\n 2  foo-2\n\nWhich project?\n1–2 › \nResult 1 ~\n'
		);
	}
);

test('leaves a blank line between an invalid choice and the error on a plain terminal', async () => {
	const result = await runTerminalPicker(2, '3');

	expect(result.status).toBe(0);
	expect(result.output).toBe(
		'\nz · 2 matches in ~/Projects\n\n 1  foo-1\n 2  foo-2\n\nWhich project?\n1–2 › 3\n\n× Expected a number from 1 to 2\nResult 1 ~\n'
	);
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

test.each(['0', '3', '12', '9999999999999999999999', 'foo'])(
	'rejects menu choice `%s` without changing directory',
	async (choice) => {
		await using directory = await mkdtempDisposable(
			join(tmpdir(), 'domfiles-z-')
		);
		const result = await runZ(directory.path, ['alpha'], `${choice}\n`);

		expect(result.status).toBe(1);
		expect(result.stdout).toBe(
			'\nz · 2 matches\n\n 1  alpha  ~/Projects\n 2  alpha  ~/extra\n~\n'
		);
		expect(result.stderr).toBe('× Expected a number from 1 to 2\n');
	}
);

test('keeps the current directory when input ends before a selection', async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'domfiles-z-')
	);
	const result = await runZ(directory.path, ['ool']);

	expect(result.status).toBe(1);
	expect(result.stdout).toBe(
		'\nz · 2 matches in ~/Projects\n\n 1  tool\n 2  tool[1]\n~\n'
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
