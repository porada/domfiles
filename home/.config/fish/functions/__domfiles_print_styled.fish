# Prints the remaining text with format `$argv[2]` and shortens `$HOME` to `~`.
# Applies style `$argv[1]` on terminals. `--inline` strips any final `\n` from
# the format and appends a space.
function __domfiles_print_styled
    if not set --query argv[1]
        return
    end

    if not set --query argv[2]
        __domfiles_print_error '`__domfiles_print_styled` requires a style and format'
        return 1
    end

    set --local style $argv[1]
    set --local format $argv[2]
    set --erase argv[1..2]

    if set --query argv[1]; and test "$argv[1]" = --inline
        set format "$(string replace --regex -- '(?:\\\\n)?\\z' ' ' "$format")"
        set --erase argv[1]
    end

    if set --query argv[1]; and test "$argv[1]" = --
        set --erase argv[1]
    end

    if test -z "$format"
        return
    end

    set --local text "$argv"

    # Shorten `$HOME` only as a whole path or leading directory.
    if test -n "$HOME"
        set --local boundary '[\s`\'"():,;=]'
        set --local home (string escape --style regex -- "$HOME")

        set text (
            string replace --all --regex -- \
                '(?<=^|'$boundary')'$home'(?=$|/|'$boundary')' '~' "$text" |
                string collect --allow-empty --no-trim-newlines
        )

        # Remove the output newline without trimming the input’s newlines.
        set text (string split --right --max 1 --fields 1 \n -- "$text")
    end

    # Run `test` externally to follow function-local redirections.
    if not command test -t 1
        set style ''
    end

    if test -n "$style"
        printf '\033[%sm' "$style"
        or return
    end

    printf "$format" "$text"
    or return

    if test -n "$style"
        printf '\033[0m'
    end
end
