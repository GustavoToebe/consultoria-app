#Requires -Version 5.1
<#
.SYNOPSIS
    Coleta benchmark real de desempenho do Overtraining Desktop (release) no Windows.

.DESCRIPTION
    Encerra instâncias anteriores de overtraining-desktop, inicia o executável release,
    mede tamanho do executável e do instalador NSIS, tempo de abertura até MainWindowHandle
    válido e métricas da árvore exata de processos filhos (overtraining-desktop.exe +
    msedgewebview2.exe descendentes, sem incluir outros aplicativos).
    Exporta benchmark-resultado.json, benchmark-processos.csv e imprime resumo no stdout.
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$Executavel,

    [Parameter(Mandatory = $false)]
    [string]$Instalador,

    [Parameter(Mandatory = $false)]
    [ValidateRange(1, 3600)]
    [int]$TempoRepousoSegundos = 8,

    [Parameter(Mandatory = $false)]
    [string]$SaidaDir
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$desktopDir = Split-Path -Parent $scriptDir

if ([string]::IsNullOrWhiteSpace($Executavel)) {
    $Executavel = Join-Path $desktopDir 'src-tauri\target\release\overtraining-desktop.exe'
}

if ([string]::IsNullOrWhiteSpace($SaidaDir)) {
    $SaidaDir = Join-Path $desktopDir 'benchmarks'
}

if ([string]::IsNullOrWhiteSpace($Instalador)) {
    $nsisDir = Join-Path $desktopDir 'src-tauri\target\release\bundle\nsis'
    if (Test-Path -LiteralPath $nsisDir) {
        $candidato = Get-ChildItem -LiteralPath $nsisDir -Filter '*-setup.exe' -File -ErrorAction SilentlyContinue |
            Sort-Object LastWriteTimeUtc -Descending |
            Select-Object -First 1
        if ($null -ne $candidato) {
            $Instalador = $candidato.FullName
        }
    }
}

function Convert-BytesParaMiB {
    param([long]$Bytes)
    return [Math]::Round($Bytes / 1MB, 2)
}

function Convert-BytesParaMBDecimal {
    param([double]$Bytes)
    return [Math]::Round($Bytes / 1MB, 2)
}

function Get-ArvoreDeProcessos {
    param([int]$PidRaiz)

    $todos = @(Get-CimInstance -ClassName Win32_Process -ErrorAction Stop)
    $porPid = @{}
    $filhosPorPai = @{}

    foreach ($p in $todos) {
        $procId = [int]$p.ProcessId
        $parentId = [int]$p.ParentProcessId
        $porPid[$procId] = $p

        if (-not $filhosPorPai.ContainsKey($parentId)) {
            $filhosPorPai[$parentId] = New-Object System.Collections.Generic.List[int]
        }
        [void]$filhosPorPai[$parentId].Add($procId)
    }

    $resultado = New-Object System.Collections.Generic.List[object]
    if (-not $porPid.ContainsKey($PidRaiz)) {
        return @()
    }

    $fila = New-Object System.Collections.Generic.Queue[int]
    $visitados = New-Object System.Collections.Generic.HashSet[int]
    $fila.Enqueue($PidRaiz)
    [void]$visitados.Add($PidRaiz)

    while ($fila.Count -gt 0) {
        $atual = $fila.Dequeue()
        if ($porPid.ContainsKey($atual)) {
            [void]$resultado.Add($porPid[$atual])
        }
        if ($filhosPorPai.ContainsKey($atual)) {
            foreach ($filho in $filhosPorPai[$atual]) {
                if ($visitados.Add($filho)) {
                    $fila.Enqueue($filho)
                }
            }
        }
    }

    return @($resultado.ToArray())
}

function Get-MapaWorkingSetPrivate {
    $mapa = @{}
    try {
        $perf = @(Get-CimInstance -ClassName Win32_PerfFormattedData_PerfProc_Process -ErrorAction Stop)
        foreach ($item in $perf) {
            $pidPerf = [int]$item.IDProcess
            if ($pidPerf -gt 0) {
                $mapa[$pidPerf] = [double]$item.WorkingSetPrivate
            }
        }
    }
    catch {
        # Contador de desempenho pode estar indisponível no ambiente; devolve mapa vazio
        return @{}
    }
    return $mapa
}

