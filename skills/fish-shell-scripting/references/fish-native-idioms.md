# Fish-Native Idioms

## Variable Scope and State

Fish treats scope and exportedness as separate properties. Use `set` to create, update, export, scope, query, and erase variables. Don’t write bare assignments except for the supported single-command `<name>=<value> <command>` override when that exact lifetime is intended.

- Explicitly scope the assignment that introduces important state. After that declaration, an unscoped `set` may intentionally update the narrowest existing variable.
- Use `set --local` for a value confined to the current block and `set --function` for one needed across blocks in the current function.
- Use `set --global` for session state shared by functions in the current Fish process.
- Use `set --universal` only when state must persist across sessions and synchronize between Fish processes.
- Add `--export` only when child processes require the value. Uppercase names conventionally identify exported variables.

Choose the narrowest check that establishes the required property, from definition through content:

| Required Property           | Check                               |
| --------------------------- | ----------------------------------- |
| Variable is defined         | `set --query <name>`                |
| At least one element exists | `set --query <name>[1]`             |
| Exact element count         | `test $(count $<name>) -eq <count>` |
| Joined content is non-empty | `test -n "$<name>"`                 |

An undefined variable, a defined empty list, and a list containing one empty string are different states. Don’t pass an unquoted, potentially empty list as the only input to a `string` or `path` command whose own standard input is piped or redirected. If the list expands to zero arguments, the command reads that input instead. A function or block that receives piped input doesn’t hand it to such a command, so a call without its own redirection needs no guard. Use `set --erase <name>` to remove a variable or list element. `set -e` is shorthand for erase, not POSIX-style error handling.

Treat special read-only variables such as `$status` as immutable. Don’t assign or erase them with `set` or target them with a single-command override.

When Fish code owns the representation of stored boolean state and neither an applicable policy nor the user selects another form, use the literal values `true` and `false`. Initialize the variable before use, compare it explicitly with `=`, and don’t encode owned boolean state through unset or empty values or `0` and `1`.

By default, a called Fish function can’t read its caller’s unexported local variables. Exported locals remain visible, and `--no-scope-shadowing` lets a function access variables in its calling scope.

When inheriting the caller’s scope isn’t part of the function’s contract, use a single-command override such as `<name>=<value> <function-name>` for a temporary value. Fish exports the override for the invocation, so the called function, nested functions, and external commands it starts can read it. Fish applies the override before expanding the rest of the command line. `env` isn’t equivalent because it can invoke only external commands.

## Runtime State

Capture `$status` as the first command in any function whose behavior depends on the preceding command, especially prompt and event functions. Avoid mutable global state when a local or function-scoped value is sufficient, and remember that a global variable can shadow a universal variable of the same name.

Never define a user function whose name begins with `__fish_`, because it can shadow one of Fish’s internal helpers. Don’t modify other undocumented Fish internals. Call or configure an existing `__fish_*` interface only when official Fish documentation exposes it for that use.

## Argument Lists

Every Fish variable is a one-dimensional list. Keep ordinary command arguments in that representation from construction through execution. Store one logical argument per element, then expand the list unquoted when the receiving command should get those elements separately.

Use `$argv` for positional arguments and whole-list forwarding. Use `count` instead of `$#`, and don’t use `$1`, `$@`, `$*`, or arrays from another shell.

A command and its fixed arguments use the same representation:

```fish
set --local editor emacs --no-window-system
$editor README.md
```

Don’t route ordinary arguments through `eval`. Use it only when generated Fish syntax, such as a pipeline or compound construct, must be parsed again. Use 1-based indices and slices such as `$items[1]`, `$items[2..-1]`, and `$items[-1]`. Don’t rely on `$IFS` for ordinary variable expansion because Fish performs no post-expansion word splitting.

When a verified command interface supports it, place `--` after fixed options and before externally supplied positional arguments.

## Expansion Cardinality

Decide how many arguments an expansion may produce before combining it with other text.

Use quotes for Fish semantics rather than visual consistency. Leave literal tokens unquoted when Fish parses them identically. Use single quotes for literal text that must remain unexpanded. Use double quotes when interpolation must remain one argument. Don’t require or restore quotes that `fish_indent` removes without changing semantics.

Quote an expansion when the receiving command must get exactly one argument. A double-quoted empty or undefined variable becomes one empty argument. A quoted multi-element list joins with spaces, while a quoted path variable joins with colons.

Adjacent list expansions form a Cartesian product. Attached text combines with every element, while an empty unquoted list can remove the entire token. For pairwise operations, require equal list lengths and index both lists explicitly because adjacent expansions don’t zip lists.

Before attaching text to a sensitive value, establish the required element count and content. For example, require one non-empty root before constructing a path:

