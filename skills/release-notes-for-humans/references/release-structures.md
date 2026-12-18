# Release Structures

## Status Items

A status item communicates release state rather than an ordinary consumer outcome. Render its exact italicized text as one unordered list item using the marker required by the release surface.

For a package section within a non-initial synchronized release, use the package’s complete evidence inventory, including outcomes covered by `All Packages`, to determine whether a status item applies.

- **Initial release:** Use `_Initial release._` only after the user confirms that the release is initial. In an initial package section within a non-initial synchronized release, use it only when the package’s complete evidence inventory contains no more specific consumer-facing item. Don’t substitute unbulleted prose or an emoji-only body.
- **No functional changes:** Use `_No functional changes._` for a non-initial package section in a synchronized release whose complete evidence inventory contains no consumer-relevant item beyond outcomes already covered by `All Packages`. This status also applies to an initial package section within a non-initial synchronized release when its evidence inventory contains consumer-relevant outcomes and all are covered by `All Packages`. In these shared-outcome cases, the established token means no package-specific changes. A package-specific dependency update or similar consumer-relevant change still requires its own item. A required synchronized version bump alone doesn’t count as an item. Keep this status as the section’s only release note item.

    If the user approves omissions that leave a package section empty in a synchronized release, use this status even when the package has changes of its own. After the notes, name the package and explain why you used this status so the user can choose otherwise.

## Aggregate Release Note Files

For a file that covers one package, use `# <package> Release Notes` as the top-level heading. Put `## Unreleased` first when present. Follow it with linked `## [<version>](<release-url>)` sections in newest-first order, separating releases with `---`. Omit a version link only when no canonical release URL is available.

For a new aggregate file shared by a synchronized package set, use a title established by the supplied context or repository metadata instead of selecting one package name. When package identity and scope are settled but no title is established, use `# Release Notes`. Preserve supplied or approved titles, and ask only when uncertainty concerns material identity or scope.

Keep delimiter normalization in a supplied or previously approved aggregate file within the [authorized revision scope](approval-gates.md#approval-requirement).

## Structured Releases

For a single package, you can use level 3 headings for breaking changes, migration guidance, a clear theme, or a substantial group of related changes. Follow any user request or standing preference about when to add headings. Reserve level 4 for subsections within a level 3 section.

Keep detail lists flat under a neutral subject heading such as `Option Handling`. Don’t nest bullets merely to group details. When a top-level summary points to a later subsection, connect them with a compact cross-reference such as `(outlined below)`, and use the same wording throughout the note.

Repeat migration guidance in later patch releases only when the user requests it, a standing preference calls for it, or the package’s earlier notes establish that practice. Identify the major release the reminder describes. If the convention uses version headings and neither the user nor the repository establishes a version for the next release, you may assume the next patch version for its heading alone. Keep the release scope unchanged.

## Synchronized Multi-Package Releases

Give every package a stable section when one repository publishes several packages under a shared release. A non-initial synchronized release might use:

```text
### Breaking Changes

<migration-and-consumer-impact>

### All Packages

- Raised the shared runtime requirement.

### @scope/core

- Added the new core behavior.

### @scope/integration

- _No functional changes._
```

Put `Breaking Changes` first, followed by `All Packages` when needed. Then use the package order established by the supplied draft or repository metadata. If neither establishes an order, alphabetize the package sections.

Use `All Packages` only for a change that applies uniformly to every package in the synchronized package set. Don’t repeat that change in package-specific sections.

Apply the [status item rules](#status-items) when a package has no package-specific consumer-relevant item to list. Outside a synchronized release, having no item to list normally doesn’t warrant a release.
