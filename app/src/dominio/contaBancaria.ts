import type { ContaFinanceira, ContaRequest, DadosDaConta, ModalidadeDaConta, TipoDeConta } from '../api/financeiroTipos';
import { BANCOS } from './bancos';
import type { OpcaoSuspensa } from './escolhaSuspensa';
import { LIMITES } from './financeiro';
import { dataParaTela } from './formatos';
import { ROTULO_DO_TIPO_DE_CONTA } from './movimentacoes';
import { semAcento } from './telas';

/** Regras puras do banco e dos dados de uma conta do Financeiro; espelham `RegraDosDadosDaConta` da API, que confere tudo de novo. */

export interface Banco {
  codigo: string;
  nome: string;
  curto: string;
  /** Iniciais do selo. */
  sigla: string;
  /** Cor da marca do banco (dado do banco, não do tema); sem ela, o selo usa a paleta do app. */
  cor?: string;
}

/**
 * Os doze mais usados, na ordem da lista, com o nome por que são conhecidos (o do Banco Central é "NU Pagamentos - IP"). Cor só de
 * quem se tem certeza; logo de banco, só com autorização (`docs/bancos-logos.md`).
 */
const MAIS_USADOS: readonly Omit<Banco, 'nome'>[] = [
  { codigo: '001', curto: 'Banco do Brasil', sigla: 'BB' },
  { codigo: '104', curto: 'Caixa', sigla: 'CX', cor: '#005CA9' },
  { codigo: '341', curto: 'Itaú', sigla: 'IT', cor: '#EC7000' },
  { codigo: '237', curto: 'Bradesco', sigla: 'BR', cor: '#CC092F' },
  { codigo: '033', curto: 'Santander', sigla: 'SA', cor: '#EC0000' },
  { codigo: '260', curto: 'Nubank', sigla: 'NU', cor: '#820AD1' },
  { codigo: '077', curto: 'Inter', sigla: 'IN', cor: '#FF7A00' },
  { codigo: '336', curto: 'C6 Bank', sigla: 'C6' },
  { codigo: '748', curto: 'Sicredi', sigla: 'SI' },
  { codigo: '756', curto: 'Sicoob', sigla: 'SC', cor: '#00AE9D' },
  { codigo: '323', curto: 'Mercado Pago', sigla: 'MP' },
  { codigo: '290', curto: 'PagBank', sigla: 'PB' },
];

/** "Banco da Amazonia" → "AM"; "State Street BR" → "SS". */
export function siglaDoBanco(curto: string): string {
  const palavras = curto.split(/[^\p{L}\d]+/u).filter((p) => p && !/^(banco|de|do|da|dos|das|e|em)$/i.test(p));
  return (palavras.length > 1 ? palavras[0][0] + palavras[1][0] : (palavras[0] ?? curto).slice(0, 2)).toUpperCase();
}

const POR_CODIGO = new Map<string, Banco>(BANCOS.map(([codigo, nome, curto]) => [codigo, { codigo, nome, curto, sigla: siglaDoBanco(curto) }]));
for (const b of MAIS_USADOS) POR_CODIGO.set(b.codigo, { nome: b.curto, ...POR_CODIGO.get(b.codigo), ...b });

export const COMUNS: readonly Banco[] = MAIS_USADOS.map((b) => POR_CODIGO.get(b.codigo) as Banco);
const TODOS: readonly Banco[] = [...COMUNS, ...[...POR_CODIGO.values()].filter((b) => !COMUNS.includes(b)).sort((a, b) => a.curto.localeCompare(b.curto, 'pt-BR'))];

export const bancoPeloCodigo = (codigo: string | null | undefined): Banco | null => (codigo ? POR_CODIGO.get(codigo) ?? null : null);

