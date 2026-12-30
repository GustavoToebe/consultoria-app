/**
 * Cargas que o aluno consegue montar na academia dele (plano `docs/planos/academia-e-cargas-possiveis-21-12.md`).
 * Regra pura, sem tela, sem API: o inventário mora nas preferências do aluno (e na conta dele, `dominio/academiaSincronizada`),
 * os pesos de cada máquina de pino no cadastro dela (`dominio/pilhaDaMaquina`), e tudo aqui é em kg.
 *
 * Decisões do Gustavo (21/12): só as anilhas contam (a barra e o carrinho ficam fora do total); equipamentos barra, placas
 * por lado, pilha, pilha com pesos auxiliares e halteres; uma academia só, sem limite de anilhas. Sem inventário nada muda:
 * quem chama passa `null` e vale o arredondamento de sempre.
 *
 * Em vez de guloso, calcula TODOS os totais montáveis numa grade de centésimos de kg (anilhas sem limite de quantidade),
 * o que vale para qualquer conjunto de anilhas (o guloso erra em {15, 10}). Pesos auxiliares são lidos como soma de
 * subconjunto: cada um entra no máximo uma vez.
 */

export type TipoDeEquipamento = 'BARRA' | 'PLACAS_POR_LADO' | 'PILHA' | 'PILHA_COM_AUXILIARES' | 'HALTER';

/** Na ordem em que a escolha os mostra. */
export const TIPOS_DE_EQUIPAMENTO: readonly TipoDeEquipamento[] = ['PILHA', 'PILHA_COM_AUXILIARES', 'PLACAS_POR_LADO', 'BARRA', 'HALTER'];

export const NOME_DO_EQUIPAMENTO: Record<TipoDeEquipamento, string> = {
  PILHA: 'Máquina de pino',
  PILHA_COM_AUXILIARES: 'Máquina de pino com pesos soltos',
  PLACAS_POR_LADO: 'Máquina com anilhas',
  BARRA: 'Barra com anilhas',
  HALTER: 'Halteres',
};

const DETALHE_DO_EQUIPAMENTO: Record<TipoDeEquipamento, string> = {
  PILHA: 'A pilha de placas com o pino',
  PILHA_COM_AUXILIARES: 'A pilha com os pesos soltos da academia',
  PLACAS_POR_LADO: 'Você coloca anilha dos dois lados',
  BARRA: 'Só as anilhas entram na conta',
  HALTER: 'A carga é a de cada mão',
};

/**
 * As opções de equipamento, as mesmas na folha "Carga e ajustes" e na linha Equipamento do exercício. A pilha com pesos soltos só
 * aparece para quem os informou na academia (ou já a escolheu).
 */
export const opcoesDeEquipamento = (academia: Academia | null, atual: TipoDeEquipamento | null) =>
  TIPOS_DE_EQUIPAMENTO.filter((t) => t !== 'PILHA_COM_AUXILIARES' || t === atual || !!academia?.pilha.auxiliaresKg.length)
    .map((valor) => ({ valor, rotulo: NOME_DO_EQUIPAMENTO[valor], detalhe: DETALHE_DO_EQUIPAMENTO[valor] }));

/** O que a academia tem para as pilhas; as placas de cada máquina ficam no cadastro dela. */
export interface PilhaDaAcademia {
  /** Pesos soltos (ex.: 1 e 2,5) que se somam à pilha, cada um no máximo uma vez. */
  auxiliaresKg: number[];
}

/** O que a academia do aluno tem. Tudo em kg; a unidade de exibição não muda isto. */
export interface Academia {
  /** Pesos das anilhas que existem (sem limite de quantidade de cada uma). */
  anilhasKg: number[];
  pilha: PilhaDaAcademia;
  /** Pesos dos halteres que existem (um por mão). */
  halteresKg: number[];
}

/** Sugestão inicial do cadastro (citadas na gravação); a tela as oferece marcadas e editáveis. Nunca vira inventário sozinha. */
export const ANILHAS_SUGERIDAS: readonly number[] = [20, 10, 5, 2.5];

export const ANILHAS_MAXIMO = 12;
export const AUXILIARES_MAXIMO = 6;
export const HALTERES_MAXIMO = 60;
/** Peso máximo aceito em cada campo do inventário (a carga de qualquer série vai até 2000 kg). */
export const PESO_DO_INVENTARIO_MAXIMO_KG = 1000;
/** Teto da carga montável: o da série (2000 kg). */
const LIMITE_KG = 2000;
const LIMITE_CENTESIMOS = LIMITE_KG * 100;

const emCentesimos = (kg: number) => Math.round(kg * 100);
const deCentesimos = (c: number) => c / 100;

