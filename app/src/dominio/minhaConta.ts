import type {
  CobrancaDaConta,
  ContatoDaConta,
  EnderecoDaConta,
  EstadoDoConsumo,
  ItemDoConsumo,
  PeriodicidadeDaConta,
  SituacaoComercial,
} from '../api/tipos';
import { nomeDoMes } from './agendaCalendario';
import { pagarPermitidoNaPlataforma, type ChavesDePagamentoNoCelular, type PlataformaDoApp } from './financeiro';
import { moedaParaTela, SEM_DADO } from './formatos';

/**
 * Regras de apresentação de Assinatura e faturas (sem tela): rótulos, selos e formatos. A API manda os dados prontos (documento,
 * CEP e telefone já formatados); aqui só se escolhe o texto. Ausência de dado é "—", nunca valor inventado.
 */

export type TipoDeSelo = 'sucesso' | 'atencao' | 'perigo' | 'neutro';

export function periodicidadeParaTela(p: PeriodicidadeDaConta | null | undefined): string {
  switch (p) {
    case 'MENSAL': return 'Mensal';
    case 'TRIMESTRAL': return 'Trimestral';
    case 'SEMESTRAL': return 'Semestral';
    case 'ANUAL': return 'Anual';
    default: return SEM_DADO;
  }
}

export function situacaoComercialParaTela(s: SituacaoComercial | null | undefined): { texto: string; tipo: TipoDeSelo } {
  switch (s) {
    case 'ATIVA': return { texto: 'Ativa', tipo: 'sucesso' };
    case 'TRIAL': return { texto: 'Período de teste', tipo: 'atencao' };
    case 'INADIMPLENTE': return { texto: 'Inadimplente', tipo: 'perigo' };
    case 'BLOQUEADA': return { texto: 'Bloqueada', tipo: 'perigo' };
    case 'CANCELADA': return { texto: 'Cancelada', tipo: 'neutro' };
    default: return { texto: SEM_DADO, tipo: 'neutro' };
  }
}

/** Vencida (aberta e passou do vencimento) aparece como tal; o resto segue a situação gravada. */
export function situacaoDaCobrancaParaTela(c: Pick<CobrancaDaConta, 'situacao' | 'vencida'>): { texto: string; tipo: TipoDeSelo } {
  if (c.vencida) return { texto: 'Vencida', tipo: 'perigo' };
  switch (c.situacao) {
    case 'PAGA': return { texto: 'Paga', tipo: 'sucesso' };
    case 'ABERTA': return { texto: 'A vencer', tipo: 'atencao' };
    case 'CANCELADA': return { texto: 'Cancelada', tipo: 'neutro' };
    case 'ISENTA': return { texto: 'Isenta', tipo: 'neutro' };
    default: return { texto: SEM_DADO, tipo: 'neutro' };
  }
}

/** `2026-05-01`/`2026-05-31` → `05/2026` (competência de um mês) ou `05/2026 a 07/2026`. */
export function competenciaParaTela(inicio: string, fim: string): string {
  const mes = (iso: string) => {
    const [a, m] = iso.slice(0, 10).split('-');
    const nome = nomeDoMes(Number(m));
    return a && nome ? `${nome.charAt(0).toUpperCase()}${nome.slice(1)}/${a}` : SEM_DADO;
  };
  const de = mes(inicio);
  const ate = mes(fim);
  return de === ate ? de : `${de} a ${ate}`;
}

/** Cobranças em aberto (a vencer ou vencidas), para o resumo do cabeçalho das Faturas. */
/**
 * Contagens do topo das Faturas. `emAberto` ("a vencer") são as abertas **ainda no prazo**: a vencida conta só em "vencidas",
 * senão o resumo dizia "1 vencida · 2 em aberto" com uma vencida e uma aberta na lista (visto na reunião de 17/10).
 */
export function resumoFinanceiro(cobrancas: CobrancaDaConta[]): { emAberto: number; vencidas: number } {
  return {
    emAberto: cobrancas.filter((c) => c.situacao === 'ABERTA' && !c.vencida).length,
    vencidas: cobrancas.filter((c) => c.vencida).length,
  };
}

/** Só cobrança aberta de verdade (não prévia) mostra "Pagar"; o servidor confere de novo. */
export function podePagar(c: CobrancaDaConta, previa: boolean): boolean {
  return !previa && c.situacao === 'ABERTA' && c.valor > 0;
}

/**
 * O "Pagar" (Pix e cartão) da Minha conta aparece nesta plataforma? Cobrança pagável e a regra das lojas
 * (`pagarPermitidoNaPlataforma`): no celular com a chave desligada a linha só informa, sem Pix nem cartão.
 */
export function mostrarPagarNaConta(
  c: CobrancaDaConta, previa: boolean, plataforma: PlataformaDoApp, chaves: ChavesDePagamentoNoCelular,
): boolean {
  return podePagar(c, previa) && pagarPermitidoNaPlataforma(plataforma, chaves);
}

