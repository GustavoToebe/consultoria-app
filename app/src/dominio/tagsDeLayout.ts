/**
 * Motor compartilhado de `#TAGS#` para Layouts de Comunicação (WhatsApp, WhatsApp Oficial, E-mail e Impressão).
 *
 * LGPD: este catálogo expõe somente dados operacionais e de identificação básica.
 * Nunca inclui peso, dieta, CPF, endereço, objetivo clínico ou idade/ano de nascimento.
 */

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

/**
 * Espelho do `CatalogoDeTags.java` (códigos e tipos; a descrição é a da tela). Paridade em `tagsDeLayoutParidade.test.ts`.
 * Tipo com tela de envio (aniversário, interessado, boas-vindas, anamnese, satisfação) oferece só o que a tela preenche; os sem
 * tela ficam com o catálogo largo (`TAGS_SEM_TELA_DE_ENVIO`).
 */
const TAGS_UNIVERSAIS: readonly TagLayout[] = [
  { codigo: '#CONSULTORIA.NOME#', descricao: 'Nome da consultoria', grupo: 'Consultoria' },
  { codigo: '#PESSOA.NOME#', descricao: 'Nome completo da pessoa', grupo: 'Pessoa' },
  { codigo: '#PESSOA.PRIMEIRO_NOME#', descricao: 'Primeiro nome da pessoa', grupo: 'Pessoa' },
];

const PESSOA_EMAIL: TagLayout = { codigo: '#PESSOA.EMAIL#', descricao: 'E-mail cadastrado da pessoa', grupo: 'Pessoa' };
const LINK_APP: TagLayout = { codigo: '#LINK.APP#', descricao: 'Link para entrar no aplicativo', grupo: 'Links e plano' };
const TAGS_SEM_TELA_DE_ENVIO: readonly TagLayout[] = [
  { codigo: '#CONSULTORIA.TELEFONE#', descricao: 'Telefone de contato da consultoria', grupo: 'Consultoria' },
  { codigo: '#CONSULTORIA.EMAIL#', descricao: 'E-mail de contato da consultoria', grupo: 'Consultoria' },
  { codigo: '#DATA.HOJE#', descricao: 'Data de hoje (DD/MM/AAAA)', grupo: 'Consultoria' },
  PESSOA_EMAIL,
  LINK_APP,
  { codigo: '#LINK.VITRINE#', descricao: 'Link público da vitrine de planos', grupo: 'Links e plano' },
  { codigo: '#PLANO.NOME#', descricao: 'Nome do plano contratado', grupo: 'Links e plano' },
];

const DIA_MES: TagLayout = { codigo: '#ANIVERSARIO.DIA_MES#', descricao: 'Dia e mês do aniversário (sem ano)', grupo: 'Aniversário' };
const LINK_ANAMNESE: TagLayout = { codigo: '#LINK.ANAMNESE#', descricao: 'Link para responder a anamnese', grupo: 'Anamnese' };
const QUESTIONARIO_NOME: TagLayout = { codigo: '#QUESTIONARIO.NOME#', descricao: 'Nome do questionário de anamnese', grupo: 'Anamnese' };
const LINK_CONTA_ALUNO: TagLayout = { codigo: '#LINK.CONTA_ALUNO#', descricao: 'Link para a área financeira do aluno', grupo: 'Cobrança' };
const COMPROMISSO_DATA: TagLayout = { codigo: '#COMPROMISSO.DATA#', descricao: 'Data e horário do compromisso', grupo: 'Agenda' };
const DIAS_SEM_TREINO: TagLayout = { codigo: '#ALUNO.DIAS_SEM_TREINO#', descricao: 'Dias desde o último treino registrado', grupo: 'Reengajamento' };
const TAGS_DO_CONTRATO: readonly TagLayout[] = [
  { codigo: '#CONTRATO.TITULO#', descricao: 'Título do contrato', grupo: 'Contrato' },
  { codigo: '#CONTRATO.PRAZO#', descricao: 'Data limite para assinatura do contrato', grupo: 'Contrato' },
  { codigo: '#LINK.CONTRATO#', descricao: 'Link para leitura e assinatura do contrato', grupo: 'Contrato' },
];
const TAGS_DA_COBRANCA: readonly TagLayout[] = [
  { codigo: '#COBRANCA.DESCRICAO#', descricao: 'Descrição da cobrança', grupo: 'Cobrança' },
  { codigo: '#COBRANCA.VALOR#', descricao: 'Valor da cobrança', grupo: 'Cobrança' },
  { codigo: '#COBRANCA.VENCIMENTO#', descricao: 'Data de vencimento da cobrança', grupo: 'Cobrança' },
  { codigo: '#COBRANCA.EM_ABERTO#', descricao: 'Resumo das cobranças em aberto', grupo: 'Cobrança' },
  { codigo: '#COBRANCA.DIAS_ATRASO#', descricao: 'Quantidade de dias em atraso', grupo: 'Cobrança' },
];

