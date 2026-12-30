/**
 * As anilhas que a folha "Carga e ajustes" já traz montadas (`docs/planos/carga-e-bateria.md`). Regra pura, tudo em kg: que peso
 * montar, com quais anilhas da academia e o que dizer quando a conta não fecha. Só monta; quem grava é o "Usar" da folha.
 */
import { QUANTIDADE_MAXIMA, temAnilhas, totalDaMontagem, type AnilhaNoSuporte, type MontagemDoAparelho } from './aparelho';
import { nosDoisLados, usaSuportes } from './cargaEAjustes';
import { cargasPossiveis, PESO_DO_INVENTARIO_MAXIMO_KG, type Academia } from './cargasPossiveis';
import { textoDaCarga, type UnidadeDeCarga } from './unidadeDeCarga';

const emCentesimos = (kg: number) => Math.round(kg * 100);

/**
 * As anilhas que somam exatamente `kg` com o menor número de peças (empate: a mais pesada primeiro); `null` se não fecha ou se
 * passa de `QUANTIDADE_MAXIMA` de um peso. Vale para um lado ou para um suporte dele. Pegar sempre a maior erra: 30 com 25, 15 e
 * 10 são duas de 15, e a de 25 não deixaria fechar.
 */
export function anilhasQueSomam(kg: number, anilhasKg: readonly number[]): AnilhaNoSuporte[] | null {
  if (!(kg > 0) || kg > PESO_DO_INVENTARIO_MAXIMO_KG || !anilhasKg.length || Math.abs(kg * 100 - emCentesimos(kg)) > 1e-6) return null;
  const alvo = emCentesimos(kg);
  const pesos = [...new Set(anilhasKg.map(emCentesimos))].filter((p) => p > 0).sort((a, b) => b - a);
  // Para cada soma, o menor número de peças e a mais pesada que faz parte dele.
  const pecas = new Array<number>(alvo + 1).fill(Infinity);
  const ultima = new Array<number>(alvo + 1).fill(0);
  pecas[0] = 0;
  for (let soma = 1; soma <= alvo; soma++) {
    for (const p of pesos) {
      if (p > soma || pecas[soma - p]! + 1 >= pecas[soma]!) continue;
      pecas[soma] = pecas[soma - p]! + 1;
      ultima[soma] = p;
    }
  }
  if (pecas[alvo] === Infinity) return null;
  const quantas = new Map<number, number>();
  for (let soma = alvo; soma > 0; soma -= ultima[soma]!) quantas.set(ultima[soma]!, (quantas.get(ultima[soma]!) ?? 0) + 1);
  const anilhas = [...quantas].sort(([a], [b]) => b - a).map(([p, quantidade]) => ({ kg: p / 100, quantidade }));
  return anilhas.some((a) => a.quantidade > QUANTIDADE_MAXIMA) ? null : anilhas;
}

export type Lados = Pick<MontagemDoAparelho, 'esquerdo' | 'direito'>;

/** O total dividido nos dois lados iguais, num suporte só. */
export function ladosParaOTotal(totalKg: number, anilhasKg: readonly number[]): Lados | null {
  const anilhas = anilhasQueSomam(totalKg / 2, anilhasKg);
  return anilhas && nosDoisLados([{ nome: 'Suporte 1', anilhas }]);
}

/** De onde veio o peso: a série (o aluno informou), o treinador, a sugestão do app ou a última vez. */
export type OrigemDoPeso = 'SERIE' | 'TREINO' | 'SUGESTAO' | 'ULTIMA';
export interface PesoPedido {
  kg: number;
  origem: OrigemDoPeso;
}
export interface PesosDaSerie {
  serieKg: number | null;
  /** A carga fixa do treinador. */
  fixaKg: number | null;
  sugestaoKg: number | null;
  ultimaKg: number | null;
}

/** O peso a montar, nesta ordem: série, carga fixa, sugestão, última vez. Nulo = a folha abre vazia. */
export function pesoAMontar(p: PesosDaSerie): PesoPedido | null {
  const ordem = [[p.serieKg, 'SERIE'], [p.fixaKg, 'TREINO'], [p.sugestaoKg, 'SUGESTAO'], [p.ultimaKg, 'ULTIMA']] as const;
  const [kg, origem] = ordem.find(([v]) => v != null && v > 0) ?? [];
  return kg == null || !origem ? null : { kg, origem };
}

const ABERTURA: Record<OrigemDoPeso, string> = {
  SERIE: 'Você informou', TREINO: 'O treino pede', SUGESTAO: 'A sugestão é', ULTIMA: 'Da última vez foram',
};
/** "O treino pede 82 kg". */
export const textoDoPedido = (p: PesoPedido, unidade: UnidadeDeCarga) => `${ABERTURA[p.origem]} ${textoDaCarga(p.kg, unidade)}`;

