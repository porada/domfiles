# Check Parser Delegation

For parser delegation, trace which hooks run in each supported plugin order and which shared options each hook sees. On success and on error, verify that the plugin restores temporary settings and retains the changes the contract says must survive the hook.

Before making a field in delegated parser state optional or adding a fallback, check every return path in the parser lookup, including cases with no earlier parser or hook. Keep the field required if every successful lookup supplies it, and use the actual lookup to build fixtures for hook lifecycle tests when practical.

If a delegated hook’s getter reads shared options, have the wrapper retrieve the function it will call while the earlier parser’s temporary settings are active. Passing the right receiver and options later won’t change which location functions the getter captured. To check for this, try an earlier parser whose `preprocess` retains the shared options object. Have its `parse` getter capture `options.locStart` and return a function that reports whether it captured the earlier parser’s `locStart`.

For supported lazy parser registrations, track calls to each initializer separately from parser hook calls. Where supported, include a case in which Prettier selects a wrapper that another plugin registers lazily. Compare calls to the selected registration’s initializer with those Prettier makes in the same plugin order. Don’t hard-code the count. When looking up an earlier parser, avoid extra calls to that initializer unless the plugin needs them to identify the selected registration and delegate correctly. Check repeated initialization of the earlier parser against the plugin’s delegation contract.

Where supported, test a wrapper that removes itself by replacing `options.plugins`, then delegates through a saved copy of the parser from the plugin under test. The last matching lazy registration may then belong to an earlier plugin. Verify that the earlier plugin’s hook runs and its edit survives.
