---
name: vitest
description: |-
    Use when writing, refactoring, reviewing, or auditing JavaScript or TypeScript tests that use Vitest, including through Vite+ and `vite-plus/test`. This includes fixtures, assertions, snapshots, mocks, and cleanup.

    Also use when diagnosing Vitest test timeouts or considering a `testTimeout` change for a slow test. For other Vitest configuration work, use it for setup files, `setupFiles`, their TypeScript type inclusion, automatic state resets, row label truncation, snapshot serializers, or lint overrides for test subjects and fixtures.

    Don’t use merely to run existing tests or for configuration outside those conventions.

metadata:
    internal: true
---

# Vitest

## Convention Scope

Preserve the project’s runner, test API import source, meaningful test distinctions, and explicitly chosen conventions. Project policies, including intentional import forms and intentionally shared global or mock state, take precedence over these defaults. Implementation authority covers necessary configuration integration that preserves those choices and meaningful test behavior. Ask only for uncovered effects or unresolved material suite-wide behavior decisions, retaining applicable dependency, tool-choice, and security gates. Follow [Configuration Conventions](#configuration-conventions).

An explicit change takes precedence when the request also uses review or audit language. For changes, apply the conventions within the authorized scope. Standalone audits remain read-only. Standalone reviews remain read-only apart from corrections covered by the global **Test defect corrections** policy. For defects found while writing, refactoring, or reviewing tests, follow [Small Source Defects](references/small-source-defects.md). Use `human-facing-writing` for test title wording. Leave mechanical matcher and test API choices to the project’s lint rules.

When a lint rule conflicts with a test’s subject or fixture, such as a thenable fixture or a deprecated API under test, write the natural code and add a justified narrow next-line suppression in the project’s syntax under the global **Suppressions** policy. Don’t use indirection or hand-built framework internals to evade the rule. When the same conflict recurs across tests, use a scoped override for affected test files in the shared lint configuration within task authority rather than repeating suppressions. The **Async stubs** guidance under [Assertions](#assertions) takes precedence over this suppression and override policy.

Check Vitest APIs, defaults, and runner behavior against the project’s test setup, installed types, and runner’s `--help` (`vp test --help` for Vite+). Match the documentation to the installed version. The [Vitest documentation index](https://vitest.dev/llms.txt) links to Markdown pages for the latest release, including the [`vi` API](https://vitest.dev/api/vi.md).

Vitest matches the `-t` regular expression against the full test name. Separate group and test titles as in `-t 'JSONC > preserves comments'`. Confirm the intended tests ran. Vitest can exit successfully with no matches.

Test package-owned behavior and integration choices rather than unchanged upstream features or individual vendored rules. An integration check may exercise upstream behavior to establish that the package works with that mode. Select cases from the package’s contracts rather than a fixed upstream option checklist. Choose cases so removing the behavior each covers would change its result. When different inputs independently enable the same effect, cover each with the other absent. When several conditions must all hold, make each rejected case fail only one condition. Add cases only where existing ones can’t detect removed behavior, without requiring every combination or mutation testing. Explicit minimum-test policies take precedence, including policies satisfied by small type tests.

After a refactor, revisit each assertion and its fixture setup. Remove assertions that only read back values the test supplied, then remove any unused setup. Keep checks that establish a necessary precondition or verify that the code preserves or restores a value.

When support narrows, revisit tests that rely on excluded behavior. In **My open source projects**, changing or dropping regression tests as part of that decision requires separate approval under **Project guarantees**. Keep tests of intentional safeguards even when unsupported use triggers them. Check whether supported inputs also exercise those safeguards. Add a supported case if existing tests would miss a regression specific to those inputs. For other assertions that still matter, replace obsolete fixtures with supported ones. Drop cases that only enforce a guarantee the project has withdrawn.

## Configuration Conventions

For setup files, `setupFiles` entries, and their TypeScript type inclusion, follow [Setup Files](references/configuration-conventions.md#setup-files). For automatic resets or hooks that reset mocks, environment variables, or globals, follow [State Resets](references/configuration-conventions.md#state-resets). Before changing `testTimeout` for a slow test, see [Test Run Time](#test-run-time). For truncated row labels, follow [Test Titles](#test-titles). For snapshot serializer registration, follow [Snapshot Serializers](references/configuration-conventions.md#snapshot-serializers). The lint-override conventions remain in [Convention Scope](#convention-scope).

## Test Structure

For JSX fixtures or React component tests, follow [Component Tests](references/component-tests.md).

- **File layout:** Put runtime module tests in `src/<module>/index.test.ts` and entrypoint tests in `src/index.test.ts`, adapting the extension for JSX where needed. Colocate separate type contracts as `index.test-d.ts` beside the tested module, including `src/types/index.test-d.ts` for the `types` module. Put integration tests spanning several packages in a private workspace test package. Import the tested runtime module from `./index.ts`, or `./index.tsx` for JSX modules.
- **File-wide setup:** Declare file-wide constants and helpers at the top of the file, after imports and before tests. A self-contained public API test may come first.
- **Documentation comments:** Don’t add descriptive documentation comments (`/** … */`) to test files by default, including on helpers, fixtures, and tests. Let test titles and the code itself describe behavior.
- **Local helpers:** By default, keep helpers and fake factories in their consuming test file, even when another file duplicates them. Integration tests in separate files may share a helper for configuring or running an external tool when they need the same non-trivial setup. Reserve shared mocks directories or packages for independently reusable mocks, such as modules that install a `vi.mock` on import. Create fresh functions or objects when fixtures need distinct identities, even if their behavior is identical.
- **Grouping:** Default to flat tests. When several tests run against each of a few distinct implementations of a shared contract, such as parsers or components, group them by implementation with `describe.each`. If several names select the same implementation, run the shared cases under one name. Add one parity test per alias and cover any behavior that branches on the name. Start each tuple row with a readable implementation name, such as `Button` or `JSONC`, and use a bare `%s` for the group title. If the title adds text around the placeholder, follow the backtick rules in [Test Titles](#test-titles). Within the group, omit the implementation name from test titles and conditionally register tests that apply to a subset. Keep tests comparing the implementations with each other outside the groups. Flatten any matrix that meets the criteria in [Parameterized Cases](#parameterized-cases) into rows. The table can sit inside an implementation group without nesting `describe.each` groups.
- **Phases:** Separate meaningful setup, action, and assertion phases with blank lines without mechanical phase comments or forcing tiny tests into three sections. State transition tests may alternate actions and assertions.
- **Comment spacing:** Leave a blank line above a standalone explanatory comment unless it comes first in a module, block (including a `switch` case), object, array, class, interface, type, or enum. This includes comments on later object properties, type members, and array entries. If formatting removes the required blank line, move the comment to the nearest place that preserves the spacing and keeps its subject clear, such as above the property whose value it explains. When a comment introduces a module-level statement, also leave a blank line after that statement if another follows. Inside functions, including test callbacks, a comment can introduce several statements. Put the comment above the pair when two statements must stay adjacent. Exclude trailing comments and tool directives.
- **Import comments:** The only comments allowed before or within the static import block are file-level directives at the top, such as `@vitest-environment`, and required next-line directives directly above the import they govern. If an import needs an explanation, replace its static declaration with `await import()` after the import block and put the comment above that statement. When an import must stay static for type checking or evaluation order, put the explanation above the first statement after the import block that relies on its type, value, or side effect.

## Parameterized Cases

Apply the criteria below only to cases with the same observations, following **Separate observations** under [Assertions](#assertions). For snapshots of one input’s outputs under several option values, follow the `outputs` snapshot rule in [Snapshots and Public API](#snapshots-and-public-api) instead.

Keep a single case as an explicit test. Use a table for two or more cases that would otherwise duplicate a flow that isn’t straightforward, such as multi-step setup, a comparison with a reference run, or a state transition. Also use a table for two or more cases that each bind a result and make several assertions about it, and for two or more rows that each produce their own external snapshot, even with only one snapshot assertion per row. Choose scalar arrays, tuples, or object rows for the varying inputs rather than imposing one schema on every matrix.

Otherwise, keep straightforward cases as explicit calls and assertions regardless of their number, including when each case makes several one-line assertions with their own calls. Don’t rewrite listed test cases as loops or introduce abstractions merely to reduce repetition. This rule doesn’t govern loops over runtime collections.

Use `test.each` by default. For concurrent rows, use `test.concurrent.for`. Its callback receives the whole row as its first argument and the test context as its second. Take `expect` and `onTestFinished` from that context.

Group environment-dependent rows by condition in separate tables. Apply `skipIf(condition)` or `runIf(condition)` before `.each` or `.for`. Leave unconditional rows in an ordinary table. When a behavior spans tables, share a named callback and give rows with external snapshots distinct titles across the tables so skipping a row preserves the other rows’ snapshot keys. Omitting rows from a table hides them from the report and can cause a snapshot update to delete their saved snapshots.

When explicit cases share a test, use separate bindings rather than repeatedly assigning to one `let`. Reassignment remains appropriate for genuine state transitions.

Preserve order where it carries meaning, including CLI parameter sequences, plugin precedence, and ignore negations.

Before removing a test, row, or table as a duplicate, identify where the remaining tests make the same observations for each input.

## Test Titles

Cover one behavior per test and name its observable outcome, as in “extracts malformed closing tags with attributes”. If the test contrasts two outcomes of that behavior, make both clear in the title. When different conditions lead to the same result, name the result without implying that one condition applies to every case. If the distinction matters to the test, name each condition in the title or row labels.

Name specific fields or values when they’re the subject of the test. When they’re just examples from the fixture, avoid listing them if that would suggest the behavior applies only to them.

Limit the title string as written in the test call to 80 characters, excluding group titles and scoped package names such as `@standard-config/oxlint`. Count any package subpath and any surrounding backticks. Apply the same limit separately to each authored row label that supplies the entire title. Exclude all other interpolated values. Omit “handles”, “works”, “correctly”, “properly”, and “successfully”.

Fit row labels naturally into parameterized titles. Use `%s` for scalar and tuple rows. For object rows, use `$` followed by the property name, such as `$parserName`. When text precedes or follows a placeholder for a code value, such as a parser, option, or tag name, wrap the placeholder in backticks, as in ``preserves the `%s` tag``. Leave placeholders for prose labels unwrapped, as in `preserves spacing $place` for “after a list item”. If a prose label contains code, put the backticks in the row value, as in `` `parse` hook `` for ``respects `cursorOffset` with locations from the prior %s``. Keep raw inputs and option objects out of titles, including `$input`, `($options)`, `%j`, and `%o`. Rows may share a title when no natural label distinguishes them. When a shared title hides how outcomes differ, give each row its own title.

Vitest preserves string labels passed through `%s`. For string labels interpolated with a property placeholder such as `$label`, the default limit is 40 characters. When Vitest truncates a row label, set `taskTitleValueFormatTruncate: 0` in the test configuration to keep the full label in test titles and external snapshot keys.

Title public API tests “exposes correct public API” and type surface tests “exposes valid types”.

For option tests, use “respects `<upstream-option>`” for inherited behavior and “supports `<package-option>`” for package-owned behavior.

For every semantically shared test, keep titles and inputs identical across related packages. Related packages implement the same feature family or maintain copies of a shared module, including in separate repositories. Preserve meaningful differences in formats and supported capabilities.

## Fixtures and Names

Keep fixtures close to their tests. Give each variant of a behavior its own input in a named binding such as `inputAfterEmptyLine` or in a case row. Only shared sample documents may combine variants in one input. Name those documents by format, such as `TEST_JSON` or `TEST_MARKDOWN`. Extract a shared constant only when tests reuse an input.

Keep fixtures small and regression inputs large enough to expose the bug across supported runtimes. When size matters only to trigger an implementation limit, such as the maximum argument count or recursion depth, build the input in a test of the module that hits the limit. Keep full-size integration cases for documented limits.

- **Incidental values:** Use `foo`, `bar`, `baz`, `qux`, `quux`, `corge`, `grault`, `garply`, `waldo`, `fred`, `plugh`, `xyzzy`, and `thud`, in that order. This includes incidental filenames such as `foo.md` and `foo bar.md`.
- **Enumeration scope:** Restart the applicable incidental sequence in each test or parameterized table. Advance past the first value only when the test needs several distinct incidental values. Shared fixtures have their own sequence, and tests referencing them preserve their identifiers. Choose unused sequence values when local values must differ from shared fixture values.
- **Sorting:** Use Greek names only when sort order is under test. Use `foo-2` and `foo-10` when numeric and lexical ordering differ.
- **Meaningful values:** Keep realistic type-constrained values, subjects of tests, values in configuration fields (including plugin aliases), domain data, and descriptive keys that distinguish behavior. Don’t replace meaningful globs, markup, numbers, or component fixtures merely to use incidental vocabulary.
- **Character escapes:** When writing fixture inputs or expected values in literals that interpret escapes, make invisible or easily confused characters visible in diffs. Use `\u2028` for a line separator, `\u2029` for a paragraph separator, `\u00A0` for a non-breaking space, and `\t` for an embedded tab. Keep the actual characters in fixtures read verbatim, including raw files and `String.raw` templates.
- **Markers:** Reserve `Before` and `After` for positions the test checks. Prefer `|` for cursor positions. For comment placement, use `Comment` for a single comment and `Comment 1`, `Comment 2`, and so on for two or more.
- **Variables:** Prefer clear single word names such as `input`, `options`, `output`, `promise`, and `result`. Keep descriptive pairs when needed, such as `errorWithSource` and `errorWithoutSource`. Use `result` and `expectedResult` for structured observations. When a single word name already holds an object, name its identifier with a suffix, such as `parserName` beside `parser`.
- **Transformation rows:** Name row keys `input` and `output`. Destructure `{ input, output: expectedOutput }` when the test also binds the actual result to `output`.
- **CLI values:** Use `param` and `params`. Preserve `process.argv` and a captured `argv` when referring to Node’s process state.

## Test Run Time

When refactoring or auditing a suite, use `--reporter=tree` to inspect per-file and per-test durations. In files that account for much of the run time, look for inputs larger than the behavior needs and matrix rows that repeat the same cases through the same code.

To reduce run time, try splitting a file by area only when its independent tests keep the suite running after other workers fall idle. Compare the full suite’s elapsed time before and after the split with the same worker count and comparable load. Keep the split only if the improvement exceeds normal run-to-run variation.

When splitting `index.test.ts`, keep the files beside the module and prefer `index.<area>.test.ts`, such as `index.formatting.test.ts`. Preserve the applicable test order within each file. Compare test cases, parameterized rows, and [snapshot values](#snapshots-and-public-api) before and after the split. Verify that each case still runs under the same conditions. For example, check which parsers run each case.

When Vitest reports a test timeout, check for an unexpected slowdown before adopting a longer limit. Use earlier timings from the same CI job when available. If the test has never completed under comparable conditions, a diagnostic run with a longer timeout on that test can show how much time it needs.

If a test spends most of its time in a fixed wait in the code under test, such as a polling or retry delay, shorten the wait through an existing interface. For example, stub a delay command on `PATH` or advance fake timers. To fake timers imported from `node:timers` or `node:timers/promises`, use `vi.useFakeTimers({ fakeNodeBuiltins: true })` (available since 5.1). If the wait has no such control, ask before adding one unless the user has already authorized that source change.

If a test’s intended workload approaches or exceeds its time limit, extend only that test’s timeout. Allow room for coverage overhead and slower CI runners. When project rules leave the call form open, put `timeout` in the options object before the test body.

## Assertions

Keep short pure calls inline in `expect()` when one assertion makes their purpose clear. Name substantial operations, reused results, or values needed for several assertions. Move lengthy fixture construction out of `expect()` rather than introducing a wrapper solely to shorten the line.

- **Input preconditions:** If a change to data the test doesn’t control could let an assertion pass without exercising the behavior, first assert the specific condition the test needs from that data. For example, before disabling rules, check that each one appears in the shipped overrides from which the test expects it to be removed.
- **Observation scope:** Assert complete structures when the complete result is the contract. Use partial assertions only for deliberately partial observations, such as a path whose machine-dependent prefix isn’t part of the contract.
- **CLI output:** Assert both stdout and stderr for every invocation under test, including subsequent formatting passes. If a stream should be empty, assert that it is. Replace volatile values such as process IDs, temporary paths, and elapsed times with placeholders. Filter out incidental diagnostics whose wording varies across tool versions or platforms, such as Git advice hints and shell notices about signaled processes. Match the tool’s diagnostic narrowly enough to preserve the program’s own output. Assert the complete normalized output. Reserve partial CLI output assertions such as `toContain` for text where concurrent writes interleave.
- **Identity:** Use `toBe` when reference identity matters, including for a value inside an otherwise partial observation.
- **Separate observations:** Capture distinct observed values and assert them separately. Keep cases with different observations explicit, including when they make different assertions or differ in whether or how they use snapshots or reference runs. Cases of the same behavior may share a test when they share setup. A row may select the assertion subject or expected value when every row uses the same matcher, negation, and `.resolves` or `.rejects` modifier. Changing only row data for the same external snapshot assertion or reference comparison doesn’t change the observations. Don’t reduce observations to a row-dependent boolean.
- **Invocation behavior:** Use `vi.fn` when asserting call counts or arguments. Mocks store object arguments by reference. If an argument can change after the call, copy it inside the mock implementation and assert on the copy. Use a plain counter only when it drives the fake’s behavior, such as a recursion guard, and name it `…CallCount`. Clear setup calls before measuring later invocations.
- **Callback assertions:** Assertions inside a callback can observe temporary state. Make the callback a `vi.fn` and assert its call count so a callback that never runs can’t produce a false pass.
- **Async stubs:** Keep idiomatic forms such as `vi.fn().mockResolvedValue(undefined)`. When an async function or stub has nothing else to await, use `await Promise.resolve();` before its result rather than suppressing `typescript/require-await`.

### Error Contracts

Choose the assertion by the behavior being tested:

- **Propagation:** Create a sentinel `error` and assert `.rejects.toBe(error)`. For synchronous capture, assign the caught value to `result`, and compare `result` with the sentinel `error`.
- **Messages:** Use `toThrowErrorMatchingInlineSnapshot` when the message is the contract. Defer a throwing synchronous operation in a callback.
- **Fields or recovery:** Capture errors manually when inspecting fields, `cause`, or subsequent recovery. Before reading fields, narrow the error with Vitest’s `assert`, as in `assert.instanceOf(result, SyntaxError)`.

For manual captures, name the `catch` binding `error`, using `caughtError` only when the test already uses `error`, such as for a sentinel.

## Transformation and Parity Checks

Apply these checks where the package owns a transformation, such as a formatter, compiler, or code transform, or an integration contract with another implementation:

- **Reference output:** When matching another implementation or a default mode is the contract, produce the expected result by running the same input through that reference with comparable settings, varying only the behavior under test. Keep any dependency the input requires in the reference run. When the package deliberately differs from the reference in a few places, build the expected output by applying those specific differences to the reference result.
- **Idempotence:** Require a second pass in integration tests of a transformation that promises idempotence. Direct module tests may include deliberately chosen idempotence checks. In either case, transform changed output again with the same options and expect it unchanged. Put that assertion directly after the main assertion, without a blank line.
- **Idempotence exemptions:** Skip the second pass when the output equals the input, and in tests of the public API, errors, cursor positions, input-relative range offsets, other source positions, or parity between names for the same implementation, between builds, or between runtimes. Omit idempotence checks from lifecycle tests, which verify hook invocation, delegation, composition, or state restoration rather than transformation stability. A second invocation intended to verify reuse or state restoration remains a separate behavioral check.
- **Runtime and build parity:** Compare output from an alternate build or runtime, such as a standalone bundle, with the primary implementation’s output by equality rather than keeping a second snapshot.

## Snapshots and Public API

Choose snapshot storage by what the snapshot represents, not its length:

- **External:** Outputs from shared `TEST_<format>` documents and complete generated artifacts, such as configurations, compiled stylesheets, and rendered components in application or component library tests.
- **Inline:** Outputs from a test’s own input and diagnostics, however long. When testing a serializer or formatter itself, keep its output inline beside that input.

Keep a parameterized test’s snapshot external when its rows produce different outputs at the same snapshot call, because they share one inline snapshot location.

For snapshots in any concurrent test, including standalone `test.concurrent` cases, use `expect` from the test context so Vitest associates each snapshot with the right test.

Don’t pass snapshot names or hints to `toMatchSnapshot()`. Snapshot keys include the enclosing group titles and the test or row title. When renaming, regrouping, or moving tests between files, carry existing external snapshot values unchanged to their new keys or files and remove obsolete entries.

A snapshot can be sufficient for its contract. Don’t require additional effect assertions beside it. When snapshotting one input’s outputs under several option values, use a single object named `outputs`, keyed by those values.

For public API tests, use an inline snapshot of `{ ...exports }` by default. Use `toStrictEqual` with `expect.any(…)` only when the snapshot would expose more than the public contract needs. Prettier plugins use the specialized API checks in their dedicated guidance.

## Type Assertions

Inline type assertions in runtime test files are valid when the project’s typecheck includes them, even without Vitest’s typecheck mode.

Use exact `toEqualTypeOf` checks for public type contracts, including chained property checks. Kind-only checks remain suitable for internal declarations and explicit minimum-test policies. Check a declared return type once with `expectTypeOf(fn).returns`, not repeatedly after assigning different runtime results.

Use `/* @ts-expect-error */` when rejection by the type system is itself the contract. Use `as never` for a forbidden value that tests only runtime handling. Don’t duplicate a type assertion between the runtime public API test and a `.test-d.ts` file. Keep the API test’s copy.

When later code needs a narrower type, use Vitest’s `assert` with a guard such as `assert(typeof value === 'function')` or a narrowing helper such as `assert.isDefined(value)`. Keep `toBeInstanceOf` for standalone instance checks. Use deliberate casts for intentionally partial fixture objects, not to conceal an unexpected API shape.

## Cleanup

In tests and `beforeEach`, register restoration immediately after each mutation with `onTestFinished`, using a block body. Register each restoration separately rather than waiting until a hook’s final mutation. `beforeEach` runs in the test’s context. For concurrent tests, use `onTestFinished` from that context rather than the global helper. An existing `try`/`finally` established immediately after the mutation remains valid.

Pair mutations in `beforeAll` with restoration in `afterAll`. `onTestFinished` isn’t available for suite-level setup. For any reset call in a hook, follow [State Resets](references/configuration-conventions.md#state-resets).

Prefer `using` or `await using` for self-disposing resources such as spies and disposable temporary directories only when the project’s types and test setup support both the declaration and the resource API. Check every test runtime, including CI matrix versions outside the declared `engines` range. The syntax and imports must work wherever the file loads, even for skipped tests, and the resource API must be available wherever it is called. Otherwise, use a compatible API with explicit cleanup, for example through `onTestFinished`.

Don’t use `using` inside hooks. Configure a disposable spy on the next line so the binding is used:

```ts
using spy = vi.spyOn(object, 'method');
spy.mockReturnValue(value);
```

When a test body finishes within its timeout, `using` and `await using` dispose each scope’s resources in reverse declaration order before Vitest runs `onTestFinished`. Before removing a disposable directory, stop the processes and descendants that can write there and wait for them to exit. For tests that start subprocesses, follow [Process Cleanup](references/process-cleanup.md).

## Module Mocks

Replace only what the test needs to control. A test can’t detect changes in code it bypasses. Use an existing parameter or spy on a method when that’s enough. By default, `vi.spyOn` calls the original function and records its result. To adjust the result, wrap the original function.

When a module calls one of its exported functions directly, a spy on the export won’t record the call. Replacing the export leaves that call unchanged.

In Browser Mode, use `vi.mock(import('./module.ts'), { spy: true })` to track calls to exported functions while keeping their real implementations.

In a partial mock factory, override only the exports the test controls. This lets you replace an export even when `vi.spyOn` can’t redefine it. Spread the result of `await importOriginal()` when copying the other exports’ current values is enough. If the test depends on a live binding, verify that it still sees updates.

Replace a module’s entire implementation only when the test controls everything the module contributes or needs to prevent all calls to its real functions. For example, a test might replace a module’s sole export, simulate a missing optional package, or stub every process launcher in `node:child_process`.

Pass `import('./module.ts')` to `vi.mock` and `vi.doMock` so TypeScript checks the factory’s return type. Use a string path when TypeScript can’t resolve the module.

Clean up after `vi.doMock` unless every test in the file explicitly establishes that module’s mock state. In a test body that supports `using`, a declaration such as `using _mock = vi.doMock(import('./module.ts'))` automatically unmocks the module when the block exits. If cleanup must survive a timeout, use an `onTestFinished` callback that calls `vi.doUnmock` instead. The test can time out before the block exits. In hooks or when `using` is unavailable, call `vi.doUnmock` explicitly.

Reset the module cache only when import state matters. A cached module can keep using a mock even after you unmock the dependency. If the code under test may already be loaded, call `vi.resetModules()` before dynamically importing it to pick up a new mock or return to the real dependency. The reset preserves the mock registry and affects only modules cached by Vitest.

## Prettier Plugins

For Prettier plugin tests, also follow [Prettier Plugins](references/prettier-plugins.md) for test order, API checks, parser matrices, and how to apply the general transformation checks.
