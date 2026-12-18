# Technical Copy

Build on [Writing Principles](../SKILL.md#writing-principles) to keep technical facts, reader-facing terminology, constraints, and observable behavior exact. In review-only work, report only concrete, evidence-backed problems within the authorized writing unit.

## Workflow

Move from evidence to composition, propagation, and final validation.

### Evidence

Start by identifying the technical concepts the intended reader can be expected to know. Inspect nearby copy for established terminology and formatting, but don’t treat it as automatic authority.

For new technical copy or any edit that changes technical meaning, inspect the relevant implementation, tests, and other authoritative evidence. Use verified facts to set the limits of what the copy may claim rather than dictate every detail it must include. A meaning-neutral wording edit may rely on the supplied text.

Verify documented defaults against shipped values, not merely another documentation copy. Agreement between documents doesn’t establish correctness. Correct stale copy rather than changing implementation to match it unless a behavior change is explicitly in scope.

### Composition

Lead with the answer, action, identity, failure, or observable behavior. Put the useful point before introductory context, but keep every distinction that affects behavior.

Code may accept inputs the project doesn’t support. When describing a limit, distinguish what the code enforces from what the project guarantees. Preserve these distinctions when shortening copy or aligning related descriptions.

When describing current behavior in documentation, source comments, or test titles, write for readers who have never seen an earlier version. State the observable outcome or guarantee and when it applies. When explaining a decision or constraint, show what could go wrong without it.

Keep historical context when the change itself is the subject or when readers need it to judge compatibility, plan a migration, or make another decision today. Otherwise, leave superseded behavior, rejected alternatives, and implementation history to commit messages.

In documentation and source comments, omit version numbers for behavior shared by all supported releases unless doing so would change the claim or the reader’s decision. Keep version numbers that mark compatibility boundaries, identify release-specific behavior, or limit a claim to the release the evidence covers.

Preserve exact literal tokens. Don’t retain a category term solely because a parser, grammar, protocol, implementation, standard, or upstream tool treats it as canonical. When direct wording preserves the complete meaning and scope, name what the reader supplies, sees, or does.

Apply the [code token convention](../SKILL.md#technical-text) only when the prose refers to a value as a path, identifier, option, format, or another code token. A word that matches a symbol name does not require identifier formatting for that reason alone.

Prefer concise wording that readers can understand directly. When a compact label hides who acts, what happens, or how its parts relate, express that meaning with a verb or clause.

Watch for technical vocabulary that makes ordinary operations, values, and relationships seem more complex than they are. Check words such as “artifact,” “boundary,” “contract,” “guard,” “invariant,” “machinery,” “payload,” “probe,” “sentinel,” “shape,” and “surface” whether they appear as nouns or verbs. Other verbs worth checking include “hydrate,” “materialize,” “orchestrate,” “reconcile,” and “thread.”

Ask what the term means here. Try naming the actual value, operation, condition, relationship, or consequence. Prefer the more direct wording when it preserves the full meaning and scope. Keep a term when it conveys a useful distinction, helps readers recognize a familiar concept, or gives them a name they can look up.

When several abstractions obscure the point, start with what the reader needs to understand and write the sentence afresh. Replacing individual words with simpler synonyms can still leave readers guessing how the parts relate.

These examples show how to revise a test title and several descriptions. Check that the evidence supports each added detail and that the revision still describes the full behavior.

| First Draft | Revision |
| --- | --- |
| exercises the fallback contract when the probe fails | uses the default theme when reading the system preference fails |
| Preserves the ordering invariant. | Keeps parents before their children. |
| Probes the filesystem for the presence of a configuration artifact. | Checks whether the configuration file exists. |
| Returns a sentinel value indicating an unsuccessful lookup. | Returns `MISSING` when the cache has no entry for the key. |
| Surfaces errors encountered during the resolution process. | Reports errors that occur while resolving imports. |
| Validates the shape of the incoming payload. | Checks that each record has a name and an ID. |

In the cache example, callers need to know which value to check. A comment for maintainers can use “sentinel” to explain why `MISSING` is a symbol and what any replacement must guarantee. For example, “The cache accepts any JSON value, including `null`. We use a symbol as the sentinel because JSON can’t represent symbols.”

Preserve causal framing, technical relationships, and the established tone. Instead of asserting importance, quality, or magnitude, state the mechanism, failure mode, boundary, or observable consequence that earns the claim. Ground claims about quality, maintenance, compatibility, performance, and testing in concrete evidence or careful qualifiers. Never overpromise.

Technical precision doesn’t require a cold or impersonal tone. Use direct second-person wording and an honest stance when they suit the surface and intended reader.

When a value’s representation is used only for comparison or lookup, describe that use without suggesting that the value itself is coerced, stringified, or mutated. Include implementation detail only when it explains a required action, limitation, non-obvious decision, or technical consequence.

### Propagation

When propagating or unifying copy, align verified shared facts and use consistent reader-facing terminology for the same concept in the same role. Reuse wording only when the roles, constraints, and observable behavior are semantically equivalent. After each replacement, move, or removal, review every affected passage and its surrounding copy independently in context. Confirm that surviving headings, lead sentences, and quoted fragments still match the remaining content, and that references such as “both,” “below,” and “that decision” still identify the intended subjects or locations.

When behavior changes, revise the complete affected passage or workflow into a coherent statement of the current contract. Integrate requirements into their owning rules and steps rather than adding corrective caveats. Remove obsolete branches, distinctions, and contrast wording whose only purpose was to accommodate or reject the previous design. Preserve migration guidance and explicit safeguards that still serve readers. Follow the [composition guidance](#composition) to decide which history to keep. Prefer the smallest coherent revision over the smallest textual diff, without expanding into unrelated rewriting.

### Validation

After writing or inspecting the implementation, re-read the copy from the reader’s perspective. Would this passage still make sense to someone who had never seen an earlier version? Where does the wording assume knowledge you gained from the code? Name the concepts readers would otherwise have to reconstruct. Describe behavior in terms they can recognize.

Does the explanation introduce a concept or distinction that the behavior itself doesn’t require? If so, try describing the operation without it. Even when a sentence is accurate and grammatically sound, consider whether you can express the idea more directly.

After any applicable formatting, validate the final copy against the evidence, related wording, complete rendered output, and project formatting constraints. Search the authorized writing unit for stale variants and review every project-authored human-facing string in scope, including failure-only test diagnostics. For a code change, include every comment, docstring, test title, and runtime message it adds or edits. Review unchanged runtime messages if the change affects which inputs or conditions trigger them.

Apply the [editorial conventions](../SKILL.md#editorial-conventions). Distinguish prose from machine syntax, fixture payloads, and preserved upstream text so exact data remains unchanged.

## Surface Conventions

- **CLI documentation and command output:** Treat `--help` text and usage lines as human-facing documentation, along with descriptions of options, inputs, modes, defaults, side effects, output behavior, and exit statuses. Keep every claim accurate to the implementation. Name accepted inputs directly when clear wording preserves the complete contract and lets readers locate any external documentation they need. Use a formal term only when no clearer description can retain the supported behavior or necessary discoverability. Use one reader-facing term consistently. Preserve exact literal token spelling across help, project-authored stdout or stderr messages, and adjacent exact-string tests. Preserve machine-readable output contracts unless the task explicitly changes them.
- **Explanatory source comments:** Add a comment for a non-obvious decision, especially a tradeoff that could look accidental. Explain the reason, constraint, invariant, or consequence that would help someone understand or safely change the code. For each explanatory comment you’re authorized to edit, ask what the reader would no longer understand without it. Remove it if it only restates nearby code. Exclude required documentation and tool directives from this test. Preserve comments that establish still-applicable intent behind behavior, a tradeoff, or an omission unless the current request explicitly authorizes their removal. When an authorized behavior change demonstrably makes such a comment obsolete, update or remove it to match the current behavior. Follow the [comment workflow](documentation-comments.md).
- **Documentation comments and docstrings:** Follow the [documentation comment workflow](documentation-comments.md), including for JSDoc and language-native forms.
- **Package and repository descriptions:** Use one compact phrase without terminal punctuation. When both requested surfaces represent the same artifact, scope, and proposition, matching wording is the default.
- **README and collaboration copy:** For README, technical document, issue, pull request, and discussion copy, including titles, bodies, and comments, follow the [technical document workflow](technical-documents.md).
- **Runtime descriptions and completion labels:** Follow [Punctuation Defaults](documentation-comments.md#punctuation-defaults).
- **Runtime errors and warnings:** Follow the [runtime errors and warnings workflow](runtime-errors-and-warnings.md).
- **Test titles:** Use a lowercase, present tense predicate that reads naturally after an implicit subject. Name the outcome the test checks rather than vague claims such as “handles …”, “works with …”, or “… without issues”. For example, use “ignores blank lines” rather than “handles blank lines”. Omit modal `should` and terminal punctuation. Include only the condition needed to distinguish the case.

## Supporting Material

Make every material claim specific enough to check. Use exact names, values, conditions, or observable results as evidence only when they’re appropriate to share and reveal no secrets or private machine or account values.

Evidence and illustration aren’t substitutes for each other. Neither an unnamed category nor a generic scenario is a concrete case. Include an example only when it clarifies non-obvious behavior, a required action, or a meaningful contrast. Use the smallest example that remains complete, and place it next to what it demonstrates.

Add a canonical link only when it helps the reader act, verify a claim, or reach necessary technical detail. Don’t link every package, identifier, or named concept merely because a URL exists.
