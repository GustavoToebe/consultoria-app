import type { PapelDaSerie } from '../api/tipos';
import type { ChaveDeIdentificacao } from '../tema/tokens';
import { normalizarHex, PALETA_DALTONICA, type CorDoTipoDeSerie } from './coresDeSerie';
import type { CorDasSeries } from './preferencias';

/**
 * Qual cor de identificação (Frente G, D9 e D13) vai num tipo de série, numa divisão do treino ou numa refeição. Só
 * devolve a CHAVE da paleta; o tom do tema em uso vem de `useTema().identificacao[chave]` (`cor` para texto, ícone e
 * barra, `fundo` para o selo). A cor nunca é a única informação: o selo de texto continua (D7).
 */

/** Os cinco tipos padrão da metodologia, pelo código (D9: por tipo, não só por papel). */
const COR_DO_TIPO: Readonly<Record<string, ChaveDeIdentificacao>> = {
  WARM_UP: 'CIANO',
  FEEDER: 'AZUL',
  WORKING: 'INDIGO',
  TOP_SET: 'VIOLETA',
  BACK_OFF: 'MAGENTA',
};

/** A cor do Working set (o ladrilho "WS" do Resumo da sessão e o selo da série): também a do selo "N de trabalho" (11/12). */
export const COR_DO_WORKING_SET = COR_DO_TIPO.WORKING;

/** Tipo criado pelo treinador usa a cor do papel; "Outro" fica sem cor (selo neutro). */
const COR_DO_PAPEL: Readonly<Record<PapelDaSerie, ChaveDeIdentificacao | null>> = {
  AQUECIMENTO: 'CIANO',
  PREPARACAO: 'AZUL',
  TRABALHO: 'INDIGO',
  POS_TRABALHO: 'MAGENTA',
  OUTRO: null,
};

/** A, B e C bem diferentes entre si (azul, magenta, ciano); depois violeta e índigo, em ciclo (prévia aprovada). */
const CORES_DAS_DIVISOES: readonly ChaveDeIdentificacao[] = ['AZUL', 'MAGENTA', 'CIANO', 'VIOLETA', 'INDIGO'];

/**
 * Refeições na ordem do dia (D14, prévia aprovada), em ciclo. Começa em magenta e índigo, as duas cores que os macros
 * (P ciano, C azul, G violeta, `ui/ValoresDaDieta`) não usam: a 1ª refeição nunca tem a cor de um macro (17/11). Com só
 * cinco cores, da 3ª refeição em diante a repetição é inevitável; a ordem segue a aprovada, girada.
 */
const CORES_DAS_REFEICOES: readonly ChaveDeIdentificacao[] = ['MAGENTA', 'INDIGO', 'CIANO', 'AZUL', 'VIOLETA'];

/**
 * Cor de um tipo de série: os cinco códigos padrão têm cor própria; qualquer outro código (tipo criado pelo treinador)
 * cai na cor do papel. Sem código conhecido e sem papel (ou papel "Outro"), `null` = sem cor.
 */
export function corDoTipoDeSerie(codigo: string | null | undefined, papel: PapelDaSerie | null | undefined): ChaveDeIdentificacao | null;
/**
 * Com a cor do tipo (`TipoDeSerie.cor`, HEX do treinador) devolve o HEX quando vale, senão a chave de hoje; quem pinta usa
 * `coresDeSerie.corDeIdentificacaoDoTipo`. `corDasSeries = 'ACAO'` ignora cor e daltonismo (o consumidor segue pintando
 * com a cor de ação, como hoje). `modoDaltonico` troca a chave de cada tipo pelo tom da `PALETA_DALTONICA`; tipo sem chave
 * (papel "Outro") segue com o HEX que tiver.
 */
export function corDoTipoDeSerie(
  codigo: string | null | undefined,
  papel: PapelDaSerie | null | undefined,
  cor: string | null | undefined,
  opcoes?: { corDasSeries?: CorDasSeries; modoDaltonico?: boolean },
): CorDoTipoDeSerie | null;
export function corDoTipoDeSerie(
  codigo: string | null | undefined,
  papel: PapelDaSerie | null | undefined,
  cor?: string | null,
  opcoes?: { corDasSeries?: CorDasSeries; modoDaltonico?: boolean },
): CorDoTipoDeSerie | null {
  const padrao = codigo && Object.hasOwn(COR_DO_TIPO, codigo)
    ? COR_DO_TIPO[codigo]
    : papel && Object.hasOwn(COR_DO_PAPEL, papel) ? COR_DO_PAPEL[papel] : null;
  if (opcoes?.corDasSeries === 'ACAO') return padrao;
  if (opcoes?.modoDaltonico && padrao) return PALETA_DALTONICA[padrao];
  return normalizarHex(cor) ?? padrao;
}

function emCiclo(cores: readonly ChaveDeIdentificacao[], indice: number): ChaveDeIdentificacao {
  const i = Number.isInteger(indice) && indice >= 0 ? indice : 0;
  return cores[i % cores.length];
}

/** Cor da divisão pelo índice (0 = A). Índice inválido conta como 0. */
export function corDaDivisao(indice: number): ChaveDeIdentificacao {
  return emCiclo(CORES_DAS_DIVISOES, indice);
}

/** Cor da refeição pelo índice na dieta (0 = a primeira). Índice inválido conta como 0. */
export function corDaRefeicao(indice: number): ChaveDeIdentificacao {
  return emCiclo(CORES_DAS_REFEICOES, indice);
}
