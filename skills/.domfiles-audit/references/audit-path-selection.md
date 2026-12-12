# Audit Path Selection

Resolve explicit scope against the selected target. Apply narrower user exclusions throughout. Access controls, credential protection, higher-priority read restrictions, and required approvals always apply. Selecting a path never authorizes changes.

## Select Candidate Paths

Classify a path as **tracked** if Git tracks it or it’s a directory containing tracked files. Otherwise, classify it as **ignored** if Git ignores it, or **untracked** if it doesn’t.

- **Named paths:** Select each named path. For a directory, also select descendants with the same classification.
- **Path categories:** Select tracked and untracked paths in an expressly requested group within the requested scope. Ignored matches require an expressly requested category of ignored paths, such as dependency installation directories or generated output. Choosing an audit area doesn’t select a path category. For example, a dependency audit doesn’t select installed dependencies as reportable paths.

A request for untracked content alone doesn’t select ignored paths.

## Apply Remaining Exclusions

Explicit selection overrides the corresponding Git status defaults. Retain every other non-secret default exclusion unless the user names the excluded path itself or expressly selects its path category. Naming an ancestor directory alone doesn’t lift an exclusion on a descendant.

Selecting a symbolic link doesn’t select its target. Dereference it only when the request or applicable policy requires the target.
