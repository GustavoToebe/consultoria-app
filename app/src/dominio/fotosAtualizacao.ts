import type { PerguntaAtualizacao, RespostaAtualizacao } from '../api/tipos';
import { LIMITES_QUESTIONARIO, maximoDeFotos } from './questionario';

/**
 * Fotos da atualização: regras puras (sem câmera, arquivo nem rede). Os limites do servidor valem de qualquer forma;
 * aqui o app só evita mandar o que seria recusado.
 */
export const LIMITES_FOTO = {
  /** Maior lado da foto depois de reduzida. */
  ladoMaximo: 1600,
  /** O mesmo teto do servidor (cabe no corpo de 1 MiB junto do restante da requisição). */
  bytesMaximo: 1_000_000,
} as const;

export const TEXTO_FOTOS_INDISPONIVEIS = 'Fotos ainda não disponíveis.';
export const TEXTO_FOTOS_SEM_CONEXAO = 'Conecte-se à internet para anexar fotos.';

/** Tentativas de reduzir a foto até caber em `bytesMaximo`: da melhor para a pior qualidade, nunca ampliando. */
export interface Reducao { lado: number; qualidade: number }

const LADOS = [LIMITES_FOTO.ladoMaximo, 1200, 900, 640];
const QUALIDADES = [0.85, 0.7, 0.55];

/** `lados`: do maior para o menor (a foto de perfil usa os dela, menores). */
export function reducoesDeFoto(largura: number, altura: number, lados: readonly number[] = LADOS): Reducao[] {
  const maior = Math.max(largura, altura);
  // Foto já pequena: o primeiro lado é o dela mesma (só reencoda, o que tira o EXIF).
  const ladosUsados = [...new Set(lados.map((l) => Math.min(l, maior)))].filter((l) => l > 0);
  const tentativas: Reducao[] = [];
  for (const lado of ladosUsados) for (const qualidade of QUALIDADES) tentativas.push({ lado, qualidade });
  return tentativas;
}

/** Ação de redimensionar para o maior lado ficar em `lado` (a outra medida acompanha); `null` se já cabe. */
export function redimensionamento(largura: number, altura: number, lado: number): { width: number } | { height: number } | null {
  if (!(largura > 0) || !(altura > 0) || Math.max(largura, altura) <= lado) return null;
  return largura >= altura ? { width: lado } : { height: lado };
}

/** Ids de fotos enviadas guardados na resposta de uma pergunta FOTOS (qualquer outra coisa vira lista vazia). */
export function idsDeFotos(valor: RespostaAtualizacao | undefined): string[] {
  return Array.isArray(valor) ? valor.filter((v): v is string => typeof v === 'string') : [];
}

/** Quantas fotos a pergunta ainda aceita (já enviadas + ainda no aparelho contam juntas). */
export function vagasDeFoto(enviadas: number, locais: number, maximo: number = LIMITES_QUESTIONARIO.fotosPorPergunta) {
  return Math.max(0, maximo - enviadas - locais);
}

/**
 * Como o seletor abre. Galeria com mais de uma vaga marca várias de uma vez, até as vagas que restam. Câmera e a
 * última vaga continuam uma foto por vez.
 */
export function selecaoDeFotos(origem: 'galeria' | 'camera' | 'arquivos', vagas: number): { varias: boolean; limite: number } {
  const limite = Math.max(1, Math.floor(vagas));
  const varias = origem !== 'camera' && limite > 1;
  return { varias, limite: varias ? limite : 1 };
}

/**
 * Fotos que a pergunta aceita no aparelho: o `max` dela (`maximoDeFotos`, a mesma regra da validação), nunca acima
 * do teto que o servidor informou. Cada pergunta FOTOS tem o seu (frente, costas e lado com uma foto cada, por exemplo).
 */
export function fotosAceitas(maxDaPergunta: number | undefined, tetoDoServidor: number = LIMITES_QUESTIONARIO.fotosPorPergunta) {
  return Math.max(1, Math.min(maximoDeFotos({ max: maxDaPergunta }), tetoDoServidor));
}

/** Texto fixo do guia ao aluno (D5): só aponta o lugar, nunca opina sobre o corpo. */
export const TEXTO_DO_GUIA = 'Tire a foto no lugar indicado.';

/** Nome do lugar da foto de posição `i` (a foto i é o lugar i); sem lugar correspondente, o rótulo da pergunta. */
export function lugarDaFoto(p: Pick<PerguntaAtualizacao, 'rotulo' | 'lugares'>, i: number): string {
  return p.lugares?.[i]?.trim() || p.rotulo.trim() || 'Fotos';
}

export interface EspacoDeFoto<T> {
  nome: string;
  item: T | null;
  /** O primeiro espaço vazio: é ele que recebe a próxima foto. */
  proximo: boolean;
  /** Só a última foto sai: tirar uma do meio passaria as seguintes para o lugar errado. */
  removivel: boolean;
}

/**
 * Guia da pergunta com `lugares`: um espaço por lugar, na ordem, sem buraco (o aluno preenche em ordem). Foto além dos
 * lugares (questionário mudou depois do rascunho) continua aparecendo, com o rótulo da pergunta, e pode sair.
 */
