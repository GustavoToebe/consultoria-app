import type { FotoDaLinha } from '../api/tipos';
import { alinhar, marcasServem, type Marcas } from './alinhamento';
import type { FormatoDaArte } from './arte';
import {
  datasDaPosicao,
  fotoEmUso,
  imagensPorPose,
  MAXIMO_DATAS,
  MINIMO_DATAS,
  primeiraEUltima,
  type ImagemDaComparacao,
  type MolduraDaImagem,
  type PosicaoDasFotos,
} from './comparacaoDeFotos';
import { ajustePadrao, ehPadrao, type Enquadramento, type Tamanho } from './enquadramento';

/** O que o treinador escolheu na folha "Criar imagem". Vive só na ficha aberta: nada é salvo no aparelho nem no servidor. */
export interface RascunhoDaImagem {
  pose: string | null;
  /** Da esquerda para a direita, de 2 a 4. Vazio = a primeira e a última data da pose. */
  fotoIds: string[];
  /** Uma imagem para cada pose com foto nas duas datas. */
  porPose: boolean;
  formato: FormatoDaArte;
  todosOsFormatos: boolean;
  moldura: MolduraDaImagem | null;
  /** `null` = acompanha o intervalo das fotos; vazio = sem título. */
  titulo: string | null;
  etiquetas: boolean;
  ajustes: Record<string, Enquadramento>;
  /** Pontos do "Alinhar corpos" por fotoId, em fração da foto sem giro. Só no rascunho: nunca vão ao servidor nem a log. */
  marcas: Record<string, Marcas>;
  /** "Ver a foto inteira", por chave da imagem: a foto que dá a proporção do quadro. Ler só por `fotoInteiraDa`. */
  fotoInteira: Record<string, string>;
  /** "Mexer nas duas juntas". */
  juntas: boolean;
}

export const RASCUNHO_NOVO: RascunhoDaImagem = {
  pose: null, fotoIds: [], porPose: false, formato: 'QUADRADO', todosOsFormatos: false, moldura: 'MARCA', titulo: null, etiquetas: true, ajustes: {}, marcas: {}, fotoInteira: {}, juntas: false,
};

/** Antes e depois pedem a mesma pose em duas datas. */
export function poseServe(pose: PosicaoDasFotos): boolean {
  return datasDaPosicao(pose.fotos).length >= MINIMO_DATAS;
}

/** A primeira e a última data da pose, com a primeira foto de cada uma. */
function escolhaInicial(pose: PosicaoDasFotos): FotoDaLinha[] {
  return primeiraEUltima(datasDaPosicao(pose.fotos)).flatMap((data) => fotoEmUso(pose.fotos, data) ?? []);
}

export interface EscolhaDaImagem {
  pose: PosicaoDasFotos;
  /** Da esquerda para a direita. */
  fotos: FotoDaLinha[];
  /** As imagens que "uma por pose" faria; menos de duas = a opção não aparece. */
  porPose: ImagemDaComparacao[];
  /** As que vão sair. */
  imagens: ImagemDaComparacao[];
}

/** O rascunho sobre as fotos de agora: foto excluída ou pose que saiu da lista não quebra, volta à escolha inicial. */
export function escolhaDoRascunho(poses: readonly PosicaoDasFotos[], r: RascunhoDaImagem): EscolhaDaImagem | null {
  const servem = poses.filter(poseServe);
  const pose = servem.find((p) => p.chave === r.pose) ?? servem[0];
  if (!pose) return null;
  const achadas = r.fotoIds.flatMap((id) => pose.fotos.find((f) => f.fotoId === id) ?? []);
  const fotos = achadas.length >= MINIMO_DATAS ? achadas : escolhaInicial(pose);
  const porPose = fotos.length === 2 ? imagensPorPose(poses, fotos[0].data, fotos[1].data) : [];
  const unica = [{ chave: 'unica', rotulo: pose.rotulo, fotos }];
  return { pose, fotos, porPose, imagens: r.porPose && porPose.length > 1 ? porPose : unica };
}

/** Põe a foto no lugar; se ela já está em outro, as duas trocam. */
export function trocarFoto(fotoIds: readonly string[], lugar: number, fotoId: string): string[] {
  const outro = fotoIds.indexOf(fotoId);
  return fotoIds.map((id, i) => (i === lugar ? fotoId : i === outro ? fotoIds[lugar] : id));
}

/** Mais uma foto, à direita: a mais antiga da pose que ainda não entrou, numa data nova se houver. `null` = não cabe ou não há. */
export function fotoParaAdicionar(pose: PosicaoDasFotos, escolhidas: readonly FotoDaLinha[]): FotoDaLinha | null {
  if (escolhidas.length >= MAXIMO_DATAS) return null;
  const livres = pose.fotos.filter((f) => !escolhidas.some((e) => e.fotoId === f.fotoId));
  return livres.find((f) => !escolhidas.some((e) => e.data === f.data)) ?? livres[0] ?? null;
}

