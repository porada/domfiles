import type { Parser, Printer, SupportLanguage } from 'prettier';
import { builders } from 'prettier/doc';
import { exec, NonZeroExitError } from 'tinyexec';
import separateShebang from './separate-shebang/index.ts';
import wrapComments from './wrap-comments/index.ts';

type FishAST = {
	formattedText: string;
	sourceLength: number;
};

const parser: Parser<FishAST> = {
	astFormat: 'fish-text',

	locStart: () => 0,
	locEnd: (node) => node.sourceLength,

	parse: async (text, options) => {
		try {
			const { stdout } = await exec('fish_indent', [], {
				nodePath: false,
				stdin: text,
				throwOnError: true,
			});

			// Separate the shebang so a comment directly below the `#!` lines
			// wraps on the first pass.
			return {
				formattedText: await wrapComments(
					separateShebang(stdout),
					options
				),
				sourceLength: text.length,
			};
		} catch (error: unknown) {
			reportFormattingError(error);
		}
	},
};

const printer: Printer<FishAST> = {
	massageAstNode: ({ formattedText }: FishAST) => ({ formattedText }),
	// Let Markdown strip indentation on blank lines. Raw line breaks preserve
	// significant trailing spaces on other lines.
	print: (path) =>
		builders.join(
			builders.hardline,
			path.node.formattedText.split(/(?<=\n)\n/v)
		),
};

export const languages: SupportLanguage[] = [
	{
		extensions: ['.fish'],
		interpreters: ['fish'],
		name: 'Fish',
		parsers: ['fish'],
	},
];

export const parsers = {
	fish: parser,
};

export const printers = {
	'fish-text': printer,
};

/**
 * Throws a Fish formatting error with the original failure as its cause.
 */
function reportFormattingError(error: unknown): never {
	let message = '[prettier-plugin-fish] Failed to format Fish code';
	let details = error instanceof Error && error.message ? error.message : '';

	if (error instanceof NonZeroExitError && error.output?.stderr) {
		details += `\n\n${error.output.stderr}`;
	}

	if (details) {
		message += `:\n\n${details}`;
	}

	throw new Error(message, { cause: error });
}
