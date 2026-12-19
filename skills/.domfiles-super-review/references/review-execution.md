# Review Execution

If you can’t reach T3 Code, tell the user this workflow requires it and stop. In T3 Code, [choose the reviewer interface for each unit](#bind-t3-reviewers). From other clients, use the connected T3 Code tools to run reviewers in top-level threads.

Keep reviewer assessments read-only. The coordinator owns corrections and commit operations. Reviewers may delegate bounded read-only work under the shared review process, within the established authorization and host limits. Follow the applicable interface branch below before dependent review work.

## Bind T3 Reviewers

In T3 Code, use `delegate_task` for peer and cold reviewers when the unit targets the coordinating thread’s own checkout. Use a top-level thread for every other checkout, including a different worktree of the same repository. A coordinator without a checkout uses top-level threads for all units. Apply the same rule to replacements and repeated cold reviews.

Record each unit’s environment, project, and checkout. Verify that the environment supports the selected [reviewer profiles](reviewer-defaults.md#profiles), checkout binding, and required creation, continuation, observation, and cleanup operations before dependent work. If the interface lacks a required capability, report the specific limitation. Keep the requested provider and settings.

### Delegated Reviewers

Call `delegate_task` with `isolation: "shared"` and the prescribed title and profile. Leave `role`, `target.projectId`, and `target.environmentId` unset. Record the task ID and child thread ID. T3 Code delivers the report to the parent thread on completion, replacing the shared workflow’s one-line notice. Append the following paragraph to each delegated review request, including re-checks.

```text
Start subagents where global **Subagent delegation** calls for them.
```

### Top-Level Reviewers

In the review record, identify the invoking thread and the user messages that establish the request for top-level threads and its limits. For a routed review, trace the request back to the caller’s user messages, reusing any references the caller kept.

Resolve each unit’s T3 environment before looking up or registering its project. For a checkout on another machine, use the host’s linked-environment interface and establish access there. SSH access alone does not establish T3 availability. Preserve the selected remote checkout rather than substituting a local clone or registering its path on the local machine.

Resolve the project from its registered workspace and repository identity rather than inheriting the initiating thread’s project or using the skill’s source location. When no matching project exists, register the existing repository folder there automatically without creating a repository or worktree.

Select the environment and project explicitly when creating each reviewer and use that environment for subsequent thread operations. For an existing worktree, use the corresponding project’s host-supported worktree binding rather than its root checkout. A directory instruction in the review prompt does not establish the thread’s environment, project, or checkout.

### Reviewer Follow-Ups

I want to keep working with each reviewer. Send every follow-up and re-check to the reviewer’s existing session, whether it is a delegate or a top-level thread. Start a fresh reviewer only when the workflow requires one or the reviewer can’t continue.

Use `t3_thread_send` with the reviewer’s thread ID, even after settlement. For a finished delegate, record the new task ID against the same child thread. If you’re coordinating from a different thread, retrieve the report from the reviewer’s thread. If the reviewer can’t continue, follow the shared continuity rules.

## Settle Reviewer Sessions

T3 Code can settle completed delegates automatically. Once you no longer need a reviewer, use the host’s permitted action to settle the session if it’s still open. Follow global **Thread cleanup** for top-level threads. If you can’t confirm settlement, continue the review and identify the affected session and the limitation at handoff.
