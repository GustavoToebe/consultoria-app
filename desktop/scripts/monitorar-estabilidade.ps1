#Requires -Version 5.1
<#
.SYNOPSIS
    Monitora estabilidade real do Overtraining Desktop em ensaios prolongados (1h, 2h, 4h).

.DESCRIPTION
    Coleta periodicamente em tempo real (sem simular tempo) o consumo de memória, CPU,
    handles e threads da árvore exata de processos do Overtraining Desktop.
    Grava cada amostra em CSV no disco imediatamente e produz um resumo JSON ao final
    com mediana, p95, pico e taxa de crescimento em MB/hora.
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$Executavel,

    [Parameter(Mandatory = $false)]
    [ValidateRange(1, 1440)]
    [int]$DuracaoMinutos = 60,

    [Parameter(Mandatory = $false)]
    [ValidateRange(5, 3600)]
    [int]$IntervaloSegundos = 60,

    [Parameter(Mandatory = $false)]
    [ValidateSet('repouso', 'continuo', 'minimizado', 'multiplas-janelas')]
    [string]$Cenario = 'repouso',

    [Parameter(Mandatory = $false)]
    [string]$SaidaDir,

    [Parameter(Mandatory = $false)]
    [switch]$AnexarExistente
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$desktopDir = Split-Path -Parent $scriptDir

if ([string]::IsNullOrWhiteSpace($Executavel)) {
    $Executavel = Join-Path $desktopDir 'src-tauri\target\release\overtraining-desktop.exe'
}

if ([string]::IsNullOrWhiteSpace($SaidaDir)) {
    $SaidaDir = Join-Path $desktopDir 'benchmarks\estabilidade'
}

function Convert-BytesParaMB {
    param([double]$Bytes)
    return [Math]::Round($Bytes / 1MB, 2)
}

