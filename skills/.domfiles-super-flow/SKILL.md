---
name: super-flow
description: |-
    Coordinate a team of agents to carry out an agreed plan.

disable-model-invocation: true
metadata:
    internal: true
---

# Super Flow

Run this workflow only inside T3 Code. In any other client, tell the user it requires T3 Code and stop.

When I invoke `super-flow` in T3 Code, I explicitly request a separate top-level coordinator thread and separate top-level threads for the team once I authorize the flow to start. The agent in my invoking thread directs the flow. The coordinator reuses the member threads we agree on and opens threads as needed for engineers, including later additions within the approved ceiling, a security engineer when needed, and a separate editor at each repository’s first editorial assignment. When planned commits span repositories, I request one coordinator in a no-project thread and one engineer per repository.

When I authorize the flow to start, I also explicitly request one session per peer reviewer of each flow unit and one for the cold reviewer of each repository’s consolidated series. I request a delegated reviewer when the group’s target is the coordinator’s checkout, and a separate top-level thread otherwise. This includes new sessions for required reviewer replacements and repeated cold reviews. When I later request a change to the delivered series or its integration in either original thread, I request the same cold review arrangements for that pass, reusing the existing reviewer for each affected group when possible.

When resuming a flow, including after handoff, keep its recorded roles. If the invoking thread coordinated or the director or coordinator also edited, apply [Earlier Team Arrangements](references/team-defaults.md#earlier-team-arrangements).

When planned commits span repositories, both director and coordinator apply [Multi-Repository Flows](references/multi-repository-flows.md) at startup and on resumption.

As director, start with [Plan Work Together](references/super-flow.md#plan-work-together). If interrupted before dispatch, use your conversation and any flow record to recover the start decision. Check which startup steps have taken effect before resuming. After dispatch, use [Director Instructions](references/director-instructions.md) for rulings and follow-up work. Resume there with the flow record after compaction, a T3 restart, or a change of model or provider.

As coordinator, begin at [Set Up Your Team](references/super-flow.md#set-up-your-team). On resumption, [recover the current step](references/super-flow.md#coordinate-ongoing-work). For further work on the flow’s commits after final handoff, go directly to [Continue After Handoff](references/super-flow.md#continue-after-handoff). In either role, read [Team Defaults](references/team-defaults.md) before selecting team settings or creating member threads.
