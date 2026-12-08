import { renderizarTags, type TagLayout } from './tagsDeLayout';

export type ModalidadeSugeridaContrato = 'RECORRENTE' | 'PARCELADO_FIXO' | 'SALDO_ABERTO' | 'AVISTA';

export const ROTULO_MODALIDADE_CONTRATO: Readonly<Record<ModalidadeSugeridaContrato, string>> = {
  RECORRENTE: 'Recorrente (mensalidade)',
  PARCELADO_FIXO: 'Entrada + Parcelado fixo',
  SALDO_ABERTO: 'Saldo aberto',
  AVISTA: 'Valor total à vista',
};

export const TAGS_DE_CONTRATO: readonly TagLayout[] = [
  // Aluno
  { codigo: '#ALUNO.NOME#', descricao: 'Nome completo do aluno', grupo: 'Aluno' },
  { codigo: '#ALUNO.CPF#', descricao: 'CPF do aluno', grupo: 'Aluno' },
  { codigo: '#ALUNO.ENDERECO#', descricao: 'Endereço completo do aluno', grupo: 'Aluno' },
  { codigo: '#ALUNO.EMAIL#', descricao: 'E-mail cadastrado do aluno', grupo: 'Aluno' },
  { codigo: '#ALUNO.TELEFONE#', descricao: 'Telefone de contato do aluno', grupo: 'Aluno' },
  // Responsável
  { codigo: '#RESPONSAVEL.NOME#', descricao: 'Nome completo do responsável legal (quando houver)', grupo: 'Responsável' },
  { codigo: '#RESPONSAVEL.CPF#', descricao: 'CPF do responsável legal (quando houver)', grupo: 'Responsável' },
  // Contratação
  { codigo: '#CONTRATACAO.PLANO#', descricao: 'Nome do plano contratado', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.MODALIDADE#', descricao: 'Modalidade financeira da contratação', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.VALOR_TOTAL#', descricao: 'Valor total do contrato', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.ENTRADA_VALOR#', descricao: 'Valor da entrada (quando aplicável)', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.ENTRADA_DATA#', descricao: 'Data de vencimento/pagamento da entrada', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.PARCELAS#', descricao: 'Quantidade de parcelas', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.PARCELA_VALOR#', descricao: 'Valor de cada parcela ou mensalidade', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.DIA_VENCIMENTO#', descricao: 'Dia de vencimento mensal', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.VIGENCIA_INICIO#', descricao: 'Data de início da vigência', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.VIGENCIA_FIM#', descricao: 'Data de término da vigência', grupo: 'Contratação' },
  // Consultoria e data
  { codigo: '#CONSULTORIA.NOME#', descricao: 'Nome da consultoria contratada', grupo: 'Consultoria e data' },
  { codigo: '#DATA.GERACAO#', descricao: 'Data de emissão do contrato', grupo: 'Consultoria e data' },
];

export interface ModeloDeContratoPronto {
  chave: 'RECORRENTE' | 'ENTRADA_PARCELADO' | 'AVISTA';
  nome: string;
  descricao: string;
  modalidadeSugerida: ModalidadeSugeridaContrato;
  html: string;
}

const CLAUSULA_ACEITE_ELETRONICO = `
<h2>Cláusula de Assinatura e Validade Eletrônica</h2>
<p>As partes reconhecem expressamente a validade, integridade e eficácia jurídica do aceite eletrônico realizado na plataforma, nos termos do <strong>art. 10, § 2º, da Medida Provisória nº 2.200-2/2001</strong> e da <strong>Lei nº 14.063/2020</strong>, dispensando assinatura física ou reconhecimento de firma.</p>
<p>O registro eletrônico do aceite preserva data, hora, identificação do signatário e impressão criptográfica (SHA-256) do documento integral.</p>
<p><strong>Data de emissão:</strong> #DATA.GERACAO#.</p>
<blockquote><p><strong>Nota importante:</strong> este modelo é uma referência inicial editável. Recomenda-se revisão jurídica por profissional habilitado antes do uso em produção para adequação às particularidades da sua consultoria.</p></blockquote>
`.trim();

export const MODELOS_DE_CONTRATO_PRONTOS: readonly ModeloDeContratoPronto[] = [
  {
    chave: 'RECORRENTE',
    nome: 'Plano Recorrente (Mensalidade)',
    descricao: 'Para acompanhamento contínuo com cobrança mensal recorrente e renovação periódica.',
    modalidadeSugerida: 'RECORRENTE',
    html: `
<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE CONSULTORIA — PLANO RECORRENTE</h1>
<h2>1. Identificação das Partes</h2>
<p><strong>CONTRATADA:</strong> #CONSULTORIA.NOME#, doravante denominada simplesmente CONSULTORIA.</p>
<p><strong>CONTRATANTE (ALUNO):</strong> #ALUNO.NOME#, inscrito(a) no CPF sob nº #ALUNO.CPF#, residente em #ALUNO.ENDERECO#, e-mail #ALUNO.EMAIL# e telefone #ALUNO.TELEFONE#.</p>
<p><strong>RESPONSÁVEL LEGAL (quando aplicável):</strong> #RESPONSAVEL.NOME#, CPF nº #RESPONSAVEL.CPF#.</p>
<h2>2. Objeto do Contrato</h2>
<p>O presente contrato tem por objeto a prestação de serviços de consultoria e acompanhamento individualizado vinculados ao plano <strong>#CONTRATACAO.PLANO#</strong>, com acesso ao aplicativo para visualização do planejamento e registro de execução.</p>
<h2>3. Condições Financeiras — Modalidade Recorrente</h2>
<ol>
  <li><strong>Modalidade:</strong> #CONTRATACAO.MODALIDADE#.</li>
  <li><strong>Valor mensal:</strong> #CONTRATACAO.PARCELA_VALOR#, com vencimento todo dia <strong>#CONTRATACAO.DIA_VENCIMENTO#</strong> de cada mês.</li>
  <li><strong>Vigência inicial:</strong> de #CONTRATACAO.VIGENCIA_INICIO# até #CONTRATACAO.VIGENCIA_FIM#, podendo ser renovada ou cancelada mediante aviso prévio entre as partes.</li>
  <li>O atraso no pagamento poderá suspender temporariamente o acesso às atualizações do acompanhamento até a regularização financeira.</li>
</ol>
<h2>4. Obrigações e Cancelamento</h2>
<ol>
  <li>A CONSULTORIA compromete-se a disponibilizar e atualizar o planejamento conforme a periodicidade acordada no plano.</li>
  <li>O CONTRATANTE declara estar apto à prática de atividades físicas e compromete-se a informar prontamente qualquer restrição médica ou alteração relevante.</li>
  <li>O cancelamento da recorrência interrompe cobranças futuras a partir do ciclo seguinte, sem prejuízo de parcelas já vencidas.</li>
</ol>
${CLAUSULA_ACEITE_ELETRONICO}
`.trim(),
  },
  {
    chave: 'ENTRADA_PARCELADO',
    nome: 'Entrada + Parcelamento Fixo',
    descricao: 'Para pacotes fechados (trimestral, semestral ou anual) com valor de entrada e parcelas fixas.',
    modalidadeSugerida: 'PARCELADO_FIXO',
    html: `
<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE CONSULTORIA — ENTRADA E PARCELAMENTO</h1>
<h2>1. Identificação das Partes</h2>
<p><strong>CONTRATADA:</strong> #CONSULTORIA.NOME#, doravante denominada simplesmente CONSULTORIA.</p>
<p><strong>CONTRATANTE (ALUNO):</strong> #ALUNO.NOME#, inscrito(a) no CPF sob nº #ALUNO.CPF#, residente em #ALUNO.ENDERECO#, e-mail #ALUNO.EMAIL# e telefone #ALUNO.TELEFONE#.</p>
<p><strong>RESPONSÁVEL LEGAL (quando aplicável):</strong> #RESPONSAVEL.NOME#, CPF nº #RESPONSAVEL.CPF#.</p>
<h2>2. Objeto e Vigência</h2>
<p>A CONSULTORIA prestará serviços de acompanhamento referentes ao plano <strong>#CONTRATACAO.PLANO#</strong> durante o período de <strong>#CONTRATACAO.VIGENCIA_INICIO#</strong> a <strong>#CONTRATACAO.VIGENCIA_FIM#</strong>.</p>
<h2>3. Condições Financeiras — Entrada e Parcelas</h2>
<ol>
  <li><strong>Modalidade:</strong> #CONTRATACAO.MODALIDADE#.</li>
  <li><strong>Valor total contratado:</strong> #CONTRATACAO.VALOR_TOTAL#.</li>
  <li><strong>Entrada:</strong> #CONTRATACAO.ENTRADA_VALOR#, com vencimento em #CONTRATACAO.ENTRADA_DATA#.</li>
  <li><strong>Saldo parcelado:</strong> #CONTRATACAO.PARCELAS# parcela(s) fixa(s) no valor de #CONTRATACAO.PARCELA_VALOR# cada, com vencimento no dia <strong>#CONTRATACAO.DIA_VENCIMENTO#</strong> de cada mês subsequente.</li>
</ol>
<h2>4. Rescisão e Disposições Gerais</h2>
<ol>
  <li>O CONTRATANTE declara ter ciência do período fechado contratado e das datas de vencimento das parcelas acordadas.</li>
  <li>Em caso de desistência antecipada, aplicam-se as condições de acerto proporcional aos meses usufruídos e eventuais encargos previstos na legislação vigente.</li>
  <li>Os materiais e planejamentos fornecidos são de uso pessoal e intransferível do CONTRATANTE.</li>
</ol>
${CLAUSULA_ACEITE_ELETRONICO}
`.trim(),
  },
  {
    chave: 'AVISTA',
    nome: 'Valor Total à Vista',
    descricao: 'Para pacotes pagos em parcela única à vista com vigência definida.',
    modalidadeSugerida: 'AVISTA',
    html: `
<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE CONSULTORIA — PAGAMENTO À VISTA</h1>
<h2>1. Identificação das Partes</h2>
<p><strong>CONTRATADA:</strong> #CONSULTORIA.NOME#, doravante denominada simplesmente CONSULTORIA.</p>
<p><strong>CONTRATANTE (ALUNO):</strong> #ALUNO.NOME#, inscrito(a) no CPF sob nº #ALUNO.CPF#, residente em #ALUNO.ENDERECO#, e-mail #ALUNO.EMAIL# e telefone #ALUNO.TELEFONE#.</p>
<p><strong>RESPONSÁVEL LEGAL (quando aplicável):</strong> #RESPONSAVEL.NOME#, CPF nº #RESPONSAVEL.CPF#.</p>
<h2>2. Objeto e Vigência</h2>
<p>A CONSULTORIA prestará serviços de consultoria e acompanhamento vinculados ao plano <strong>#CONTRATACAO.PLANO#</strong>, vigente de <strong>#CONTRATACAO.VIGENCIA_INICIO#</strong> até <strong>#CONTRATACAO.VIGENCIA_FIM#</strong>.</p>
<h2>3. Condições Financeiras — Pagamento Único</h2>
<ol>
  <li><strong>Modalidade:</strong> #CONTRATACAO.MODALIDADE#.</li>
  <li><strong>Valor total à vista:</strong> #CONTRATACAO.VALOR_TOTAL#, quitado em pagamento único conforme data acordada (#CONTRATACAO.ENTRADA_DATA#).</li>
  <li>Após a quitação integral, não haverá cobranças adicionais durante a vigência estipulada neste instrumento.</li>
</ol>
<h2>4. Responsabilidades</h2>
<ol>
  <li>A CONSULTORIA disponibilizará o planejamento e acompanhamento pelo aplicativo durante toda a vigência contratada.</li>
  <li>O CONTRATANTE compromete-se a fornecer informações verdadeiras na anamnese e respeitar orientações médicas vigentes.</li>
</ol>
${CLAUSULA_ACEITE_ELETRONICO}
`.trim(),
  },
];

function valoresDeExemploContrato(consultoriaNome?: string | null): Record<string, string> {
  return {
    '#ALUNO.NOME#': 'Mariana Silva',
    '#ALUNO.CPF#': '000.000.000-00',
    '#ALUNO.ENDERECO#': 'Rua das Flores, 120 — Centro, Curitiba/PR — CEP 80000-000',
    '#ALUNO.EMAIL#': 'mariana.silva@exemplo.com',
    '#ALUNO.TELEFONE#': '(41) 99999-0000',
    '#RESPONSAVEL.NOME#': 'Carlos Silva',
    '#RESPONSAVEL.CPF#': '111.111.111-11',
    '#CONTRATACAO.PLANO#': 'Acompanhamento Trimestral',
    '#CONTRATACAO.MODALIDADE#': 'Entrada + Parcelado fixo',
    '#CONTRATACAO.VALOR_TOTAL#': 'R$ 1.200,00',
    '#CONTRATACAO.ENTRADA_VALOR#': 'R$ 300,00',
    '#CONTRATACAO.ENTRADA_DATA#': '10/12/2026',
    '#CONTRATACAO.PARCELAS#': '3',
    '#CONTRATACAO.PARCELA_VALOR#': 'R$ 300,00',
    '#CONTRATACAO.DIA_VENCIMENTO#': '10',
    '#CONTRATACAO.VIGENCIA_INICIO#': '10/12/2026',
    '#CONTRATACAO.VIGENCIA_FIM#': '10/03/2027',
    '#CONSULTORIA.NOME#': consultoriaNome?.trim() || 'Consultoria Exemplo',
    '#DATA.GERACAO#': '08/12/2026',
  };
}

export function renderizarPreviaContratoDeExemplo(
  htmlOuTexto: string,
  consultoriaNome?: string | null,
): string {
  if (!htmlOuTexto) return '';
  const pareceHtml = /<\/?[a-z][a-z0-9]*\b[^>]*>/i.test(htmlOuTexto);
  return renderizarTags(htmlOuTexto, valoresDeExemploContrato(consultoriaNome), pareceHtml);
}
