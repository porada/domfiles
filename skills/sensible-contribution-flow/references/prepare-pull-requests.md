# Prepare Pull Requests

Use these checkpoints by default in the entrypoint’s [selected workflow](../SKILL.md#select-workflow). Apply explicit task-scoped procedural and evidence check waivers under [Authority and Security](../SKILL.md#authority-and-security) before planning the affected phase. A waiver does not supply missing evidence, authorize another effect, or complete a human-only checkpoint.

## Enter Supplied Checkout

For a new pull request, begin setup only after the preliminary [assessment of contribution fit](../SKILL.md#assess-contribution-fit). For a [revision](revise-existing-pull-requests.md), start from the existing contribution. Apply the shared [execution boundaries](execution-boundaries.md) throughout.

Read the supplied checkout’s instructions, confirm the repository and checkout your tools target, and record `HEAD` and its branch or detached state. For a revision, reuse the checkout selected for the existing contribution. For a new pull request, stay in a supplied worktree or a checkout with pending work the task needs. Otherwise, apply any workspace preferences within setup authority. Continue in the current conversation unless the user requests a separate one.

Verify the intended upstream repository and target branch from task context and non-secret metadata. Don’t assume that the default branch is named `main` or `master`, or that remote names establish repository roles. Reuse a remote that identifies the intended upstream. If none exists, include adding an upstream remote at its verified public destination as a fetch prerequisite. Apply [Configure Git Remotes](execution-boundaries.md#configure-git-remotes) to necessary local setup or updates. Don’t overwrite a conflicting remote configuration or expose embedded credentials while resolving it.

Resolve [authority](../SKILL.md#resolve-scope-and-authority) for the fetch and any necessary remote or checkout setup. When applicable instructions expressly delegate early setup, verify their conditions and retain the user’s exact instruction with the verified target, covered effects, and fetch boundaries. Otherwise present that target and those operations and obtain only the authorization still needed.

Defer [branch selection](#select-branch-and-scope) until after the fetch unless checkout setup requires a provisional branch and starting point. Record the branch identity and authorized setup or replay effects before creating the branch or changing history. Account for automatic effects such as setup scripts and additional checkouts. Exclude uncovered effects or obtain authorization first.

Fetch the verified target as soon as preflight is complete, during checkout setup or separately. Use the client’s declared permission model to request the narrowest necessary network and Git metadata write access when performing the operation that needs it. Don’t attempt a write known to be forbidden or elevate a read-only probe to reserve access. Leave implementation approval, publication planning, history inspection, and rewrite planning until after the fetch unless needed to perform it safely. Defer the full assessment, proposal, review, and validation tool inspection until after this fetch.

When existing permissions cover the operation, proceed without another prompt. If required access is declined or unavailable, stop setup under the shared execution boundaries. An early permission grant doesn’t authorize later phases or extend the client’s grant lifetime.

After a checkout change, read the new checkout’s instructions and verify the repository, checkout, and branch. Verify the starting commit of any new branch against the selected base. If setup runs a script, confirm successful completion before work that depends on it or could overlap its writes. Check which dependencies are present when authorized work first needs them.

[Synchronize](#synchronize-with-upstream) from the fetched snapshot. Supply the completed authorization record to the resolved [commit workflow](../SKILL.md#compose-with-peers) for necessary history updates, retaining any limits on base-only replay.

After setup access and the initial fetch, run the early phase of [Resolve Publication Destination](hand-off-contributions.md#resolve-publication-destination) before substantial implementation when the selected outcome needs publication. Collect destination evidence sooner whenever the commit workflow needs it for rewrite eligibility or preservation of published work. A direct upstream clone supports authorized local preparation without a fork. Defer hosted fork creation and publication to the [publication handoff](hand-off-contributions.md#complete-deliverables). Necessary local remote setup for authorized work may happen earlier.

Inspecting current upstream files remotely doesn’t synchronize the contribution branch. Setup doesn’t settle whether a contribution is justified.

## Select Branch and Scope

Retain a branch verified to belong to this contribution, including one created during checkout setup. When a new branch is needed, start it at the freshly fetched upstream target by default, during checkout setup or the first synchronization. If that would leave behind work the user wants to include, establish how to retain it within the authorized scope before switching branches.

Keep the branch name extremely concise, lowercase kebab-case, without prepositions or prefixes by default. The name identifies the distinguishing change rather than repeating the full title.

The branch name and pull request title remain provisional as the changeset develops and may be revised before submission. After submission, preserve them unless the user requests a change. Renaming the branch doesn’t authorize renaming or moving the user/application-managed checkout. If a pre-submission rename affects an already published remote branch, establish authorization for the needed publication or cleanup separately rather than silently changing remote state.

## Synchronize With Upstream

For a request limited to refreshing and integrating upstream, fetch the selected target once, integrate that snapshot, validate the result, and stop at the requested handoff. Later movement of a remote-tracking ref doesn’t extend the task or justify another merge. A later explicit refresh starts a new synchronization. Necessary investigation or recovery from an integration failure remains in scope against the selected snapshot.

For broader contribution preparation, synchronize at setup and immediately before final readiness, and whenever a material delay or new integration evidence makes the verified baseline stale. Internal correction rounds reuse the current baseline. A separately resumed preparation or revision round starts with a fresh upstream check and ends with the final readiness check. These checkpoints don’t apply merely because a synchronization-only task concerns a pull request. Publication destination and lease checks remain separate and apply whenever publication is requested.

1. Reuse applicable setup inspection of the checkout’s instructions, or read them before proceeding. Reuse a fetch performed for this synchronization only if you can verify the upstream source, target branch, and fetched commit. Checkout setup may supply that fetch. If a fetch is still needed, verify the checkout, upstream repository, remote, and target branch, then perform the authorized scoped fetch. Record the named source and its resolved commit ID as the snapshot for this operation.
2. Verify the [contribution branch](#select-branch-and-scope), creating it if needed for a new pull request. If the branch lacks the fetched commit, apply [shared pull request history preservation](revise-existing-pull-requests.md#preserve-shared-pull-request-history) before selecting a merge or rewrite. For a fast-forward-only update in a synchronization-only task, perform the authorized update directly under the [execution boundaries](execution-boundaries.md). For other necessary updates, supply the named source, selected snapshot, operation, and actual authorization record to the resolved commit workflow through its entrypoint. Request a merge as merge execution, not a history rewrite. That workflow establishes operation eligibility and an execution baseline, preserves the named merge source, presents a proposal only when its confirmation rules require one, and performs the authorized update.
3. Record the verified result, then confirm that the contribution branch contains the selected snapshot’s commit and the intended contribution still fits. Revalidate any affected integration and review the resulting delta when synchronization changes the reviewed result. Don’t repeat the history mechanics or validation owned by the resolved commit workflow.

Branch updates are confined to the contribution branch. Don’t rebase, merge into, reset, or synchronize a repository’s primary branch as a substitute. If eligibility can’t be established or the approved update can’t be completed, report the remaining synchronization requirement rather than claiming readiness or silently selecting another method.

## Plan and Implement Contributions

By default, plan for at least two meaningful commits when the changes can be reliably separated. The usual minimum is the implementation followed by `Update documentation`. Don’t invent documentation, empty commits, or artificial boundaries to reach a count, and keep documentation with the implementation when it is necessary for that commit’s correctness.

If a reliable split isn’t possible, use one commit whose complete message is the exact pull request title unless the user explicitly selects different packaging or message conventions. When that convention applies, use the resolved writing workflow to [check the title as a commit subject](prepare-post-content.md#compose-content) before supplying it to the commit workflow as required wording.

### Implement and Review

Confirm the [review plan](#plan-review) before implementation. Implement only the approved contribution scope. Respect the execution boundary’s dependency and protected content gates before dependent work. Satisfy the repository’s applicable checks with [valid prior evidence](execution-boundaries.md#reuse-validation-evidence) or fresh checks, inspect the actual changes, and follow the [implementation review responsibilities](#review-contributions). Report omitted checks, including tests, and their material limitations without implying completion. Correct validated in-scope findings within the existing mutation authority. A material change to the agreed outcome or approach returns to the user for a scope decision, and separate approval gates remain applicable.

### Prepare Commits

After any required [pre-commit review](#review-implementation), give the resolved commit workflow the actual changes, packaging constraints, applicable validation evidence, and authorization record. It applies its shared authorization, conditional proposal, and verification procedures with any explicit user waiver. Continue through covered effects under an explicit scoped commit request, a one-off history update request, or a valid continuing grant without duplicate confirmation. For uncovered effects, present only the approval still required, rather than ending with an uncommitted-work summary and waiting for “Proceed.” An implementation plan or accepted finding alone doesn’t authorize creating or rewriting commits.

Keep the authored commits coherent on their own. For approved post-review fixes, apply [shared pull request history preservation](revise-existing-pull-requests.md#preserve-shared-pull-request-history) before asking the resolved commit workflow to map pending changes to existing commits or independently useful new commits. State explicitly when an authorized rewrite is needed, allowing separate new commits in the same plan. When every change belongs in a new commit, request only those new commits. Selecting an operation doesn’t authorize its execution.

### Continue After Commit Preparation

If committed review was selected, start or resume the [review workflow](#plan-review) with the complete set of commits in the [review scope](#review-implementation) and their integration. Include retained commits that still need coverage, even when no commit was created or rewritten.

Then return to [finalization](#finalize-pull-requests) for a new pull request or to [finish the revision](revise-existing-pull-requests.md#finish-the-revision) for an existing one. A local commit doesn’t complete contribution preparation.

## Review Contributions

### Plan Review

For an initial pull request, assess the concrete proposal before implementation. Use the [contribution assessment](../SKILL.md#assess-contribution-fit) to challenge the proposed solution. For mechanical changes without a material design decision, the implementing agent performs this assessment. Otherwise, use one independent in-client design reviewer when available.

If the client supports multiple authorized model providers, prefer a design reviewer whose provider differs from the proposing agent’s. Check [disclosure authority](execution-boundaries.md#limit-data-and-service-access) before sharing the proposal.

For implementation review, use the workflow selected by the user or applicable instructions. If neither selects one, use an independent in-client reviewer when available. Honor the user’s stage selections and waivers. For requests limited to working tree changes, use only stages that don’t require a commit. If a required stage conflicts with the requested endpoint, resolve that conflict before implementation.

Before implementation, verify authority for the selected reviews and [disclosures](execution-boundaries.md#limit-data-and-service-access), including follow-ups, replacements, and repeat reviews. Identify the recipients, providers, and material when requesting approval for uncovered exchanges at the execution checkpoint. When asking for preparation approval, say which reviews will run after validation and which will run after commit preparation.

### Review Implementation

The agent owning final contribution delivery coordinates implementation review. An implementing child may return its scoped changes, validation evidence, limitations, and required decisions to that coordinator before this review, without claiming contribution readiness. A full handoff transfers these responsibilities to the receiving conversation. Any review or commit duties expressly assigned to a child remain subject to its actual authority and the workflow’s prerequisites.

Review the complete contribution against its recorded baseline, including mechanical and documentation changes. For revisions, review the [revision delta](revise-existing-pull-requests.md#revise-the-implementation) and affected integration. Give the selected workflow this scope, the evidence, and established authority through its entrypoint.

After validation, complete pre-commit review before preparing commits or delivering working tree changes unless the user waives it or selects only committed review. Run only the pre-commit stages of a staged workflow at this point.

Before [committed review](#continue-after-commit-preparation), complete any necessary [commit preparation](#prepare-commits) under this contribution’s authorization, [packaging and title rules](#plan-and-implement-contributions), and [shared history protections](revise-existing-pull-requests.md#preserve-shared-pull-request-history). This order also applies when the user selects only committed review.

Proposal assessment and implementation review cover the agreed outcome, scope and exclusions, upstream fit, decisive upstream evidence, and repository requirements. Implementation review also examines the changeset and validation results for unsupported claims, correctness problems, performance or other regressions, and unnecessary changes. Passing tests are evidence, not a replacement for assessing whether every change belongs.

Give reviewers read-only assignments and require concise evidence-backed findings with locations. When independent review is applicable but no reviewer is available and no applicable workflow requires one, perform a fresh self-review and disclose the lack of independence. Review doesn’t authorize additional tools, external processing, or changes outside the task’s authority.

For delegated reviews, use the resolved [review workflow](../SKILL.md#compose-with-peers) for coordination and finding resolution when available. In every review, validate findings against current evidence, applicable requirements, and settled decisions before acting. Intent or a prior decision alone doesn’t establish correctness. Record each finding’s evidence-based disposition and remaining uncertainty. Correct only validated in-scope problems within the existing mutation authority.

At each required stage, validate corrections and review the corrected changes and affected integration. Resolve validated in-scope findings and complete required verification before advancing. Require an explicit review status stating whether any findings remain standing and what verification remains. If the result changes later, follow the selected workflow’s continuation rules and refresh affected coverage before declaring readiness. Disclose waived reviews, material evidence gaps, and stopping boundaries. User-supplied findings enter through the [findings workflow](../SKILL.md#incorporate-feedback-and-findings).

## Finalize Pull Requests

Prepare the title and body through [post content preparation](prepare-post-content.md), updating an early draft if one exists. Reflect the actual outcome and review and validation status. Resolve the user’s editorial feedback through [content finalization](prepare-post-content.md#finalize-content). Reassess the provisional branch name against the actual change and record any authorized rename against the same task-owned branch.

Follow [single-commit title alignment](#align-single-commit-titles) to check revised wording before adoption and align the commit message afterward. Preserve exact wording the user has settled unless they authorize changing it.

After final code, history, and editorial changes, repeat [upstream synchronization](#synchronize-with-upstream) and the [readiness check](#check-submission-readiness). A new integration change may require targeted validation or delta review, but not an automatic restart of the entire review.

## Align Single-Commit Titles

Use this checkpoint during initial preparation and revisions to existing pull requests when the single-commit title convention applies. Before adopting newly written title wording, [check it as a commit subject](prepare-post-content.md#compose-content). An explicit instruction selecting different message conventions or limiting the task to prose, remote metadata, or working tree changes doesn’t authorize an amendment. Otherwise, once an authorized title revision is adopted, check the contribution’s commit count and complete message. For exactly one existing commit with a different message, automatically invoke the resolved commit workflow to amend that message to the exact title. Don’t leave the amendment as an optional follow-up. Draft alternatives, read-only work, and remote title changes not adopted within the authorized task don’t trigger an amendment.

Supply the title change request or applicable continuing grant as the authorization record. Have the commit workflow proceed under that authorization, presenting a proposal only when its shared confirmation rules require one. Keep the operation message-only, preserving contribution content and unrelated index and working tree state. Retain that workflow’s eligibility checks, message constraints, and separate approval and security gates. If one prevents the amendment, report the specific requirement rather than claiming alignment. Verify the recorded complete message before readiness. A title amendment alone doesn’t authorize publication.

## Check Submission Readiness

Complete [single-commit title alignment](#align-single-commit-titles) for any adopted title revision before checking the resulting state.

Recheck the relevant prior work and current upstream evidence from [contribution assessment](../SKILL.md#assess-contribution-fit). Determine whether intervening work has resolved or narrowed the problem or invalidated the motivation. Return to assessment when that evidence changes the selected outcome or scope rather than claiming the original contribution is still ready.

Confirm that the final changeset still fits the selected contribution, its commits remain coherent, unwaived validation and reviews are complete, required findings are resolved, and the contribution branch includes the latest fetched upstream target unless that synchronization procedure was explicitly waived. Disclose any waived checks and resulting evidence limitations. Complete required human actions before declaring preparation ready for the [selected handoff](hand-off-contributions.md#complete-deliverables). When final publication approval is required, obtain it after presenting the prepared result, not as a prerequisite to presenting it. Recheck the title and branch name against the final outcome, including the single-commit title rule when applicable.

Reassess the body’s [reference relationships](prepare-post-content.md#select-references) against the final outcome. Report material evidence or validation limitations without requiring an external review. After an amendment, merge, or rebase, reassess final readiness against the resulting state. Reuse [applicable validation evidence](execution-boundaries.md#reuse-validation-evidence) and repeat only checks whose premises changed or remain uncertain. When publication is needed, perform the final readiness revalidation in [Resolve Publication Destination](hand-off-contributions.md#resolve-publication-destination) against the actual branch and publication operation. The early check alone doesn’t establish final readiness. Then return to the entrypoint’s complete [handoff](../SKILL.md#hand-off-contributions).
