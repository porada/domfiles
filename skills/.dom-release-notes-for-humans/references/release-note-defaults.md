# Release Note Defaults

## Workflow Defaults

Apply these defaults and constraints within the base workflow:

1. When the base workflow needs a default evidence scope, use the current repository and local `HEAD` as the target, including commits that haven’t been pushed to a remote. Exclude uncommitted changes unless explicitly requested.
2. Check the project’s `AGENTS.md` for conventions under `## Release Notes`. They take precedence over all presentation rules here, including [fixed wording](#fixed-wording) and the [major release reminder](#major-release-reminder).
3. Use the version the user gives. Don’t recommend a version or infer the release type, even when a change may break compatibility.
4. Include every consumer-visible change, even a marginal one. Only the user decides which changes to drop. After the notes, suggest omitting each marginal item separately until the user decides on it.
5. When drafting or editing without a file target, default to ready-to-paste changelog Markdown. Keep questions, decisions for the user, and required disclosures separate from the notes. Omit other commentary.

## Presentation Conventions

- Keep headings the user supplies. Never add a theme heading yourself. For a single package, use a flat list even for a major release with breaking changes. Add headings to its release body only when a comparable earlier release establishes them or the [major release reminder](#major-release-reminder) calls for them. For synchronized releases, follow the base workflow for `All Packages` and the package sections.
- Use a `Breaking Changes` section for new items only when the user identifies the release as major, specifies a version that starts a new major, or supplies the section. Otherwise, keep potentially breaking changes with the affected package’s other items and flag them after the notes for the user to assess. For a single package, adding this heading yourself also requires a comparable earlier release that uses it. Follow the [major release reminder](#major-release-reminder) when repeating a published section.
- When a fix or improvement affects only how the package works with other plugins or tools, describe it as improved compatibility with that category. Do this even for a single change, as in “Improved compatibility with other Markdown plugins.” Include specifics only when readers must change how they use or configure the package.
- For items you write, use the [fixed wording](#fixed-wording) where it applies and replace “some” or “certain” with a specific description when it conveys the same limit. Keep the qualifier if the alternative is a list that could needlessly alarm readers.
- When the user asks you to add or change an item, treat the wording they supply for it as a draft unless they mark it as final. Correct the draft’s English without asking, keep the user’s meaning and word choices, and add no claims or details. Apply code formatting, package links, and list markers to the draft. Preserve final wording verbatim, including its formatting. Follow the base workflow’s revision boundaries for the rest of a supplied or approved draft.
- Follow the [package link rules](package-links.md) for package names in release note prose.
- Use `*` for every unordered release note bullet. If a generic Markdown formatter’s only disagreement is normalizing this marker to `-`, preserve `*` and don’t treat the marker-only result as a release note failure.

## Fixed Wording

- **More precise exported types:** Write “Made the `<package-kind>`’s exported types more precise.” For a section covering several synchronized packages, write “Made the types of exported `<package-kind>`s more precise.” Substitute a noun such as “plugin” or “config” without backticks.
- **Raised minimum Node.js version:** For each even-numbered major version that loses support entirely, write “Dropped support for `node@<major>`.” Follow the base workflow for increases within a major version.

## Major Release Reminder

When the latest release is `<major>.0.<patch>`, start the next release’s notes with a reminder of `<major>.0.0` unless the new version falls outside the same `<major>.0` line. If neither the user nor the repository establishes the new version, assume it stays on that line for this reminder only. For an existing release, keep its headings and skip this procedure.

- **Single package:** Copy the previous patch’s `### <major>.0.0` block as published. If there’s no block to copy, put only the published top-level items from `<major>.0.0` under that heading. Omit the original headings (including `Breaking Changes`), level 4 subsections, and pointers such as “(details below)”. Follow with `### <release-version>` and the new items. Use the established version even if it skips patch numbers. If none is established, assume the next patch for that heading only.
- **Synchronized release:** Copy the `Breaking Changes` section from `<major>.0.0` as published, with its own heading and no version headings. If it doesn’t identify the major release, add one short line that does. If there’s no such section, omit the reminder.

Omit the reminder and its headings when there’s nothing to repeat, as with a status item or emoji alone. If the sources for the reminder are unavailable, deliver the new items without the reminder or its headings and explain the omission after the notes.

Use the new release’s evidence only for the new items. If one changes or reverses something in the reminder, leave the reminder intact and flag the conflict for the user to decide after the notes.