const TAGS_ESPECIFICAS: Readonly<Record<TipoLayout, readonly TagLayout[]>> = {
  ANIVERSARIO: [DIA_MES],
  INTERESSADO: [
    { codigo: '#PROPOSTA.PLANO#', descricao: 'Nome do plano ou proposta escolhida', grupo: 'Proposta' },
    { codigo: '#PROPOSTA.VALOR#', descricao: 'Valor da proposta formatado em reais', grupo: 'Proposta' },
  ],
  BOAS_VINDAS_ACESSO: [PESSOA_EMAIL, LINK_APP, LINK_ANAMNESE],
  ANAMNESE: [LINK_ANAMNESE],
  CONTRATO: [...TAGS_SEM_TELA_DE_ENVIO, ...TAGS_DO_CONTRATO],
  COBRANCA: [...TAGS_SEM_TELA_DE_ENVIO, ...TAGS_DA_COBRANCA, LINK_CONTA_ALUNO],
  INADIMPLENCIA: [...TAGS_SEM_TELA_DE_ENVIO, ...TAGS_DA_COBRANCA, LINK_CONTA_ALUNO],
  AGENDA: [...TAGS_SEM_TELA_DE_ENVIO, COMPROMISSO_DATA],
  REENGAJAMENTO: [...TAGS_SEM_TELA_DE_ENVIO, DIAS_SEM_TREINO],
  SATISFACAO: [],
  ALUNO_GERAL: [...TAGS_SEM_TELA_DE_ENVIO, DIA_MES, LINK_ANAMNESE, QUESTIONARIO_NOME, ...TAGS_DO_CONTRATO, ...TAGS_DA_COBRANCA, LINK_CONTA_ALUNO, COMPROMISSO_DATA, DIAS_SEM_TREINO],
};

/** Uma `#TAG#`: a validação (`tagsDesconhecidas`) e o destaque do editor (`destaqueDeTags`) usam este, para o âmbar ser o que a validação recusa. */
export const PADRAO_TAG = /#[A-Z0-9_]+(?:\.[A-Z0-9_]+)*#/g;

export function tagsDoTipoLayout(tipo: TipoLayout): readonly TagLayout[] {
  return [...TAGS_UNIVERSAIS, ...(TAGS_ESPECIFICAS[tipo] ?? [])];
}

function escaparTextoHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderizarTags(
  conteudo: string,
  valores?: Readonly<Record<string, string | null | undefined>>,
  escaparHtml = false,
): string {
  if (!conteudo || !valores) return conteudo;
  return conteudo.replace(PADRAO_TAG, (codigo) => {
    if (!Object.prototype.hasOwnProperty.call(valores, codigo)) return codigo;
    const bruto = valores[codigo] ?? '';
    return escaparHtml ? escaparTextoHtml(bruto) : bruto;
  });
}

