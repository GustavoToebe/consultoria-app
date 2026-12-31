import { ImageManipulator } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { doMesmoDono } from '../api/dono';
import {
  apagarFotoPendenteDaEquipe, apagarFotoPendenteDoMural, baixarFotoDoMuralDaEquipe, baixarFotoDoMuralDoAluno, enviarCapa,
  enviarFotoDoMural, enviarFotoDoMuralDaEquipe,
} from '../api/comunidade';
import { anexarFoto } from '../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { apagarTemporaria } from '../aluno/atualizacao/fotos/fotosLocais';
import { escolherFoto, type FotoPronta, type OrigemDaFoto, prepararFoto } from '../aluno/atualizacao/fotos/prepararFoto';
import { LIMITES_FOTO_DO_MURAL, type PapelNoMural } from '../dominio/comunidade';

/**
 * Escolhe uma foto (galeria ou câmera), reduz (JPEG, sem EXIF), envia como pendente e devolve o id; `null` se a pessoa
 * desistiu. `FotoRecusada` e os 422 da API sobem para a tela mostrar junto das fotos. Nada fica no aparelho.
 */
async function escolherEEnviar(origem: OrigemDaFoto, enviar: (dados: FormData) => Promise<{ id: string }>): Promise<string | null> {
  const meu = doMesmoDono();
  const pronta = await escolherFoto(origem, LIMITES_FOTO_DO_MURAL);
  return pronta ? enviarPronta(pronta, enviar, meu) : null;
}

async function enviarPronta(pronta: FotoPronta, enviar: (dados: FormData) => Promise<{ id: string }>, meu: ReturnType<typeof doMesmoDono>): Promise<string> {
  try {
    const dados = new FormData();
    // Sem fetch da blob: na web (a CSP recusa): o JPEG já vem em memória.
    await anexarFoto(dados, pronta);
    return (await meu(() => enviar(dados))).id;
  } finally {
    if (Platform.OS !== 'web') await apagarTemporaria(pronta.uri);
  }
}

/** As rotas da foto pendente do mural por papel (C36): enviar, apagar e ver a miniatura. */
export const rotasDaFotoDoMural = {
  aluno: { enviar: enviarFotoDoMural, apagar: apagarFotoPendenteDoMural, baixar: baixarFotoDoMuralDoAluno },
  equipe: { enviar: enviarFotoDoMuralDaEquipe, apagar: apagarFotoPendenteDaEquipe, baixar: baixarFotoDoMuralDaEquipe },
} as const satisfies Record<PapelNoMural, unknown>;

export const escolherEEnviarFotoDoMural = (origem: OrigemDaFoto, papel: PapelNoMural) =>
  escolherEEnviar(origem, rotasDaFotoDoMural[papel].enviar);

/** A capa do vídeo (post ou aulão) segue as mesmas regras da foto do mural: JPEG, 1600 px, 300 KB. */
export const escolherEEnviarCapa = (origem: OrigemDaFoto) => escolherEEnviar(origem, enviarCapa);

/**
 * Uma imagem que já está no app (`data:` ou arquivo do aparelho: o cartão do treino, a cópia de uma foto do treino) vai ao
 * mural pelo mesmo caminho da foto escolhida: reduzida a JPEG sem EXIF (1600 px, 300 KB) e enviada como pendente.
 */
export async function enviarImagemAoMural(uri: string, papel: PapelNoMural, meu = doMesmoDono()): Promise<string> {
  const imagem = await ImageManipulator.manipulate(uri).renderAsync();
  return enviarPronta(await prepararFoto(uri, imagem.width, imagem.height, LIMITES_FOTO_DO_MURAL), rotasDaFotoDoMural[papel].enviar, meu);
}
