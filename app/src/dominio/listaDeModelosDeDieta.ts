import type { Receita } from '../api/tipos';
import { filtrarModelos } from './colecoes';
import { normalizarDieta, textoDosItensSemKcal, totalDoDia } from './dieta';
import { numeroParaTela, plural, SEM_DADO } from './formatos';
import { secoesDaDieta } from './variacoesDaDieta';

/**
 * A lista da folha "Modelo de dieta" do editor de dieta (01/12, no padrão da "Usar semana de treino"): abas pela origem
 * (padrão do app ou da consultoria, decidida pela API), chips de objetivo, busca e a linha de kcal de cada modelo. Só
 * leitura. A escolha e as setas são as da receita (`receitaEscolhida`, `idDaTecla` de `listaDeReceitas`).
 */

export type AbaDeModelosDeDieta = 'TODOS' | 'PADRAO' | 'CONSULTORIA';

export const ABAS_DE_MODELOS_DE_DIETA: readonly { valor: AbaDeModelosDeDieta; rotulo: string }[] = [
  { valor: 'TODOS', rotulo: 'Todos' },
  { valor: 'PADRAO', rotulo: 'Padrão do app' },
  { valor: 'CONSULTORIA', rotulo: 'Da consultoria' },
];

export type ObjetivoDaDieta = 'EMAGRECIMENTO' | 'MANUTENCAO' | 'GANHO_DE_MASSA';

/** Chip "Todos" (nenhum filtro de objetivo). */
export const TODOS_OS_OBJETIVOS = 'TODOS';

const OBJETIVOS: readonly { valor: ObjetivoDaDieta; rotulo: string; termo: string }[] = [
  { valor: 'EMAGRECIMENTO', rotulo: 'Emagrecimento', termo: 'emagrec' },
  { valor: 'MANUTENCAO', rotulo: 'Manutenção', termo: 'manutenc' },
  { valor: 'GANHO_DE_MASSA', rotulo: 'Ganho de massa', termo: 'ganho de massa' },
];

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
const objetivoDoTexto = (texto: string | null | undefined): ObjetivoDaDieta | null => {
  const t = semAcento(texto ?? '');
  return t ? OBJETIVOS.find((o) => t.includes(o.termo))?.valor ?? null : null;
};

/**
 * O objetivo do modelo, para o filtro (não existe campo próprio na API): o texto livre `conteudo.objetivo` (os modelos
 * padrão trazem "Emagrecimento", "Manutenção", "Ganho de massa muscular") e, se ele não disser, o nome do modelo
 * ("Manutenção 2200 kcal"). Nenhum dos dois = `null`: o modelo só aparece no chip "Todos".
 */
export function objetivoDoModelo(r: Receita): ObjetivoDaDieta | null {
  return objetivoDoTexto(normalizarDieta(r.conteudo).objetivo) ?? objetivoDoTexto(r.nome);
}

const estaNaAba = (r: Receita, aba: AbaDeModelosDeDieta) => aba === 'TODOS' || r.origem === aba;

/** Quantos modelos de cada aba batem com a busca (o chip é da aba e não entra na contagem). */
export function contagemPorAba(modelos: readonly Receita[], busca: string): Record<AbaDeModelosDeDieta, number> {
  const achados = filtrarModelos(modelos, 'PLANO_DIETA', busca);
  return {
    TODOS: achados.length,
    PADRAO: achados.filter((r) => r.origem === 'PADRAO').length,
    CONSULTORIA: achados.filter((r) => r.origem === 'CONSULTORIA').length,
  };
}

/** Os modelos de dieta da aba, na ordem da API (sem busca nem chip). */
export function modelosDaAba(modelos: readonly Receita[], aba: AbaDeModelosDeDieta): Receita[] {
  return modelos.filter((r) => r.tipo === 'PLANO_DIETA' && estaNaAba(r, aba));
}

/**
 * Os chips de objetivo destes modelos: "Todos" e, na ordem fixa, só os objetivos que algum modelo tem. Sem nenhum, ou
 * com um só que todos os modelos têm, não há o que filtrar: lista vazia (a folha não mostra os chips).
 */
