# Documentation Comments

Use the full workflow for documentation comments and docstrings. A declaration summary tells readers what a symbol represents or what to expect when using it. Treat it as documentation even when written as a `#` comment above a POSIX shell or Fish function. For other source comments, follow [Scope](#scope), [Punctuation Defaults](#punctuation-defaults), [Related Comments](#related-comments), [Placement](#placement), [Line Breaks](#line-breaks), and [Validation](#validation). Runtime descriptions use the punctuation defaults.

## Scope

Review comments in the requested scope even when their line breaks already read well. A pass over recent changes includes every comment those changes add or revise.

Let project policy and the established language-specific convention determine which declarations require documentation, which syntax, tags, or sections they use, and which wrapping and formatting constraints apply. Don’t generalize family-wide coverage or JSDoc syntax from one language or project.

Before judging the grammar of a comment above a function, identify what the comment explains. It might summarize the function for callers, guide test setup, or explain a design decision.

For declaration-level documentation, follow the technical copy workflow’s [evidence requirements](technical-copy.md#evidence) and inspect each declaration’s call sites, declared types, and surrounding comments before composing or propagating wording. Before summarizing a helper’s purpose, check how other code uses any values the helper sets. For a requested module or family pass, complete the in-scope coverage before reviewing the family as a whole.

## Punctuation Defaults

Use these defaults only when no project, language, or established local convention governs the choice.

Use terminal punctuation in documentation comments and docstrings, including tag descriptions. End a declaration summary with a period, even when it consists of a noun phrase.

When a comment explains a step or decision in the surrounding code, state a fact or give an instruction in a complete sentence. In usage examples, state what happens automatically and reserve instructions for actions the reader can take. A setup comment can describe the behavior a test needs from a stub, even directly above the stub’s declaration, as in “Pause the first fetch until the test releases it.”

End each statement or instruction with a period, including an instruction that opens a section. A local exception for explanatory comments requires an explicit style decision or a tool rule. A short section label that simply names a topic may remain a phrase without a period. Preserve the syntax of tool directives and the exact text a lint rule matches, including its punctuation.

Omit the final period in runtime descriptions such as Fish `--description` text and completion labels. Keep periods between sentences, even when a line break separates them.

When a host tool displays descriptions alongside its own, such as option help in a command-line interface, match the punctuation of the host’s descriptions.

## Comment Content

Across languages, begin each documentation comment or docstring with a tooltip-friendly purpose, significance, compatibility boundary, or non-obvious constraint rather than an implementation description. Prefer one concise sentence.

For promises and analogous asynchronous results, describe settlement or completion behavior when it states the purpose more directly. State distinct outcomes in separate sentences.

When no project, language, or established local convention governs callable documentation, begin with a third-person present tense verb, as in “Returns success on CI.”

Treat the surrounding symbol, type, and nearby API as context the reader already has, especially in an editor tooltip. Avoid repeating an obvious name, host tool, artifact, parameter explanation, or return type. A comment may share a verb with the function when it still adds purpose or significance beyond the identifier.

Make clear which call does the work. Shortening “Returns a callback that saves the draft” to “Saves the draft” attributes the save to the function that returns the callback.

Mention a parameter in prose only when needed to state an observable consequence. Add dedicated parameter or return documentation only when the user explicitly requests it or when project policy, an established language-specific convention, or an established local convention requires it. Use the language’s established tags or sections.

Add scope, defaults, fallback, precedence, exceptions, or deprecation guidance only when the reader needs them to understand or use the declaration. A deprecation should name the replacement or required action.

For an option, state the shared behavior once, then describe what each materially different choice does. Omit qualifiers the option already implies.

> Wrap comments to the configured print width. `full-line` skips trailing comments. `all` moves them onto their own lines before wrapping.

When runtime descriptions for options and their choices are also in scope, edit them in a separate pass. Use the terms readers see in the interface and follow its [punctuation conventions](#punctuation-defaults).

## Abstraction

Preserve semantic precision even when a shorter or more familiar phrase sounds smoother. Distinctions such as current versus legacy, direct versus inherited, or shared versus owned may carry the reason a helper exists.

Under the technical copy workflow’s [composition guidance](technical-copy.md#composition), include implementation mechanics only when callers rely on them as part of the contract. Omit cache keys, object identity, restoration steps, filtering mechanics, and similar details that merely restate the body.

Describe the decision a helper makes or the result it produces, including exceptions its callers need to know. Explain why the behavior matters when its purpose is easy to miss, such as preventing recursion or preserving compatibility. Leave the full rules in the code and any specification that defines them. Use neighboring comments to judge how much detail callers need here.

If shortening the comment requires a material choice that project policy, evidence, and the user’s decisions leave open, explain which contract details are at stake. Ask the user which to keep so they can decide or consult the author.

## Related Comments

Compare related comments within each project and across closely related projects in scope. For newer, unreleased code, reuse wording that already describes the same behavior well in released code. If the released comments you’re comparing differ, prefer wording known to have come from earlier consistency work.

For a requested family edit, choose one accurate comment for equivalent behavior. Ask before propagating wording only when project policy, evidence, and the user’s decisions leave a material choice open.

Use parallel grammar and the same level of detail for helpers with equivalent roles, adapting domain-specific terms as needed. Where helpers play different roles in the larger control flow, describe what each contributes. Keep comments that already read well and fit the family.

## Placement

Combine consecutive comment blocks when they explain the same decision. Keep a paragraph break within the block when it helps the reader distinguish a rule from the reason for it. When the blocks explain different steps, put each beside the step it explains.

Keep local constraints where someone editing the code will see them. When a comment is the only record of a maintenance rule, preserve the rule as you shorten or move the explanation. If several modules depend on the same decision, consider explaining its rationale once in the project’s maintenance documentation. Suggest the move when that documentation falls outside the requested edit.

## Presentation

When project policy and established language conventions leave formatting unspecified, write JSDoc comments as multi-line blocks with `/**` and `*/` on separate lines, including one-sentence comments.

Review precise relationship words and qualifiers together with sentence flow. Resolve ambiguity without replacing a specific operation with a broader claim.

When documentation review exposes an unnecessarily long internal name, report the resulting wrapping constraint. Propose a focused rename and explain its value only when identifier design or source changes are explicitly in scope. Don’t rename source unless the current task authorizes that code change.

### Line Breaks

When editing comments, follow project wrapping policy. If the project has a formatter, run it on the in-scope files before judging line breaks. When no project or formatter owns wrapping, wrap prose at 80 columns, including indentation. When neither specifies tab width, count each leading tab as four columns.

Use a text search to find standalone `a`, `an`, `A`, or `An` at the end of a physical line, allowing trailing whitespace. Search every line of each in-scope comment and docstring, including unchanged lines and breaks within paragraphs. Check each match in context. Keep an article with the phrase it introduces. Preserve literal examples and non-prose such as code tokens.

Read the prose in line comments, block comments, documentation comments such as JSDoc, and docstrings at its actual indentation. Read both sides of each line break. At the end of each paragraph or tag description, fix breaks that strand a lone word or detach a short phrase from what it completes.

Where manual wrapping is accepted, first try moving the line break. If the formatter controls wrapping or the break still reads awkwardly, add or cut words while keeping the sentence natural and its meaning precise.

When a formatter wraps this comment at 63 columns, a check for one-word lines misses the detached phrase.

```text
/**
 * Stops if the first blank line would cut another HTML block
 * in two.
 */
```

“Stops if the first blank line interrupts another HTML block.” expresses the same condition in one line at this width.

After editing, rerun the formatter if configured. Whenever edits or formatting change the text, repeat the search across all in-scope comments and docstrings. Re-read each changed comment or docstring in full.

## Validation

On the first pass after formatting, read each new or revised comment on its own. A function’s declaration summary should answer the caller’s question “What can I expect when I call this function?” If the summary tells the implementer to perform a step, replace that instruction with the outcome and any explanation callers need. If only maintainers need to know why the step matters, explain it beside the step.

For a new comment or an edit that could change a technical claim, verify what it says against the relevant code and its callers.

When drafting or rewriting a comment that says a branch can lead to a retry, fallback, or error, trace the guards and early returns along that path, including those in callers. Verify that the same input can take that branch and reach that outcome, even if you keep the original claim.

When revising, compare what each version says happens by default, when an exception applies, and what each operation affects.

```sh
# Creates `$1` and any missing parents, setting standard permissions on `$1`.
```

Shortening this to “Creates missing directories with standard permissions” would imply that the permission change also applies to the parents.

Restore a lost condition where the reader needs it. Keep a caller-visible qualification in the declaration summary when omitting it would make the summary misleading. Put a condition that governs an implementation step beside that step. Revise again if a longer comment adds no clarity or necessary information.

When a comment explains a decision, ask what change a maintainer might reasonably make without it. Does the comment explain why that change would be wrong?

If a decision covers several independent cases, consider each on its own. Would a maintainer understand from the comment why that case matters? When one reason explains them all, state it once.

After propagating wording, check the [line breaks](#line-breaks) at each destination. Where a local wording change is needed, make the smallest edit that reads naturally and preserves the shared meaning and terminology. Review the complete family together after formatting.
