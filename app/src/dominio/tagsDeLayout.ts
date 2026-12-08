// STUB TEMPORÁRIO (feat/app-layouts) — descartar no merge em favor de feat/app-ui-editors-pdf.

export type TipoLayout =
  | 'ANIVERSARIO'
  | 'INTERESSADO'
  | 'BOAS_VINDAS_ACESSO'
  | 'ANAMNESE'
  | 'CONTRATO'
  | 'COBRANCA'
  | 'INADIMPLENCIA'
  | 'AGENDA'
  | 'REENGAJAMENTO'
  | 'SATISFACAO'
  | 'ALUNO_GERAL';

export type TipoEnvio = 'WHATSAPP' | 'WHATSAPP_OFICIAL' | 'EMAIL' | 'IMPRESSAO';

export interface TagLayout {
  codigo: string;
  descricao: string;
  grupo?: string;
}

export const ROTULO_TIPO_LAYOUT: Readonly<Record<TipoLayout, string>> = {
  ANIVERSARIO: 'Aniversário',
  INTERESSADO: 'Interessados e proposta',
  BOAS_VINDAS_ACESSO: 'Boas-vindas e acesso',
  ANAMNESE: 'Anamnese',
  CONTRATO: 'Contratos',
  COBRANCA: 'Cobranças',
  INADIMPLENCIA: 'Inadimplência',
  AGENDA: 'Agenda e compromissos',
  REENGAJAMENTO: 'Reengajamento',
  SATISFACAO: 'Satisfação',
  ALUNO_GERAL: 'Alunos (geral)',
};

export const ROTULO_TIPO_ENVIO: Readonly<Record<TipoEnvio, string>> = {
  EMAIL: 'E-mail',
  WHATSAPP: 'WhatsApp',
  WHATSAPP_OFICIAL: 'WhatsApp Oficial',
  IMPRESSAO: 'Impressão',
};

const TAGS_UNIVERSAIS: readonly TagLayout[] = [
  { codigo: '#CONSULTORIA.NOME#', descricao: 'Nome da consultoria', grupo: 'Consultoria' },
  { codigo: '#CONSULTORIA.TELEFONE#', descricao: 'Telefone / WhatsApp da consultoria', grupo: 'Consultoria' },
  { codigo: '#CONSULTORIA.EMAIL#', descricao: 'E-mail da consultoria', grupo: 'Consultoria' },
  { codigo: '#DATA.HOJE#', descricao: 'Data de hoje (dd/mm/aaaa)', grupo: 'Data' },
  { codigo: '#PESSOA.NOME#', descricao: 'Nome completo da pessoa', grupo: 'Pessoa' },
  { codigo: '#PESSOA.PRIMEIRO_NOME#', descricao: 'Primeiro nome da pessoa', grupo: 'Pessoa' },
  { codigo: '#PESSOA.EMAIL#', descricao: 'E-mail da pessoa', grupo: 'Pessoa' },
];

const TAGS_POR_TIPO: Readonly<Record<TipoLayout, readonly TagLayout[]>> = {
  ANIVERSARIO: [{ codigo: '#ANIVERSARIO.DIA_MES#', descricao: 'Dia e mês do aniversário (dd/mm)', grupo: 'Aniversário' }],
  INTERESSADO: [
    { codigo: '#PROPOSTA.PLANO#', descricao: 'Nome do plano da proposta', grupo: 'Proposta' },
    { codigo: '#PROPOSTA.VALOR#', descricao: 'Valor combinado na proposta', grupo: 'Proposta' },
  ],
  BOAS_VINDAS_ACESSO: [
    { codigo: '#ACESSO.EMAIL#', descricao: 'E-mail de acesso ao app', grupo: 'Acesso' },
    { codigo: '#ACESSO.LINK_APP#', descricao: 'Link do aplicativo', grupo: 'Acesso' },
    { codigo: '#ANAMNESE.LINK#', descricao: 'Link da anamnese (quando enviada)', grupo: 'Anamnese' },
  ],
  ANAMNESE: [{ codigo: '#ANAMNESE.LINK#', descricao: 'Link único da anamnese', grupo: 'Anamnese' }],
  CONTRATO: [
    { codigo: '#CONTRATO.TITULO#', descricao: 'Título do contrato', grupo: 'Contrato' },
    { codigo: '#CONTRATO.LINK#', descricao: 'Link público do contrato', grupo: 'Contrato' },
    { codigo: '#CONTRATO.PRAZO#', descricao: 'Prazo para assinatura', grupo: 'Contrato' },
  ],
  COBRANCA: [
    { codigo: '#COBRANCA.VALOR#', descricao: 'Valor da cobrança', grupo: 'Cobrança' },
    { codigo: '#COBRANCA.VENCIMENTO#', descricao: 'Data de vencimento', grupo: 'Cobrança' },
    { codigo: '#COBRANCA.LINK#', descricao: 'Link de pagamento', grupo: 'Cobrança' },
  ],
  INADIMPLENCIA: [
    { codigo: '#COBRANCA.VALOR#', descricao: 'Valor em atraso', grupo: 'Cobrança' },
    { codigo: '#COBRANCA.VENCIMENTO#', descricao: 'Data de vencimento', grupo: 'Cobrança' },
    { codigo: '#COBRANCA.DIAS_ATRASO#', descricao: 'Dias de atraso', grupo: 'Cobrança' },
  ],
  AGENDA: [
    { codigo: '#AGENDA.DATA#', descricao: 'Data do compromisso', grupo: 'Agenda' },
    { codigo: '#AGENDA.HORA#', descricao: 'Horário do compromisso', grupo: 'Agenda' },
    { codigo: '#AGENDA.LOCAL#', descricao: 'Local do compromisso', grupo: 'Agenda' },
  ],
  REENGAJAMENTO: [{ codigo: '#TREINO.DIAS_SEM_REGISTRO#', descricao: 'Dias sem registrar treino', grupo: 'Treino' }],
  SATISFACAO: [{ codigo: '#SATISFACAO.NOTA#', descricao: 'Nota dada na pesquisa', grupo: 'Satisfação' }],
  ALUNO_GERAL: [],
};

