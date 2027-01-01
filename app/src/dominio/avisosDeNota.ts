import type { AvisoDeNotaNoTreino } from '../api/avisosDeNota';
import type { SessaoConcluidaDoServidor } from '../api/tipos';
import { comMaiuscula, dataRelativa } from './datasRelativas';
import { paraBusca } from './filtrosComuns';
import { dataParaTela, SEM_DADO } from './formatos';
import { colunasPorLargura } from './grade';

/**
 * Bloco "Notas para ver" do Início do treinador (D7 e D15, regra `NOTA_NO_TREINO`): as notas que os alunos escreveram nos
 * exercícios e que o treinador ainda não abriu (`vistoEm` nulo), uma linha por nota, as de dor primeiro e depois da mais nova à
 * mais antiga, com o aluno, o exercício e um trecho curto. Tocar abre o "Ver treino" (que marca o "Visto" e tira a nota daqui). A API manda até
 * {@link LIMITE_DOS_AVISOS} avisos (vistos e não vistos) dos últimos {@link DIAS_DOS_AVISOS} dias e o total exato das
 * que faltam ver; só o que se conta na lista cortada (as já vistas) ganha "+" no teto.
 */
export const DIAS_DOS_AVISOS = 14;
export const LIMITE_DOS_AVISOS = 50;
/** Caracteres do trecho na linha (o servidor já corta; aqui cabe numa ou duas linhas do bloco). */
export const TAMANHO_DO_TRECHO = 90;
export const TITULO_DAS_NOTAS = 'Notas para ver';
/** O filtro "Período" (o `dias` da API, de 1 a {@link DIAS_DOS_AVISOS}). */
export const PERIODOS_DAS_NOTAS = [
  { dias: DIAS_DOS_AVISOS, rotulo: `Últimos ${DIAS_DOS_AVISOS} dias` },
  { dias: 7, rotulo: 'Últimos 7 dias' },
  { dias: 1, rotulo: 'Últimas 24 horas' },
] as const;
export const periodoDasNotas = (dias = DIAS_DOS_AVISOS): string => (dias === 1 ? 'Últimas 24 horas' : `Últimos ${dias} dias`);
const noPeriodo = (dias: number) => (dias === 1 ? 'nas últimas 24 horas' : `nos últimos ${dias} dias`);
export const vazioDasNotas = (dias = DIAS_DOS_AVISOS): string => `Nenhuma nota para ver ${noPeriodo(dias)}.`;
export const vazioDasVistas = (dias = DIAS_DOS_AVISOS): string => `Nenhuma nota vista ${noPeriodo(dias)}.`;
/** Exercício que já não está na versão do plano (o servidor manda o nome nulo). */
export const EXERCICIO_SEM_NOME = 'Exercício fora do plano';
/** A nota existe, mas o treino não foi salvo (ou ainda não chegou ao servidor): não há "Ver treino" para abrir. */
export const TREINO_NAO_ENCONTRADO = 'Esse treino ainda não foi salvo pelo aluno. A nota aparece aqui até ele salvar.';
export const NOTAS_NAO_CARREGARAM = 'As notas para ver não carregaram.';

/** Do mais novo ao mais antigo pelo instante real de `criadoEm` (não pelo texto ISO, que muda com o fuso); empate pelo id. */
export function ordenarAvisos(avisos: readonly AvisoDeNotaNoTreino[]): AvisoDeNotaNoTreino[] {
  return [...avisos].sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm) || a.id.localeCompare(b.id));
}

/** As notas para ver: sem "Visto", as de dor primeiro e, em cada parte, na ordem de {@link ordenarAvisos}. */
export function notasParaVer(avisos: readonly AvisoDeNotaNoTreino[]): AvisoDeNotaNoTreino[] {
  const paraVer = ordenarAvisos(avisos.filter((a) => !a.vistoEm));
  return [...paraVer.filter((a) => a.dor), ...paraVer.filter((a) => !a.dor)];
}

