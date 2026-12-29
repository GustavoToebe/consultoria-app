import type { CicloCompartilhado, DiaDeCicloApi, TextosDasFases } from '../api/tipos';
import {
  cicloNaturalNaData, configDoCiclo, contarSintomas, diferencaEmDias, duracoesDosCiclos, ehCicloNatural, faseNaData, fasesNoPeriodo, janelasPrevistas,
  mediaDaMenstruacao, momentoNaData, PREVISAO_DA_MENSTRUACAO, previsaoDoCiclo, ROTULO_DA_COLICA, ROTULO_DA_FASE, ROTULO_DO_FLUXO, ROTULO_DO_MOMENTO,
  ROTULO_DO_SINTOMA, segmentosDoPeriodo, textoDaContagem, textoDaPrevisao, textoDoMomentoInformado,
  type ConfigDoCiclo, type FaseDoCiclo, type LeituraDaFase, type SegmentoDaFaixa,
} from './cicloMenstrual';
import { comMaiuscula } from './datasRelativas';
import { dataCurta, dataParaTela, somarDias } from './formatos';

/**
 * O que o treinador lê do ciclo, em cada nível que a aluna escolheu. O corte é da API: aqui, campo ausente (`dias`, `momentos`) quer
 * dizer "ela não liberou" e não vira texto nenhum, nem de vazio.
 */

/** "Dia 9 · Folicular, estimativa". Nulo quando não dá para dizer o dia. */
function textoDoDia(leitura: LeituraDaFase): string | null {
  if (leitura.diaDoCiclo == null) return null;
  const fase = leitura.previsao ? PREVISAO_DA_MENSTRUACAO : leitura.fase ? `${ROTULO_DA_FASE[leitura.fase]}${leitura.estimada ? ', estimativa' : ''}` : null;
  return [`Dia ${leitura.diaDoCiclo}`, fase].filter(Boolean).join(' · ');
}

export interface ResumoDeHoje {
  /** O dia e a fase, ou o momento dela fora do Ciclo natural. */
  valor: string;
  notas: string[];
}

/** O ciclo dela hoje: a linha da ficha e o topo da folha. */
export function resumoDeHoje(dados: CicloCompartilhado, config: ConfigDoCiclo = configDoCiclo(dados)): ResumoDeHoje {
  const momento = momentoNaData(config.momentos, config.hoje);
  if (momento && momento.tipo !== 'CICLO_NATURAL') {
    return momento.tipo === 'PREFIRO_NAO_DIZER' ? { valor: textoDoMomentoInformado(momento), notas: [] }
      : { valor: ROTULO_DO_MOMENTO[momento.tipo], notas: [`Informado por ela, desde ${dataParaTela(momento.inicio)}`] };
  }
  const dia = textoDoDia(faseNaData(dados.registros, config, config.hoje));
  const previsao = textoDaPrevisao(dados.registros, config, 'TREINADOR');
  const nome = momento ? ROTULO_DO_MOMENTO.CICLO_NATURAL : textoDoMomentoInformado(null);
  return { valor: dia ?? previsao, notas: [dia ? `${nome} · ${previsao}` : nome] };
}

const DIAS_DOS_SINTOMAS = 7;
const SINTOMAS_NA_LINHA = 4;

/** "Últimos 7 dias: cólica leve, 2 dias · inchaço, 1 dia". Nulo se ela não liberou os dias. */
export function sintomasRecentes(dias: readonly DiaDeCicloApi[] | undefined, hoje: string): string | null {
  if (!dias) return null;
  const contagens = contarSintomas(dias, somarDias(hoje, 1 - DIAS_DOS_SINTOMAS), hoje);
  if (contagens.length === 0) return `Últimos ${DIAS_DOS_SINTOMAS} dias: nenhum sintoma registrado`;
  const resto = contagens.length - SINTOMAS_NA_LINHA;
  const texto = contagens.slice(0, SINTOMAS_NA_LINHA).map((c) => `${c.rotulo.toLowerCase()}, ${emDias(c.dias)}`).join(' · ');
  return `Últimos ${DIAS_DOS_SINTOMAS} dias: ${texto}${resto > 0 ? ` · e mais ${resto}` : ''}`;
}

