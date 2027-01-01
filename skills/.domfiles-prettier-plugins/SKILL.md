---
name: prettier-plugins
description: |-
    Use when maintaining, debugging, reviewing, or auditing my Prettier plugins, including the custom plugins in `porada/domfiles` and `standard-config/prettier`.

    Don’t use merely to configure Prettier or format files with it.

metadata:
    internal: true
---

# Prettier Plugins

Start with the project’s formatting contract. Identify which transformations the plugin owns, which it delegates to a parser, printer, or formatter, and what must stay unchanged. Follow any existing specification that applies.

Define the contract in the project’s existing documentation. Describe user-facing behavior alongside the relevant options and examples. Keep maintenance rules in agent instructions and record rationale and accepted limitations in project documentation. Add a separate specification only at the maintainer’s explicit request.

When reviewing options or revising their documentation, check each default stated in JSDoc or the README against the plugin’s code. Distinguish plugin defaults from overrides and values supplied only by a consuming configuration. Follow the project’s conventions for which defaults to document.

If the plugin defines a Boolean option that defaults to `true`, set `oppositeDescription` to explain what disabling it does. Prettier’s default CLI then lists the `--no-…` flag in its help. Omit the property when the option defaults to `false` or inherits its value from another setting. When reusing an upstream option, preserve its definition.

An explicit change request takes precedence over review or audit wording. Standalone audits and reviews are read-only, subject to **Test defect corrections** for reviews.

## Isolate Formatting Defects

Before reporting a defect, show what the plugin changes. Reproduce the behavior with the original input, parser, effective options, and plugin order. Choose a baseline that isolates the plugin’s effect. Compare the output or diagnostic with plain Prettier, the same parser with the feature disabled, or the underlying formatter, such as `fish_indent`. If other plugins participate, repeat with only the required plugins.

If the plugin rewrites the source before delegating and plain Prettier on the original input doesn’t explain the difference, capture the exact text and relevant option values the delegated parser receives. Confirm that the capture leaves the symptom unchanged. Check whether the text is valid and preserves the intended data. Run the same downstream formatter on the captured text and verify that the parser receives the same text and option values. Locate the first unintended change. Even if it occurs downstream, check what the plugin guarantees.

For whole-file wrappers, a native formatter without a cursor API establishes only the expected text. To isolate a cursor discrepancy, you can replace the wrapper with a minimal whole-file plugin that never calls the native formatter. Preserve the root node’s source span and have the printer return the wrapper’s formatted text. Rerun `formatWithCursor` with the same input, cursor offset, and effective options. Confirm that the text matches before comparing offsets. Matching offsets show that Prettier alone can reproduce the discrepancy.

Look for unintended changes in meaning, edits to protected or fallback text, unstable output, and failures on supported input that the baseline formats. Apply the project’s defect criteria, documented limits, and remedies.

- For changes in meaning, compare the input and both outputs with the same parser, renderer, or other tool that interprets the text. Apply the project’s comparison settings to every input and output document. If the parser can recover, rule out parse errors before using parsed values as evidence of equivalence. Check each document and any separate diagnostics, even if the parser returns no documents.
- For instability, run successive passes with identical settings on each side. Feed each formatter its own output and compare the affected text across corresponding passes.

A constructed example can prove a broken guarantee. Prefer a real document or user report before extending a guarantee or adding special handling.

## Check Plugin Integration

When testing a plugin transformation through standalone Prettier or another integration, choose input and options so skipping the transformation would change the asserted result. Check the formatting change alongside any cursor or range behavior. Preserve tests for unchanged output and for parity with plain Prettier or the underlying formatter. For embedded code, verify which parser the host invokes before claiming coverage.

When the plugin falls back to native formatting or skips a transformation, check that it does so throughout the intended scope and nowhere else. Verify that any independent transformations the contract guarantees still take effect. Use similar input without the trigger as a control. Verify that the otherwise skipped transformation changes the output.

When Prettier reparses a selection without its enclosing syntax, test range formatting in the full file. Choose input that reveals whether the right parser ran. If a token’s role matters, use the same token in another role as a control. If the plugin attempts recovery, check that it preserves whole-file diagnostics and propagates errors from earlier parser hooks.

When the embedded printer controls line breaks, test a change to the host layout at a width that would expose unintended rewrapping. Compare the embedded output with a baseline that isolates the layout change and check for stability on the next pass.

If the host indents or prefixes the printer’s multi-line output, check that blank lines gain no trailing whitespace and that the embedded code retains significant whitespace.

If the plugin affects embedded formatting and supports custom printers, test a custom printer whose callback combines the affected embed with an unrelated fragment. Verify that the fragment is formatted as expected and that the surrounding document retains its data.

If the plugin reflows comments, follow [Check Comment Wrapping](references/check-comment-wrapping.md).

When a plugin delegates parsing or uses lazy parser registrations, follow [Check Parser Delegation](references/parser-delegation.md).

The JSON/JSONC, TypeScript, and YAML plugins have related implementations. Check whether each needs the same fix under its own contract. Similarity alone doesn’t justify a shared dependency.

When the plugin itself maps another parser’s source locations, put `😀` before a node, preferably on the same line. Compare the node’s `locStart` and `locEnd` results directly with its expected indices in the string passed to the plugin’s `parse` hook. JavaScript counts these offsets in UTF-16 code units. Correct formatting can hide a mismatch.

When changing how `--debug-check` compares ASTs, verify that inputs differing only in formatting compare equal. Check that the comparison still distinguishes inputs whose meaning depends on a detail the change could erase. Even a source position can indicate whether a keyword is present.

When two plugins define the same option, check its effective default and accepted values in each supported registration order. If another language uses the option, repeat the check there. Prettier uses the last plugin definition regardless of which parser runs. Built-in language plugins follow this rule, but core definitions take precedence. The plugin supplying the printer can still override defaults through `defaultOptions`.

Keep guaranteed parser, printer, and option keys directly accessible to TypeScript consumers. Check standalone behavior where supported. Follow the `vitest` skill for assertions and fixtures.

Check published declarations from a minimal consumer isolated from the workspace’s development dependencies. Import the built package through its public entrypoint and verify that TypeScript resolves the shipped declarations. Run the typechecker with `skipLibCheck: false` and only the ambient types consumers need. Use `types: []` when they need none. Workspace types such as `@types/node` can otherwise hide an undeclared dependency.

When a plugin declares an option as a literal union of its own fixed choices, preserve that union in the exported choice values. Checking against `SupportOption` alone can miss widening to `string`. The public API test can check that the inferred choice value type matches the option’s declared type after excluding `undefined`.

Keep documentation comments in public type declarations and omit them from published JavaScript. Preserve legal notices and required annotations.
