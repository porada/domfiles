# Directory Lifecycle

## Reuse Directories

Resume work at the exact path recorded for the task or supplied in its handoff. Confirm task continuity and [ownership](../SKILL.md#coordinate-ownership) before writing there. If ownership is unclear, leave existing contents intact and use fresh task storage or resolve the conflict with the owner.

## Move or Rename Directories

For an authorized move or rename, coordinate with active consumers before changing their path. Follow the [placement rules](../SKILL.md#establish-task-storage) at the destination, preserve task files and existing destination state, and update the references consumers use before they resume.

## Retain and Clean Up

Retain artifacts while they’re needed for an agreed handoff, current work, recovery, or expected reuse that makes keeping them more efficient than creating them again. Continued need has no automatic expiration.

By default, remove only artifacts and directories created for the current task, and only after their consumers no longer need them. An explicit cleanup request may select other non-secret targets. Inspect the selected subtree and preserve unexpected or unrelated contents. A directory’s name, age, or apparent inactivity doesn’t establish ownership or abandonment. Remove newly empty task-owned directories only as far as the individual task root.

When an artifact becomes a durable deliverable, place it in the location authorized for that deliverable.
