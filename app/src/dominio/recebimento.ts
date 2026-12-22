import type { CobrancaDoAluno } from '../api/financeiroTipos';
import type { FaixaDeLargura } from '../tema/tokens';
import { pagarPermitidoNaPlataforma, type ChavesDePagamentoNoCelular, type PlataformaDoApp } from './financeiro';
import { previaDoAluno, type EstadoDasFormas } from './formasDeRecebimento';

/**
 * Aba Recebimento do Financeiro (pedido do Gustavo, 28/11): o arranjo das colunas, o "Ver como" da prévia, os selos do que falta
 * em cada forma e o "Salvar" único da tela, que chama em sequência o endpoint de cada parte alterada. Nada daqui decide
 * pagamento: a prévia só chama as regras de `financeiro.ts` e `formasDeRecebimento.ts`. O aviso da chave gravada mora em
 * `campoDeChave.ts`.
 */

// ---- Arranjo ----

/** Coluna das formas de recebimento, à esquerda nas três colunas (a homologação do Overtraining Pay abre a coluna do meio). */
export const LARGURA_COLUNA_DAS_FORMAS = 480;
/** "O que o aluno vê", à direita nas três colunas (da mesma altura das outras desde 30/11; não fica mais fixa ao rolar). */
export const LARGURA_COLUNA_DA_PREVIA = 400;
/** Vão entre as colunas e entre os cartões das integrações (`espaco(3)`). */
export const VAO_DO_RECEBIMENTO = 24;
/** Cada cartão de integração (InfinitePay, Kiwify): lado a lado só quando cabem dois desta largura. */
export const LARGURA_DO_CARTAO_DA_INTEGRACAO = 480;
/** O desenho do celular da prévia. */
export const LARGURA_DO_CELULAR = 380;

export interface ArranjoDoRecebimento {
  /**
   * Formas (480) | homologação do Overtraining Pay e, embaixo, Integrações externas (o resto, sem teto) | prévia (400), as três da
   * mesma altura. Abaixo, uma coluna: formas, homologação, integrações, prévia.
   */
  tresColunas: boolean;
  /** As integrações recolhem (e nascem recolhidas) só abaixo da faixa normal: a partir de 1024 px de área, sempre abertas. */
  integracoesRecolhem: boolean;
  /** InfinitePay e Kiwify lado a lado: a coluna das integrações comporta dois cartões de 480 com o vão. */
  integracoesLadoALado: boolean;
}

/** A menor coluna das integrações nas três colunas dentro de Configurações: um cartão na largura de um celular, onde os campos já cabem. */
export const LARGURA_MINIMA_DAS_INTEGRACOES = LARGURA_DO_CELULAR;
/** Dentro de Configurações, três colunas a partir desta largura útil: 480 + 380 + 400 + os dois vãos = 1308. */
export const AREA_DAS_TRES_COLUNAS_NAS_CONFIGURACOES =
  LARGURA_COLUNA_DAS_FORMAS + LARGURA_MINIMA_DAS_INTEGRACOES + LARGURA_COLUNA_DA_PREVIA + 2 * VAO_DO_RECEBIMENTO;

/**
 * Sem faixa vazia por dentro dos cartões (08/12): nas três colunas, um cartão da coluna do meio (homologação, InfinitePay, Kiwify)
 * cujo corpo MEDIDO chega a esta largura põe as seções lado a lado (cada uma com ao menos ~430 px), em vez de campos de 640 px
 * com o resto do cartão vazio (2560 e 3440). Na coluna única (abaixo da faixa larga: 1280, 1366, celular) o corpo também passa
 * de 880, mas ali nada muda (D6 do plano): `abreColunas` falso mantém as seções uma embaixo da outra e o teto de formulário.
 */
export const CORPO_PARA_SECOES_LADO_A_LADO = 880;
/** A partir daqui a InfinitePay tem três colunas: InfiniteTag | API Key | parcelamento (o campo não passa de ~700 px em 3440). */
export const CORPO_PARA_TRES_COLUNAS = 1400;

