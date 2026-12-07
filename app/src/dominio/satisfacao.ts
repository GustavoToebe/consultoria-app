import type {
  AreaDaPergunta, CodigoDaArea, FiltroDasRespostas, PainelDaSatisfacao, RespostaDaLista, RespostaDaPesquisa,
} from '../api/satisfacao';
import { linkDoWhatsAppComTexto } from './inscricoes';

/**
 * Pesquisa de satisfação (NPS), `docs/planos/pesquisa-de-satisfacao-nps.md`. Regras puras: os 3 passos do aluno e o que o
 * treinador vê (NPS, faixas, taxa, "poucas respostas", WhatsApp). A API repete as faixas e o anti-spam; aqui só se trava o
 * "Avançar" e se monta o corpo.
 */

/** A linha de transparência (LGPD) que abre a pesquisa: a pesquisa é identificada, não anônima. */
export const TRANSPARENCIA_DA_PESQUISA = 'Suas respostas são vistas pela sua consultoria.';
export const TEXTO_MAXIMO_DA_PESQUISA = 1000;
export const NOTA_MAXIMA = 10;
/** Menos respostas que isto no período: os números aparecem com o aviso. */
export const POUCAS_RESPOSTAS = 5;
/** Nota até aqui (0 a 6) ou "teve problema" cai na regra "Avaliação baixa" da Atenção. */
export const NOTA_BAIXA_ATE = 6;

/** "Não se aplica" de uma área no rascunho (a API recebe `nota: null`). */
export const NAO_SE_APLICA = 'NA' as const;
export type NotaDaAreaNoRascunho = number | typeof NAO_SE_APLICA;

export interface RascunhoDaPesquisa {
  nota: number | null;
  motivo: string;
  /** Obrigatório (`Sim`/`Não`): `null` = ainda não escolheu. */
  autorizaContato: boolean | null;
  areas: Partial<Record<CodigoDaArea, NotaDaAreaNoRascunho>>;
  teveProblema: boolean | null;
  relato: string;
}

export const rascunhoVazio = (): RascunhoDaPesquisa => ({
  nota: null, motivo: '', autorizaContato: null, areas: {}, teveProblema: null, relato: '',
});

/** Os passos que existem: o das áreas some quando a consultoria desligou todas (fluxo de 2 passos). */
export type PassoDaPesquisa = 'NPS' | 'AREAS' | 'PROBLEMA';

export function passosDaPesquisa(areas: readonly AreaDaPergunta[]): PassoDaPesquisa[] {
  return areas.length > 0 ? ['NPS', 'AREAS', 'PROBLEMA'] : ['NPS', 'PROBLEMA'];
}

/** "Passo 2 de 3" (ou "de 2"), para o indicador. */
export const rotuloDoPasso = (passos: readonly PassoDaPesquisa[], passo: PassoDaPesquisa): string =>
  `Passo ${passos.indexOf(passo) + 1} de ${passos.length}`;

/** Troca o "teve problema": voltar para `Não` limpa o relato (decisão do Gustavo, 07/12). */
export function escolherProblema(r: RascunhoDaPesquisa, teve: boolean): RascunhoDaPesquisa {
  return { ...r, teveProblema: teve, relato: teve ? r.relato : '' };
}

/** O que impede avançar daquele passo, ou `null`. Os textos opcionais só travam acima de 1.000 caracteres. */
export function erroDoPasso(passo: PassoDaPesquisa, r: RascunhoDaPesquisa, areas: readonly AreaDaPergunta[]): string | null {
  if (passo === 'NPS') {
    if (r.nota === null) return 'Escolha uma nota de 0 a 10.';
    if (r.autorizaContato === null) return 'Diga se podemos entrar em contato.';
    if (r.motivo.length > TEXTO_MAXIMO_DA_PESQUISA) return `Use até ${TEXTO_MAXIMO_DA_PESQUISA} caracteres no motivo.`;
    return null;
  }
  if (passo === 'AREAS') {
    return areas.every((a) => r.areas[a.codigo] !== undefined) ? null : 'Avalie todas as áreas ou marque Não se aplica.';
  }
  if (r.teveProblema === null) return 'Diga se você teve algum problema.';
  if (r.relato.length > TEXTO_MAXIMO_DA_PESQUISA) return `Use até ${TEXTO_MAXIMO_DA_PESQUISA} caracteres no relato.`;
  return null;
}

