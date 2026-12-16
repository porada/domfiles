---
name: cli-design
description: |-
    Use when designing, revising, or reviewing what a command-line tool prints or asks during a run. This includes the order and visual hierarchy of results, status labels, progress, confirmation prompts, verdicts, and commands the reader needs to run.

    Use it for an individual message when its wording affects the state it reports, the scope of consent, or the action the reader should take. Skip tasks confined to shell mechanics.

metadata:
    internal: true
---

# CLI Design

A tool earns trust when the person running it can see what they control. Before approving a change, they should understand what their answer will authorize. Afterward, even if the run stopped partway, they should be able to account for what happened. Make it easy to tell at a glance which tool is speaking and whose turn it is to act. A plain transcript of a live run should preserve the facts and the order in which they appeared.

Use `human-facing-writing` for the wording of messages. Apply the relevant scripting guidance when the task also involves shell code. For a review alone, keep the work read-only. Identify the line or transition that could hide a fact, suggest the wrong action, or leave the reader wondering why the presentation changed.

## Write the Transcript

Identify the tool at the start of a run report and in any view that can be displayed on its own. Keep prompts, progress, and narration off a stream whose output is data. Preserve documented quiet behavior.

Announce slow work as it starts wherever the tool reports progress. Append results to a live report as they become available, without spinners or redrawing. A reporter that generates a document can collect the results and write the complete report in a stable order.

If a report can show more than one section, use sentence case for the headings even when only one appears. Print each heading just before the first visible item in its section. An empty section leaves no heading or extra space. A slow step’s announcement can open the section, before any output from that step. Keep routine checks visible when they explain a wait or confirm something the reader needs to know.

When checks run concurrently, a single progress announcement can introduce the group. Print each result together with its supporting lines and any heading it introduces. Identify a section again whenever it resumes, even if its only item so far was an announcement.

When checks share a destination, let only one at a time stream another program’s output there. If the source might be unclear, name the check at the terminal handoff or just before relaying the first byte.

For live terminal output from another program, keep it connected to the reader’s original terminal so color, progress, prompts, and Ctrl-C work as usual. Keep other checks from writing to the terminal during the handoff. Separate known output, including prompts, from the tool’s narration with a blank line on each side. If the program might stay silent, mark the handoff and return in the narration without reserving space.

When relaying output that doesn’t depend on a terminal, use the same spacing. Wait for the first byte before printing the first blank line. From then until the relay ends, hold back other checks’ output for that destination. Pass the program’s text through unchanged and without delay. A silent program leaves no extra space.

For non-interactive work where only failures need attention, consider capturing stdout and stderr together. First confirm that the command won’t prompt and that it’s safe to hide everything a successful run prints, including warnings. Log the command as it starts when command echoes are enabled. Show the combined diagnostics only on failure, including any advice on how to recover. Preserve the command’s exit status.

Wrap all prose the tool writes in as few lines as the available width allows. If the width is unknown, leave the prose unwrapped. Align continuations under the first word, past any leading symbol or number. Allow for that indent when counting lines, then balance their lengths without adding any. Keep related words together where possible. Leave unbroken paths and URLs intact. Let the terminal wrap echoed commands, commands for the reader to copy, and output from other programs.

Start with the plain text a reader would see in a log. Default to plain text for pipes and logs. Use it whenever the reader disables styling or the destination cannot render it. Add styling to make the same facts quicker to find. If a symbol becomes ambiguous once its color or weight disappears, spell out its meaning in the plain form. Put details that never vary in help when they inform the choice of command. Reserve space during the run for facts about this invocation.

## Give Attention to What Matters

Keep enough detail to account for the work, even when results arrive quickly. In a uniformly dim report, a failure can pass unnoticed. Giving every line the same strong treatment makes each routine check compete with the failure for attention.

Choose the emphasis of each line by what it asks of the reader. Findings that need attention, changes awaiting consent, the verdict, and the next action should stand out among routine details. In a design that uses contrast for emphasis, reserve full contrast for those lines. Where all text needs the same contrast for legibility, use weight, spacing, or explicit labels to establish that priority. Leave space between groups so a finding stays close to its supporting lines. Keep the finding prominent and its cause quieter. Preserve the writing conventions within an error or warning message. Place separate supporting evidence beneath the finding, including a command the tool ran when showing it helps explain the result and its text is safe to display.

Make clear what each check’s status covers. Mark a check as passing only when every required condition holds. If one fails, keep useful observed values visible and explain the problem beside or beneath the affected item. Keep the results of independent checks distinct.

Give comparable results a consistent alignment across sections. Use columns when readers compare values down a list. Before printing the first row, decide how wide shared columns will be and how to handle overflow. For example, show an exceptionally long name in full above its details. If long names routinely crowd the values at the available width, stack the details under each result with a common left edge. An unexplained shift suggests a difference between otherwise similar results. Consistency makes a deliberate break recognizable when the reader’s role changes.

When spacing is enough to set columns apart, omit marks that serve only as separators. Keep placeholders that tell readers a value is unavailable. In running text, separators can help readers distinguish one fact from another.

Use color consistently to convey state. Give colored labels enough weight to stay legible on both light and dark backgrounds. Keep routine states recognizable at a glance while giving exceptions the greater emphasis. Repeated passing checks can take a compact mark when its meaning is clear. Name warnings and failures in words so readers know which rows to read. Give failure an additional cue strong enough to outrank a warning on both light and dark themes. Distinguish a successful check from a successful change. In a file list, for example, “Up to date” tells the reader what a check found. “Updated” tells them this run changed the file.

## Make Consent Specific

