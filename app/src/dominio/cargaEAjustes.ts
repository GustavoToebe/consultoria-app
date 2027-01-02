/**
 * Folha "Carga e ajustes" do treino do aluno (`docs/planos/carga-e-ajustes.md`). Regra pura: o que a folha mostra, o total e a
 * conta, os rótulos, o "Da última vez" e a primeira máquina. O formato gravado é o de `aparelho` e `unidadeDeCarga`.
 */
import {
  AJUSTES_MAXIMO, aparelhosDoExercicio, ANILHAS_POR_SUPORTE_MAXIMO, comAnilha, copiarLado, lerMontagem, montagemUsada, montagemDoFormulario, PREFIXO_DA_PRIMEIRA_MAQUINA,
  semAparelho, semPosicao, subtotalDoLado, temAnilhas, textoDoAjuste, textoDoPerfil, textoDosLados, totalDaMontagem,
  type AjusteDoAparelho, type Aparelho, type FormularioDaMontagem, type MontagemDoAparelho, type PerfilDeResistencia, type SuporteDeAnilhas,
} from './aparelho';
import { leituraDaCarga, textoDaComposicao, type CargaDigitada, type MudancaDaCarga } from './cargaDigitada';
import { textoDasPlacas } from './cargaEmPlacas';
import { pesoDoInventarioValido, type TipoDeEquipamento } from './cargasPossiveis';
import { numeroParaTela, SEM_DADO } from './formatos';
import { repeticaoDaUltimaVez } from './repetirSerie';
import { lerCargaExtra, numeroDaCarga, textoDaCarga, textoDoComponente, unidadeColada, type CargaExtra, type ComponenteDeCarga, type UnidadeDeCarga } from './unidadeDeCarga';

export type AbaDaCarga = 'pino' | 'anilhas';

export interface PartesDaFolha {
  /** Onde fica o peso; nulo = a folha só tem os ajustes (halteres, peso do corpo). */
  aba: AbaDaCarga | null;
  /** O da linha com "Trocar"; nulo = sem a linha. */
  equipamento: TipoDeEquipamento | null;
  /** Sem tipo conhecido: antes de tudo a folha pergunta "Onde fica o peso?". */
  pergunta: boolean;
  /** "Anilhas em cima da pilha" (o adicional da carga extra). */
  anilhasNaPilha: boolean;
  /** A linha "Ajustes da máquina". */
  ajustes: boolean;
}

export interface PesoMontado { montagem: MontagemDoAparelho | null; extra: CargaExtra | null }

/**
 * O que a folha mostra. `tipo` vem de `tipoDoExercicio`. O que já está na série (`salva`) manda no equipamento; o da última vez
 * (`ultima`) só responde quando não há tipo conhecido.
 */
export function partesDaFolha({ tipo, modalidade, salva, ultima, temAparelho, emPlacas, podeExtra, porPonto = false }: {
  tipo: TipoDeEquipamento | null;
  modalidade: string | null | undefined;
  /** O que a série já tem (registro ou rascunho). */
  salva: PesoMontado;
  ultima: PesoMontado;
  /** Exercício da biblioteca, fora da prévia: há memória de máquina e de equipamento. */
  temAparelho: boolean;
  emPlacas: boolean;
  /** `podeTerCargaExtra`. */
  podeExtra: boolean;
  /** O treinador dividiu o peso entre os pontos da máquina: a carga se lança só neles, sem o pino. */
  porPonto?: boolean;
}): PartesDaFolha {
  const comum = { anilhasNaPilha: podeExtra, ajustes: temAparelho, pergunta: false };
  if (porPonto) return { ...comum, anilhasNaPilha: false, aba: 'anilhas', equipamento: null };
  // Em placas o campo é o número de placas; sem memória não há o que trocar.
  if (emPlacas || !temAparelho) return { ...comum, aba: 'pino', equipamento: null };
  const de = ({ montagem, extra }: PesoMontado, atual: TipoDeEquipamento | null): TipoDeEquipamento | null => {
    if (montagem && temAnilhas(montagem)) return atual === 'BARRA' ? atual : 'PLACAS_POR_LADO';
    return extra && atual !== 'PILHA_COM_AUXILIARES' ? 'PILHA' : atual;
  };
  const equipamento = de(salva, tipo) ?? de(ultima, null);
  if (!equipamento) return { ...comum, aba: null, equipamento, pergunta: modalidade !== 'PESO_CORPORAL' };
  return { ...comum, equipamento, aba: equipamento === 'HALTER' ? null : equipamento === 'BARRA' || equipamento === 'PLACAS_POR_LADO' ? 'anilhas' : 'pino' };
}

