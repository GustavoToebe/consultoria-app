import type { AvisoDeNotaNoTreino } from '../api/avisosDeNota';
import type { SessaoConcluidaDoServidor } from '../api/tipos';
import { comMaiuscula, dataRelativa } from './datasRelativas';
import { dataParaTela, SEM_DADO } from './formatos';
import type { TamanhoDoBloco } from './painelBlocos';

/**
 * Bloco "Notas para ver" do Início do treinador (D7 e D15, regra `NOTA_NO_TREINO`): as notas que os alunos escreveram nos
 * exercícios e que o treinador ainda não abriu (`vistoEm` nulo), uma linha por nota, da mais nova à mais antiga, com o aluno,
 * o exercício e um trecho curto. Tocar abre o "Ver treino" (que marca o "Visto" e tira a nota daqui). A API manda até
 * {@link LIMITE_DOS_AVISOS} avisos (vistos e não vistos) dos últimos {@link DIAS_DOS_AVISOS} dias e não manda total: no teto,
 * a contagem ganha "+" ("12+"), nunca um total inventado.
 */
export const DIAS_DOS_AVISOS = 14;
export const LIMITE_DOS_AVISOS = 50;
/** Caracteres do trecho na linha (o servidor já corta; aqui cabe numa ou duas linhas do bloco). */
export const TAMANHO_DO_TRECHO = 90;
export const TITULO_DAS_NOTAS = 'Notas para ver';
export const PERIODO_DAS_NOTAS = `Últimos ${DIAS_DOS_AVISOS} dias`;
export const VAZIO_DAS_NOTAS = `Nenhuma nota para ver nos últimos ${DIAS_DOS_AVISOS} dias.`;
/** Exercício que já não está na versão do plano (o servidor manda o nome nulo). */
export const EXERCICIO_SEM_NOME = 'Exercício fora do plano';
/** A nota existe, mas o treino não foi salvo (ou ainda não chegou ao servidor): não há "Ver treino" para abrir. */
export const TREINO_NAO_ENCONTRADO = 'Esse treino ainda não foi salvo pelo aluno. A nota aparece aqui até ele salvar.';
export const NOTAS_NAO_CARREGARAM = 'As notas para ver não carregaram.';

/** Do mais novo ao mais antigo pelo instante real de `criadoEm` (não pelo texto ISO, que muda com o fuso); empate pelo id. */
export function ordenarAvisos(avisos: readonly AvisoDeNotaNoTreino[]): AvisoDeNotaNoTreino[] {
  return [...avisos].sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm) || a.id.localeCompare(b.id));
}

/** As notas para ver: sem "Visto", na ordem de {@link ordenarAvisos}. */
export function notasParaVer(avisos: readonly AvisoDeNotaNoTreino[]): AvisoDeNotaNoTreino[] {
  return ordenarAvisos(avisos.filter((a) => !a.vistoEm));
}

/**
 * Quantas notas para ver, como texto do "Ver todas (N)": "3"; com a lista da API no teto ({@link LIMITE_DOS_AVISOS}), "3+",
 * porque pode haver mais fora da resposta. Zero é sempre "0".
 */
export function contagemDasNotas(avisos: readonly Pick<AvisoDeNotaNoTreino, 'vistoEm'>[]): string {
  const n = avisos.filter((a) => !a.vistoEm).length;
  return n > 0 && avisos.length >= LIMITE_DOS_AVISOS ? `${n}+` : String(n);
}

/** Linha de cima da lista inteira: "1 nota para ver", "3 notas para ver", "50+ notas para ver" (a contagem de {@link contagemDasNotas}). */
export const textoDaContagem = (contagem: string): string => `${contagem} ${contagem === '1' ? 'nota' : 'notas'} para ver`;

/** O "Ver todas (N)" aparece quando sobra nota fora do bloco ou quando a API pode ter mais (teto). */
export const temMaisNotas = (paraVer: number, limite: number, contagem: string): boolean => paraVer > limite || contagem.endsWith('+');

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

/**
 * Palavras que fazem a nota ganhar o selo "Dor" e subir para "Precisa de atenção" (Gustavo, 21/12). Sem acento e em minúsculas: a nota
 * é normalizada antes da busca (sem diferenciar maiúsculas nem acento) e cada palavra vale inteira ("melhor" não casa "dor"). É o
 * único lugar para ajustar a lista. Sem IA: só estas palavras.
 */
export const PALAVRAS_DE_DOR = [
  'dor', 'dores', 'doendo', 'doeu', 'lesao', 'lesoes', 'machuquei', 'incomodo', 'incomodando', 'formigamento', 'travou', 'estalo', 'estalou',
] as const;

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const REGEX_DE_DOR = new RegExp(`(?<![a-z])(?:${PALAVRAS_DE_DOR.join('|')})(?![a-z])`);