/** O total exato da API com o que a tela já mudou (marcar, desfazer) e a lista recarregada ainda não conta. */
export function totalNaTela(totalDaApi: number, recebidos: readonly AvisoDeNotaNoTreino[], naTela: readonly AvisoDeNotaNoTreino[]): number {
  const paraVer = (as: readonly AvisoDeNotaNoTreino[]) => as.filter((a) => !a.vistoEm).length;
  return totalDaApi + paraVer(naTela) - paraVer(recebidos);
}

/** O rodapé do cartão: "Ver todas as notas (45)"; só quando há mais notas do que as mostradas (de outro aluno, atrás do "+1 nota" ou fora do corte da API). */
export const rotuloDeVerTodas = (total: number, mostradas: number): string | null => (total > mostradas ? `Ver todas as notas (${total})` : null);

/**
 * Trecho curto da nota: espaços e quebras viram um espaço; até `maximo` caracteres, cortado no último espaço (se ele não
 * come mais que um terço) e com "…". Vazio ou nulo dá nulo (a linha fica sem trecho).
 */
export function trechoCurto(texto: string | null | undefined, maximo = TAMANHO_DO_TRECHO): string | null {
  const limpo = texto?.replace(/\s+/g, ' ').trim();
  if (!limpo) return null;
  if (limpo.length <= maximo) return limpo;
  const corte = limpo.slice(0, maximo);
  const espaco = corte.lastIndexOf(' ');
  return `${(espaco >= (maximo * 2) / 3 ? corte.slice(0, espaco) : corte).replace(/[\s.,;:!?…-]+$/, '')}…`;
}

/** Dia de Brasília (UTC−3 fixo, como o resto do app) e hora "HH:mm" de um instante ISO; nulo se o instante não vale. */
function diaEHoraEmBrasilia(instante: string): { dia: string; hora: string } | null {
  const ms = Date.parse(instante);
  if (Number.isNaN(ms)) return null;
  const iso = new Date(ms - 3 * 3600 * 1000).toISOString();
  return { dia: iso.slice(0, 10), hora: iso.slice(11, 16) };
}

/**
 * Quando a nota chegou: "Hoje · 14:32", "Ontem · 09:10", depois "Há 3 dias" e, passando de uma semana, "17/11"; `completo` é a dica
 * ("18/10/2026 às 14:32"). `hoje` é o dia de Brasília (`hojeEmBrasilia`). Instante inválido: "—".
 */
export function quandoDaNota(criadoEm: string, hoje: string): { curto: string; completo: string; dia: string } {
  const p = diaEHoraEmBrasilia(criadoEm);
  if (!p) return { curto: SEM_DADO, completo: SEM_DADO, dia: '' };
  const relativo = comMaiuscula(dataRelativa(p.dia, hoje));
  const comHora = relativo === 'Hoje' || relativo === 'Ontem';
  return { curto: comHora ? `${relativo} · ${p.hora}` : relativo, completo: `${dataParaTela(p.dia)} às ${p.hora}`, dia: p.dia };
}

/** "Vista por Saraiva · hoje 15:02" (o histórico das vistas). Sem nome (quem viu saiu da equipe): "Vista · hoje 15:02". */
export function rotuloDaVista(nome: string | null, vistoEm: string, hoje: string): string {
  const q = quandoDaNota(vistoEm, hoje);
  const quando = q.curto.replace(' · ', ' ');
  return `${nome ? `Vista por ${nome}` : 'Vista'} · ${quando.charAt(0).toLowerCase()}${quando.slice(1)}`;
}

export interface LinhaDaNota {
  chave: string;
  alunoId: string;
  alunoNome: string;
  exercicio: string;
  /** Começo da nota, em até duas linhas (a API já manda cortado); nulo = sem texto (ou sem `ALUNO_SENSIVEL_LER`, que o bloco nem mostra). */
  trecho: string | null;
  /** O trecho foi cortado ("…"): a nota inteira só se lê buscando-a ao abrir (a lista nunca traz o texto inteiro, D7). */
  cortada: boolean;
  /** Com `alunoId` e `data`, acham a nota na ficha (`GET /alunos/{id}/notas-de-exercicio`) para "Ver nota inteira". */
  sessaoUid: string;
  exercicioUid: string;
  data: string;
  /** "Hoje · 14:32", "Ontem · 09:10", "Há 3 dias", "17/11": quando a nota chegou. */
  quando: string;
  /** Dica da data: "18/10/2026 às 14:32". */
  quandoCompleto: string;
  /** A nota inteira menciona dor ou lesão (decidido no servidor, também depois do trecho). */
  dor: boolean;
  /** Quem marcou como vista, se já foi (a equipe toda vê). */
  vistaPor: string | null;
  vistoEm: string | null;
  /** Nome da linha para o leitor de tela, com o que o toque faz. */
  falado: string;
}

