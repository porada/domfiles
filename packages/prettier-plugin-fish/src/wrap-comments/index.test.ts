import { expect, test } from 'vite-plus/test';
import wrapComments from './index.ts';

const OPTIONS = { printWidth: 14, tabWidth: 2 };

test('formats comment blocks at their indentation', async () => {
	const input =
		'function foo\n    # bar baz qux\n    # quux\n    corge\nend\n';

	await expect(wrapComments(input, OPTIONS)).resolves.toBe(
		'function foo\n    # bar baz\n    # qux quux\n    corge\nend\n'
	);
});

test('counts tabs as `tabWidth` columns', async () => {
	const options = { ...OPTIONS, tabWidth: 4 };

	await expect(wrapComments('\t# foo bar baz\n', options)).resolves.toBe(
		'\t# foo bar\n\t# baz\n'
	);
});

test('counts tabs as no columns when `tabWidth` is 0', async () => {
	const input = '\t# foo bar baz\n';

	await expect(
		wrapComments(input, { printWidth: 13, tabWidth: 0 })
	).resolves.toBe(input);
});

test('measures characters by their display width', async () => {
	await expect(
		wrapComments('# 文字 文字 文字\n', { ...OPTIONS, printWidth: 12 })
	).resolves.toBe('# 文字 文字\n# 文字\n');
});

test('finds comments after characters outside the Basic Multilingual Plane', async () => {
	await expect(wrapComments('echo 😀\n# foo   bar\n', OPTIONS)).resolves.toBe(
		'echo 😀\n# foo bar\n'
	);
});

test('leaves comments as written when Fish counts characters differently', async () => {
	const input = '# foo   bar\necho "\u{F600}" #\necho foo\n# bar   baz\n';

	await expect(wrapComments(input, OPTIONS)).resolves.toBe(input);
});

test('formats comments below the shebang', async () => {
	await expect(
		wrapComments('#!/usr/bin/env fish\n# foo   bar\n', OPTIONS)
	).resolves.toBe('#!/usr/bin/env fish\n# foo bar\n');
});

test('keeps `#` lines in strings as written', async () => {
	const input = "set foo 'bar\n# baz   qux\n'\n";

	await expect(wrapComments(input, OPTIONS)).resolves.toBe(input);
});

test('leaves trailing comments as written', async () => {
	const input = 'echo foo # bar   baz\n# qux\n';

	await expect(wrapComments(input, OPTIONS)).resolves.toBe(input);
});

test('removes redundant `#` characters and empty comment lines', async () => {
	await expect(
		wrapComments('#\n## foo\n#\n#\n#bar\n#\nbaz\n', OPTIONS)
	).resolves.toBe('# foo\n#\n# bar\nbaz\n');
	await expect(wrapComments('#\n#\nfoo\n', OPTIONS)).resolves.toBe(
		'#\nfoo\n'
	);
});

test('separates paragraphs at comment lines containing only whitespace', async () => {
	const input = '# foo\n# \t\n# bar\n';

	await expect(wrapComments(input, OPTIONS)).resolves.toBe(
		'# foo\n#\n# bar\n'
	);
});

test('removes trailing whitespace when wrapping prose', async () => {
	await expect(wrapComments('# foo bar  \t\n', OPTIONS)).resolves.toBe(
		'# foo bar\n'
	);
});

test('separates comment blocks with different indentation', async () => {
	const input = '  # foo\n# bar\n';

	await expect(wrapComments(input, OPTIONS)).resolves.toBe(input);
});

test('treats Vim modelines as prose', async () => {
	await expect(
		wrapComments('# foo\n# vim: set filetype=fish:\n', {
			...OPTIONS,
			printWidth: 80,
		})
	).resolves.toBe('# foo vim: set filetype=fish:\n');
});

test('keeps code spans on one line', async () => {
	await expect(
		wrapComments('# foo bar baz `qux quux`\n', {
			...OPTIONS,
			printWidth: 20,
		})
	).resolves.toBe('# foo bar baz\n# `qux quux`\n');
});

test('keeps code spans that continue on the next line together', async () => {
	await expect(
		wrapComments('# foo bar baz `qux\n# quux`\n', {
			...OPTIONS,
			printWidth: 20,
		})
	).resolves.toBe('# foo bar baz\n# `qux quux`\n');
});

