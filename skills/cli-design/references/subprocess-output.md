# Subprocess Output

When checks share a destination, let only one at a time stream another program’s output there. If the source might be unclear, name the check at the terminal handoff or just before relaying the first byte.

For live terminal output from another program, keep it connected to the reader’s original terminal so color, progress, prompts, and Ctrl-C work as usual. Keep other checks from writing to the terminal during the handoff. Separate known output, including prompts, from the tool’s narration with a blank line on each side. If the program might stay silent, mark the handoff and return in the narration without reserving space.

When relaying output that doesn’t depend on a terminal, use the same spacing. Wait for the first byte before printing the first blank line. From then until the relay ends, hold back other checks’ output for that destination. Pass the program’s text through unchanged and without delay. A silent program leaves no extra space.

For non-interactive work where only failures need attention, consider capturing stdout and stderr together. First confirm that the command won’t prompt and that it’s safe to hide everything a successful run prints, including warnings. Log the command as it starts when command echoes are enabled. Show the combined diagnostics only on failure, including any advice on how to recover. Preserve the command’s exit status.

## Test Subprocess Output

Choose a safe way to run the program or use a stand-in. Try noisy, silent, and failing commands with command echoes both visible and hidden where supported. Check the spacing around visible output. Silence should leave no stray blank lines or empty headings.

Where possible, have a background check finish just before a terminal handoff or the first relayed byte. Can the reader tell which check the program’s output belongs to? Try again with the background check finishing midway through the output. Verify that its result waits until the handoff or relay ends and that the program’s output arrives without delay.

For live terminal output, compare the program running directly and through the tool in the same terminal. Check that color, progress, and prompts still work. Where relevant, press Ctrl-C in both runs and check what stops and what continues.

If the tool shows diagnostics only on failure, check that it withholds captured output on success and includes messages from both streams on failure. Verify the exit status and any recovery advice.

Separately, redirect the streams that carry messages in each run. For live output, compare the plain transcripts of direct runs and runs through the tool. For captured diagnostics, check that each case shows or hides the same messages as in the terminal.