function Get-ArvoreDeProcessos {
    param([int[]]$PidsRaiz)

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
    $fila = New-Object System.Collections.Generic.Queue[int]
    $visitados = New-Object System.Collections.Generic.HashSet[int]

    foreach ($pidInicial in $PidsRaiz) {
        if ($porPid.ContainsKey($pidInicial) -and $visitados.Add($pidInicial)) {
            $fila.Enqueue($pidInicial)
        }
    }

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

function Get-Percentil {
    param(
        [double[]]$Valores,
        [double]$Percentil
    )

    if ($null -eq $Valores -or $Valores.Count -eq 0) {
        return $null
    }

    $ordenados = @($Valores | Sort-Object)
    $n = $ordenados.Count
    if ($n -eq 1) {
        return [Math]::Round($ordenados[0], 2)
    }

    $pos = ($Percentil / 100.0) * ($n - 1)
    $inferior = [int][Math]::Floor($pos)
    $superior = [int][Math]::Ceiling($pos)
    if ($inferior -eq $superior) {
        return [Math]::Round($ordenados[$inferior], 2)
    }

    $peso = $pos - $inferior
    $interpolado = $ordenados[$inferior] + ($peso * ($ordenados[$superior] - $ordenados[$inferior]))
    return [Math]::Round($interpolado, 2)
}

function Get-TaxaCrescimentoPorHora {
    param(
        [double[]]$Horas,
        [double[]]$Valores
    )

    if ($null -eq $Horas -or $null -eq $Valores -or $Horas.Count -lt 2 -or $Horas.Count -ne $Valores.Count) {
        return $null
    }

    $n = $Horas.Count
    $somaX = 0.0
    $somaY = 0.0
    for ($i = 0; $i -lt $n; $i++) {
        $somaX += $Horas[$i]
        $somaY += $Valores[$i]
    }
    $mediaX = $somaX / $n
    $mediaY = $somaY / $n

    $numerador = 0.0
    $denominador = 0.0
    for ($i = 0; $i -lt $n; $i++) {
        $dx = $Horas[$i] - $mediaX
        $dy = $Valores[$i] - $mediaY
        $numerador += ($dx * $dy)
        $denominador += ($dx * $dx)
    }

    if ($denominador -le 0.0) {
        return 0.0
    }

    return [Math]::Round($numerador / $denominador, 2)
}

function Get-ResumoSerie {
    param([double[]]$Valores)

    if ($null -eq $Valores -or $Valores.Count -eq 0) {
        return $null
    }

    $med = ($Valores | Measure-Object -Minimum -Maximum -Average)
    return [ordered]@{
        minimo  = [Math]::Round([double]$med.Minimum, 2)
        mediana = Get-Percentil -Valores $Valores -Percentil 50
        media   = [Math]::Round([double]$med.Average, 2)
        p95     = Get-Percentil -Valores $Valores -Percentil 95
        pico    = [Math]::Round([double]$med.Maximum, 2)
    }
}

function Format-CsvValor {
    param($Valor)
    if ($null -eq $Valor) {
        return ''
    }
    return ([System.Convert]::ToString($Valor, [System.Globalization.CultureInfo]::InvariantCulture))
}

function Stop-ArvorePorPids {
    param([int[]]$PidsRaiz)
    if ($null -eq $PidsRaiz -or $PidsRaiz.Count -eq 0) {
        return
    }
    try {
        $arvore = Get-ArvoreDeProcessos -PidsRaiz $PidsRaiz
        foreach ($item in ($arvore | Sort-Object { [int]$_.ProcessId } -Descending)) {
            Stop-Process -Id ([int]$item.ProcessId) -Force -ErrorAction SilentlyContinue
        }
    }
    catch {
        foreach ($pidItem in $PidsRaiz) {
            Stop-Process -Id $pidItem -Force -ErrorAction SilentlyContinue
        }
    }
}

if (-not (Test-Path -LiteralPath $SaidaDir)) {
    New-Item -ItemType Directory -Path $SaidaDir -Force | Out-Null
}

$iniciadoPeloScript = $false
$pidsAlvo = @()
$nucleosLogicos = [Math]::Max([Environment]::ProcessorCount, 1)

if ($AnexarExistente) {
    $ativos = @(Get-Process -Name 'overtraining-desktop' -ErrorAction SilentlyContinue)
    if ($ativos.Count -eq 0) {
        throw 'Nenhuma instância de overtraining-desktop em execução para anexar (-AnexarExistente).'
    }
    $pidsAlvo = @($ativos | ForEach-Object { [int]$_.Id })
}
else {
    if (-not (Test-Path -LiteralPath $Executavel)) {
        throw "Executável não encontrado: $Executavel"
    }

    # Encerra instâncias anteriores para ensaio isolado
    $existentes = @(Get-Process -Name 'overtraining-desktop' -ErrorAction SilentlyContinue)
    if ($existentes.Count -gt 0) {
        Stop-ArvorePorPids -PidsRaiz @($existentes | ForEach-Object { [int]$_.Id })
        Start-Sleep -Seconds 1
    }

    $exeItem = Get-Item -LiteralPath $Executavel
    $startInfo = New-Object System.Diagnostics.ProcessStartInfo
    $startInfo.FileName = $exeItem.FullName
    $startInfo.WorkingDirectory = $exeItem.DirectoryName
    $startInfo.UseShellExecute = $true

    $proc = [System.Diagnostics.Process]::Start($startInfo)
    if ($null -eq $proc) {
        throw "Falha ao iniciar o processo: $($exeItem.FullName)"
    }

    $iniciadoPeloScript = $true
    $pidsAlvo = @([int]$proc.Id)

    # Aguarda janela válida (até 30s) antes de iniciar a coleta
    $swInit = [System.Diagnostics.Stopwatch]::StartNew()
    $janelaOk = $false
    while ($swInit.ElapsedMilliseconds -lt 30000) {
        if ($proc.HasExited) {
            throw "O processo encerrou durante a inicialização (código $($proc.ExitCode))."
        }
        $proc.Refresh()
        if ($proc.MainWindowHandle -ne [IntPtr]::Zero) {
            $janelaOk = $true
            break
        }
        Start-Sleep -Milliseconds 50
    }
    if (-not $janelaOk) {
        throw 'Tempo limite excedido (30000 ms) aguardando abertura da janela.'
    }
}

$carimboArquivo = (Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmssZ')
$prefixo = "estabilidade-$Cenario-${DuracaoMinutos}min-$carimboArquivo"
$caminhoCsv = Join-Path $SaidaDir "$prefixo.csv"
$caminhoJson = Join-Path $SaidaDir "$prefixo.json"

$utf8SemBom = New-Object System.Text.UTF8Encoding($false)
$cabecalhoCsv = 'timestamp_utc,minutos_decorridos,processos,working_set_mb,private_ws_mb,private_bytes_mb,cpu_percent,handles,threads'
[System.IO.File]::WriteAllText($caminhoCsv, "$cabecalhoCsv`r`n", $utf8SemBom)

$amostras = New-Object System.Collections.Generic.List[object]
$inicioUtc = (Get-Date).ToUniversalTime()
$duracaoTotalSeg = [double]($DuracaoMinutos * 60)
$cronometro = [System.Diagnostics.Stopwatch]::StartNew()
$encerramentoPrematuro = $false

Write-Host ''
Write-Host ("Iniciando monitoramento real: cenario={0}, duracao={1} min, intervalo={2} s" -f $Cenario, $DuracaoMinutos, $IntervaloSegundos) -ForegroundColor Cyan
Write-Host ("CSV em tempo real: {0}" -f $caminhoCsv)

try {
    $indiceAmostra = 0
    while ($true) {
        $agoraSeg = $cronometro.Elapsed.TotalSeconds
        $minutosDecorridos = [Math]::Round($agoraSeg / 60.0, 2)

        # Atualiza lista de processos raiz caso novas janelas ou processos overtraining-desktop sejam abertos no cenário
        $ativosAgora = @(Get-Process -Name 'overtraining-desktop' -ErrorAction SilentlyContinue)
        if ($ativosAgora.Count -eq 0) {
            $encerramentoPrematuro = $true
            Write-Warning "Processo overtraining-desktop não está mais em execução aos $minutosDecorridos min. Encerrando coleta."
            break
        }
        $pidsAtuais = @($ativosAgora | ForEach-Object { [int]$_.Id })

        $arvoreT1 = @(Get-ArvoreDeProcessos -PidsRaiz $pidsAtuais)
        $cpuT1 = Get-MapaTempoCpu100Ns -ProcessosWmi $arvoreT1
        $swCpu = [System.Diagnostics.Stopwatch]::StartNew()
        Start-Sleep -Milliseconds 1000
        $swCpu.Stop()

        $arvoreT2 = @(Get-ArvoreDeProcessos -PidsRaiz $pidsAtuais)
        if ($arvoreT2.Count -eq 0) {
            $encerramentoPrematuro = $true
            Write-Warning "Árvore de processos encerrou durante a coleta aos $minutosDecorridos min."
            break
        }

        $cpuT2 = Get-MapaTempoCpu100Ns -ProcessosWmi $arvoreT2
        $mapaPrivateWs = Get-MapaWorkingSetPrivate
        $intervaloCpuSeg = [Math]::Max($swCpu.Elapsed.TotalSeconds, 0.001)

        $somaWsBytes = 0.0
        $somaPrivateBytes = 0.0
        $somaPrivateWsBytes = 0.0
        $temPrivateWs = $false
        $somaCpuPct = 0.0
        $somaHandles = 0
        $somaThreads = 0

        foreach ($p in $arvoreT2) {
            $procId = [int]$p.ProcessId
            if ($null -ne $p.WorkingSetSize) {
                $somaWsBytes += [double]$p.WorkingSetSize
            }

            if ($null -ne $p.PrivatePageCount -and [double]$p.PrivatePageCount -gt 0) {
                $somaPrivateBytes += [double]$p.PrivatePageCount
            }
            elseif ($null -ne $p.PageFileUsage -and [double]$p.PageFileUsage -gt 0) {
                $somaPrivateBytes += ([double]$p.PageFileUsage * 1024.0)
            }

            if ($mapaPrivateWs.ContainsKey($procId)) {
                $somaPrivateWsBytes += $mapaPrivateWs[$procId]
                $temPrivateWs = $true
            }

            if ($cpuT1.ContainsKey($procId) -and $cpuT2.ContainsKey($procId)) {
                $delta100Ns = $cpuT2[$procId] - $cpuT1[$procId]
                if ($delta100Ns -gt 0) {
                    $deltaSeg = $delta100Ns / 10000000.0
                    $somaCpuPct += (($deltaSeg / ($intervaloCpuSeg * $nucleosLogicos)) * 100.0)
                }
            }

            if ($null -ne $p.HandleCount) { $somaHandles += [int]$p.HandleCount }
            if ($null -ne $p.ThreadCount) { $somaThreads += [int]$p.ThreadCount }
        }

        $tsUtc = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
        $wsMb = Convert-BytesParaMB -Bytes $somaWsBytes
        $privateWsMb = if ($temPrivateWs) { Convert-BytesParaMB -Bytes $somaPrivateWsBytes } else { $null }
        $privateBytesMb = Convert-BytesParaMB -Bytes $somaPrivateBytes
        $cpuPct = [Math]::Round($somaCpuPct, 2)

        $amostra = [PSCustomObject]@{
            timestamp_utc      = $tsUtc
            minutos_decorridos = $minutosDecorridos
            processos          = $arvoreT2.Count
            working_set_mb     = $wsMb
            private_ws_mb      = $privateWsMb
            private_bytes_mb   = $privateBytesMb
            cpu_percent        = $cpuPct
            handles            = $somaHandles
            threads            = $somaThreads
        }
        [void]$amostras.Add($amostra)

        $linhaCsv = (@(
            $tsUtc,
            (Format-CsvValor $minutosDecorridos),
            (Format-CsvValor $arvoreT2.Count),
            (Format-CsvValor $wsMb),
            (Format-CsvValor $privateWsMb),
            (Format-CsvValor $privateBytesMb),
            (Format-CsvValor $cpuPct),
            (Format-CsvValor $somaHandles),
            (Format-CsvValor $somaThreads)
        ) -join ',')

        [System.IO.File]::AppendAllText($caminhoCsv, "$linhaCsv`r`n", $utf8SemBom)

        $indiceAmostra++
        Write-Host ("[{0}] t={1} min | procs={2} | WS={3} MB | PrivWS={4} MB | CPU={5}% | Handles={6}" -f `
            $tsUtc, $minutosDecorridos, $arvoreT2.Count, $wsMb, $(if ($null -ne $privateWsMb) { $privateWsMb } else { 'N/D' }), $cpuPct, $somaHandles)

        if ($cronometro.Elapsed.TotalSeconds -ge $duracaoTotalSeg) {
            break
        }

        $alvoProximoSeg = [Math]::Min($indiceAmostra * $IntervaloSegundos, $duracaoTotalSeg)
        $esperaMs = [int][Math]::Round(($alvoProximoSeg - $cronometro.Elapsed.TotalSeconds) * 1000.0)
        if ($esperaMs -gt 0) {
            Start-Sleep -Milliseconds $esperaMs
        }
    }

    $cronometro.Stop()
    $fimUtc = (Get-Date).ToUniversalTime()

    $lista = @($amostras.ToArray())
    $horas = @($lista | ForEach-Object { [double]$_.minutos_decorridos / 60.0 })
    $serieWs = @($lista | ForEach-Object { [double]$_.working_set_mb })
    $seriePrivateBytes = @($lista | ForEach-Object { [double]$_.private_bytes_mb })
    $serieCpu = @($lista | ForEach-Object { [double]$_.cpu_percent })
    $serieHandles = @($lista | ForEach-Object { [double]$_.handles })
    $serieThreads = @($lista | ForEach-Object { [double]$_.threads })

    $listaComPrivWs = @($lista | Where-Object { $null -ne $_.private_ws_mb })
    $horasPrivWs = @($listaComPrivWs | ForEach-Object { [double]$_.minutos_decorridos / 60.0 })
    $seriePrivWs = @($listaComPrivWs | ForEach-Object { [double]$_.private_ws_mb })

    $taxaWsMbHora = Get-TaxaCrescimentoPorHora -Horas $horas -Valores $serieWs
    $taxaPrivWsMbHora = Get-TaxaCrescimentoPorHora -Horas $horasPrivWs -Valores $seriePrivWs
    $taxaPrivBytesMbHora = Get-TaxaCrescimentoPorHora -Horas $horas -Valores $seriePrivateBytes

    $deltaWsMb = if ($serieWs.Count -ge 2) { [Math]::Round($serieWs[$serieWs.Count - 1] - $serieWs[0], 2) } else { $null }
    $deltaPrivWsMb = if ($seriePrivWs.Count -ge 2) { [Math]::Round($seriePrivWs[$seriePrivWs.Count - 1] - $seriePrivWs[0], 2) } else { $null }

    $resumo = [ordered]@{
        cenario                         = $Cenario
        inicio_utc                      = $inicioUtc.ToString('yyyy-MM-ddTHH:mm:ssZ')
        fim_utc                         = $fimUtc.ToString('yyyy-MM-ddTHH:mm:ssZ')
        duracao_planejada_minutos       = $DuracaoMinutos
        duracao_real_minutos            = [Math]::Round($cronometro.Elapsed.TotalMinutes, 2)
        intervalo_segundos              = $IntervaloSegundos
        amostras_coletadas              = $lista.Count
        encerramento_prematuro          = $encerramentoPrematuro
        maquina                         = $env:COMPUTERNAME
        nucleos_logicos                 = $nucleosLogicos
        executavel                      = if ($AnexarExistente) { '(anexado a instancia existente)' } else { $Executavel }
        arquivo_csv                     = $caminhoCsv
        estatisticas                    = [ordered]@{
            working_set_mb              = Get-ResumoSerie -Valores $serieWs
            private_ws_mb               = Get-ResumoSerie -Valores $seriePrivWs
            private_bytes_mb            = Get-ResumoSerie -Valores $seriePrivateBytes
            cpu_percent                 = Get-ResumoSerie -Valores $serieCpu
            handles                     = Get-ResumoSerie -Valores $serieHandles
            threads                     = Get-ResumoSerie -Valores $serieThreads
        }
        tendencia                       = [ordered]@{
            taxa_crescimento_ws_mb_por_hora            = $taxaWsMbHora
            taxa_crescimento_private_ws_mb_por_hora    = $taxaPrivWsMbHora
            taxa_crescimento_private_bytes_mb_por_hora = $taxaPrivBytesMbHora
            delta_ws_mb                                = $deltaWsMb
            delta_private_ws_mb                        = $deltaPrivWsMb
        }
    }

    [System.IO.File]::WriteAllText($caminhoJson, ($resumo | ConvertTo-Json -Depth 6), $utf8SemBom)

    Write-Host ''
    Write-Host '=== Resumo de Estabilidade ===' -ForegroundColor Cyan
    Write-Host ("Cenario         : {0} ({1} min reais, {2} amostras)" -f $Cenario, $resumo.duracao_real_minutos, $lista.Count)
    if ($null -ne $resumo.estatisticas.working_set_mb) {
        Write-Host ("Working Set     : mediana={0} MB | p95={1} MB | pico={2} MB | taxa={3} MB/h" -f `
            $resumo.estatisticas.working_set_mb.mediana,
            $resumo.estatisticas.working_set_mb.p95,
            $resumo.estatisticas.working_set_mb.pico,
            $taxaWsMbHora)
    }
    if ($null -ne $resumo.estatisticas.private_ws_mb) {
        Write-Host ("Private WS      : mediana={0} MB | p95={1} MB | pico={2} MB | taxa={3} MB/h" -f `
            $resumo.estatisticas.private_ws_mb.mediana,
            $resumo.estatisticas.private_ws_mb.p95,
            $resumo.estatisticas.private_ws_mb.pico,
            $taxaPrivWsMbHora)
    }
    Write-Host ("CSV salvo em    : {0}" -f $caminhoCsv)
    Write-Host ("JSON salvo em   : {0}" -f $caminhoJson)
}
finally {
    if ($iniciadoPeloScript -and $pidsAlvo.Count -gt 0) {
        Stop-ArvorePorPids -PidsRaiz $pidsAlvo
    }
}
