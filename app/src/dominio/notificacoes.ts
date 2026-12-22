import type { ItemDoSino } from '../api/tipos';
import type { Novidade } from '../novidades/leitura';
import { rotaInterna } from '../novidades/leitura';

/**
 * Regras puras do sino (central de notificações, N3): contador, agrupamento por dia, "há N dias", ícone por tipo, destino válido e a
 * soma de avisos, comunicados e novidades. A tela só desenha. O dia é o de Brasília (UTC−3 fixo, como `dataEmBrasilia`).
 */

/** O contador mostra até este valor; acima dele, "99+". */
export const LIMITE_DO_CONTADOR = 99;

/** O texto da bolinha do sino: vazio sem não lidas, o número até 99 e "99+" acima. */
export function contagemParaTela(naoLidas: number): string {
  const n = Math.max(0, Math.trunc(naoLidas) || 0);
  if (n === 0) return '';
  return n > LIMITE_DO_CONTADOR ? `${LIMITE_DO_CONTADOR}+` : String(n);
}

/** Para o leitor de tela: "3 notificações não lidas". */
export function rotuloDoContador(naoLidas: number): string {
  const n = Math.max(0, Math.trunc(naoLidas) || 0);
  if (n === 0) return 'Nenhuma notificação não lida';
  if (n > LIMITE_DO_CONTADOR) return `Mais de ${LIMITE_DO_CONTADOR} notificações não lidas`;
  return n === 1 ? '1 notificação não lida' : `${n} notificações não lidas`;
}

/**
 * O número do sino: o que a API conta (avisos e comunicados não lidos) mais as novidades não vistas do treinador. O aluno passa 0
 * nas novidades. Valor inválido conta como 0.
 */
export function totalDoSino(naoLidasDaApi: number, novidadesNaoVistas = 0): number {
  const inteiro = (v: number) => Math.max(0, Math.trunc(v) || 0);
  return inteiro(naoLidasDaApi) + inteiro(novidadesNaoVistas);
}

/** Só rota interna do app (o mesmo formato da Central e da API): começa com "/", sem "//", esquema nem host; query simples no fim. */
const DESTINO = /^\/([A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*)?(\?[A-Za-z0-9_=&.-]*)?$/;

/** A rota para navegar, ou `null` se o destino não vale (ausente, URL externa, fora do formato). Nunca navega para URL externa. */
export function destinoValido(destino: string | null | undefined): string | null {
  return typeof destino === 'string' && destino.length <= 200 && DESTINO.test(destino) ? destino : null;
}

/** O nome do ícone (a tela traduz para o `lucide`): um por tipo, `sino` para o que não se conhece. */
export type IconeDoSino = 'calendario' | 'treino' | 'alerta' | 'nota' | 'cobranca' | 'pausa' | 'retorno' | 'satisfacao' | 'exame' | 'mensagem' | 'comunicado' | 'novidade' | 'sino';

const ICONES: Readonly<Record<string, IconeDoSino>> = {
  COMPROMISSO: 'calendario',
  PLANO_LIBERADO: 'treino',
  ATUALIZACAO_ATENCAO: 'alerta',
  NOTA_NO_TREINO: 'nota',
  COBRANCA_ATRASADA: 'cobranca',
  ACESSO_PAUSADO: 'pausa',
  REENGAJAMENTO: 'retorno',
  SATISFACAO: 'satisfacao',
  EXAME_ENVIADO: 'exame',
  MENSAGEM: 'mensagem',
  AUTOMACAO_REVISAR: 'mensagem',
  AUTOMACAO_RESPOSTA: 'mensagem',
  COMUNICADO: 'comunicado',
  NOVIDADE: 'novidade',
};

export const iconeDoTipo = (tipo: string): IconeDoSino => (Object.hasOwn(ICONES, tipo) ? ICONES[tipo] : 'sino');

const DIA_MS = 86_400_000;
const diaEmBrasilia = (instante: string | Date): string =>
  new Date((typeof instante === 'string' ? Date.parse(instante) : instante.getTime()) - 3 * 3600 * 1000).toISOString().slice(0, 10);
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / DIA_MS);

/**
 * "agora", "há 5 min", "há 2 h" no mesmo dia; "ontem"; "há 3 dias" até 30 dias; depois a data curta ("05/10", com o ano em outro ano).
 * Instante inválido ou no futuro vira "agora".
 */
