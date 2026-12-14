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

" Don’t save Vim state between sessions.
set viminfo=

" Enable syntax highlighting for Git editing.
syntax enable

" Use familiar shell shortcuts to move within a line.
inoremap <C-A> <C-O>^
inoremap <C-E> <End>