/** Só com todos os passos válidos. */
export function corpoDaResposta(r: RascunhoDaPesquisa, areas: readonly AreaDaPergunta[]): RespostaDaPesquisa | null {
  if (passosDaPesquisa(areas).some((p) => erroDoPasso(p, r, areas) !== null)) return null;
  const motivo = r.motivo.trim();
  const relato = r.teveProblema ? r.relato.trim() : '';
  return {
    notaGeral: r.nota as number,
    motivo: motivo || null,
    autorizaContato: r.autorizaContato as boolean,
    teveProblema: r.teveProblema as boolean,
    relatoProblema: relato || null,
    areas: areas.map((a) => ({ codigo: a.codigo, nota: r.areas[a.codigo] === NAO_SE_APLICA ? null : (r.areas[a.codigo] as number) })),
  };
}

/** "Nota 8 de 10", "Não se aplica": o rótulo acessível de cada botão da régua. */
export const rotuloDaNota = (nota: number | typeof NAO_SE_APLICA): string =>
  nota === NAO_SE_APLICA ? 'Não se aplica' : `Nota ${nota} de ${NOTA_MAXIMA}`;

/** As 5 faixas de cor suave da régua (0–2, 3–4, 5–6, 7–8, 9–10). */
export type FaixaDaNota = 'muito-baixa' | 'baixa' | 'media' | 'boa' | 'otima';
export function faixaDaNota(nota: number): FaixaDaNota {
  if (nota <= 2) return 'muito-baixa';
  if (nota <= 4) return 'baixa';
  if (nota <= 6) return 'media';
  if (nota <= 8) return 'boa';
  return 'otima';
}

/** Cada nota que a régua mostra, de 0 a 10. */
export const NOTAS_DA_REGUA: readonly number[] = Array.from({ length: NOTA_MAXIMA + 1 }, (_, i) => i);

/** Para onde levam o cartão do Início e o toque no push do convite. */
export const DESTINO_DA_PESQUISA = '/aluno/satisfacao';

/** Só o toque no corpo (ação padrão) de um push `satisfacao` (`TipoDePush.SATISFACAO`) abre a pesquisa; o resto não. */
export function destinoDoToqueNaPesquisa(dados: unknown, acao: string, acaoPadrao: string): string | null {
  if (acao !== acaoPadrao) return null;
  const tipo = dados && typeof dados === 'object' ? (dados as { tipo?: unknown }).tipo : undefined;
  return tipo === 'satisfacao' ? DESTINO_DA_PESQUISA : null;
}

// ---- treinador ----

/** O número grande do NPS: "+72", "0", "-10"; sem base, "—" (nunca 0). */
export function textoDoNps(nps: number | null): string {
  if (nps === null) return '—';
  return nps > 0 ? `+${nps}` : String(nps);
}

/** "42%" (respondidas ÷ convidadas, arredondado); sem convite, "—". */
export function textoDaTaxa(taxa: number | null): string {
  return taxa === null ? '—' : `${Math.round(taxa * 100)}%`;
}

/** "7,4" com vírgula; sem avaliação, "—". */
export function textoDaMedia(media: number | null): string {
  return media === null ? '—' : media.toFixed(1).replace('.', ',');
}

export const AVISO_POUCAS_RESPOSTAS = 'Poucas respostas: use os números com cuidado.';

/** "12 de 30 alunos responderam" para a linha da taxa. */
export const linhaDaTaxa = (p: Pick<PainelDaSatisfacao, 'respondidos' | 'convidados'>): string =>
  p.convidados === 0 ? 'Nenhum convite no período.'
    : `${p.respondidos} de ${p.convidados} ${p.convidados === 1 ? 'convite respondido' : 'convites respondidos'}`;

/** As faixas do NPS na ordem em que a tela mostra, com a contagem. */
export const faixasDoNps = (p: Pick<PainelDaSatisfacao, 'promotores' | 'neutros' | 'detratores'>) => [
  { chave: 'promotores', rotulo: 'Promotores (9–10)', total: p.promotores },
  { chave: 'neutros', rotulo: 'Neutros (7–8)', total: p.neutros },
  { chave: 'detratores', rotulo: 'Detratores (0–6)', total: p.detratores },
] as const;