export const secoesLadoALado = (larguraDoCorpo: number, abreColunas: boolean): boolean =>
  abreColunas && larguraDoCorpo >= CORPO_PARA_SECOES_LADO_A_LADO;

/** Colunas do corpo do cartão da InfinitePay: 1 (tudo empilhado), 2 (conta | parcelamento) ou 3 (InfiniteTag | API Key | parcelamento). */
export function colunasDaInfinitePay(larguraDoCorpo: number, abreColunas: boolean): 1 | 2 | 3 {
  if (!secoesLadoALado(larguraDoCorpo, abreColunas)) return 1;
  return larguraDoCorpo >= CORPO_PARA_TRES_COLUNAS ? 3 : 2;
}

/** Onde a aba está: a tela Financeiro (régua das faixas) ou o item de Configurações (régua do que cabe, 07/12). */
export type LugarDaAba = 'financeiro' | 'configuracoes';

/**
 * O arranjo pela faixa da área (a régua da `Tela`: normal 1024, larga 1600) e pela largura útil do conteúdo (`useAreaDaTela`):
 * três colunas da faixa larga em diante; a coluna do meio (homologação em cima, integrações embaixo) é o que sobra das duas
 * fixas e dos vãos (na coluna única, a largura toda). Com a preferência "Limitada" a largura para em 1800 e os cartões das integrações ficam um embaixo do outro.
 * Dentro de Configurações (07/12, Gustavo: a prévia ao lado sempre que couber) as três colunas entram pela largura útil MEDIDA
 * (`AREA_DAS_TRES_COLUNAS_NAS_CONFIGURACOES`; 1920 de janela mede ~1348), não pela faixa; a tela Financeiro não muda.
 */
export function arranjoDoRecebimento(faixa: FaixaDeLargura, largura: number, lugar: LugarDaAba = 'financeiro'): ArranjoDoRecebimento {
  const tresColunas = lugar === 'configuracoes' ? largura >= AREA_DAS_TRES_COLUNAS_NAS_CONFIGURACOES : faixa === 'larga' || faixa === 'ultralarga';
  const daColuna = tresColunas ? largura - LARGURA_COLUNA_DAS_FORMAS - LARGURA_COLUNA_DA_PREVIA - 2 * VAO_DO_RECEBIMENTO : largura;
  return {
    tresColunas,
    integracoesRecolhem: faixa === 'compacta',
    integracoesLadoALado: daColuna >= 2 * LARGURA_DO_CARTAO_DA_INTEGRACAO + VAO_DO_RECEBIMENTO,
  };
}

/**
 * A descrição da seção "Integrações externas": cita só as integrações que aparecem (as flags de sessão, que já fazem E com
 * `pagamentosHabilitados`) e só fala do Overtraining Pay quando ele está na instalação. `null` sem nenhuma integração.
 */
export function descricaoDasIntegracoes({ infinitePay, kiwify, overtrainingPay }: {
  infinitePay: boolean;
  kiwify: boolean;
  overtrainingPay: boolean;
}): string | null {
  const nomes = [infinitePay ? 'InfinitePay' : null, kiwify ? 'Kiwify' : null].filter((n) => n !== null);
  if (nomes.length === 0) return null;
  return overtrainingPay
    ? `${nomes.join(' e ')} para quem recebe fora do Overtraining Pay.`
    : `Receba pela sua conta na ${nomes.join(' e na ')}.`;
}

// ---- O que o aluno vê ----

export const OPCOES_VER_COMO: readonly { valor: PlataformaDoApp; rotulo: string }[] = [
  { valor: 'web', rotulo: 'Web' },
  { valor: 'ios', rotulo: 'iPhone' },
  { valor: 'android', rotulo: 'Android' },
];

