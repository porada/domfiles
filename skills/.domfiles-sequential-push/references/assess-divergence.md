# Assess Divergence

Use `sensible-commit-flow` and `dom-sensible-commit-flow` to plan, execute, and verify any rebase. Before proposing one, check the checkout and the entire affected range for replay eligibility, including preservation of protected commits and merge resolutions.

Ask whether to rebase and continue, even if the changes look compatible. Name the proposed base, the commits whose IDs would change, and any checkout changes needed first. Use a read-only comparison to explain where changes overlap, how hard conflicts may be to resolve, and what’s uncertain. Distinguish mechanical fixes from decisions about behavior. If you see no overlap, say so without promising a clean rebase.

After an approved rebase, verify each remaining batch’s changes and map its boundary to the corresponding commit in the rebased history. If a batch becomes empty, verify the agreed changes are already present before treating it as covered. Update the recorded final commit to match the verified end of the publication range. Resume [pushing and verifying each batch](sequential-push.md#push-and-verify-each-batch).
