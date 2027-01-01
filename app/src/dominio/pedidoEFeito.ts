/**
 * O peso por ponto que o treinador pediu ao lado do que o aluno fez, para o "Ver treino" e o modal dos treinos concluídos
 * (`docs/planos/perfil-de-resistencia.md`, passo 6). Regra pura. O pedido é o da versão executada (`SerieFeita.divisaoPedida`) e o
 * feito é a montagem gravada naquele dia: um não reescreve o outro. O quilo do pedido é só a conta da % sobre o que ele pôs de cada
 * lado; com os lados diferentes não há um peso de partida e fica a %.
 */
import type { SerieFeita } from '../api/tipos';
import { lerMontagem, MAQUINA_SEM_ESSE_AJUSTE, montagemUsada, pesoDoSuporte, subtotalDoLado, temAnilhas, type MontagemDoAparelho, type SuporteDeAnilhas } from './aparelho';
import { mesmoPonto, textoDoPerfil } from './perfilDeResistencia';
import { dividirPelosPontos } from './pesoPorPonto';
import { textoDaSerieFeita } from './treinoConcluidoNaFicha';
import { textoDaCarga, unidadeColada, type UnidadeDeCarga } from './unidadeDeCarga';

export const SEM_PESO_POR_PONTO = 'Não informou o peso por ponto';

export interface LinhaDoPonto {
  ponto: string;
  /** "70% · 28 kg"; "—" no ponto que o treinador não pediu. */
  pedido: string;
  /** "27,5 kg", "Esquerdo 20 kg" e "Direito 17,5 kg" ou "sem peso"; vazio com `semFeito`. */
  feito: string[];
}
export interface PedidoEFeito {
  chave: string;
  /** "WS 80 kg × 8, WS 80 kg × 7": as séries deste quadro. */
  series: string;
  /** Um por ponto; com `semFeito`, só o pedido ("70% em cima"). */
  linhas: LinhaDoPonto[];
  /** No lugar do feito: "Máquina sem esse ajuste" ou "Não informou o peso por ponto". */
  semFeito: string | null;
}

const doPonto = (lado: readonly SuporteDeAnilhas[], nome: string) => pesoDoSuporte(lado.find((s) => mesmoPonto(s.nome, nome)));

function linhasDaSerie(divisao: NonNullable<SerieFeita['divisaoPedida']>, m: MontagemDoAparelho | null, unidade: UnidadeDeCarga): Pick<PedidoEFeito, 'linhas' | 'semFeito'> {
  const peso = (kg: number) => unidadeColada(textoDaCarga(kg, unidade));
  const suportes = m ? [...m.esquerdo, ...m.direito].filter((s) => s.anilhas.length) : [];
  const nosPontos = !m?.semDivisao && suportes.some((s) => divisao.some((p) => mesmoPonto(p.nome, s.nome)));
  if (!m || !nosPontos) {
    return {
      linhas: divisao.filter((p) => p.percentual).map((p) => ({ ponto: p.nome.trim(), pedido: `${p.percentual}%`, feito: [] })),
      semFeito: m?.semDivisao ? MAQUINA_SEM_ESSE_AJUSTE : SEM_PESO_POR_PONTO,
    };
  }
  const [esquerdo, direito] = [subtotalDoLado(m.esquerdo), subtotalDoLado(m.direito)];
  const pedidoEmKg = esquerdo != null && esquerdo === direito ? dividirPelosPontos(esquerdo, divisao) : null;
  const feito = (nome: string): string[] => {
    const [e, d] = [doPonto(m.esquerdo, nome), doPonto(m.direito, nome)];
    if (esquerdo != null && direito != null && e === d) return [e ? peso(e) : 'sem peso'];
    return [...(esquerdo != null ? [`Esquerdo ${e ? peso(e) : 'sem peso'}`] : []), ...(direito != null ? [`Direito ${d ? peso(d) : 'sem peso'}`] : [])];
  };
  // Ponto que ele não pediu (0%) só aparece se o aluno pôs peso ali.
  const pedidos = divisao.flatMap((p, i) => {
    if (!p.percentual && !doPonto(m.esquerdo, p.nome) && !doPonto(m.direito, p.nome)) return [];
    return [{ ponto: p.nome.trim(), pedido: [p.percentual ? `${p.percentual}%` : '—', p.percentual && pedidoEmKg ? peso(pedidoEmKg[i]!) : null].filter(Boolean).join(' · '), feito: feito(p.nome) }];
  });
  const outros = suportes.map((s) => s.nome.trim()).filter((n, i, todos) => !divisao.some((p) => mesmoPonto(p.nome, n)) && todos.findIndex((x) => mesmoPonto(x, n)) === i);
  return { linhas: [...pedidos, ...outros.map((ponto) => ({ ponto, pedido: '—', feito: feito(ponto) }))], semFeito: null };
}

/** Um quadro por combinação de pedido e feito, na ordem das séries; as iguais juntas. Só série feita que pedia o peso por ponto. */
export function pedidoEFeito(series: readonly SerieFeita[], unidade: UnidadeDeCarga): PedidoEFeito[] {
  const quadros = new Map<string, PedidoEFeito>();
  for (const s of series) {
    if (!s.concluida || !s.divisaoPedida?.length) continue;
    const quadro = linhasDaSerie(s.divisaoPedida, montagemUsada(lerMontagem(s.montagem), s.etapas), unidade);
    const chave = JSON.stringify(quadro);
    const igual = quadros.get(chave);
    const texto = textoDaSerieFeita(s, unidade);
    if (igual) igual.series += `, ${texto}`;
    else quadros.set(chave, { chave, series: texto, ...quadro });
  }
  return [...quadros.values()];
}

/** As séries como a linha "Aparelho:" as mostra junto do quadro: onde ele já diz o peso de cada ponto, sobram a máquina e os ajustes. */
export const semOQueOQuadroDiz = (series: readonly SerieFeita[]): SerieFeita[] => series.map((s) => {
  const m = s.concluida && s.divisaoPedida?.length ? lerMontagem(s.montagem) : null;
  if (!m) return s;
  const { semDivisao: _, ...base } = m;
  const noQuadro = temAnilhas(m) && [...m.esquerdo, ...m.direito].some((x) => s.divisaoPedida!.some((p) => mesmoPonto(p.nome, x.nome)));
  return { ...s, montagem: noQuadro ? { ...base, esquerdo: [], direito: [] } : base };
});

/** O pedido numa linha, para os históricos densos: "70% em cima · 30% embaixo"; nulo sem pedido por ponto. */
export function pedidosPorPonto(series: readonly Pick<SerieFeita, 'divisaoPedida'>[]): string | null {
  return [...new Set(series.map((s) => textoDoPerfil({ divisao: s.divisaoPedida ?? [] })).filter((t) => t !== null))].join('; ') || null;
}
