# Testa o instalador do Windows instalando, atualizando e desinstalando DE VERDADE. Só num runner descartável da CI
# (.github/workflows/instalador.yml): num computador com o Overtraining instalado, isto o fecharia e desinstalaria.
param(
    [Parameter(Mandatory)][string]$Novo,        # instalador compilado agora
    [Parameter(Mandatory)][string]$Anterior,    # último instalador publicado
    [Parameter(Mandatory)][string]$QueFalha,    # o mesmo instalador com um gancho que aborta
    [Parameter(Mandatory)][string]$VersaoNova,
    [Parameter(Mandatory)][string]$Capturas     # pasta das capturas da janela
)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'Este teste só roda no GitHub Actions.' }

Add-Type -AssemblyName System.Drawing
Add-Type -Namespace Teste -Name Janela -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct Retangulo { public int Esquerda, Topo, Direita, Base; }
[DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr janela);
[DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr janela, out Retangulo r);
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr janela, out Retangulo r);
[DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr janela, IntPtr dc, int opcoes);
[DllImport("user32.dll")] public static extern IntPtr GetShellWindow();
[DllImport("user32.dll")] public static extern IntPtr GetLastActivePopup(IntPtr janela);
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr janela, uint mensagem, IntPtr w, IntPtr l);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern uint GetDlgItemText(IntPtr janela, int id, System.Text.StringBuilder texto, int max);
'@

$pasta = "$env:LOCALAPPDATA\Overtraining"
$exe = "$pasta\overtraining-desktop.exe"
$chave = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Overtraining'
$aoLigar = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$atalhos = "$([Environment]::GetFolderPath('Desktop'))\Overtraining.lnk", "$([Environment]::GetFolderPath('Programs'))\Overtraining.lnk"
$marcadores = "$env:LOCALAPPDATA\app.overtraining.desktop\marcador-do-teste.txt",
    "$env:LOCALAPPDATA\app.overtraining.desktop\bancos\marcador-do-teste.txt",
    "$env:APPDATA\app.overtraining.desktop\marcador-do-teste.txt"
New-Item -ItemType Directory -Force $Capturas | Out-Null

function Conferir($certo, $oQue) { if (-not $certo) { throw "FALHOU: $oQue" }; Write-Host "ok: $oQue" }
function Versao { (Get-ItemProperty $chave -ErrorAction SilentlyContinue).DisplayVersion }
function VersaoDoExe { (Get-Item $exe).VersionInfo.ProductVersion }
# O registro sozinho mente quando o executável não foi trocado.
function Conferir-Versao($esperada, $oQue) {
    Conferir ((Versao) -eq $esperada -and (VersaoDoExe) -eq $esperada) "${oQue}: $esperada (registro $(Versao), executável $(VersaoDoExe))"
}
# Data antiga no executável: o NSIS grava a da compilação, então ela só continua se o arquivo não foi copiado.
function Envelhecer-Exe { (Get-Item $exe).LastWriteTime = Get-Date '2000-01-01' }
function Exe-Intocado { (Get-Item $exe).LastWriteTime.Year -eq 2000 }
function App { Get-Process overtraining-desktop -ErrorAction SilentlyContinue }
function Fechar-App { App | Stop-Process -Force; App | Wait-Process -Timeout 15 -ErrorAction SilentlyContinue }
function Esperar-App {
    $fim = (Get-Date).AddSeconds(30)
    while (-not (App)) {
        if ((Get-Date) -gt $fim) { throw 'FALHOU: o aplicativo não abriu' }
        Start-Sleep -Milliseconds 500
    }
    Start-Sleep -Seconds 5
    Conferir ([bool](App)) 'o aplicativo abriu e continua aberto'
}

# Devolve "LARGURAxALTURA|título" da área da janela e guarda a imagem dela.
function Capturar($processo, $arquivo) {
    $processo.Refresh()
    $janela = $processo.MainWindowHandle
    if ($janela -eq [IntPtr]::Zero -or -not [Teste.Janela]::IsWindowVisible($janela)) { return }
    $area = New-Object Teste.Janela+Retangulo
    $toda = New-Object Teste.Janela+Retangulo
    [void][Teste.Janela]::GetClientRect($janela, [ref]$area)
    [void][Teste.Janela]::GetWindowRect($janela, [ref]$toda)
    try {
        $imagem = New-Object System.Drawing.Bitmap ($toda.Direita - $toda.Esquerda), ($toda.Base - $toda.Topo)
        $desenho = [System.Drawing.Graphics]::FromImage($imagem)
        $dc = $desenho.GetHdc()
        [void][Teste.Janela]::PrintWindow($janela, $dc, 2)
        $desenho.ReleaseHdc($dc)
        $imagem.Save($arquivo)
        $desenho.Dispose(); $imagem.Dispose()
    } catch { Write-Host "sem captura: $_" }
    "$($area.Direita)x$($area.Base)|$($processo.MainWindowTitle)"
}

