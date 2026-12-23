set --global fish_color_autosuggestion --dim
set --global fish_color_command green --bold
set --global fish_color_comment white
set --global fish_color_cwd brblack --bold
set --global fish_color_end brblack
set --global fish_color_escape cyan
set --global fish_color_operator brblack
set --global fish_color_param normal
set --global fish_color_quote yellow --bold
set --global fish_color_redirection blue --bold
set --global fish_color_search_match --reverse
set --global fish_color_selection --reverse
set --global fish_color_user --bold --dim
set --global fish_pager_color_completion green
set --global fish_pager_color_description normal
set --global fish_pager_color_prefix cyan --underline
set --global fish_pager_color_progress --reverse
set --global fish_pager_color_selected_background --background=white

# Adjust T3 Code’s terminal colors for One Dark.
if test "$TERM_PROGRAM" = t3code; and isatty stdout
    # Restores the palette after resets and keeps it in the recent output that
    # T3 Code replays when a client connects.
    function __domfiles_set_t3_palette --on-event fish_prompt
        printf '\e]4;%d;#%s\a' \
            0 000000 1 cd3131 2 0dbc79 3 e5e510 4 2472c8 5 bc3fbc 6 11a8cd 7 e5e5e5 \
            8 8e96a4 9 f14c4c 10 23d18b 11 f5f543 12 3b8eea 13 d670d6 14 29b8db 15 e5e5e5
        printf '\e]10;#abb2bf\a'
    end
end