// ---- Total e conta ----

export interface ContaDaCarga {
  /** Em kg; nulo sem dado, com um lado só ou com a conta inválida. */
  totalKg: number | null;
  /** O número grande, sem a unidade ("57,5"); "—" sem total. */
  numero: string;
  /** O total para o rótulo do botão ("57,5 kg", "6 placas"); nulo sem total. */
  total: string | null;
  conta: string | null;
  /** O que gravar na série ao tocar em "Usar"; nulo = a carga não muda. */
  mudanca: MudancaDaCarga | null;
  /** Motivo para mostrar no campo; com ele (ou `faltaABase`) não se usa. */
  erro: string | null;
  faltaABase: boolean;
  /** Sem total, mas a série tem um peso que não veio dos lados: limpar as anilhas o mantém. */
  pesoFica?: boolean;
}

const semTotal = { totalKg: null, numero: SEM_DADO, total: null };

/** A parte da conta: só o número quando é da unidade da tela; com unidades misturadas, todas aparecem. */
const parte = (c: ComponenteDeCarga, comUnidade: boolean) => (comUnidade ? textoDoComponente(c) : numeroParaTela(c.valor, 2));

/** Máquina de pino. "50 no pino + 7,5 de anilhas"; em placas, "6 placas no pino + 2,5 kg de anilhas". */
export function contaDoPino(carga: CargaDigitada, unidade: UnidadeDeCarga, pesoDaPlacaKg: number | null = null): ContaDaCarga {
  const { adicional, erro, faltaABase, mudanca } = leituraDaCarga(carga, pesoDaPlacaKg);
  if (erro || !mudanca || mudanca.carga == null) return { ...semTotal, conta: null, mudanca: null, erro, faltaABase };
  const extra = mudanca.cargaExtra;
  const emPlacas = pesoDaPlacaKg != null;
  const misturadas = emPlacas || (!!extra && (extra.base.unidade !== unidade || extra.adicional.unidade !== unidade)) || (!extra && carga.base.unidade !== unidade);
  const base = emPlacas ? textoDasPlacas(carga.placas!) : parte({ valor: carga.base.valor!, unidade: carga.base.unidade }, misturadas);
  const deAnilhas = extra && adicional.valor != null ? ` + ${parte({ valor: adicional.valor, unidade: adicional.unidade }, misturadas)} de anilhas` : '';
  const total = !emPlacas ? textoDaCarga(mudanca.carga, unidade)
    : extra ? `${textoDasPlacas(carga.placas!)} + ${textoDoComponente(extra.adicional)}` : textoDasPlacas(carga.placas!);
  return {
    totalKg: mudanca.carga, numero: numeroDaCarga(mudanca.carga, unidade), total: unidadeColada(total),
    conta: unidadeColada(`${base} no pino${deAnilhas}`), mudanca, erro: null, faltaABase: false,
  };
}

/** Anilhas dos lados. Um lado só nunca vira o dobro: sem total. */
export function contaDosLados({ esquerdo, direito, unidade, tipo, atual }: {
  esquerdo: readonly SuporteDeAnilhas[];
  direito: readonly SuporteDeAnilhas[];
  unidade: UnidadeDeCarga;
  tipo: TipoDeEquipamento | null;
  /** A carga, a composição e a montagem que a série tem agora. */
  atual?: { carga: number | null; cargaExtra: CargaExtra | null; montagem: MontagemDoAparelho | null };
}): ContaDaCarga {
  const e = subtotalDoLado(esquerdo);
  const d = subtotalDoLado(direito);
  const total = totalDaMontagem({ aparelhoId: '', apelido: '', ajustes: [], esquerdo: [...esquerdo], direito: [...direito] });
  const n = (kg: number) => numeroDaCarga(kg, unidade);
  const fora = `sem contar a ${tipo === 'BARRA' ? 'barra' : 'máquina'}`;
  const conta = e != null && d != null ? (e === d ? `${n(e)} de cada lado, ${fora}` : `${n(e)} à esquerda + ${n(d)} à direita, ${fora}`)
    : e != null ? `só o lado esquerdo: ${n(e)}` : d != null ? `só o lado direito: ${n(d)}` : null;
  if (total == null) {
    // Um lado só: o peso que não veio dos lados fica (sem a composição do pino); o total dos dois lados deixou de valer.
    const eraDosLados = !!atual?.montagem && atual.carga != null && totalDaMontagem(atual.montagem) === atual.carga;
    const mudanca = conta && (eraDosLados || atual?.cargaExtra) ? { carga: eraDosLados ? null : atual!.carga, cargaExtra: null, placas: null } : null;
    // Peso digitado, que os lados não compunham: limpar as anilhas não o apaga.
    return { ...semTotal, conta, mudanca, erro: null, faltaABase: false, pesoFica: !eraDosLados && atual?.carga != null && !!atual.montagem && temAnilhas(atual.montagem) };
  }
  return {
    totalKg: total, numero: n(total), total: unidadeColada(textoDaCarga(total, unidade)), conta,
    mudanca: { carga: total, cargaExtra: null, placas: null }, erro: null, faltaABase: false,
  };
}