export interface PreviaNaPlataforma {
  /** `informar`: celular sem a chave da loja, só valor e vencimento (a `LinhaDaCobranca` do aluno escreve a linha). */
  modo: 'botao' | 'combinar' | 'informar';
  botoes: string[];
  combinar: string | null;
  resumoOvertrainingPay: string | null;
  faltam: string[];
  notaDoLinkProprio: boolean;
}

/**
 * A prévia na plataforma escolhida em "Ver como": a de sempre (`previaDoAluno`, a mesma `acoesDePagamentoDoAluno` da Conta do
 * aluno) e, no celular sem a chave da loja (`pagarPermitidoNaPlataforma`, com o `pagarNoIos`/`pagarNoAndroid` do `GET /eu`),
 * nenhum botão nem frase de pagamento (D7), como o app do aluno.
 */
export function previaNaPlataforma(
  estado: EstadoDasFormas,
  infinitePay: { naInstalacao: boolean; configurada: boolean },
  overtrainingPay: { naInstalacao: boolean; ativa: boolean },
  plataforma: PlataformaDoApp,
  chaves: ChavesDePagamentoNoCelular,
): PreviaNaPlataforma {
  const p = previaDoAluno(estado, infinitePay, overtrainingPay);
  const base = { faltam: p.faltam, notaDoLinkProprio: p.notaDoLinkProprio };
  if (!pagarPermitidoNaPlataforma(plataforma, chaves)) {
    return { ...base, modo: 'informar', botoes: [], combinar: null, resumoOvertrainingPay: null };
  }
  return { ...base, modo: p.botoes.length > 0 ? 'botao' : 'combinar', botoes: p.botoes, combinar: p.combinar, resumoOvertrainingPay: p.resumoOvertrainingPay ?? null };
}

/** Os avisos de sempre da prévia, encurtados sem mudar o sentido. */
export const AVISO_DO_LINK_PROPRIO = 'Link próprio: só aparece na mensalidade de plano com link.';
export const AVISO_SEM_DINHEIRO = 'O app não recebe nem guarda dinheiro.';

/** Regra das lojas (D7): o celular sem a chave da plataforma só mostra valor e vencimento. `null` com as duas ligadas. */
export function avisoDoCelular(chaves: ChavesDePagamentoNoCelular): string | null {
  const fora = [chaves.pagarNoIos !== true ? 'iPhone' : null, chaves.pagarNoAndroid !== true ? 'Android' : null].filter((p) => p !== null);
  if (fora.length === 0) return null;
  return `No app do ${fora.join(' e do ')}: só valor e vencimento, sem botão (regra das lojas).`;
}

/** A cobrança fictícia da prévia: mensalidade do mês, R$ 150,00, que vence daqui a 5 dias. Nada dela vem de aluno. */
export function cobrancaDeExemplo(hoje: string): CobrancaDoAluno {
  const vence = new Date(`${hoje}T12:00:00Z`);
  vence.setUTCDate(vence.getUTCDate() + 5);
  return {
    id: 'previa', competencia: `${hoje.slice(0, 7)}-01`, vencimento: vence.toISOString().slice(0, 10), valorCentavos: 15_000,
    situacao: 'ABERTA', vencida: false, forma: null, pagoEm: null, tipo: 'MENSALIDADE',
  };
}

// ---- O que falta em cada forma ----

export const FALTA_A_INFINITETAG = 'Falta a InfiniteTag';
export const FALTA_A_CHAVE_PIX = 'Falta a chave Pix';

/** InfinitePay ligada sem a InfiniteTag salva (`configurado` falso; `undefined` enquanto carrega não acusa nada). */
export const faltaNaInfinitePay = (ligada: boolean, configurada: boolean | undefined): string | null => (ligada && configurada === false ? FALTA_A_INFINITETAG : null);
/** Pix ligado sem chave gravada: o aluno não vê o Pix até a chave e os dados serem salvos. */
export const faltaNoPix = (ligado: boolean, chaveConfigurada: boolean): string | null => (ligado && !chaveConfigurada ? FALTA_A_CHAVE_PIX : null);

