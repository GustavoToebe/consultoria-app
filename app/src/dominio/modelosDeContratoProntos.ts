import type { TagLayout } from './tagsDeLayout';

/**
 * STUB TEMPORÁRIO da branch `feat/app-contratos`:
 * Substituído pela implementação real da branch `feat/app-ui-editors-pdf` no merge.
 */

export type ModalidadeSugeridaContrato = 'RECORRENTE' | 'PARCELADO_FIXO' | 'SALDO_ABERTO' | 'AVISTA';

export const ROTULO_MODALIDADE_CONTRATO: Readonly<Record<ModalidadeSugeridaContrato, string>> = {
  RECORRENTE: 'Plano recorrente',
  PARCELADO_FIXO: 'Entrada + parcelamento',
  SALDO_ABERTO: 'Entrada + saldo livre',
  AVISTA: 'Valor total à vista',
};

export const TAGS_DE_CONTRATO: readonly TagLayout[] = [
  { codigo: '#ALUNO.NOME#', descricao: 'Nome completo do aluno', grupo: 'Aluno' },
  { codigo: '#ALUNO.CPF#', descricao: 'CPF do aluno', grupo: 'Aluno' },
  { codigo: '#ALUNO.ENDERECO#', descricao: 'Endereço completo do aluno', grupo: 'Aluno' },
  { codigo: '#ALUNO.EMAIL#', descricao: 'E-mail do aluno', grupo: 'Aluno' },
  { codigo: '#ALUNO.TELEFONE#', descricao: 'Telefone do aluno', grupo: 'Aluno' },
  { codigo: '#RESPONSAVEL.NOME#', descricao: 'Nome do responsável financeiro/legal', grupo: 'Responsável' },
  { codigo: '#RESPONSAVEL.CPF#', descricao: 'CPF do responsável financeiro/legal', grupo: 'Responsável' },
  { codigo: '#CONTRATACAO.PLANO#', descricao: 'Nome do plano contratado', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.MODALIDADE#', descricao: 'Modalidade da contratação', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.VALOR_TOTAL#', descricao: 'Valor total do plano/contrato', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.ENTRADA_VALOR#', descricao: 'Valor da entrada', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.ENTRADA_DATA#', descricao: 'Data da entrada', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.PARCELAS#', descricao: 'Quantidade e detalhamento das parcelas', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.PARCELA_VALOR#', descricao: 'Valor de cada parcela ou mensalidade', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.DIA_VENCIMENTO#', descricao: 'Dia de vencimento mensal', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.VIGENCIA_INICIO#', descricao: 'Data de início da vigência', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.VIGENCIA_FIM#', descricao: 'Data de término da vigência', grupo: 'Contratação' },
  { codigo: '#CONSULTORIA.NOME#', descricao: 'Nome da consultoria', grupo: 'Consultoria e data' },
  { codigo: '#DATA.GERACAO#', descricao: 'Data de geração do contrato', grupo: 'Consultoria e data' },
];

export interface ModeloDeContratoPronto {
  chave: 'RECORRENTE' | 'ENTRADA_PARCELADO' | 'AVISTA';
  nome: string;
  descricao: string;
  modalidadeSugerida: ModalidadeSugeridaContrato;
  html: string;
}

const ACEITE_HTML = '<p><strong>Aceite eletrônico.</strong> As partes concordam que o aceite deste contrato é feito pelo aplicativo, com a digitação do nome completo e a confirmação de que leram e concordam, nos termos do art. 10, § 2º, da Medida Provisória nº 2.200-2/2001 e da Lei nº 14.063/2020.</p>';

export const MODELOS_DE_CONTRATO_PRONTOS: readonly ModeloDeContratoPronto[] = [
  {
    chave: 'RECORRENTE',
    nome: 'Contrato de Consultoria — Plano Recorrente',
    descricao: 'Para planos mensais, trimestrais ou anuais com cobrança recorrente.',
    modalidadeSugerida: 'RECORRENTE',
    html: `<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS — PLANO RECORRENTE</h1><p><strong>Contratada:</strong> #CONSULTORIA.NOME#</p><p><strong>Contratante:</strong> #ALUNO.NOME#, CPF #ALUNO.CPF#.</p><p><strong>Plano:</strong> #CONTRATACAO.PLANO# (#CONTRATACAO.MODALIDADE#), valor de #CONTRATACAO.PARCELA_VALOR# com vencimento todo dia #CONTRATACAO.DIA_VENCIMENTO#.</p>${ACEITE_HTML}<p>Gerado em #DATA.GERACAO#.</p>`,
  },
  {
    chave: 'ENTRADA_PARCELADO',
    nome: 'Contrato de Consultoria — Entrada + Parcelamento',
    descricao: 'Para contratos fechados com valor de entrada e parcelas fixas.',
    modalidadeSugerida: 'PARCELADO_FIXO',
    html: `<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS — ENTRADA E PARCELAMENTO</h1><p><strong>Contratada:</strong> #CONSULTORIA.NOME#</p><p><strong>Contratante:</strong> #ALUNO.NOME#, CPF #ALUNO.CPF#.</p><p><strong>Plano:</strong> #CONTRATACAO.PLANO# — valor total #CONTRATACAO.VALOR_TOTAL#, entrada de #CONTRATACAO.ENTRADA_VALOR# em #CONTRATACAO.ENTRADA_DATA# e parcelas: #CONTRATACAO.PARCELAS#.</p>${ACEITE_HTML}<p>Gerado em #DATA.GERACAO#.</p>`,
  },
  {
    chave: 'AVISTA',
    nome: 'Contrato de Consultoria — Valor Total à Vista',
    descricao: 'Para planos em parcela única ou pagamento integral à vista.',
    modalidadeSugerida: 'AVISTA',
    html: `<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS — PAGAMENTO À VISTA</h1><p><strong>Contratada:</strong> #CONSULTORIA.NOME#</p><p><strong>Contratante:</strong> #ALUNO.NOME#, CPF #ALUNO.CPF#.</p><p><strong>Plano:</strong> #CONTRATACAO.PLANO# — valor total #CONTRATACAO.VALOR_TOTAL#, vigência de #CONTRATACAO.VIGENCIA_INICIO# até #CONTRATACAO.VIGENCIA_FIM#.</p>${ACEITE_HTML}<p>Gerado em #DATA.GERACAO#.</p>`,
  },
];

const EXEMPLOS: Record<string, string> = {
  '#ALUNO.NOME#': 'Maria Exemplo da Silva',
  '#ALUNO.CPF#': '123.456.789-00',
  '#ALUNO.ENDERECO#': 'Rua Exemplo, 100 — Centro, São Paulo/SP',
  '#ALUNO.EMAIL#': 'maria@exemplo.com',
  '#ALUNO.TELEFONE#': '(11) 99999-0000',
  '#RESPONSAVEL.NOME#': 'João Exemplo da Silva',
  '#RESPONSAVEL.CPF#': '987.654.321-00',
  '#CONTRATACAO.PLANO#': 'Consultoria Trimestral',
  '#CONTRATACAO.MODALIDADE#': 'Recorrente mensal',
  '#CONTRATACAO.VALOR_TOTAL#': 'R$ 900,00',
  '#CONTRATACAO.ENTRADA_VALOR#': 'R$ 300,00',
  '#CONTRATACAO.ENTRADA_DATA#': '10/12/2026',
  '#CONTRATACAO.PARCELAS#': '2x de R$ 300,00',
  '#CONTRATACAO.PARCELA_VALOR#': 'R$ 300,00',
  '#CONTRATACAO.DIA_VENCIMENTO#': '10',
  '#CONTRATACAO.VIGENCIA_INICIO#': '10/12/2026',
  '#CONTRATACAO.VIGENCIA_FIM#': '10/03/2027',
  '#DATA.GERACAO#': '08/12/2026',
};

export function renderizarPreviaContratoDeExemplo(htmlOuTexto: string, consultoriaNome?: string | null): string {
  const mapa: Record<string, string> = {
    ...EXEMPLOS,
    '#CONSULTORIA.NOME#': consultoriaNome?.trim() || 'Consultoria Exemplo',
  };
  return htmlOuTexto.replace(/#[A-Z_]+\.[A-Z_]+#/g, (tag) => mapa[tag] ?? tag);
}