export function haQuantoTempo(criadaEm: string, agora: Date = new Date()): string {
  const t = Date.parse(criadaEm);
  if (Number.isNaN(t)) return '';
  const minutos = Math.floor((agora.getTime() - t) / 60_000);
  const dias = diasEntre(diaEmBrasilia(criadaEm), diaEmBrasilia(agora));
  if (dias <= 0) {
    if (minutos < 1) return 'agora';
    return minutos < 60 ? `há ${minutos} min` : `há ${Math.floor(minutos / 60)} h`;
  }
  if (dias === 1) return 'ontem';
  if (dias <= 30) return `há ${dias} dias`;
  const [a, m, d] = diaEmBrasilia(criadaEm).split('-');
  return a === diaEmBrasilia(agora).slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${a}`;
}

export interface GrupoDoDia<T> {
  /** AAAA-MM-DD (Brasília). */
  dia: string;
  /** "Hoje", "Ontem" ou "05/10" (com o ano em outro ano). */
  rotulo: string;
  itens: T[];
}

/**
 * Agrupa por dia (Brasília) mantendo a ordem de entrada: os itens já vêm do mais novo ao mais antigo, então os grupos também.
 * Quem tem instante inválido fica de fora (nunca vem da API).
 */
export function agruparPorDia<T extends { criadaEm: string }>(itens: readonly T[], agora: Date = new Date()): GrupoDoDia<T>[] {
  const hoje = diaEmBrasilia(agora);
  const grupos: GrupoDoDia<T>[] = [];
  for (const item of itens) {
    if (Number.isNaN(Date.parse(item.criadaEm))) continue;
    const dia = diaEmBrasilia(item.criadaEm);
    let grupo = grupos.find((g) => g.dia === dia);
    if (!grupo) {
      const d = diasEntre(dia, hoje);
      const [a, m, dd] = dia.split('-');
      const rotulo = d === 0 ? 'Hoje' : d === 1 ? 'Ontem' : a === hoje.slice(0, 4) ? `${dd}/${m}` : `${dd}/${m}/${a}`;
      grupo = { dia, rotulo, itens: [] };
      grupos.push(grupo);
    }
    grupo.itens.push(item);
  }
  return grupos;
}

/** A aba "Não lidas". */
export const soNaoLidas = <T extends { lida: boolean }>(itens: readonly T[]): T[] => itens.filter((i) => !i.lida);

/** A novidade do app como item do sino (`id` com o prefixo `novidade:`; ela é "lida" quando já foi vista). Meio-dia de Brasília como hora. */
export function itemDaNovidade(n: Novidade, vistas: ReadonlySet<string>): ItemDoSino {
  return {
    id: `novidade:${n.id}`,
    origem: 'NOVIDADE',
    tipo: 'NOVIDADE',
    titulo: n.titulo,
    texto: n.resumo,
    corpo: n.corpo,
    destino: n.link !== null && rotaInterna(n.link) ? destinoValido(n.link) : null,
    urgente: false,
    criadaEm: `${n.data}T12:00:00-03:00`,
    lida: vistas.has(n.id),
  };
}

/** Um item do sino que veio das novidades do app (e não da API): marcar como lido usa `marcarNovidadesVistas`, não `/notificacoes`. */
export const ehNovidade = (item: Pick<ItemDoSino, 'id'>): boolean => item.id.startsWith('novidade:');

/**
 * Com páginas da API ainda por carregar, só entram as novidades da janela já carregada (até o item mais antigo da API): sem
 * isto as novidades antigas iriam para o fim e os avisos da próxima página entrariam no meio delas. `null` = tudo carregado.
 */
export function novidadesNaJanela(novidades: readonly Novidade[], maisAntigaCarregada: string | null): Novidade[] {
  if (maisAntigaCarregada === null) return [...novidades];
  const limite = Date.parse(maisAntigaCarregada);
  if (Number.isNaN(limite)) return [...novidades];
  return novidades.filter((n) => Date.parse(`${n.data}T12:00:00-03:00`) >= limite);
}

/** O que o toque no item faz: comunicado e novidade abrem a folha (corpo, Fechar e Marcar como lido); aviso vai ao destino. */
export function acaoDoToque(item: Pick<ItemDoSino, 'origem' | 'destino'>): 'folha' | 'destino' | 'marcar' {
  if (item.origem === 'COMUNICADO' || item.origem === 'NOVIDADE') return 'folha';
  return destinoValido(item.destino) ? 'destino' : 'marcar';
}

/**
 * O corpo do comunicado para o leitor de Markdown das novidades, que ainda não desenha imagem: `![texto](url)` sai inteiro
 * (sem sobrar "!" nem virar link). shortcut: imagem fora do corpo; quando o leitor ganhar imagem (decisão 5 do plano), tirar.
 */
export const corpoSemImagens = (corpo: string): string => corpo.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\n{3,}/g, '\n\n').trim();

/** Junta os itens da API com as novidades (treinador), do mais novo ao mais antigo. Aluno passa lista vazia de novidades. */
export function mesclarComNovidades(itens: readonly ItemDoSino[], novidades: readonly Novidade[], vistas: ReadonlySet<string>): ItemDoSino[] {
  return [...itens, ...novidades.map((n) => itemDaNovidade(n, vistas))].sort((a, b) => Date.parse(b.criadaEm) - Date.parse(a.criadaEm));
}