export const emDias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

export interface DuracoesDoCiclo {
  ciclo: { media: number; menor: number; maior: number; quantos: number } | null;
  menstruacao: number | null;
}

/** Durações registradas no período de Ciclo natural em curso; a duração que ela informou não entra. Nulo fora dele. */
export function duracoesDoCiclo(dados: CicloCompartilhado, config: ConfigDoCiclo): DuracoesDoCiclo | null {
  const natural = cicloNaturalNaData(dados.registros, config.momentos, config.hoje);
  if (!natural) return null;
  const ciclos = duracoesDosCiclos(natural.registros);
  return {
    ciclo: ciclos.length === 0 ? null : {
      media: Math.round(ciclos.reduce((a, b) => a + b, 0) / ciclos.length), menor: Math.min(...ciclos), maior: Math.max(...ciclos), quantos: ciclos.length,
    },
    menstruacao: mediaDaMenstruacao(natural.registros),
  };
}

// shortcut: energia, sono e humor chegam com a E3; lá, trocar estes três pelos rótulos de `cicloMenstrual` e tirar o tipo daqui.
const ROTULO_DA_SENSACAO: Record<string, string> = {
  BAIXA: 'Baixa', MEDIA: 'Média', ALTA: 'Alta', RUIM: 'Ruim', REGULAR: 'Regular', BOM: 'Bom',
  BEM: 'Bem', ESTAVEL: 'Estável', PARA_BAIXO: 'Para baixo', IRRITADA: 'Irritada', ANSIOSA: 'Ansiosa',
};
type DiaLido = DiaDeCicloApi & { energia?: string | null; sono?: string | null; humor?: string | null };

/** O que ela registrou no dia, só o que existe. Vazio = nada registrado. */
export function linhasDoDia(dia: DiaLido | undefined): { rotulo: string; valor: string }[] {
  if (!dia) return [];
  const sensacao = (valor: string | null | undefined) => (valor ? ROTULO_DA_SENSACAO[valor] ?? valor : null);
  const linhas: [string, string | null | undefined][] = [
    ['Fluxo', dia.fluxo && comMaiuscula((ROTULO_DO_FLUXO[dia.fluxo] ?? dia.fluxo).replace(/^Fluxo /, ''))],
    ['Cólica', dia.colica && comMaiuscula((ROTULO_DA_COLICA[dia.colica] ?? dia.colica).replace(/^Cólica /, ''))],
    ['Energia', sensacao(dia.energia)],
    ['Sono', sensacao(dia.sono)],
    ['Humor', sensacao(dia.humor)],
    ['Sintomas', (dia.sintomas ?? []).map((s) => ROTULO_DO_SINTOMA[s] ?? s).join(', ')],
    ['Observação', dia.observacao?.trim()],
  ];
  return linhas.flatMap(([rotulo, valor]) => (valor ? [{ rotulo, valor }] : []));
}

/** A leitura de um dia tocado no calendário. Nulo fora do Ciclo natural ou sem o que dizer. */
export function leituraDoDia(dados: CicloCompartilhado, config: ConfigDoCiclo, data: string): string | null {
  return textoDoDia(faseNaData(dados.registros, config, data));
}

/** A faixa dos editores e da pasta: seis semanas a partir de hoje, sem depender do período do plano. */
export const SEMANAS_DA_FAIXA = 6;

export interface FaixaDasSemanas {
  de: string;
  ate: string;
  /** Vazio = não há o que estimar: a tela mostra só o texto. */
  trechos: SegmentoDaFaixa[];
  texto: string;
}

