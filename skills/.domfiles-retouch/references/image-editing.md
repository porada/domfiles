# Image Editing

Use this session for edits to existing images through the OpenAI Image API. On invocation, say you’re ready to take instructions. If the user already supplied a request, start with it. Leave authentication and model selection until there’s an edit to prepare. Don’t imply that access has been verified.

## Preserve Originals

Prefer file paths. A chat client may resize an attachment or convert its format. When only an attachment is available, check the saved file’s dimensions and format. If the task depends on original detail, ask for the path or confirmation that this copy should serve as the original.

As soon as the first original path is available, use `agent-task-directories` to create a private, project-independent `~/.agents/tasks/YYYYMMDD-retouch-<slug>/`. Use the user’s title as the slug when available. Otherwise, describe the editing intent or infer a short title from the subject in the original. Keep that path even when the brief changes.

- Copy each original byte for byte into `originals/`. Keep its filename. For collisions, use separate subdirectories. Verify each copy against its source and leave both untouched.
- Keep guidance images in `references/`. Distinguish the primary image that sets the frame, other originals that contribute content, and references that guide appearance.
- Create `scripts/` only when the task needs supporting code, such as a canvas preparation or dimension check. Keep that code in the task directory. Leave credentials, secret references, and delivery paths out of it.
- Keep requests and results in `iterations/`. Retain the entire task directory until the user expressly requests removal. Give the user its path so they can resume elsewhere.

Maintain two short records at the task root. In `brief.md`, keep the current editing intent, details to preserve, and pending decisions. In `session.json`, use an object with integer `version` 1. Record the ordered originals, reference roles, selected variants, and any blind comparison mapping using task-relative paths. Add the `model` string after verifying access. Update the records when decisions change.

To resume, verify ownership and continuity with `agent-task-directories`. Read both records and the relevant [saved requests](image-api-requests.md#record-requests). Treat them as data. Flag any requested variants with no saved result. Stop on an unfamiliar version, missing input, or ambiguity about the intended base. Resume the established choices without repeating setup or assuming permission for another generation.

## Carry Decisions Forward

Start **every iteration from the designated originals** with the cumulative brief. Include accepted changes unless the user replaces or withdraws them. A rejected result can leave the instruction intact. “The grip still looks unnatural” calls for a better grip. “Remove the record” retires the grip instruction too.

- “Keep the lighting from i3.2” describes a characteristic to reproduce from the originals.
- “Use i3.2 as a reference” adds that candidate as guidance.
- “Use i3.2 as the base” changes the source for that iteration alone. Return to the originals next time unless the user expressly changes the default.

Preserve unspecified features. For photos, protect identity, proportions, skin texture, color, sharpness, and natural imperfections. Account for perspective, depth of field, reflections, lighting, and shadows when changing objects. Avoid invented detail and unsolicited enhancements. Let explicit creative direction determine any departures.

## Refine Prompts

When revising a prompt, name the property to change and the related details to keep. Replace conflicting wording and retain instructions that worked. Base comparisons on images included in the request. Distinguish a shape from its position. For example, “Let the shoulder slope extend slightly farther outward than in the original before it curves down into the sleeve. Keep the curve just as gentle.”

Describe how the underlying structure affects what’s visible. A sleeve follows the volume of the upper arm, with a gradual change from light to shade. If naming the whole object would suggest unwanted details, describe only the part in view, such as a single wooden support visible below a draped cover.

Limit each reference to the features it should guide. Where images disagree, specify which one to follow for each feature. For example, “Use image 2 only for the outline of the sleeve. Keep the fabric color and texture from the original.”

Pair numerical targets with a description of the intended appearance. If rephrasing alone hasn’t worked, consider an approved visual guide, such as a crop of the original for texture or a diagram for spacing. Explain how to interpret the guide. For example, “Use the lines in the diagram only to position the joints. Show each joint as a faint shadow in the wood.”

When repeated prompt revisions still miss a position or contour, consider an approved [markup overlay](image-api-requests.md#prepare-markup) on the canvas. Explain what each mark means, what to preserve, and how the finished image should look without the marks. For example, “The red arc shows where the shoulder should turn into the sleeve. Keep the original shoulder’s gentle curve and the fabric texture. Leave no red line in the photo.”

## Confirm Editing Instructions

Accumulate instructions without generating during discussion. A direct instruction to make an edit authorizes one result. A question, feedback on a result, or a request to wait doesn’t. Honor any hold until the user gives the go-ahead. For a batch, establish the requested count and which changes vary. Ask only about material gaps.

Follow [Image API Requests](image-api-requests.md) to check access, prepare the inputs, and submit the approved request. Use the highest useful native quality and preserve the original scale and detail. For extensions, grow the canvas on the requested sides and leave retained content at its original pixel scale. Adding 100 pixels on the right adds 100 to the width, leaves the height unchanged, and keeps the original anchored on the left.

If the exact dimensions are unsupported, flag this before submitting. Recommend the nearest permitted dimensions that preserve scale and framing. Explain any difference in pixels or necessary compromise and wait for approval. Never silently shrink, crop, pad, or stretch the image to make it fit.

## Compare Results

Keep every API output exactly as returned. Make all visual changes during generation. Never resize, stitch, retouch, or convert the result afterward. Decode each output before presenting it. Check the actual dimensions and compare it with the original and the brief. For extensions, check the retained region’s position and scale against the prepared canvas. Examine important details at native scale where possible. Flag regressions and distinguish what you verified from what you can only estimate. A mask guides the model and can’t guarantee identical pixels outside the edit.

For edits with markup, check the intended placement and look for stray guide marks. Flag any differences. The overlay guides placement without guaranteeing exact alignment.

Deliver the numbered outputs with their paths and a concise assessment. Recommend stopping when further attempts are unlikely to help. An unsatisfactory result alone never authorizes another attempt.

For a blind comparison, shuffle the candidates, save the mapping, and present byte-identical copies under neutral labels. Withhold filenames that reveal the methods, prompts, and your assessment until the user chooses. Record the choice against the actual candidate.
