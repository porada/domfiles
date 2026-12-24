import { join } from 'node:path';
import { expect, test } from 'vite-plus/test';
import resolvePath from './index.ts';

test('resolves paths relative to `base`', () => {
	expect(resolvePath('../foo%20bar.ts', import.meta.url)).toBe(
		join(import.meta.dirname, '..', 'foo bar.ts')
	);
});