/** Escolha de quem não achou o banco na lista: na API é "sem banco", nunca este texto. */
export const OUTRO_BANCO = 'OUTRO';
const OPCAO_OUTRO: OpcaoSuspensa<string> = { valor: OUTRO_BANCO, rotulo: 'Outro banco', detalhe: 'Não está na lista. Escreva o nome dele em Nome.' };
const opcaoDoBanco = (b: Banco): OpcaoSuspensa<string> => ({ valor: b.codigo, rotulo: b.curto, detalhe: `${b.codigo} · ${b.nome}` });
export const OPCOES_DE_BANCO: readonly OpcaoSuspensa<string>[] = [...TODOS.map(opcaoDoBanco), OPCAO_OUTRO];
const RESULTADOS = 30;

/** Sem busca, os mais usados (e o já escolhido); com busca, por nome ou código entre todos. "Outro banco" fecha a lista sempre. */
export function buscarBancos(texto: string, atual: string): OpcaoSuspensa<string>[] {
  const termo = semAcento(texto.trim());
  const achados = termo ? OPCOES_DE_BANCO.filter((o) => o.valor !== OUTRO_BANCO && semAcento(`${o.rotulo} ${o.detalhe}`).includes(termo)).slice(0, RESULTADOS)
    : OPCOES_DE_BANCO.filter((o) => o.valor !== OUTRO_BANCO && (o.valor === atual || COMUNS.some((b) => b.codigo === o.valor)));
  return [...achados, OPCAO_OUTRO];
}

/** "Caixa", e "Caixa 2" quando já há conta desse banco ou com esse nome (`outras`: as demais contas). */
function nomeSugerido(codigo: string, outras: readonly Pick<ContaFinanceira, 'nome' | 'bancoCodigo'>[]): string {
  const curto = bancoPeloCodigo(codigo)?.curto;
  if (!curto) return '';
  const usados = new Set(outras.map((c) => semAcento(c.nome.trim())));
  const com = (n: number) => {
    const sufixo = n > 1 ? ` ${n}` : '';
    return curto.slice(0, LIMITES.categoria - sufixo.length) + sufixo;
  };
  let n = outras.some((c) => c.bancoCodigo === codigo) ? 2 : 1;
  while (usados.has(semAcento(com(n)))) n++;
  return com(n);
}

/** Escolher o banco preenche o Nome, a não ser que a pessoa tenha escrito o dela. */
export function nomeAoTrocarBanco(nome: string, de: string, para: string, outras: readonly Pick<ContaFinanceira, 'nome' | 'bancoCodigo'>[] = []): string {
  const antes = bancoPeloCodigo(de)?.curto.slice(0, LIMITES.categoria);
  const veioDoBanco = !!antes && nome.startsWith(antes) && /^( \d+)?$/.test(nome.slice(antes.length));
  if (nome.trim() && !veioDoBanco) return nome;
  return nomeSugerido(para, outras);
}

/** A ajuda do Saldo inicial diz de quando é o número pedido; `data` em ISO, nula enquanto está incompleta. */
export function ajudaDoSaldoInicial(data: string | null | undefined, hoje: string): string {
  const quando = data === hoje ? 'Quanto tem na conta hoje'
    : data && data < hoje ? `Quanto tinha em ${dataParaTela(data).slice(0, data.slice(0, 4) === hoje.slice(0, 4) ? 5 : 10)}`
      : 'Quanto tinha no dia em que a conta começa a contar';
  return `${quando}. Em branco, começa em zero.`;
}

export const ROTULO_DA_MODALIDADE: Record<ModalidadeDaConta, string> = { CORRENTE: 'Corrente', POUPANCA: 'Poupança', PAGAMENTO: 'Pagamento' };
export const LIMITES_DOS_DADOS = { titular: 100, agencia: 10, numero: 20 } as const;

export interface FormularioDosDados { titular: string; agencia: string; numero: string; modalidade: ModalidadeDaConta | '' }

