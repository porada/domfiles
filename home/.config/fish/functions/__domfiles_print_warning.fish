# Prints the given text as a warning. Accepts `--inline`.
function __domfiles_print_warning
    __domfiles_print_styled 1 '▴ %s\n' $argv
end
