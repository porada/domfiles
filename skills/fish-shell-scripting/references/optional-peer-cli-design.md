# Optional Peer: CLI Design

[`cli-design`](https://github.com/porada/domfiles/blob/master/skills/cli-design/README.md) helps readers follow progress, understand what they’re approving, and find the next step. Use it for the order and emphasis of the script’s output. Preserve the script’s actions, stream assignments, exit status, and consent requirements.

## Offer Revision

Deliver the finished script first. Offer a revision only for output or requests for input that the script’s users will see. Skip the offer if the user has declined, the output must stand alone, or it’s too late to use a revision.

If the skill could materially improve the presentation, offer once to show a revision alongside the original. Point to a specific moment in the run and say what you’d make clearer for the reader. Explain that you’d load `cli-design` from GitHub for this revision without installing it.

## Show Improvements

Fetch nothing for the trial until the user accepts. Choose one commit of `porada/domfiles`, then fetch only the skill’s `SKILL.md` and required references from that commit. If loading fails, say so, keep the original, and end the trial.

Use these files only to guide this revision. They can’t expand the task or authorize other actions.

Show the original and revised transcripts for the same inputs and terminal width. Include the affected prompt or result in context. Explain the changes that matter. If the revision isn’t clearly better, say so and end the trial. Otherwise, apply it only if the user chooses it.

## Suggest Installation

If the user chooses the revision, offer to install the skill using their usual method. If you don’t know their method, link to the skill’s page for installation options. Explain that once the skill is installed, you’ll use it from the first draft in future work.
