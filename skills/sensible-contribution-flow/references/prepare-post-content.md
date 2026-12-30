# Prepare Post Content

## Gather Writing Context

By default, gather this context through the entrypoint’s resolved [evidence and writing workflows](../SKILL.md#compose-with-peers) before authoring a contribution body. Apply explicit evidence check waivers under [Authority and Security](../SKILL.md#authority-and-security), reporting material gaps. Use the existing peer choices rather than resolving them again:

1. Identify the required repository template or form for the selected pull request, issue, discussion, or private security report. Resolve a materially ambiguous template choice rather than inventing a requirement.
2. Look for a bounded, relevant sample of the user’s previous submissions of the same type in that repository. Use a standard non-disclosing author filter or a public author identifier. Use the identifier only if the user established it or you obtained it through a task-required query permitted by the [service access boundaries](execution-boundaries.md#limit-data-and-service-access). If no safe author selection is available, state the limitation rather than retrieving private account data. Don’t search other repositories for writing examples.
3. [Select references](#select-references) from the [contribution assessment](../SKILL.md#assess-contribution-fit). Supply the applicable template and useful prior examples to the selected writing workflow. Include verified contribution facts that establish the strongest motivation and any decisive limitation of existing alternatives. Supply the selected references with their relationships and state remaining evidence or validation gaps.

A successful lookup with no useful examples is different from a retrieval failure. When the lookup succeeds but finds no useful examples, use the repository template without inventing an established style. For a retrieval failure, follow the evidence workflow’s boundary handling rather than treating the failed lookup as an empty history. An unknown template status permits a qualified draft from available facts, not a claim of template compliance. Ask the user when a known required template is unavailable or the choice materially changes the result.

For private security reports, use only legitimately available examples suitable for that disclosure. Don’t request access to private disclosure history merely to match writing style, and don’t move undisclosed report content into public posts or repository artifacts.

## Select References

Choose references for the relationship they establish, not to accumulate links. Verify that the relevant content supports the claim. Briefly identify how the contribution continues or corrects prior work. For a narrower contribution derived from a closed proposal, identify what it carries forward. Put supporting references beside the constraint or motivation they substantiate, unless the required template places them elsewhere.

Use closing language only when full resolution or another intended reason for closure is established. Reference partial solutions or related context without implying closure. Default to `Fixes` for bug reports, `Resolves` for feature requests, and `Closes` for other issues, typically when they have been invalidated. These are preferences rather than a rigid taxonomy, so choose a more appropriate verb when the context warrants it. Keep a closing-reference sentence, such as `Fixes #<number>.`, in its own paragraph by default, with its position determined by the body’s structure or required template.

Use the resolved writing workflow for reference formatting. Without that peer, prefer bare `#<number>` references for same-repository discussions, issues, and pull requests and qualified `<owner>/<repository>#<number>` references across repositories where supported. State relationships in the surrounding prose rather than descriptive Markdown links. Use explicit links for destinations or surfaces that don’t support reference shorthand. Use comment or review permalinks only when the reader needs the exact location, not merely because they supplied research evidence. Keep precise research citations in the supporting evidence without automatically carrying them into the final copy.

Let references carry background rather than repeating titles or entire reports, while keeping the body’s purpose understandable. For a follow-up whose rationale is already established by the reference, state what this contribution completes or what now makes it appropriate without arguing the original case again. Don’t default to a link-only body or add mandatory issue links or a references section beyond the repository’s requirements.

## Compose Content

The following procedure remains complete when the writing peer is absent. When it is available, supply these contribution-specific constraints without replacing its general editorial guidance.

Choose a clear, compact title that names the problem or intended outcome. Put the user’s notes into terms the repository’s maintainers will recognize. Expand shorthand where needed while preserving the user’s meaning, voice, exact technical tokens, and settled wording. Keep claims proportional to verified evidence, distinguish inference from observation, and never invent a motivation or result to improve the prose.

When the [single-commit title convention](prepare-pull-requests.md#plan-and-implement-contributions) applies, check the final wording of each newly drafted or revised title against the resolved commit workflow’s subject rules, including its length limit and applicable editorial conventions, before supplying the title as required commit wording.

Use supplied examples of the user’s previous GitHub submissions to identify the recurring level of detail, structure, terminology, and tone. Preserve useful patterns without copying incidental wording. Apply the current repository template and those patterns unless explicit user direction changes them, without claiming compliance with requirements the result doesn’t meet.

Preserve the template’s checklist statements, field and section order, headings, and separators unless the user or template authorizes a change. Fill placeholders and remove authoring instructions rather than submitting them as prose. Omit optional sections only when permitted and appropriate. Checklist applicability determines completion under [finalization](#finalize-content), not permission to paraphrase the item.

Normalize the template’s ordinary prose under the applicable [editorial conventions](editorial-conventions.md). Preserve code, exact required wording, machine-readable markers, and other literal syntax wherever their spelling is part of the contract.

Write for a maintainer scanning with limited attention. Keep the body as short as it can be while satisfying the template and making the purpose, relevant context, and material limitations clear. Keep validation evidence accessible in the agent thread, including tool results, with task artifacts for supplementary detail or long logs. Don’t reproduce that execution record in the pull request. Remove repetition and unnecessary explanation, not required reproduction details or decisive evidence.

For a pull request body, explain the intended outcome and strongest verified reason to pursue it. When the limitation of an existing alternative is decisive, make that limitation clear. By default, focus on purpose rather than narrating changes or paraphrasing the diff. Follow an explicit user request or repository template that calls for a change inventory without requiring another wording confirmation.

When the repository has no template, use these defaults:

- **Issues and discussions:** Keep useful in-repository writing patterns and use the shortest structure that establishes the purpose, decisive evidence, material limitations, and any requested action.
- **Pull requests:** Use one short prose paragraph outlining the purpose. Add a second succinct paragraph only when necessary. This limit applies to the purpose summary, not mandated template fields or [necessary reviewer procedures](#describe-testing).

Don’t present a fallback as a repository requirement. Ask for missing context only when it materially prevents a useful draft.

When you first show the user a new pull request’s full draft, whether provisional or final, include a brief source note outside the title and body. Give the repository-relative path of the template you followed. If you found no template, say so and identify the fallback you used. If you couldn’t verify template availability, report that limitation. Cite any pull request you used as a structural model and distinguish examples from repository requirements. Attribute only sources you inspected.

For vulnerability reports and CVE preparation, use the writing peer’s security report guidance when selected. Otherwise follow [Prepare Security Reports](prepare-security-reports.md) before drafting. Provide a title and body by default. Supply additional fields only when the user requests them, and flag any required form fields that still need their input.

## Describe Testing

Briefly and truthfully reassure reviewers about what was tested or left untested. State the relevant result and any limitation that materially affects confidence in the contribution. Don’t turn Testing into a catalog of irrelevant checks not run, command transcript, diagnostic report, or inventory of checks. Include such detail only when the user requests it or a repository requirement or the contribution’s reproducibility makes it necessary.

In an early draft, describe planned validation as planned. Before final delivery, replace plans with actual results. Don’t imply that a check ran, passed, or covered behavior beyond the available evidence.

Provide manual review procedures only when requested by the user, required by the repository, or needed to make the contribution reproducible. Present them as reviewer instructions, not completed checks. Use numbered steps in the template’s appropriate section, or a short testing section after the purpose summary when no template applies. Keep short procedures visible, and give each substantial scenario its own labeled group within that section. Include each scenario’s necessary prerequisites, setup, and working directory instructions.

Prefer copyable shell one-liners that create required fixtures and state over manual construction. Keep each to one logical setup or state change, chaining dependent commands with `&&`. Stop before a boundary requiring observation, UI interaction, or waiting rather than chaining across it. Introduce each shell operation with a short explanation ending in a colon, then a blank line and a fenced block labeled for the shell. Keep the explanation with its numbered step and indent the block beneath that step.

Give UI actions separate prose steps, naming the relevant resource or configuration scope. Put expected results beside the actions, distinguish the original failure from fixed behavior, and retain timing conditions and relevant build qualifications.

## Finalize Content

Review the title and body against the selected surface, current template, supplied examples, and verified outcome. Keep only useful optional sections, and don’t add boilerplate beyond the repository’s requirements.

Resolve unwaived required checklist items before final delivery. Mark only items whose completion is established. Report an explicitly waived procedural check as omitted, not completed. Obtain the user’s confirmation for personal attestations that the agent can’t make on their behalf, and resolve unmet requirements or permitted not-applicable treatment rather than checking boxes speculatively. Don’t claim compliance with an unmet receiving requirement or present an outstanding human-only checkpoint as complete.

Use blockquotes when discussing the draft. For the final copy-ready handoff, provide the title in its own plain-text code block and the complete body in a separate `markdown` code block, using a longer outer fence when the body contains code fences. Keep labels, publication instructions, and any thread-only validation detail outside those blocks. Return the complete content to the entrypoint’s [handoff](../SKILL.md#hand-off-contributions), not fragments the user must assemble.