// ---- O "Salvar" da tela ----

export type ResultadoDaSecao = 'salvo' | 'invalido' | 'erro' | 'recarregado';

export interface SecaoDoSalvar {
  id: string;
  /** O nome da parte no resultado ("InfinitePay", "Formas de recebimento"). */
  rotulo: string;
  /** Confere os campos e mostra os erros na própria seção; `focar` leva o foco ao primeiro campo com erro dela. */
  validar: (focar: boolean) => boolean;
  /** Envia a seção (endpoint próprio). Nunca rejeita: a seção trata o próprio erro e devolve o resultado. */
  salvar: () => Promise<ResultadoDaSecao>;
}

export interface ResultadoDoSalvar {
  id: string;
  rotulo: string;
  resultado: ResultadoDaSecao;
}

/**
 * Confere todas as seções antes de enviar: com algum campo inválido nada sai e o foco vai ao primeiro (o da primeira seção com
 * erro). Tudo certo, envia uma por vez, na ordem, e segue mesmo que uma falhe: o que já foi salvo fica salvo.
 */
export async function salvarEmSequencia(secoes: readonly SecaoDoSalvar[]): Promise<ResultadoDoSalvar[]> {
  let focou = false;
  const validas = secoes.map((s) => {
    const ok = s.validar(!focou);
    if (!ok) focou = true;
    return ok;
  });
  if (validas.some((ok) => !ok)) {
    return secoes.filter((_, i) => !validas[i]).map((s) => ({ id: s.id, rotulo: s.rotulo, resultado: 'invalido' as const }));
  }
  const resultados: ResultadoDoSalvar[] = [];
  for (const s of secoes) {
    let resultado: ResultadoDaSecao;
    try {
      resultado = await s.salvar();
    } catch {
      resultado = 'erro';
    }
    resultados.push({ id: s.id, rotulo: s.rotulo, resultado });
  }
  return resultados;
}

/** A frase do rodapé depois do salvar, lida pela região viva. `null` com tudo salvo (o aviso de sucesso fala). */
export function textoDoResultado(resultados: readonly ResultadoDoSalvar[]): string | null {
  if (resultados.length === 0 || resultados.every((r) => r.resultado === 'salvo')) return null;
  const nomes = (tipo: ResultadoDaSecao) => resultados.filter((r) => r.resultado === tipo).map((r) => r.rotulo).join(', ');
  if (resultados.some((r) => r.resultado === 'invalido')) return `Nada foi salvo. Corrija os campos marcados em: ${nomes('invalido')}.`;
  const partes: string[] = [];
  if (nomes('salvo')) partes.push(`Salvo: ${nomes('salvo')}.`);
  if (nomes('erro')) partes.push(`Não foi possível salvar: ${nomes('erro')}.`);
  if (nomes('recarregado')) partes.push(`Alterado em outro lugar, mostramos o mais recente: ${nomes('recarregado')}.`);
  return partes.join(' ');
}

/**
 * Links de interessados em aberto ao mexer na InfinitePay: a API cancela todos, mas a InfinitePay continua aceitando. Com outra
 * conta (ou nenhuma) o app não fica sabendo do pagamento; com a mesma, ele cai em Para conferir.
 */
export function avisoDosLinksDeInteressados(quantos: number, mudaConta: boolean): string | null {
  if (!(quantos > 0)) return null;
  const [sujeito, sao] = quantos === 1
    ? ['1 link de pagamento de interessado em aberto', 'Ele é cancelado no app, mas continua pagável na InfinitePay']
    : [`${quantos} links de pagamento de interessados em aberto`, 'Eles são cancelados no app, mas continuam pagáveis na InfinitePay'];
  return `Há ${sujeito}. ${sao}. ${mudaConta
    ? 'Se alguém pagar, o app não fica sabendo: avise as pessoas e confira na InfinitePay.'
    : 'Se alguém pagar, o valor vai para Pagamentos para conferir: avise as pessoas.'}`;
}
