# Configuration Conventions

## Setup Files

Check which [setup files the project inherits](#state-resets) and whether Vitest runs them in sequence or in parallel. Apply the following rewrites only if they preserve execution order, parallelism, and how often each file runs. Otherwise, keep the current structure.

Static imports run before the importing file’s own code. Moving a later entry into that file can make it run too early. With isolation disabled, Vitest reruns setup files before each test file, but their imports can stay cached.

- **Imports only:** Move runtime imports into the config’s `setupFiles` as package names or paths, preserving their order. Vitest resolves these entries from the configured project root, so adjust relative paths to keep the same targets. Preserve type-only imports and any types supplied by runtime imports through [Type Availability](#type-availability), then delete the setup file.
- **Other code:** Move the project’s other `setupFiles` entries into the setup file as imports, preserving their order and resolved targets. Keep the setup file itself in `setupFiles`, and leave entries supplied by a shared preset in place.

### Type Availability

When a moved import supplies types, including matcher augmentations through `declare module`, keep them in the TypeScript program that checks the tests.

- **Compiler options:** If TypeScript can resolve the package through `compilerOptions.types` in the test project, add it there. Preserve the effective existing entries, including inherited ones. When introducing a `types` list, also retain any type packages the project previously included automatically, because an explicit list restricts that inclusion.
- **Type-only import:** If TypeScript can’t resolve the package through `types`, add `import type {} from '<package>';` to the Vitest config if it belongs to the program that checks the tests. Otherwise, put the import in a file that does.

Don’t import a setup package for its runtime side effects in the config to preserve its types. That executes the package in the process that loads the config, not in the test runner.

## Snapshot Serializers

For registration covered by [Convention Scope](../SKILL.md#convention-scope), use the config’s `snapshotSerializers`. Avoid per-test `expect.addSnapshotSerializer` calls unless the serializer’s own tests use them to exercise its API.

## State Resets

By default, inline projects inherit reset options from the config that declares them and append to its `setupFiles` list. Set `extends: false` to opt out. Projects referenced by path inherit neither. Configure both in each project or a shared preset.

Before keeping a mock, environment, or global state reset call in a hook, check the effective configuration, shared presets, and installed Vitest defaults. Remove hook reset calls that duplicate resets the effective configuration already performs, provided their timing serves no separate cleanup requirement.

When several test files repeat required reset calls that the configuration doesn’t perform, choose the matching options below under [Convention Scope](../SKILL.md#convention-scope). Enable them only if they preserve the required timing and leave other running tests’ state intact.

- **`clearMocks`:** Clears mock call history while preserving implementations. Enabled by default.
- **`mockReset`:** Performs `vi.resetAllMocks()`, restoring mock implementations to their initial behavior and clearing call history and queued one-time implementations. A mock created with `vi.fn(impl)` returns to `impl`, while one created with `vi.fn()` returns to an empty function that returns `undefined`. Disabled by default.
- **`restoreMocks`:** Restores original spied-on properties. This doesn’t itself clear retained mock history or reset retained mock implementations.
- **`unstubEnvs`:** Restores environment values changed through `vi.stubEnv`.
- **`unstubGlobals`:** Restores globals changed through `vi.stubGlobal`.

These options run before each test attempt, before `beforeEach`, rather than at teardown. Don’t replace required [cleanup](../SKILL.md#cleanup) merely because an option is enabled. Check suite-owned state before configuring restoration or unstubbing, because those options can undo `beforeAll` setup before the first test. Keep resets between phases of a test when they isolate later observations.
