# Runtime Errors and Warnings

Use this workflow for project-authored runtime failure messages and warnings, including messages that preserve an upstream error.

## Ownership and Audience

The destination is the module whose message is being written or adapted. Treat project-authored context, destination-supplied values, and original error text owned by an upstream dependency as separate layers. Edit only the layer owned by the task.

Determine which surrounding context identifies the message’s source and which dynamic values would help the intended reader act. Before exposing any value, apply the entrypoint’s [Authority and Security](../SKILL.md#authority-and-security) policy and the exposure criteria under [Actionable Detail](#actionable-detail) and [Upstream Errors](#upstream-errors).

Add a module name prefix only when a message may appear in a shared or ambient context, such as CLI output, and its source would otherwise be difficult to identify. Use the established module name and prefix syntax. When the reporting context already makes ownership clear, omit attribution. Follow any applicable nearby prefix or project policy instead of imposing a universal bracketed form.

## Project-Authored Context

Check that the message remains accurate for every input or condition that can trigger it. When an existing error or warning starts appearing for new inputs or under new conditions, re-read the message. Could someone in that situation reasonably think they’d already met the stated requirement? If so, explain what they need to change.

For an operation failure, use a `Failed to …` headline rather than `Cannot …` or `Can’t …`.

Include a project-authored explanation only when it’s accurate, succinct, useful, and established by the project’s own evidence. The explanation may state a specific incompatibility and its reason. Explanations may use `cannot` or `can’t` when they accurately describe a limitation. Keep the explanation on the same line as the headline, separated by a period.

Match certainty to the established behavior. Distinguish an impossible operation, an unsupported case, and behavior that isn’t guaranteed. Preserve qualifications that make the explanation accurate.

Don’t list speculative causes, repeat the headline, or invent an explanation for an upstream failure. Keep independently surfaced failures separate and self-contained. Unless project policy requires it, omit terminal punctuation from the final sentence.

## Actionable Detail

When a source path identifies the failing input, use the exact consumer-facing path in the headline, especially in multi-file operations. Omit it when the host already displays that path alongside the message.

Include the exact case, expected or received values, or a reason only when the detail helps the intended reader act and is appropriate to expose on that surface. When the audience or exposure boundary is unclear, omit exact values rather than assuming they are safe to reveal.

For a known contract incompatibility, name the unsupported property. Present expected values before the received value, adapting the wording when several values are accepted.

When the evidence establishes a concrete consumer-facing incompatibility, use it instead of internal architecture language. Don’t replace that language with another broad claim, such as a universal inability to use a component.

## Upstream Errors

Evaluate exposure before including an upstream error. When appropriate, preserve it completely and unchanged. Otherwise, omit it or apply only the redactions defined by an explicit project policy. Don’t present a redacted error as complete or unchanged.

When an original error follows, end the project-authored context with a colon and place one blank line before the unchanged upstream text. Keep a useful file path or other project-authored context in the headline before the colon. Do not add a period before the colon.

Don’t merge, normalize, improve, summarize, duplicate, or speculatively explain wording owned by the upstream dependency.

## Related Messages

Adapt only destination-owned dynamic values and module attribution. Confirm that any prefix names the destination module rather than the source whose wording was consulted.

Keep related failures that share an operation structurally parallel while preserving differences in their causes and guarantees. When one uses a `Failed to …` headline, preserve that headline across the family unless a materially different failure requires another framing.

Across equivalent paths, apply the entrypoint’s [editorial boundaries](../SKILL.md#editorial-boundaries) to the selected prefix, punctuation, line breaks, code formatting, and lack of terminal punctuation. Align related test titles to the same verified behavior and terminology without copying runtime message syntax into a different surface.
