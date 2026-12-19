# Release Note Defaults

## Workflow Defaults

Apply these defaults and constraints within the base workflow:

1. When the base workflow needs a default evidence scope, use the current repository and local `HEAD` as the target, including commits that haven’t been pushed to a remote. Exclude uncommitted changes unless explicitly requested.
2. Check the project’s `AGENTS.md` for conventions under `## Release Notes`. They take precedence over all presentation rules here, including [fixed wording](#fixed-wording) and the [major release reminder](#major-release-reminder).
3. Use the version the user gives. Don’t recommend a version or infer the release type, even when a change may break compatibility.
4. Include every consumer-visible change, even a marginal one. Don’t suggest omissions. Only the user decides what to drop, and the only omissions they’ve approved in advance are [details a headline item implies](#headline-items).
5. Apply the wording rules in this reference, including [fixed wording](#fixed-wording), only to items you write. For wording the user supplies, follow [Presentation Conventions](#presentation-conventions).
6. When drafting or editing without a file target, default to ready-to-paste changelog Markdown. Keep questions, decisions for the user, and required disclosures separate from the notes. Omit other commentary.

## Headline Items

Use the base workflow’s headline item for every new or replacement component.

> Introduced a new custom shell plugin that replaces `prettier-plugin-sh`. It automatically detects shell dialects, recognizes dotless files in supported hook directories, and adds configurable comment wrapping through `shCommentWrap`.

As an exception to the base workflow, treat the new component’s own behavior as implied by the headline item. This includes its defaults, how its output differs from its predecessor’s, and which files or other inputs it detects and under what conditions. The headline also covers settings updated to match. Omit these details and qualifiers even when they could break compatibility or require readers to act. Don’t list omitted details after the notes.

Of the changes the new component brings, only lost capabilities and new requirements get separate items, even when they affect few readers. Dropping support for a file type or language removes a capability. Changing which file names the component detects doesn’t by itself remove that capability. Omit a renamed or removed option only if the new component still offers the same capability or makes the option unnecessary.

Cover changes unrelated to the component as usual.

## Headings and Order

Leave release titles and theme headings to the user. Keep the text of any heading they supply.

Group new breaking changes under `Breaking Changes` when the user identifies the release as major, specifies a version that starts a new major, or supplies the section.

Otherwise, keep potentially breaking changes with the affected package’s other items and flag them after the notes for the user to assess. If a change implied by a headline item could break compatibility, flag the component once as potentially breaking.

For synchronized releases, follow the base workflow’s section layout and item order.

### Single Package

Default to a flat list. Don’t add section headings for a patch release’s new items. Put any release title first. The title and the version headings in a [major release reminder](#major-release-reminder) don’t count as section headings.

Use level 3 for sections unless the release has a title. In that case, put section headings one level below the title and any items without a section directly under it, before the first section.

Once the notes have sections, group each item under the heading that fits it.

- Put `Breaking Changes` first, followed by any theme sections. Put a removal in its theme section even when it breaks compatibility.
- If an item fits no section but works as an opening, put it before the first section. Otherwise, choose the section that suits it best. Put any items that fit nowhere else under `Miscellaneous` at the end, even if there’s only one.

Under `Breaking Changes`, put headline items first, then the peer dependency bump, dropped Node.js versions, and other dropped support. Within each of these groups and each other section, lead with the item that affects the most readers. Preserve the base workflow’s order for rule changes and leave routine dependency updates at the end of their section, alphabetized by package name.

## Presentation Conventions

- When a fix or improvement affects only how the package works with other plugins or tools, describe it as improved compatibility with that category. Do this even for a single change, as in “Improved compatibility with other Markdown plugins.” Include specifics only when readers must change how they use or configure the package.
- When a change applies to a file and a companion that shares its definition, name only the primary file. For example, name only `tsconfig.json` when the same override covers it and `jsconfig.json`.
- Replace “some” or “certain” with a specific description when it conveys the same limit. Keep the qualifier if the only alternative is a list that could needlessly alarm readers.
- When describing what a dependency provides or replaces, name it only if its identity matters to readers. Keep the item either way, including for updates and replacements of bundled plugins. For routine dependency updates, keep the base workflow’s `Updated` items with their package names.
- When the user asks you to add or change an item, treat the wording they supply for it as a draft unless they mark it as final. Correct the draft’s English without asking, keep the user’s meaning and word choices, and add no claims or details. Apply code formatting, package links, and list markers to the draft. Preserve final wording verbatim, including its formatting. Follow the base workflow’s revision boundaries for the rest of a supplied or approved draft.
- Follow the [package link rules](package-links.md) for package names in release note prose.
- Use `*` for every unordered release note bullet. If a generic Markdown formatter’s only disagreement is normalizing this marker to `-`, preserve `*` and don’t treat the marker-only result as a release note failure.

## Fixed Wording

- **More precise exported types:** Write “Made the `<package-kind>`’s exported types more precise.” For a section covering several synchronized packages, write “Made the types of exported `<package-kind>`s more precise.” Substitute a noun such as “plugin” or “config” without backticks.
- **Raised minimum Node.js version:** Use one item for all even-numbered major versions that lose support entirely. For one version, write “Dropped support for `node@<major>`.” For several, list them together, as in “Dropped support for `node@20` and `node@22`.” Follow the base workflow for increases within a major version.

## Major Release Reminder

When the latest release is `<major>.0.<patch>`, start the next release’s notes with a reminder of `<major>.0.0` unless the new version falls outside the same `<major>.0` line. If neither the user nor the repository establishes the new version, assume it stays on that line for this reminder only. For an existing release, keep its headings and skip this procedure.

- **Single package:** Copy the previous patch’s `### <major>.0.0` block as published. If there’s no block to copy, list the published items from `<major>.0.0` under that heading in their original order, without the release title or section headings. Include items outside sections and in every section, even those nested under a release title. Omit any subsection that only gives details of another item, along with pointers to it such as “(details below)”. Follow the base workflow’s **Release Prose** guidance to preserve scope when removing headings. Preserve all other published wording. Follow with `### <release-version>` and put the new items in a flat list directly under it. Use the established version even if it skips patch numbers. If none is established, assume the next patch for that heading only.
- **Synchronized release:** Copy the `Breaking Changes` section from `<major>.0.0` as published, with its own heading and no version headings. If it doesn’t identify the major release, add one short line that does. If there’s no such section, omit the reminder.

Omit the reminder and its headings when there’s nothing to repeat, as with a status item or emoji alone. If the sources for the reminder are unavailable, deliver the new items without the reminder or its headings and explain the omission after the notes.

Use the new release’s evidence only for the new items. If one changes or reverses something in the reminder, leave the reminder intact and flag the conflict for the user to decide after the notes.