function sem<T>(mapa: Readonly<Record<string, T>>, ...chaves: readonly string[]): Record<string, T> {
  return Object.fromEntries(Object.entries(mapa).filter(([chave]) => !chaves.includes(chave)));
}

/** Grava o ajuste da foto; o padrão não ocupa lugar no mapa. */
export function comAjuste(ajustes: Readonly<Record<string, Enquadramento>>, fotoId: string, e: Enquadramento): Record<string, Enquadramento> {
  return ehPadrao(e) ? sem(ajustes, fotoId) : { ...ajustes, [fotoId]: e };
}

/** A foto do "Ver a foto inteira" desta imagem. Se ela saiu da imagem (troca de foto ou de pose), a opção não vale: o servidor recusaria. */
export function fotoInteiraDa(r: RascunhoDaImagem, imagem: ImagemDaComparacao): string | undefined {
  const id = r.fotoInteira[imagem.chave];
  return imagem.fotos.some((f) => f.fotoId === id) ? id : undefined;
}

/** As que o passo a passo pede, na ordem da imagem: sem pontos, ou com pontos que o giro de agora deixou sem sentido. */
export function fotosAMarcar(r: RascunhoDaImagem, imagem: ImagemDaComparacao): string[] {
  return imagem.fotos.map((f) => f.fotoId).filter((id) => !r.marcas[id] || !marcasServem(r.marcas[id], r.ajustes[id]?.rotacao ?? 0));
}

/**
 * "Alinhar corpos" (e marcar ou mover um ponto): substitui o ajuste das fotos da imagem, desliga o "Ver a foto inteira" dela
 * e liga "juntas". `quadro` é o de uma foto na arte **sem** a foto inteira e já com os giros de agora (só a proporção
 * importa). `null` = falta ponto (`fotosAMarcar`) ou tamanho de alguma foto.
 */
export function alinharImagem(
  r: RascunhoDaImagem, imagem: ImagemDaComparacao, quadro: Tamanho, tamanhos: Readonly<Record<string, Tamanho>>,
): { rascunho: RascunhoDaImagem; aproximado: boolean } | null {
  if (fotosAMarcar(r, imagem).length > 0 || imagem.fotos.some((f) => !tamanhos[f.fotoId])) return null;
  const resultado = alinhar(quadro, imagem.fotos.map(({ fotoId }) => ({
    foto: tamanhos[fotoId], rotacao: r.ajustes[fotoId]?.rotacao ?? 0, marcas: r.marcas[fotoId],
  })));
  if (!resultado) return null;
  const ajustes = imagem.fotos.reduce((mapa, f, i) => comAjuste(mapa, f.fotoId, resultado.ajustes[i]), r.ajustes);
  return { rascunho: { ...r, ajustes, fotoInteira: sem(r.fotoInteira, imagem.chave), juntas: true }, aproximado: resultado.aproximado };
}

/** Depois de girar ou trocar foto: realinha sozinho, sem mexer em "juntas". Com "Ver a foto inteira" ligada, não recalcula. */
export function realinharImagem(...args: Parameters<typeof alinharImagem>): ReturnType<typeof alinharImagem> {
  const [r, imagem] = args;
  const resultado = fotoInteiraDa(r, imagem) ? null : alinharImagem(...args);
  return resultado && { ...resultado, rascunho: { ...resultado.rascunho, juntas: r.juntas } };
}

/** Liga (com a foto escolhida, que volta ao padrão mantendo o giro; "juntas" desliga) ou desliga (`null`, sem realinhar). */
export function verFotoInteira(r: RascunhoDaImagem, chave: string, fotoId: string | null): RascunhoDaImagem {
  if (fotoId === null) return { ...r, fotoInteira: sem(r.fotoInteira, chave) };
  const padrao = { ...ajustePadrao(), rotacao: r.ajustes[fotoId]?.rotacao ?? 0 };
  return { ...r, ajustes: comAjuste(r.ajustes, fotoId, padrao), fotoInteira: { ...r.fotoInteira, [chave]: fotoId }, juntas: false };
}

/** "Restaurar": ajuste padrão e sem pontos, para um giro depois não realinhar sozinho. Com "juntas", passe todas as da imagem. */
export function restaurarFotos(r: RascunhoDaImagem, fotoIds: readonly string[]): RascunhoDaImagem {
  return { ...r, ajustes: sem(r.ajustes, ...fotoIds), marcas: sem(r.marcas, ...fotoIds) };
}
