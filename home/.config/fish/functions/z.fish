# Changes to `~/Projects` with no arguments. Matches the names of directories
# directly under `~/Projects` or listed by absolute path in `z_extra_dirs`.
function z --description 'Jump to a project by full or partial name'
    if not set --query argv[1]
        cd -- "$DOMFILES_PROJECTS_DIR"
        return $status
    end
    if set --query argv[2]; or test -z "$argv[1]"
        __domfiles_print_error '`z` accepts one non-empty project name or no arguments'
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
        __domfiles_print_error "No project matches `$argv[1]`"
        return 1
    end

    set --local choice 1
    if set --query matches[2]
        set --local numbers
        for directory in $matches
            set --append numbers (math (count $numbers) + 1)
            printf '  %d. %s\n' $numbers[-1] "$directory"
        end
        read --prompt-str 'Choose a project: ' choice
        or return 1
        if not contains -- "$choice" $numbers
            __domfiles_print_error 'Choose a number from the list'
            return 1
        end
    end

    cd -- "$matches[$choice]"
end
