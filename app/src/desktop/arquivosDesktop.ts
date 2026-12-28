import { ehDesktop } from '../plataforma/ambiente';
import { invocarComandoDesktop } from '../plataforma/ponteDesktop';

export interface FiltroArquivoDesktop {
  nome: string;
  extensoes: string[];
}

export interface OpcoesSelecionarArquivosDesktop {
  multiplos?: boolean;
  filtros?: FiltroArquivoDesktop[];
}

export interface ArquivoSelecionadoDesktop {
  arquivoId: string;
  nome: string;
  tamanhoBytes?: number;
  extensao?: string;
}

export interface ResultadoSelecionarArquivosDesktop {
  cancelado: boolean;
  arquivos: ArquivoSelecionadoDesktop[];
}

export interface OpcoesSalvarArquivoComoDesktop {
  /** Nome padrão sugerido (nunca deve conter nome de aluno ou dado pessoal). */
  nomePadrao: string;
  extensao: string;
  conteudoBase64: string;
}

export interface ResultadoSalvarArquivoComoDesktop {
  salvo: boolean;
  caminhoId?: string;
  cancelado?: boolean;
}

export interface OpcoesLerBlocoArquivoDesktop {
  deslocamento?: number;
  tamanhoBloco?: number;
  operacaoId?: string;
}

export interface BlocoArquivoDesktop {
  dadosBase64: string;
  bytesLidos: number;
  fimDoArquivo: boolean;
  proximoDeslocamento: number;
  operacaoId?: string;
}

export interface ResultadoOtimizarImagemDesktop {
  conteudoBase64: string;
  largura?: number;
  altura?: number;
  mimeType?: string;
}

const PREFIXOS_SEGUROS = new Set([
  'treino',
  'dieta',
  'contrato',
  'cartao',
  'avaliacao',
  'mobilidade',
  'cargas',
  'lista-de-compras',
  'termos',
  'comprovante',
  'relatorio',
  'exportacao',
  'documento',
  'planilha',
  'backup',
  'foto',
  'imagem',
]);

const NOMES_RESERVADOS_WINDOWS = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  'com1',
  'com2',
  'com3',
  'com4',
  'com5',
  'com6',
  'com7',
  'com8',
  'com9',
  'lpt1',
  'lpt2',
  'lpt3',
  'lpt4',
  'lpt5',
  'lpt6',
  'lpt7',
  'lpt8',
  'lpt9',
]);

