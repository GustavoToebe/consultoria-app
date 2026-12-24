import type { FotoDaLinha } from '../api/tipos';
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
import type { Enquadramento } from './enquadramento';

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
}

export const RASCUNHO_NOVO: RascunhoDaImagem = {
  pose: null, fotoIds: [], porPose: false, formato: 'QUADRADO', todosOsFormatos: false, moldura: 'MARCA', titulo: null, etiquetas: true, ajustes: {},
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