// shortcut: não entende negação ("sem dor" também marca), troque por revisão do treinador se incomodar.
/** A nota menciona dor ou lesão (uma das {@link PALAVRAS_DE_DOR}, palavra inteira). Texto vazio ou nulo: não. */
export const mencionaDor = (texto: string | null | undefined): boolean => !!texto && REGEX_DE_DOR.test(semAcento(texto));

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
  /** Menciona dor ou lesão ({@link PALAVRAS_DE_DOR}). */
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
    // shortcut: a busca de dor lê só o trecho (80 caracteres), não a nota inteira (D7); troque por um indicador calculado no servidor se faltar dor.
    dor: mencionaDor(a.trecho), vistaPor: a.vistoPorNome, vistoEm: a.vistoEm,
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

/** Notas do mesmo aluno no mesmo dia (de Brasília): uma linha só, com as notas dentro (da mais nova à mais antiga). */
export interface GrupoDeNotas {
  chave: string;
  alunoId: string;
  alunoNome: string;
  /** "Hoje · 14:32" da nota mais nova do grupo. */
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
}

export const TITULO_PRECISA_DE_ATENCAO = 'Precisa de atenção';
export const TITULO_OUTRAS_NOTAS = 'Outras notas';

/**
 * As notas para ver, agrupadas por aluno e dia e separadas em "Precisa de atenção" (o grupo tem alguma nota com dor) e "Outras
 * notas"; em cada seção, o grupo mais recente primeiro. Seção vazia não entra. Só as sem "Visto" ({@link notasParaVer}).
 */
export function secoesDasNotas(avisos: readonly AvisoDeNotaNoTreino[], hoje: string): SecaoDeNotas[] {
  const grupos = new Map<string, GrupoDeNotas>();
  // Já na ordem do mais novo ao mais antigo: o primeiro de cada grupo é o mais novo, e a ordem dos grupos acompanha.
  for (const a of notasParaVer(avisos)) {
    const linha = linhaDaNota(a, hoje);
    const dia = quandoDaNota(a.criadoEm, hoje).dia;
    const chave = `${a.alunoId}|${dia}`;
    const g = grupos.get(chave);
    if (g) {
      g.notas.push(linha);
      g.dor = g.dor || linha.dor;
    } else grupos.set(chave, { chave, alunoId: a.alunoId, alunoNome: a.alunoNome, quando: linha.quando, quandoCompleto: linha.quandoCompleto, dor: linha.dor, notas: [linha] });
  }
  const todos = [...grupos.values()];
  const atencao = todos.filter((g) => g.dor);
  const outras = todos.filter((g) => !g.dor);
  return [
    ...(atencao.length ? [{ chave: 'atencao' as const, titulo: TITULO_PRECISA_DE_ATENCAO, grupos: atencao }] : []),
    ...(outras.length ? [{ chave: 'outras' as const, titulo: TITULO_OUTRAS_NOTAS, grupos: outras }] : []),
  ];
}

/** Os grupos na ordem das seções (dor primeiro), sem os títulos: o cartão do painel. */
export const gruposParaVer = (avisos: readonly AvisoDeNotaNoTreino[], hoje: string): GrupoDeNotas[] =>
  secoesDasNotas(avisos, hoje).flatMap((s) => s.grupos);

/** Os avisos já vistos, do visto mais recente ao mais antigo (o histórico "Vista por ..."). */
export const notasVistas = (avisos: readonly AvisoDeNotaNoTreino[]): AvisoDeNotaNoTreino[] =>
  avisos.filter((a) => !!a.vistoEm).sort((a, b) => Date.parse(b.vistoEm!) - Date.parse(a.vistoEm!) || a.id.localeCompare(b.id));

/** Linhas que cabem no bloco: Pequeno 3, Médio 5, Grande 10 (as mesmas dos Aniversários). */
export const limiteDeNotasNoBloco = (tamanho: TamanhoDoBloco): 3 | 5 | 10 => (tamanho === 1 ? 3 : tamanho === 2 ? 5 : 10);

/** O treino concluído da nota: mesma sessão do plano e mesmo dia, com `id` do servidor (o "Ver treino" precisa dele). */
export function sessaoDaNota<S extends Pick<SessaoConcluidaDoServidor, 'id' | 'sessaoUid' | 'data'>>(
  sessoes: readonly S[], nota: Pick<AvisoDeNotaNoTreino, 'sessaoUid' | 'data'>,
): S | null {
  return sessoes.find((s) => !!s.id && s.sessaoUid === nota.sessaoUid && s.data === nota.data) ?? null;
}