export function faixaDasSemanas(dados: CicloCompartilhado, config: ConfigDoCiclo): FaixaDasSemanas {
  const de = config.hoje;
  const ate = somarDias(de, SEMANAS_DA_FAIXA * 7 - 1);
  const janelas = janelasPrevistas(dados.registros, config);
  const trechos = segmentosDoPeriodo(fasesNoPeriodo(dados.registros, config, de, ate), de, ate, janelas);
  const temTrecho = trechos.some((t) => t.fase || t.previsao);
  const texto = textoDaPrevisao(dados.registros, config, 'TREINADOR');
  const ultima = janelas.at(-1);
  // Depois da última janela não há fase nem previsão: o trecho neutro precisa dizer o porquê.
  const semEstimativa = temTrecho && previsaoDoCiclo(dados.registros, config).tipo === 'PREVISTA' && ultima && ultima.ate < ate;
  return { de, ate, trechos: temTrecho ? trechos : [], texto: semEstimativa ? `${texto.replace(/\.$/, '')}. Sem estimativa depois de ${dataCurta(ultima.ate)}.` : texto };
}

/** "Lútea, 12 a 22/01". A faixa corta nas duas pontas: ali diz só até quando, ou desde quando. */
export function textoDoTrecho(trecho: SegmentoDaFaixa, faixa: { de: string; ate: string }): string {
  const nome = trecho.fase ? ROTULO_DA_FASE[trecho.fase] : PREVISAO_DA_MENSTRUACAO;
  const { de, ate } = trecho;
  if (de === faixa.de) return `${nome}, até ${dataCurta(ate)}`;
  if (ate === faixa.ate) return `${nome}, a partir de ${dataCurta(de)}`;
  if (de === ate) return `${nome}, ${dataCurta(de)}`;
  return `${nome}, ${de.slice(0, 7) === ate.slice(0, 7) ? de.slice(8) : dataCurta(de)} a ${dataCurta(ate)}`;
}

const CHAVE_DO_TEXTO: Record<FaseDoCiclo, keyof TextosDasFases> = { MENSTRUAL: 'menstrual', FOLICULAR: 'folicular', OVULATORIA: 'ovulatoria', LUTEA: 'lutea' };

/** O texto que a própria consultoria escreveu para a fase. */
export const textoDaFase = (textos: TextosDasFases | null | undefined, fase: FaseDoCiclo) => textos?.[CHAVE_DO_TEXTO[fase]]?.trim() || null;

/** O ciclo na data de uma atualização. Nulo quando o nível dela não alcança aquela data, ou não há o que dizer. */
export function cicloNaAtualizacao(dados: CicloCompartilhado, config: ConfigDoCiclo, data: string): string | null {
  // Sem o histórico de momentos, o que valia antes do momento atual não veio: a tela não conta como Ciclo natural nem diz que falta.
  if (!dados.momentos && dados.momento && data < dados.momento.inicio) return null;
  return ehCicloNatural(config.momentos, data) ? leituraDoDia(dados, config, data) : textoDoMomentoInformado(momentoNaData(config.momentos, data));
}

/** "Inchaço: 2 dias" no período da pasta. Nulo se ela não liberou os dias ou a pasta não tem período. */
export function sintomasNoPeriodo(dados: CicloCompartilhado, pasta: { inicio: string | null; fim: string | null } | undefined): string | null {
  return dados.dias && pasta?.inicio && pasta.fim ? textoDaContagem(contarSintomas(dados.dias, pasta.inicio, pasta.fim)) : null;
}

/** "26/12/2026 a 30/12/2026" e "5 dias"; em andamento, sem duração. */
export function periodoDaMenstruacao(registro: { inicio: string; fim: string | null }): { texto: string; duracao: string | null } {
  return registro.fim
    ? { texto: `${dataParaTela(registro.inicio)} a ${dataParaTela(registro.fim)}`, duracao: emDias(diferencaEmDias(registro.inicio, registro.fim) + 1) }
    : { texto: `Desde ${dataParaTela(registro.inicio)}`, duracao: 'em andamento' };
}
