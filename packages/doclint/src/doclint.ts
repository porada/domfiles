#!/usr/bin/env node

import eslint from 'eslint/package.json' with { type: 'json' };
import { spawnSync } from 'node:child_process';
import isIgnoreEnabled from './is-ignore-enabled/index.ts';
import resolvePath from './resolve-path/index.ts';

const params = process.argv.slice(2);

const result = spawnSync(
	process.execPath,
	[
		resolvePath(
			eslint.bin.eslint,
			import.meta.resolve('eslint/package.json')
		),
		'--config',
		resolvePath('../eslint.config.ts', import.meta.url),
		'--flag',
		'unstable_native_nodejs_ts_config',
		...params,
	],
	{
		// ESLint workers inherit the environment but not the CLI arguments.
		env: {
			...process.env,
			DOCLINT_IGNORE: String(isIgnoreEnabled(params)),
		},
		stdio: 'inherit',
	}
);

if (result.error) {
	process.stderr.write(
		`doclint: Failed to start ESLint:\n\n${result.error.message}\n`
	);
	process.exitCode = 2;
} else if (result.signal) {
	process.kill(process.pid, result.signal);
} else {
	process.exitCode = result.status ?? 2;
}