// ---- Anilhas em cima da pilha ----

/**
 * Um toque na grade do pino (`delta` 1) ou no botão de tirar (-1). O adicional digitado em kg vira um peso da lista, com o mesmo
 * total; em lb não há como sem converter, e um valor que não é peso de anilha (acima de 1000 kg, por exemplo) deixaria a lista
 * inválida: devolve `null` (a tela pede para apagar o valor antes). Também `null` no teto de pesos.
 */
export function comAnilhaNaPilha(c: CargaDigitada, kg: number, delta: 1 | -1): CargaDigitada | null {
  const digitado = !c.anilhas && c.adicional.valor != null ? c.adicional : null;
  if (digitado && (digitado.unidade === 'lb' || !pesoDoInventarioValido(digitado.valor))) return null;
  const antes = c.anilhas ?? (digitado ? [{ kg: digitado.valor!, quantidade: 1 }] : []);
  if (delta === 1 && antes.length >= ANILHAS_POR_SUPORTE_MAXIMO && !antes.some((a) => a.kg === kg)) return null;
  const { anilhas } = comAnilha({ nome: '', anilhas: antes }, kg, delta);
  return { ...c, adicional: { ...c.adicional, valor: null }, anilhas: anilhas.length ? anilhas : null };
}

/** O kg/lb único do pino. O adicional que já tem valor digitado fica na unidade dele (trocar seria converter calado). */
export const comUnidadeNoPino = (c: CargaDigitada, unidade: UnidadeDeCarga): CargaDigitada => ({
  ...c, base: { ...c.base, unidade }, adicional: c.adicional.valor == null ? { ...c.adicional, unidade } : c.adicional,
});

// ---- Os dois lados ----

const assinaturaDoLado = (l: readonly SuporteDeAnilhas[]) =>
  JSON.stringify(l.filter((s) => s.anilhas.length).map((s) => [s.nome, [...s.anilhas].sort((a, b) => b.kg - a.kg).map((a) => [a.kg, a.quantidade])]));

type Lados = Pick<MontagemDoAparelho, 'esquerdo' | 'direito'>;

/** As mesmas anilhas nos mesmos suportes. Suporte vazio não conta: criar ou renomear um não é mexer na carga. */
export const mesmosLados = (a: Lados, b: Lados): boolean =>
  assinaturaDoLado(a.esquerdo) === assinaturaDoLado(b.esquerdo) && assinaturaDoLado(a.direito) === assinaturaDoLado(b.direito);

/** Como a chave "Os dois lados iguais" abre: ligada em montagem nova; desligada com lados diferentes ou um lado só. */
export const ladosIguais = (m: Lados | null): boolean =>
  !m || assinaturaDoLado(m.esquerdo) === assinaturaDoLado(m.direito);

/** Os dois lados com a chave ligada: o `lado` montado vai para os dois. */
export const nosDoisLados = (lado: readonly SuporteDeAnilhas[]) => ({ esquerdo: copiarLado(lado), direito: copiarLado(lado) });

/** Ligar a chave: vale o esquerdo ou, se ele está vazio, o direito (nada montado se perde sem ter para onde ir). */
export const aoLigarLadosIguais = (esquerdo: readonly SuporteDeAnilhas[], direito: readonly SuporteDeAnilhas[]) =>
  nosDoisLados(subtotalDoLado(esquerdo) != null ? esquerdo : direito);

/** O salvo usa mais de um suporte ou um nome próprio: a tela abre com "Mais de um suporte por lado". */
export const usaSuportes = (m: Lados | null): boolean =>
  !!m && [m.esquerdo, m.direito].some((l) => l.length > 1 || l.some((s) => s.nome !== 'Suporte 1'));

// ---- A máquina ----

