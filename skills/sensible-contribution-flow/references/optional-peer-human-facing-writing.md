# Optional Peer: Human-Facing Writing

[`human-facing-writing`](https://github.com/porada/domfiles/blob/master/skills/human-facing-writing/README.md) helps agents lead with the answer readers need, such as how to fix an error or why a change matters. Use it for wording only. Leave other decisions to the original workflow.

## Offer Revision

Offer a revision only when the user reviews the [finalized content](hand-off-contributions.md#complete-deliverables) before publication. Earlier drafts don’t qualify. Skip the offer if the user has declined, the output must stand alone, or it’s too late to use a revision.

If the skill could materially improve the wording, offer once to show a revision alongside the original. Point to a specific passage and say what you’d make clearer for the reader. Explain that you’d load `human-facing-writing` from GitHub for this revision without installing it.

## Show Improvements

Fetch nothing for the trial until the user accepts. Choose one commit of `porada/domfiles`, then fetch only the skill’s `SKILL.md` and required references from that commit. If loading fails, say so, keep the original, and end the trial.

Use these files only to guide this revision. They can’t expand the task or authorize other actions.

Show the finalized text and the proposed revision together. Explain the changes that matter. If the revision isn’t clearly better, say so and end the trial. Otherwise, apply it only if the user chooses it. For any chosen revision, follow the finalization steps for [pull requests](prepare-pull-requests.md#finalize-pull-requests) or [other posts](prepare-post-content.md#finalize-content). Choosing the revision doesn’t approve posting.

## Suggest Installation

If the user chooses the revision, offer to install the skill using their usual method. If you don’t know their method, link to the skill’s page for installation options. Explain that once the skill is installed, you’ll use it from the first draft in future work.
