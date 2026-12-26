# JavaScript and TypeScript Audits

Apply only the sections relevant to the selected areas and supported tooling. Keep the [audit’s check and evidence requirements](repository-audit.md#choose-checks) in force.

## Workspace Analysis

If the project uses Knip, run it for code quality, dependency, or type audits through the project’s entrypoint with its configuration. Use the full consumer graph for unused code analysis. Where the invocation supports filters, use `--dependencies` for dependencies and `--exports` for exported types. Otherwise, filter the results by the selected areas.

Don’t add `--production` or `--strict`. If a required invocation or supplied results omit consumers or issue categories, inspect the gaps separately and report any remaining limits. Check coverage of namespace exports and types where applicable. Respect configured exclusions unless current evidence shows their rationale no longer holds.

Supplement automated coverage within each selected area. For code quality, inspect local and unreachable code, CSS, and assets. For types, review the project’s TypeScript conventions across the selected files and trace exported types to their uses. Structural similarity alone doesn’t establish that types represent the same contract.

## Guarantees

For distributed packages, verify that consumers receive every required file. Account for the `files` list, exclusions, and files the package manager includes automatically.

## Documentation

For public packages, check that the description and keywords accurately represent the package and that the declared license matches the license file. Keywords help users discover the package. A relevant search term can serve that purpose even when it doesn’t appear in the README.

## Types

Check both outcomes of each explicit type predicate against the inputs callers can pass. A `true` result must establish the claimed type. A `false` result must rule it out.

For project-authored declaration files, verify which compilation or other check catches type errors inside them. With `skipLibCheck`, TypeScript can include a declaration file without type-checking it. Neither the flag nor the file extension alone establishes a defect or dictates a fix.

## Dependencies

Inspect every in-scope package manifest and workspace declaration. Check corresponding source, scripts, tests, configuration, and consumers when establishing ownership. Account for dynamic use and resolve the actual package supplying an import, including re-exports from tool suites. Report a private workspace package’s type-only dependency in `devDependencies` as misplaced only when an install, build, or publication flow omits a required dependency or a consumer can’t resolve it.

Require at least two distinct consumers for each entry in a default or named pnpm catalog. Count each referencing workspace package and each effective workspace override once, including overrides from delegated configuration. Count independent uses in project automation that resolve the entry directly. Trace references across the workspace, including consumers outside the reporting scope.

For distributed packages, verify that consumers can resolve the runtime and type dependencies the shipped package requires.

## TypeScript Configuration

For dependency or type audits, trace each directly installed `@types/*` package to the compilations it serves. Check both dependencies declared in scope and those supplied to in-scope compilations by a workspace root or another package. A hoisted or nested transitive installation alone doesn’t establish ownership.

Check every TypeScript configuration the project uses, including explicitly named and referenced configurations. Each compilation’s effective `compilerOptions.types` must include the type name of every `@types/*` package installed for it. Account for inheritance and overrides. For example, `@types/node` requires `node`. Report unused type packages even when listed.

For type audits, check that the package’s target environment justifies each override of `compilerOptions.lib`.