/** Tudo é opcional: só confere o que foi escrito. */
export function errosDosDados(f: Pick<FormularioDosDados, 'titular' | 'agencia' | 'numero'>): Partial<Record<'dados.titular' | 'dados.agencia' | 'dados.numero', string>> {
  const fora = (texto: string, minimo: number, maximo: number) => {
    const t = texto.trim();
    return t !== '' && (t.length > maximo || !/^[0-9Xx .-]+$/.test(t) || t.replace(/\D/g, '').length < minimo);
  };
  return {
    ...(f.titular.trim().length > LIMITES_DOS_DADOS.titular ? { 'dados.titular': `Use até ${LIMITES_DOS_DADOS.titular} caracteres.` } : null),
    ...(fora(f.agencia, 1, LIMITES_DOS_DADOS.agencia) ? { 'dados.agencia': 'Use números, e X ou hífen se houver. Ex.: 0001 ou 1234-5.' } : null),
    ...(fora(f.numero, 2, LIMITES_DOS_DADOS.numero) ? { 'dados.numero': 'Use pelo menos 2 números, e X ou hífen se houver. Ex.: 12345-6.' } : null),
  };
}

export const temDadosGuardados = (c: Pick<ContaFinanceira, 'dados'> | null): boolean =>
  !!c && (c.dados.temTitular || c.dados.temAgencia || c.dados.finalDaConta !== null || c.dados.modalidade !== null);

/**
 * A parte do pedido com o banco e os dados. A API mantém o que não vai e apaga o que vai vazio: titular, agência e número em branco
 * nunca vão (em branco, na edição, é "manter"); quem apaga é `removerDados`. "Em mãos" não manda nada, e a API apaga tudo.
 */
export function bancoEDados(f: { tipo: TipoDeConta; banco: string; dados: FormularioDosDados; remover: boolean }, conta: ContaFinanceira | null): Pick<ContaRequest, 'bancoCodigo' | 'dados' | 'removerDados'> {
  if (f.tipo === 'DINHEIRO') return {};
  const codigo = f.banco === OUTRO_BANCO ? '' : f.banco;
  const modalidade = f.remover ? '' : conta?.dados.modalidade ?? '';
  const dados: ContaRequest['dados'] = {};
  for (const campo of ['titular', 'agencia', 'numero'] as const) if (f.dados[campo].trim()) dados[campo] = f.dados[campo].trim();
  if (f.dados.modalidade !== modalidade) dados.modalidade = f.dados.modalidade;
  return {
    ...(codigo !== (conta?.bancoCodigo ?? '') ? { bancoCodigo: codigo } : null),
    ...(Object.keys(dados).length ? { dados } : null),
    ...(f.remover ? { removerDados: true } : null),
  };
}

/** A linha pequena do cartão: "Nubank · Corrente · final 4821"; o banco só quando o nome da conta não o diz. */
export function detalheDaConta(c: Pick<ContaFinanceira, 'nome' | 'tipo' | 'bancoCodigo' | 'dados'>): string {
  const banco = bancoPeloCodigo(c.bancoCodigo)?.curto;
  const { modalidade, finalDaConta } = c.dados;
  return [
    banco && !semAcento(c.nome).includes(semAcento(banco)) ? banco : null,
    c.tipo === 'BANCO' && modalidade ? `Conta ${ROTULO_DA_MODALIDADE[modalidade].toLowerCase()}`.replace('Conta pagamento', 'Conta de pagamento') : ROTULO_DO_TIPO_DE_CONTA[c.tipo],
    finalDaConta ? `final ${finalDaConta}` : null,
  ].filter(Boolean).join(' · ');
}

/** O que há para copiar, na ordem em que se passa para alguém; o que não foi guardado não aparece. */
export function linhasDosDados(d: DadosDaConta, bancoCodigo: string | null): { rotulo: string; valor: string }[] {
  const banco = bancoPeloCodigo(bancoCodigo);
  return [
    { rotulo: 'Banco', valor: banco ? `${banco.curto} (${banco.codigo})` : bancoCodigo },
    { rotulo: 'Titular', valor: d.titular },
    { rotulo: 'Agência', valor: d.agencia },
    { rotulo: 'Conta', valor: d.numero },
    { rotulo: 'Tipo de conta', valor: d.modalidade && ROTULO_DA_MODALIDADE[d.modalidade] },
  ].filter((l): l is { rotulo: string; valor: string } => !!l.valor);
}
export const textoDosDados = (linhas: readonly { rotulo: string; valor: string }[]): string => linhas.map((l) => `${l.rotulo}: ${l.valor}`).join('\n');