const ALFABETO_BASE64 =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function formatarDataIsoCurta(data: Date): string {
  const ano = data.getUTCFullYear();
  const mes = String(data.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(data.getUTCDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function limparExtensao(extensao: string): string {
  const limpa = extensao
    .trim()
    .toLowerCase()
    .replace(/^\.+/, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 10);
  return limpa || 'bin';
}

function normalizarTokenPrefixo(entrada: string, extensaoLimpa: string): string {
  let texto = entrada
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Remove extensão repetida ao final (ex.: "overtraining-contrato.pdf")
  if (extensaoLimpa && texto.endsWith(`.${extensaoLimpa}`)) {
    texto = texto.slice(0, -(extensaoLimpa.length + 1));
  }

  // Remove prefixo do produto e possível sufixo de data já embutido
  texto = texto
    .replace(/^overtraining[-_\s]+/, '')
    .replace(/[-_\s]\d{4}-\d{2}-\d{2}$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!texto || NOMES_RESERVADOS_WINDOWS.has(texto)) {
    return 'documento';
  }
  return PREFIXOS_SEGUROS.has(texto) ? texto : 'documento';
}

/**
 * Gera um nome de arquivo seguro e livre de dados pessoais (LGPD) e caracteres reservados do Windows/macOS.
 * Exemplo: `sanitizarNomeArquivoExportacao('treino', 'pdf')` -> `'overtraining-treino-2026-12-23.pdf'`.
 */
export function sanitizarNomeArquivoExportacao(
  prefixo: string,
  extensao: string,
  data: Date = new Date(),
): string {
  const extLimpa = limparExtensao(extensao);
  const tipoSeguro = normalizarTokenPrefixo(prefixo, extLimpa);
  const carimbo = formatarDataIsoCurta(data);
  return `overtraining-${tipoSeguro}-${carimbo}.${extLimpa}`;
}

/**
 * Normaliza um `nomePadrao` fixo (ex.: `overtraining-contrato.pdf`) garantindo que nunca carregue
 * caracteres inválidos, travessia de diretório ou nomes reservados do Windows.
 */
function sanitizarNomePadraoFixo(nomePadrao: string, extensao: string): string {
  const extLimpa = limparExtensao(extensao);
  const tipoSeguro = normalizarTokenPrefixo(nomePadrao, extLimpa);
  return `overtraining-${tipoSeguro}.${extLimpa}`;
}

/**
 * Codifica bytes arbitrários em base64 preservando os bytes originais intactos (sem depender de `btoa`/`Buffer`).
 */
export function bytesParaBase64(bytes: Uint8Array): string {
  let saida = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    saida += ALFABETO_BASE64[(n >> 18) & 63] + ALFABETO_BASE64[(n >> 12) & 63];
    saida += i + 1 < bytes.length ? ALFABETO_BASE64[(n >> 6) & 63] : '=';
    saida += i + 2 < bytes.length ? ALFABETO_BASE64[n & 63] : '=';
  }
  return saida;
}

/**
 * Converte um `Blob` em string base64 preservando todos os bytes originais.
 */
export async function blobParaBase64(blob: Blob): Promise<string> {
  if (typeof blob.arrayBuffer === 'function') {
    const buffer = await blob.arrayBuffer();
    return bytesParaBase64(new Uint8Array(buffer));
  }
  return new Promise<string>((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onerror = () => rejeitar(new Error('Não foi possível ler o arquivo para exportação.'));
    leitor.onload = () => {
      const resultado = typeof leitor.result === 'string' ? leitor.result : '';
      const indiceVirgula = resultado.indexOf(',');
      resolver(indiceVirgula >= 0 ? resultado.slice(indiceVirgula + 1) : resultado);
    };
    leitor.readAsDataURL(blob);
  });
}

/**
 * Abre o seletor nativo de arquivos do aplicativo desktop (`arquivos_selecionar`).
 * Fora do desktop, retorna `{ cancelado: true, arquivos: [] }`.
 */
export async function selecionarArquivosDesktop(
  opcoes: OpcoesSelecionarArquivosDesktop = {},
): Promise<ResultadoSelecionarArquivosDesktop> {
  if (!ehDesktop()) {
    return { cancelado: true, arquivos: [] };
  }

  return invocarComandoDesktop<ResultadoSelecionarArquivosDesktop>('arquivos_selecionar', {
    multiplos: Boolean(opcoes.multiplos),
    filtros: opcoes.filtros ?? [],
  });
}

/**
 * Salva um arquivo em base64 pelo diálogo nativo "Salvar como" do desktop (`arquivos_salvar_como`).
 * O nome padrão é sanitizado para impedir dados pessoais ou caracteres reservados.
 * Fora do desktop, retorna `{ salvo: false, cancelado: false }`.
 */
export async function salvarArquivoComoDesktop(
  opcoes: OpcoesSalvarArquivoComoDesktop,
): Promise<ResultadoSalvarArquivoComoDesktop> {
  if (!ehDesktop()) {
    return { salvo: false, cancelado: false };
  }

  const extLimpa = limparExtensao(opcoes.extensao);
  const nomeSeguro = sanitizarNomePadraoFixo(opcoes.nomePadrao, extLimpa);

  return invocarComandoDesktop<ResultadoSalvarArquivoComoDesktop>('arquivos_salvar_como', {
    nomePadrao: nomeSeguro,
    extensao: extLimpa,
    conteudoBase64: opcoes.conteudoBase64,
  });
}

/**
 * Revela um arquivo previamente salvo no gerenciador de arquivos do sistema (`arquivos_mostrar_na_pasta`).
 * Fora do desktop, retorna `false`.
 */
export async function mostrarNaPastaDesktop(caminhoId: string): Promise<boolean> {
  if (!ehDesktop() || !caminhoId.trim()) {
    return false;
  }

  await invocarComandoDesktop<void>('arquivos_mostrar_na_pasta', {
    caminhoId: caminhoId.trim(),
  });
  return true;
}

/**
 * Lê um arquivo selecionado em blocos pelo backend desktop (`arquivos_ler_bloco`).
 */
export async function lerArquivoEmBlocosDesktop(
  arquivoId: string,
  opcoes: OpcoesLerBlocoArquivoDesktop = {},
): Promise<BlocoArquivoDesktop> {
  return invocarComandoDesktop<BlocoArquivoDesktop>('arquivos_ler_bloco', {
    arquivoId: arquivoId.trim(),
    deslocamento: opcoes.deslocamento ?? 0,
    tamanhoBloco: opcoes.tamanhoBloco,
    operacaoId: opcoes.operacaoId,
  });
}

/**
 * Cancela uma operação de leitura/exportação em andamento no backend desktop (`arquivos_cancelar`).
 * Fora do desktop, retorna `false`.
 */
export async function cancelarOperacaoArquivoDesktop(operacaoId: string): Promise<boolean> {
  if (!ehDesktop() || !operacaoId.trim()) {
    return false;
  }

  await invocarComandoDesktop<void>('arquivos_cancelar', {
    operacaoId: operacaoId.trim(),
  });
  return true;
}

/**
 * Otimiza e redimensiona uma imagem no backend nativo do desktop (`arquivos_otimizar_imagem`).
 * Fora do desktop, devolve o conteúdo original sem alteração.
 */
export async function otimizarImagemDesktop(
  conteudoBase64: string,
  larguraMaxima?: number,
): Promise<ResultadoOtimizarImagemDesktop> {
  if (!ehDesktop()) {
    return { conteudoBase64 };
  }

  return invocarComandoDesktop<ResultadoOtimizarImagemDesktop>('arquivos_otimizar_imagem', {
    conteudoBase64,
    larguraMaxima,
  });
}
