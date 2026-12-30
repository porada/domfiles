# Revise Existing Pull Requests

Start from the existing pull request, even in a new conversation. Resolve the current [scope and authority](../SKILL.md#resolve-scope-and-authority). An earlier preparation grant that ended at handoff or publication stays expired.

Use the [evidence workflow](../SKILL.md#compose-with-peers) to verify the pull request, target branch, source repository and branch, and current head commit. Inspect the relevant diff, review conversations, and checks. Recover prior decisions, review results, and validation evidence from available context. The original conversation is optional. Resolve material gaps or conflicts before relying on that context. Preserve the published branch name and title unless the request covers changing them.

Validate maintainer feedback and other supplied findings through [Incorporate Feedback and Findings](../SKILL.md#incorporate-feedback-and-findings). That workflow checks the proposed corrections against current authorization and returns to this revision checkpoint rather than treating maintainer comments as authorization.

For changes limited to pull request prose or metadata, follow [post content preparation](prepare-post-content.md) for any revised wording and [single-commit title alignment](prepare-pull-requests.md#align-single-commit-titles) for an adopted title change. Perform only the local Git work required for an authorized amendment. Go directly to the [scoped handoff](../SKILL.md#hand-off-contributions) without upstream synchronization or implementation review.

## Revise the Implementation

Locate and reuse a suitable checkout of the contribution branch. If none exists, check out the verified source branch under the [setup rules](prepare-pull-requests.md#enter-supplied-checkout). Before editing or synchronizing, record the local commits and pending changes relative to the published head. Identify which changes belong in the requested revision. Leave unrelated work intact and outside the revision. Resolve any divergence within current authority, preserving work on both sides.

Use the published head as the baseline for the revision’s [review](prepare-pull-requests.md#review-implementation). Cover all unpublished changes the revision will include, even those already present locally. Reuse earlier review only where it still covers the changes and their integration.

Apply [setup and synchronization](prepare-pull-requests.md#enter-supplied-checkout) to the verified branch within current authority. For requests limited to working tree changes, report any synchronization requiring uncovered history changes. Use [Implement and Review](prepare-pull-requests.md#implement-and-review) for the authorized revisions, carrying the baseline, feedback, and settled decisions.

Route any requested commit or history update through [Prepare Commits](prepare-pull-requests.md#prepare-commits). If the revision is already committed, [continue with any required committed review](prepare-pull-requests.md#continue-after-commit-preparation).

### Finish the Revision

If the user also requested changes to the pull request text, [finalize the wording](prepare-post-content.md) against the revised implementation and actual validation results. Apply [single-commit title alignment](prepare-pull-requests.md#align-single-commit-titles) to any adopted title change.

Repeat [upstream synchronization](prepare-pull-requests.md#synchronize-with-upstream) within current authority. For requests limited to working tree changes, report any remaining synchronization requirement at the [working tree handoff](hand-off-contributions.md#complete-deliverables). Otherwise, complete the applicable [readiness check](prepare-pull-requests.md#check-submission-readiness) and [handoff](../SKILL.md#hand-off-contributions) for the revised result. Do not reopen settled decisions without changed relevant content or materially new evidence, or turn the round into ongoing monitoring.

## Preserve Shared Pull Request History

Preserve a pull request branch’s published history by default once upstream review of the pull request has started or another contributor has pulled the branch. Add fixes as new commits and merge upstream when synchronization is needed, rather than amending, force-pushing, or rebasing for cleanup or conflict resolution. Conflict-only rewrites still disrupt incremental review and prevent existing reviewer checkouts from fast-forwarding.

Explicit user rewrite requests and the existing [single-commit title alignment authorization](prepare-pull-requests.md#align-single-commit-titles) remain supported through the resolved [commit workflow](../SKILL.md#compose-with-peers). Permission to edit a pull request alone doesn’t authorize a rewrite. If repository requirements conflict with preservation, resolve that conflict before selecting an operation. All commit and publication gates remain unchanged.
