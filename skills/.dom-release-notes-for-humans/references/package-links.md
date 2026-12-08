# Package Links

Before looking up a package link in release note prose outside headings, apply these exclusions.

- Leave the package being documented and every package in its synchronized package set unlinked.
- If the release scope includes any `@standard-config/*` package, leave every `@standard-config/*` package name unlinked.

For each remaining package mentioned in the notes, identify its source repository from package metadata. Verify that the repository qualifies under **My open source projects**, then confirm the exact package name in its own manifest on the repository’s default branch.

Use the repository root when the package lives there or the root README presents it as the primary package. For other packages, link to the directory containing the verified manifest on the default branch. Wrap the complete backticked name in the link. If you can’t verify eligibility or the destination, leave the name unlinked.

These rules apply only to package names. Link advisories, migration guides, specifications, pull requests, and other evidence when they help readers understand the change.
