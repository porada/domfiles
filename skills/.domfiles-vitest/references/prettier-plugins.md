# Prettier Plugins

Put the public API test first, followed by the main formatting behavior. Next come the `respects` tests for upstream options, then the `supports` tests for package options. Finish with integration and edge cases. Keep this order within each parser group and place the group where its first test belongs in the file.

Sort each set of option tests alphabetically by option name, regardless of the test title or whether the test is parameterized. If a test or table covers several options, place it by the option that comes first alphabetically.

## Public API

Use `expectTypeOf(plugin).toExtend<Plugin>()` for the plugin object. Check each top-level runtime export in the plugin’s public contract with `toHaveProperty`, including `defaultOptions`, `languages`, `options`, `parsers`, and `printers` when part of that contract. Also check each expected parser and printer name within its map. Don’t replace these checks with a complete strict comparison of the plugin object.

Test direct access to every map and entry the plugin guarantees, even when `Plugin` marks the map optional. Cover named parsers, printers, and the plugin’s own options. For `defaultOptions`, check only the keys the plugin’s public contract guarantees. Skip arbitrary keys and exports the plugin may omit.

Run the typechecker on these tests with `strictNullChecks` and `noUncheckedIndexedAccess`. Use a separate run if needed. A guaranteed map or entry that can be `undefined` must cause a type error.

For direct access, assignability is enough. Use the entry where a defined value is required or write a focused assertion such as `expectTypeOf(plugin.parsers.markdown).toExtend<Parser>()`. Don’t hide missing values with optional chaining, non-null assertions, or casts.

If the plugin’s `PluginOptions` type lists exactly the guaranteed option names, a helper with a `key: keyof PluginOptions` parameter can check them all with `expectTypeOf(plugin.options[key]).toExtend<SupportOption>()`. Check the lookup itself. A `Record<string, SupportOption>` can satisfy `Record<keyof PluginOptions, SupportOption>` even when the lookup can return `undefined`.

The `SupportOption` check can pass even when choice values widen to `string`. For a plugin’s own fixed choices, see the literal union check under **Check Plugin Integration** in the `prettier-plugins` skill.

## Formatting Contracts

Apply the general [transformation and parity checks](../SKILL.md#transformation-and-parity-checks) to Prettier’s interfaces:

- **Baselines:** For native Prettier compatibility, use the output from formatting without the plugin as `expectedOutput`. If the parser requires the plugin, retain it in the baseline and compare its normal invocation with the option variation.
- **Idempotence:** Check that the next pass is stable unless a documented formatter behavior calls for a change on that pass. For stable fixtures, use `await expect(format(output, options)).resolves.toBe(output);`. For a documented change or rejection, assert the expected full output or the specific error. If text outside the plugin’s stability guarantee can vary and its exact layout is unspecified, compare the text covered by the guarantee. The idempotence exemptions for source positions include tests of `cursorOffset` and input-relative `rangeEnd` and `rangeStart` offsets.
- **Standalone parity:** Compare standalone output with the Node `format` output.

## Parser Matrices and Fixtures

Follow **Grouping** under [Test Structure](../SKILL.md#test-structure) for parser matrices. Start each row with the display name followed by the parser name used by the tests, as in `['JSONC', 'jsonc']`.

When a plugin supports both Prettier’s `markdown` parser and its `remark` alias, run their shared formatting cases under `markdown`. Compare the output under both names for one representative Markdown input.

If a fixture uses a cursor marker such as `|`, choose one that appears nowhere else in the input. Record its index as `cursorOffset` and remove it before calling `formatWithCursor` so Prettier can’t use it to align the input and output. Verify the formatting change, then locate the expected cursor position in `formatted` and compare it with the returned `cursorOffset`.

For parser lifecycle fixtures, narrow parser entries to direct parser objects when that’s the form the test needs. Use `as unknown as ParserOptions` for intentionally partial parser options.
