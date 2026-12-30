---
name: dom-sensible-contribution-flow
description: |-
    Use whenever `sensible-contribution-flow` applies.

metadata:
    internal: true
---

# Contribution Flow

Load `sensible-contribution-flow` and apply these personal contribution defaults under the global **Explicit user direction** policy. The base owns the contribution lifecycle and its authorization checkpoints.

## Start Contributions in T3 Code

In T3 Code, default to a dedicated worktree for each new pull request. When creating one, move the current thread there unless the user requested a separate thread. Skip project setup scripts unless the user explicitly authorized them.

## Fork Remotes

When using a fork, prefer `origin` for the fork and `upstream` for the upstream repository.

## Design Review

In T3 Code, use `high` effort for independent design reviews. For proposals from Anthropic agents, default to Codex Astra 6.3 (`gpt-6.3-astra`). For proposals from OpenAI or Google agents, default to Claude Fable 5.2 (`claude-fable-5-2`). If the default provider isn’t authorized to receive the proposal, follow the base skill’s **Plan Review** guidance to choose among authorized reviewers.

## Implementation Review

For implementation review, load `super-review`’s `SKILL.md` from the same installed skills root. Unless the user selects different stages or waives review, run only peer reviews for requests limited to working tree changes and the full sequence otherwise.

## Settle Contribution Threads

After publication, settle the contribution’s T3 Code thread under `super-review`’s **Settle Coordinating Threads** criteria, even when review was waived. Leave worktree removal to T3 Code.
