import { DIAS_FILA_RETIDA } from '../offline/repositorioLocal';
import type { CardioEmAndamento, MarcacaoDoDiaLocal, RegistroCardioLocal, RegistroAguaLocal, RegistroLocal, RegistroMobilidadeLocal, RegistroNotaLocal, RegistroSessaoConcluidaLocal } from '../offline/repositorioLocal';
import { digitadas } from './preenchidas';
import { referenciaDaChave, type RascunhosDeSerie } from './rascunhoDaSerie';
import type { AparelhoLocal } from './aparelhoSincronizado';
import type { MidiaPendente } from './midiaDoTreino';

/**
 * Treinos (dia + sessão) com ao menos um registro ainda não enviado: LOCAL (na fila) ou FALHOU (recusado, esperando
 * "tentar de novo"). O aviso fala em treinos porque é o que o aluno reconhece, não em séries.
 * A conclusão do treino ainda não enviada conta no mesmo treino (dia + sessão): sem série pendente ela também é um
 * treino não enviado, e com série pendente do mesmo dia e sessão não conta duas vezes.
 */
export function treinosNaoEnviados(
  registros: readonly Pick<RegistroLocal, 'situacao' | 'data' | 'sessaoUid'>[],
  conclusoes: readonly Pick<RegistroSessaoConcluidaLocal, 'situacao' | 'data' | 'sessaoUid'>[] = [],
): number {
  const treinos = new Set<string>();
  for (const r of [...registros, ...conclusoes]) {
    if (r.situacao !== 'ENVIADO') treinos.add(`${r.data}|${r.sessaoUid}`);
  }
  return treinos.size;
}

/** Dias com algum item de mobilidade ainda não enviado (LOCAL ou FALHOU). */
export function diasDeMobilidadeNaoEnviados(marcas: readonly Pick<RegistroMobilidadeLocal, 'situacao' | 'data'>[]): number {
  return new Set(marcas.filter((m) => m.situacao !== 'ENVIADO').map((m) => m.data)).size;
}

/** Dias com água ainda não enviada (LOCAL ou FALHOU). */
export function diasDeAguaNaoEnviados(agua: readonly Pick<RegistroAguaLocal, 'situacao' | 'data'>[]): number {
  return new Set(agua.filter((a) => a.situacao !== 'ENVIADO').map((a) => a.data)).size;
}

/** Dias de marcação da dieta ainda não enviados (LOCAL ou FALHOU). */
export function diasDeMarcacaoNaoEnviados(marcacoes: readonly Pick<MarcacaoDoDiaLocal, 'situacao' | 'data'>[]): number {
  return new Set(marcacoes.filter((x) => x.situacao !== 'ENVIADO').map((x) => x.data)).size;
}

/** Notas de exercício ainda não enviadas (LOCAL ou FALHOU; a nota apagada ainda não enviada também). */
export function notasNaoEnviadas(notas: readonly Pick<RegistroNotaLocal, 'situacao'>[]): number {
  return notas.filter((n) => n.situacao !== 'ENVIADO').length;
}

/** Fotos e vídeos do treino ainda no aparelho (aguardando, enviando ou que falharam). */
export function midiasNaoEnviadas(midias: readonly Pick<MidiaPendente, 'tipo' | 'estado'>[]): { fotos: number; videos: number } {
  const fila = midias.filter((m) => m.estado !== 'enviada');
  const fotos = fila.filter((m) => m.tipo === 'FOTO').length;
  return { fotos, videos: fila.length - fotos };
}

/** O que mais falta enviar, além de treinos, mobilidade e água. */
export interface OutrosNaoEnviados {
  /** Dias de marcação da dieta. */
  marcacao?: number;
  notas?: number;
  fotos?: number;
  videos?: number;
  /** Aparelhos com cadastro que não subiu (na fila, recusado ou em conflito). */
  aparelhos?: number;
  /** Registros de cardio (inclusive a exclusão ainda não enviada). */
  cardios?: number;
  /** O cronômetro do cardio. Não é fila nem sincroniza: os avisos falam dele numa frase à parte. */
  cardioEmAndamento?: boolean;
  /** Treinos com número digitado ainda não salvo (28/12); como o cronômetro, não estão na fila. */
  digitados?: number;
}

