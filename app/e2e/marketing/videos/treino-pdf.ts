import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Converte cada página de um PDF em PNG com o leitor de PDF do próprio Windows (`Windows.Data.Pdf`, pelo PowerShell), sem
 * dependência nova e sem nada sair da máquina. Devolve os PNGs na ordem das páginas, com `largura`×`altura` px.
 * shortcut: só roda no Windows (a máquina das capturas); em outro sistema, trocar por pdf.js ou pdftoppm.
 */
export function paginasDoPdfEmPng(pdf: Buffer, largura: number, altura: number): Buffer[] {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'pdf-treino-'));
  try {
    const arquivoPdf = path.join(pasta, 'treino.pdf');
    fs.writeFileSync(arquivoPdf, pdf);
    const script = path.join(pasta, 'paginas.ps1');
    fs.writeFileSync(script, SCRIPT, 'utf8');
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, arquivoPdf, pasta, String(largura), String(altura)], {
      stdio: 'pipe',
      timeout: 60_000,
    });
    const paginas = fs.readdirSync(pasta).filter((n) => /^pagina-\d+\.png$/.test(n)).sort();
    if (!paginas.length) throw new Error('O Windows não converteu nenhuma página do PDF.');
    return paginas.map((n) => fs.readFileSync(path.join(pasta, n)));
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
}

const SCRIPT = String.raw`
param([string]$Pdf, [string]$Pasta, [int]$Largura, [int]$Altura)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$metodos = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$comResultado = $metodos | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation${'`'}1' } | Select-Object -First 1
$semResultado = $metodos | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
function Esperar($op, [Type]$tipo) { $t = $comResultado.MakeGenericMethod($tipo).Invoke($null, @($op)); $t.Wait(); $t.Result }
function EsperarAcao($op) { $semResultado.Invoke($null, @($op)).Wait() }
[Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.StorageFolder, Windows.Storage, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime] | Out-Null
$arquivo = Esperar ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Pdf)) ([Windows.Storage.StorageFile])
$doc = Esperar ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($arquivo)) ([Windows.Data.Pdf.PdfDocument])
$destino = Esperar ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync($Pasta)) ([Windows.Storage.StorageFolder])
for ($i = 0; $i -lt $doc.PageCount; $i++) {
  $pagina = $doc.GetPage($i)
  $nome = 'pagina-{0:D2}.png' -f ($i + 1)
  $saida = Esperar ($destino.CreateFileAsync($nome, [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
  $fluxo = Esperar ($saida.OpenAsync([Windows.Storage.FileAccessMode]::ReadWrite)) ([Windows.Storage.Streams.IRandomAccessStream])
  $opcoes = New-Object Windows.Data.Pdf.PdfPageRenderOptions
  $opcoes.DestinationWidth = $Largura
  $opcoes.DestinationHeight = $Altura
  EsperarAcao ($pagina.RenderToStreamAsync($fluxo, $opcoes))
  $fluxo.Dispose()
  $pagina.Dispose()
}
`;
