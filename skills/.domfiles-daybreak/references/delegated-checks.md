# Delegated Checks

Use one fresh Codex subagent on the affected machine. In T3 Code, use `delegate_task` with `target.driverKind` set to `codex`, Codex GPT Sol at its default effort, and `isolation` set to `shared`.

- For another linked machine, set `target.environmentId` to its verified T3 environment ID.
- If T3 can’t resolve the remote project uniquely, use `t3_project_list` in that environment. Set `target.projectId` to an existing project the task already covers. If only unrelated projects are available, have the coordinator ask the user which one may host the check, since the delegate can load that project’s instructions. If no project is available, report that you couldn’t verify access.
- For a specific account or workspace, set `target.providerInstanceId` to the verified Codex instance in that environment. The driver name alone doesn’t select a particular connection.

Use `agent-task-relay` to prepare a self-contained assignment.

1. Lead with what the user authorized in this task. Resolve references to earlier work so the delegate knows the request covers one read-only Daybreak access check through the existing Codex connection on the affected machine. Keep the user’s exact words separate from your explanation. If the scope is unclear, resolve it with the coordinator before delegating.
2. Identify the grant covering the request and result for the agents and providers involved. Limit the exchange to this check.
3. Include the [Codex procedure](codex.md) verbatim. Exclude file access, shell commands, web browsing, credential inspection, sign-in changes, model probes, and scans.
4. Request only the four fields as JSON or a brief reason the check couldn’t run. Omit account and workspace identifiers from the exchange.

Send the assignment without attachments or conversation history. Wait for the delegate and [interpret the result](../SKILL.md#report-access).
