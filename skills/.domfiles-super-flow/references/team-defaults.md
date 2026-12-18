# Team Defaults

## Profiles

The director keeps the invoking thread’s model and effort. By default, use Codex GPT Sol for the coordinator, Claude Opus for engineers, Codex Astra for the editor, and Codex Daybreak for a security engineer. Daybreak is costly for what it delivers, so use that role sparingly. Use `medium` effort for the coordinator and `high` for Opus engineers. Apply global **Thread effort** to other new team threads.

Resolve models against the current catalog in the invoking thread’s T3 environment. Honor the user’s model and effort overrides. For an unpinned model, select the newest version in its family, searching the catalog if the listing is partial. If a selected model or effort is unavailable, the director brings that choice to the user.

Give the director, coordinator, and each repository’s editor distinct threads. Honor the user’s choice of a separate editor thread and resolve any incompatibility before assigning work.

## Earlier Team Arrangements

Use the flow record and original assignments to resume a team as it started. If the invoking thread coordinated the flow, it continues to handle decisions, user messages, and delivery itself, including follow-ups. A coordinator originally assigned as editor keeps that work in its own thread.

If a separate director was assigned as editor, address its editorial assignments and findings to it as editor under [Team Member Instructions](team-member-instructions.md). Label those messages `Editorial assignment` and omit `freshContext` so edits and consolidated messages stay in that conversation. Before continuing an assignment after a model, effort, or checkout access change, the director notifies the coordinator to recheck its eligibility. Account for pending work and obtain any permission needed before transferring it.

## Names and Titles

Choose a very short flow title from the agreed task, usually two or three words. Choose it without consulting the invoking thread’s title. Use it for the invoking thread and throughout the flow, independently of Git branch names.

Give every member, including the director and coordinator, a short name unique within the team. For each new member thread, apply global **Thread titles** to `<Role> <Name>: <flow title>` using the title in the flow record. Keep a reused member thread’s title unless the user requests a change.
