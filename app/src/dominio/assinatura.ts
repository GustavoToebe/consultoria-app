import { cnpjValido, cpfValido, ErroApi, formatarCnpj, formatarCpf } from '@plataforma/web';

import type { PedidoDeAssinatura, PlanoAssinavel } from '../api/assinatura';
import type { SituacaoComercial } from '../api/tipos';
import { pagarPermitidoNaPlataforma, type ChavesDePagamentoNoCelular, type PlataformaDoApp } from './financeiro';
import { moedaParaTela } from './formatos';

/**
 * Assinatura do plano pela Minha conta (teste de 7 dias acabando ou encerrado; docs/integracao-central.md 4.1). Regras puras:
 * quando oferecer os planos, quem pode assinar, textos dos planos, documento, chave de idempotência e o que cada erro da API
 * pede da tela. Os valores vêm sempre da API; nada de preço escrito aqui.
 */

/** Os planos só aparecem enquanto há teste: em teste, com o teste encerrado ou ainda sem contratação (a Minha conta deu 404). */
export function oferecerPlanos(p: { situacaoComercial: SituacaoComercial | null | undefined; testeEncerrado: boolean; contaExiste: boolean }): boolean {
  return p.testeEncerrado || !p.contaExiste || p.situacaoComercial === 'TRIAL';
}

export type AcessoAoAssinar = { pode: true } | { pode: false; motivo: string };

/**
 * Quem vê o "Assinar e pagar": o Administrador da sessão dele, onde o pagamento é permitido (no celular, só com a chave da
 * plataforma, regra das lojas). O suporte da Central não grava nada na Minha conta (a API recusa).
 */
export function acessoAoAssinar(p: {
  administrador: boolean; suporte: boolean; plataforma: PlataformaDoApp; chaves: ChavesDePagamentoNoCelular;
}): AcessoAoAssinar {
  if (!pagarPermitidoNaPlataforma(p.plataforma, p.chaves)) {
    return { pode: false, motivo: 'A assinatura não está disponível neste aparelho. Fale com o suporte.' };
  }
  if (p.suporte) return { pode: false, motivo: 'O suporte não assina pela consultoria. O administrador precisa entrar com a própria conta.' };
  if (!p.administrador) return { pode: false, motivo: 'Só o administrador da consultoria pode assinar um plano.' };
  return { pode: true };
}

/** "R$ 99,00 por mês + R$ 2,00 por aluno ativo" (sem a parte por aluno quando ela é zero). */
export function precoDoPlano(p: Pick<PlanoAssinavel, 'baseMensal' | 'valorPorAluno'>): string {
  const base = `${moedaParaTela(p.baseMensal)} por mês`;
  return p.valorPorAluno > 0 ? `${base} + ${moedaParaTela(p.valorPorAluno)} por aluno ativo` : base;
}

/** "Até 50 alunos · Até 3 na equipe"; limite nulo é "sem limite", nunca zero. */
export function limitesDoPlano(p: Pick<PlanoAssinavel, 'limiteAlunos' | 'limiteEquipe'>): string {
  const alunos = p.limiteAlunos === null ? 'Alunos sem limite' : `Até ${p.limiteAlunos} ${p.limiteAlunos === 1 ? 'aluno' : 'alunos'}`;
  const equipe = p.limiteEquipe === null ? 'equipe sem limite' : `até ${p.limiteEquipe} na equipe`;
  return `${alunos} · ${equipe}`;
}

/** Nome das funcionalidades do catálogo do app (`RecursosDoApp`); o que a API mandar fora dele aparece como veio. */
const NOMES_DAS_FUNCIONALIDADES: Record<string, string> = {
  MOBILIDADE: 'Mobilidade e alongamento',
  PDF: 'PDF do treino e da dieta',
  EQUIPE: 'Equipe com perfis de acesso',
};

export function nomeDaFuncionalidade(codigo: string): string {
  return NOMES_DAS_FUNCIONALIDADES[codigo.trim().toUpperCase()] ?? codigo.trim();
}

