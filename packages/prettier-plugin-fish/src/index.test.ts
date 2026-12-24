import type { Parser, Plugin, Printer, SupportLanguage } from 'prettier';
import { mkdtempDisposable, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { format, formatWithCursor, getFileInfo } from 'prettier';
import { exec, NonZeroExitError } from 'tinyexec';
import { assert, expect, expectTypeOf, test, vi } from 'vite-plus/test';
import * as pluginFish from './index.ts';

test('exposes correct public API', () => {
	expectTypeOf(pluginFish).toExtend<Plugin>();
	expectTypeOf(pluginFish.languages).toExtend<SupportLanguage[]>();
	expectTypeOf(pluginFish.parsers.fish).toExtend<Parser>();
	expectTypeOf(pluginFish.printers['fish-text']).toExtend<Printer>();

	expect(pluginFish).toHaveProperty('languages');

	expect(pluginFish).toHaveProperty('parsers');
	expect(pluginFish.parsers).toHaveProperty('fish');

	expect(pluginFish).toHaveProperty('printers');
	expect(pluginFish.printers).toHaveProperty('fish-text');
});

const TEST_FISH = `#!/usr/bin/env fish

# Read the value of the \`--name\` option, leaving it empty when the option is missing from the arguments.
set name ""

for param in $argv
  # Strip the \`--name=\` prefix
  # to isolate the option value and
  # leave other arguments unchanged.
  set value (string replace --regex '^--name=' '' -- "$param")

  if test "$value" != "$param"
    set name "$value"
  end
end

echo "$name" > /dev/null 2>&1
`;

async function getFormattingError(path: string) {
	vi.stubEnv('PATH', path);

	try {
		const result = await format('# foo\n', {
			filepath: 'foo/bar.fish',
			parser: 'fish',
			plugins: [pluginFish],
		}).catch((error: unknown) => error);

		assert.instanceOf(result, Error);
		assert.instanceOf(result.cause, Error);

		return { cause: result.cause, message: result.message };
	} finally {
		vi.unstubAllEnvs();
	}
}

test('formats Fish files', async () => {
	const options = {
		parser: 'fish' as const,
		plugins: [pluginFish],
	};

	const output = await format(TEST_FISH, options);

	expect(output).toMatchSnapshot();
	await expect(format(output, options)).resolves.toBe(output);
});

test.each(['@noformat', '@noprettier'])(
	'formats despite `%s` when `checkIgnorePragma` is enabled',
	async (pragma) => {
		const options = {
			checkIgnorePragma: true,
			parser: 'fish' as const,
			plugins: [pluginFish],
		};

		const output = await format(`# ${pragma}\necho    foo\n`, options);

		expect(output).toBe(`# ${pragma}\necho foo\n`);
		await expect(format(output, options)).resolves.toBe(output);
	}
);

test('respects `cursorOffset` when `fish_indent` removes extra spaces', async () => {
	const input = 'echo    foo\n';
	const expectedOutput = 'echo foo\n';

	const result = await formatWithCursor(input, {
		cursorOffset: input.length,
		parser: 'fish',
		plugins: [pluginFish],
	});

	expect(result).toMatchObject({
		cursorOffset: expectedOutput.length,
		formatted: expectedOutput,
	});
});

test('respects `embeddedLanguageFormatting`', async () => {
	const input = `\`\`\`fish
echo    foo
\`\`\`
`;
	const options = {
		embeddedLanguageFormatting: 'auto' as const,
		parser: 'markdown' as const,
		plugins: [pluginFish],
	};

	const outputs = {
		auto: await format(input, options),
		off: await format(input, {
			...options,
			embeddedLanguageFormatting: 'off',
		}),
	};

	expect(outputs).toMatchInlineSnapshot(`
		{
		  "auto": "\`\`\`fish
		echo foo
		\`\`\`
		",
		  "off": "\`\`\`fish
		echo    foo
		\`\`\`
		",
		}
	`);
	await expect(format(outputs.auto, options)).resolves.toBe(outputs.auto);
});

test('respects `filepath`', async () => {
	const options = {
		filepath: 'foo.fish',
		plugins: [pluginFish],
	};

	const expectedOutput = await format(TEST_FISH, {
		parser: 'fish',
		plugins: [pluginFish],
	});
	const output = await format(TEST_FISH, options);

	expect(output).toBe(expectedOutput);
	await expect(format(output, options)).resolves.toBe(output);
});

test('formats without adding a pragma when `insertPragma` is enabled', async () => {
	const options = {
		insertPragma: true,
		parser: 'fish' as const,
		plugins: [pluginFish],
	};

	const output = await format('echo    foo\n', options);

	expect(output).toBe('echo foo\n');
	await expect(format(output, options)).resolves.toBe(output);
});

test('respects `printWidth`', async () => {
	const options = {
		parser: 'fish' as const,
		plugins: [pluginFish],
		printWidth: 12,
	};

	const output = await format('# foo bar baz qux\n', options);

	expect(output).toBe('# foo bar\n# baz qux\n');
	await expect(format(output, options)).resolves.toBe(output);
});

test('leaves LF input unchanged for partial ranges', async () => {
	const input = 'echo    foo\necho    bar\necho    baz\n';
	const options = {
		parser: 'fish' as const,
		plugins: [pluginFish],
	};

	await expect(format(input, { ...options, rangeEnd: 12 })).resolves.toBe(
		input
	);
	await expect(
		format(input, { ...options, rangeEnd: 24, rangeStart: 12 })
	).resolves.toBe(input);
	await expect(format(input, { ...options, rangeStart: 12 })).resolves.toBe(
		input
	);
});

test('formats without a pragma when `requirePragma` is enabled', async () => {
	const options = {
		parser: 'fish' as const,
		plugins: [pluginFish],
		requirePragma: true,
	};

	const output = await format('echo    foo\n', options);

	expect(output).toBe('echo foo\n');
	await expect(format(output, options)).resolves.toBe(output);
});

test('respects `tabWidth` when wrapping comments', async () => {
	const input = '# foo `bar\tbaz` qux\n';
	const options = {
		parser: 'fish' as const,
		plugins: [pluginFish],
		printWidth: 20,
		tabWidth: 8,
	};

	const output = await format(input, options);

	expect(output).toBe('# foo `bar\tbaz`\n# qux\n');
	await expect(format(output, options)).resolves.toBe(output);
});

test('keeps native indentation regardless of `tabWidth` and `useTabs`', async () => {
	const options = {
		parser: 'fish' as const,
		plugins: [pluginFish],
		tabWidth: 8,
		useTabs: true,
	};

	const expectedOutput = await format(TEST_FISH, {
		parser: 'fish',
		plugins: [pluginFish],
	});
	const output = await format(TEST_FISH, options);

	expect(output).toBe(expectedOutput);
	await expect(format(output, options)).resolves.toBe(output);
});

test('passes `--debug-check` when formatting changes the source length', async () => {
	const result = await exec(
		'prettier',
		[
			'--no-config',
			'--no-editorconfig',
			'--plugin',
			join(import.meta.dirname, 'index.ts'),
			'--parser',
			'fish',
			'--debug-check',
		],
		{ stdin: 'echo    foo\n' }
	);

	expect(result.exitCode).toBe(0);
});

test('infers Fish from the shebang', async () => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'prettier-plugin-fish-')
	);

	const scriptPath = join(directory.path, 'foo');
	const plainTextPath = join(directory.path, 'bar');

	const options = { plugins: [pluginFish] };

	await Promise.all([
		writeFile(scriptPath, '#!/usr/bin/env fish\n'),
		writeFile(plainTextPath, 'not Fish\n'),
	]);

	await expect(getFileInfo(scriptPath, options)).resolves.toMatchObject({
		inferredParser: 'fish',
	});
	await expect(
		getFileInfo(plainTextPath, options)
	).resolves.not.toMatchObject({
		inferredParser: 'fish',
	});
});

