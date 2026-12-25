# Repository Audit

An audit ends with a report. Findings alone never authorize repairs. If the user also requests changes, use the applicable change workflow and treat the audit as its evidence gathering phase.

## Resolve Scope

Audit one repository per run. Use the current repository unless the user names another. If the request spans several repositories, ask which one to audit.

Look for findings and opportunities in the selected local artifacts and the results of checks against them. Don’t search CI history, job logs, issues, pull requests, or other hosted activity for leads unless the user explicitly requests that search.

Limit external verification to what you need to determine which rules apply or check a specific fact about the target. For example, check a workflow setting against official documentation or follow a link in the project instructions to an issue that explains an exemption.

Investigate or report on Dependabot logs, update history, or operational failures only when the user explicitly asks. Still report defects you can establish from the selected local Dependabot configuration.

Honor the user’s constraints and exclusions before proposing any choices. Inspect only the instructions and inventory needed to offer meaningful choices. Leave builds, installations, and substantive checks until the scope is settled.

1. Default to the current contents of Git-tracked regular files. For an audit of what a commit would disclose publicly, follow [Publication Audits](publication-audits.md) before inventorying paths. Publication selects the target independently of the audit areas.
2. Apply the project’s scope and reporting rules, including any **Audits** section in applicable `AGENTS.md` files. Resolve explicit paths and categories through [Audit Path Selection](audit-path-selection.md). Apply project rules that depend on the resulting scope, such as exemptions inherited through workspace consumers.
3. Identify which [audit areas](#audit-areas) apply within the selected paths. Use evidence from the target, such as its languages, manifests, tests, and documented interfaces. For requested output that hasn’t been built yet, use the build contract and confirm the inventory after building.

Omit inapplicable areas, such as Types where there’s no type system to assess. An unavailable tool can limit verification without making an area inapplicable. If an explicit selection appears inapplicable or leaves an empty scope, explain why and resolve the discrepancy without broadening the request.

### Name Audit Threads

For an explicit `audit` invocation in T3 Code, rename the current thread once the repository and any named paths are clear, before asking about audit areas. Pass `action: "rename"` and `title` to `t3_thread_update`. Omit `threadId`. Preserve the `⤷ ` prefix on managed threads under **Thread titles**. If you can’t rename the thread, report the limitation and continue the audit.

Use `Audit: <project-name>`. Parse the target repository’s `origin` locally and extract only the namespace and repository name without the `.git` suffix. Omit `porada/` and retain organization names, as in `Audit: domfiles` and `Audit: standard-config/oxlint`. If `origin` is absent, local, or lacks a namespace, use the main checkout’s directory name.

Count distinct paths the user selects directly, before expanding directories. Ignore exclusions and audit areas. Omit the suffix for the whole repository or when the user names no paths.

- For one path, append its name in parentheses. Include only enough parent directories to distinguish it from others of the same kind. For example, `packages/doclint` gives `Audit: domfiles (doclint)`.
- For two or more paths, append the count in parentheses. Use `packages` when every path is a package root and `paths` otherwise, as in `Audit: domfiles (2 packages)` and `Audit: domfiles (3 paths)`.

Update the title if the user revises the repository or paths during scope selection. Keep it through follow-ups and rechecks.

### Ask About Open Choices

When choices remain open, show the repository, target, path scope, and material exclusions. Offer a numbered list of applicable areas with a short description of what each adds. Keep the numbers below stable across replies. Let the user narrow the paths or select a commit for a publication audit.

Accept names, numbers, ranges, combinations, and exclusions. A range such as `1–4` or `1-4` selects all applicable areas from 1 through 4. “All” means every applicable area within the agreed boundaries. Ask only for undecided choices and start once they’re settled, without a second confirmation.

- `/audit` asks the user to select areas for the current repository.
- `/audit packages/parser` limits the proposal to that directory. “All except 7” then selects every applicable area there except Tests.
- `/audit dependencies` starts only the dependency audit when the target is otherwise clear.

If the user changes a constraint, update the affected choices. Don’t silently add areas or paths that became eligible after selection.

## Audit Areas

Use the following numbers as selection identifiers. Each area stands alone. Apply the project’s rules and relevant domain skills to the selected work without starting their other workflows. For example, a dependency audit uses the project’s guarantees to judge a dependency finding without starting a general search for broken guarantees.

| # | Area | What to Check |
| --- | --- | --- |
| 1 | Guarantees | Exercise documented behavior within supported environments. Probe boundaries, exceptions, and accepted limitations. Check whether the project defines its coverage precisely enough to classify concrete cases. |
| 2 | Project rules | Check conformance with applicable instructions, conventions, and architectural constraints. Revisit in-scope exemptions whose documented rationale no longer holds. Review agent instructions and skills for authority, ownership, routing, discovery, supported installations, and workflow consistency. Use `agent-documentation` for both and `skill-development` for skills. |
| 3 | Documentation | Check comments, examples, and documentation against the implementation, supported environment, and current rationale. Look for typos, contradictions, duplicated durable details, and misplaced guidance. Report every incorrect claim. Apply **Marketing omissions** when judging what a curated README leaves out. |
| 4 | Code quality | Look for dead or unused code and assets, redundancy, inconsistencies, typos, and structural issues. Identify reimplementations of language, standard library, or existing shared functionality. With a comparison baseline, apply the reimplementation check to new code. |
| 5 | Types | Check type precision, inference, consistency, duplication of semantic contracts, unused exports, and public compatibility. Trace shared types through their consumers and run applicable type checks. |
| 6 | Dependencies | Check declarations against actual usage, ownership, and distribution. Account for runtime and type imports, peers, tests, builds, scripts, configuration, bundled code, and workspace consumers. Identify missing, redundant, unused, or misplaced dependencies. |
| 7 | Tests | Compare coverage with supported behavior, including failure paths. Check what assertions establish, reliability, isolation, and unnecessary complexity. |

For projects using JavaScript, TypeScript, Knip, or pnpm catalogs, apply the relevant checks in [JavaScript and TypeScript Audits](javascript-and-typescript-audits.md) within the selected areas.

## Inspect Selected Areas

Cover every selected area across its entire reportable scope. Divide large inventories into complete, non-overlapping passes and continue without pausing between them. Track what remains unexamined. Combine results across passes and areas.

A thorough audit can yield no findings or opportunities. Don’t broaden the search or lower the standard of evidence just to have something to report.

Use the global **Project criteria** policy. Where the project doesn’t define what establishes its guarantees, use the README and documented public interface. Respect a project’s specific defect criteria and evidence requirements.

Inspect material outside the reportable scope only as needed to support an in-scope conclusion. Keep excluded consumers in the analysis when their usage matters. Filter findings by the selected paths and areas, even when a tool examines more. Supporting evidence never makes its source reportable. Preserve read restrictions throughout.

### Choose Checks

Use relevant project checks, including tests and linter or formatter check modes. Establish the effective inputs, configuration, and effects of the whole invocation, including launchers, startup files, plugins, hooks, lifecycle steps, and indirect reads. A check mode flag alone doesn’t establish that a command preserves the target.

Exercise relevant configurations the project uses or supports, including combinations of documented options and supported consumer settings. Don’t go beyond those configurations just to find more issues, even through command-line overrides, temporary configurations, or sample consumers. If the user requests another configuration or you need one to isolate a specific problem, distinguish its results from failures under supported settings.

Keep tracked artifacts unchanged in the audited and shared tool checkouts, including manifests, lockfiles, snapshots, configuration, and tracked generated files. Preserve existing work and the inputs under review. Do not apply fixes or format source.

- Install or reconcile prescribed dependencies when needed under **Prescribed acquisition**. Run required builds, including builds that produce a distribution for inspection. If the user selected an existing artifact, preserve and inspect that artifact.
- Allow necessary disposable generated output and tool-managed caches. Ignored status alone doesn’t establish permission to overwrite a path. Use `agent-task-directories` for agent-managed scratch data.
- Omit optional checks whose effects or target fidelity can’t be established. Continue independent inspection and report material gaps. Use **Execution checkpoints** when a decision or additional authority is necessary for requested evidence. Don’t bypass required entrypoints or build new isolation infrastructure solely to run a check.

### Establish Findings

Apply **Validation evidence** to the revision, inputs, settings, dependencies, and execution conditions actually checked. Verify that tools examined the intended inputs, accounting for ignored files, partial runs, and empty input sets. Before citing the number of generated cases as evidence of coverage, check how much the inputs varied along each dimension tested. Validate diagnostics individually. A clean result establishes only what that check covered.

Check findings and proposed edits against the effective linter and formatter rules for each affected file, including those required by agent instructions. Propose an edit only if you can verify that the tools would accept it and leave it intact. Passing checks on the original file alone can’t establish that. If inspection leaves doubt, test a representative edit in isolation when permitted. Report any independently established problem even when you can’t recommend an edit.

Flag an enforced convention only if it causes a demonstrable problem. Report the conflict at its source when that source is in scope. Otherwise, report the effect within scope and cite the rule as evidence.

Apply [Standing Audit Decisions](standing-audit-decisions.md) when deciding what to report for **My open source projects**.

Classify each item by what the evidence establishes. For a finding, identify a concrete problem in a selected area and explain why it requires a change.

- **Defects:** Reproduce the broken guarantee within supported scope. Give the input, relevant settings, expected behavior, and observed result. When the project extends a tool, compare the tool alone under equivalent settings and establish the project’s contribution before attributing the defect. Apply **Upstream bugs**. Use authoritative installed behavior, official documentation, or source when checking tool behavior.
- **Violations:** Show the concrete contradiction with a rule or factual claim. Direct inspection can establish a static violation. If the wording of a supported scope condition or accepted limitation leaves a concrete case undecidable, report the ambiguity as a violation and name the input, configuration, or environment that exposes it.
- **Unused or redundant items:** Establish whether the item still serves a purpose and what removal would change. Account for indirect consumers, public compatibility, tooling, performance, and test fixtures. Identical output on sampled inputs or a lack of direct references alone doesn’t establish redundancy.
- **Test coverage:** Identify an explicit testing requirement the project doesn’t meet or show how a regression in supported behavior could pass the project’s existing checks. Use a representative mutation when useful. Distinguish checks needed during the audit from tests the project should maintain. The absence of a particular CI job, dedicated unit test, or distribution test suite alone doesn’t establish a gap.
- **Opportunities:** Show what a specific change would add beyond the project’s requirements. Apply the same standard of evidence to the claimed benefit as to a finding. Omit generic best practices, speculative improvements, and preferences without a demonstrated advantage for this project.
- **Verification limits:** If the evidence can’t establish behavior, describe what remains unverified. Don’t infer intent, invent a guarantee, or present an unconfirmed defect as a finding.

## Report Results

Follow the global **Findings** and reporting policies. Give one consolidated report with findings first. If there are none, say so and qualify the conclusion by actual coverage. Don’t offer to fix the issues you report.

1. Report every supported finding in scope. Cite the affected location and any applicable guarantee or rule. Include the versions tested, grouping shared environment details where useful. Distinguish inspection from executed checks. For dependency findings, cite the owning manifest or workspace configuration and concrete usage or resolution evidence.
2. State the resolved scope and any fallback sources used to establish guarantees. In a guarantees audit, report scope concerns separately if the project leaves its supported scope undefined or excludes behavior users could reasonably expect. Explain the expectation without treating an excluded case as a defect.
3. Identify unexamined scope and material verification limits, including checks omitted because of their effects or target fidelity.
4. List the areas probed where no defect was found, one line per area. Describe the behavior examined without listing routine passing diagnostics.