export const FILTROS_DA_LISTA: readonly { valor: FiltroDasRespostas; rotulo: string }[] = [
  { valor: 'TODAS', rotulo: 'Todas' },
  { valor: 'ATENCAO', rotulo: 'Precisam de atenção' },
  { valor: 'PROBLEMA', rotulo: 'Teve problema' },
  { valor: 'CONTATO', rotulo: 'Autorizou contato' },
];

export type ChaveDoPeriodo = '30' | '90' | '365' | 'TUDO';
export const PERIODOS: readonly { chave: ChaveDoPeriodo; rotulo: string; dias: number | null }[] = [
  { chave: '30', rotulo: 'Últimos 30 dias', dias: 30 },
  { chave: '90', rotulo: 'Últimos 90 dias', dias: 90 },
  { chave: '365', rotulo: 'Últimos 12 meses', dias: 365 },
  { chave: 'TUDO', rotulo: 'Todo o período', dias: null },
];

/** O período em datas de Brasília (`hoje` já vem como `YYYY-MM-DD`); "todo o período" não manda datas. */
export function periodoDaChave(chave: ChaveDoPeriodo, hoje: string): { de?: string; ate?: string } {
  const dias = PERIODOS.find((p) => p.chave === chave)?.dias;
  if (!dias) return {};
  const fim = new Date(`${hoje}T12:00:00Z`);
  fim.setUTCDate(fim.getUTCDate() - (dias - 1));
  return { de: fim.toISOString().slice(0, 10), ate: hoje };
}

/** O WhatsApp só existe com `autorizaContato` e telefone (que a API já só manda nesse caso); a mensagem não leva nada da resposta. */
export function linkDoWhatsAppDaResposta(r: Pick<RespostaDaLista, 'autorizaContato' | 'telefoneContato' | 'alunoNome'>): string | null {
  if (!r.autorizaContato || !r.telefoneContato) return null;
  const nome = r.alunoNome?.trim().split(/\s+/)[0];
  return linkDoWhatsAppComTexto(r.telefoneContato, `Oi${nome ? `, ${nome}` : ''}! Vi a sua avaliação e queria conversar com você.`);
}

/** O selo neutro quando o aluno preferiu não ser contatado (sem botão de WhatsApp). */
export const SELO_SEM_CONTATO = 'Preferiu não ser contatado';

// ---- tela do treinador (acréscimo de 07/12: rótulo da faixa, resultado do pedido e o endereço) ----

/** A faixa de uma nota no NPS, em texto (a lista diz a faixa ao lado da nota, sem depender de cor). */
export function rotuloDaFaixaDoNps(nota: number): 'Promotor' | 'Neutro' | 'Detrator' {
  if (nota >= 9) return 'Promotor';
  if (nota >= 7) return 'Neutro';
  return 'Detrator';
}

/** O resultado do "Pedir avaliação": "12 alunos convidados · 3 já tinham convite recente"; nada a fazer tem frase própria. */
export function textoDoPedido({ convidados, ignorados }: { convidados: number; ignorados: number }): string {
  if (convidados === 0 && ignorados === 0) return 'Nenhum aluno ativo com o app para convidar.';
  const partes = [convidados === 1 ? '1 aluno convidado' : convidados === 0 ? 'Nenhum aluno convidado' : `${convidados} alunos convidados`];
  if (ignorados > 0) partes.push(ignorados === 1 ? '1 já tinha convite recente' : `${ignorados} já tinham convite recente`);
  return `${partes.join(' · ')}.`;
}

/** Período padrão da tela: um trimestre. */
export const PERIODO_PADRAO: ChaveDoPeriodo = '90';

/** O que a tela guarda no endereço (`?periodo=&filtro=&pagina=`); valor desconhecido volta ao padrão, página a partir de 1. */
export function lerEnderecoDaSatisfacao(p: { periodo?: string | string[]; filtro?: string | string[]; pagina?: string | string[] }): {
  periodo: ChaveDoPeriodo; filtro: FiltroDasRespostas; pagina: number;
} {
  const um = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
  const periodo = PERIODOS.find((x) => x.chave === um(p.periodo))?.chave ?? PERIODO_PADRAO;
  const filtro = FILTROS_DA_LISTA.find((x) => x.valor === um(p.filtro))?.valor ?? 'TODAS';
  const n = Number(um(p.pagina));
  return { periodo, filtro, pagina: Number.isInteger(n) && n >= 1 ? n : 1 };
}
