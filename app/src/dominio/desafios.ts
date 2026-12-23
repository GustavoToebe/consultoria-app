import type { Desafio, DesafioPedido, SituacaoDoDesafio } from '../api/comunidadeTipos';
import { dataDaTela, dataHoraParaTela, dataParaTela } from './formatos';

/** Regras puras dos Desafios da Comunidade. Limites espelham `DesafiosService`. */
export const DESAFIO_TITULO_MAXIMO = 80;
export const DESAFIO_DESCRICAO_MAXIMA = 1000;
export const DESAFIO_TEXTO_MAXIMO = 300;
export const DESAFIO_REVISAO_MAXIMA = 500;

export const CRITERIO_DO_DESAFIO = '1 ponto por treino concluído no período, a partir do dia em que a pessoa entra.';
export const AVISO_AO_PARTICIPAR =
  'Os outros participantes veem o seu nome, do jeito que aparece na Comunidade, e quantos treinos você concluiu no desafio. Nada de carga, peso ou outros dados.';

type Tom = 'neutro' | 'sucesso' | 'atencao';
const SELOS: Record<SituacaoDoDesafio, { texto: string; tipo: Tom }> = {
  RASCUNHO: { texto: 'Rascunho', tipo: 'neutro' },
  AGENDADO: { texto: 'Agendado', tipo: 'neutro' },
  EM_ANDAMENTO: { texto: 'Em andamento', tipo: 'sucesso' },
  PROVISORIO: { texto: 'Resultado provisório', tipo: 'atencao' },
  ENCERRADO: { texto: 'Encerrado', tipo: 'neutro' },
  CANCELADO: { texto: 'Cancelado', tipo: 'neutro' },
};
export const seloDoDesafio = (s: SituacaoDoDesafio) => SELOS[s];

export const periodoDoDesafio = (d: Pick<Desafio, 'inicio' | 'fim'>) =>
  `${dataParaTela(d.inicio)} a ${dataParaTela(d.fim)} (horário de Brasília)`;

/** O prazo de sincronizar, dito enquanto ainda importa; `null` fora disso. */
export function avisoDoPrazo(d: Pick<Desafio, 'situacao' | 'sincronizaAte'>): string | null {
  if (d.situacao === 'PROVISORIO') {
    return `Resultado provisório: treinos do período ainda contam se sincronizarem até ${dataHoraParaTela(d.sincronizaAte)}.`;
  }
  if (d.situacao === 'AGENDADO' || d.situacao === 'EM_ANDAMENTO') {
    return `Treino feito sem internet precisa sincronizar até ${dataHoraParaTela(d.sincronizaAte)}.`;
  }
  return null;
}

const ACEITA_ADESAO: readonly SituacaoDoDesafio[] = ['AGENDADO', 'EM_ANDAMENTO'];
export const podeParticipar = (d: Pick<Desafio, 'situacao' | 'participando'>) => !d.participando && ACEITA_ADESAO.includes(d.situacao);
export const podeSair = (d: Pick<Desafio, 'situacao' | 'participando'>) =>
  d.participando && (ACEITA_ADESAO.includes(d.situacao) || d.situacao === 'PROVISORIO');

export interface RascunhoDoDesafio { titulo: string; descricao: string; inicio: string; fim: string; podId: string; premio: string; empate: string }
export type CampoDoDesafio = keyof RascunhoDoDesafio;

/** Datas na tela em DD/MM/AAAA; `podId` vazio = todos os alunos. */
export const rascunhoDoDesafio = (d?: Desafio): RascunhoDoDesafio => ({
  titulo: d?.titulo ?? '',
  descricao: d?.descricao ?? '',
  inicio: dataParaTela(d?.inicio),
  fim: dataParaTela(d?.fim),
  podId: d?.podId ?? '',
  premio: d?.premio ?? '',
  empate: d?.empate ?? '',
});

export function errosDoDesafio(r: RascunhoDoDesafio): Partial<Record<CampoDoDesafio, string>> {
  const erros: Partial<Record<CampoDoDesafio, string>> = {};
  const texto = (campo: 'titulo' | 'descricao' | 'premio' | 'empate', maximo: number, falta?: string) => {
    const valor = r[campo].trim();
    if (!valor && falta) erros[campo] = falta;
    else if (valor.length > maximo) erros[campo] = `Use até ${maximo} caracteres.`;
  };
  texto('titulo', DESAFIO_TITULO_MAXIMO, 'Informe o título.');
  texto('descricao', DESAFIO_DESCRICAO_MAXIMA);
  texto('premio', DESAFIO_TEXTO_MAXIMO, 'Descreva o prêmio.');
  texto('empate', DESAFIO_TEXTO_MAXIMO, 'Diga como o prêmio é dividido no empate.');
  const inicio = dataDaTela(r.inicio);
  const fim = dataDaTela(r.fim);
  if (!inicio) erros.inicio = 'Informe o início.';
  if (!fim) erros.fim = 'Informe o término.';
  else if (inicio && fim < inicio) erros.fim = 'O término não pode ser antes do início.';
  return erros;
}

export const pedidoDoDesafio = (r: RascunhoDoDesafio): DesafioPedido => ({
  titulo: r.titulo.trim(),
  descricao: r.descricao.trim(),
  premio: r.premio.trim(),
  empate: r.empate.trim(),
  inicio: dataDaTela(r.inicio) ?? null,
  fim: dataDaTela(r.fim) ?? null,
  podId: r.podId || null,
});