# Nenhum clique: se o instalador parar numa pergunta ou numa página, estoura o prazo.
function Instalar($arquivo, $nome, [string[]]$argumentos) {
    $processo = if ($argumentos) { Start-Process $arquivo -ArgumentList $argumentos -PassThru } else { Start-Process $arquivo -PassThru }
    $null = $processo.Handle # sem isto o ExitCode vem vazio
    $fim = (Get-Date).AddSeconds(180)
    $quadro = 0
    $script:janelas = @()
    while (-not $processo.HasExited) {
        if ((Get-Date) -gt $fim) {
            Capturar $processo "$Capturas\$nome-parado.png" | Out-Null
            $processo.Kill()
            throw "FALHOU: ${nome}: o instalador ficou parado"
        }
        if ($quadro -lt 40) {
            $vista = Capturar $processo ('{0}\{1}-{2:d2}.png' -f $Capturas, $nome, $quadro)
            if ($vista) { $script:janelas += $vista; $quadro++ }
        }
        Start-Sleep -Milliseconds 100
    }
    Conferir ($processo.ExitCode -eq 0) "${nome}: o instalador terminou sem clique (código $($processo.ExitCode))"
}

function Instalar-Anterior {
    Instalar $Anterior 'anterior' @('/S')
    Conferir ((Versao) -and (Versao) -ne $VersaoNova -and (VersaoDoExe) -eq (Versao)) "versão anterior instalada ($(Versao))"
    Start-Process $exe
    Esperar-App
}

# Espera o aviso que contém o trecho, responde com a mensagem do Windows dada e devolve o código de saída. Sem aviso, falha.
function Responder-Aviso($arquivo, $trecho, $mensagem, $botao) {
    $processo = Start-Process $arquivo -PassThru
    $null = $processo.Handle
    $fim = (Get-Date).AddSeconds(180)
    $avisou = $false
    while (-not $processo.HasExited) {
        if ((Get-Date) -gt $fim) { $processo.Kill(); throw "FALHOU: o instalador ficou parado (aviso visto: $avisou)" }
        Start-Sleep -Milliseconds 500
        if ($avisou) { continue }
        $processo.Refresh()
        $janela = $processo.MainWindowHandle
        if ($janela -eq [IntPtr]::Zero) { continue }
        foreach ($h in $janela, [Teste.Janela]::GetLastActivePopup($janela)) {
            $texto = New-Object System.Text.StringBuilder 600
            [void][Teste.Janela]::GetDlgItemText($h, 0xFFFF, $texto, 600) # 0xFFFF: o texto de uma caixa de mensagem
            if ("$texto" -like "*$trecho*") {
                $avisou = [Teste.Janela]::PostMessage($h, $mensagem, [IntPtr]$botao, [IntPtr]::Zero)
                break
            }
        }
    }
    Conferir $avisou "o aviso '$trecho' apareceu"
    $processo.ExitCode
}
$FECHAR = 0x10  # WM_CLOSE: o OK de um aviso simples, ou o Cancelar de um OK/Cancelar
$COMANDO = 0x111 # WM_COMMAND, com 1 = OK

function Desinstalar {
    Fechar-App
    Start-Process "$pasta\uninstall.exe" -ArgumentList '/S' -Wait
    $fim = (Get-Date).AddSeconds(60)
    while ((Test-Path $chave) -or (Test-Path $exe)) {
        if ((Get-Date) -gt $fim) { throw 'FALHOU: a desinstalação não terminou' }
        Start-Sleep -Seconds 1
    }
    Write-Host 'ok: desinstalado'
}

function Conferir-Dados {
    foreach ($m in $marcadores) { Conferir ((Get-Content $m -ErrorAction SilentlyContinue) -eq 'teste') "dado preservado: $m" }
}

# Com o processo elevado, o instalador abre o aplicativo pelo usuário da área de trabalho, que precisa existir.
$elevado = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Write-Host "elevado: $elevado; área de trabalho: $([Teste.Janela]::GetShellWindow())"
if ([Teste.Janela]::GetShellWindow() -eq [IntPtr]::Zero) { Start-Process explorer; Start-Sleep -Seconds 10 }

Write-Host '== 0. Falha na instalação: avisa e sai, não fica parada'
$codigo = Responder-Aviso $QueFalha 'Não foi possível instalar' $FECHAR 0
Conferir ($codigo -eq 2) "falha encerrada (código $codigo)"

Write-Host '== 1. Computador limpo'
Conferir (-not (Test-Path $chave)) 'o runner começa sem o Overtraining'
Instalar $Novo 'limpo'
Conferir-Versao $VersaoNova 'instalado'
Conferir ($janelas -contains '560x331|Overtraining') "janela única no tamanho do desenho (vistas: $($janelas | Select-Object -Unique))"
foreach ($a in $atalhos) { Conferir (Test-Path $a) "atalho: $a" }
Esperar-App
foreach ($m in $marcadores) { New-Item -ItemType File -Force -Path $m -Value 'teste' | Out-Null }

Write-Host '== 2. Mesma versão, aplicativo fechado: recopia sem clique'
Fechar-App
Envelhecer-Exe
Remove-Item $atalhos[0]
Instalar $Novo 'mesma'
Conferir-Versao $VersaoNova 'mesma versão'
Conferir (-not (Exe-Intocado)) 'o executável foi copiado de novo'
Conferir (-not (Test-Path $atalhos[0])) 'reinstalar não recria o atalho apagado'
Conferir-Dados
Esperar-App