function valoresDeExemplo(consultoriaNome?: string | null): Record<string, string> {
  const nomeConsultoria = consultoriaNome?.trim() || 'Consultoria Exemplo';
  return {
    '#CONSULTORIA.NOME#': nomeConsultoria,
    '#CONSULTORIA.TELEFONE#': '(41) 99999-0000',
    '#CONSULTORIA.EMAIL#': 'contato@consultoriaexemplo.com.br',
    '#DATA.HOJE#': '08/12/2026',
    '#PESSOA.NOME#': 'Mariana Silva',
    '#PESSOA.PRIMEIRO_NOME#': 'Mariana',
    '#PESSOA.EMAIL#': 'mariana.silva@exemplo.com',
    '#ANIVERSARIO.DIA_MES#': '08/12',
    '#PROPOSTA.PLANO#': 'Plano Trimestral',
    '#PROPOSTA.VALOR#': 'R$ 450,00',
    '#LINK.VITRINE#': 'https://overtraining.app/vitrine/consultoria-exemplo',
    '#LINK.APP#': 'https://overtraining.app/entrar',
    '#LINK.ANAMNESE#': 'https://overtraining.app/anamnese/exemplo',
    '#QUESTIONARIO.NOME#': 'Anamnese Inicial',
    '#CONTRATO.TITULO#': 'Contrato de Acompanhamento Trimestral',
    '#CONTRATO.PRAZO#': '15/12/2026',
    '#LINK.CONTRATO#': 'https://overtraining.app/contrato/exemplo',
    '#COBRANCA.DESCRICAO#': 'Mensalidade Dezembro/2026',
    '#COBRANCA.VALOR#': 'R$ 290,00',
    '#COBRANCA.VENCIMENTO#': '10/12/2026',
    '#COBRANCA.EM_ABERTO#': '1 parcela em aberto (R$ 290,00)',
    '#COBRANCA.DIAS_ATRASO#': '5',
    '#LINK.CONTA_ALUNO#': 'https://overtraining.app/aluno/conta',
    '#COMPROMISSO.DATA#': '12/12/2026 às 10:00',
    '#ALUNO.DIAS_SEM_TREINO#': '7',
    '#PLANO.NOME#': 'Ciclo Hipertrofia — Base',
  };
}

/**
 * Remove linhas que continham tags e ficaram sem nenhum valor preenchido nas tags daquela linha.
 * Útil para mensagens de WhatsApp quando algum campo opcional vem vazio.
 */
function limparLinhasComTagsVazias(
  conteudoOriginal: string,
  valores: Readonly<Record<string, string | null | undefined>>,
): string {
  const linhasOriginais = conteudoOriginal.replace(/\r\n?/g, '\n').split('\n');
  const resultado: string[] = [];
  for (const linha of linhasOriginais) {
    const tagsNaLinha = linha.match(PADRAO_TAG);
    if (tagsNaLinha && tagsNaLinha.length > 0) {
      const todasVazias = tagsNaLinha.every((tag) => {
        if (!Object.prototype.hasOwnProperty.call(valores, tag)) return false;
        return !(valores[tag] ?? '').trim();
      });
      if (todasVazias) continue;
    }
    resultado.push(renderizarTags(linha, valores, false));
  }
  return resultado.join('\n').replace(/\n{3,}/g, '\n\n');
}

export function renderizarPreviaDeExemplo(
  conteudo: string,
  tipoEnvio: TipoEnvio,
  consultoriaNome?: string | null,
): string {
  if (!conteudo) return '';
  const valores = valoresDeExemplo(consultoriaNome);
  if (tipoEnvio === 'WHATSAPP' || tipoEnvio === 'WHATSAPP_OFICIAL') {
    return limparLinhasComTagsVazias(conteudo, valores);
  }
  return renderizarTags(conteudo, valores, true);
}

export function renderizarTemplateMetaComTags(
  corpoTemplate: string,
  variaveisTags: readonly string[],
): string {
  if (!corpoTemplate) return '';
  return corpoTemplate.replace(/\{\{(\d+)\}\}/g, (match, indiceTexto: string) => {
    const indice = Number.parseInt(indiceTexto, 10);
    if (!Number.isFinite(indice) || indice < 1) return match;
    const tag = variaveisTags[indice - 1]?.trim();
    return tag ? tag : match;
  });
}

export function contarVariaveisTemplateMeta(corpoTemplate: string): number {
  if (!corpoTemplate) return 0;
  let maior = 0;
  const regex = /\{\{(\d+)\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(corpoTemplate)) !== null) {
    const n = Number.parseInt(m[1], 10);
    if (Number.isFinite(n) && n > maior) maior = n;
  }
  return maior;
}

export function tagsDesconhecidas(conteudo: string, permitidas: readonly TagLayout[]): string[] {
  if (!conteudo) return [];
  const conjunto = new Set(permitidas.map((t) => t.codigo));
  const desconhecidas: string[] = [];
  const vistas = new Set<string>();
  const encontradas = conteudo.match(PADRAO_TAG) ?? [];
  for (const codigo of encontradas) {
    if (!conjunto.has(codigo) && !vistas.has(codigo)) {
      vistas.add(codigo);
      desconhecidas.push(codigo);
    }
  }
  return desconhecidas;
}

/**
 * Converte formatação do WhatsApp (`*negrito*`, `_itálico_`, `~tachado~`, ```código``` e `\n`)
 * em HTML seguro (escapa HTML antes de aplicar as marcações).
 */
