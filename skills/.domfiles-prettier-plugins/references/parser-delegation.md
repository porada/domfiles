# Check Parser Delegation

Check which arrangements the project supports. Distinguish listing the same plugin object twice from loading separate copies of the plugin, even when their versions match. A project that excludes both may still support a wrapper that copies or inherits a parser from one plugin instance.

For each supported plugin order, trace which hooks run and which shared options each hook sees. On success and on error, verify that the plugin restores temporary settings and retains the changes the contract says must survive the hook.

When looking up an earlier parser, match Prettier’s registration check. Accept names defined directly on the `parsers` map, even when the map is callable. Ignore inherited names.

Before making a field in shared delegation state optional or adding a fallback, trace every supported lookup path. Include continuations from other copies of the plugin only when the project supports that arrangement. Account for cases with no earlier parser or hook. Distinguish published compatibility guarantees from defensive checks for fields that older plugin versions omit. Keep the field required if every successful lookup covered by the contract supplies it. Use the actual lookup to build fixtures for hook lifecycle tests when practical.

If delegation depends on a parser’s identity marker, test supported wrappers that copy or inherit the marker and define their own `parse` or `preprocess` hook. When Prettier selects the plugin under test, verify that the earlier wrapper’s edit survives. When Prettier selects the wrapper, check that delegation doesn’t recurse. Assert hook counts separately for the baseline and the plugin run so a baseline call can’t mask a skipped hook.

Read each delegated hook once per wrapper call under the earlier parser’s temporary settings. Use that value for existence and identity checks too. Verify that the captured function receives the correct `this` even if it shadows `call`, and that the wrapper restores settings if the getter throws.

To catch premature reads, try an earlier parser whose `preprocess` retains the shared options object. Have its `parse` getter record `options.locStart` on every read and return a function that reports the captured value. Expect one read per wrapper call and confirm that the getter captured the earlier parser’s `locStart`.

If a wrapper call includes a diagnostic retry on the original source, verify that the wrapper reapplies the earlier parser’s temporary settings for each attempt. All attempts must use the same captured function or, if the hook is absent, the same fallback. Check that a separate wrapper call with the same options object can select a different function.

For supported lazy parser registrations, track calls to each initializer separately from parser hook calls. Where supported, include a case in which Prettier selects a wrapper that another plugin registers lazily. Compare calls to the selected registration’s initializer with those Prettier makes in the same plugin order. Don’t hard-code the count. When looking up an earlier parser, avoid extra calls to that initializer unless the plugin needs them to identify the selected registration and delegate correctly. Check repeated initialization of the earlier parser against the plugin’s delegation contract.

Where supported, test a wrapper that removes itself by replacing `options.plugins`, then delegates through a saved copy of the parser from the plugin under test. The last matching lazy registration may then belong to an earlier plugin. Verify that the earlier plugin’s hook runs and its edit survives.
