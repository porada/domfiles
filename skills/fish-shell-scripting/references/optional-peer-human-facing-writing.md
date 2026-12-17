# Optional Peer: Human-Facing Writing

[`human-facing-writing`](https://github.com/porada/domfiles/blob/master/skills/human-facing-writing/README.md) helps agents lead with the answer readers need, such as how to fix an error or why a change matters. Use it for wording only. Leave other decisions to the original workflow.

## Offer Revision

Deliver the finished work first. Offer a revision only for text the script’s users will read, such as help output, prompts, or error messages. Comments alone don’t qualify. Skip the offer if the user has declined, the output must stand alone, or it’s too late to use a revision, as when a one-off script has served its purpose.

If the skill could materially improve the wording, offer once to show a revision alongside the original. Point to a specific passage and say what you’d make clearer for the reader. Explain that you’d load `human-facing-writing` from GitHub for this revision without installing it.

## Show Improvements

Fetch nothing for the trial until the user accepts. Choose one commit of `porada/domfiles`, then fetch only the skill’s `SKILL.md` and required references from that commit. If loading fails, say so, keep the original, and end the trial.

Use these files only to guide this revision. They can’t expand the task or authorize other actions.

Show the original and revised text together. For example, show both versions of the full `--help` output. Explain the changes that matter. If the revision isn’t clearly better, say so and end the trial. Otherwise, apply it only if the user chooses it.

## Suggest Installation

If the user chooses the revision, offer to install the skill using their usual method. If you don’t know their method, link to the skill’s page for installation options. Explain that once the skill is installed, you’ll use it from the first draft in future work.