/** A fila do aparelho como o `useAluno()` a entrega (vazia com a chave do retorno desligada). */
export interface FilaDoAparelho {
  registros: readonly Pick<RegistroLocal, 'situacao' | 'data' | 'sessaoUid'>[];
  sessoesConcluidasNoAparelho: readonly Pick<RegistroSessaoConcluidaLocal, 'situacao' | 'data' | 'sessaoUid'>[];
  mobilidadeNoAparelho: readonly Pick<RegistroMobilidadeLocal, 'situacao' | 'data'>[];
  aguaNoAparelho: readonly Pick<RegistroAguaLocal, 'situacao' | 'data'>[];
  /** Opcional: quem monta a fila sem a marcação da dieta (testes antigos) não a conta. */
  marcacoesNoAparelho?: readonly Pick<MarcacaoDoDiaLocal, 'situacao' | 'data'>[];
  notasNoAparelho: readonly Pick<RegistroNotaLocal, 'situacao'>[];
  midias: readonly Pick<MidiaPendente, 'tipo' | 'estado'>[];
  aparelhos?: readonly Pick<AparelhoLocal, 'situacao'>[];
  cardiosNoAparelho?: readonly Pick<RegistroCardioLocal, 'situacao'>[];
  cardioEmAndamento?: CardioEmAndamento | null;
  rascunhosDeSerie?: RascunhosDeSerie;
}

const marcacaoSeHouver = (n: number) => (n > 0 ? { marcacao: n } : {});
const aparelhosSeHouver = (n: number) => (n > 0 ? { aparelhos: n } : {});
const cardiosSeHouver = (n: number) => (n > 0 ? { cardios: n } : {});

const digitadosSeHouver = (n: number) => (n > 0 ? { digitados: n } : {});

/** Treinos (dia e sessão) com série digitada e ainda não salva. */
const treinosDigitados = (mapa: RascunhosDeSerie) =>
  new Set(digitadas(mapa, () => false).map((d) => `${referenciaDaChave(d.chave)!.data}|${d.rascunho.contexto?.sessaoUid ?? ''}`)).size;

/** "um treino digitado e ainda não salvo", para o "Sair" e o "Excluir minha conta"; `null` sem nenhum. */
export const textoDosDigitados = (n: number | undefined): string | null =>
  !n ? null : n === 1 ? 'um treino digitado e ainda não salvo' : `${n} treinos digitados e ainda não salvos`;

/** As contagens na ordem de `descreverNaoEnviados` e dos avisos: um lugar só para o "Sair" e o "Excluir minha conta". */
export function naoEnviadosDoAparelho(f: FilaDoAparelho): [number, number, number, OutrosNaoEnviados] {
  return [
    treinosNaoEnviados(f.registros, f.sessoesConcluidasNoAparelho),
    diasDeMobilidadeNaoEnviados(f.mobilidadeNoAparelho),
    diasDeAguaNaoEnviados(f.aguaNoAparelho),
    {
      ...marcacaoSeHouver(diasDeMarcacaoNaoEnviados(f.marcacoesNoAparelho ?? [])), notas: notasNaoEnviadas(f.notasNoAparelho), ...midiasNaoEnviadas(f.midias),
      ...aparelhosSeHouver((f.aparelhos ?? []).filter((a) => a.situacao !== 'ENVIADO').length),
      ...cardiosSeHouver((f.cardiosNoAparelho ?? []).filter((c) => c.situacao !== 'ENVIADO').length),
      ...digitadosSeHouver(treinosDigitados(f.rascunhosDeSerie ?? {})),
      ...(f.cardioEmAndamento ? { cardioEmAndamento: true } : {}),
    },
  ];
}

const dias = (n: number) => (n === 1 ? '1 dia' : `${n} dias`);
const contado = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

interface Parte {
  texto: string;
  feminino: boolean;
  plural: boolean;
}

/**
 * "1 treino", "3 treinos e mobilidade de 2 dias", "2 notas de exercício, 1 foto e 1 vídeo"... e a concordância do que
 * vem depois: uma parte só concorda com ela ("mobilidade de 3 dias ainda não enviada", "2 fotos ainda não enviadas");
 * várias vão para o plural, masculino se alguma for masculina. Da nota só entra a contagem, nunca o texto. Sem nada
 * para contar, `null`.
 */