/** A linha de uma nota. `hoje` é o dia de Brasília (`hojeEmBrasilia`). */
export function linhaDaNota(a: AvisoDeNotaNoTreino, hoje: string): LinhaDaNota {
  const exercicio = a.exercicioNome?.trim() || EXERCICIO_SEM_NOME;
  const trecho = trechoCurto(a.trecho);
  const q = quandoDaNota(a.criadoEm, hoje);
  const dia = comMaiuscula(dataRelativa(q.dia, hoje)).toLowerCase();
  return {
    chave: a.id, alunoId: a.alunoId, alunoNome: a.alunoNome, exercicio, trecho, cortada: !!trecho?.endsWith('…'),
    sessaoUid: a.sessaoUid, exercicioUid: a.exercicioUid, data: a.data,
    quando: q.curto, quandoCompleto: q.completo,
    dor: a.dor === true, vistaPor: a.vistoPorNome, vistoEm: a.vistoEm,
    falado: `${a.alunoNome}, ${exercicio}, ${dia}${trecho ? `: ${trecho}` : ''}. Ver treino`,
  };
}

export const NOTA_INTEIRA_SEM_PERMISSAO = 'Sem permissão para ver a nota inteira.';
export const NOTA_INTEIRA_NAO_ENCONTRADA = 'A nota inteira não está mais disponível.';

/** A nota da lista da ficha (`GET /alunos/{id}/notas-de-exercicio` do dia) que é a do aviso: mesma sessão, exercício e dia. */
export function notaDoAviso<N extends { sessaoUid: string; exercicioUid: string; data: string }>(
  notas: readonly N[], aviso: Pick<LinhaDaNota, 'sessaoUid' | 'exercicioUid' | 'data'>,
): N | null {
  return notas.find((n) => n.sessaoUid === aviso.sessaoUid && n.exercicioUid === aviso.exercicioUid && n.data === aviso.data) ?? null;
}

/** Notas do mesmo aluno no mesmo dia (de Brasília): um cartão só, com as de dor primeiro e, em cada parte, da mais nova à mais antiga. */
export interface GrupoDeNotas {
  chave: string;
  alunoId: string;
  alunoNome: string;
  /** "Hoje · 14:32" da primeira nota do grupo (com dor, a de dor mais nova): a que dá o lugar dele na lista. */
  quando: string;
  quandoCompleto: string;
  /** Alguma nota do grupo menciona dor. */
  dor: boolean;
  notas: LinhaDaNota[];
}

export interface SecaoDeNotas {
  chave: 'atencao' | 'outras';
  titulo: string;
  grupos: GrupoDeNotas[];
  /** Notas da seção: só as de dor em "Precisa de atenção", o resto em "Outras notas" (a soma das duas é o total do topo). */
  total: number;
  /** Só em "Outras notas": quantas delas aparecem acima, no cartão do aluno que também tem nota de dor. */
  noCartaoDeCima: number;
}

export const TITULO_PRECISA_DE_ATENCAO = 'Precisa de atenção';
export const TITULO_OUTRAS_NOTAS = 'Outras notas';

/**
 * As notas para ver, agrupadas por aluno e dia e separadas em "Precisa de atenção" (o grupo tem alguma nota com dor) e "Outras
 * notas"; em cada seção, o grupo da nota mais nova primeiro (com dor, vale a nota de dor mais nova dele). O cartão do aluno com dor leva todas as notas dele no dia, a de dor na
 * frente, mas cada seção conta só as suas ({@link SecaoDeNotas}). Seção sem nota não entra. Só as sem "Visto" ({@link notasParaVer}).
 */