function Get-MapaTempoCpu100Ns {
    param([object[]]$ProcessosWmi)
    $mapa = @{}
    foreach ($p in $ProcessosWmi) {
        $procId = [int]$p.ProcessId
        $kernel = if ($null -ne $p.KernelModeTime) { [double]$p.KernelModeTime } else { 0.0 }
        $user = if ($null -ne $p.UserModeTime) { [double]$p.UserModeTime } else { 0.0 }
        $mapa[$procId] = $kernel + $user
    }
    return $mapa
}

function Stop-InstanciasAnteriores {
    $existentes = @(Get-Process -Name 'overtraining-desktop' -ErrorAction SilentlyContinue)
    if ($existentes.Count -eq 0) {
        return
    }

    foreach ($proc in $existentes) {
        try {
            $arvore = Get-ArvoreDeProcessos -PidRaiz $proc.Id
            foreach ($item in $arvore) {
                Stop-Process -Id ([int]$item.ProcessId) -Force -ErrorAction SilentlyContinue
            }
        }
        catch {
            Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
        }
    }
    Start-Sleep -Seconds 1
}

function Stop-ArvorePorPid {
    param([int]$PidRaiz)
    if ($PidRaiz -le 0) {
        return
    }

    try {
        $arvore = Get-ArvoreDeProcessos -PidRaiz $PidRaiz
        foreach ($item in ($arvore | Sort-Object { [int]$_.ProcessId } -Descending)) {
            Stop-Process -Id ([int]$item.ProcessId) -Force -ErrorAction SilentlyContinue
        }
    }
    catch {
        Stop-Process -Id $PidRaiz -Force -ErrorAction SilentlyContinue
    }
}

if (-not (Test-Path -LiteralPath $Executavel)) {
    throw "Executável não encontrado: $Executavel"
}

if (-not (Test-Path -LiteralPath $SaidaDir)) {
    New-Item -ItemType Directory -Path $SaidaDir -Force | Out-Null
}

$exeItem = Get-Item -LiteralPath $Executavel
$exeBytes = [long]$exeItem.Length
$exeMiB = Convert-BytesParaMiB -Bytes $exeBytes

$instBytes = $null
$instMiB = $null
$instCaminho = $null
if (-not [string]::IsNullOrWhiteSpace($Instalador) -and (Test-Path -LiteralPath $Instalador)) {
    $instItem = Get-Item -LiteralPath $Instalador
    $instBytes = [long]$instItem.Length
    $instMiB = Convert-BytesParaMiB -Bytes $instBytes
    $instCaminho = $instItem.FullName
}

Stop-InstanciasAnteriores

$processoTeste = $null
$pidRaiz = 0
$tempoAberturaMs = $null
$timeoutAberturaMs = 30000