test('wraps prose after unmatched backticks and inline tag openers', async () => {
	const inputWithBacktick = '# foo ` bar   baz\n';
	const inputWithTagOpener = '# foo {@ bar   baz\n';

	await expect(wrapComments(inputWithBacktick, OPTIONS)).resolves.toBe(
		'# foo ` bar\n# baz\n'
	);
	await expect(wrapComments(inputWithTagOpener, OPTIONS)).resolves.toBe(
		'# foo {@ bar\n# baz\n'
	);
});

test('treats a tab between words as a space', async () => {
	await expect(wrapComments('# foo\tbar    baz\n', OPTIONS)).resolves.toBe(
		'# foo bar baz\n'
	);
});

test('allows line breaks inside plain braces', async () => {
	await expect(wrapComments('# foo bar { baz }\n', OPTIONS)).resolves.toBe(
		'# foo bar {\n# baz }\n'
	);
});

test('wraps prose after a leading triple-backtick span', async () => {
	await expect(
		wrapComments('# ```foo```   bar baz\n', OPTIONS)
	).resolves.toBe('# ```foo```\n# bar baz\n');
});

test('keeps inline tags on one line', async () => {
	await expect(
		wrapComments('# foo bar baz {@link qux | quux}\n', {
			...OPTIONS,
			printWidth: 20,
		})
	).resolves.toBe('# foo bar baz\n# {@link qux | quux}\n');
});

test('keeps words that would read as markup with the word before them', async () => {
	const options = { ...OPTIONS, printWidth: 13 };

	await expect(wrapComments('# foo bar baz - qux\n', options)).resolves.toBe(
		'# foo bar baz -\n# qux\n'
	);
	await expect(wrapComments('# foo bar baz * qux\n', options)).resolves.toBe(
		'# foo bar baz *\n# qux\n'
	);
	await expect(wrapComments('# foo bar baz + qux\n', options)).resolves.toBe(
		'# foo bar baz +\n# qux\n'
	);
	await expect(wrapComments('# foo bar baz 1. qux\n', options)).resolves.toBe(
		'# foo bar baz 1.\n# qux\n'
	);
	await expect(wrapComments('# foo bar baz 1) qux\n', options)).resolves.toBe(
		'# foo bar baz 1)\n# qux\n'
	);
	await expect(
		wrapComments('# foo bar baz prettier-ignore qux\n', options)
	).resolves.toBe('# foo bar baz prettier-ignore\n# qux\n');
});

test('keeps words that would open a code fence with the word before them', async () => {
	const options = { ...OPTIONS, printWidth: 13 };

	await expect(wrapComments('# foo bar baz ```qux\n', options)).resolves.toBe(
		'# foo bar baz ```qux\n'
	);
	await expect(wrapComments('# foo bar baz ~~~qux\n', options)).resolves.toBe(
		'# foo bar baz ~~~qux\n'
	);
});

test('keeps wrapped lines from opening a code fence', async () => {
	const input = '# ```` foo bar baz qux ````\n';

	await expect(
		wrapComments(input, { ...OPTIONS, printWidth: 16 })
	).resolves.toBe(input);
});

test('keeps the word after a leading marker on its line', async () => {
	await expect(
		wrapComments('# prettier-ignore disables wrapping\n', {
			...OPTIONS,
			printWidth: 20,
		})
	).resolves.toBe('# prettier-ignore disables\n# wrapping\n');
});

test('keeps blocks that contain lists, code fences, or indented lines as written', async () => {
	const inputWithList = '# foo   bar\n# - baz\n';
	const inputWithOrderedList = '# foo   bar\n# 1. baz\n';
	const inputWithFence = '# foo   bar\n#\n# ```fish\n# baz\n# ```\n';
	const inputWithTildeFence = '# foo   bar\n#\n# ~~~fish\n# baz\n# ~~~\n';
	const inputWithIndentedLine = '# foo   bar\n#   baz\n';
	const inputWithTabIndentedLine = '# foo   bar\n#\tbaz\n';

	await expect(wrapComments(inputWithList, OPTIONS)).resolves.toBe(
		inputWithList
	);
	await expect(wrapComments(inputWithOrderedList, OPTIONS)).resolves.toBe(
		inputWithOrderedList
	);
	await expect(wrapComments(inputWithFence, OPTIONS)).resolves.toBe(
		inputWithFence
	);
	await expect(wrapComments(inputWithTildeFence, OPTIONS)).resolves.toBe(
		inputWithTildeFence
	);
	await expect(wrapComments(inputWithIndentedLine, OPTIONS)).resolves.toBe(
		inputWithIndentedLine
	);
	await expect(wrapComments(inputWithTabIndentedLine, OPTIONS)).resolves.toBe(
		inputWithTabIndentedLine
	);
});