export function secoesDasNotas(avisos: readonly AvisoDeNotaNoTreino[], hoje: string): SecaoDeNotas[] {
  const grupos = new Map<string, GrupoDeNotas>();
  // Já na ordem certa (dor primeiro, da mais nova à mais antiga): a primeira nota de cada grupo dá o lugar e o horário dele.
  for (const a of notasParaVer(avisos)) {
    const linha = linhaDaNota(a, hoje);
    const dia = quandoDaNota(a.criadoEm, hoje).dia;
    const chave = `${a.alunoId}|${dia}`;
    const g = grupos.get(chave);
    if (g) g.notas.push(linha);
    else grupos.set(chave, { chave, alunoId: a.alunoId, alunoNome: a.alunoNome, quando: linha.quando, quandoCompleto: linha.quandoCompleto, dor: linha.dor, notas: [linha] });
  }
  const todos = [...grupos.values()];
  const atencao = todos.filter((g) => g.dor);
  const outras = todos.filter((g) => !g.dor);
  const contar = (gs: readonly GrupoDeNotas[], dor: boolean) => gs.reduce((s, g) => s + g.notas.filter((n) => n.dor === dor).length, 0);
  const noCartaoDeCima = contar(atencao, false);
  const secoes: SecaoDeNotas[] = [
    { chave: 'atencao', titulo: TITULO_PRECISA_DE_ATENCAO, grupos: atencao, total: contar(atencao, true), noCartaoDeCima: 0 },
    { chave: 'outras', titulo: TITULO_OUTRAS_NOTAS, grupos: outras, total: noCartaoDeCima + contar(outras, false), noCartaoDeCima },
  ];
  return secoes.filter((s) => s.total);
}

/** Sob "Outras notas", por que a contagem passa dos cartões à vista: "1 delas está acima, no cartão do aluno com dor."; nada se todas estão ali. */
export const textoDasNotasDeCima = (n: number): string | null =>
  n ? `${n === 1 ? '1 delas está' : `${n} delas estão`} acima, no cartão de quem também tem nota de dor.` : null;

/** O filtro do modal "Ver todas": as que faltam ver, só as de dor (também por ver) ou o histórico das vistas. */
export type FiltroDasNotas = 'ver' | 'dor' | 'vistas';

const passaNoFiltro = (a: AvisoDeNotaNoTreino, filtro: FiltroDasNotas): boolean =>
  filtro === 'vistas' ? !!a.vistoEm : !a.vistoEm && (filtro === 'ver' || a.dor === true);

/** O que o modal mostra: o filtro e a busca pelo nome do aluno (sem acento nem maiúsculas). "Marcar todas" vale só para isto. */
export function filtrarNotas(avisos: readonly AvisoDeNotaNoTreino[], filtro: FiltroDasNotas, busca = ''): AvisoDeNotaNoTreino[] {
  const nome = paraBusca(busca);
  return avisos.filter((a) => passaNoFiltro(a, filtro) && paraBusca(a.alunoNome).includes(nome));
}

/** As opções do filtro, com a contagem no rótulo: "Para ver 42" (o total exato), "Só dor 2", "Já vistas". A busca não muda as contagens. */
export function opcoesDoFiltro(avisos: readonly AvisoDeNotaNoTreino[], total: number): { valor: FiltroDasNotas; rotulo: string }[] {
  // As de dor por ver vêm antes do corte: só falta alguma na resposta se elas sozinhas a enchem.
  const dor = filtrarNotas(avisos, 'dor').length;
  return [
    { valor: 'ver', rotulo: `Para ver ${total}` },
    { valor: 'dor', rotulo: `Só dor ${dor}${dor >= LIMITE_DOS_AVISOS ? '+' : ''}` },
    { valor: 'vistas', rotulo: 'Já vistas' },
  ];
}

/**
 * O resumo no topo do modal: "42 notas · últimos 14 dias"; com filtro, busca ou nota fora do corte da API, "2 de 42 notas · …"; no
 * histórico, "5 notas vistas · …", com "+" na lista cheia (as vistas a API não conta, e pode haver mais fora dela).
 */
