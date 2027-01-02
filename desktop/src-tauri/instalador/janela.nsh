; Instalador de uma janela só (item 61): marca, barra e uma frase, sem nenhum clique. Incluído pelo modelo.nsi.
; Medidas em pixels de 96 DPI, tiradas do desenho aprovado: área de 560 x 331 sob a barra de título.

Var SemCliques       ; 1 = aberto à mão (sem /P, /S nem /UPDATE): instala e abre o aplicativo
Var JaInstalado      ; 1 = esta versão ou uma mais nova já está instalada
Var SoAbrir          ; 1 = a instalada é mais nova: não instala por cima, só abre
Var JanelaPronta
Var EsperaDaJanela
Var DpiDaJanela
Var BarraDaJanela
Var FraseDaJanela
Var FonteDaFrase

; Fim do .onInit (depende de $INSTDIR e do registro já configurados).
Function PrepararSemCliques
  ${If} ${Silent}
  ${OrIf} $PassiveMode = 1
    Return
  ${EndIf}
  ; O modo passivo do modelo já pula as páginas e a pergunta de "aplicativo aberto".
  StrCpy $PassiveMode 1
  StrCpy $SemCliques 1
  ReadRegStr $ExistingVersion SHCTX "${UNINSTKEY}" "DisplayVersion"
  ${If} $ExistingVersion != ""
  ${AndIf} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
    nsis_tauri_utils::SemverCompare "${VERSION}" $ExistingVersion
    Pop $VersionCompareResult
    ${If} $VersionCompareResult <> 1
      StrCpy $JaInstalado 1
    ${EndIf}
    ; Um instalador antigo não volta a versão: o banco local pode já estar no formato novo.
    ${If} $VersionCompareResult = -1
      StrCpy $SoAbrir 1
    ${EndIf}
  ${EndIf}
FunctionEnd

; A janela é pintada pela linha de execução da interface enquanto a instalação corre em outra, e as duas dividem os
; registradores $0 a $9: a instalação espera a pintura terminar (no máximo 5 s).
Section "-EsperarJanela"
  ${IfNot} ${Silent}
    ${While} $JanelaPronta <> 1
      Sleep 20
      IntOp $EsperaDaJanela $EsperaDaJanela + 1
      ${IfThen} $EsperaDaJanela > 250 ${|} ${Break} ${|}
    ${EndWhile}
  ${EndIf}
SectionEnd

!macro EsconderFilhos janela menos
  System::Call 'user32::GetWindow(p ${janela}, i 5) p .r0'
  ${While} $0 P<> 0
    ${If} $0 P<> ${menos}
      ShowWindow $0 ${SW_HIDE}
    ${EndIf}
    System::Call 'user32::GetWindow(p r0, i 2) p .r0'
  ${EndWhile}
!macroend

; Converte para os pixels da tela e deixa em $3, $4, $5 e $6.
!macro Medidas x y largura altura
  ${ScaleToDpi} ${x} $DpiDaJanela $3
  ${ScaleToDpi} ${y} $DpiDaJanela $4
  ${ScaleToDpi} ${largura} $DpiDaJanela $5
  ${ScaleToDpi} ${altura} $DpiDaJanela $6
!macroend

; Texto, imagem ou filete dentro da página ($9). O identificador sai em $0.
!macro CriarPeca estilo x y largura altura
  !insertmacro Medidas ${x} ${y} ${largura} ${altura}
  System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "", i ${estilo}, i r3, i r4, i r5, i r6, p r9, p 0, p 0, p 0) p .r0'
!macroend

