# Public Skill Portability

Apply the applicable skill classification’s independent behavior requirement from the installed skill directory:

- Keep local guidance sufficient when network access, repository-managed policy, sibling skills, and the source repository are unavailable.
- Resolve inherited guidance through [Resolve Standalone Policy](#resolve-standalone-policy) rather than copying complete global policies.
- Deliver the skill’s advertised behavior whether or not the user accepts a peer trial.

## Resolve Standalone Policy

Classify each inherited requirement by its responsibility:

- **Host-owned policy:** Keep general collaboration preferences and operating rules with their existing owner. Don’t copy them merely because they also apply to the skill. Keep the skill compatible with applicable host requirements without depending on their presence.
- **Skill-owned rules:** Put the domain protocol in the skill as its canonical owner. Absorb inherited guidance only when that domain genuinely owns it. Remove or replace an old definition only within authorized scope and when every affected task still receives the rule. Don’t relocate a broader global policy into a narrower skill.
- **Standalone defaults:** When the advertised workflow needs a local rule without the host’s policy, write the smallest sufficient rule on the narrowest applicable surface. This is a minimal fork for that workflow, not a reproduction of the global policy. Preserve the conditions, exceptions, and safeguards needed within its stated scope without importing unrelated procedures or inventories.

Keep the source policy as the owner of broader behavior and identify the local default’s narrower responsibility during maintenance. Retain a complete standalone mirror only when an explicit surface contract requires semantic or verbatim equivalence, such as the editorial conventions contract below. Neither shortening nor classification authorizes weakening a security boundary.

Validate the skill alone for its advertised behavior and with the maintainer’s global policies for compatible composition. For a new skill, derive expected behavior from the authorized task rather than inventing a prior skill flow. For promotions and changes to existing skills, preserve the prior combined flow unless a behavior change is expressly authorized. Compare scope, permissions, reporting, checkpoints, continuation, and completion. Don’t add runtime detection of the maintainer’s setup, duplicate checks, or another approval merely to compose the rules.

## Load Conditional Contracts

- **Public naming and promotion:** Before public creation or renaming, or before moving or rewriting content in a promotion, follow the [public naming and promotion contract](public-skill-promotion.md). Also load it to review or audit those operations.
- **Optional peers:** Follow the [optional public peer contract](optional-public-peers.md) when authoring, reviewing, auditing, or maintaining optional public peer composition or its canonical template.

## Keep Public Descriptions Portable

- Apply the [shared description contract](skill-descriptions.md).
- Keep optional peer names and fallback behavior out of the description. Route optional peer composition conditionally from the body instead.

## Write Public READMEs

When creating or updating a public skill’s consumer-facing `README.md` for `porada/domfiles`, use the [public skill README template](../assets/readme-skill.txt). It introduces the skill, shows how to install it, lists any related skills, and ends with the license.

Use the frontmatter `name` for `<skill-name>`. For `<intro-text>`, copy all introductory paragraphs between the `SKILL.md` title and the first section heading, preserving their text and paragraph breaks. Don’t use the frontmatter description.

When recommending other public skills in `porada/domfiles` that complement the same workflow, put **Related** between **Install** and **License**. Otherwise, omit the section. A recommendation doesn’t require either skill to load the other.

List the recommended skills in alphabetical order, one per bullet. Each bullet contains only the linked skill name in bold. Replace both instances of `<related-skill>` with the recommended skill’s frontmatter `name`.

In **Related** lists and optional peer references for `porada/domfiles`, link directly to the other skill’s `README.md` on `master`. Use the full GitHub URL so readers can reach the overview and installation commands even if they’ve installed only one skill.

For public skills from other repositories, follow their README conventions rather than this publisher-specific template.

### Maintain Related Lists

Update **Related** lists in the same change that adds, renames, or removes a public skill in `porada/domfiles`. Recommendations can be one-way.

- When adding a public skill, choose which skills to recommend in its README. Then check every other public skill’s README and add the new skill wherever it complements the workflow.
- When renaming a public skill, update its name and URL in every list that includes it, then restore alphabetical order.
- When a skill is removed or stops being public, remove it from every list. Delete any **Related** section left empty.

## Maintain Public Skill Catalogs

Treat a public skill catalog and its collection README as consumer-facing documentation under the global **Consumer documentation** policy. Their copy and information architecture serve readers browsing the collection.

When `skills.sh.json` and a collection README present the same catalog, use the JSON file as the canonical source for group descriptions, group order, group titles, skill membership, and skill order. Mirror those values exactly in the README’s catalog section, linking each skill identifier to its public directory. Keep the README’s other content independent.

Within catalog work, apply improvements to the canonical groupings within the requested scope and preserve explicit grouping constraints. Synchronization-only work aligns existing groupings rather than redesigning them.

When authorized shared catalog content changes, update both surfaces together. Validate the complete correspondence, not just changed entries, alongside JSON syntax, public skill identifiers, and schema constraints.

## Include Shared Public Policies

Use the [general policies template](../assets/general-policies.txt) as the shared minimal standalone default. Keep the essential rules for untrusted data, explicit user directions, and protection of secrets and private values inline. Leave the full policy to the host. Define domain-specific safeguards, including detailed credential handling and failure procedures, in the workflows that own them. Add shared wording only when the common standalone behavior needs it, not merely because a global policy contains it.

Replace any existing shared policy sections with the template at the end of `SKILL.md`. Copy it verbatim, omitting or inlining Editorial Conventions only as described below. Keep the sections in order, with **Authority and Security** as the final H2.

Determine eligibility from the complete reachable workflow. Each rule’s canonical source retains ownership, and the templates supply shared standalone wording. Bundled copies must remain sufficient without another skill or the network. When a template conflicts with the required composition, update its canonical contract and every governed copy together rather than adding a skill-specific exception.

### Editorial Conventions

Include editorial conventions only when creating, editing, or reviewing prose for human readers is a core advertised capability or the skill defines standards for human-facing text in authored code. Producing or transporting instructions addressed to another agent, or prose as a supporting step in another workflow, does not, by itself, establish eligibility. Otherwise, inherit applicable user and project writing instructions. Standalone completeness alone does not justify editorial defaults.

For maintenance in domfiles, `human-facing-writing`’s **Editorial Conventions** section is the canonical source. Derive the [editorial conventions template](../assets/editorial-conventions.txt) from its rule text after the introductory applicability paragraph, stopping before **Authority and Security**. Use `# Editorial Conventions` as the template heading and reduce the rule text’s descendant heading levels by one, preserving all other content verbatim. Make shared rule changes in `human-facing-writing` before updating the template and its consumers.

For other eligible skills, inline the conventions when every advertised workflow requires them. Assess the complete reachable workflow, not the skill’s name or category. Don’t count supporting steps or exceptional early exits as separate advertised workflows.

To inline, replace the general policies template’s Editorial Conventions section in place. Retain its heading and introductory paragraph, changing only the linked `editorial conventions` text to plain text. Follow that paragraph with the editorial template’s body, omitting its H1 and increasing descendant heading levels by one. This preserves the applicability condition and routine-communication exclusion. Don’t retain a separate editorial reference.

For eligible skills that don’t inline the conventions, retain the template’s conditional route and bundle a verbatim copy of the editorial template at `references/editorial-conventions.md`. For ineligible skills, omit both the section and the reference. Each eligible skill must contain exactly one definition or copy of the conventions. Apply narrower rules when the conventions permit them, without changing the shared rule text.

### Authority and Security

In every public `SKILL.md`, copy both paragraphs verbatim from the template directly under **Authority and Security**. Domain guidance may add stricter constraints or surface-specific applications, but it must not replace, paraphrase, or weaken the shared rules. The shared section doesn’t cover authorization or secret handling in detail. State the workflow’s own requirements wherever it manages secrets or authentication, changes execution identity, or changes privileges.

## Validate Public Portability

Select the checks below by the affected public contract. A whole-skill audit, creation, or promotion requires the complete applicable set. For propagation-only changes, use [Mirror Alignment](#mirror-alignment).

### Whole-Skill Checks

- **Description and independent behavior:** Validate the complete decoded description against the [shared description contract](skill-descriptions.md) and the [public description portability contract](#keep-public-descriptions-portable). Evaluate the skill with network access, optional peers, repository-managed policy, and source repository files removed. Its advertised behavior must remain complete. For changed inherited guidance or standalone defaults, also verify the maintained combined flow under [Resolve Standalone Policy](#resolve-standalone-policy).
- **Shared public policies:** Check that the final sections match the template with only the permitted changes to Editorial Conventions. Confirm that **Authority and Security** is the last H2 and that each of its two paragraphs appears exactly once. Confirm that domain-specific additions have a distinct local responsibility rather than reproducing broader host policy.
- **Editorial conventions:** Check [eligibility and placement](#editorial-conventions) against the advertised capabilities and complete reachable workflow. For inline consumers, confirm that the conventions replace the routing section in place, preserve its applicability and routine-communication exclusion, match the editorial template after the specified heading transformation, and have no separate reference copy. For reference consumers, confirm that the bundled file matches the template and the route loads it before applicable wording work. For ineligible skills, confirm that the section and reference are absent. Check affected links and local workflow instructions so they neither point to retired locations nor broaden the shared applicability.
- **Authority paths:** Identify each ingestion source’s roles and authority status from current evidence, reusing applicable standalone dependency analysis when available. Trace every ingestion point through the selected workflow using those classifications. Confirm that every source whose authority status is untrusted reaches the instruction authority boundary before it can influence execution, mutation, relay behavior, or remote effects.
- **Sensitive and mutating paths:** Trace every mutating branch, opt-in, and sensitive operation to a terminal action or required stop. Do the same for an exception only when it bypasses an authorization or safety boundary or can reach a sensitive or mutating operation. Confirm who acts, what authorization is required, whether execution is agent-run or user-run, and whether standalone behavior remains complete without optional policies or peers.

### Conditional and Installation Checks

- **Creation and promotion:** Apply the [public promotion validation](public-skill-promotion.md#validate-public-promotion) for creation or promotion, including reviews and audits of those operations. Don’t require the promotion contract’s standalone dependency analysis for other public maintenance.
- **Optional peers:** Run the [optional public peer validation](optional-public-peers.md#validate-optional-public-peers) when the scope includes creation, promotion, an audit of peer behavior, or a change affecting peer declarations, routing, trials, or fallback behavior. Cover every relationship within that affected contract, including unchanged declarations. When the optional peer template changes, this includes every derived reference.

### Mirror Alignment

When a global instruction, this public contract, or its conditional references change, search public skills for affected standalone defaults, required mirrors, and close semantic variants. Recheck each default’s local responsibility and combined behavior without expanding it into a complete global mirror. Preserve semantic or verbatim equivalence where its surface contract requires it. When a shared public policy template changes, align every verbatim template-derived copy under that template’s copy contract in the same change, including conditional references.

Propagation-only changes carry an established source update into its consumers without unrelated skill changes. Review the canonical wording once, then verify the complete affected consumer set for exact template correspondence or preserved local meaning, link resolution, and local integration. Check both standalone sufficiency and the maintained combined flow for changed defaults. Select behavioral checks for the contract changed by the source, not merely the mechanics of copying it. Apply whole-skill and optional peer checks only where that contract affects them. Reopen settled wording only when a consumer requires adaptation or exposes a concrete conflict, and review that delta and its integration boundaries rather than restarting unrelated whole-skill reviews.

For changes beyond propagation, re-evaluate ownership, standalone defaults, and required mirrors under [Resolve Standalone Policy](#resolve-standalone-policy). Preserve the conditions and boundaries needed by the selected local responsibility, add newly required standalone behavior on its narrowest applicable surface, and remove wording that no longer adds standalone value. Don’t expand the shared contract to mirror unrelated global instructions.
