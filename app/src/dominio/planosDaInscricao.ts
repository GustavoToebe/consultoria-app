import type { Periodicidade, PlanoDaPagina } from '../api/inscricoesTipos';
import type { PlanoResponse } from '../api/financeiroTipos';
import type { ConteudoQuestionario, PerguntaAtualizacao, RespostasAtualizacao } from '../api/tipos';
import { centavosParaTela } from './formatos';
import { ID_DA_PERGUNTA_DO_PLANO, PERIODICIDADES } from './inscricoes';

export { ID_DA_PERGUNTA_DO_PLANO };

/**
 * Sugestão de planos comerciais na página pública (link completo e Ficha rápida, 27/11). A API manda os planos ativos da
 * consultoria (`planos`) e, só com "Mostrar o preço dos planos" ligado no link, o `valorCentavos` de cada um; o app nunca
 * mostra preço sem valor. A pessoa escolhe um cartão ou "Outro / ainda não sei"; o id vai em `planoComercialId` e o texto
 * de "Outro" é a resposta da pergunta do plano (Ficha rápida) ou o `planoOutroTexto` (página completa).
 */

/** Valor do cartão "Outro / ainda não sei" na escolha (nunca vai à API). */
export const PLANO_OUTRO = 'OUTRO';
/** Rótulo da escolha quando o link não tem a pergunta do plano (página completa): o mesmo da Ficha rápida, como no pedido de 27/11. */
export const ROTULO_DA_ESCOLHA_SEM_PERGUNTA = 'Qual plano combinou?';
export const ROTULO_DO_OUTRO = 'Outro / ainda não sei';
/**
 * "Outro" na página completa (sem a pergunta do plano, que só a Ficha rápida tem; V116): campo próprio, **opcional** desde
 * 04/12 (a API sempre aceitou nulo) e até 120 caracteres, que vai em `planoOutroTexto`. Na Ficha rápida o texto continua
 * sendo a resposta da pergunta.
 */
export const ROTULO_DO_TEXTO_DO_OUTRO = 'Qual plano?';
export const AJUDA_DO_TEXTO_DO_OUTRO = 'Opcional. Diga qual plano combinou, se souber.';
export const LIMITE_DO_TEXTO_DO_OUTRO = 120;

const PERIODO: Record<Periodicidade, string> = {
  MENSAL: 'todo mês',
  TRIMESTRAL: 'a cada 3 meses',
  SEMESTRAL: 'a cada 6 meses',
  ANUAL: 'a cada 12 meses',
  PARCELA_UNICA: 'pagamento único',
};
const POR: Record<Periodicidade, string> = {
  MENSAL: 'por mês',
  TRIMESTRAL: 'por trimestre',
  SEMESTRAL: 'por semestre',
  ANUAL: 'por ano',
  PARCELA_UNICA: 'à vista',
};

/** "Trimestral · a cada 3 meses" (parcela única: "Parcela única · pagamento único"). */
export const textoDoPeriodo = (p: Periodicidade): string => `${PERIODICIDADES[p]} · ${PERIODO[p]}`;

/** "R$ 997,00 por trimestre" / "R$ 1.200,00 à vista"; `null` com a opção desligada ou sem valor (nunca "—" nem zero). */
export function precoDoPlano(plano: Pick<PlanoDaPagina, 'valorCentavos' | 'periodicidade'>, mostrar: boolean): string | null {
  if (!mostrar || plano.valorCentavos === null || !Number.isFinite(plano.valorCentavos)) return null;
  return `${centavosParaTela(plano.valorCentavos)} ${POR[plano.periodicidade]}`;
}

/** A pergunta do plano no modelo publicado (só a Ficha rápida tem), ou `null`. */
export function perguntaDoPlano(modelo: ConteudoQuestionario | null | undefined): { pergunta: PerguntaAtualizacao; secao: string } | null {
  for (const s of modelo?.secoes ?? []) {
    const pergunta = s.perguntas.find((p) => p.id === ID_DA_PERGUNTA_DO_PLANO);
    if (pergunta) return { pergunta, secao: s.titulo };
  }
  return null;
}

/** O modelo sem a pergunta do plano (a página a desenha à parte); seção que fica vazia sai. `null` se não sobra nada. */
export function semAPerguntaDoPlano(modelo: ConteudoQuestionario | null | undefined): ConteudoQuestionario | null {
  if (!modelo) return null;
  const secoes = modelo.secoes
    .map((s) => ({ ...s, perguntas: s.perguntas.filter((p) => p.id !== ID_DA_PERGUNTA_DO_PLANO) }))
    .filter((s) => s.perguntas.length > 0);
  return secoes.length ? { ...modelo, secoes } : null;
}

/**
 * A escolha que vale: a que a pessoa fez (se o plano ainda está na lista; depois de recarregar ele pode ter saído), senão,
 * com um plano só, ele já vem marcado. `null` = nada escolhido. A tela guarda só a escolha explícita e calcula esta.
 */
export function escolhaEfetiva(escolha: string | null, planos: readonly Pick<PlanoDaPagina, 'id'>[]): string | null {
  if (escolha === PLANO_OUTRO) return planos.length ? PLANO_OUTRO : null;
  if (escolha && planos.some((p) => p.id === escolha)) return escolha;
  return planos.length === 1 ? planos[0].id : null;
}

/** O que vai em `planoComercialId`: o id do plano escolhido; "Outro" ou nada = `null`. */
export const planoDoEnvio = (efetiva: string | null): string | null => (efetiva && efetiva !== PLANO_OUTRO ? efetiva : null);