export function tagsDoTipoLayout(tipo: TipoLayout): readonly TagLayout[] {
  return [...TAGS_UNIVERSAIS, ...(TAGS_POR_TIPO[tipo] ?? [])];
}

function escaparParaHtml(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderizarTags(
  conteudo: string,
  valores: Readonly<Record<string, string | null | undefined>> = {},
  escaparHtml = false,
): string {
  return conteudo.replace(/#[A-Z0-9_]+\.[A-Z0-9_]+#/g, (tag) => {
    const bruto = valores[tag];
    if (bruto === null || bruto === undefined) return '';
    return escaparHtml ? escaparParaHtml(bruto) : bruto;
  });
}

export function renderizarPreviaDeExemplo(
  conteudo: string,
  tipoEnvio: TipoEnvio,
  consultoriaNome?: string | null,
): string {
  const exemplo: Record<string, string> = {
    '#CONSULTORIA.NOME#': consultoriaNome?.trim() || 'Consultoria Exemplo',
    '#CONSULTORIA.TELEFONE#': '(11) 99999-0000',
    '#CONSULTORIA.EMAIL#': 'contato@consultoria.exemplo',
    '#DATA.HOJE#': '08/12/2026',
    '#PESSOA.NOME#': 'Ana Fictícia',
    '#PESSOA.PRIMEIRO_NOME#': 'Ana',
    '#PESSOA.EMAIL#': 'ana@exemplo.com',
    '#ANIVERSARIO.DIA_MES#': '08/12',
    '#PROPOSTA.PLANO#': 'Plano Trimestral',
    '#PROPOSTA.VALOR#': 'R$ 350,00',
    '#ACESSO.EMAIL#': 'ana@exemplo.com',
    '#ACESSO.LINK_APP#': 'https://overtraining.app',
    '#ANAMNESE.LINK#': 'https://overtraining.app/anamnese#exemplo',
    '#CONTRATO.TITULO#': 'Contrato de Acompanhamento',
    '#CONTRATO.LINK#': 'https://overtraining.app/contrato#exemplo',
    '#CONTRATO.PRAZO#': '15/12/2026',
    '#COBRANCA.VALOR#': 'R$ 350,00',
    '#COBRANCA.VENCIMENTO#': '15/12/2026',
    '#COBRANCA.LINK#': 'https://overtraining.app/pagar/exemplo',
    '#COBRANCA.DIAS_ATRASO#': '5',
    '#AGENDA.DATA#': '10/12/2026',
    '#AGENDA.HORA#': '14:30',
    '#AGENDA.LOCAL#': 'Academia Centro',
    '#TREINO.DIAS_SEM_REGISTRO#': '7',
    '#SATISFACAO.NOTA#': '9',
  };
  const escapar = tipoEnvio === 'EMAIL' || tipoEnvio === 'IMPRESSAO';
  return renderizarTags(conteudo, exemplo, escapar);
}

export function renderizarTemplateMetaComTags(corpoTemplate: string, variaveisTags: readonly string[]): string {
  return corpoTemplate.replace(/\{\{(\d+)\}\}/g, (match, indice) => {
    const pos = Number(indice) - 1;
    const tag = variaveisTags[pos]?.trim();
    return tag || match;
  });
}

export function contarVariaveisTemplateMeta(corpoTemplate: string): number {
  let maior = 0;
  for (const m of corpoTemplate.matchAll(/\{\{(\d+)\}\}/g)) {
    const n = Number(m[1]);
    if (n > maior) maior = n;
  }
  return maior;
}

export function tagsDesconhecidas(conteudo: string, permitidas: readonly TagLayout[]): string[] {
  const conjunto = new Set(permitidas.map((t) => t.codigo));
  const encontradas = new Set<string>();
  for (const m of conteudo.matchAll(/#[A-Z0-9_]+\.[A-Z0-9_]+#/g)) {
    if (!conjunto.has(m[0])) encontradas.add(m[0]);
  }
  return [...encontradas];
}

export function whatsappParaHtml(texto: string): string {
  return escaparParaHtml(texto)
    .replace(/```([^`]+)```/g, '<code>$1</code>')
    .replace(/\*([^*]+)\*/g, '<b>$1</b>')
    .replace(/_([^_]+)_/g, '<i>$1</i>')
    .replace(/~([^~]+)~/g, '<s>$1</s>')
    .replace(/\n/g, '<br>');
}

export function htmlParaWhatsapp(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n')
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '_$2_')
    .replace(/<(s|strike|del)[^>]*>([\s\S]*?)<\/\1>/gi, '~$2~')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function whatsappParaEmail(texto: string): string {
  return texto
    .split(/\n{2,}/)
    .map((p) => `<p>${whatsappParaHtml(p)}</p>`)
    .join('');
}

export function removerEmojisForaDoBmp(texto: string): string {
  return texto
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ ([!?,.;:])/g, '$1')
    .trim();
}

export function montarLinkWaMe(telefone: string | null | undefined, texto: string | null | undefined): string | null {
  if (!telefone || !texto) return null;
  let d = telefone.replace(/\D/g, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  const limpo = removerEmojisForaDoBmp(texto);
  if (!limpo) return null;
  return `https://wa.me/55${d}?text=${encodeURIComponent(limpo)}`;
}