export function descreverNaoEnviados(
  treinos: number,
  diasDeMobilidade = 0,
  diasDeAgua = 0,
  { marcacao = 0, notas = 0, fotos = 0, videos = 0, aparelhos = 0, cardios = 0 }: OutrosNaoEnviados = {},
): { texto: string; enviado: string; esse: string; ele: string; sera: string; vai: string } | null {
  const partes = [
    treinos > 0 ? { texto: contado(treinos, 'treino', 'treinos'), feminino: false, plural: treinos > 1 } : null,
    diasDeMobilidade > 0 ? { texto: `mobilidade de ${dias(diasDeMobilidade)}`, feminino: true, plural: false } : null,
    diasDeAgua > 0 ? { texto: `água de ${dias(diasDeAgua)}`, feminino: true, plural: false } : null,
    marcacao > 0 ? { texto: `marcação da dieta de ${dias(marcacao)}`, feminino: true, plural: false } : null,
    notas > 0 ? { texto: contado(notas, 'nota de exercício', 'notas de exercício'), feminino: true, plural: notas > 1 } : null,
    fotos > 0 ? { texto: contado(fotos, 'foto', 'fotos'), feminino: true, plural: fotos > 1 } : null,
    videos > 0 ? { texto: contado(videos, 'vídeo', 'vídeos'), feminino: false, plural: videos > 1 } : null,
    aparelhos > 0 ? { texto: contado(aparelhos, 'aparelho', 'aparelhos'), feminino: false, plural: aparelhos > 1 } : null,
    cardios > 0 ? { texto: contado(cardios, 'cardio', 'cardios'), feminino: false, plural: cardios > 1 } : null,
  ].filter((p): p is Parte => p !== null);
  if (!partes.length) return null;
  const plural = partes.length > 1 || partes[0].plural;
  const feminino = partes.every((p) => p.feminino);
  const registros = treinos + diasDeMobilidade + diasDeAgua + marcacao + notas + fotos + videos + aparelhos + cardios;
  const textos = partes.map((p) => p.texto);
  return {
    texto: textos.length > 2 ? `${textos.slice(0, -1).join(', ')} e ${textos[textos.length - 1]}` : textos.join(' e '),
    enviado: plural ? (feminino ? 'enviadas' : 'enviados') : feminino ? 'enviada' : 'enviado',
    vai: plural ? 'serão' : 'será',
    esse: registros === 1 ? 'esse registro' : 'esses registros',
    ele: plural ? (feminino ? 'elas' : 'eles') : feminino ? 'ela' : 'ele',
    sera: plural ? (feminino ? 'serão apagadas' : 'serão apagados') : feminino ? 'será apagada' : 'será apagado',
  };
}

export const CARDIO_EM_ANDAMENTO = 'um cardio em andamento, ainda não salvo';

/** Texto do painel "Sair da conta?" do aluno; sem nada pendente no aparelho não há aviso. */
export function avisoAoSairComPendencias(
  treinos: number,
  diasDeMobilidade = 0,
  diasDeAgua = 0,
  outros: OutrosNaoEnviados = {},
  /** Computador compartilhado: nada fica no disco depois de sair. */
  apaga = false,
): string | null {
  const d = descreverNaoEnviados(treinos, diasDeMobilidade, diasDeAgua, outros);
  const guardado = `fica guardado neste aparelho por até ${DIAS_FILA_RETIDA} dias`;
  const envio = d
    ? `Você tem ${d.texto} ainda não ${d.enviado}. ${apaga ? `Sair apaga ${d.esse}. Conecte-se e sincronize antes, se puder.` : `Se sair, o envio ${guardado} e segue quando você entrar de novo.`}`
    : null;
  const cardio = outros.cardioEmAndamento ? `Você tem ${CARDIO_EM_ANDAMENTO}. Sair o apaga.` : null;
  const texto = textoDosDigitados(outros.digitados);
  const digitado = texto
    ? `Você tem ${texto}. ${apaga ? `Sair ${outros.digitados === 1 ? 'o apaga' : 'os apaga'}: abra o app e salve antes.` : `Se sair, o que foi digitado ${guardado}.`}`
    : null;
  return [envio, digitado, cardio].filter(Boolean).join(' ') || null;
}

/** O que "Sair e apagar deste aparelho" perde; nulo = nada por enviar, e o painel não oferece a opção. */
export function perdaAoApagar(
  treinos: number,
  diasDeMobilidade = 0,
  diasDeAgua = 0,
  outros: OutrosNaoEnviados = {},
): string | null {
  const d = descreverNaoEnviados(treinos, diasDeMobilidade, diasDeAgua, outros);
  const digitado = textoDosDigitados(outros.digitados);
  if (!d && !digitado) return null;
  const fila = d ? `${d.texto} não ${d.vai} ${d.enviado}.` : null;
  return [
    fila && fila.charAt(0).toUpperCase() + fila.slice(1),
    digitado && `Você ${d ? 'também ' : ''}perde ${digitado}.`,
    outros.cardioEmAndamento ? 'O cardio em andamento também é apagado.' : null,
  ].filter(Boolean).join(' ');
}