export function resumoDoModal(avisos: readonly AvisoDeNotaNoTreino[], filtro: FiltroDasNotas, busca: string, totalParaVer: number, dias = DIAS_DOS_AVISOS): string {
  const visiveis = filtrarNotas(avisos, filtro, busca).length;
  const vistas = filtro === 'vistas';
  const total = vistas ? filtrarNotas(avisos, 'vistas').length : totalParaVer;
  const mais = vistas && total > 0 && avisos.length >= LIMITE_DOS_AVISOS ? '+' : '';
  const nome = `${total === 1 ? 'nota' : 'notas'}${vistas ? (total === 1 ? ' vista' : ' vistas') : ''}`;
  return `${visiveis === total ? '' : `${visiveis} de `}${total}${mais} ${nome} · ${periodoDasNotas(dias).toLowerCase()}`;
}

/** "Marcar 40 como vistas (as 2 de dor continuam na lista)": o que o "Marcar todas como vistas" vai fazer. */
export function textoDoMarcarTodas(quantas: number, deDor: number): string {
  const dor = deDor === 0 ? '' : deDor === 1 ? ' (a de dor continua na lista)' : ` (as ${deDor} de dor continuam na lista)`;
  return `Marcar ${quantas} como ${quantas === 1 ? 'vista' : 'vistas'}${dor}`;
}

/** O botão do cartão do aluno: "Marcar como vista" com uma nota, "Marcar as 3 como vistas" com mais. */
export const rotuloDeMarcar = (quantas: number): string => (quantas === 1 ? 'Marcar como vista' : `Marcar as ${quantas} como vistas`);

/**
 * As notas que o cartão do Início mostra: até 2 (o resto vai para o "+1 nota"), mas nota de dor nunca fica escondida, mesmo que sejam
 * mais. Conta com a ordem do grupo ({@link GrupoDeNotas}): as de dor na frente.
 */
export const notasNoCartao = <N extends Pick<LinhaDaNota, 'dor'>>(notas: readonly N[]): N[] => notas.slice(0, Math.max(2, notas.filter((n) => n.dor).length));

/** O botão que abre o resto das notas do aluno: "+1 nota", "+3 notas". */
export const rotuloDeMaisNotas = (quantas: number): string => `+${quantas} ${quantas === 1 ? 'nota' : 'notas'}`;

/** Alunos no cartão do Início pela largura dele: 3 colunas mostram 6, 2 mostram 4 e 1 (celular) mostra 3, para a grade fechar. */
export const alunosNoCartao = (largura: number): number => ({ 1: 3, 2: 4, 3: 6 })[colunasPorLargura(largura)];

/** Colunas do cartão do Início (1, 2 ou 3 pela largura) e do modal (2 a partir de 900 px), nunca mais que os cartões: sobra não vira buraco. */
export const colunasDoCartao = (cartoes: number) => (largura: number): number => Math.min(colunasPorLargura(largura), Math.max(1, cartoes));
export const colunasDoModal = (cartoes: number) => (largura: number): number => (largura >= 900 && cartoes > 1 ? 2 : 1);

/** Os grupos na ordem das seções (dor primeiro), sem os títulos: o cartão do painel. */
export const gruposParaVer = (avisos: readonly AvisoDeNotaNoTreino[], hoje: string): GrupoDeNotas[] =>
  secoesDasNotas(avisos, hoje).flatMap((s) => s.grupos);

/** Os avisos já vistos, do visto mais recente ao mais antigo (o histórico "Vista por ..."). */
export const notasVistas = (avisos: readonly AvisoDeNotaNoTreino[]): AvisoDeNotaNoTreino[] =>
  avisos.filter((a) => !!a.vistoEm).sort((a, b) => Date.parse(b.vistoEm!) - Date.parse(a.vistoEm!) || a.id.localeCompare(b.id));

/** O treino concluído da nota: mesma sessão do plano e mesmo dia, com `id` do servidor (o "Ver treino" precisa dele). */
export function sessaoDaNota<S extends Pick<SessaoConcluidaDoServidor, 'id' | 'sessaoUid' | 'data'>>(
  sessoes: readonly S[], nota: Pick<AvisoDeNotaNoTreino, 'sessaoUid' | 'data'>,
): S | null {
  return sessoes.find((s) => !!s.id && s.sessaoUid === nota.sessaoUid && s.data === nota.data) ?? null;
}
