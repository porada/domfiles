---
name: super-review
description: |-
    Review changes thoroughly and resolve validated findings.

disable-model-invocation: true
metadata:
    internal: true
---

# Super Review

When I invoke `super-review` in T3 Code, I explicitly request one session per peer reviewer in each selected peer review group and one per selected cold review group. I request a delegated reviewer when the group’s target is my invoking thread’s checkout, and a separate top-level thread otherwise. This includes new sessions for required reviewer replacements and repeated cold reviews. The agent in my invoking thread coordinates the review.

My request for reviewer sessions extends to each task covered by global **Standing review request**. For follow-ups, resume existing sessions under global **Reviewer continuity**.

When another command calls `super-review`, carry forward its reviewer request. When a model-invocable workflow already has my request for this review through T3 Code, I explicitly request the same reviewer sessions within its approved scope. From any client, ask before opening a top-level thread in T3 Code that no existing request covers.

Start with [Review Execution](references/review-execution.md) to check T3 Code access. Then follow [Super Review](references/super-review.md). Read [Reviewer Defaults](references/reviewer-defaults.md) before selecting reviewer settings or creating sessions.

When cold review is selected, apply the `cold-review` entrypoint before preparing its committed target or starting its reviewer.
