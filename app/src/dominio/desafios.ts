import type {
  ColocadoNoDesafio, CriterioDaMarca, Desafio, DesafioPedido, FilaDeValidacao, MarcaDoDesafio, SituacaoDoDesafio, TentativaParaValidar, TipoDoDesafio,
} from '../api/comunidadeTipos';
import { CARGA_MAXIMA_DA_TENTATIVA_KG, errosDaTentativa, oQueVale, textoDaMarca } from './campeonatoDeMarca';
import { dataDaTela, dataHoraParaTela, dataParaTela, plural, SEM_DADO } from './formatos';
import type { UnidadeDeCarga } from './unidadeDeCarga';

/** Regras puras dos Campeonatos da Comunidade ("desafio" no código e nas rotas). Limites espelham `DesafiosService` e `RegrasDoCampeonato`. */
export const DESAFIO_TITULO_MAXIMO = 80;
export const DESAFIO_DESCRICAO_MAXIMA = 1000;
export const DESAFIO_TEXTO_MAXIMO = 300;
export const DESAFIO_REVISAO_MAXIMA = 500;
export const TENTATIVAS_PADRAO = 3;
export const TENTATIVAS_MAXIMO = 10;
export const OBSERVACAO_DA_RECUSA_MAXIMA = 300;

export const CRITERIO_DO_DESAFIO = '1 ponto por treino concluído no período, a partir do dia em que a pessoa entra.';
export const AVISO_AO_PARTICIPAR =
  'Os outros participantes veem o seu nome, do jeito que aparece na Comunidade, e quantos treinos você concluiu no campeonato. Nada de carga, peso ou outros dados.';

type Tom = 'neutro' | 'atencao' | 'informacao';
const SELOS: Record<SituacaoDoDesafio, { texto: string; tipo: Tom }> = {
  RASCUNHO: { texto: 'Rascunho', tipo: 'neutro' },
  AGENDADO: { texto: 'Agendado', tipo: 'neutro' },
  EM_ANDAMENTO: { texto: 'Em andamento', tipo: 'informacao' },
  EM_VALIDACAO: { texto: 'Em validação', tipo: 'neutro' },
  PROVISORIO: { texto: 'Resultado provisório', tipo: 'atencao' },
  ENCERRADO: { texto: 'Encerrado', tipo: 'neutro' },
  CANCELADO: { texto: 'Cancelado', tipo: 'neutro' },
};
/** Em validação é âmbar só para a equipe, que valida e encerra; o aluno espera e vê neutro (design 4.5). */
export const seloDoDesafio = (s: SituacaoDoDesafio, daEquipe = false): { texto: string; tipo: Tom } =>
  daEquipe && s === 'EM_VALIDACAO' ? { ...SELOS[s], tipo: 'atencao' } : SELOS[s];

export const NOME_DO_TIPO: Record<TipoDoDesafio, string> = { CONSTANCIA: 'Constância', MARCA: 'Marca' };

/** Uma linha sobre o que conta: "Constância" ou "Marca · Supino reto · Maior carga". */
export const resumoDoTipo = (d: Pick<Desafio, 'tipo' | 'marca'>, unidade: UnidadeDeCarga): string =>
  d.marca ? `${NOME_DO_TIPO.MARCA} · ${d.marca.exercicioNome} · ${oQueVale(d.marca, unidade)}` : NOME_DO_TIPO[d.tipo];

/** O resultado de uma linha do placar: a marca ou os treinos (nulos até o resultado fechar). */
export function resultadoNoPlacar(l: ColocadoNoDesafio, marca: Pick<MarcaDoDesafio, 'criterio'> | undefined, unidade: UnidadeDeCarga): string {
  if (marca) return l.repeticoes == null ? SEM_DADO : textoDaMarca(l.cargaKg ?? 0, l.repeticoes, marca.criterio, unidade);
  return l.treinos == null ? SEM_DADO : plural(l.treinos, 'treino', 'treinos');
}

/** Os motivos de recusa, na ordem da tela; o texto é o que o aluno lê (`textoDoMotivoDaRecusa`). */
export const MOTIVOS_DA_RECUSA = ['AMPLITUDE_INCOMPLETA', 'CARGA_NAO_APARECE', 'VIDEO_CORTADO', 'TEVE_AJUDA', 'EXERCICIO_DIFERENTE'] as const;

/** Por que ainda não dá para encerrar (a fila precisa zerar); nulo = pode. */
export const motivoParaNaoEncerrar = (d: Pick<Desafio, 'paraValidar'>): string | null =>
  d.paraValidar ? `${d.paraValidar === 1 ? 'Falta validar 1 vídeo' : `Faltam ${d.paraValidar} vídeos para validar`}.` : null;

/** Depois de decidir: a primeira que vinha depois e ainda espera; sem ela, a primeira da fila nova; fila vazia = nulo. */
export function proximaDaFila(antes: FilaDeValidacao['itens'], decidida: string, depois: FilaDeValidacao['itens']): string | null {
  const ainda = new Set(depois.map((t) => t.id));
  const seguintes = antes.slice(antes.findIndex((t) => t.id === decidida) + 1);
  return (seguintes.find((t) => ainda.has(t.id)) ?? depois[0])?.id ?? null;
}

/** Corrigir e validar: os limites do envio do aluno, sem o vídeo (a carga continua valendo só a partir da definida). */
export const errosDaCorrecao = (
  c: { cargaKg: number | null; repeticoes: number | null }, t: Pick<TentativaParaValidar, 'criterio' | 'cargaDefinidaKg' | 'exercicioNome'>, unidade: UnidadeDeCarga,
) => errosDaTentativa({ ...c, temVideo: true }, {
  criterio: t.criterio, cargaDefinidaKg: t.cargaDefinidaKg, exercicioNome: t.exercicioNome, exercicioId: '', tentativasMaximas: 1, placarEscondido: false, separaPorSexo: false,
}, unidade);