try {
    $startInfo = New-Object System.Diagnostics.ProcessStartInfo
    $startInfo.FileName = $exeItem.FullName
    $startInfo.WorkingDirectory = $exeItem.DirectoryName
    $startInfo.UseShellExecute = $true

    $cronometro = [System.Diagnostics.Stopwatch]::StartNew()
    $processoTeste = [System.Diagnostics.Process]::Start($startInfo)
    if ($null -eq $processoTeste) {
        throw "Falha ao iniciar o processo: $($exeItem.FullName)"
    }
    $pidRaiz = $processoTeste.Id

    while ($cronometro.ElapsedMilliseconds -lt $timeoutAberturaMs) {
        if ($processoTeste.HasExited) {
            throw "O processo encerrou antes de exibir janela válida (código $($processoTeste.ExitCode))."
        }
        $processoTeste.Refresh()
        if ($processoTeste.MainWindowHandle -ne [IntPtr]::Zero) {
            $cronometro.Stop()
            $tempoAberturaMs = [int]$cronometro.ElapsedMilliseconds
            break
        }
        Start-Sleep -Milliseconds 25
    }

    if ($null -eq $tempoAberturaMs) {
        throw "Tempo limite excedido ($timeoutAberturaMs ms) aguardando MainWindowHandle válido."
    }

    Start-Sleep -Seconds $TempoRepousoSegundos

    # Amostra 1 e 2 separadas por 1s real para medir CPU% por processo sem depender de idioma de contadores
    $arvoreT1 = @(Get-ArvoreDeProcessos -PidRaiz $pidRaiz)
    $cpuT1 = Get-MapaTempoCpu100Ns -ProcessosWmi $arvoreT1
    $cronCpu = [System.Diagnostics.Stopwatch]::StartNew()
    Start-Sleep -Milliseconds 1000
    $cronCpu.Stop()

    $arvoreT2 = @(Get-ArvoreDeProcessos -PidRaiz $pidRaiz)
    $cpuT2 = Get-MapaTempoCpu100Ns -ProcessosWmi $arvoreT2
    $mapaPrivateWs = Get-MapaWorkingSetPrivate
    $privateWsDisponivel = ($mapaPrivateWs.Count -gt 0)

    $intervaloSeg = [Math]::Max($cronCpu.Elapsed.TotalSeconds, 0.001)
    $nucleosLogicos = [Math]::Max([Environment]::ProcessorCount, 1)

    $linhasProcessos = New-Object System.Collections.Generic.List[object]

    foreach ($p in ($arvoreT2 | Sort-Object { [int]$_.ProcessId })) {
        $procId = [int]$p.ProcessId
        $wsBytes = if ($null -ne $p.WorkingSetSize) { [double]$p.WorkingSetSize } else { 0.0 }
        $wsMb = Convert-BytesParaMBDecimal -Bytes $wsBytes

        # PrivatePageCount em Win32_Process está em bytes; PageFileUsage está em KB
        $privateBytesVal = 0.0
        if ($null -ne $p.PrivatePageCount -and [double]$p.PrivatePageCount -gt 0) {
            $privateBytesVal = [double]$p.PrivatePageCount
        }
        elseif ($null -ne $p.PageFileUsage -and [double]$p.PageFileUsage -gt 0) {
            $privateBytesVal = [double]$p.PageFileUsage * 1024.0
        }
        $privateBytesMb = Convert-BytesParaMBDecimal -Bytes $privateBytesVal

        $privateWsMb = $null
        if ($privateWsDisponivel -and $mapaPrivateWs.ContainsKey($procId)) {
            $privateWsMb = Convert-BytesParaMBDecimal -Bytes $mapaPrivateWs[$procId]
        }

        $cpuPct = 0.0
        if ($cpuT1.ContainsKey($procId) -and $cpuT2.ContainsKey($procId)) {
            $delta100Ns = $cpuT2[$procId] - $cpuT1[$procId]
            if ($delta100Ns -gt 0) {
                $deltaSeg = $delta100Ns / 10000000.0
                $cpuPct = [Math]::Round(($deltaSeg / ($intervaloSeg * $nucleosLogicos)) * 100.0, 2)
            }
        }

        $handles = if ($null -ne $p.HandleCount) { [int]$p.HandleCount } else { 0 }
        $threads = if ($null -ne $p.ThreadCount) { [int]$p.ThreadCount } else { 0 }
        $papel = if ($procId -eq $pidRaiz) { 'host-rust' } else { 'filho' }

        [void]$linhasProcessos.Add([PSCustomObject]@{
            pid              = $procId
            parent_pid       = [int]$p.ParentProcessId
            nome             = [string]$p.Name
            papel            = $papel
            working_set_mb   = $wsMb
            private_ws_mb    = $privateWsMb
            private_bytes_mb = $privateBytesMb
            cpu_percent      = $cpuPct
            handles          = $handles
            threads          = $threads
        })
    }

    $listaProc = @($linhasProcessos.ToArray())
    $totalProcessos = $listaProc.Count
    $totalWsMb = [Math]::Round((($listaProc | Measure-Object -Property working_set_mb -Sum).Sum), 2)
    $totalPrivateBytesMb = [Math]::Round((($listaProc | Measure-Object -Property private_bytes_mb -Sum).Sum), 2)
    $totalCpuPct = [Math]::Round((($listaProc | Measure-Object -Property cpu_percent -Sum).Sum), 2)
    $totalHandles = [int](($listaProc | Measure-Object -Property handles -Sum).Sum)
    $totalThreads = [int](($listaProc | Measure-Object -Property threads -Sum).Sum)

    $totalPrivateWsMb = $null
    $comPrivateWs = @($listaProc | Where-Object { $null -ne $_.private_ws_mb })
    if ($comPrivateWs.Count -gt 0) {
        $totalPrivateWsMb = [Math]::Round((($comPrivateWs | Measure-Object -Property private_ws_mb -Sum).Sum), 2)
    }

    $rustProc = @($listaProc | Where-Object { $_.pid -eq $pidRaiz })
    $webviewProcs = @($listaProc | Where-Object { $_.nome -ieq 'msedgewebview2.exe' })
    $rustWsMb = if ($rustProc.Count -gt 0) { [Math]::Round($rustProc[0].working_set_mb, 2) } else { 0.0 }
    $webviewWsMb = if ($webviewProcs.Count -gt 0) { [Math]::Round((($webviewProcs | Measure-Object -Property working_set_mb -Sum).Sum), 2) } else { 0.0 }

    $resultado = [ordered]@{
        coletado_em_utc          = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
        maquina                  = $env:COMPUTERNAME
        nucleos_logicos          = $nucleosLogicos
        tempo_repouso_segundos   = $TempoRepousoSegundos
        executavel               = [ordered]@{
            caminho = $exeItem.FullName
            bytes   = $exeBytes
            mib     = $exeMiB
        }
        instalador               = [ordered]@{
            caminho = $instCaminho
            bytes   = $instBytes
            mib     = $instMiB
        }
        abertura_janela_ms       = $tempoAberturaMs
        private_ws_disponivel    = $privateWsDisponivel
        totais                   = [ordered]@{
            processos             = $totalProcessos
            processos_webview2    = $webviewProcs.Count
            working_set_mb        = $totalWsMb
            working_set_rust_mb   = $rustWsMb
            working_set_webview2_mb = $webviewWsMb
            private_ws_mb         = $totalPrivateWsMb
            private_bytes_mb      = $totalPrivateBytesMb
            cpu_percent           = $totalCpuPct
            handles               = $totalHandles
            threads               = $totalThreads
        }
        processos                = $listaProc
    }

    $caminhoJson = Join-Path $SaidaDir 'benchmark-resultado.json'
    $caminhoCsv = Join-Path $SaidaDir 'benchmark-processos.csv'

    $utf8SemBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($caminhoJson, ($resultado | ConvertTo-Json -Depth 6), $utf8SemBom)
    $listaProc | Export-Csv -LiteralPath $caminhoCsv -NoTypeInformation -Encoding UTF8

    Write-Host ''
    Write-Host '=== Benchmark Overtraining Desktop ===' -ForegroundColor Cyan
    Write-Host ("Executavel       : {0} bytes ({1} MiB)" -f $exeBytes, $exeMiB)
    if ($null -ne $instBytes) {
        Write-Host ("Instalador NSIS  : {0} bytes ({1} MiB)" -f $instBytes, $instMiB)
    }
    else {
        Write-Host 'Instalador NSIS  : nao encontrado'
    }
    Write-Host ("Abertura janela  : {0} ms" -f $tempoAberturaMs)
    Write-Host ("Processos        : {0} (Rust: 1 | WebView2: {1})" -f $totalProcessos, $webviewProcs.Count)
    Write-Host ("Working Set      : {0} MB (Rust: {1} MB | WebView2: {2} MB)" -f $totalWsMb, $rustWsMb, $webviewWsMb)
    if ($null -ne $totalPrivateWsMb) {
        Write-Host ("Private WS       : {0} MB" -f $totalPrivateWsMb)
    }
    else {
        Write-Host 'Private WS       : indisponivel (contador Win32_PerfFormattedData_PerfProc_Process)'
    }
    Write-Host ("Private Bytes    : {0} MB" -f $totalPrivateBytesMb)
    Write-Host ("CPU / Handles / Threads : {0}% / {1} / {2}" -f $totalCpuPct, $totalHandles, $totalThreads)
    Write-Host ''

    $listaProc | Format-Table -AutoSize pid, nome, papel, working_set_mb, private_ws_mb, private_bytes_mb, cpu_percent, handles, threads

    Write-Host ("JSON salvo em    : {0}" -f $caminhoJson)
    Write-Host ("CSV salvo em     : {0}" -f $caminhoCsv)
}
finally {
    if ($pidRaiz -gt 0) {
        Stop-ArvorePorPid -PidRaiz $pidRaiz
    }
}
