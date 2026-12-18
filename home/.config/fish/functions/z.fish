# Changes to `~/Projects` with no arguments. Matches the names of directories
# directly under `~/Projects` or listed by absolute path in `z_extra_dirs`.
function z --description 'Jump to a project by full or partial name'
    if not set --query argv[1]
        cd -- "$DOMFILES_PROJECTS_DIR"
        return $status
    end
    if set --query argv[2]; or test -z "$argv[1]"
        __domfiles_z_error '`z` accepts one non-empty project name or no arguments'
        return 2
    end

    set --local pattern "(*UCP)$(string escape --style=regex -- "$argv[1]")"
    set --local exact
    set --local matches
    for directory in $DOMFILES_PROJECTS_DIR/* $DOMFILES_PROJECTS_DIR/.* $z_extra_dirs
        string match --quiet -- '/*' "$directory"; or continue
        path is --type dir -- "$directory"; or continue
        while string match --quiet -- '/*/' "$directory"
            set directory (string split --right --max 1 -- / "$directory")[1]
        end
        contains -- "$directory" $exact $matches; and continue

        set --local name (path basename --null-out -- "$directory" | string split0)
        if test "$name" = "$argv[1]"
            set --append exact "$directory"
        else if string match --quiet --ignore-case --regex -- "$pattern" "$name"
            set --append matches "$directory"
        end
    end

    set --query exact[1]; and set matches $exact
    if not set --query matches[1]
        __domfiles_z_error "No project matches `$argv[1]`"
        return 1
    end

    if not set --query matches[2]
        cd -- "$matches[1]"
    else if isatty stdin; and not command test -t 1
        # Keep the list and prompt together on the input terminal.
        set --local terminal (command tty)
        or return 1
        __domfiles_z_pick "$terminal" $matches >"$terminal"
    else
        __domfiles_z_pick '' $matches
    end
end

# Returns success if `z` can style output on file descriptor `$argv[1]`.
function __domfiles_z_can_style
    if test -n "$NO_COLOR"; or test -z "$TERM"; or test "$TERM" = dumb
        return 1
    end
    command test -t "$argv[1]"; or return 1
    command --query tput; or return 1
    printf '%s\n' bold dim rev 'setaf 1' sgr0 | command tput -S >/dev/null 2>&1
end

# Prints a `z` error on stderr.
function __domfiles_z_error
    set --local style ''
    __domfiles_z_can_style 2; and set style '1;31'
    __domfiles_print_styled "$style" '× %s\n' -- "$argv[1]" >&2
end

# Prints one label per line, abbreviating `$HOME` to `~` and escaping control
# characters and backslashes.
function __domfiles_z_labels
    for label in $argv
        if test -n "$HOME"; and string match --quiet -- '/*' "$label"
            if test "$label" = "$HOME"
                printf '~\n'
                continue
            end
            set --local parts (string split --max 1 -- "$HOME/" "$label")
            if set --query parts[2]; and test -z "$parts[1]"
                printf '~/'
                set label "$parts[2]"
            end
        end
        if string match --quiet --regex -- '[[:cntrl:]\\\\]' "$label"
            string escape --no-quoted -- "$label"
        else
            printf '%s\n' "$label"
        end
    end
end

# Lists matches and changes to the selected directory. If `z` has a terminal on
# stdin but not on stdout, pass that terminal’s path and redirect the picker’s
# stdout there. Otherwise, pass `''`.
function __domfiles_z_pick --argument-names terminal
    set --erase argv[1]
    set --local total (count $argv)
    set --local digits (string length -- $total)
    set --local numbers (seq $total)
    set --local names (__domfiles_z_labels (path basename -- $argv))
    set --local parents (__domfiles_z_labels (path dirname -- $argv))
    set --local roots (path sort --unique -- $parents)

    set --local badge 'z ·'
    set --local bold ''
    set --local dim ''
    set --local reset ''
    if __domfiles_z_can_style 1
        set bold (set_color --bold)
        set dim (set_color --dim)
        set reset (set_color --reset)
        set badge (set_color --bold --reverse)' z '"$reset"
    end

    printf '\n%s%*s%d matches' "$badge" $digits '' $total
    set --local gap '  '
    if not set --query roots[2]
        printf '%s in %s%s' "$dim" "$parents[1]" "$reset"
    else if string match --quiet --regex -- '^[1-9][0-9]{0,4}$' "$COLUMNS"
        # The five-digit limit keeps widths within Fish’s numeric range. If any
        # row would wrap, put each parent below its project.
        set --local indent (math $digits + 3)
        set --local padded (string pad --right -- $names)
        set --local width (string length --visible -- "$padded[1]")
        set --local available (math $COLUMNS - $indent - $width - 2)
        for parent_width in (string length --visible -- $parents)
            if test $parent_width -gt $available
                set gap "$(printf '\n%*s' $indent '')"
                set padded $names
                break
            end
        end
        set names $padded
    else
        set names (string pad --right -- $names)
    end
    printf '\n\n'
    for number in $numbers
        printf ' %s%*d%s  %s' "$dim" $digits $number "$reset" "$names[$number]"
        if set --query roots[2]
            printf '%s%s%s%s' "$gap" "$dim" "$parents[$number]" "$reset"
        end
        printf '\n'
    end

    set --local choice
    if not isatty stdin
        read choice
    else
        set --local hint "1–$total"
        set --local options
        if test $total -lt 10
            set options --nchars 1
        else
            set hint "$hint + Return"
        end
        printf '\n%sWhich project?%s\n' "$bold" "$reset"
        set hint "$dim$hint › $reset"

        # Fish draws the prompt on its original stdout, even inside a redirected
        # function. Reuse its line editor whenever possible.
        if test -z "$terminal"; or test /dev/fd/1 -ef "$terminal"
            read $options --prompt-str "$hint" choice
        else
            # Send the prompt to the input terminal and use file descriptor 3 to
            # capture only the selection.
            set --local reader (status fish-path)
            set --local mode

            # Check for a controlling terminal without consuming input. If one
            # exists, use interactive Fish so `Ctrl-C` cancels only the picker.
            if command dd if=/dev/tty count=0 2>/dev/null
                set mode --interactive
            end
            set choice ($reader --no-config $mode --command '
                read --prompt-str "$argv[1]" $argv[2..] answer
                and printf "%s\\n" "$answer" >&3
            ' -- "$hint" $options 3>&1 >"$terminal")
        end
    end
    or return 1
    if not contains -- "$choice" $numbers
        isatty stdin; and printf '\n' >&2
        __domfiles_z_error "Expected a number from 1 to $total"
        return 1
    end

    cd -- "$argv[$choice]"
end
