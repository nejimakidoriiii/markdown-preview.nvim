" init preview key action
function! mkdp#autocmd#init() abort
  augroup MKDP_PREVIEW_SESSION
    autocmd!
    if g:mkdp_refresh_slow
      autocmd CursorHold,InsertLeave * call mkdp#rpc#preview_refresh(bufnr('%'))
      autocmd BufWrite * call mkdp#rpc#preview_refresh(str2nr(expand('<abuf>')))
    else
      autocmd CursorHold,CursorHoldI,CursorMoved,CursorMovedI * call mkdp#rpc#preview_refresh(bufnr('%'))
    endif
    if g:mkdp_auto_close
      autocmd BufHidden * call mkdp#rpc#preview_close(str2nr(expand('<abuf>')))
    endif
    autocmd BufDelete,BufWipeout * call mkdp#rpc#buffer_deleted(str2nr(expand('<abuf>')))
    autocmd VimLeave * call mkdp#rpc#stop_server()
  augroup END
endfunction

function! mkdp#autocmd#clear() abort
  augroup MKDP_PREVIEW_SESSION
    autocmd!
  augroup END
endfunction