export interface OpcaoDeMontagem {
  kg: number;
  rotulo: 'O mais perto' | 'Logo acima' | 'Logo abaixo';
  lados: Lados;
}

export interface MontagemPronta {
  /** Nulo = barra vazia. */
  lados: Lados | null;
  /** `CALCULADA`: o app montou; `COPIA`: a da série ou a da última vez, como estava. */
  origem: 'CALCULADA' | 'COPIA' | null;
  /** O peso que não fecha com as anilhas e o que dá para montar perto dele. */
  naoFecha: (PesoPedido & { opcoes: OpcaoDeMontagem[] }) | null;
  /** O que dizer do peso fora disso: o pedido do treinador, sempre, ou o que ficou sem montar. */
  pedido: PesoPedido | null;
}

function opcoesPertoDe(kg: number, academia: Academia): OpcaoDeMontagem[] | null {
  const possiveis = cargasPossiveis('PLACAS_POR_LADO', academia);
  if (!possiveis || possiveis.contem(kg)) return null;
  const perto = possiveis.maisProxima(kg);
  const { abaixo, acima } = possiveis.vizinhas(kg);
  const vizinha = perto === abaixo ? ([acima, 'Logo acima'] as const) : ([abaixo, 'Logo abaixo'] as const);
  return ([[perto, 'O mais perto'], vizinha] as const).flatMap(([v, rotulo]) => {
    const lados = v == null ? null : ladosParaOTotal(v, academia.anilhasKg);
    return lados ? [{ kg: v!, rotulo, lados }] : [];
  });
}

/**
 * O que a folha mostra nas anilhas ao abrir, trocar de equipamento ou salvar as "Minhas anilhas". A montagem que a série já tem
 * vale sempre; a da última vez, quando dá o mesmo peso. Fora isso o app calcula, só com as anilhas da academia informadas.
 * Máquina com mais de um suporte: o app não sabe como dividir, então mostra a última como estava e diz o peso pedido.
 */
export function montagemPronta({ salva, ultima, pesos, academia }: {
  salva: MontagemDoAparelho | null;
  ultima: MontagemDoAparelho | null;
  pesos: PesosDaSerie;
  academia: Academia | null;
}): MontagemPronta {
  const alvo = pesoAMontar(pesos);
  const doTreino: PesoPedido | null = pesos.fixaKg != null && pesos.fixaKg > 0 ? { kg: pesos.fixaKg, origem: 'TREINO' } : null;
  const copiar = (m: MontagemDoAparelho): MontagemPronta => ({
    lados: { esquerdo: m.esquerdo, direito: m.direito }, origem: 'COPIA', naoFecha: null, pedido: doTreino ?? (alvo && alvo.kg !== totalDaMontagem(m) && alvo.origem !== 'ULTIMA' ? alvo : null),
  });
  /** O pedido do treinador que não fecha continua com as opções à vista, seja qual for o peso que está na série. */
  const comPedidoDoTreino = (p: MontagemPronta): MontagemPronta => {
    const opcoes = academia && doTreino && !p.naoFecha ? opcoesPertoDe(doTreino.kg, academia) : null;
    return opcoes?.length ? { ...p, naoFecha: { ...doTreino!, opcoes }, pedido: null } : p;
  };
  const guardada = ultima && temAnilhas(ultima) ? ultima : null;
  if (salva && temAnilhas(salva)) return usaSuportes(salva) ? copiar(salva) : comPedidoDoTreino(copiar(salva));
  if (guardada && alvo && totalDaMontagem(guardada) === alvo.kg) return usaSuportes(guardada) ? copiar(guardada) : comPedidoDoTreino(copiar(guardada));
  const deSuportes = usaSuportes(guardada);
  if (alvo && academia && !deSuportes) {
    const opcoes = opcoesPertoDe(alvo.kg, academia);
    const lados = opcoes ? opcoes[0]?.lados : ladosParaOTotal(alvo.kg, academia.anilhasKg);
    if (lados) {
      const naoFecha = opcoes && { ...alvo, opcoes };
      return comPedidoDoTreino({ lados, origem: 'CALCULADA', naoFecha, pedido: naoFecha?.origem === 'TREINO' ? null : doTreino });
    }
  }
  // Sem como calcular: a última vez serve de ponto de partida, menos quando o aluno já disse outro peso.
  if (guardada && alvo?.origem !== 'SERIE') return copiar(guardada);
  return { lados: null, origem: null, naoFecha: null, pedido: doTreino ?? alvo };
}
