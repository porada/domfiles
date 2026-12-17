# Wait for sync to remove the old startup file. Roll out the new z function only
# after every machine has started Fish without the plugin.
set --local plugin (status dirname)/conf.d/z.fish
if test -f "$plugin"; and command grep -q '^function __z_on_variable_pwd ' "$plugin"
    return
end

if set --query --universal Z_DATA; or set --query --universal ZO_CMD
    set --local data_home "$HOME/.local/share"
    if string match --quiet -- '/*' "$XDG_DATA_HOME"
        set data_home "$XDG_DATA_HOME"
    end

    # Leave custom databases, links and files with unrelated records alone.
    set --local data "$data_home/z/data"
    if test "$Z_DATA" = "$data"; and test -f "$data"
        set --local parent "$data"
        while test "$parent" != "$HOME"; and test "$parent" != /; and not test -L "$parent"
            set parent (path dirname --null-out -- "$parent" | string split0)
        end
        if not test -L "$parent"; and command awk 'length && !/^\/.*[|][0-9]+([.][0-9]+)?[|][0-9]+$/ { exit 1 }' "$data"
            command rm -f -- "$data"; or return 1
            command rmdir -- "$data_home/z" 2>/dev/null
        end
    end

    set --erase --universal Z_CMD Z_DATA Z_DATA_DIR Z_EXCLUDE ZO_CMD
end

set --erase --universal _fisher_jethrokuan_2F_z_files
set --local plugins $_fisher_plugins
if contains -- jethrokuan/z $plugins
    set --universal _fisher_plugins (string match --invert -- jethrokuan/z $plugins)
end
if not set --query _fisher_plugins[1]
    set --erase --universal _fisher_plugins _fisher_upgraded_to_4_4
end