/** As já usadas neste exercício, sem as arquivadas; a mais recente na frente. */
export const maquinasDoExercicio = (aparelhos: readonly Aparelho[], exercicioId: string): Aparelho[] =>
  aparelhosDoExercicio(aparelhos, exercicioId).filter((a) => a.ultimas[exercicioId]);

/**
 * Id e nome de uma máquina nova. A primeira do exercício leva o id `padrao-` (não separa o histórico, ver `grupoDaMontagem`); as
 * outras, `uid`. O nome é "Máquina N", contando as do exercício, arquivadas e ainda não enviadas inclusive.
 * `criadas`: as que ganharam os pesos com a folha aberta e ainda não têm série.
 * `selecionada`: a máquina já escolhida na série (pode ter vindo do servidor e não estar na lista): aí a nova nunca é a primeira.
 * O servidor não exige nome único: quem usa não procura arquivada pelo nome automático, o id daqui já vale.
 */
export function maquinaNova(aparelhos: readonly Aparelho[], exercicioId: string, uid: string, selecionada: string | null = null, criadas: readonly string[] = []): { id: string; apelido: string } {
  const primeira = `${PREFIXO_DA_PRIMEIRA_MAQUINA}${exercicioId}`;
  const doExercicio = aparelhos.filter((a) => a.ultimas[exercicioId] || a.id === primeira || criadas.includes(a.id));
  const quantas = doExercicio.length + (selecionada && !doExercicio.some((a) => a.id === selecionada) ? 1 : 0);
  let n = quantas + 1;
  while (doExercicio.some((a) => a.apelido.toLowerCase() === `máquina ${n}`)) n++;
  return { id: quantas ? uid : primeira, apelido: `Máquina ${n}` };
}

/** Os ajustes que a tela oferece prontos; "Outro ajuste" recebe o nome do aluno. */
export const AJUSTES_COMUNS: readonly string[] = ['Banco', 'Encosto', 'Apoio do peito'];

/** Os nomes que a tela "Outro ajuste" sugere; só preenchem o campo. */
export const NOMES_SUGERIDOS: readonly string[] = ['Rolo do pé', 'Apoio da coxa', 'Altura da polia', 'Pegada'];

export interface NovoAjuste { nome: string; posicao: number | null }

/** O que falta para "Adicionar" em "Outro ajuste"; nulo = pode entrar. `quantos` = os que a máquina já tem. */
export function erroDoNovoAjuste({ nome, posicao }: NovoAjuste, quantos: number): { campo: 'nome' | 'posicao'; erro: string } | null {
  if (!nome.trim()) return { campo: 'nome', erro: 'Escreva o nome do ajuste ou toque numa sugestão.' };
  if (posicao == null) return { campo: 'posicao', erro: 'Informe a posição com − e +.' };
  return quantos >= AJUSTES_MAXIMO ? { campo: 'posicao', erro: `Cada máquina guarda até ${AJUSTES_MAXIMO} ajustes. Remova um antes.` } : null;
}

/** Ajuste oferecido pronto em que o aluno não chegou a pôr a posição: some ao gravar, sem virar erro. */
export const semAjustesIntocados = (f: FormularioDaMontagem): FormularioDaMontagem => ({
  ...f, ajustes: f.ajustes.filter((a) => a.posicao != null || a.limite != null || (a.nome.trim() !== '' && !AJUSTES_COMUNS.includes(a.nome))),
});

/**
 * O que a folha grava da máquina. Nada anotado e nenhuma escolhida = sem montagem; sem nome, `maquina.apelido`. As anilhas dos
 * lados só valem com a aba delas ativa.
 */
export function montagemDaFolha(f: FormularioDaMontagem, aba: AbaDaCarga | null, maquina: { id: string; apelido: string }): ReturnType<typeof montagemDoFormulario> {
  const nosLados = aba === 'anilhas' && (subtotalDoLado(f.esquerdo) != null || subtotalDoLado(f.direito) != null);
  const formulario = { ...f, comAnilhas: nosLados };
  if (semAparelho(formulario)) return { montagem: null, erros: {} };
  return montagemDoFormulario({ ...formulario, apelido: f.apelido.trim() || maquina.apelido }, maquina.id);
}

// ---- Textos ----

const ajustesEmTexto = (ajustes: readonly AjusteDoAparelho[], perfil: PerfilDeResistencia | null | undefined) =>
  [...ajustes.map(textoDoAjuste), ...(perfil ? [textoDoPerfil(perfil)] : [])];