; SHOW da página de instalação. Não roda em /S.
Function PintarJanela
  System::Call 'user32::GetDpiForWindow(p $HWNDPARENT) i .r0'
  IntOp $DpiDaJanela $0 + 0
  ${IfThen} $DpiDaJanela < 96 ${|} StrCpy $DpiDaJanela 96 ${|}

  ; Barra de título do Windows, escura e sem ícone. As cores exatas (34 borda, 35 fundo, 36 texto) só existem no Windows 11;
  ; no 10 fica o modo escuro padrão (20). COLORREF é 0x00BBGGRR.
  SendMessage $HWNDPARENT ${WM_SETTEXT} 0 "STR:${PRODUCTNAME}"
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 34, *i 0x003A3A3A, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, *i 0x000A0A0A, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 36, *i 0x00CCCCCC, i 4)'
  System::Call '*(i 2, i 2) p .r0'
  System::Call 'uxtheme::SetWindowThemeAttribute(p $HWNDPARENT, i 1, p r0, i 8)'
  System::Free $0

  ; Novo tamanho, mantendo o centro que o NSIS escolheu.
  ${ScaleToDpi} 560 $DpiDaJanela $1
  ${ScaleToDpi} 331 $DpiDaJanela $2
  System::Call '*(i, i, i, i) p .r0'
  System::Call 'user32::GetWindowRect(p $HWNDPARENT, p r0)'
  System::Call '*$0(i .r3, i .r4, i .r5, i .r6)'
  System::Call 'user32::GetClientRect(p $HWNDPARENT, p r0)'
  System::Call '*$0(i, i, i .r7, i .r8)'
  System::Free $0
  IntOp $5 $5 - $3
  IntOp $6 $6 - $4
  IntOp $7 $5 - $7
  IntOp $8 $6 - $8
  IntOp $7 $7 + $1
  IntOp $8 $8 + $2
  IntOp $5 $5 - $7
  IntOp $5 $5 / 2
  IntOp $3 $3 + $5
  IntOp $6 $6 - $8
  IntOp $6 $6 / 2
  IntOp $4 $4 + $6
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r3, i r4, i r7, i r8, i 0x14)'

  ; Sobra só a página, cobrindo a janela, e dentro dela só a barra.
  FindWindow $9 "#32770" "" $HWNDPARENT
  GetDlgItem $BarraDaJanela $9 1004
  !insertmacro EsconderFilhos $HWNDPARENT $9
  !insertmacro EsconderFilhos $9 $BarraDaJanela
  System::Call 'user32::SetWindowPos(p r9, p 0, i 0, i 0, i r1, i r2, i 0x14)'
  SetCtlColors $HWNDPARENT "" 0A0A0A
  SetCtlColors $9 "" 0A0A0A

  ; Filete sob a barra de título (WS_CHILD | WS_VISIBLE).
  !insertmacro CriarPeca 0x50000000 0 0 560 1
  SetCtlColors $0 1D1D1D 1D1D1D

  ; Marca (SS_BITMAP | SS_CENTERIMAGE), na imagem da escala mais próxima.
  InitPluginsDir
  ${If} $DpiDaJanela >= 192
    File "/oname=$PLUGINSDIR\marca.bmp" "${TAURIDIR}\instalador\marca-200.bmp"
  ${ElseIf} $DpiDaJanela >= 168
    File "/oname=$PLUGINSDIR\marca.bmp" "${TAURIDIR}\instalador\marca-175.bmp"
  ${ElseIf} $DpiDaJanela >= 144
    File "/oname=$PLUGINSDIR\marca.bmp" "${TAURIDIR}\instalador\marca-150.bmp"
  ${ElseIf} $DpiDaJanela >= 120
    File "/oname=$PLUGINSDIR\marca.bmp" "${TAURIDIR}\instalador\marca-125.bmp"
  ${Else}
    File "/oname=$PLUGINSDIR\marca.bmp" "${TAURIDIR}\instalador\marca-100.bmp"
  ${EndIf}
  !insertmacro CriarPeca 0x5000020E 114 103 332 23
  System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\marca.bmp", i 0, i 0, i 0, i 0x10) p .r7'
  SendMessage $0 0x0172 0 $7

  ; Barra: sem o tema do Windows para aceitar as cores (0x0409 barra, 0x2001 trilho). O controle clássico deixa 1 px de
  ; respiro em volta, cortado pela região.
  System::Call 'user32::SetWindowLongW(p $BarraDaJanela, i -16, i 0x50000001)'
  System::Call 'user32::SetWindowLongW(p $BarraDaJanela, i -20, i 0)'
  System::Call 'uxtheme::SetWindowTheme(p $BarraDaJanela, w "", w "")'
  SendMessage $BarraDaJanela 0x0409 0 0x000B05F2
  SendMessage $BarraDaJanela 0x2001 0 0x002A2626
  !insertmacro Medidas 80 184 400 6
  IntOp $3 $3 - 1
  IntOp $4 $4 - 1
  IntOp $7 $5 + 2
  IntOp $8 $6 + 2
  System::Call 'user32::SetWindowPos(p $BarraDaJanela, p 0, i r3, i r4, i r7, i r8, i 0x34)'
  IntOp $7 $5 + 1
  IntOp $8 $6 + 1
  System::Call 'gdi32::CreateRectRgn(i 1, i 1, i r7, i r8) p .r0'
  System::Call 'user32::SetWindowRgn(p $BarraDaJanela, p r0, i 1)'

  ; Frase (SS_CENTER | SS_NOPREFIX).
  !insertmacro CriarPeca 0x50000081 0 208 560 22
  StrCpy $FraseDaJanela $0
  SetCtlColors $FraseDaJanela A8A69F 0A0A0A
  CreateFont $FonteDaFrase "Segoe UI" 11 400
  SendMessage $FraseDaJanela ${WM_SETFONT} $FonteDaFrase 1
  ${If} $JaInstalado = 1
    ; Barra cheia desde o começo: uma peça fixa, porque o NSIS reposiciona a dele durante a cópia.
    ShowWindow $BarraDaJanela ${SW_HIDE}
    !insertmacro CriarPeca 0x50000000 80 184 400 6
    SetCtlColors $0 F2050B F2050B
    SendMessage $FraseDaJanela ${WM_SETTEXT} 0 "STR:Tudo certo. Abrindo…"
  ${Else}
    SendMessage $FraseDaJanela ${WM_SETTEXT} 0 "STR:Instalando o ${PRODUCTNAME}…"
  ${EndIf}

  System::Call 'user32::RedrawWindow(p $HWNDPARENT, p 0, p 0, i 0x85)'
  StrCpy $JanelaPronta 1