/** Peso de equipamento válido: finito, de 0,01 a 1000 kg, até 2 casas. */
export function pesoDoInventarioValido(kg: unknown): kg is number {
  return typeof kg === 'number' && Number.isFinite(kg) && kg > 0 && kg <= PESO_DO_INVENTARIO_MAXIMO_KG && Math.abs(kg * 100 - Math.round(kg * 100)) < 1e-6;
}

function pesosDe(valor: unknown, maximo: number, ordem: 'asc' | 'desc'): number[] {
  if (!Array.isArray(valor)) return [];
  const unicos = [...new Set(valor.filter(pesoDoInventarioValido).map((p) => deCentesimos(emCentesimos(p))))];
  unicos.sort((a, b) => (ordem === 'asc' ? a - b : b - a));
  return unicos.slice(0, maximo);
}

/** A academia salva (ou qualquer lixo): valor inválido sai, tudo vazio = sem academia (`null`). Sem leitura de formato velho. */
export function normalizarAcademia(qualquer: unknown): Academia | null {
  if (!qualquer || typeof qualquer !== 'object' || Array.isArray(qualquer)) return null;
  const o = qualquer as Record<string, unknown>;
  const p = o.pilha && typeof o.pilha === 'object' && !Array.isArray(o.pilha) ? (o.pilha as Record<string, unknown>) : {};
  const academia: Academia = {
    anilhasKg: pesosDe(o.anilhasKg, ANILHAS_MAXIMO, 'desc'),
    pilha: { auxiliaresKg: pesosDe(p.auxiliaresKg, AUXILIARES_MAXIMO, 'asc') },
    halteresKg: pesosDe(o.halteresKg, HALTERES_MAXIMO, 'asc'),
  };
  const vazia = academia.anilhasKg.length === 0 && academia.pilha.auxiliaresKg.length === 0 && academia.halteresKg.length === 0;
  return vazia ? null : academia;
}

/** O que falta para o equipamento valer na academia (texto para a tela dizer o que cadastrar); `null` = pronto. */
export function faltaNaAcademia(tipo: TipoDeEquipamento, academia: Academia | null): string | null {
  if (!academia) return 'Informe a sua academia.';
  switch (tipo) {
    case 'BARRA':
    case 'PLACAS_POR_LADO':
      return academia.anilhasKg.length > 0 ? null : 'Informe as anilhas da academia.';
    // As placas são de cada máquina: quem as pede é a folha "Carga e ajustes".
    case 'PILHA':
    case 'PILHA_COM_AUXILIARES':
      return null;
    case 'HALTER':
      return academia.halteresKg.length > 0 ? null : 'Informe os halteres da academia.';
  }
}

export interface CargasPossiveis {
  /** A carga (kg, até 2 casas) é montável. */
  contem(kg: number): boolean;
  /** A montável mais próxima; empate vai para a menor. `null` sem carga positiva ou sem nenhuma montável. */
  maisProxima(kg: number): number | null;
  /** Montável logo abaixo e logo acima (estritamente), para mostrar as vizinhas. */
  vizinhas(kg: number): { abaixo: number | null; acima: number | null };
  /** A menor montável estritamente maior que `kg` (a progressão sobe para a próxima que existe). */
  proximaAcima(kg: number): number | null;
  /** A menor montável maior ou igual a `kg` (arredondar "para cima"). */
  proximaAcimaOuIgual(kg: number): number | null;
}

const memo = new Map<string, Uint8Array>();

function grade(chave: string, montar: (reach: Uint8Array) => void): Uint8Array {
  let reach = memo.get(chave);
  if (!reach) {
    reach = new Uint8Array(LIMITE_CENTESIMOS + 1);
    montar(reach);
    reach[0] = 0; // carga zero nunca é sugestão
    memo.set(chave, reach);
  }
  return reach;
}

/** Totais montáveis com anilhas dos dois lados (barra ou placas por lado): 2 × qualquer soma de anilhas de um lado. */
function totaisComAnilhas(anilhasKg: readonly number[]): Uint8Array {
  return grade(`A:${anilhasKg.join(',')}`, (reach) => {
    const porLado = new Uint8Array(LIMITE_CENTESIMOS / 2 + 1);
    porLado[0] = 1;
    for (const p of anilhasKg.map(emCentesimos)) for (let v = p; v < porLado.length; v++) if (porLado[v - p]) porLado[v] = 1;
    for (let v = 0; v < porLado.length; v++) if (porLado[v]) reach[2 * v] = 1;
  });
}

/** Totais da pilha de uma máquina: cada placa mais qualquer subconjunto dos pesos soltos. */
function totaisDaPilha(placasKg: readonly number[], auxiliaresKg: readonly number[]): Uint8Array {
  const aux = auxiliaresKg.map(emCentesimos);
  return grade(`P:${placasKg.join(',')}:${aux.join(',')}`, (reach) => {
    const somas = new Set<number>([0]);
    for (const a of aux) for (const s of [...somas]) somas.add(s + a);
    for (const s of somas) for (const p of placasKg) if (emCentesimos(p) + s <= LIMITE_CENTESIMOS) reach[emCentesimos(p) + s] = 1;
  });
}