Write-Host '== 3. Mesma versão, aplicativo aberto: só abre, sem fechar'
Fechar-App
Envelhecer-Exe
Start-Process $exe
Esperar-App
$antes = (App).Id
Instalar $Novo 'aberto'
Start-Sleep -Seconds 5
Conferir ((@((App).Id) -join ',') -eq (@($antes) -join ',')) 'o mesmo processo continua aberto'
Conferir (Exe-Intocado) 'nada foi copiado'

Write-Host '== 4. A instalada é mais nova: não volta a versão, só abre (fechada e aberta)'
Fechar-App
Set-ItemProperty $chave DisplayVersion '999.0.0'
Envelhecer-Exe
Instalar $Novo 'mais-nova'
Conferir ((Versao) -eq '999.0.0' -and (Exe-Intocado)) 'nada foi instalado por cima'
Esperar-App
$antes = (App).Id
Instalar $Novo 'mais-nova-aberta'
Start-Sleep -Seconds 5
Conferir ((@((App).Id) -join ',') -eq (@($antes) -join ',')) 'o mesmo processo continua aberto'

Desinstalar
Conferir-Dados
foreach ($a in $atalhos) { Conferir (-not (Test-Path $a)) "atalho removido: $a" }

Write-Host '== 5. Por cima da versão anterior publicada, fechada: sem clique'
Instalar-Anterior
Fechar-App
Set-ItemProperty $aoLigar -Name Overtraining -Value "`"$exe`""
Remove-Item $atalhos[0]
Instalar $Novo 'sobre-anterior'
Conferir-Versao $VersaoNova 'atualizado'
Conferir ([bool](Get-ItemProperty $aoLigar).Overtraining) '"abrir com o Windows" preservado'
Conferir (-not (Test-Path $atalhos[0])) 'o atalho apagado não volta'
Conferir (Test-Path $atalhos[1]) "atalho: $($atalhos[1])"
Conferir-Dados
Esperar-App
Desinstalar

Write-Host '== 6. Por cima da anterior com o aplicativo aberto: pergunta antes de fechar'
Instalar-Anterior
$versaoAnterior = Versao
$antes = (App).Id
$codigo = Responder-Aviso $Novo 'está aberto' $FECHAR 0
Conferir ($codigo -eq 1) "Cancelar encerra o instalador (código $codigo)"
Conferir-Versao $versaoAnterior 'Cancelar não muda nada'
Conferir ((@((App).Id) -join ',') -eq (@($antes) -join ',')) 'o aplicativo continua aberto'
$codigo = Responder-Aviso $Novo 'está aberto' $COMANDO 1
Conferir ($codigo -eq 0) "OK instala (código $codigo)"
Conferir-Versao $VersaoNova 'atualizado'
Esperar-App
Conferir (@((App).Id | Where-Object { $_ -in $antes }).Count -eq 0) 'o aplicativo foi fechado e aberto de novo'
Conferir-Dados
Desinstalar

Write-Host '== 7. Como o atualizador chama (/P /R /UPDATE)'
Instalar-Anterior
Set-ItemProperty $aoLigar -Name Overtraining -Value "`"$exe`""
Remove-Item $atalhos[0]
Instalar $Novo 'atualizador' @('/P', '/R', '/UPDATE')
Conferir-Versao $VersaoNova 'atualizado'
Conferir (-not (Test-Path $atalhos[0])) 'a atualização não recria o atalho que a pessoa apagou'
Conferir ([bool](Get-ItemProperty $aoLigar).Overtraining) '"abrir com o Windows" preservado'
Conferir-Dados
Esperar-App
Desinstalar

Write-Host '== 8. Silencioso (/S /UPDATE, sem /R), aplicativo fechado e aberto'
foreach ($aberto in $false, $true) {
    Instalar-Anterior
    if (-not $aberto) { Fechar-App }
    Instalar $Novo 'silencioso' @('/S', '/UPDATE')
    Conferir-Versao $VersaoNova 'atualizado'
    Start-Sleep -Seconds 5
    Conferir (-not (App)) 'sem /R o aplicativo não fica aberto'
    Conferir-Dados
    Desinstalar
}

Write-Host '== 9. Executável preso: o instalador falha em vez de pular o arquivo'
Instalar-Anterior
Fechar-App
$versaoAnterior = Versao
icacls $exe /deny "$($env:USERNAME):(WD,AD)" | Out-Null
$processo = Start-Process $Novo -ArgumentList '/S', '/UPDATE' -PassThru
$null = $processo.Handle
if (-not $processo.WaitForExit(180000)) { $processo.Kill(); throw 'FALHOU: o instalador ficou parado no executável preso' }
icacls $exe /remove:d $env:USERNAME | Out-Null
Conferir ($processo.ExitCode -ne 0) "terminou com erro (código $($processo.ExitCode))"
Conferir-Versao $versaoAnterior 'continua a versão anterior'
Desinstalar
Conferir-Dados

Write-Host 'Tudo certo.'