test.each([
	{
		input: '#!/usr/bin/env fish\necho    foo\n',
		label: 'a shebang and a command',
		output: '#!/usr/bin/env fish\n\necho foo\n',
	},
	{
		input: '#!/usr/bin/env fish\n# Comment\necho foo\n',
		label: 'a shebang and a comment',
		output: '#!/usr/bin/env fish\n\n# Comment\necho foo\n',
	},
	{
		input: '#! /usr/bin/env nix-shell\n#! nix-shell -i fish -p jq\njq --version\n',
		label: 'two `#!` lines and a command',
		output: '#! /usr/bin/env nix-shell\n#! nix-shell -i fish -p jq\n\njq --version\n',
	},
	{
		input: '#! /usr/bin/env nix-shell\n#! nix-shell -i fish -p jq\n# foo   bar\njq --version\n',
		label: 'two `#!` lines and a comment',
		output: '#! /usr/bin/env nix-shell\n#! nix-shell -i fish -p jq\n\n# foo bar\njq --version\n',
	},
	{
		input: '#!foo\n#!bar\n#!baz\n# foo   bar\n',
		label: 'three `#!` lines and a comment',
		output: '#!foo\n#!bar\n#!baz\n\n# foo bar\n',
	},
])(
	'adds an empty line between $label',
	async ({ input, output: expectedOutput }) => {
		const options = {
			parser: 'fish' as const,
			plugins: [pluginFish],
		};

		const output = await format(input, options);

		expect(output).toBe(expectedOutput);
		await expect(format(output, options)).resolves.toBe(output);
	}
);