/** Com um plano escolhido o texto de "Outro" não vai (a API também o descarta): tira a resposta da pergunta do plano. */
export function respostasComPlano(respostas: RespostasAtualizacao, efetiva: string | null): RespostasAtualizacao {
  if (!planoDoEnvio(efetiva) || !(ID_DA_PERGUNTA_DO_PLANO in respostas)) return respostas;
  const resto = { ...respostas };
  delete resto[ID_DA_PERGUNTA_DO_PLANO];
  return resto;
}

/**
 * O `planoOutroTexto` do envio (página completa, sem a pergunta do plano): o texto sem espaços nas pontas só com "Outro"
 * marcado; com plano da lista, nada marcado ou na Ficha rápida (`comPergunta`), `null`.
 */
export function textoDoOutroDoEnvio(efetiva: string | null, texto: string, comPergunta: boolean): string | null {
  if (comPergunta || efetiva !== PLANO_OUTRO) return null;
  return texto.trim() || null;
}

/** Erro do campo "Qual plano?": opcional; só o limite de caracteres confere (vazio com "Outro" marcado é válido). */
export function errosDoOutro(efetiva: string | null, texto: string, comPergunta: boolean): Record<string, string> {
  if (comPergunta || efetiva !== PLANO_OUTRO) return {};
  const t = texto.trim();
  if (t.length > LIMITE_DO_TEXTO_DO_OUTRO) return { planoOutroTexto: `Use até ${LIMITE_DO_TEXTO_DO_OUTRO} caracteres.` };
  return {};
}

/** O plano escolhido na página, para a equipe: o nome do plano da lista, senão "Outro: <texto>"; `null` sem nenhum. */
export function planoEscolhidoNaPagina(d: { planoComercialNome: string | null; planoOutroTexto?: string | null }): string | null {
  if (d.planoComercialNome) return d.planoComercialNome;
  return d.planoOutroTexto ? `Outro: ${d.planoOutroTexto}` : null;
}

// ---- Perguntar o plano e plano interno (04/12, D1) ----

/**
 * A página pergunta o plano? `perguntarPlano` ausente = sim (link antigo). Desligada, a página some com toda a seção, inclusive
 * a pergunta `plano_combinado` da Ficha rápida, e a API manda `planos: []`.
 */
export const perguntaOPlano = (pagina: { perguntarPlano?: boolean }): boolean => pagina.perguntarPlano !== false;

/** Planos que a página mostra: nenhum com a pergunta desligada (mesmo que a lista venha preenchida). */
export const planosDaPagina = <T extends { perguntarPlano?: boolean; planos: readonly PlanoDaPagina[] }>(pagina: T): readonly PlanoDaPagina[] =>
  perguntaOPlano(pagina) ? pagina.planos : [];

/** O modelo sem a pergunta do plano quando a página não pergunta o plano; senão, como está. */
export function modeloDaPagina(modelo: ConteudoQuestionario | null | undefined, perguntarPlano: boolean): ConteudoQuestionario | null {
  return perguntarPlano ? modelo ?? null : semAPerguntaDoPlano(modelo);
}

/** O preço só aparece com a pergunta ligada (`mostrarPrecoDosPlanos` não tem efeito sozinho). */
export const mostraOPreco = (pagina: { perguntarPlano?: boolean; mostrarPrecoDosPlanos: boolean }): boolean =>
  perguntaOPlano(pagina) && pagina.mostrarPrecoDosPlanos;

export const MOTIVO_PRECO_SEM_PERGUNTAR_PLANO = 'Ligue "Perguntar o plano" para mostrar o preço dos planos.';

/** Resumo do link na configuração: o que a página faz com o plano. */
export function resumoDoPlanoNoLink(l: { perguntarPlano?: boolean; mostrarPrecoDosPlanos?: boolean }): string {
  if (l.perguntarPlano === false) return 'Não pergunta o plano';
  return l.mostrarPrecoDosPlanos ? 'Pergunta o plano, com o preço' : 'Pergunta o plano, sem o preço';
}

/** O plano aparece na inscrição pública (`mostrarNaInscricao` ausente = sim). */
export const apareceNaInscricao = (plano: Pick<PlanoResponse, 'mostrarNaInscricao'>): boolean => plano.mostrarNaInscricao !== false;

/** Selo da coluna Inscrição em `Financeiro › Planos` (15/12): "Na inscrição" verde ou "Interno" neutro. */
export function seloDoPlanoNaInscricao(plano: Pick<PlanoResponse, 'mostrarNaInscricao'>): { texto: string; tipo: 'sucesso' | 'neutro' } {
  return apareceNaInscricao(plano) ? { texto: 'Na inscrição', tipo: 'sucesso' } : { texto: 'Interno', tipo: 'neutro' };
}

export const ROTULO_MOSTRAR_NA_INSCRICAO = 'Mostrar na inscrição';
export const AJUDA_MOSTRAR_NA_INSCRICAO = 'Desmarque para planos internos (como "Free" ou "Aluno antigo"): eles não aparecem nos links de inscrição.';
/** O ⓘ do "Mostrar na inscrição" no modal do plano (lista com ícones). */
export const AJUDA_MOSTRAR_NA_INSCRICAO_EM_ITENS = ['Ligado, o plano aparece como opção nos links de inscrição.', AJUDA_MOSTRAR_NA_INSCRICAO] as const;