function totaisDosHalteres(halteresKg: readonly number[]): Uint8Array {
  return grade(`H:${halteresKg.join(',')}`, (reach) => {
    for (const h of halteresKg.map(emCentesimos)) if (h <= LIMITE_CENTESIMOS) reach[h] = 1;
  });
}

function sobre(reach: Uint8Array): CargasPossiveis {
  const abaixoDe = (c: number): number | null => {
    for (let v = Math.min(c, LIMITE_CENTESIMOS); v >= 1; v--) if (reach[v]) return v;
    return null;
  };
  const acimaOuIgual = (c: number): number | null => {
    for (let v = Math.max(c, 1); v <= LIMITE_CENTESIMOS; v++) if (reach[v]) return v;
    return null;
  };
  const kg = (c: number | null) => (c == null ? null : deCentesimos(c));
  return {
    contem: (carga) => {
      const c = emCentesimos(carga);
      return c >= 1 && c <= LIMITE_CENTESIMOS && reach[c] === 1;
    },
    maisProxima: (carga) => {
      if (!Number.isFinite(carga) || carga <= 0) return null;
      const c = emCentesimos(carga);
      const baixo = abaixoDe(c);
      const alto = acimaOuIgual(c);
      if (baixo == null || alto == null) return kg(baixo ?? alto);
      return kg(c - baixo <= alto - c ? baixo : alto);
    },
    vizinhas: (carga) => {
      const c = emCentesimos(carga);
      return { abaixo: kg(abaixoDe(c - 1)), acima: kg(acimaOuIgual(c + 1)) };
    },
    proximaAcima: (carga) => kg(acimaOuIgual(emCentesimos(carga) + 1)),
    proximaAcimaOuIgual: (carga) => kg(acimaOuIgual(emCentesimos(carga))),
  };
}

/**
 * As cargas montáveis do `tipo`, ou `null` quando falta o cadastro: sem inventário do equipamento o app não sugere nada
 * diferente do de hoje. Na máquina de pino valem as placas dela (`placasKg`, `kgDasPlacas`), com ou sem academia; pilha com
 * auxiliares sem nenhum auxiliar vale como pilha simples.
 */
