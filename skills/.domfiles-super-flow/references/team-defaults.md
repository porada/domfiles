# Team Defaults

## Profiles

The director keeps the invoking thread’s model and effort. By default, use Codex GPT Sol for the coordinator, Claude Opus for engineers, Codex Astra for the editor, and Codex Daybreak for a security engineer. Daybreak is costly for what it delivers, so use that role sparingly. Apply global **Thread effort** to new team threads.

Resolve models against the current catalog in the invoking thread’s T3 environment. Honor the user’s model and effort overrides. For an unpinned model, select the newest version in its family, searching the catalog if the listing is partial. If a selected model or effort is unavailable, the director brings that choice to the user.

Assign the coordinator only that role. Use the director as editor when its model matches the selected editor model and it can edit in the flow worktree. The director keeps its existing effort, which must match any effort the user specifies for the editor. Otherwise use a separate editor. Honor an explicit choice of editor thread and bring any incompatibility to the user.

## Names and Titles

Choose a very short flow title from the agreed task, usually two or three words. Choose it without consulting the invoking thread’s title. Use it for the invoking thread and throughout the flow, independently of Git branch names.

Give every member, including the director and coordinator, a short name unique within the team. Title each new member thread `⤷ <Role> <Name>: <flow title>` using the title in the flow record. Keep a reused member thread’s title unless the user requests a change.
