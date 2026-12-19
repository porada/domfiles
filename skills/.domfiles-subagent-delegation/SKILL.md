---
name: subagent-delegation
description: |-
    Use before gathering evidence in multiple steps, considering parallel implementation, or assigning work to a subagent.

    Use this skill alone for evidence-gathering briefs to subagents, even when `agent-task-relay` would otherwise apply.

metadata:
    internal: true
---

# Subagent Delegation

## Assign Evidence Gathering

Handle direct lookups of known targets yourself. Do the same for work you expect to finish in about three tool calls.

Otherwise, delegate evidence gathering when the result is compact and checkable. Examples include fetching data, tracing changes through history, taking inventory, reproducing a symptom, and running validation. Give related searches that produce one result to a single subagent.

For example, when investigating a regression, ask the subagent which revisions failed and what each printed. Decide for yourself what caused the regression and how to fix it.

From the lower tiers your host currently offers through your provider, choose the model you expect will cost least to complete the assignment correctly in one pass. Use that model’s default effort. Account for extra steps, retries, and rework. A simple search may suit the lightest tier, while a reproduction that takes several attempts may warrant a middle tier.

Follow the host’s routing rules. Outside T3 Code, use only native subagents for evidence gathering. If you can’t identify or launch a suitable lower tier, do the work yourself without asking for an upgrade.

Unless the user sets a different limit, run at most two subagents at once. Queue the rest. Each session counts the subagents it launches directly under the standing delegation request. Exclude only approved parallel implementers, subagents the user specifically requests for the current task, and those an invoked workflow requires.

In the brief, state the purpose, limits on actions and disclosure, and security exclusions. If the evidence is outside your current checkout, specify where to find it. Tell the subagent to gather evidence without disturbing ongoing work, leave implementation to you, and send you any further leads. Let it choose how to obtain the evidence within those limits. Request the result and enough detail to verify what it examined, such as paths, revisions, commands, or URLs.

While the subagent works, continue with any parts of the task that don’t depend on its result. Don’t gather the same evidence in parallel.

## Split Implementation

When parallel implementation would help, ask once for approval of the division of work, number of implementers, model, effort, and worktrees. In T3 Code, check the project’s worktree setup first and include one new top-level thread per implementer and any setup effects that need approval in the same request. Continue on your own while you wait. Recheck what remains before dispatch and drop the split if it no longer helps.

Use your own model and effort for approved implementers. Give each a separate worktree and use `agent-task-relay` to assign the work. The approved count governs the split.

In T3 Code, open each approved thread with a worktree that T3 creates and prepares. Verify that setup succeeded before starting work that depends on it or could interfere with it. Apply global **Thread titles** and **Thread cleanup** for managed threads. Give each implementer your thread ID and tell them to message you before ending their turn. A top-level thread can finish without waking its parent.
