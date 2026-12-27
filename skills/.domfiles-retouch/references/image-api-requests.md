# Image API Requests

Use the OpenAI Image API directly. Follow the current [image editing reference](https://developers.openai.com/api/reference/resources/images/methods/edit) and [image guide](https://developers.openai.com/api/docs/guides/image-generation) for the endpoint, request fields, and model capabilities.

## Verify Access

Before the first generation, select the latest documented model that supports the requested edits. Use only [T3 Code’s protected secret delivery](https://github.com/pingdotgg/t3code/blob/main/docs/user/secrets.md) for the OpenAI API key. Follow **Client-mediated operations**.

1. Before asking for a key, check that T3 offers file delivery and that curl supports [file variables and option expansion](https://curl.se/docs/manpage.html#--variable). T3 [stores these files privately and removes expired files](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/secrets/SecretRequests.ts). Use only T3’s temporary location outside the repository and task directory. If protected delivery or curl support is unavailable, stop before authentication and explain the limitation.
2. Reuse a valid T3 delivery for this task in the current thread on the same machine while T3 permits it. If absent, expired, or rejected, use `request_secret` with `delivery: "file"` for a new key. Set `url` to [OpenAI’s API keys page](https://platform.openai.com/api-keys). Leave storage and cleanup to T3, including on failure. Never copy the file or record its path in task files.
3. For each API request, pass the protected path directly to curl with `--disable` first, `--variable 'key@<t3-file>'`, and `--expand-header 'Authorization: Bearer {{key:trim}}'`. Replace only the path placeholder. Use the documented OpenAI HTTPS endpoint without redirects or tracing. Keep the key out of agent context, command arguments, output, and logs. Filter responses before displaying them. Report only the status and relevant non-secret fields.
4. Check the selected model with an authenticated [model lookup](https://developers.openai.com/api/reference/resources/models/methods/retrieve/). Distinguish invalid credentials from network or model permission errors. The lookup confirms model visibility. Only an actual edit confirms that the account can generate images. Never submit a billable test.

Record the verified model ID in `session.json`. Reuse it across iterations and resumptions. Verify a new key against that same model. Offer an upgrade if a newer model becomes available. Get approval and verify access before changing models, including when the selected one becomes unavailable.

## Prepare Inputs

For a new iteration, use the last successful request’s compatible API settings as defaults only if the model and upload format match. Apply the approved changes, including any new dimensions. For every request, take the variant count from the current approval.

Verify each new optional field against documentation or examples for this model and upload format. If they cover only JSON, check the `multipart/form-data` schema for `POST /images/edits` in [OpenAI’s API specification](https://raw.githubusercontent.com/openai/openai-openapi/main/openapi.json) before using the field in a multipart upload. Omit unverified options you don’t need. If you can’t confirm that the request honors a required setting or privacy preference, pause and explain why.

Follow [Carry Decisions Forward](image-editing.md#carry-decisions-forward) to select the base and references. Choose the canvas and any mask or markup for this iteration and apply the cumulative brief in one pass. Don’t automatically attach earlier results or continue a stored edit.

Check that the task copies decode. Inspect their dimensions, orientation, color profiles, and visible detail. Check the planned size, quality, count, input formats, and masks against the selected model’s documented limits. [Resolve unsupported dimensions](image-editing.md#confirm-editing-instructions) before preparing the canvas.

Keep any necessary conversions, markup overlays, masks, and prepared canvases under `prepared/`. Record the source and transformation in the session. Preserve each submitted input for later variants.

For an extension, create a separate canvas at the approved dimensions. Place the base at its native pixel size, offset by the space added on the left and top. Leave the new area transparent and direct the model to fill only that area. Check placement, dimensions, and scale before submission. If the tools or model can’t support that preparation, explain the constraint and agree on a fallback first.

### Prepare Markup

Use [markup](https://developers.openai.com/api/docs/guides/image-generation#guide-an-edit-with-markup) only when the selected model and upload format support it. Never combine `markup` with `mask`. If an overlay is incompatible with the request, keep any required mask and suggest wording or a separate reference image instead. Agree on any change to the requested inputs before submission.

Prepare the marks as a separate PNG with transparent pixels. Leave the first input image untouched. Match its width and height after orientation. For an extension, align the marks with the expanded canvas, accounting for the original’s offset. Check alignment and the documented pixel and file size limits for both inputs.

Reuse an approved overlay while its marks still apply and align with the canvas. Save any realigned overlay separately. If placement needs confirmation, show a local preview of the marks over the canvas and wait for the user to confirm the placement before submitting. Keep the preview out of the request.

Upload the overlay once in the same edit request using the `markup` field, for example `--form 'markup=@"../../prepared/guide.png";type=image/png'`. Keep it out of the list of reference images.

## Record Requests

Create the next unused `iterations/iN/` directory, starting at `i1/`. Before submitting, save the exact prompt in `prompt.txt`. State the role of each image, the cumulative changes, and what to preserve. In `parameters.json`, record `version` 1, the model ID, ordered task-relative image paths, output dimensions, quality, format, variant count, and any other settings needed to repeat the edit. Record the task-relative path to any `mask` or `markup` file under its field name. Keep authentication data out of these records.

Use `iN.png` for one output and `iN.1.png`, `iN.2.png`, and so on for a batch. For an explicit request for more variants of the same edit, reuse its saved prompt, inputs, model, and settings. Count a lone `iN.png` as variant one and append new numbers without renaming prior files. Record the first number and count of each additional batch in `parameters.json` before submission. Handle one request at a time in each task and leave gaps from interrupted requests.

Start a new iteration for a changed prompt, input, model, or setting. If a repeat would require switching back to a previous model, confirm that choice or agree on a new iteration with the current model.

## Submit Edits

Check that `parameters.json` matches the final request, including the approved dimensions and variant count.

Send only the approved images and instructions to the documented image editing endpoint. Put the intended canvas first and check any mask against it for matching dimensions and transparency. Use the agreed dimensions, the highest useful native quality, and lossless PNG output.

Run curl from the iteration directory. Send the saved prompt with `--form 'prompt=<prompt.txt'` so punctuation can’t change its meaning. Use `--form-string` for other literal text fields. Follow [curl’s form quoting rules](https://curl.se/docs/manpage.html#-F) for each upload. Enclose the path after `@` in double quotes, escaping embedded double quotes and backslashes. Pass the entire field as one shell argument, as in `--form 'image[]=@"../../originals/photo,1.png"'`.

Run curl once per planned request in the approved edit or batch. Allow enough time for generation and use `--retry 2` for up to two automatic retries on transient errors. If the service accepts an edit before a timeout, a retry can incur another charge. Never add another retry loop. Get a new instruction before repeating a request or adding one outside the approved batch.

Check that the destination is writable before submitting. Use `--output` with an unused file in the iteration directory so curl can discard an earlier attempt’s error body on retry. After curl exits, check the exit code and HTTP status before extracting images. Keep the response file until every image is saved and decodes.

Save each returned image byte for byte without overwriting earlier results. Check the count, then [compare the results](image-editing.md#compare-results). If submission, transfer, or saving fails, identify the iteration, preserve any usable outputs, and report what you know about the outcome. A timeout can leave the outcome unknown.
