---
name: parallel-execution
description: |-
    Use before proposing or coordinating a split of implementation work among agents. Defer to workflows that prescribe their own approval and assignment procedures for the split.

metadata:
    internal: true
---

# Parallel Execution

When parallel implementation would help, ask once for approval of the division of work, number of implementers, model, effort, and worktrees. In T3 Code, check the project’s worktree setup first and include one new top-level thread per implementer and any setup effects that need approval in the same request. Continue on your own while you wait. Recheck what remains before dispatch and drop the split if it no longer helps.

Use your own model and effort for approved implementers. Give each a separate worktree and use `agent-task-relay` to assign the work. The approved count governs the split.

In T3 Code, open each approved thread with a worktree that T3 creates and prepares. Verify that setup succeeded before starting work that depends on it or could interfere with it. Apply global **Thread titles** and **Thread cleanup** for managed threads. Give each implementer your thread ID and tell them to message you before ending their turn. A top-level thread can finish without waking its parent.
