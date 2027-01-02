; O atualizador abre este instalador e sai em seguida. Com o app ainda fechando, o NSIS não consegue encerrá-lo e aborta
; com "Permissões insuficientes" (visto em 31/12 na atualização ao abrir): a folga deixa o processo terminar sozinho.
!macro NSIS_HOOK_PREINSTALL
  ${If} $UpdateMode = 1
    Sleep 2000
  ${EndIf}
!macroend
