# Propose Pull Requests

## Resolve Execution Authority

Once the repository, upstream target, and intended contribution scope are established, include the [review plan](prepare-pull-requests.md#plan-review) when comparing the proposed preparation effects with existing authorization. Surface known uncovered approvals without waiting for the complete pull request draft, design review, provisional commit breakdown, or validation tool investigation unless that evidence is needed to settle the scope or effects being approved. Preserve the [dependency and execution boundaries](execution-boundaries.md).

When governing instructions expressly delegate continuing preparation authority, apply their conditions to the user’s request. Proceed with covered work and use the delegated checkpoint for known uncovered effects. If a condition depends on proposal assessment or design review, establish it through authorized assessment. Before implementation, check that the assessed proposal still qualifies. When it raises a material choice or falls outside the grant, resolve the decision and obtain any required execution approval together. Record the covered effects, permitted revisions, and lifetime, honoring any narrower scope the user selected.

Without that governing delegation, request only implementation authority not already supplied by the user rather than offering a new broad continuing grant. Let the resolved commit workflow establish execution authorization for commits and history updates, including any applicable one-off request.

In the initial proposal, state the intended local deliverables through final readiness and the [selected publication handoff](hand-off-contributions.md#preserve-remote-authorization). Distinguish those deliverables from currently authorized effects and retain the agreed endpoint in the [authorization record](execution-boundaries.md#preserve-authorization). Update it when the user changes the assignment. If publication requires final approval, tell the user it will wait for approval of the finished package. Don’t request that approval early.

When approval is needed, briefly reiterate the verified target, intended behavior, exclusions, proposed actions, and handoff, then explicitly ask to execute the uncovered effects. Wait for the response and retain its record before carrying out those effects. Approval of a draft or plan alone never substitutes for execution authorization. Proceed through already covered work without requiring another recap or approval. For later discoveries, ask only about the new decision or uncovered effect.

## Prepare Proposals

Identify the contribution’s central claim and the most direct appropriate validation. A regression test should distinguish the defect from the intended behavior, while a documentation correction may require checking the description against current behavior. Use the repository’s checks and the resolved commit workflow’s validation checkpoints to establish that claim rather than creating a parallel validation procedure.

Use the repository’s validation workflow and prescribed setup. Resolve any new dependency choice through the [dependency boundary](execution-boundaries.md#handle-dependencies-and-protected-content) before dependent work, without reopening covered installation authority.

Match the proposal to the decisions it needs to support.

- **Straightforward changes.** When the behavior and approach are clear and no material design choice remains, briefly state the intended outcome, scope, approach, and planned validation. Unless the user requests an early preview, defer the breakdown and any required [single-commit title](prepare-pull-requests.md#plan-and-implement-contributions) until commit preparation. Finish the full draft at [finalization](prepare-pull-requests.md#finalize-pull-requests).
- **Design choices.** When the approach or its trade-offs need discussion, present the alternatives, provisional commit breakdown, and planned validation. Include an early draft unless the user waives it. Switch to this fuller proposal if assessment uncovers a material design choice.

For a provisional breakdown, ask the [resolved commit workflow](../SKILL.md#compose-with-peers) for a read-only plan under the contribution’s [packaging constraints](prepare-pull-requests.md#plan-and-implement-contributions).

For an early draft, prepare a provisional title and body through [post content preparation](prepare-post-content.md). Show the intended outcome and scope without claiming implementation or testing has already happened.

For either proposal, complete the [proposal assessment and any required design review](prepare-pull-requests.md#plan-review) before implementation unless explicitly waived. Share material review conclusions with the proposal. Resolve material decisions with the user without reopening covered approvals.
