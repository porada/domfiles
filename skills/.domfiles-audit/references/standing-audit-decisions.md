# Standing Audit Decisions

## Scope

Apply these decisions only when auditing **My open source projects**. In this reference, TypeScript projects include JavaScript projects.

Within an audit and its follow-ups, apply **Finding continuity**. Carry a dismissal into a separate audit only when the user explicitly makes it a standing decision. Repeated dismissals and deferrals alone don’t establish one.

## Reporting

These decisions cover findings, opportunities, and scope concerns. They leave existing practices in place. For example, a project that already pins its actions can keep doing so.

### All Projects

- Don’t raise a scope concern just because an explicitly excluded execution environment is common or the project maintains code and regression tests for it. Still report contradictory public claims and failures in supported environments. If maintaining that compatibility causes a concrete problem, report it unless the project has already accepted it.
- Don’t recommend changing how often Dependabot checks for updates. Still report configuration errors that prevent the chosen schedule from taking effect.
- Don’t recommend removing coverage exclusions for generated files just because the current tests don’t exercise those files. Still report exclusions that hide authored code from coverage reports or undermine the project’s coverage requirements.
- Treat pinning GitHub Actions to full commit SHAs as a policy decision across projects. Don’t recommend replacing version tags with SHAs in individual audits.

### Prettier Plugins

Apply these decisions only to **My Prettier plugins**. Neither of the following limits on support warrants a scope concern on its own.

- Don’t recommend supporting repeated registrations of the same plugin object or independently loaded copies of the same plugin, whether their versions match or differ.
- When the plugin explicitly limits delegation to independent parsers, don’t recommend supporting other plugins that copy, inherit from, wrap, re-register, or call its parsers. Still report failures involving supported independent parsers.

### TypeScript Projects

- An explicit `--coverage` flag keeps test scripts consistent across projects. Don’t recommend removing it just because the configuration already enables coverage.
- Don’t raise a scope concern just because a project guarantees behavior for only some versions in a peer dependency’s declared range, even if CI tests additional versions. Still report failures within the guaranteed scope, contradictory public claims, and peer ranges that allow versions without required functionality.
- Don’t recommend adding a formatting-only fixture to a TypeScript compilation just because it contains TypeScript. Still report compilation failures when a fixture is meant to demonstrate valid usage or participates in a supported compilation.
- Don’t recommend adding, removing, or standardizing test timeout overrides just because similar tests use different limits or local runs finish well within them. Still report demonstrated timeout failures, insufficient headroom under representative conditions, and excessive limits that cause a concrete problem.
- Don’t recommend enabling `exactOptionalPropertyTypes` or adding support for consumers who enable it. Don’t raise a scope concern just because the project omits or excludes this option from its guarantees. Still report failures in configurations the project uses or supports.
- Don’t recommend narrowing a private workspace root’s `engines.node` range or raise a scope concern just because development tools have stricter Node.js requirements. The range alone doesn’t guarantee that every development tool runs on every Node.js version it allows. Still report incompatibilities in shipped code, failures in documented development environments, and conflicts with explicit project requirements.
- Supporting an older version of Node.js or a dependency doesn’t by itself warrant a dedicated CI job for that version.
- The project may use newer `@types/node` declarations for development. Don’t recommend matching their major version to the oldest supported Node.js release.

### Published TypeScript Packages

Check the shipped files when the audit calls for it. Don’t recommend turning those checks into a separate permanent test suite.

## When to Reconsider

Revisit a decision when the user asks or an applicable project requirement conflicts with it. Otherwise, require new evidence that undermines a documented reason for the decision or reveals a concrete problem the choice causes in this project. Explain which condition applies and how it affects the project. Don’t assume which risks the user accepted.

Keep checking the underlying guarantees and report any material limits on verification. For example, if a package calls an API unavailable on its oldest supported Node.js release, report the compatibility defect. That failure alone doesn’t establish that the project needs a new CI job or an older version of `@types/node`.