export function cargasPossiveis(tipo: TipoDeEquipamento, academia: Academia | null, placasKg: readonly number[] = []): CargasPossiveis | null {
  if (tipo === 'PILHA' || tipo === 'PILHA_COM_AUXILIARES') {
    if (!placasKg.length) return null;
    return sobre(totaisDaPilha(placasKg, tipo === 'PILHA_COM_AUXILIARES' ? academia?.pilha.auxiliaresKg ?? [] : []));
  }
  if (!academia || faltaNaAcademia(tipo, academia) != null) return null;
  return sobre(tipo === 'HALTER' ? totaisDosHalteres(academia.halteresKg) : totaisComAnilhas(academia.anilhasKg));
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Sugestão do tipo de equipamento pelo campo Equipamento da biblioteca (texto livre do treinador; no catálogo: Barra,
 * Halteres, Polia, Smith, Máquina...). Só o que não deixa dúvida; o resto (máquina, peso corporal, cardio) volta `null` e a
 * tela pergunta. O aluno pode trocar: a escolha dele vale mais (`tipoDoExercicio`).
 */
export function sugerirTipoDeEquipamento(equipamento: string | null | undefined, modalidade?: string | null): TipoDeEquipamento | null {
  if (modalidade === 'CARDIO' || modalidade === 'PESO_CORPORAL') return null;
  const t = semAcento(equipamento ?? '');
  if (!t) return null;
  if (/halter|dumbbell/.test(t)) return 'HALTER';
  if (/barra|smith|barbell/.test(t)) return 'BARRA';
  if (/polia|cabo|crossover|pulley/.test(t)) return 'PILHA';
  if (/placa/.test(t)) return 'PLACAS_POR_LADO';
  return null;
}

/** Escolhas do aluno por exercício da biblioteca (no aparelho): o tipo, ou `null` quando não escolheu nem há sugestão. */
export const EXERCICIOS_COM_TIPO_MAXIMO = 500;

export function tipoDoExercicio(
  escolhas: Readonly<Record<string, TipoDeEquipamento>>,
  exercicio: { exercicioId?: string | null; equipamento?: string | null; modalidade?: string | null },
): TipoDeEquipamento | null {
  const escolhido = exercicio.exercicioId ? escolhas[exercicio.exercicioId] : undefined;
  return escolhido ?? sugerirTipoDeEquipamento(exercicio.equipamento, exercicio.modalidade);
}

/** Texto de leitura com tipo desconhecido vira `null` (lixo no armazenamento nunca derruba o app). */
export function ehTipoDeEquipamento(valor: unknown): valor is TipoDeEquipamento {
  return typeof valor === 'string' && (TIPOS_DE_EQUIPAMENTO as readonly string[]).includes(valor);
}

/** As escolhas salvas: só id de texto curto com tipo conhecido, até o teto. */
export function normalizarTiposDosExercicios(valor: unknown): Record<string, TipoDeEquipamento> {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return {};
  const saida: Record<string, TipoDeEquipamento> = {};
  for (const [id, tipo] of Object.entries(valor as Record<string, unknown>)) {
    if (Object.keys(saida).length >= EXERCICIOS_COM_TIPO_MAXIMO) break;
    if (id.length > 0 && id.length <= 64 && ehTipoDeEquipamento(tipo)) saida[id] = tipo;
  }
  return saida;
}

/**
 * Halteres de uma faixa ("do de 2 kg ao de 40 kg, de 2 em 2"): a lista que a academia tem, para o cadastro não pedir peso por
 * peso. `null` quando a faixa não vale (peso fora da regra, menor acima do maior) ou passa de `HALTERES_MAXIMO` pesos.
 */
export function halteresDaFaixa(menorKg: number | null, maiorKg: number | null, passoKg: number | null): number[] | null {
  if (!pesoDoInventarioValido(menorKg) || !pesoDoInventarioValido(maiorKg) || !pesoDoInventarioValido(passoKg) || menorKg > maiorKg) return null;
  const [menor, maior, passo] = [menorKg, maiorKg, passoKg].map(emCentesimos) as [number, number, number];
  if (Math.floor((maior - menor) / passo) + 1 > HALTERES_MAXIMO) return null;
  const pesos: number[] = [];
  for (let c = menor; c <= maior; c += passo) pesos.push(deCentesimos(c));
  return pesos;
}

/** A faixa que gera a lista (para o cadastro mostrar de volta); `null` sem halteres ou com uma lista que não é faixa regular. */
export function faixaDosHalteres(halteresKg: readonly number[]): { menorKg: number; maiorKg: number; passoKg: number } | null {
  if (halteresKg.length === 0) return null;
  const menorKg = halteresKg[0] as number;
  const maiorKg = halteresKg[halteresKg.length - 1] as number;
  const passoKg = halteresKg.length > 1 ? deCentesimos(emCentesimos(halteresKg[1] as number) - emCentesimos(menorKg)) : menorKg;
  const refeita = halteresDaFaixa(menorKg, maiorKg, passoKg);
  return refeita && refeita.length === halteresKg.length && refeita.every((p, i) => p === halteresKg[i]) ? { menorKg, maiorKg, passoKg } : null;
}

/**
 * As cargas possíveis de um exercício na tela do aluno: o tipo escolhido (ou sugerido), a academia do aluno e as placas da
 * máquina dele. `null` (o arredondamento de sempre) sem tipo, sem o inventário do tipo, em exercício sem carga e em placas (as
 * placas já são o que a máquina tem).
 */
export function cargasPossiveisDoExercicio(
  preferencias: { academia: Academia | null; tipoDeEquipamentoPorExercicio: Readonly<Record<string, TipoDeEquipamento>> },
  exercicio: { exercicioId?: string | null; equipamento?: string | null; modalidade?: string | null; unidade?: string | null },
  emPlacas = false,
  placasKg: readonly number[] = [],
): CargasPossiveis | null {
  if (emPlacas || exercicio.unidade === 'nenhuma' || (!preferencias.academia && !placasKg.length)) return null;
  const tipo = tipoDoExercicio(preferencias.tipoDeEquipamentoPorExercicio, exercicio);
  return tipo ? cargasPossiveis(tipo, preferencias.academia, placasKg) : null;
}

/** "Como funciona" da Minha academia (a folha da Conta e a Ajuda leem daqui). */
export const COMO_FUNCIONA_A_ACADEMIA = [
  'O app só sugere o que dá para montar, e você ainda pode digitar outro peso.',
  'Cada máquina de pino tem os pesos dela, e dá para copiar quando são iguais.',
  'Só as anilhas contam: a barra e o carrinho ficam fora do total.',
  'A carga fixa do treinador não muda: o app só mostra a mais próxima que dá para montar.',
  'Fica na sua conta e aparece também em outro celular.',
] as const;

/** Pesos oferecidos para marcar no cadastro (o aluno acrescenta outros). */
export const ANILHAS_COMUNS: readonly number[] = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];
export const AUXILIARES_COMUNS: readonly number[] = [0.5, 1, 1.25, 2, 2.5, 5];