Before asking for a decision, show what was checked, the exact change proposed, and which items or destinations it affects. Make the question the focal point. Keep the input hint and any visible typed response secondary. If another program will ask the next question, introduce it by name and say what it needs.

Use the command’s authorization rules to decide whether confirmation is required. When someone confirms a displayed proposal, bind the answer to those effects and targets. If an agent can apply it later, give the agent a way to identify that approved proposal. Honor existing authorization within its scope. When proposed effects exceed it, show the difference and obtain a new decision. A run without a terminal supplies no consent. On refusal or when required approval is unavailable, skip the change and say why.

## Close the Run and Hand Over the Next Step

In each human-facing run report, close the results with a verdict that accounts for what happened, what did not happen, and what remains. After a failure, distinguish completed changes from items known to be untouched. For example, a photo organizer might report “Moved 8 photos. The ninth move failed. The last 3 photos are still in the inbox.” Claim an item’s final state only when the tool can establish it. Describe the overall outcome consistently with the command’s documented exit status.

Make the overall verdict easy to spot even when details follow. In reports with repeated items or columns, give the verdict a line of its own outside that layout. Align any supporting lines under the verdict’s first word, past any leading symbol.

When summarizing results in a list, lead with entries that have consequences for the reader and give those entries the stronger treatment. Let entries kept for the record recede.

When the reader has work to do, set the instructions apart after the verdict and put them in execution order. In a report with sections, number the steps in one final section, even if there’s only one step. In a report without sections, a change in alignment, a blank line, or an action label can make the handoff clear.

Address the reader directly and start each step with the action. End an instruction that introduces a command with a colon. Give commands meant to be copied a treatment distinct from headings and from commands the tool ran. Print each on a line the reader can select in full and paste as written, with a blank line on either side. Keep prompt signs, indentation, and enclosing quotation marks off that line. Preserve quoting the command itself needs, and use names and paths that resolve where the reader will paste it.

## Try the Design in the Reader’s Terminal

Use realistic wording and simulated outcomes to exercise the affected paths without changing real state. For a new design, cover success, warning, failure, confirmation, and refusal wherever the tool supports them. Preview the output at the reader’s usual width and again in a narrow window. A static transcript can suffice for a small wording change.

For a substantial new report or redesign, run a prototype of the whole report before implementation. Show it to the reader while layout decisions are open. When the client supports interactive previews, let the reader switch between representative outcomes, widths, and output modes to see what stands out first and which details repeat needlessly. Otherwise, share transcripts of the prototype.

Use the tool’s own renderer with simulated inputs where practical. Make the preview match the terminal’s typography, spacing, color, and emphasis. Keep controls outside the simulated output. When timing matters, a replay can show what the reader sees while waiting and when the first useful result appears.

Keep the sample data fixed when comparing widths, verbosity levels, or reporters. Reporters can vary the order and level of detail to suit their readers. Check that the findings, their severity, the verdict, and the command’s exit status agree across reporters.

If an affected path runs another program, choose a safe way to run it or use a stand-in. Try noisy, silent, and failing commands with command echoes both visible and hidden where supported. Check the [spacing around output](#write-the-transcript). Silence should leave no stray blank lines or empty headings.

Where possible, have a background check finish just before a terminal handoff or the first relayed byte. Can the reader tell which check the program’s output belongs to? Try again with the background check finishing midway through the output. Verify that its result waits until the handoff or relay ends and that the program’s output arrives without delay.

For live terminal output, compare the program running directly and through the tool in the same terminal. Check that color, progress, and prompts still work. Where relevant, press Ctrl-C in both runs and check what stops and what continues.

If the tool shows diagnostics only on failure, check that it withholds captured output on success and includes messages from both streams on failure. Verify the exit status and any recovery advice.

Separately, redirect the streams that carry messages in each run. For live output, compare the plain transcripts of direct runs and runs through the tool. For captured diagnostics, check that each case shows or hides the same messages as in the terminal.

Read the plain transcript in order. Find the first item that needs attention and identify the scope of any proposed change.

As the report scrolls, check that neighboring headings are short and parallel. For slow steps, check that the announcement appears at the start and live output reaches the reader as it arrives. Look for stray headings or blank lines when a section is empty.

Let concurrent checks finish out of order. Where sections can alternate, arrange for a result to appear in an earlier section after another has opened. If announcements can open sections, also try opening two before the first section gets a result. Check that each result stays together and clearly belongs to the right section. Compare the plain transcript with the live output from the same run to verify the order.

For shared columns, try a long name that first appears in a later section and one that exceeds the column width. At both window widths, check that neither shifts the other columns.

Check line breaks at both widths. If a short explanation leaves one word stranded on the next line, try wording that fits on one line. Check that commands, unbroken paths, and URLs wider than the window stay intact in the plain transcript.

For reports that offer next steps, try runs with zero, one, and several steps where possible. At both widths, can the reader still tell which command goes with each wrapped instruction?

For a new or substantially revised layout or consent flow, try the affected scenes in the reader’s terminal. Inspect both light and dark themes and select a command as if about to paste it.

If the reader’s terminal is unavailable, distinguish what you verified through transcripts or simulations from any checks that still need a reader. These may include appearance, text selection, live progress, prompts, and interruption behavior.

When a reader hesitates, ask what they thought the line meant. When they understand it but say it feels misplaced, ask what they expected to see there. The answer may reveal a pattern the design broke by accident, such as a result shifted out of alignment with its peers. A command mistaken for a heading points to a distinction the design needs wherever it offers a command. Revise the treatment and try the affected scenes again.