/** Linhas do endereço sem partes vazias: `Rua Exemplo, 100 - Centro` e `Cidade/UF - CEP`. Tudo vazio → lista vazia. */
export function enderecoParaTela(e: EnderecoDaConta | null | undefined): string[] {
  if (!e) return [];
  const rua = [e.logradouro, e.numero].filter(Boolean).join(', ');
  const primeira = [rua, e.complemento, e.bairro].filter(Boolean).join(' - ');
  const cidade = [e.cidade, e.uf].filter(Boolean).join('/');
  const segunda = [cidade, e.cep].filter(Boolean).join(' - ');
  return [primeira, segunda].filter(Boolean);
}

/** O contato principal vem primeiro; a ordem dos demais é mantida. */
export function contatosOrdenados(contatos: ContatoDaConta[] | null | undefined): ContatoDaConta[] {
  return [...(contatos ?? [])].sort((a, b) => Number(b.principal) - Number(a.principal));
}

export function estadoDoConsumoParaTela(estado: EstadoDoConsumo): { texto: string; tipo: TipoDeSelo } {
  switch (estado) {
    case 'DISPONIVEL': return { texto: 'Dentro do limite', tipo: 'sucesso' };
    case 'ATENCAO': return { texto: 'Perto do limite', tipo: 'atencao' };
    case 'ATINGIDO': return { texto: 'Limite atingido', tipo: 'atencao' };
    case 'EXCEDIDO': return { texto: 'Acima do limite', tipo: 'perigo' };
    default: return { texto: 'Sem limite configurado', tipo: 'neutro' };
  }
}

/** "12 de 150" ou, sem limite configurado, só "12" (o limite nunca vira zero inventado). */
export function usoParaTela(item: Pick<ItemDoConsumo, 'usado' | 'limite'>): string {
  return item.limite === null ? String(item.usado) : `${item.usado} de ${item.limite}`;
}

/** Barra só com limite configurado; passa de 100% vira 1 (a barra cheia). Sem limite ou limite 0 → `null` (sem barra). */
export function fracaoDoConsumo(item: Pick<ItemDoConsumo, 'usado' | 'limite'>): number | null {
  if (item.limite === null || item.limite <= 0) return null;
  return Math.min(item.usado / item.limite, 1);
}

/**
 * Cor da barra de uso (14/12): a mesma regra do selo da API (`EstadoDoConsumo`, ATENCAO a partir de 80%): verde abaixo de
 * 80%, âmbar de 80% a 99% e vermelho com o limite atingido ou passado. Sem limite, sem barra (`null`).
 */
export function tomDoUso(estado: EstadoDoConsumo): 'sucesso' | 'atencao' | 'perigo' | null {
  switch (estado) {
    case 'DISPONIVEL': return 'sucesso';
    case 'ATENCAO': return 'atencao';
    case 'ATINGIDO':
    case 'EXCEDIDO': return 'perigo';
    default: return null;
  }
}

/** Espelho de `EstadoDoConsumo.de` da API (mudou lá, mude aqui): para quem só tem a contagem, como a equipe nos Números. */
export function estadoPorContagem(usado: number, limite: number | null): EstadoDoConsumo {
  if (limite === null) return 'SEM_LIMITE_CONFIGURADO';
  if (usado > limite) return 'EXCEDIDO';
  if (usado === limite) return 'ATINGIDO';
  return limite > 0 && usado >= Math.floor((4 * limite + 4) / 5) ? 'ATENCAO' : 'DISPONIVEL';
}

/** A cor da barra de uso a partir da contagem (mesma regra de `tomDoUso`). */
export function tomDoUsoPorContagem(usado: number, limite: number | null): 'sucesso' | 'atencao' | 'perigo' | null {
  return tomDoUso(estadoPorContagem(usado, limite));
}

/** Faturas da mais recente para a mais antiga (vencimento; no empate, a competência). Não muda a lista recebida. */
export function faturasDaMaisRecente(cobrancas: CobrancaDaConta[]): CobrancaDaConta[] {
  return [...cobrancas].sort((a, b) => b.vencimento.localeCompare(a.vencimento) || b.competenciaInicio.localeCompare(a.competenciaInicio));
}

/** Seções da página única; os endereços antigos (`?aba=`) levam à seção de mesmo nome. */
export type SecaoDaConta = 'assinatura' | 'consumo' | 'faturas' | 'cadastro';

export function secaoDaAbaAntiga(aba: string | null | undefined): SecaoDaConta | null {
  return aba === 'cadastro' || aba === 'assinatura' || aba === 'faturas' ? aba : null;
}

/** "R$ 199,00 / mês": a unidade sai da periodicidade; sem ela, só o valor. */
export function valorDaAssinatura(valor: number | null | undefined, p: PeriodicidadeDaConta | null | undefined): string {
  const unidade = { MENSAL: 'mês', TRIMESTRAL: 'trimestre', SEMESTRAL: 'semestre', ANUAL: 'ano' }[p ?? 'MENSAL'];
  const texto = moedaParaTela(valor);
  return texto === SEM_DADO || !p ? texto : `${texto} / ${unidade}`;
}

/**
 * Nome do contato na linha. A Central às vezes guarda o principal com o nome "Principal": aí o nome sai (`null`) e fica só o
 * selo, para a palavra não aparecer duas vezes (pedido de 14/12).
 */
export function nomeDoContato(c: Pick<ContatoDaConta, 'nome' | 'principal'>): string | null {
  const nome = c.nome?.trim() || null;
  return c.principal && nome?.toLowerCase() === 'principal' ? null : nome;
}