FunctionEnd

; LEAVE da página de instalação: roda quando a instalação termina, com sucesso ou com falha, com a janela na tela.
Function TerminarJanela
  ; Os botões estão escondidos: sem este aviso, uma falha deixaria a janela parada em "Instalando…". O motivo é o texto
  ; que o NSIS escreveu na linha de situação (1006), também escondida.
  ${If} ${Abort}
    FindWindow $0 "#32770" "" $HWNDPARENT
    GetDlgItem $0 $0 1006
    System::Call 'user32::GetWindowTextW(p r0, w .r1, i ${NSIS_MAX_STRLEN})'
    MessageBox MB_OK|MB_ICONSTOP "Não foi possível instalar o ${PRODUCTNAME}.$\n$\n$1"
    SetErrorLevel 2
    Quit
  ${EndIf}
  ; "Tudo certo" por 1 s antes de o aplicativo abrir (à mão, ou a pedido do atualizador com /R).
  ${If} $SemCliques <> 1
    ${GetOptions} $InstallerArgs "/R" $0
    ${IfThen} ${Errors} ${|} Return ${|}
  ${EndIf}
  SendMessage $FraseDaJanela ${WM_SETTEXT} 0 "STR:Tudo certo. Abrindo…"
  SendMessage $BarraDaJanela 0x0407 0 0 $0
  SendMessage $BarraDaJanela 0x0402 $0 0
  System::Call 'user32::UpdateWindow(p $BarraDaJanela)'
  Sleep 1000
FunctionEnd