export function espacosDasFotos<T>(p: Pick<PerguntaAtualizacao, 'rotulo' | 'lugares'>, itens: readonly T[]): EspacoDeFoto<T>[] {
  const total = Math.max(p.lugares?.length ?? 0, itens.length);
  return Array.from({ length: total }, (_, i) => ({
    nome: lugarDaFoto(p, i), item: itens[i] ?? null, proximo: i === itens.length, removivel: i === itens.length - 1,
  }));
}

export function contagemDeFotos(total: number, maximo: number) {
  return `${total} de ${maximo} ${maximo === 1 ? 'foto' : 'fotos'}`;
}

/** Guarda ou tira um nome de arquivo local de uma pergunta, sem mexer nas outras. */
export function comFotoLocal(mapa: Record<string, string[]> | undefined, perguntaId: string, nome: string) {
  return { ...mapa, [perguntaId]: [...(mapa?.[perguntaId] ?? []), nome] };
}

export function semFotoLocal(mapa: Record<string, string[]> | undefined, perguntaId: string, nome: string) {
  const resto = (mapa?.[perguntaId] ?? []).filter((n) => n !== nome);
  const novo = { ...mapa };
  if (resto.length) novo[perguntaId] = resto;
  else delete novo[perguntaId];
  return novo;
}

/**
 * Troca um item (nome local ou id enviado) por outro no MESMO lugar da lista: a foto ajustada continua sendo a do mesmo
 * lugar (frente, lado, costas). Sem o item antigo, a lista volta igual.
 */
export function trocarNaLista(lista: readonly string[], antigo: string, novo: string): string[] {
  return lista.map((item) => (item === antigo ? novo : item));
}

/** Troca um nome local por outro na pergunta, no mesmo lugar, sem mexer nas outras perguntas. */
export function trocarFotoLocal(mapa: Record<string, string[]> | undefined, perguntaId: string, antigo: string, novo: string) {
  return { ...mapa, [perguntaId]: trocarNaLista(mapa?.[perguntaId] ?? [], antigo, novo) };
}

/** Todos os nomes locais do rascunho, para apagar os arquivos. */
export const todasAsFotosLocais = (mapa: Record<string, string[]> | undefined) => Object.values(mapa ?? {}).flat();

/** Texto do erro do envio de foto, no tom do app (a API manda mensagens próprias para os casos que ela conhece). */
export const MENSAGEM_FOTO_NAO_LIDA = 'Não foi possível ler esta foto. Escolha outra.';
export const MENSAGEM_FORMATO_NAO_ACEITO = 'Este formato de foto não é aceito. Tente uma foto em JPG ou PNG.';

/** O teto real de bytes do envio, escrito ("300 KB", "1 MB"). */
export function mensagemFotoGrande(bytesMaximo: number = LIMITES_FOTO.bytesMaximo) {
  const limite = bytesMaximo >= 1_000_000 ? `${(bytesMaximo / 1_000_000).toLocaleString('pt-BR')} MB` : `${Math.round(bytesMaximo / 1000)} KB`;
  return `Esta foto passou de ${limite} mesmo depois de reduzida. Escolha outra.`;
}

/**
 * Foto HEIC aberta no navegador: 50 MP cobre o modo de 50 MP das câmeras, decodificado bloco a bloco (`blocosDaFoto`).
 * Acima disso (o modo de 200 MP) a espera no celular fica longa demais, e a HEIC sem blocos ainda abre inteira na memória.
 */
export const MEGAPIXELS_MAXIMOS_HEIC = 50;
export const MENSAGEM_HEIC_GRANDE = `Esta foto passa de ${MEGAPIXELS_MAXIMOS_HEIC} megapixels e não dá para abrir aqui. Use o modo padrão da câmera ou escolha outra.`;

export type FormatoDaFoto = 'heif' | 'jpeg' | 'png' | 'webp' | 'gif';
const MARCAS_HEIF = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'heif', 'mif1', 'msf1']);

/**
 * Formato pelos primeiros bytes do arquivo (o tipo e o nome que o navegador informa variam: o Chrome do Android pode
 * mandar `image/heif` ou nada). HEIF: caixa `ftyp` com uma marca HEIC/HEIF. `null` = formato que não conhecemos.
 */
export function formatoPelaAssinatura(b: Uint8Array): FormatoDaFoto | null {
  const texto = (inicio: number, fim: number) => String.fromCharCode(...b.slice(inicio, fim));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x89 && texto(1, 4) === 'PNG') return 'png';
  if (texto(0, 4) === 'RIFF' && texto(8, 12) === 'WEBP') return 'webp';
  if (texto(0, 4) === 'GIF8') return 'gif';
  if (texto(4, 8) === 'ftyp') {
    // A marca principal e as compatíveis (de 4 em 4 bytes, até o fim da caixa ftyp).
    const fim = Math.min(b.length, (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]);
    for (let i = 8; i + 4 <= fim; i += 4) if (i !== 12 && MARCAS_HEIF.has(texto(i, i + 4))) return 'heif';
  }
  return null;
}

/** Medidas para o maior lado caber em `lado`, sem ampliar. */
export function medidasReduzidas(largura: number, altura: number, lado: number) {
  const fator = Math.min(1, lado / Math.max(largura, altura));
  return { width: Math.max(1, Math.round(largura * fator)), height: Math.max(1, Math.round(altura * fator)) };
}