export function filtrosDeObjetivo(daAba: readonly Receita[]): { valor: string; rotulo: string }[] {
  const objetivos = daAba.map(objetivoDoModelo);
  const presentes = OBJETIVOS.filter((o) => objetivos.includes(o.valor));
  const filtraAlgo = presentes.length > 1 || (presentes.length === 1 && objetivos.includes(null));
  return filtraAlgo ? [{ valor: TODOS_OS_OBJETIVOS, rotulo: 'Todos' }, ...presentes.map(({ valor, rotulo }) => ({ valor, rotulo }))] : [];
}

/** O chip que vale: o escolhido, se ele existe entre estes modelos; senão "Todos". */
export function filtroEfetivo(daAba: readonly Receita[], filtro: string): string {
  return filtrosDeObjetivo(daAba).some((f) => f.valor === filtro) ? filtro : TODOS_OS_OBJETIVOS;
}

/** Os modelos que a lista mostra: os da aba, que batem com a busca (nome e descrição, sem acento) e têm o objetivo do chip. */
export function modelosDaLista(modelos: readonly Receita[], { aba, busca, filtro }: { aba: AbaDeModelosDeDieta; busca: string; filtro: string }): Receita[] {
  const daAba = modelosDaAba(modelos, aba);
  const efetivo = filtroEfetivo(daAba, filtro);
  return filtrarModelos(daAba, 'PLANO_DIETA', busca).filter((r) => efetivo === TODOS_OS_OBJETIVOS || objetivoDoModelo(r) === efetivo);
}

const kcal = (v: number) => `${numeroParaTela(v, 0)} kcal`;

/**
 * A linha do modelo na lista: a kcal do dia (só a opção A de cada refeição, como o total do editor) e o tamanho. Sem
 * variação: "1820 kcal · 4 refeições". Com variações, uma kcal por variação, nunca somadas: a faixa ("1650 a 2100 kcal
 * · 2 variações", ou uma kcal só se todas dão o mesmo). Item sem kcal não zera nada: a soma é a dos itens que têm e
 * `semKcal` diz quais ficaram de fora (a tela põe o selo "parcial"); "— kcal" só quando uma variação não tem item
 * com kcal nenhum, nunca 0.
 */
export function resumoDoModelo(conteudo: unknown): { texto: string; semKcal: string | null } {
  const c = normalizarDieta(conteudo);
  const secoes = secoesDaDieta(c);
  if (secoes.every((s) => s.refeicoes.length === 0)) return { texto: 'Sem refeições', semKcal: null };
  const somas = secoes.map((s) => totalDoDia(s.refeicoes));
  const totais = somas.map((t) => t.kcal);
  const conhecidos = totais.filter((t): t is number => t !== null);
  const min = Math.min(...conhecidos);
  const max = Math.max(...conhecidos);
  const valor = conhecidos.length < totais.length ? `${SEM_DADO} kcal`
    : Math.round(min) === Math.round(max) ? kcal(min) : `${numeroParaTela(min, 0)} a ${kcal(max)}`;
  const tamanho = c.variacoes.length ? plural(c.variacoes.length, 'variação', 'variações') : plural(c.refeicoes.length, 'refeição', 'refeições');
  const parcial = somas.some((t) => t.kcal !== null && t.parcial.kcal);
  const semKcal = parcial ? textoDosItensSemKcal(secoes.flatMap((s) => s.refeicoes.flatMap((r) => r.opcoes[0]?.itens ?? []))) : null;
  return { texto: `${valor} · ${tamanho}`, semKcal };
}

/** "Padrão do app" ou "Da consultoria", como as abas. */
export const rotuloDaOrigem = (r: Receita) => (r.origem === 'PADRAO' ? 'Padrão do app' : 'Da consultoria');

/** O nome do objetivo para a prévia ("Ganho de massa"); `null` sem objetivo reconhecido. */
export const rotuloDoObjetivo = (o: ObjetivoDaDieta | null) => OBJETIVOS.find((x) => x.valor === o)?.rotulo ?? null;