/** CPF ou CNPJ (o alfanumérico também) só com letras e dígitos, em maiúsculas: é assim que vai à API. */
export function documentoParaEnviar(texto: string): string {
  return texto.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/** Máscara enquanto digita: até 11 dígitos é CPF; com letra ou mais de 11, CNPJ. */
export function mascaraDoDocumento(texto: string): string {
  const limpo = documentoParaEnviar(texto);
  return limpo.length <= 11 && /^\d*$/.test(limpo) ? formatarCpf(limpo) : formatarCnpj(limpo);
}

export function erroDoDocumento(texto: string): string | null {
  const limpo = documentoParaEnviar(texto);
  if (!limpo) return 'Informe o CPF ou o CNPJ de quem vai pagar.';
  if (limpo.length === 11 && /^\d+$/.test(limpo)) return cpfValido(limpo) ? null : 'CPF inválido. Confira os números.';
  if (limpo.length === 14) return cnpjValido(limpo) ? null : 'CNPJ inválido. Confira os caracteres.';
  return 'Digite os 11 números do CPF ou os 14 caracteres do CNPJ.';
}

/** O corpo da assinatura: sempre mensal e com o aceite; o documento só quando pedido. */
export function pedidoDeAssinatura(planoCodigo: string, documento: string | null): PedidoDeAssinatura {
  const doc = documento === null ? '' : documentoParaEnviar(documento);
  return { planoCodigo, periodicidade: 'MENSAL', aceiteTermos: true, ...(doc ? { documento: doc } : {}) };
}

/** Uma tentativa de assinar: a chave de idempotência e o corpo com que ela foi usada. */
export interface Tentativa {
  chave: string;
  corpo: string;
}

/**
 * A chave do envio: a mesma da tentativa anterior se o corpo não mudou (a anterior ficou sem resposta), senão uma nova. Reusar a
 * chave com outro corpo daria 409 `IDEMPOTENCY_KEY_CONFLITO`.
 */
export function tentativaPara(anterior: Tentativa | null, pedido: PedidoDeAssinatura, gerar: () => string): Tentativa {
  const corpo = JSON.stringify(pedido);
  return anterior && anterior.corpo === corpo ? anterior : { chave: gerar(), corpo };
}

/**
 * Guarda a tentativa quando o resultado é incerto: o servidor não respondeu (sem conexão ou prazo esgotado, status 0) ou deu erro
 * 5xx (502/503 da Central, por exemplo, que pode ter criado a cobrança antes de falhar). Repetir com a mesma chave não cria outra
 * cobrança. Erro 4xx é resposta definitiva: a próxima tentativa já é outro pedido.
 */
export function manterTentativa(erro: unknown): boolean {
  return erro instanceof ErroApi && (erro.status === 0 || erro.status >= 500);
}

/**
 * O que a tela faz com cada erro do `POST /minha-conta/assinatura`:
 * - `documento`: mostra (ou mantém) o campo do CPF/CNPJ com a mensagem nele;
 * - `pendente`: já há cobrança aberta; oferece pagar a que existe;
 * - `tentarDeNovo`: fora do ar, sem conexão ou corpo trocado; o botão continua;
 * - `planos`: a lista mudou; recarrega os planos;
 * - `conta`: a contratação mudou; recarrega a Minha conta;
 * - `geral`: a mensagem do servidor.
 */
export type ErroDaAssinatura =
  | { tipo: 'documento'; texto: string }
  | { tipo: 'pendente'; texto: string }
  | { tipo: 'tentarDeNovo'; texto: string }
  | { tipo: 'planos'; texto: string }
  | { tipo: 'conta'; texto: string }
  | { tipo: 'geral'; texto: string };

const TEXTOS: Record<string, ErroDaAssinatura> = {
  DOCUMENTO_OBRIGATORIO: { tipo: 'documento', texto: 'Informe o CPF ou o CNPJ de quem vai pagar para gerar a cobrança.' },
  DOCUMENTO_INVALIDO: { tipo: 'documento', texto: 'Este CPF ou CNPJ não é válido. Confira e tente de novo.' },
  DOCUMENTO_DIVERGENTE: { tipo: 'documento', texto: 'Este documento é diferente do cadastrado na sua conta. Use o mesmo ou fale com o suporte.' },
  DOCUMENTO_EM_USO: { tipo: 'documento', texto: 'Este documento já está em outra conta. Use outro ou fale com o suporte.' },
  ASSINATURA_PENDENTE: { tipo: 'pendente', texto: 'Você já tem uma cobrança da assinatura em aberto. Pague essa cobrança para continuar.' },
  TROCA_IMEDIATA_PENDENTE: { tipo: 'pendente', texto: 'Já existe uma troca de plano aguardando pagamento. Pague a cobrança em aberto para continuar.' },
  CENTRAL_INDISPONIVEL: { tipo: 'tentarDeNovo', texto: 'O sistema de assinaturas não respondeu agora. Tente de novo em alguns minutos.' },
  PAGAMENTO_INDISPONIVEL: { tipo: 'tentarDeNovo', texto: 'O pagamento está indisponível no momento. Tente de novo em alguns minutos.' },
  IDEMPOTENCY_KEY_CONFLITO: { tipo: 'tentarDeNovo', texto: 'O pedido mudou enquanto era enviado. Toque em "Assinar e pagar" de novo.' },
  PLANO_NAO_ASSINAVEL: { tipo: 'planos', texto: 'Este plano não está mais disponível. Atualizamos a lista: escolha um plano.' },
  PERIODICIDADE_INDISPONIVEL: { tipo: 'geral', texto: 'A cobrança mensal não está disponível para este plano agora. Fale com o suporte.' },
  CONTRATACAO_NAO_EM_TESTE: { tipo: 'conta', texto: 'Sua consultoria já tem um plano contratado. Confira a assinatura e as faturas.' },
  PERIODO_JA_COBRADO: { tipo: 'conta', texto: 'Este período já foi cobrado. Confira as faturas para pagar.' },
};

const SEM_CONEXAO: ErroDaAssinatura = {
  tipo: 'tentarDeNovo',
  texto: 'Sem resposta do servidor. Confira a internet e toque em "Assinar e pagar" de novo; não será criada outra cobrança.',
};

export function erroDaAssinatura(erro: unknown): ErroDaAssinatura {
  if (erro instanceof ErroApi) {
    if (erro.status === 0) return SEM_CONEXAO;
    const conhecido = erro.codigo ? TEXTOS[erro.codigo] : undefined;
    if (conhecido) return conhecido;
    if (erro.status >= 500) return { tipo: 'tentarDeNovo', texto: 'Algo deu errado do nosso lado. Tente de novo em alguns minutos.' };
    if (erro.message?.trim()) return { tipo: 'geral', texto: erro.message.trim() };
  }
  return { tipo: 'geral', texto: 'Não foi possível assinar agora. Tente de novo.' };
}
