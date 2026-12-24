test "$TERM_PROGRAM" = t3code
or return 0

isatty stdout
or return 0

# Sets T3 Code’s terminal colors for One Dark and black backgrounds. Reapplying
# the palette at each prompt restores it after resets and keeps it in the recent
# output that T3 Code replays when a client connects.
function __domfiles_set_t3_palette --on-event fish_prompt
    printf '\e]4;%d;#%s\a' \
        0 000000 1 cd3131 2 0dbc79 3 e5e510 4 2472c8 5 bc3fbc 6 11a8cd 7 e5e5e5 \
        8 8e96a4 9 f14c4c 10 23d18b 11 f5f543 12 3b8eea 13 d670d6 14 29b8db 15 e5e5e5
    printf '\e]10;#abb2bf\a'
end
