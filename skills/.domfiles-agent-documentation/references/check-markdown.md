# Check Markdown

Use `doclint` for mechanical Markdown checks when the task permits linting. Run it after the project’s Prettier formatting step in change workflows. In read-only reviews, don’t reformat documents just to run the check.

## Run `doclint`

Run `doclint --no-ignore --max-warnings 0 -- <file-path> …` from the target repository root with explicit Markdown file paths within the authorized read scope. Use this form by default, not bare `doclint` or directory inputs. When using a project’s prescribed Markdown lint command, pass the same flags and file paths.

In editing workflows, use `doclint --fix --no-ignore --max-warnings 0 -- <file-path> …` when mechanical corrections to every selected document are authorized. Inspect the resulting diff and keep fixes within the task scope. Omit `--fix` for reviews and validation-only tasks.

Use `doclint --help` for the native argument and flag reference, which identifies the command as ESLint.

The `PATH` launcher may reconcile the domfiles dependencies even without `--fix` or when dependencies are already installed. Apply global **Prescribed acquisition** to that preparation. Under an explicit read-only restriction, establish that the complete invocation’s effects fit the restriction. If they don’t, report the validation limitation.

## Select Files

The base configuration selects `.md` and `.markdown` files. `--no-ignore` bypasses ignore rules, including exclusions for task fixtures, without changing ignore files. Inputs outside the working directory can still fall outside the configuration’s scope. For piped Markdown, use `--no-ignore --max-warnings 0 --stdin --stdin-filename <file-path>`.

Link checks may read linked Markdown or HTML documents even when they’re ignored or outside the selected files. Before running the check, verify that those reads fit the task’s authorized scope and remaining exclusions.

The shipped configuration is loaded by default, without automatic lookup of caller ESLint configuration. For project-specific checks, use `--config <config-file>` to select a trusted ESLint configuration. Where `doclint` is a project dependency, use `defineConfig` from `doclint/config` to apply the defaults before your configuration.

## Understand Coverage

The default configuration supports GitHub Flavored Markdown and YAML frontmatter and checks:

- Duplicate, empty, and unused definitions, including footnotes, and invalid or undefined reference labels. Use uppercase GitHub alert labels. Lowercase and mixed-case forms render on GitHub but remain undefined-reference errors here.
- Duplicate sibling headings, heading level increments, and multiple top-level headings.
- Empty link and image destinations, reversed link and image syntax, and URLs that look like defined reference labels.
- Fragment-only Markdown links to headings or anchors in the same document.
- Language labels on fenced code blocks, including configured canonical spellings.
- Local paths in Markdown links and images, and fragments in linked Markdown or HTML files.
- Missing alt text on Markdown images and HTML `<img>` elements, except in `README.md` files. For `<img>`, `doclint` accepts `alt=""` and skips elements with `aria-hidden="true"`.
- Missing spaces after heading markers, spaces inside emphasis markers, and table cells that exceed the header’s column count.
- Trailing heading punctuation such as periods and colons. Question marks are allowed.
- Unused disable directives and unused inline configurations, both reported as errors.

For Markdown links, `doclint` recognizes HTML targets by `id` with or without a file path. A fragment such as `#details` also matches `<a name="details">` or `<h2>Details</h2>`. For `guide.md#details`, `doclint` reports both as missing even when `guide.md` is the current file.

Manually check `href` on raw HTML links and `src` on raw HTML images, including local paths and fragments. Also verify external URLs, path capitalization, symlinked paths, renderer-specific anchors, prose conventions, list spacing, and other documentation requirements. Line number fragments aren’t range-checked. A clean result establishes only the configured checks, not that every link is correct.

## Check Changed References

When linking to source code that can change, prefer a file link and name the relevant identifier. Line numbers can shift after unrelated edits. Use a line anchor when the exact location helps the reader, and verify that it points to the intended code.

For in-scope heading changes or content moves, search for inbound references and include affected referencing documents in validation. Separately recheck containing-document references, directional references, and terms defined only at the original location. In change workflows, repair affected references and apply the destination’s policies in the same change.

## Interpret Results

Default clean output is silent. Ignored-file warnings mean those inputs weren’t checked. `--max-warnings 0` makes warnings fail validation. Use `--format json` for per-file results, distinguishing ignored-file warnings from lint results.

| Exit Status | Meaning                                                    |
| ----------- | ---------------------------------------------------------- |
| `0`         | No lint errors within the warning limit, or help displayed |
| `1`         | Lint errors or an exceeded warning limit                   |
| `2`         | Invocation, configuration, or execution error              |

Empty or entirely ignored directory inputs can exit with status `2`. A missing input path also exits with status `2` and stops reporting unless `--no-error-on-unmatched-pattern` is explicitly requested.