```fish
test $(count $root) -eq 1
or return 2
test -n "$root"
or return 2

set --local target "$root/cache"
```

## Command Conditions

Put a command directly after `if` or `while`, and invert its status with `not`. Prefer a structured block over a long `and` or `or` chain, and close every block with `end`. Use `test` for scalar checks, `string` for string checks, `path` for filesystem checks, `contains` for membership, and `type` for command resolution. Write explicit checks such as `test -n "$value"` rather than the ambiguous one-argument `test "$value"` form.

Use `switch` for pattern-based branches. Fish executes the first matching `case` and has no fallthrough.

Recognize `&&`, `||`, `!`, and `$()` as valid Fish syntax during review. For an equivalent two-command status dependency in new or materially rewritten code, write `<command>; and <next-command>` or `<command>; or <fallback>` instead of `&&` or `||`, and use `not` instead of `!`. Preserve semantics and precedence rather than replacing symbolic forms mechanically.

## Output and Failure Contracts

Fish has no direct equivalent of `set -euo pipefail`. Don’t add that option sequence or invent a blanket strict mode.

Use `return` from a function and `exit` from a script. Preserve a failing status deliberately instead of allowing a logging or cleanup command to overwrite it. Treat standard output as returned data and standard error as diagnostics unless the receiving interface defines another contract. An `argparse` validator is an exception because it writes its diagnostic fragment to standard output for `argparse` to consume.

Prefer bare `return` and `exit` when they preserve the intended exit status. Use `return 0` or `exit 0` only when explicitly converting a potentially unsuccessful status to success. Matching a `switch` case alone doesn’t establish a successful prior status.

Capture one command substitution’s output and status together when both matter:

```fish
set --local output $(command tool $argv)
or return
```

Assignment-mode `set` preserves the status of its final command substitution. Copy that status immediately when logging, cleanup, or another command must run before returning it.

Check [command substitution redirections](text-and-record-boundaries.md#command-substitution-redirections) when enclosing redirections must cover producer diagnostics.

Put a required command directly in `if` or `while`, or use `<command>; or return` when failure should end the current function. Handle optional failure at the operation that permits it instead of suppressing a broad region of code. A failing command doesn’t stop a Fish function, so add `or true` only where that status would otherwise become the function’s result or reach a later status check.

Inspect `$pipestatus` only when individual pipeline stages matter. Don’t reinterpret every non-zero upstream status as whole-pipeline failure.

After a pipeline, `$status` is the pipeline result. It normally comes from the final foreground process and then reflects any `not` or `!` negation. `$pipestatus` contains one unnegated status per pipeline process. Inspect or copy these values immediately.

Fish deliberately has no `pipefail` mode because a downstream command can close its input pipe before an upstream process finishes writing. The upstream process may then report `SIGPIPE` even though the pipeline is working as intended.

## Paths

By default, Fish treats variables whose names end in `PATH` or `_DIRS` as path variables. Both suffixes are case-sensitive. Fish splits assigned values on colons, even inside quotes, and joins the elements with colons when you quote or export the variable. Use `set --unpath` when an element must contain a literal colon.

Derive script-relative paths from `status filename` or `status dirname` and `path` operations rather than the caller’s working directory.

## Globs

Use `*` for one path segment and `**` when recursive descent is intended. Don’t introduce `?` globs because current Fish treats `?` as an ordinary character by default.

Expect an ordinary unmatched glob to stop the command with a non-zero status. An unmatched glob expands to zero arguments when it is an argument to `set`, `path`, `count`, or `for`, or when it appears in the value of a single-command variable override. The override doesn’t exempt other globs in the same command.

Quote a wildcard that the called program or remote system must interpret. Don’t store a wildcard in a variable and expect Fish to expand it later because Fish doesn’t glob expanded variables again.

## Redirections

Use `2>` for standard error. Use `&>` or explicit descriptor redirections only when combining output streams is intentional. Preserve their order because Fish evaluates redirections from left to right after establishing a pipe.

## Processes

Prefer a pipe when a consumer accepts standard input. Use `$(<producer> | psub)` only when the consumer requires a filename. Use `begin … end` to group commands for redirection or scope. It doesn’t create a subprocess. Use an explicit `fish --command '<code>'` only when process isolation is required. Replace heredocs with a pipe, `printf`, or a quoted multi-line string according to the receiving command’s interface.

## Official Sources

Fish’s overall design is documented in the official [design principles](https://fishshell.com/docs/current/design.html). Expansion and state behavior are documented in the [Fish language](https://fishshell.com/docs/current/language.html) and [`set` reference](https://fishshell.com/docs/current/cmds/set.html). Generated Fish syntax is covered by the [`eval` reference](https://fishshell.com/docs/current/cmds/eval.html).
