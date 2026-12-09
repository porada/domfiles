# Multi-Repository Flows

## Plan the Repositories

As director, stay in the invoking thread, whether it has a project, an attached worktree, or neither. Plan a local commit series in dependency order for each participating repository. Assign each unit to one repository. Reading a repository for comparison alone leaves it outside the team and its write scope.

Check whether the selected runtime restricts the coordinator’s writes in participating repositories or reads from comparison sources. Resolve known access requirements before dispatch.

Use one flow title, ref slug, and flow branch name across the repositories. When your attached worktree belongs to a participating repository, reuse its branch and starting tip there. Otherwise choose a shared branch name. Verify the name is available wherever a branch must be created and the slug is available in every repository. Resolve any collision before start approval.

For each dependency between repositories, identify the provider commit the consumer needs, the check that exercises them together, and the publication order. Keep work that requires a published release, such as a dependency update to a version that has yet to ship, out of the local series. Record what will unblock it.

Present the local destination and any separate base update for each repository in one start summary. Name the sibling reads and temporary consumer-to-provider links the checks require so the start approval covers those specific inputs and sources. Staff one engineer per participating repository and state that total. Each repository has one concurrent engineering slot. Honor a lower flow-wide ceiling by scheduling fewer repositories at once. A higher ceiling still leaves one slot per repository. Resolve an explicit request for different staffing with the user before start. If a replacement or security consult needs another engineer, pause the affected assignment and take any roster change to the director. Preserve the [safeguard consult and takeover rules](super-flow.md#resolve-a-safeguard-block).

## Start the Coordinator and Team

Keep one design brief, checkpoint map, and flow record in the shared task directory chosen with `agent-task-directories`. For each repository, record its T3 project, starting tip, planned flow branch and worktree, destination and any separate base tip, commit order, and dependencies. Associate units, owners, review groups, and subsequent refs with their repository.

Launch one idle coordinator with `scratch: true`, omitting `projectId` and `workspaceStrategy`. It stays in that no-project thread throughout the flow. Include this reference in its start assignment and recovery instructions. The coordinator reads the applicable `AGENTS.md` instructions for each repository before acting there and runs Git operations and routed workflows from the corresponding checkout. Use the ordinary coordinator check-in and [wait procedure](super-flow.md#coordinate-ongoing-work) for the whole team.

As coordinator, select the T3 project rooted at each assigned repository. Before creating a worktree for a new or reused engineer, resolve the binding, additional checkout effects, and any setup script under [Request Approval](super-flow.md#request-approval). Use the agreed branch and local base with `startFromOrigin: false` for both launch and handoff.

- For a new engineer, launch the thread idle. Bind it to the director’s participating worktree with `existing_worktree` when reusing that checkout. For a new `worktree`, exclude additional tracked Git folders with `workspaceStrategy.repositories: []`. If launch would run a setup script, obtain approval for it before launch.
- For a reused engineer, verify its agreed binding. If it must create the flow worktree from the project root, give it the branch, base, `startFromOrigin: false`, and continuation brief for its own worktree handoff. Set `runSetupScript: false` unless the user approved the script.

As each worktree becomes ready, record its actual path and verify the binding, baseline, setup, and your coordinator thread’s access to edit there and update its Git refs. Reconcile any approved separate base before dispatching dependent work.

The engineer and editor share their repository’s flow worktree and hand off edits for you to commit. Bind a distinct editor to that existing worktree at the repository’s first editorial assignment, including commit wording at consolidation. Use the [shared-worktree landing procedure](super-flow.md#land-and-review-each-unit) in each repository. Identify the repository and any approved sibling comparison tips in each assignment. When a prerequisite lands or changes, notify the affected consumer and update its validation and review targets.

## Validate and Deliver

As coordinator, prepare the consumer and provider from their exact commits in task storage. Build from those inputs when the check uses generated output. Link the consumer to that provider and verify what it actually loads. When the consumer records an exact provider SHA, also check the committed reference without the temporary override. If the provider is rewritten, reconcile the consumer’s reference and its review coverage before relying on the pair. Record both revisions, the check, and its result. Recheck a pair whenever changed inputs invalidate its evidence.

Begin [consolidation](super-flow.md#consolidate-and-finish) only after every unit in every repository clears peer review. Apply the checkpoint mapping, editor pass, and ref checks in each flow worktree using the shared slug. Prepare one cold review group for each repository’s complete ready-to-land series. Keep relevant sibling commits available as read-only comparison sources. Preserve the initial commit-only prompt in `cold-review`. After the independent assessment, give the reviewer the sibling checkout and exact SHAs needed to assess the interaction. Before landing at any separate destination, [check cold review coverage](super-flow.md#check-cold-review-coverage) for every affected candidate and verify the checks spanning those candidates. At landing, if a base moves and changes a candidate, hold the remaining updates, refresh the affected checks and review coverage across repositories, and reconcile any affected result already delivered.

In the combined final report, include the cross-repository results, publication order, and work awaiting a release. Apply [cleanup](super-flow.md#clean-up-during-the-flow) per repository and retain evidence needed by the others. On a correction pass, use the same record to identify each affected destination and original owner, reassess dependent consumers, and update the delivered refs for the series that changed.