test('preserves blocks with a multi-digit list marker or two spaces after `#`', async () => {
	const indented = '# foo   bar\n#  baz\n';
	const ordered = '# foo   bar\n# 10. baz\n';

	await expect(wrapComments(indented, OPTIONS)).resolves.toBe(indented);
	await expect(wrapComments(ordered, OPTIONS)).resolves.toBe(ordered);
});

test('preserves spacing and line breaks in blocks with CSpell word lists', async () => {
	const cSpell = '# foo\n# bar cSpell:words baz qux quux corge\n';
	const localWords = '# foo\n# bar LocalWords: baz qux quux corge\n';
	const spell = '# spell:words foo   bar\n';
	const unhyphenated = '# spellchecker:words foo   bar\n';
	const spellChecker =
		'# foo\n# bar spell-checker:words baz qux quux corge\n';

	await expect(wrapComments(cSpell, OPTIONS)).resolves.toBe(cSpell);
	await expect(wrapComments(localWords, OPTIONS)).resolves.toBe(localWords);
	await expect(wrapComments(spell, OPTIONS)).resolves.toBe(spell);
	await expect(wrapComments(unhyphenated, OPTIONS)).resolves.toBe(
		unhyphenated
	);
	await expect(wrapComments(spellChecker, OPTIONS)).resolves.toBe(
		spellChecker
	);
});

test('preserves the comment after a trailing `spell-checker:: disable-next-line`', async () => {
	const input =
		'echo foo # spell-checker:: disable-next-line\n# foo   bar baz qux quux\n';

	await expect(wrapComments(input, OPTIONS)).resolves.toBe(input);
});

test('preserves comments after trailing `disable-next` and `disable-next-line`', async () => {
	const short = 'echo foo # cspell:disable-next\n# foo   bar\n';
	const long = 'echo foo # spellchecker:disable-next-line\n# foo   bar\n';

	await expect(wrapComments(short, OPTIONS)).resolves.toBe(short);
	await expect(wrapComments(long, OPTIONS)).resolves.toBe(long);
});

test('collapses spaces in the comment after a trailing `cspell:disable-line`', async () => {
	const input = 'echo foo # cspell:disable-line\n# foo   bar\n';

	await expect(wrapComments(input, OPTIONS)).resolves.toBe(
		'echo foo # cspell:disable-line\n# foo bar\n'
	);
});

test('preserves a block with a tab after a list marker', async () => {
	const input = '# foo   bar\n# -\tbaz\n';

	await expect(wrapComments(input, OPTIONS)).resolves.toBe(input);
});

test('keeps blocks that contain `prettier-ignore` as written', async () => {
	const inputWithExtraHash = '# foo   bar\n## prettier-ignore\n';
	const input = '# prettier-ignore\n## foo   bar\n#\n#\n';
	const inputWithLaterIgnore = '# foo   bar\n# prettier-ignore\n## baz\n';
	const inputWithLooseIgnore = '#prettier-ignore\n#\n## foo   bar\n';
	const inputWithTrailingWhitespace = '# prettier-ignore \n# foo   bar\n';

	await expect(wrapComments(input, OPTIONS)).resolves.toBe(input);
	await expect(wrapComments(inputWithExtraHash, OPTIONS)).resolves.toBe(
		inputWithExtraHash
	);
	await expect(wrapComments(inputWithLaterIgnore, OPTIONS)).resolves.toBe(
		inputWithLaterIgnore
	);
	await expect(wrapComments(inputWithLooseIgnore, OPTIONS)).resolves.toBe(
		inputWithLooseIgnore
	);
	await expect(
		wrapComments(inputWithTrailingWhitespace, OPTIONS)
	).resolves.toBe(inputWithTrailingWhitespace);
});

test('keeps blocks that contain `#!` lines as written', async () => {
	const inputWithLaterLine = '# foo   bar\n#!baz\n# qux\n';
	const inputWithEmptyFirstLine = '#\n#!/bin/false\n';

	await expect(wrapComments(inputWithLaterLine, OPTIONS)).resolves.toBe(
		inputWithLaterLine
	);
	await expect(wrapComments(inputWithEmptyFirstLine, OPTIONS)).resolves.toBe(
		inputWithEmptyFirstLine
	);
});