/** A linha "Ajustes da máquina": "Banco 4 · Encosto 2" ou "Nenhum anotado". Ajuste ainda sem nome ou posição não entra. */
export function resumoDosAjustes(ajustes: readonly { nome: string; posicao: number | null; limite: number | null }[], perfil?: PerfilDeResistencia | null): string {
  const prontos = ajustes.filter((a): a is AjusteDoAparelho => !!a.nome.trim() && a.posicao != null);
  return ajustesEmTexto(prontos, perfil).join(' · ') || 'Nenhum anotado';
}

export interface CargaDaSerie {
  montagem: MontagemDoAparelho | null;
  cargaExtra: CargaExtra | null;
  /** Em kg. */
  carga: number | null;
  placas?: number | null;
  pesoDaPlacaKg?: number | null;
}

function pesoDaSerie({ montagem, cargaExtra, carga, placas, pesoDaPlacaKg = null }: CargaDaSerie, unidade: UnidadeDeCarga): string | null {
  if (montagem && temAnilhas(montagem)) return textoDosLados(montagem, unidade);
  if (cargaExtra) {
    const texto = textoDaComposicao(cargaExtra, pesoDaPlacaKg);
    // Mesma unidade nas duas partes: "50 + 7,5 kg".
    if (texto && pesoDaPlacaKg == null && cargaExtra.base.unidade === cargaExtra.adicional.unidade) {
      return `${numeroParaTela(cargaExtra.base.valor, 2)} + ${textoDoComponente(cargaExtra.adicional)}`;
    }
    if (texto) return texto;
  }
  if (pesoDaPlacaKg != null) return placas != null ? textoDasPlacas(placas) : null;
  return carga != null ? textoDaCarga(carga, unidade) : null;
}

/** "50 + 7,5 kg · Banco 4 · Encosto 2" (cartão "Da última vez" e linha depois de usar); `null` sem nada. */
export function resumoDaLinha(serie: CargaDaSerie, unidade: UnidadeDeCarga = 'kg'): string | null {
  const m = serie.montagem;
  const partes = [pesoDaSerie(serie, unidade), ...ajustesEmTexto(m?.ajustes ?? [], m?.perfil)].filter(Boolean);
  return partes.length ? unidadeColada(partes.join(' · ')) : null;
}

/**
 * O botão do rodapé e a carga que ele grava, juntos: "Salvar ajustes" nunca leva carga (senão a sugestão do app viraria peso
 * digitado). "Usar …" leva a de `conta`, mesmo sem o aluno ter mexido: ele confirmou o número do botão.
 */
export function rodapeDaFolha({ conta, mexeuNaCarga, mexeuNosAjustes, numero }: {
  /** A da aba ativa; nulo = a folha não tem peso (só ajustes). */
  conta: ContaDaCarga | null;
  /** O aluno editou o peso ou as anilhas (trocar de aba e suporte vazio não contam: `mesmosLados`). */
  mexeuNaCarga: boolean;
  mexeuNosAjustes: boolean;
  numero: number;
}): { rotulo: string; mudanca: MudancaDaCarga | null; bloqueado: boolean } {
  if (!conta || (!mexeuNaCarga && mexeuNosAjustes)) return { rotulo: 'Salvar ajustes', mudanca: null, bloqueado: false };
  const bloqueado = conta.erro != null || conta.faltaABase;
  // Apagou tudo: a série fica sem peso.
  const apagou = mexeuNaCarga && !bloqueado && conta.totalKg == null && conta.conta == null && !conta.pesoFica;
  return {
    rotulo: conta.total ? `Usar ${conta.total} na série ${numero}` : `Usar na série ${numero}`,
    mudanca: bloqueado ? null : apagou ? { carga: null, cargaExtra: null, placas: null } : conta.mudanca,
    bloqueado,
  };
}

// ---- Da última vez ----

/** Com o peso já digitado, o que ainda dá para repetir da última vez: a máquina e os ajustes, sem as anilhas. `null` sem ajuste anotado. */
export const soOsAjustes = (m: MontagemDoAparelho | null): MontagemDoAparelho | null =>
  (m?.ajustes.length ? { ...m, esquerdo: [], direito: [] } : null);

interface SerieRegistrada { carga: number | null; etapas?: unknown; cargaExtra?: unknown; montagem?: unknown; concluida?: boolean }

