" Wrap long lines at word boundaries without changing the text.
set linebreak

" Use a single space when joining sentences.
set nojoinspaces

" Ignore Vim settings embedded in files.
set nomodeline

" Disable swap files and temporary write backups.
set noswapfile
set nowritebackup

" Hide the introductory message.
set shortmess+=I

" Enable spell checking.
set spell
set spelllang=en_us

" Keep the timeout for terminal key sequences short.
set ttimeoutlen=50

" Don’t save Vim state between sessions.
set viminfo=

" Enable syntax highlighting for Git editing.
syntax enable

" Move backward or forward one word at a time.
inoremap <A-Left> <C-Left>
inoremap <A-Right> <C-Right>

" Jump to the start of the text or the end of the line.
inoremap <C-A> <C-O>^
inoremap <C-E> <End>

" Accept alternate key sequences from some terminals.
execute "set <C-Left>=\<Esc>b"
execute "set <C-Right>=\<Esc>f"
