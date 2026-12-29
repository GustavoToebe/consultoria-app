import type { OfertaPublica } from '../api/inscricoesTipos';
import type { AcessoDoAluno, OrigemDoPrazo } from '../api/tipos';
import { DIAS_FILA_RETIDA } from '../offline/repositorioLocal';
import { dataParaTela, SEM_DADO } from './formatos';
import { precoDoPlano } from './planosDaInscricao';
import { CARDIO_EM_ANDAMENTO, descreverNaoEnviados, naoEnviadosDoAparelho, textoDosDigitados, type FilaDoAparelho } from './treinosNaoEnviados';

export { CODIGO_ACESSO_ENCERRADO, ehAcessoEncerrado } from './acessoEncerrado';

/**
 * Prazo de acesso do aluno (teste ou liberação por fora) e os textos da oferta do link. A regra mora na API
 * (`PoliticaDeAcesso`); aqui só o que a tela diz e o bloqueio sem internet. O último dia é inclusivo. Prazo nunca cobra.
 */

/** `hoje` é o dia de Brasília (`hojeEmBrasilia()`). */
export const prazoVenceu = (ate: string | null | undefined, hoje: string): boolean => !!ate && ate < hoje;

export function textosDoAcessoEncerrado(origem: OrigemDoPrazo | null | undefined): { titulo: string; texto: string } {
  return origem === 'TESTE'
    ? { titulo: 'Seu período de teste terminou', texto: 'Nada foi cobrado. Para continuar, fale com o seu treinador.' }
    : { titulo: 'Seu período de acesso terminou', texto: 'Fale com o seu treinador para renovar. Seus registros continuam guardados.' };
}

const BLOQUEIO: Record<NonNullable<AcessoDoAluno['motivoBloqueio']>, string> = {
  MANUAL: 'Acesso desativado pela equipe.',
  ATRASO: 'Acesso pausado por atraso.',
  TESTE: 'O teste terminou: o aluno não usa o app até você liberar ou contratar um plano.',
  LIBERACAO: 'O prazo terminou: o aluno não usa o app até você liberar ou contratar um plano.',
};

export const textoDoBloqueio = (motivo: AcessoDoAluno['motivoBloqueio']): string | null => (motivo ? BLOQUEIO[motivo] : null);

/** As três linhas da ficha. `comoPaga` nulo = a pessoa não vê o Financeiro. */
export function linhasDoAcesso(a: AcessoDoAluno): { comoPaga: string | null; ateQuando: string; quandoRenovar: string } {
  const comoPaga = !a.financeiroVisivel ? null
    : a.contrato ? [a.contrato.plano, a.contrato.modo].filter(Boolean).join(' · ')
      : a.origem === 'TESTE' ? 'Teste, sem cobrança' : 'Sem plano contratado';
  const ateQuando = a.ate
    ? `${dataParaTela(a.ate)}, inclusive${a.origem === 'TESTE' ? ' (teste)' : ''}`
    : 'Sem data para terminar';
  const renovacao = a.ate ?? a.contrato?.renovaEm;
  return { comoPaga, ateQuando, quandoRenovar: renovacao ? dataParaTela(renovacao) : SEM_DADO };
}

/** O que muda ao salvar, antes de salvar. `ate` nulo = tirar o prazo. */
export function previaDoPrazo(ate: string | null, hoje: string, atual: Pick<AcessoDoAluno, 'motivoBloqueio' | 'contrato'>): string {
  const partes = [
    ate === null ? 'Sem prazo: o acesso não termina por data.'
      : prazoVenceu(ate, hoje) ? 'O acesso fecha assim que você salvar.'
        : `O aluno acessa até ${dataParaTela(ate)}, inclusive.`,
    'Nada é cobrado nem muda no financeiro.',
  ];
  if (ate !== null && atual.contrato) partes.push('Este prazo passa a valer mesmo com o plano contratado.');
  if (atual.motivoBloqueio === 'MANUAL' || atual.motivoBloqueio === 'ATRASO') partes.push(`${BLOQUEIO[atual.motivoBloqueio]} Isso continua valendo.`);
  return partes.join(' ');
}

/** O que aconteceu com o treino da oferta na aprovação. */
export function textoDoTreinoDaOferta(treino: 'PUBLICADO' | 'RASCUNHO' | 'PENDENTE' | null | undefined): string | null {
  if (treino === 'PUBLICADO') return 'Treino da oferta publicado para o aluno.';
  if (treino === 'RASCUNHO') return 'Treino da oferta em rascunho: revise e publique na ficha do aluno.';
  return treino === 'PENDENTE' ? 'Treino da oferta pendente: monte o plano na ficha do aluno.' : null;
}

/** O que a pessoa interessada vê antes de enviar: o que recebe, quanto custa, quando é cobrada e até quando vale. */
export function linhasDaOferta(o: OfertaPublica): string[] {
  const preco = o.plano ? precoDoPlano(o.plano, true) : null;
  return [
    o.plano ? `Plano ${o.plano.nome}${preco ? `: ${preco}` : ''}` : null,
    o.diasDeTeste ? `${o.diasDeTeste} ${o.diasDeTeste === 1 ? 'dia' : 'dias'} de teste a partir da aprovação.` : null,
    o.plano || o.diasDeTeste
      ? `Nada é cobrado agora. A primeira cobrança é combinada com o treinador ${o.diasDeTeste ? 'depois do teste' : 'na aprovação'}.`
      : null,
    o.temTreino ? 'Plano de treino liberado pelo treinador depois da aprovação.' : null,
    o.temAnamnese ? 'Anamnese para responder depois da aprovação.' : null,
    o.validaAte ? `Inscrições até ${dataParaTela(o.validaAte)}.` : null,
  ].filter((linha): linha is string => linha !== null);
}

/** Quem está com o prazo vencido e tem registro parado no aparelho, na tela de acesso encerrado; nulo = nada parado. */
export function avisoDaFilaParada(fila: FilaDoAparelho): string | null {
  const [treinos, mobilidade, agua, outros] = naoEnviadosDoAparelho(fila);
  const d = descreverNaoEnviados(treinos, mobilidade, agua, outros);
  // O cronômetro não é fila: sair o apaga, mesmo que os registros fiquem guardados.
  const cardio = outros.cardioEmAndamento ? `Há ${CARDIO_EM_ANDAMENTO}. Se sair, ele é apagado.` : null;
  // O digitado fica com a fila retida (`reterSoAFila`).
  const digitado = outros.digitados ? `Há ${textoDosDigitados(outros.digitados)} neste aparelho. Se sair, fica guardado aqui por até ${DIAS_FILA_RETIDA} dias.` : null;
  if (!d) return [digitado, cardio].filter(Boolean).join(' ') || null;
  // A saída daqui guarda só a fila de registros; foto, vídeo e nota não ficam (`limparDadosDoAluno`).
  const apaga = (outros.notas ?? 0) + (outros.fotos ?? 0) + (outros.videos ?? 0) > 0;
  const envio = `Há ${d.texto} ainda não ${d.enviado} neste aparelho. O envio volta quando o acesso for liberado. `
    + (apaga ? `Se sair, fotos, vídeos e notas de exercício não enviados são apagados; o restante fica guardado por até ${DIAS_FILA_RETIDA} dias.`
      : `Se sair, fica guardado aqui por até ${DIAS_FILA_RETIDA} dias.`);
  return [envio, digitado, cardio].filter(Boolean).join(' ');
}
