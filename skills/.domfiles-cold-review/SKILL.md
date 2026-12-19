---
name: cold-review
description: |-
    Review committed changes with a fresh reviewer and resolve validated findings.

disable-model-invocation: true
metadata:
    internal: true
---

# Cold Review

When I invoke `cold-review` in T3 Code, I explicitly request a separate reviewer session for the cold reviewer in each review group: a delegated reviewer when the group’s target is my invoking thread’s checkout, and a separate top-level thread otherwise. This includes new sessions for required reviewer replacements and repeated cold reviews. The agent in my invoking thread coordinates the review.

When another command calls `cold-review`, carry forward its reviewer request. When a model-invocable workflow already has my request for this review through T3 Code, I explicitly request the same reviewer sessions within its approved scope. From any client, ask before opening a top-level thread in T3 Code that no existing request covers.

Start with the installed `super-review` skill’s `references/review-execution.md` for T3 Code access and reviewer sessions. Then follow [Cold Review](references/cold-review.md). Read `super-review`’s `references/reviewer-defaults.md` before selecting a reviewer or creating a session.