test.each([
	{
		container: 'a list',
		input: '- foo\n\n  ```fish\n  echo    foo\n\n  echo bar\n  ```\n',
	},
	{
		container: 'a block quote',
		input: '> ```fish\n> echo    foo\n>\n> echo bar\n> ```\n',
	},
])(
	'keeps blank lines empty in a Fish fence inside $container',
	async ({ input }) => {
		const options = { parser: 'markdown' as const, plugins: [pluginFish] };

		const output = await format(input, options);

		expect(output).toBe(input.replace('echo    foo', 'echo foo'));
		await expect(format(output, options)).resolves.toBe(output);
	}
);

test('preserves escaped trailing whitespace from `fish_indent`', async () => {
	const input = "printf '<%s>\\n' foo\\ \n";

	const output = await format(input, {
		parser: 'fish',
		plugins: [pluginFish],
	});

	expect(output).toBe(input);
});

test('preserves trailing comments from `fish_indent`', async () => {
	const input = 'echo    foo # bar   baz\n';
	const options = {
		parser: 'fish' as const,
		plugins: [pluginFish],
	};

	const { stdout: expectedOutput } = await exec('fish_indent', [], {
		nodePath: false,
		stdin: input,
		throwOnError: true,
	});
	const output = await format(input, options);

	expect(output).toBe(expectedOutput);
	await expect(format(output, options)).resolves.toBe(output);
});

test('wraps comments that `fish_indent` moves to their own line', async () => {
	const input = 'echo foo; # bar   baz\n';
	const options = {
		parser: 'fish' as const,
		plugins: [pluginFish],
	};

	const output = await format(input, options);

	expect(output).toBe('echo foo\n# bar baz\n');
	await expect(format(output, options)).resolves.toBe(output);
});

test('wraps paragraphs on either side of a block with a CSpell directive', async () => {
	const block = `# foo
# bar
#
# cspell:disable-next-line
# foo bar baz qux quux corge grault`;
	const input = `# foo
# bar baz qux quux corge grault
#
# garply
# waldo fred

${block}

# foo
# bar
`;
	const options = {
		parser: 'fish' as const,
		plugins: [pluginFish],
		printWidth: 19,
	};

	const output = await format(input, options);

	expect(output).toBe(`# foo bar baz qux
# quux corge grault
#
# garply waldo fred

${block}

# foo bar
`);
	await expect(format(output, options)).resolves.toBe(output);
});

test('preserves the comment targeted by a trailing CSpell directive', async () => {
	const input =
		'echo foo # cSpell:disable-next-line\n# foo bar baz qux quux corge grault\n';
	const options = {
		parser: 'fish' as const,
		plugins: [pluginFish],
		printWidth: 19,
	};

	const output = await format(input, options);

	expect(output).toBe(input);
});

test('preserves the comment CSpell targets across the blank line after a shebang', async () => {
	const header = '#!/usr/bin/env fish\n#! cspell:disable-next-line\n';
	const comment = '# foo bar baz qux quux corge grault\n';
	const options = {
		parser: 'fish' as const,
		plugins: [pluginFish],
		printWidth: 19,
	};

	const output = await format(header + comment, options);

	expect(output).toBe(`${header}\n${comment}`);
	await expect(format(output, options)).resolves.toBe(output);
});

test('formats newline-only files as empty', async () => {
	const input = '\n';
	const options = {
		parser: 'fish' as const,
		plugins: [pluginFish],
	};

	const output = await format(input, options);

	expect(output).toBe('');
	await expect(format(output, options)).resolves.toBe(output);
});

test('preserves comment-only files', async () => {
	const input = '# Comment\n';

	const output = await format(input, {
		parser: 'fish',
		plugins: [pluginFish],
	});

	expect(output).toBe(input);
});

test('reports a missing `fish_indent` executable', async () => {
	const { cause, message } = await getFormattingError('');

	expect(message).toBe(
		`[prettier-plugin-fish] Failed to format Fish code:\n\n${cause.message}`
	);
});

test.each([
	{ label: 'formatting', param: '' },
	{ label: 'comment tokenization', param: '--pygments' },
])('reports `fish_indent` failures during $label', async ({ param }) => {
	await using directory = await mkdtempDisposable(
		join(tmpdir(), 'prettier-plugin-fish-')
	);
	await writeFile(
		join(directory.path, 'fish_indent'),
		`#!/bin/sh
IFS= read -r line
if [ "$1" = '${param}' ]; then
  printf 'diagnostic\\n' >&2
  exit 23
fi
printf '%s\\n' "$line"
`,
		{ mode: 0o700 }
	);

	const { cause, message } = await getFormattingError(directory.path);

	assert.instanceOf(cause, NonZeroExitError);

	expect(cause.exitCode).toBe(23);
	expect(message).toBe(
		`[prettier-plugin-fish] Failed to format Fish code:\n\n${cause.message}\n\ndiagnostic\n`
	);
});
