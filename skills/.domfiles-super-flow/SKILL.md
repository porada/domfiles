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

When I invoke `super-flow` in T3 Code, I explicitly request a separate top-level coordinator thread and separate top-level threads for the team once I authorize the flow to start. The agent in my invoking thread directs the flow. The coordinator reuses the member threads we agree on and opens threads as needed for engineers, including later additions within the approved ceiling, a security engineer when needed, and a separate editor when the director does not serve as editor.

When I authorize the flow to start, I also explicitly request a separate top-level thread by default for each peer reviewer of each flow unit and one for the cold reviewer of the consolidated series. This includes new threads for required reviewer replacements and repeated cold reviews.

For a flow that started with the invoking thread as coordinator, resume in that thread. It handles director decisions, user messages, and handoff itself, including later corrections. If that thread also served as editor, it handles its own editorial work there.

As director, start with [Agree on the Work](references/super-flow.md#agree-on-the-work). If interrupted before dispatch, use your conversation and any flow record to recover the start decision. Check which startup steps have taken effect before resuming. After dispatch, use [Director Instructions](references/director-instructions.md) for rulings and later corrections. Resume there with the flow record after compaction, a T3 restart, or a change of model or provider.

As coordinator, begin at [Start the Team](references/super-flow.md#start-the-team). On resumption, [recover the current step](references/super-flow.md#coordinate-ongoing-work). For a correction after final handoff, go directly to [Handle a Correction After Handoff](references/super-flow.md#handle-a-correction-after-handoff). In either role, read [Team Defaults](references/team-defaults.md) before selecting team settings or creating member threads.
