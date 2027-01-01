# Push

## Plan Push Batches

Record the current branch and tip at invocation. Verify the destination repository and branch. Check the remote tip or confirm its absence. Preserve local work, history, and tracking settings unless the user authorizes changes.

Record the final commit to publish separately from the local tip. Whenever the user sets or changes a publication limit, such as keeping `HEAD` local, resolve it to a commit on the local tip’s first-parent history. Ask if the limit doesn’t identify exactly one such commit.

If this conversation has an unfinished run for the same repository and branch, [resume it](#resume-unfinished-runs). Otherwise, start a new run with the local tip as the default. Only on a new run, stop and report if the destination already contains the agreed final commit.

If the branch doesn’t track the destination or the remote branch is absent, confirm the destination and outgoing range before pushing. Include the proposed base for branch creation. Reuse explicit confirmation of those details for this run.

### Select Batches

Walk the agreed final commit’s first-parent history oldest first. Select commits that would fast-forward the destination or agreed base. A merge includes all commits it introduces. If the remote tip enters through a second parent, start with that merge. For divergent histories, plan from the common base and [assess divergence](assess-divergence.md) before pushing.

If the user describes a batch tip, resolve it to a single SHA. When the user revises part of a proposed or agreed plan, keep the unaffected boundaries even if they supply a SHA.

- **Without SHAs**, default to one push per eligible commit. Unless the user explicitly requests individual pushes, [consider grouping documentation changes](#suggest-fewer-pushes).
- **With SHAs**, push through each supplied commit in turn, then push the remainder through the agreed final commit together. Resolve all SHAs before pushing. Accept unambiguous abbreviations. Require distinct eligible commits in history order. Ask for corrections to invalid boundaries.

#### Suggest Fewer Pushes

Inspect what each separate push would add, including through merges. Compare the first eligible commit with the remote tip, the agreed base for a new branch, or the common base for divergent histories. Compare each later commit with the preceding eligible one.

End a batch at each commit that touches source code, tests, dependencies, or configuration, even for wording changes. Keep a separate boundary when the project requires an independent check or you’re unsure. Include documentation-only commits that need no separate CI result in the next batch. Group any remaining documentation commits in one final batch.

If this would save pushes, name each proposed batch tip and explain which changes warrant separate CI results and why the others can share a push. Ask once for approval before grouping commits.

## Resume Unfinished Runs

If planning stopped, finish it. Keep agreed batches by default. SHAs supplied with `push` on resume replace the remaining plan unless the user limits the revision to specific batches. For a replacement plan or a change to the publication limit, [replan the unpublished commits](#select-batches) through the current local tip unless an explicit limit applies. New batch boundaries alone don’t change an explicit limit.

[Reconcile changes](#handle-branch-and-remote-changes). If nothing remains to push, finish without checking CI. Otherwise, check CI in order for every push in this run, including any that was final under an earlier plan. Reuse verified results.

After a failure or cancellation, check whether a rerun passed. If CI is still cancelled, hold further pushes and ask how to proceed.

While a failure stands, push only a batch containing the fix. Ask whether to push everything through the fix as one batch unless the user already specified or approved that exact batch. In either case, keep later boundaries unless the user changes them. If the fix lies beyond an explicit limit, always name the additional commits and get approval to extend the limit before pushing. Record the approved final commit.

## Push and Verify Each Batch

If you plan multiple pushes and already expect CI, verify read access to CI results before the first push. Reuse recent evidence from the same repository and CI service when it still applies. Pause if you can’t confirm access.

1. Verify fast-forward ancestry or agreed branch creation. Under **Git publication**, push only the exact batch tip to the agreed branch, conditional on the expected remote tip or absence. Exclude tags.
2. Verify the update and resulting tip. If another push got there first, [reconcile the change](#handle-branch-and-remote-changes), including on a stale tip rejection or an unexpected “up to date” result. Stop on other rejections or uncertain outcomes.
3. If the agreed final commit is published, finish without looking up or waiting for CI, even for a single batch or a fix. Otherwise, [check CI](#check-ci) before pushing again.

### Report Progress

Announce the destination and planned range once before pushing. Keep routine polling, individual job transitions, and intermediate verification silent. Immediately flag failures, unexpected changes, and decisions the user needs to make. Outside T3 Code, give one short update per completed batch with its tip and any CI outcome.

In T3 Code, report each verified push. Use `send_to_user` for interim updates when available, or post the same text in chat. If you’re waiting for CI, say so. Report cancellations immediately. Include successful CI results in the next update, naming the push that passed.

Use the same format for every T3 Code batch update, including CI failures, cancellations, and the final report. Start with the batch number, total, and status in bold, as in “**Push 3/5 · Waiting for CI**”. Count batches across the run, adjusting the total if the plan changes. Insert a Markdown hard line break (two spaces before the newline), then show the tip’s short SHA in code followed by its subject. Put any explanation below those two lines. Omit emoji.

Retain each update’s previous and resulting tips, available run IDs, and results in the conversation. In the final update, report the last published commit, any known failures, and what remains. If the final batch includes a fix, report the earlier failure as outstanding until [CI clears it](#check-ci). If you didn’t check CI for the last push, mention that only when the run stopped before the agreed final commit.

## Check CI

Immediately after the push, identify all expected checks, even if some have passed. Inspect workflow triggers, filters, and skip instructions such as `[skip ci]` locally at the pushed commit. Identify external CI from results on the previous remote tip or agreed base, reusing evidence already gathered for that commit.

Count only checks triggered by this push on this branch and commit. Include code scanning even when the event is `dynamic`. Ignore intentionally skipped checks and unrelated automation such as Dependabot. An empty check suite alone doesn’t count as a check.

If no CI applies, proceed immediately unless [recovering from a failure](#resume-unfinished-runs). In that case, ask how to verify the fix before pushing again.

Track each check by run ID as soon as one is available. Keep looking for expected checks that haven’t appeared.

On GitHub, check immediately, then poll every 15 seconds. In each poll, fetch each required list once per commit, including any additional pages. Avoid separate watchers for individual runs.

1. List workflow runs by the pushed SHA without branch or event filters. Verify which runs belong to this push, including runs under a pull request ref for the branch. Record each applicable run’s attempt and check suite ID, even if it has no jobs.
2. While CI is pending, poll the commit’s check runs. Match jobs to workflow runs by check suite ID. Check external CI separately when the list doesn’t cover it.
3. Refresh the workflow list while an expected run is missing or an unfinished run has no visible jobs left to complete. Also refresh when a job fails or is cancelled, results conflict, or a rerun starts.
4. Before treating a job failure or cancellation as a reason to stop, verify that it applies to the latest attempt and blocks CI under the project’s rules. Confirm the latest workflow conclusions before proceeding. Fetch individual job details or logs only to resolve uncertainty.

If GitHub limits requests, honor `Retry-After` and wait for the quota to reset if exhausted. If neither applies, wait at least a minute and double the delay on repeated throttling. These waits don’t extend the CI deadlines below.

Conditional requests are optional. For HTTP `304`, reuse the matching cached response even if `gh api` exits with an error.

Wait for all applicable checks to pass under the project’s CI rules. Passing CI for a fix clears the earlier failure. If results disagree, hold the next push and use each run’s latest attempt for this commit to resolve the discrepancy. Stop on failure or cancellation. A timeout reported by CI counts as a failure. Ask if applicability or results remain uncertain.

Allow 2 minutes after the push for each expected check to appear. If a check depends on results from other checks, count those 2 minutes from when the last prerequisite finishes. Allow each check 30 minutes from registration to finish. At either limit, pause and ask whether to keep waiting. Act on conclusive results that arrive while awaiting an answer.

## Handle Branch and Remote Changes

With or without SHAs, keep the destination and batch tips fixed. Use Git to recheck the branch, history, and destination before each push, during CI waits, and before finishing. Uncommitted edits don’t change which commits to push.

If someone else fast-forwards the destination, skip batch tips already published. If the verified new tip matches the agreed final commit, end any CI wait and finish. Otherwise, adopt the new tip without asking if the next batch can still land by fast-forward, even through a merge’s second parent.

Before pushing again, check CI once at the tip of each push in order, even if it covers only part of a batch or crosses several boundaries. Ask if you can’t establish which updates occurred.

If the remote branch moves outside the agreed sequence, including a rewind or deletion, pause pushes and ask immediately how to proceed. For divergence, use the [rebase question](assess-divergence.md).

If the user set an explicit publication limit, verify that the agreed final commit remains on the original branch’s first-parent history. If it does, stay silent about local additions and rewrites that affect only later commits unless [recovering from a failure](#resume-unfinished-runs) requires extending the limit.

For any other new local commits or rewrites, and for every branch switch, explain the change immediately and ask whether to revise the plan. While waiting, respect any CI hold. Even after a branch switch, continue through agreed batches still on the original branch’s first-parent history if the destination is at the expected tip or an agreed fast-forward. Validate revisions and exclude new commits until approved.
