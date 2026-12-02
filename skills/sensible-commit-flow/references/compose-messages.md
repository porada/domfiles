# Compose Messages

Only when you’re authoring wording and the available instructions and task context leave repository conventions unclear, consult a bounded sample of recent relevant local commit messages for vocabulary and conventions. Do not derive editorial rules from Git-generated messages or let repeated maintenance and release commits dominate the sample. Do not fetch remote history for this purpose or sample style for exact supplied or inherited messages.

Use this decision order for each group:

1. Identify the dominant intended change, using verified task context rather than patch mechanics alone. Distinguish the actual change from capabilities that can merely be inferred from it.
2. Choose the narrowest durable repository concept that captures that intent. Name a concrete artifact or surface when sufficient. Move up to a capability, maintenance class, or subsystem only when the narrower objects are supporting details. Reuse established compact vocabulary such as `config` and `README` when it fits.
3. Choose a semantic verb. Added lines don’t necessarily mean `Add`, and deleted lines don’t necessarily mean `Remove`. Use the role guide below as a vocabulary aid, not an exhaustive list or a rigid taxonomy.
4. Add a qualifier only when it distinguishes a material condition, mechanism, purpose, or scope. Describe the delta rather than inventorying the resulting state. When related edits serve one purpose, name that purpose rather than joining the edits into a checklist. A conjunction may join objects under one action, but should not combine unrelated changes. A list-like title alone is not a reason to split an otherwise coherent commit.
5. Apply the [message form](#message-form), then use the entrypoint’s [writing composition](../SKILL.md#compose-prose) with the established intent and constraints. Check that the subject covers its assigned hunks and the complete message claims no unverified motivation or outcome.

The role guide is alphabetized by editorial role:

| Role | Verb Choices |
| --- | --- |
| Adoption | Use `Install` for managed provisioning, `Set up` for integrated first-time configuration, and `Use` for adopting a selected mechanism. |
| Creation | Use `Add` for a concrete artifact or supported case, `Establish` for durable architecture, and `Introduce` for a named public option or substantial capability. |
| Maintenance | Use `Adjust` or `Tweak` for a bounded refinement and `Update` for an existing surface or recurring maintenance class. Don’t force a distinction between near-synonyms that context can’t establish. |
| Organization | Use `Clean up` for heterogeneous pruning within one area and `Refactor` when structure or ownership is the organizing decision. `Refactor` doesn’t guarantee behavior preservation. Prefer a direct operation such as `Extract`, `Move`, `Remove`, or `Rename` when that operation defines the change. |
| Outcomes | Use `Disable` or `Enable` for the resulting inactive or active state and `Warn on` for warning severity. Use `Fix` for an established defect. Choose a precise outcome verb such as `Ensure`, `Preserve`, `Prevent`, or `Reject` when it states the effect more clearly. |

## Message Form

- **Conventions:** Follow the entrypoint’s [message safeguards](../SKILL.md#preserve-message-constraints) for repository requirements, selected wording, and explicit task-scoped overrides. Use explicit user or authorized calling workflow preferences before conventions found in relevant history. Conventional Commit prefixes and scopes are permitted when the selected convention calls for them, not required by this skill.
- **Grammar:** Without a narrower convention, write one compact, sentence case imperative clause, normally `<verb> <object>`, without terminal punctuation.
- **Subject length:** Limit newly authored subjects to 72 characters, including spaces, punctuation, backticks, and any required prefix or suffix. Count the complete subject before returning it. Rephrase overlong subjects without losing their intended meaning rather than truncating them.
- **Literal names:** Put exact searchable tokens in backticks, including commands, configuration keys, domains, file labels, package selectors, paths, and rule IDs. Leave conceptual categories and canonically styled product names in prose. For example, `typescript@7` is a literal selector, while TypeScript is a product name.
- **Bodies:** Use the subject alone unless a short body adds verified motivation, constraints, or consequences that the subject cannot adequately convey. Do not restate the subject, narrate the patch, or add a routine testing checklist. Preserve bodies and trailers required by the selected message constraints, but do not invent issue references, attribution, or boilerplate.

Before returning each message, check the final subject against the applicable subject rules and all newly written prose against the [editorial conventions](editorial-conventions.md), including Oxford commas in lists of three or more items. Repeat the affected checks whenever you shorten or reword the message.

Return the messages to the calling route. Prospective messages remain part of its read-only plan. For message-only delivery, put each complete message in a blockquote and stop without an execution proposal. Messages for commit execution return to the shared [authorization check](commit-execution.md#confirm-commits).
