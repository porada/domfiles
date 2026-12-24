# Project Documentation

See [`AGENTS.md`](../AGENTS.md) for project instructions.

## Accepted Limitations

- [Development lint wrappers](project/shell-integration.md#development-lint-wrapper-architecture) skip paths that Git quotes during default discovery.
- [`doclint`](#repository-scoped-commands) can exit with status 2 before reporting any diagnostics. This happens when `@eslint/markdown` loses source positions for autolinks such as `[https://example.com]`, `[a@example.com]`, and `foo/www.example.com`. Explicit links such as `[<https://example.com>]` avoid this crash. An ESLint directive nested inside another HTML comment can also cause this failure.
- `doclint` can report [missing anchors in linked files](../skills/.domfiles-agent-documentation/references/check-markdown.md#understand-coverage) even when the target exists.
- `doclint --fix` intentionally changes `tsx` fences to `ts`. Prettier may then leave examples containing JSX unformatted.
- [`domfiles-format`](project/shell-integration.md#domfiles-format-command) writes files individually and does not support paths containing control characters.
- The [Fish hostname helper](project/shell-integration.md#cross-shell-helper-differences) can show the previous hostname after a rename until a new shell session starts.
- The [Fish `ls` alias](project/shell-integration.md#fish-ls-alias) bypasses the colors and file-type indicators supplied by Fish’s built-in function.
- The [Fish Prettier plugin](#fish-prettier-plugin) supports whole files with LF line endings. Limits apply to comment wrapping, cursor positions, indentation options, line continuations, Markdown code blocks, partial ranges, plugin registration, pragmas, second-pass stability, and standalone use.
- [`git l`](project/shell-integration.md#git-log-search-coloring) cannot match text across color boundaries.
- [`git-view`](project/shell-integration.md#git-diff-presentation) skips its split presentation for merge commits that change an excluded lockfile.
- [Repository-scoped commands](#repository-scoped-commands) do not support parallel copies through global pnpm state.
- A [`super-flow` recovery ref](../skills/.domfiles-super-flow/references/super-flow.md#clean-up-incrementally) can remain after a different workflow integrates the task branch.
- T3 Code clients share [one palette](../home/.config/fish/t3.fish) for One Dark and black backgrounds. On light backgrounds, the default text color and several ANSI colors have low contrast. This can make the prompt, syntax highlighting, and command output hard to read. If a client connects after the last prompt was cleared or trimmed from terminal history, T3 Code can show its default colors until the next prompt.

## Compatibility

### Node.js Engine Range

The root `engines.node` range intentionally declares the minimum supported Node.js major without mirroring narrower patch-level constraints from individual tools. pnpm and the invoked tools are expected to report when the installed Node.js release does not satisfy a tool’s more specific engine range.

### Supported Environment

Domfiles targets macOS 27 or newer on Apple Silicon and headless Ubuntu LTS with glibc on ARM64 and x86_64. The Ubuntu scope does not extend to other Linux distributions, musl-based environments, or a Mac-equivalent desktop setup. ARM64 is the first Ubuntu acceptance target. Tested support for each architecture requires its own validation.

For the Home Assistant deployment, Ubuntu runs inside the app container. Home Assistant OS remains the host and is not provisioned by domfiles. Ubuntu uses the normal `domfiles sync` workflow and shared home and agent configuration, not a reduced agent-only profile.

Bootstrap requires Git, Homebrew, and `jq` to be installed and available through `PATH`. macOS also requires Command Line Tools, which provide Git for the initial clone. Ubuntu needs Git provisioned separately before synchronization installs the managed version.

The fallback to Homebrew’s canonical Apple Silicon or Linux location is only a convenience for invoking `brew` itself. It does not relax the `PATH` prerequisite for commands installed through Homebrew.

`fish` is the intended default interactive shell on managed machines. Bootstrap and non-interactive agent processes may use another shell, without Fish startup configuration or a defined `SHELL` variable.

[`home/README.md`](../home/README.md) documents the owner’s configuration workflow, not general onboarding or the complete bootstrap prerequisites. Other users may install domfiles without a compatibility or support commitment.

## Security

### GitHub CLI Authentication Boundary

The supported GitHub CLI setup for agent use targets `github.com` with credentials stored in the operating system credential store.

### T3 Code MCP Authentication

The MCP URLs under `t3coderelay.com` in [`home/.config/zed/settings.json`](../home/.config/zed/settings.json) are public routing addresses, not secrets or bearer credentials. Knowing a URL does not grant access. Connections require OAuth authentication and user approval in T3 Code. Zed stores OAuth credentials in the operating system credential store, outside the tracked settings file.

### Zed Agent Permissions

Zed Agent’s terminal sandbox is deliberately disabled through `allow_unsandboxed`, and native `fetch` deliberately has no permission rules. With the terminal unsandboxed, fetch rules would only restrict destinations that terminal commands can already reach.

## Agent Integration

### Agent CLI Distribution

T3 Code manages the Antigravity CLI and runs it with an isolated profile. The profile links selected rules and skills from `~/.gemini/`, including the locations used by domfiles below.

`claude` and `codex` are intentionally installed through Homebrew’s `claude-code@latest` and `codex` casks rather than declared as `@anthropic-ai/claude-code` or `@openai/codex` project dependencies. Both CLIs remain machine-level development Homebrew dependencies, so dependency installation in CI excludes them. Claude Code follows Anthropic’s latest release channel. Homebrew’s unversioned `claude-code` cask tracks the stable channel.

### Agent Discovery

[`.agents/GLOBAL.md`](GLOBAL.md) is the shared global instruction source. [`domfiles sync`](../home/.local/share/domfiles/sync/setup) exposes canonical instructions, skills, and preferences through each client’s discovery locations without duplicating content.

| Surface | Canonical Source | Client Location | Mechanism |
| --- | --- | --- | --- |
| Antigravity global instructions | `.agents/GLOBAL.md` | `~/.gemini/AGENTS.md` | Synchronization symlink to the [bridge](ANTIGRAVITY.md), which tells Antigravity to read the canonical file through the `~/.agents/GLOBAL.md` symlink |
| Antigravity project instructions and skills | [`AGENTS.md`](../AGENTS.md) and `.agents/skills/` | Repository root | Native workspace discovery |
| Claude global instructions | `.agents/GLOBAL.md` | `~/.claude/CLAUDE.md` | Synchronization symlink |
| Claude project instructions | [`AGENTS.md`](../AGENTS.md) | Repository `AGENTS.md` | Direct loading by Claude Code in the default project instruction mode |
| Claude project skills | `.agents/skills/` | [`.claude/skills`](../.claude/skills) | Tracked directory symlink |
| Claude settings | [`home/.claude/settings.json`](../home/.claude/settings.json) | `~/.claude/settings.json` | Synchronization symlink |
| Codex global instructions | `.agents/GLOBAL.md` | `~/.codex/AGENTS.md` | Synchronization symlink |
| Globally exposed skills | [Globally exposed categories](../skills/.domfiles-skill-development/references/domfiles-skill-policy.md#classify-skills) under `skills/` | `~/.agents/skills/<skill-name>`, `~/.claude/skills/<skill-name>`, and `~/.gemini/config/skills/<skill-name>` | Synchronization symlinks using installed names |
| Zed global instructions | `.agents/GLOBAL.md` | `~/.config/zed/AGENTS.md` | Tracked [`home/.config/zed/AGENTS.md`](../home/.config/zed/AGENTS.md) bridge through the managed `~/.config` link |

Antigravity’s [24,000-byte rule limit](https://antigravity.google/docs/rules#size-limits-and-token-budgets) applies after includes expand. Reading the global instructions separately avoids truncation and may [require approval](https://antigravity.google/docs/permissions?tab=cli) when the file is outside the workspace.

None of the `skills/` source namespaces is a project-local discovery surface. Project discovery remains backed by `.agents/skills/*`. Hidden source directories keep global skills, including personal overlays, out of `gh skill`’s default repository discovery. Client-specific roots and differing source and installed names motivate the [distributed skill link contract](../skills/.domfiles-skill-development/references/skill-installation.md#distributed-links).

Full sync, `domfiles sync --core`, and `domfiles sync migrate` [remove symlinks with retired skill names](../home/.local/share/domfiles/sync/migrate). Sync avoids compatibility aliases so each skill appears under one name.

To protect skills in linked projects, the migration skips a client’s skills directory if the directory itself or any parent below `~` is a symlink.

### Claude Code Settings

Claude Code [writes user preferences](https://code.claude.com/docs/en/settings) through the [settings symlink](#agent-discovery). The [tracked settings file](../home/.claude/settings.json) is public and contains only shared, non-secret preferences.

On macOS, `/login` [stores subscription credentials](https://code.claude.com/docs/en/authentication#credential-management) in Keychain by default. Credentials, `~/.claude.json`, and other runtime state under `~/.claude` stay outside the repository.

### Global System-Available Tooling

The [global system-available tooling list](GLOBAL.md#system-available-tooling) names non-standard commands that agents use for development work across projects. The list draws from the dependencies and [repository-scoped commands](#repository-scoped-commands) installed by [`domfiles sync`](../home/.local/share/domfiles/sync/install). It names each tool’s primary executable interfaces rather than every executable a package supplies. Agent runtimes, plugin managers, interactive editors, and system maintenance utilities stay off the list, as do Git and Homebrew, which the [supported environment](#supported-environment) guarantees.

The macOS workstation can use the current Vercel CLI release, so Homebrew manages the `vercel` cask. A root pnpm dependency would also install the CLI in the Home Assistant container, where it is optional.

### Zed Selection-to-New-Thread Key Binding

The `ctrl-enter` binding in `home/.config/zed/keymap.json` uses `workspace::SendKeystrokes` because Zed exposes separate actions for creating an agent thread and adding the active selection, but no single action that combines them. The `cmd-? cmd-n cmd-? cmd->` sequence is intentional: it focuses the agent panel, creates a new thread, returns focus to the selected editor text, then invokes `agent::AddSelectionToThread`, which refocuses the panel and inserts the reference. The focus round-trip preserves the source context and adds dispatch yields around asynchronous thread creation.

## Intentional Workflow Stops

For tasks that change or evaluate workflow interruptions, the [Intentional Workflow Stops](project/intentional-workflow-stops.md) reference document records why particular stops were retained and any conditions for reconsidering them. It is in a separate file so other tasks can skip it.

## Skill Maintenance

### Agent Documentation Composition

Separating [`agent-documentation`](../skills/.domfiles-agent-documentation/SKILL.md) from [`skill-development`](../skills/.domfiles-skill-development/SKILL.md) keeps ordinary instruction maintenance independent of skill packaging and scripting guidance. Both rely on the domfiles-managed global documentation, review, and writing policies rather than restating them.

The [conditional writing composition](../skills/.domfiles-agent-documentation/SKILL.md#apply-documentation-principles) avoids loading editorial guidance for mechanical maintenance while leaving `human-facing-writing`’s discovery description unchanged.

### Agent Task Relay

[`agent-task-relay`](../skills/agent-task-relay/SKILL.md) is a separate skill rather than an `agent-documentation` reference because relay composition is a frequent user-initiated task. Reaching it through the parent skill would load both for work that needs only the relay workflow.

### Contribution Flow

Contribution research and preparation live in [`sensible-contribution-flow`](../skills/sensible-contribution-flow/SKILL.md) so `human-facing-writing` remains useful independently of remote retrieval.

The public workflow’s [command presentation rule](../skills/sensible-contribution-flow/references/execution-boundaries.md#deliver-commands) keeps separate operations individually copyable in installations without global presentation defaults.

The global [contribution authorization policy](GLOBAL.md#contribution-preparation-authorization) delegates authority to named, domfiles-managed workflows. Renaming the installed skill therefore requires updating the policy’s named delegate, the installation mapping, and the retired-name migration together.

### Package Release Note Skills

The [`dom-release-notes-for-humans` overlay](../skills/.dom-release-notes-for-humans/references/release-note-defaults.md#presentation-conventions) retains `*` as its unordered list marker to stay consistent with previously published release notes.

### Shared Skill Contracts

The [Shared Skill Contracts](project/shared-skill-contracts.md) reference document links to related guidance for tasks that change or evaluate a global rule or a shared skill contract. It is in a separate file so other tasks can skip it.

### Skill Catalogs

[`skills/README.md`](../skills/README.md) targets visitors installing public skills without synchronizing the repository. Its examples use user-wide installation, as it recommends. The root [`README.md`](../README.md) and individual skill READMEs intentionally use minimum viable `gh skill install` and `npx skills add` commands, omitting scope flags to keep the focus on the skills.

### Skill Description Limit

The [skill description policy](../skills/.domfiles-skill-development/references/skill-descriptions.md#encoding-and-size) uses a conservative UTF-8 byte cap rather than relying on a client’s character counting. It is an authoring constraint distinct from the [Agent Skills specification’s character limit](https://agentskills.io/specification#description-field).

### Skill Security Scans

The [`human-facing-writing`](../skills/human-facing-writing/SKILL.md) description and its [GitHub Collaboration route](../skills/human-facing-writing/SKILL.md#specialized-routes) intentionally frame GitHub material as copy within the authorized writing unit to avoid Snyk Agent Scan’s [W011 warning](https://github.com/snyk/agent-scan/blob/main/docs/issue-codes.md#W011) on [skills.sh](https://www.skills.sh/porada/domfiles). This framing preserves the skill’s applicability, but its effect on the scan remains unverified.

### Subagent Delegation

The [**Subagent delegation** policy](GLOBAL.md#working-with-other-agents) lives in the global instructions because agents check whether to delegate evidence gathering across many kinds of tasks. Keeping **Model selection** and **Evidence briefs** there lets agents delegate that work without loading a separate skill or announcing its use.

### Subagent Review Corrections

In a sample of 30 review runs, 27 had follow-up reports. Corrections accounted for 156 of the 204 follow-up findings by introducing a defect or leaving an earlier finding unresolved. By position in a reviewer’s sequence, the share of follow-up reports with at least one new finding was 27/54 for the first report, 16/41 for the second, 13/24 for the third, 10/17 for the fourth, and 29/65 for the fifth and later reports. New findings persisted across the sequence, supporting the same depth of [correction verification](../skills/subagent-review-flow/SKILL.md#coordinate-fixes-and-re-review) throughout a review.

A retrospective test recorded where two consecutive qualifying reports from one reviewer would have triggered the [stall rule](../skills/subagent-review-flow/SKILL.md#detect-and-resolve-review-stalls) in this sample. It used the 149 attributed findings that coordinators later corrected as a proxy for validated findings. Each run had two reviewers, and run length was their combined number of follow-up reports assessing a correction. In all seven runs with ten or more such reports, the rule fired by a reviewer’s fourth follow-up report. It fired by that point in three of the other 20 runs with follow-ups. Counting all 156 attributed findings gave the same result. Both counts excluded findings of uncertain origin. Runs with few follow-up reports had fewer opportunities to trigger the rule, and the test examined only this threshold.

### Vitest Skill

The project checks the [`vitest` skill](../skills/.domfiles-vitest/SKILL.md) against Vitest 5 and makes no compatibility guarantees for earlier versions. Most conventions apply across releases, so the skill’s description and scope omit a version requirement.

### Writing Skill Organization

[`human-facing-writing`](../skills/human-facing-writing/SKILL.md) keeps general writing, including connected prose and substantive revision, self-contained in `SKILL.md`. Length, multiple reading units, and revision difficulty alone do not justify loading references. References serve specialized requirements, such as technical accuracy grounded in implementation evidence.

This design prioritizes reducing the context and retrieval cost of a complete writing task rather than minimizing the entrypoint’s size. It keeps substantive writing guidance and revision checks complete in `SKILL.md` rather than reducing them to summaries of their aims, preserving the workflow’s expected rigor and outcomes.

## Synchronization

### Synchronization Checkout State

`__domfiles_is_clean` intentionally compares the tracked working tree with the index and the index with `HEAD`. This keeps index stat metadata alone from making the checkout appear dirty. Untracked files do not affect the result, and paths marked with `git update-index --assume-unchanged` remain excluded so intentional local overrides are respected. This predicate governs dependency reconciliation, synchronization notices, and whether the repository update saves tracked changes. When Git finds tracked changes or cannot complete the comparison, sync runs `git stash create` on a copy of the index. Only a confirmed difference triggers the update’s notice about uncommitted changes. A private Git ref holds the resulting working tree and index snapshots outside the stash list.

Sync skips repository updates and refuses to roll back an interrupted switch while the checkout contains assume-unchanged entries. Git can overlook edits to those working tree files.

Before switching, sync checks added paths against the checkout. A file or symlink can be in the way at the added path itself, where the update needs a parent directory, or inside a directory the update replaces with a file. If the entry is outside the tracked paths the switch changes, sync skips the update. Git does not track empty directories, so rollback does not recreate one the switch replaced and can remove a pre-existing parent directory when deleting an added file leaves it empty.

If the added path or an obstructing parent entry already exists under a different spelling, sync reports the spelling difference. A difference in a parent directory’s spelling alone is allowed. If the check finds an obstruction below that directory, it reports the first spelling difference along the path.

For other obstructions, sync asks Git which paths are untracked, including paths Git ignores. It recommends moving an entry only if Git lists it or a containing directory as untracked. Inside a directory the update would replace, sync names each directory Git lists as untracked just once, including nested repositories. If no listed path covers the obstruction, sync says Git may track it under another spelling. In either spelling case, sync advises backing up ignored files before updating the checkout directly with Git.

If sync cannot finish checking whether it is safe to switch, it reports “Failed to update the repository” and leaves the checkout unchanged. It gives no specific cause for the incomplete check. This can happen when a required listing is unreadable or a filename containing a newline makes a listing ambiguous.

Before rollback, recovery identifies any check it cannot finish and stops with the checkout and saved state intact. Recovery checks each parent directory before inspecting or restoring a path. A symlink at a parent is a separate checkout entry. Reading or removing a child through it could affect a file outside the switch.

### Synchronization Tests

The `domfiles sync` integration tests in `packages/tests/src/domfiles-sync/` are split by area so Vitest can run the files in parallel. Each area exercises the same sync workflow. Copying its Git checkout setup and subprocess controls into the area files would leave several versions of that environment to keep in sync. The sibling [`fixtures.ts`](../packages/tests/src/domfiles-sync/fixtures.ts) holds the shared fixture builders, command runners, command stubs, and output normalization. File-specific helpers stay with their tests. This exception to the **Local helpers** convention in the [`vitest` skill](../skills/.domfiles-vitest/SKILL.md#test-structure) applies only to these integration tests.

### Synchronization Workflow

`domfiles sync` is the repository’s canonical update path. It intentionally establishes the repository-managed state, including replacing the initial contents of managed paths. That replacement is expected synchronization behavior rather than accidental data loss.

Synchronization links the repository’s `home/.local/bin` directory to `~/.local/bin`. Commands resolve their real paths to load `domlib` from the same checkout. The sync entrypoint also loads its private modules from that checkout’s `home/.local/share/domfiles/sync/` directory.

All checkouts for the same user share the sync state directory, `~/.local/state/domfiles`, outside the paths sync replaces. A [child process](../home/.local/share/domfiles/sync/lock) holds the per-user lock so stages never inherit it. The sync process keeps the write end of a FIFO open on file descriptor 9 across stages and restarts. Closing it can release the lock before the run ends.

The `run` file identifies the sync process and its lock holder. It also carries report events across stage subshells and restarts. The `status` file records the exit status and one code per warning, including repeats, for the last run that reported a result. A waiting sync can reuse that result only if it was recorded during the wait and the checkout and arguments match.

Sync reads `HEAD` before loading its modules. After a successful update, the restarted sync skips a second fetch only when `HEAD` still matches the commit this run installed. If startup recovery rolls back an interrupted switch, sync restarts under the same lock to load the restored launcher and modules. Otherwise it reads `HEAD` again after recovery and restarts if the commit changed. The shell opens the launcher before the first read, so an update in that interval can pair the old launcher with new modules. Uncommitted edits and a switch that another process rolls back before this sync takes the lock can both leave the two reads equal.

On macOS, sync records each pending app restart in a `restart-<app>` file in the state directory before writing the preference. A failed or interrupted restart stays pending for the next macOS stage. If the app isn’t running, sync clears the marker because the app will read the settings at launch. Sync still checks the current settings every time.

The state directory also holds each checkout’s update marker (`update-<id>`), lock file (`update-<id>.lock`), private Git worktree (`update-<id>.worktree`), and scratch directory (`update-<id>.tmp`). Updates and recovery hold the checkout lock on file descriptor 4. Child processes inherit it, so a later sync must wait for them to release it before recovering the checkout.

Holding the checkout lock lets sync clear stale locks on its scratch indexes and private refs. Before switching the working tree, sync waits for an existing Git index lock to clear, then rechecks the checkout for changes the lock holder made. Sync also waits for Git’s locks before writing the checkout’s index or moving `master` and reports any lock that persists.

`domfiles sync` is a best-effort workflow that prioritizes completing as much independent work as possible with minimal interruption. It can finish despite visible failures only when the main workflow or a sync stage explicitly handles them and later work does not depend on the failed operation. A warning leaves the exit status at zero unless a required operation fails. Expected skips don’t count as warnings. The final dependency status is advisory.

#### Interrupted Sync Recovery

Sync rebases and reapplies saved changes in the private worktree. The marker records when sync starts switching the working tree, index, and `master` to the result. After an interruption, sync rolls back an unfinished switch before running a stage. A prepared update, a completed switch, and a completed rollback need only cleanup.

An interrupted write can leave a regular file empty or truncated. Recovery accepts the file if its bytes match the start of an applicable saved version, up to and including a complete copy. A symlink must match exactly.

If another Git operation moves `master` during the switch, sync can preserve the new tip and roll back the checkout when the new commit has the same tree as the original commit or the saved index. For any other tree, sync stops before rollback and keeps the marker and private refs. Even committing only part of the staged changes can require manual recovery.

The [manual restore procedure](project/interrupted-sync-recovery.md) explains how to reconcile a moved branch or recover when an interrupted write leaves the launcher or a module unable to start. It uses Git, the marker, and the private refs under `refs/domfiles-sync/`. The steps are separate so routine sync tasks can skip them.

## Shell Integration

The [Shell Integration](project/shell-integration.md) reference document records design decisions and constraints for tasks that change or evaluate the repository’s shell code or command entrypoints. It is in a separate file so other tasks can skip it.

## Tooling

### Fish Prettier Plugin

The plugin runs `fish_indent` through Node.js, so it cannot run in Prettier’s standalone mode. The plugin has no pragma hooks, so `checkIgnorePragma` and `requirePragma` do not gate formatting and `insertPragma` adds no pragma.

The plugin supports only one registration per formatting call. This limit covers repeated entries for the same object and separately loaded copies of any version.

#### Input and Output

- **Line endings:** The plugin supports only LF for input and output. Prettier normalizes carriage returns before the plugin sees them, which can end a comment or change a quoted string. Writing CR or CRLF can change command boundaries or break line continuations.
- **Markdown:** Prettier can strip significant trailing spaces from fenced Fish code, including escaped spaces, even with embedded formatting disabled.

#### Whole-File Formatting

- **Cursor mapping:** `fish_indent` supplies no source map, so Prettier estimates cursor positions by comparing the input and output. Interior positions can shift. A cursor at the end of the input can land before added text, even when the input ends in an escaped newline. Prettier returns `-1` for blank input.
- **Indentation and stability:** `fish_indent` controls indentation regardless of `tabWidth` and `useTabs`. Some blocks and line continuations change on a second pass. This limitation covers only changes that `fish_indent` reproduces.
- **Line continuations:** When a comment follows `&&`, `||`, or a pipe operator, `fish_indent` can duplicate the first character of the next unindented command. This can happen even with more comment lines in between. For example, `echo a` becomes `e echo a`.
- **Partial ranges:** `fish_indent` has no range API, and Prettier’s range calculation does not recognize the `fish` parser. Prettier leaves LF text unchanged if the range stays partial after normalization. Removing a byte order mark or normalizing CRLF can turn a partial range into a whole-file request. Prettier can also change line endings outside the range.

#### Comment Wrapping

After `fish_indent` runs, the plugin separates the shebang and any consecutive `#!` lines from the code or comment immediately below them with an empty line. If token offsets disagree with the source length, the plugin skips wrapping throughout the file.

The plugin wraps full-line comments, including trailing comments that `fish_indent` moves onto their own lines. Comments that remain on the same line as code stay unchanged. Wrapping targets `printWidth` but can exceed it for unbreakable text or to avoid creating markup or a `prettier-ignore` marker.

An empty line or a change in indentation separates blocks. Within a block, consecutive lines form a paragraph. A line of one or more `#` characters separates paragraphs, even with trailing spaces or tabs. When reflowing a block, the plugin writes one `#` per line and a single `#` line between paragraphs. It drops leading and trailing separators. A block of only separators becomes a single `#` line.

A `#!` line, a CSpell marker, a standalone `prettier-ignore` marker, or [protected markup](../packages/prettier-plugin-fish/src/wrap-comments/index.ts) keeps the whole block intact. A CSpell next-line suppression also protects the following block, even across one empty line. Other directives, including Vim modelines, can wrap as prose.

### Metal Toolchain

The Metal Toolchain is optionally provisioned in non-CI macOS environments with full Xcode. Users manage first-launch setup, license acceptance, and Xcode selection, preserving the [Command Line Tools–only baseline](#supported-environment).

### Peer Dependency Versions

Every peer dependency in workspace packages intentionally uses the version `"*"`. The workspace catalog, root dependency declarations, and lockfile maintain the concrete compatible versions, so repeating version constraints in individual workspace packages would duplicate the same policy. These ranges are complete declarations rather than missing compatibility constraints.

### pnpm Execution and Lockfile Behavior

With an exact `packageManager` pin at major 12 or newer, pnpm 12 stores that pin in the leading environment document in `pnpm-lock.yaml`. With the default `pmOnFail: download`, every command, including a version query, reconciles its `packageManagerDependencies`. A frozen install fails when this document is missing or stale instead of updating it. The `packageManager` field and both lockfile documents therefore change together during a pnpm major upgrade.

The [`doclint` launcher](#repository-scoped-commands) relies on pnpm’s default `verifyDepsBeforeRun: install` behavior to install missing or outdated dependencies before running the command. Recheck this behavior when the pinned pnpm major version changes or `verifyDepsBeforeRun` is overridden.

### Repository-Scoped Commands

`doclint` belongs in the root `dependencies` because agents and users run it outside domfiles development.

`doclint` is an ESLint-backed Markdown CLI implemented in [`packages/doclint`](../packages/doclint), not a skill-owned portable script. It uses the domfiles Node.js and pnpm installation rather than dependencies in the repository being checked. Native ESLint configuration and plugins provide its extension mechanism rather than a custom rule runner. Its [usage and coverage](../skills/.domfiles-agent-documentation/references/check-markdown.md) belong to the `agent-documentation` skill.

The [`doclint` launcher](../home/.local/bin/doclint) resolves the command and its dependencies from the domfiles checkout that contains the launcher. It preserves the caller’s working directory so relative paths resolve there. `package.json` and `pnpm-lock.yaml` determine the installed versions. Parallel copies through global pnpm state are intentionally unsupported.

The [checkout selection procedure](../AGENTS.md#checkout-command-selection) exercises worktree launchers without changing the provisioned installation or introducing another command interface.

### ripgrep Configuration Isolation

Without `--no-config`, `rg` combines its command line arguments with those in the file selected by `RIPGREP_CONFIG_PATH`. A configuration file can supply `--pre`, which runs another program against every searched file. A bare invocation is therefore an execution surface rather than a read-only search, so the [global tooling guidance](GLOBAL.md#system-available-tooling) requires `--no-config` on every agent invocation.

### Worktree Location

Zed rejects absolute `git.worktree_directory` values and requires the resolved directory to stay within the repository or its parent, so the shared root lives in `~/Projects`. For repositories directly under `~/Projects`, the [Zed setting](../home/.config/zed/settings.json) places new worktrees in a per-repository directory under `~/Projects/.worktrees`. Repositories elsewhere resolve it relative to their main checkout.

### Zed CLI Open Behavior

`cli_default_open_behavior` remains explicit in [the user settings](../home/.config/zed/settings.json) to avoid repeating [CLI open behavior setup](https://github.com/zed-industries/zed/blob/v1.21.0/crates/zed/src/zed/open_listener.rs#L743-L768). When the setting is absent and a CLI request reaches that setup, Zed prompts for the preferred behavior and writes the selected value back to the user settings file. The [**Zed settings**](../AGENTS.md#general) policy owns the redundancy criterion.
