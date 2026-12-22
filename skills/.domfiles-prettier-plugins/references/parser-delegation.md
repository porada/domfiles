# Check Parser Delegation

Check what the project supports in both registration orders, including whether another plugin may call the parser under test. Distinguish listing the same plugin object twice from loading separate copies of the plugin, even when their versions match.

For each supported order, trace which hooks run and which shared options each hook sees. When counting hook calls, keep the baseline and plugin counts separate so a baseline call can’t mask a skipped hook. On success and on error, verify that the plugin restores temporary settings and retains the changes the contract says must survive the hook.

Before overriding a shared option, check what Prettier supplies, what each supported earlier parser requires, and whether its hooks can change the value. If the value is guaranteed to stay correct and unchanged, skip saving, setting, and restoring it. Keep the override if a hook could otherwise receive the wrong value. Test a case where the override changes the value and assert what the hook sees.

When a parser can change `locStart` or `locEnd` in a supported arrangement, distinguish changes to the parser itself from explicit overrides on the options object. Include overrides that select the native functions. On supported paths, verify which functions remain in effect across hooks, during cursor handling, and when Prettier reparses a selection with copied options.

When looking up an earlier parser, match Prettier’s registration check. Accept names defined directly on the `parsers` map, even when the map is callable. Ignore inherited names.

Before making a field in shared delegation state optional or adding a fallback, trace every supported lookup path. Account for cases with no earlier parser or hook. Keep the field required if every successful lookup covered by the contract supplies it. Use the actual lookup to build fixtures for hook lifecycle tests when practical.

Read each delegated hook once per wrapper call under the earlier parser’s temporary settings. Use that value for existence and identity checks too. Verify that the captured function receives the correct `this` even if it shadows `call`, and that the wrapper restores settings if the getter throws.

To catch premature reads, try an earlier parser whose `preprocess` retains the shared options object. Have its `parse` getter record `options.locStart` on every read and return a function that reports the captured value. Expect one read per wrapper call and confirm that the getter captured the earlier parser’s `locStart`.

If a wrapper call includes a diagnostic retry on the original source, verify that the wrapper reapplies the earlier parser’s temporary settings for each attempt. All attempts must use the same captured function or, if the hook is absent, the same fallback. Location functions can change between attempts, so verify which ones each attempt uses. Check that a separate wrapper call with the same options object can select a different function.

For supported lazy parsers, count calls to each initializer separately from hook calls. Check that the plugin skips parsers shadowed by a nearer match.

If `preprocess` and `parse` must share a lazy parser, verify that the earlier parser’s initializer runs once per options object and both hooks receive the same result or error. Count a separate initialization when Prettier reparses a selection with copied options.
