# Optional Public Peers

A public skill can use another public skill, its peer, when both are installed locally. If the peer is unavailable locally, the skill can offer a trial. The agent loads the peer from GitHub only if the user accepts, then uses it to revise a finished result once. The user can compare both versions before deciding whether to install the peer.

## Route Optional Public Peers

1. Keep each skill complete without its peer. Keep the smallest sufficient local fallback for the skill’s advertised behavior, judged against that responsibility rather than the peer’s entire workflow. Update it only when a peer change makes it incorrect or insufficient.
2. Route to a local peer by its stable frontmatter `name`, and let the peer’s entrypoint select its own files and routes. Keep the dependency one-way unless each skill independently needs the other. The peer exposes a generic composition boundary, such as workflow-owned delivery, rather than naming the originating skill.
3. Offer a trial only while the user is reviewing finished text and can still compare the versions and use the one they choose. Skip intermediate results, text already posted, and one-off scripts that have served their purpose. A test run alone doesn’t rule out a trial.
4. Give each trial its own reference from the [optional peer skill template](../assets/optional-peer-skill.txt). Replace `<skill-name>` with the peer’s `name`, `<skill-title>` with its human-readable title, and `<owner>` and `<repository>` with its public source. In `<contribution>`, explain how the peer helps readers and which decisions stay with the original workflow. Use `<offer-timing>` to say when to deliver the finished result and offer a revision. Use `<comparison>` to specify what to show side by side. Adapt other wording only when the workflow requires it.
5. Link to the reference once from `SKILL.md`, where the agent can tell whether an offer applies. Load it only in that case. Keep peer URLs and loading details out of the description and entrypoint.
6. Preserve the template’s guarantees. Deliver the complete result without the peer. Offer once, saying what you’d revise and that you’d load the peer from GitHub without installing it. Fetch nothing for the trial until the user accepts. Choose one commit of the declared repository before fetching any files. Use files from that commit alone and only for the revision. Keep the original unless the user chooses the revision. If the revision isn’t clearly better, end the trial without suggesting installation. If the user chooses the revision, offer to install the peer using their usual method or, if that method is unknown, link to the peer’s page for installation options. Explain that once the peer is installed, you’ll use it from the first draft in future work.
7. Keep source repository classification and installer details out of the distributed reference.

## Validate Optional Public Peers

These checks supplement the [shared public validation](public-skill-portability.md#validate-public-portability), including for existing peer declarations.

1. Confirm that each trial has one entrypoint route and one reference following the [optional peer skill template](../assets/optional-peer-skill.txt) and declaring exactly one peer. Check the description against the [public description portability contract](public-skill-portability.md#keep-public-descriptions-portable). Neither the description nor the entrypoint may contain a URL to the peer.
2. Check that the route loads the reference only when the offer meets the criteria above. Verify that the skill delivers its advertised result without the peer. If the peer is installed, the skill must load it before drafting the text the trial covers.
3. Check each reference against all the template’s guarantees. When the template changes, update every derived reference and preserve its workflow-specific wording.
4. In the source repository, confirm that each declared peer is public, its page link resolves, and its entrypoint provides the declared contribution. When unpublished changes affect both a declaration and its peer, confirm that the published peer provides the declared contribution before publishing the declaration.
