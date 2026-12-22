# Check Comment Wrapping

Use the project’s syntax rules and exceptions to decide which comments wrap together. Wrap each group independently. Reflow consecutive lines of prose as one paragraph, even across line comments. Preserve explicit paragraph breaks.

If a parser merges comments where one closing delimiter touches the next opening delimiter, check each original comment separately. Join compatible prose comments only when the project calls for it, keeping a paragraph break between them. Keep plain comments separate from documentation comments so language tools interpret them correctly.

Protect recognized directives and the text or code they govern on the same or following lines. Preserve existing safeguards against turning prose into directives. If wrapping could change a directive’s target or disrupt structured content, leave the affected group intact and continue wrapping independent prose elsewhere.

At a width that forces reflow, compare the output for the same input with and without wrapping. If wrapping can’t be disabled, choose a [baseline that isolates its effect](../SKILL.md#isolate-formatting-defects).

When a directive applies to a specific line, choose input where reflow could move tokens onto or off that line while the directive stays in place. On each pass, compare which tokens the directive governs with and without wrapping. Run the tool that interprets it if needed. Check that unrelated prose in the same input still wraps.

If the plugin considers moving a comment or converting a directive from a line comment to a block comment, test layouts that would change the indentation of nearby prose. Where possible, include one layout the plugin accepts and one it rejects. Check that prose wraps at the final indentation, even if it matches the input, and that any directive still governs the intended text or code.

Check the exact first-pass output, including paragraph breaks and directive placement. On the next pass, accept changes to the wrapped text only if the project’s documented exceptions cover them. If two parsers must wrap comments identically, compare their output pass by pass.

If the plugin maps cursor positions when joining comments or removing a delimiter, place the cursor inside a word after the edited boundary. Use `formatWithCursor` to verify that it stays after the same character in that word. Repeat the check where the delimiter’s characters appear as literal text before the cursor.