export const periodoDoDesafio = (d: Pick<Desafio, 'inicio' | 'fim'>) =>
  `${dataParaTela(d.inicio)} a ${dataParaTela(d.fim)} (horário de Brasília)`;

/** O prazo de sincronizar (só na Constância), dito enquanto ainda importa; `null` fora disso. */
export function avisoDoPrazo(d: Pick<Desafio, 'situacao' | 'sincronizaAte'> & { tipo?: TipoDoDesafio }): string | null {
  if (d.tipo === 'MARCA') return null;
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
  d.participando && (ACEITA_ADESAO.includes(d.situacao) || d.situacao === 'PROVISORIO' || d.situacao === 'EM_VALIDACAO');

export interface RascunhoDoDesafio {
  tipo: TipoDoDesafio; titulo: string; descricao: string; inicio: string; fim: string; podId: string; premio: string; empate: string;
  exercicioId: string; exercicioNome: string; criterio: CriterioDaMarca; cargaDefinidaKg: number | null; tentativasMaximas: number | null;
  placarEscondido: boolean; separaPorSexo: boolean;
}
export type CampoDoDesafio = keyof RascunhoDoDesafio;

/** Datas na tela em DD/MM/AAAA; `podId` vazio = todos os alunos. */
export const rascunhoDoDesafio = (d?: Desafio): RascunhoDoDesafio => ({
  tipo: d?.tipo ?? 'CONSTANCIA',
  titulo: d?.titulo ?? '',
  descricao: d?.descricao ?? '',
  inicio: dataParaTela(d?.inicio),
  fim: dataParaTela(d?.fim),
  podId: d?.podId ?? '',
  premio: d?.premio ?? '',
  empate: d?.empate ?? '',
  exercicioId: d?.marca?.exercicioId ?? '',
  exercicioNome: d?.marca?.exercicioNome ?? '',
  criterio: d?.marca?.criterio ?? 'CARGA',
  cargaDefinidaKg: d?.marca?.cargaDefinidaKg ?? null,
  tentativasMaximas: d?.marca?.tentativasMaximas ?? TENTATIVAS_PADRAO,
  placarEscondido: d?.marca?.placarEscondido ?? false,
  separaPorSexo: d?.marca?.separaPorSexo ?? false,
});

export function errosDoDesafio(r: RascunhoDoDesafio): Partial<Record<CampoDoDesafio, string>> {
  const erros: Partial<Record<CampoDoDesafio, string>> = {};
  const marca = r.tipo === 'MARCA';
  const texto = (campo: 'titulo' | 'descricao' | 'premio' | 'empate', maximo: number, falta?: string) => {
    const valor = r[campo].trim();
    if (!valor && falta) erros[campo] = falta;
    else if (valor.length > maximo) erros[campo] = `Use até ${maximo} caracteres.`;
  };
  texto('titulo', DESAFIO_TITULO_MAXIMO, 'Informe o nome.');
  texto('descricao', DESAFIO_DESCRICAO_MAXIMA, marca ? 'Escreva as regras: é por elas que o vídeo é validado.' : undefined);
  texto('premio', DESAFIO_TEXTO_MAXIMO, 'Descreva o prêmio.');
  texto('empate', DESAFIO_TEXTO_MAXIMO, marca ? undefined : 'Diga como o prêmio é dividido no empate.');
  const inicio = dataDaTela(r.inicio);
  const fim = dataDaTela(r.fim);
  if (!inicio) erros.inicio = 'Informe o início.';
  if (!fim) erros.fim = 'Informe o término.';
  else if (inicio && fim < inicio) erros.fim = 'O término não pode ser antes do início.';
  if (!marca) return erros;
  if (!r.exercicioId) erros.exercicioId = 'Escolha o exercício.';
  if (r.criterio === 'REPETICOES' && (r.cargaDefinidaKg === null || r.cargaDefinidaKg < 0 || r.cargaDefinidaKg > CARGA_MAXIMA_DA_TENTATIVA_KG)) {
    erros.cargaDefinidaKg = 'Informe a carga. Use 0 para o peso do corpo.';
  }
  if (r.tentativasMaximas === null || r.tentativasMaximas < 1 || r.tentativasMaximas > TENTATIVAS_MAXIMO) erros.tentativasMaximas = `Use de 1 a ${TENTATIVAS_MAXIMO}.`;
  return erros;
}

/** Sem `tipo` = Constância (contrato em `docs/planos/campeonatos.md`). */
export const pedidoDoDesafio = (r: RascunhoDoDesafio): DesafioPedido => ({
  titulo: r.titulo.trim(),
  descricao: r.descricao.trim(),
  premio: r.premio.trim(),
  empate: r.empate.trim(),
  inicio: dataDaTela(r.inicio) ?? null,
  fim: dataDaTela(r.fim) ?? null,
  podId: r.podId || null,
  ...(r.tipo === 'MARCA' ? {
    tipo: r.tipo, exercicioId: r.exercicioId, criterio: r.criterio, cargaDefinidaKg: r.criterio === 'REPETICOES' ? r.cargaDefinidaKg : null,
    tentativasMaximas: r.tentativasMaximas, placarEscondido: r.placarEscondido, separaPorSexo: r.separaPorSexo,
  } : null),
});
