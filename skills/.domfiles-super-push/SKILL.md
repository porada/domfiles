---
name: super-push
description: |-
    Review the current task and push it with any required ancestors once cleared.

disable-model-invocation: true
metadata:
    internal: true
---

# Super Push

When I invoke `super-push` in T3 Code, I explicitly request one session per peer reviewer in each selected peer review group and one per selected cold review group. I request a delegated reviewer when the group’s target is my invoking thread’s checkout, and a separate top-level thread otherwise. This includes new sessions for required reviewer replacements and repeated cold reviews. The agent in my invoking thread coordinates the review and push.

First apply the T3 Code requirement in the installed `super-review` skill’s `references/review-execution.md`. Then follow [Super Push](references/super-push.md).