/**
 * O registro que o cartão da série repete, inteiro de UMA fonte: a série anterior de hoje (concluída, com a mesma prescrição e
 * com montagem ou carga extra: o peso simples já tem o "Repetir") ou a mesma série da última vez. Sem montagem em nenhuma, só a
 * máquina e os ajustes da anterior de hoje ou da última guardada no aparelho: as anilhas delas podem ser as do aquecimento.
 * Máquina arquivada não é sugerida; a carga do registro continua valendo sem ela. A série com etapas só conta quando tem o peso
 * por ponto montado, e a carga dela é o total montado (a comum fica vazia se o aluno mudou uma etapa).
 */
export function registroParaRepetir({ hoje, mesmaPrescricao, ultima, guardada, aparelhos }: {
  hoje: SerieRegistrada | null | undefined;
  /** A anterior de hoje e esta série têm a mesma prescrição (`repetirSerie.mesmaPrescricao`). */
  mesmaPrescricao: boolean;
  ultima: SerieRegistrada | null | undefined;
  /** `ultimaMontagemDe`. */
  guardada: MontagemDoAparelho | null;
  aparelhos: readonly Aparelho[];
}): (Pick<CargaDaSerie, 'montagem' | 'cargaExtra' | 'carga'> & { deHoje: boolean }) | null {
  const ler = (r: SerieRegistrada | null | undefined, deHoje: boolean) => {
    if (!r) return null;
    const montagem = montagemUsada(lerMontagem(r.montagem), r.etapas);
    if (r.etapas && !(montagem && temAnilhas(montagem))) return null;
    const arquivada = aparelhos.some((a) => a.arquivado && a.id === montagem?.aparelhoId);
    const carga = r.etapas ? totalDaMontagem(montagem!) : r.carga;
    return { montagem: arquivada ? null : semPosicao(montagem), cargaExtra: r.etapas ? null : lerCargaExtra(r.cargaExtra), carga, deHoje };
  };
  const [daAnterior, daUltima] = [ler(hoje, true), ler(ultima, false)];
  const montado = [hoje?.concluida && mesmaPrescricao ? daAnterior : null, daUltima].find((r) => r && (r.montagem || r.cargaExtra));
  const maquina = daAnterior?.montagem ?? guardada;
  return montado ?? (maquina ? { montagem: { ...maquina, esquerdo: [], direito: [] }, cargaExtra: null, carga: null, deHoje: false } : daUltima);
}

/**
 * O cartão "Da última vez" e o que o "Usar" grava. A mudança traz a carga como DIGITADA pelo aluno (sem `repetido`), então com
 * as repetições a série se salva sozinha. Por isso `anterior` sai inteiro de UM registro: misturar o peso de um com a composição
 * de outro criaria uma carga que nunca existiu. Em placas, só quando fecha nas placas de agora (`repeticaoDaUltimaVez`), e
 * anilhas dos lados não viram placas. `null` = nada a mostrar (fica só o botão "Carga e ajustes").
 */
export function daUltimaVez({ anterior, unidade, pesoDaPlacaKg = null, podeExtra }: {
  anterior: Pick<CargaDaSerie, 'montagem' | 'cargaExtra' | 'carga'>;
  unidade: UnidadeDeCarga;
  /** O peso da placa que vale na série agora; nulo = série em kg. */
  pesoDaPlacaKg?: number | null;
  podeExtra: boolean;
}): { texto: string; montagem: MontagemDoAparelho | null; mudanca: MudancaDaCarga | null } | null {
  const { montagem: guardada } = anterior;
  const emPlacas = pesoDaPlacaKg != null;
  const carga = anterior.carga ?? (guardada ? totalDaMontagem(guardada) : null);
  const repetida = emPlacas && guardada && temAnilhas(guardada) ? null : repeticaoDaUltimaVez(
    { tipo: '', ordem: 1, carga, repeticoes: null, etapas: null, cargaExtra: podeExtra ? anterior.cargaExtra : null, montagem: guardada },
    false, pesoDaPlacaKg,
  );
  const mudanca = repetida && repetida.carga != null ? { carga: repetida.carga, cargaExtra: repetida.cargaExtra, placas: repetida.placas } : null;
  const montagem = guardada && emPlacas ? { ...guardada, esquerdo: [], direito: [] } : guardada;
  // O cartão mostra o que o "Usar" vai pôr.
  const texto = resumoDaLinha({ montagem, cargaExtra: mudanca?.cargaExtra ?? null, carga: mudanca?.carga ?? null, placas: mudanca?.placas ?? null, pesoDaPlacaKg }, unidade);
  return texto ? { texto, montagem, mudanca } : null;
}