export function whatsappParaHtml(texto: string): string {
  if (!texto) return '';
  const normalizado = escaparTextoHtml(texto.replace(/\r\n?/g, '\n'));
  const blocosCodigo: string[] = [];
  const comPlaceholders = normalizado.replace(/```([\s\S]+?)```/g, (_, dentro: string) => {
    const idx = blocosCodigo.length;
    blocosCodigo.push(`<code>${dentro}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  const formatado = comPlaceholders
    .replace(/(^|[^\w*])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?=[^\w*]|$)/g, '$1<b>$2</b>')
    .replace(/(^|[^\w_])_([^\s_](?:[^_\n]*?[^\s_])?)_(?=[^\w_]|$)/g, '$1<i>$2</i>')
    .replace(/(^|[^\w~])~([^\s~](?:[^~\n]*?[^\s~])?)~(?=[^\w~]|$)/g, '$1<s>$2</s>')
    .replace(/\n/g, '<br>');

  return formatado.replace(/\u0000CODE(\d+)\u0000/g, (_, i: string) => blocosCodigo[Number(i)] ?? '');
}

function decodificarEntidadesBasicas(texto: string): string {
  return texto
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&');
}

/** Converte HTML simples de e-mail/documento para texto com marcação do WhatsApp. */
export function htmlParaWhatsapp(html: string): string {
  if (!html) return '';
  let texto = html
    .replace(/\r\n?/g, '\n')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<\/li>/gi, '')
    .replace(/<\/(p|div|h1|h2|h3|blockquote)>/gi, '\n\n')
    .replace(/<hr\s*\/?>/gi, '\n---\n')
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, dentro: string) => {
      const limpo = dentro.trim();
      return limpo ? `*${limpo}*` : '';
    })
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, dentro: string) => {
      const limpo = dentro.trim();
      return limpo ? `_${limpo}_` : '';
    })
    .replace(/<(s|del|strike)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, dentro: string) => {
      const limpo = dentro.trim();
      return limpo ? `~${limpo}~` : '';
    })
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, dentro: string) => {
      const limpo = dentro.trim();
      return limpo ? `\`\`\`${limpo}\`\`\`` : '';
    })
    .replace(/<[^>]+>/g, '');

  texto = decodificarEntidadesBasicas(texto)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return texto;
}

/** Converte texto com marcação do WhatsApp para HTML limpo de e-mail (`<p>`, `<strong>`, `<em>`, `<s>`, `<code>`). */
export function whatsappParaEmail(texto: string): string {
  if (!texto || !texto.trim()) return '';
  const paragrafos = texto.replace(/\r\n?/g, '\n').trim().split(/\n{2,}/);
  return paragrafos
    .map((p) => {
      const html = whatsappParaHtml(p.trim())
        .replace(/<b>/g, '<strong>')
        .replace(/<\/b>/g, '</strong>')
        .replace(/<i>/g, '<em>')
        .replace(/<\/i>/g, '</em>');
      return `<p>${html}</p>`;
    })
    .join('\n');
}

/**
 * Remove caracteres fora do Basic Multilingual Plane (codepoints > 0xFFFF, pares substitutos UTF-16 como `🎉`),
 * que corrompem em `` no redirecionamento do `wa.me`, colapsando espaços duplicados resultantes.
 */
export function removerEmojisForaDoBmp(texto: string): string {
  if (!texto) return '';
  return texto
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, '')
    .replace(/[\uFE0E\uFE0F\u200D]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,.;:!?])/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .trim();
}

/**
 * Monta link `https://wa.me/55...?text=...` com telefone brasileiro normalizado e texto limpo de emojis fora do BMP.
 * Retorna `null` se o telefone ou o texto final forem inválidos/vazios.
 */
export function montarLinkWaMe(
  telefone: string | null | undefined,
  texto: string | null | undefined,
): string | null {
  const digitos = (telefone ?? '').replace(/\D/g, '');
  if (!digitos) return null;
  let numero = digitos;
  if (digitos.length === 10 || digitos.length === 11) {
    numero = `55${digitos}`;
  } else if (digitos.length < 10 || digitos.length > 15) {
    return null;
  }
  // Tag de nome vazia deixa "Oi, !": a vírgula sem nada depois sai ("Oi!").
  const limpo = removerEmojisForaDoBmp(texto ?? '').replace(/,(?=[!?.])/g, '');
  if (!limpo) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(limpo)}`;
}
