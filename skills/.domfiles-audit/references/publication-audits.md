# Publication Audits

Resolve the requested revision, by default `HEAD`, to one exact commit. Use `git --no-replace-objects` for revision resolution and all subsequent reads so local replacement refs can’t substitute different objects. Inspect the captured commit directly from the repository root, using the working directory or `git -C <repository-root>`. A moving ref, shell subdirectory, index, or working tree must not narrow or alter the evidence.

Derive the inventory, project documentation, and reportable contents from the selected tree. Default to tracked regular files. Apply explicit path choices within that tree. If the user also selects working-tree content, audit it as a separate target. Never attribute a local change to the commit.

A check against the active checkout establishes a result for the commit only when the relevant inputs and execution conditions match. Preserve the selected tree and applicable read restrictions when gathering supporting evidence.

## Isolated Copies

When the user requests an isolated copy, establish that the mechanism preserves the required evidence and stays within the authorized effects. `git archive` can omit or rewrite content through `export-ignore` and `export-subst`, including attributes from live repository metadata. Checkouts and linked worktrees can apply filters and introduce other state. Comparing attributes before and after the operation alone can’t establish fidelity.

If no supported mechanism qualifies, disclose the limitation and continue direct inspection where useful. Don’t design or implement a materializer without authorization for that additional work.
