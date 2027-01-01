import { defineConfig } from '@standard-config/prettier';

export default defineConfig({
	plugins: [
		/* prettier-ignore */
		'prettier-plugin-fish',
	],
	overrides: [
		{
			files: [
				/* prettier-ignore */
				'skills/**/assets/*.txt',
			],
			options: {
				plugins: [],
				parser: 'markdown',
			},
		},
	],
});
