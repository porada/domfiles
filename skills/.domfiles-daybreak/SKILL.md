---
name: daybreak
description: |-
    Use when the user asks whether they have Daybreak access or which Daybreak programs are available. Also use when Codex reports a Daybreak access or authentication error, including a request to sign in with a hardware security key.

metadata:
    internal: true
---

# Daybreak

Run a live check only when the user requests one or the authorized troubleshooting task covers it. If the user only wants an explanation, [give sign-in guidance](#handle-sign-in-errors) without checking the account.

## Check Access

By default, check the ChatGPT account and workspace connected to Codex on the current machine. If the task specifies a machine, account, or workspace, confirm the match from the session or delegation settings before the lookup. The result fields can’t identify the connection.

- If the current session is a matching Codex session, [check access directly](references/codex.md).
- Otherwise, [delegate the check](references/delegated-checks.md) to a matching Codex session. If you can’t establish a match, report that you couldn’t verify the requested access.

Don’t substitute CLI login status, a model catalog, a test prompt, or a standalone MCP call for the account check.

## Report Access

Require a string `status`, a valid `checkedAt` timestamp, an array of non-empty program names in `programs`, and `stale` set to `false`. The array can be empty. If the check is unavailable or the result is missing, malformed, or stale, report that you couldn’t verify current access and give the reason.

Report the check time from `checkedAt` and interpret `status` for the connected account and workspace.

- For `granted`, list the available `programs`. If the user asked about a specific program such as Daybreak Blue, say whether it’s listed.
- For `not_granted`, report that the connected account currently lacks Daybreak access in this workspace.
- For `unknown` or any other value, report that you couldn’t verify access.

## Handle Sign-In Errors

If Codex reports that the user is signed out or their session expired, suggest signing in on the affected machine. If the error explicitly requires a hardware security key, tell the user to sign in to Codex again with their physical key, even if the account check reports a grant.

A fresh `not_granted` result doesn’t identify the cause. If the user expects access, suggest checking that Codex uses the approved account, workspace, and sign-in method.

- For individual Daybreak Blue access, suggest signing in again with the physical key.
- For access through an organization, suggest asking a workspace owner or admin to confirm that Daybreak is enabled for the user.
- If the user needs to apply, point to [OpenAI’s Daybreak requirements](https://help.openai.com/en/articles/20001734-openai-daybreak-trusted-access-requirements).

Leave sign-in to the user. Once they confirm, [check again](#check-access) using the new connection if the task covers a recheck. Compare the results. A grant can’t confirm that a particular model or existing thread will accept a request. To verify recovery, suggest that the user retry the original request when it’s safe to do so.
