import type { ContratacaoResponse } from '../api/financeiroTipos';
import { LIMITES_DO_CONTRATO, type FaltaDoContrato, type ModeloDeContrato, type SignatarioDoContrato, type SituacaoDoContrato } from '../api/contratos';
import { esc } from '../pdf/html';
import type { TipoSelo } from '../ui/Selo';
import { dataEmBrasilia } from './agendaPresencial';
import { centavosParaTela, dataCurta, dataParaTela } from './formatos';
import { rotuloDaPeriodicidade } from './financeiro';
import { primeiroNome } from './inscricoes';
import type { ModalidadeSugeridaContrato } from './modelosDeContratoProntos';
import { textoFormatado } from './textoFormatado';

/**
 * Contrato digital no app (`docs/planos/contrato-digital-telas.md`): regras puras das telas e do comprovante. Os campos do
 * modelo são uma lista FECHADA da API (`CamposDoContrato.java`; o teste de paridade confere). O app nunca calcula o código de
 * verificação (`sha256`): mostra e imprime o que a API devolveu.
 */

export type GrupoDoCampo = 'Aluno' | 'Responsável' | 'Contratação' | 'Outros';

export interface CampoDoContrato {
  codigo: string;
  rotulo: string;
  grupo: GrupoDoCampo;
}

/** Os 19 campos oficiais `#CONTEXTO.CAMPO#`, na ordem dos grupos. */
export const CAMPOS_DO_CONTRATO: readonly CampoDoContrato[] = [
  { codigo: '#ALUNO.NOME#', rotulo: 'Nome do aluno', grupo: 'Aluno' },
  { codigo: '#ALUNO.CPF#', rotulo: 'CPF do aluno', grupo: 'Aluno' },
  { codigo: '#ALUNO.ENDERECO#', rotulo: 'Endereço do aluno', grupo: 'Aluno' },
  { codigo: '#ALUNO.EMAIL#', rotulo: 'E-mail do aluno', grupo: 'Aluno' },
  { codigo: '#ALUNO.TELEFONE#', rotulo: 'Telefone do aluno', grupo: 'Aluno' },
  { codigo: '#RESPONSAVEL.NOME#', rotulo: 'Nome do responsável', grupo: 'Responsável' },
  { codigo: '#RESPONSAVEL.CPF#', rotulo: 'CPF do responsável', grupo: 'Responsável' },
  { codigo: '#CONTRATACAO.PLANO#', rotulo: 'Plano', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.MODALIDADE#', rotulo: 'Modalidade', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.VALOR_TOTAL#', rotulo: 'Valor total', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.ENTRADA_VALOR#', rotulo: 'Valor da entrada', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.ENTRADA_DATA#', rotulo: 'Data da entrada', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.PARCELAS#', rotulo: 'Parcelas', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.PARCELA_VALOR#', rotulo: 'Valor da parcela', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.DIA_VENCIMENTO#', rotulo: 'Dia de vencimento', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.VIGENCIA_INICIO#', rotulo: 'Início da vigência', grupo: 'Contratação' },
  { codigo: '#CONTRATACAO.VIGENCIA_FIM#', rotulo: 'Fim da vigência', grupo: 'Contratação' },
  { codigo: '#CONSULTORIA.NOME#', rotulo: 'Consultoria', grupo: 'Outros' },
  { codigo: '#DATA.GERACAO#', rotulo: 'Data de geração', grupo: 'Outros' },
];

export const GRUPOS_DOS_CAMPOS: readonly GrupoDoCampo[] = ['Aluno', 'Responsável', 'Contratação', 'Outros'];

/** Padrão oficial das tags `#CONTEXTO.CAMPO#`. */
export const PADRAO_DA_TAG = /#([A-Z_]+\.[A-Z_]+)#/g;
/** Padrão legado `{codigo}`, aceito pela API como alias para os 12 campos antigos. */
export const PADRAO_DO_CAMPO = /\{([A-Za-z0-9_]+)\}/g;

const CODIGOS = new Set(CAMPOS_DO_CONTRATO.map((c) => c.codigo));
const ALIASES_LEGADOS = new Set([
  'aluno_nome', 'aluno_cpf', 'aluno_endereco',
  'responsavel_nome', 'responsavel_cpf',
  'plano', 'valor_total', 'parcelas', 'vigencia_inicio', 'vigencia_fim',
  'consultoria', 'data',
]);

/** Os códigos (`#TAG#` ou `{legado}`) que o texto usa e a lista não tem, sem repetir, na ordem em que aparecem. */
export function camposDesconhecidos(texto: string): string[] {
  const lista: string[] = [];
  const combinados = /#([A-Z_]+\.[A-Z_]+)#|\{([A-Za-z0-9_]+)\}/g;
  for (const m of texto.matchAll(combinados)) {
    if (m[1]) {
      const tag = `#${m[1]}#`;
      if (!CODIGOS.has(tag) && !lista.includes(tag)) lista.push(tag);
    } else if (m[2]) {
      if (!ALIASES_LEGADOS.has(m[2]) && !lista.includes(m[2])) lista.push(m[2]);
    }
  }
  return lista;
}

/** "Campos desconhecidos: #X.Y#, {z}. Use só os da lista." ou `null` quando está tudo certo. */
export function erroDosCamposDesconhecidos(texto: string): string | null {
  const lista = camposDesconhecidos(texto);
  const formatar = (c: string) => (c.startsWith('#') && c.endsWith('#') ? c : `{${c}}`);
  return lista.length === 0 ? null : `Campos desconhecidos: ${lista.map(formatar).join(', ')}. Use só os da lista.`;
}

export interface SelecaoDoTexto {
  inicio: number;
  fim: number;
}

/**
 * Põe o campo (`#TAG#` ou `{codigo}`) onde está o cursor (ou no lugar do trecho selecionado) e devolve o texto novo e o
 * cursor logo depois do campo. A seleção fora do texto ou invertida é ajustada.
 */
export function inserirCampo(texto: string, selecao: SelecaoDoTexto, codigo: string): { texto: string; cursor: number } {
  const limite = (n: number) => Math.min(Math.max(Number.isFinite(n) ? n : texto.length, 0), texto.length);
  const a = limite(selecao.inicio);
  const b = limite(selecao.fim);
  const campo = codigo.startsWith('#') && codigo.endsWith('#') ? codigo : `{${codigo}}`;
  const inicio = Math.min(a, b);
  return { texto: texto.slice(0, inicio) + campo + texto.slice(Math.max(a, b)), cursor: inicio + campo.length };
}

// ---- selos e ações ----

export interface SeloDoContrato {
  texto: string;
  tipo: TipoSelo;
}

const prazoCurto = (prazoAte: string) => dataCurta(dataEmBrasilia(prazoAte));

/** Selo da equipe. `vencido` é da API (o app não compara datas). */
export function seloDoContrato(c: { situacao: SituacaoDoContrato; prazoAte?: string | null; vencido?: boolean }): SeloDoContrato {
  if (c.situacao === 'ASSINADO') return { texto: 'Assinado', tipo: 'sucesso' };
  if (c.situacao === 'CANCELADO') return { texto: 'Cancelado', tipo: 'neutro' };
  if (c.vencido) return { texto: 'Prazo vencido', tipo: 'perigo' };
  return { texto: c.prazoAte ? `Pendente · até ${prazoCurto(c.prazoAte)}` : 'Pendente', tipo: 'atencao' };
}

/** Selo do aluno: o mesmo estado dito para quem assina. */
export function seloDoContratoDoAluno(c: { situacao: SituacaoDoContrato; prazoAte?: string | null; vencido?: boolean }): SeloDoContrato {
  if (c.situacao === 'ASSINADO') return { texto: 'Assinado', tipo: 'sucesso' };
  if (c.situacao === 'CANCELADO') return { texto: 'Cancelado', tipo: 'neutro' };
  if (c.vencido) return { texto: 'Prazo terminou', tipo: 'perigo' };
  return { texto: c.prazoAte ? `Assine até ${prazoCurto(c.prazoAte)}` : 'Para assinar', tipo: 'atencao' };
}

export type IdDaAcaoDoContrato = 'novoLink' | 'comprovante' | 'prorrogar' | 'cancelar';

export interface AcaoDoContrato {
  id: IdDaAcaoDoContrato;
  rotulo: string;
  perigo?: boolean;
}

/**
 * O que o ⋯ do contrato oferece a quem tem `CONTRATO_LER` e/ou `CONTRATO_ALTERAR`; vazio = sem ⋯. O link do responsável só
 * existe no contrato `RESPONSAVEL` pendente, e o código só aparece na resposta: perdido, gera-se outro (o anterior deixa de valer).
 */
export function acoesDoContrato(c: { situacao: SituacaoDoContrato; prazoAte?: string | null; signatario?: SignatarioDoContrato; apagadoEm?: string | null }, pode: (permissao: string) => boolean): AcaoDoContrato[] {
  const acoes: AcaoDoContrato[] = [];
  // Apagado pela guarda: não há mais o que pôr no comprovante.
  if (c.situacao === 'ASSINADO' && !c.apagadoEm && pode('CONTRATO_LER')) acoes.push({ id: 'comprovante', rotulo: 'Baixar comprovante' });
  if (c.situacao === 'PENDENTE' && pode('CONTRATO_ALTERAR')) {
    if (c.signatario === 'RESPONSAVEL') acoes.push({ id: 'novoLink', rotulo: 'Gerar novo link do responsável' });
    // O prazo só existe a partir do passo 5 do plano: sem ele não há o que prorrogar.
    if (c.prazoAte) acoes.push({ id: 'prorrogar', rotulo: 'Prorrogar prazo' });
    acoes.push({ id: 'cancelar', rotulo: 'Cancelar contrato', perigo: true });
  }
  return acoes;
}

/** "Assina: aluno" / "Assina: responsável", para as duas linhas do par de 16 a 17 anos e o contrato do responsável. */
export const rotuloDoSignatario = (s: SignatarioDoContrato): string => (s === 'RESPONSAVEL' ? 'Assina: responsável' : 'Assina: aluno');

// ---- quem assina (D1, D12, D28) ----

export type FaixaDoMenor = 'MENOR_DE_16' | 'DE_16_A_17';

/**
 * A faixa do menor pela data de nascimento (`AAAA-MM-DD`) e o dia de hoje em Brasília (`AAAA-MM-DD`), só para a nota da tela:
 * quem decide o signatário é o servidor (S2). Maior de idade, sem data ou data ilegível = `null`. Faz aniversário hoje = já
 * tem a idade nova.
 */
export function faixaDoMenor(dataNascimento: string | null | undefined, hoje: string): FaixaDoMenor | null {
  const n = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataNascimento ?? '');
  const h = /^(\d{4})-(\d{2})-(\d{2})$/.exec(hoje);
  if (!n || !h) return null;
  const idade = Number(h[1]) - Number(n[1]) - (`${h[2]}${h[3]}` < `${n[2]}${n[3]}` ? 1 : 0);
  if (idade < 0) return null;
  if (idade < 16) return 'MENOR_DE_16';
  return idade < 18 ? 'DE_16_A_17' : null;
}

export const NOTA_DO_MENOR: Record<FaixaDoMenor, string> = {
  MENOR_DE_16: 'Menor de 16 anos: assina só o responsável.',
  DE_16_A_17: 'De 16 a 17 anos: o aluno e o responsável assinam.',
};

/** Sem a data de nascimento à mão, a tela só explica a regra. */
export const NOTA_DOS_MENORES = 'Para menores de idade o app pede também a assinatura do responsável.';

/** A regra completa de quem assina (S2), no ⓘ do título "Contratos" da ficha vazia; só com o Financeiro ligado (D12). */
export const REGRA_DE_QUEM_ASSINA = [
  '18 anos ou mais: o aluno assina pelo app, na aba Contratos. Ao gerar, dá para escolher o responsável.',
  'De 16 a 17 anos: o aluno e o responsável assinam, cada um o seu.',
  'Menor de 16 anos: só o responsável assina, por um link, sem conta no app.',
] as const;

export const FALTA_A_DATA_DE_NASCIMENTO = 'Falta a data de nascimento para saber quem assina';

/** Quem assina o contrato DESTE aluno, no estado vazio da ficha. Sem o Financeiro só o aluno assina (D12), com ou sem a data. */
export function quemAssinaNaFicha(a: { nome: string; dataNascimento?: string | null; comResponsavel: boolean }, hoje: string):
{ quem: 'ALUNO' | 'PAR' | 'RESPONSAVEL' | 'SEM_DATA'; texto: string } {
  if (a.comResponsavel && !a.dataNascimento) return { quem: 'SEM_DATA', texto: FALTA_A_DATA_DE_NASCIMENTO };
  const faixa = a.comResponsavel ? faixaDoMenor(a.dataNascimento, hoje) : null;
  if (faixa === 'MENOR_DE_16') return { quem: 'RESPONSAVEL', texto: 'O responsável assina por um link, sem conta no app.' };
  if (faixa === 'DE_16_A_17') return { quem: 'PAR', texto: 'O aluno e o responsável assinam, cada um o seu.' };
  return { quem: 'ALUNO', texto: `${primeiroNome(a.nome)} assina pelo app, na aba Contratos.` };
}

/** O prazo da consultoria (S6), no estado vazio da ficha. */
export const textoDoPrazoParaAssinar = (prazoDias: number | null): string =>
  prazoDias === null ? 'Sem prazo: fica só como pendência.' : `Prazo para assinar: ${prazoDias} ${prazoDias === 1 ? 'dia' : 'dias'}`;

// ---- faltas da prévia ----

/** Os campos que dependem do Financeiro: sem `FINANCEIRO_LER` a prévia os acusa mesmo quando o dado existe. */
const CAMPOS_DO_FINANCEIRO = new Set([
  'responsavel_nome', 'responsavel_cpf', 'plano', 'valor_total', 'parcelas', 'vigencia_inicio', 'vigencia_fim',
  '#RESPONSAVEL.NOME#', '#RESPONSAVEL.CPF#', '#CONTRATACAO.PLANO#', '#CONTRATACAO.MODALIDADE#', '#CONTRATACAO.VALOR_TOTAL#',
  '#CONTRATACAO.ENTRADA_VALOR#', '#CONTRATACAO.ENTRADA_DATA#', '#CONTRATACAO.PARCELAS#', '#CONTRATACAO.PARCELA_VALOR#',
  '#CONTRATACAO.DIA_VENCIMENTO#', '#CONTRATACAO.VIGENCIA_INICIO#', '#CONTRATACAO.VIGENCIA_FIM#',
]);

export const TEXTO_DA_NOTA_DAS_FALTAS = 'Plano, valor, parcelas, vigência e responsável precisam do Financeiro, que não está disponível para o seu perfil.';

/** A nota que vai sob as faltas quando alguma depende do Financeiro e o perfil não o lê; senão `null`. */
export const notaDasFaltas = (faltas: readonly FaltaDoContrato[], podeFinanceiro: boolean): string | null =>
  !podeFinanceiro && faltas.some((f) => CAMPOS_DO_FINANCEIRO.has(f.campo)) ? TEXTO_DA_NOTA_DAS_FALTAS : null;

const CAMPOS_DO_CADASTRO_ALUNO = new Set(['aluno_cpf', 'aluno_endereco', '#ALUNO.CPF#', '#ALUNO.ENDERECO#']);

/** "Completar o cadastro do aluno" só com a permissão que grava CPF e endereço e alguma dessas faltas. */
export const podeCompletarOCadastro = (faltas: readonly FaltaDoContrato[], pode: (permissao: string) => boolean): boolean =>
  pode('ALUNO_SENSIVEL_ALTERAR') && faltas.some((f) => CAMPOS_DO_CADASTRO_ALUNO.has(f.campo));

/**
 * "Completar o cadastro do responsável": o responsável financeiro mora no cartão "Plano contratado" da ficha e só se grava com
 * `FINANCEIRO_ALTERAR` (o CPF também pede `ALUNO_SENSIVEL_LER`).
 */
export function podeCompletarOResponsavel(faltas: readonly FaltaDoContrato[], pode: (permissao: string) => boolean): boolean {
  if (!pode('FINANCEIRO_ALTERAR')) return false;
  return faltas.some((f) =>
    f.campo === 'responsavel_nome' || f.campo === '#RESPONSAVEL.NOME#'
    || ((f.campo === 'responsavel_cpf' || f.campo === '#RESPONSAVEL.CPF#') && pode('ALUNO_SENSIVEL_LER')));
}

/** Onde se resolve cada falta: no cadastro do aluno, no do responsável ou na contratação (o Financeiro). */
export interface ImpedimentoDeGerar {
  onde: 'CADASTRO' | 'RESPONSAVEL' | 'CONTRATACAO' | 'MODELOS' | 'PERFIL';
  texto: string;
}

/** As faltas da prévia em até três linhas curtas, uma por lugar de resolver, para o aviso de antes do "Gerar contrato". */
export function impedimentosDasFaltas(faltas: readonly FaltaDoContrato[], podeFinanceiro: boolean): ImpedimentoDeGerar[] {
  const semPonto = (t: string) => t.trim().replace(/\.$/, '');
  const juntar = (fs: readonly FaltaDoContrato[]) => fs.map((f) => semPonto(f.mensagem)).join('. ');
  const doFinanceiro = faltas.filter((f) => CAMPOS_DO_FINANCEIRO.has(f.campo));
  const doResponsavel = doFinanceiro.filter((f) => /^#?responsavel/i.test(f.campo));
  const daContratacao = doFinanceiro.filter((f) => !doResponsavel.includes(f));
  const doCadastro = faltas.filter((f) => !doFinanceiro.includes(f));
  const lista: ImpedimentoDeGerar[] = [];
  if (doCadastro.length) lista.push({ onde: 'CADASTRO', texto: juntar(doCadastro) });
  if (doFinanceiro.length && !podeFinanceiro) return [...lista, { onde: 'PERFIL', texto: TEXTO_DA_NOTA_DAS_FALTAS }];
  if (doResponsavel.length) lista.push({ onde: 'RESPONSAVEL', texto: juntar(doResponsavel) });
  // O modelo pode usar até onze campos da contratação: sem ela, uma frase no lugar da lista inteira.
  if (daContratacao.length) lista.push({ onde: 'CONTRATACAO', texto: daContratacao.length > 2 ? 'Faltam os dados da contratação do aluno' : juntar(daContratacao) });
  return lista;
}

/** Modalidade sugerida de contrato correspondente a uma contratação financeira. */
export function modalidadeDaContratacao(c: ContratacaoResponse): ModalidadeSugeridaContrato {
  if (c.contrato?.modo === 'PARCELADO_FIXO') return 'PARCELADO_FIXO';
  if (c.contrato?.modo === 'SALDO_ABERTO') return 'SALDO_ABERTO';
  if (c.periodicidade === 'PARCELA_UNICA') return 'AVISTA';
  return 'RECORRENTE';
}

// ---- contratação ----

/** "Plano Mensal · Mensal · R$ 300,00 · desde 05/10/2026" (contrato fechado: "Contrato" no lugar da periodicidade; pausada avisa). */
export function rotuloDaContratacao(c: ContratacaoResponse): string {
  const periodo = c.contrato ? 'Contrato' : rotuloDaPeriodicidade(c.periodicidade);
  return [c.planoNome?.trim() || 'Plano', periodo, centavosParaTela(c.valorCentavos), `desde ${dataParaTela(c.inicio)}`, ...(c.situacao === 'PAUSADA' ? ['pausada'] : [])].join(' · ');
}

/** As contratações que se pode ligar ao contrato (ATIVA e PAUSADA, as ativas primeiro) e o padrão: a única ATIVA, se for uma só. */
export function contratacoesParaEscolher(lista: readonly ContratacaoResponse[] | null | undefined): { opcoes: ContratacaoResponse[]; padraoId: string | null } {
  const ativas = (lista ?? []).filter((c) => c.situacao === 'ATIVA');
  const opcoes = [...ativas, ...(lista ?? []).filter((c) => c.situacao === 'PAUSADA')];
  return { opcoes, padraoId: ativas.length === 1 ? ativas[0].id : null };
}

// ---- evidências do aceite ----

const OFFSET_BRASILIA_MS = -3 * 3600 * 1000;

/** `2026-11-26T17:03:09.123Z` → `26/11/2026 às 14:03:09` (Brasília); instante inválido → `""`. */
export function instanteDeBrasilia(instante: string | null | undefined): string {
  const ms = Date.parse(instante ?? '');
  if (Number.isNaN(ms)) return '';
  const iso = new Date(ms + OFFSET_BRASILIA_MS).toISOString();
  return `${dataParaTela(iso.slice(0, 10))} às ${iso.slice(11, 19)}`;
}

export interface LinhaDeEvidencia {
  rotulo: string;
  valor: string;
}

const NAO_REGISTRADO = 'Não registrado';

/**
 * As linhas das "Evidências da assinatura", na ordem do comprovante. `ip`, `agente` e `geradoPorNome` só existem na versão da
 * equipe: ausente (`undefined`/`null`) some; vazio (`""`) diz "Não registrado". O código de verificação é o `sha256` que a API
 * devolveu, inteiro. A data é a de Brasília, com segundos.
 */
export function linhasDeEvidencia(e: {
  nome: string;
  assinadoEm: string;
  sha256: string;
  ip?: string | null;
  agente?: string | null;
  geradoPorNome?: string | null;
  /** Quem assinou pelo link declarou ser o responsável legal do aluno (D28). */
  responsavelLegal?: boolean;
}): LinhaDeEvidencia[] {
  const opcional = (rotulo: string, valor: string | null | undefined): LinhaDeEvidencia[] =>
    (valor === undefined || valor === null ? [] : [{ rotulo, valor: valor.trim() === '' ? NAO_REGISTRADO : valor }]);
  const data = instanteDeBrasilia(e.assinadoEm);
  return [
    { rotulo: 'Assinado por', valor: e.nome },
    ...(e.responsavelLegal ? [{ rotulo: 'Declaração', valor: 'Declarou ser o responsável legal do aluno.' }] : []),
    { rotulo: 'Data e hora', valor: data ? `${data} (horário de Brasília)` : NAO_REGISTRADO },
    ...opcional('IP', e.ip),
    ...opcional('Aparelho', e.agente),
    ...opcional('Gerado por', e.geradoPorNome),
    { rotulo: 'Código de verificação (SHA-256)', valor: e.sha256 },
  ];
}

// ---- texto do contrato em HTML (comprovante) ----

const TAGS_HTML_PERMITIDAS = new Set(['p', 'h1', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'blockquote', 'hr', 'br']);
const TAGS_HTML_VAZIAS = new Set(['br', 'hr']);
const TAGS_HTML_DESCARTAR = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'noscript', 'template']);
/** Só trata como HTML rico quando o documento começa por uma tag estrutural de bloco (nunca por `<b>` solto no meio do texto). */
const PARECE_HTML_RICO = /^\s*<(?:p|h[1-3]|ul|ol|blockquote)\b[^>]*>/i;

function sanitizarHtmlDoComprovante(html: string): string {
  const saida: string[] = [];
  let i = 0;
  const n = html.length;
  let descartandoTag: string | null = null;

  while (i < n) {
    const ch = html[i];
    if (ch !== '<') {
      if (!descartandoTag) saida.push(ch);
      i += 1;
      continue;
    }

    const fim = html.indexOf('>', i + 1);
    if (fim === -1) {
      if (!descartandoTag) saida.push('&lt;');
      i += 1;
      continue;
    }

    const interior = html.slice(i + 1, fim);
    if (interior.includes('<')) {
      if (!descartandoTag) saida.push('&lt;');
      i += 1;
      continue;
    }

    const match = /^\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9-]*)\b([\s\S]*)$/.exec(interior);
    if (!match) {
      if (!descartandoTag) saida.push('&lt;');
      i += 1;
      continue;
    }

    const fechamento = match[1] === '/';
    const tag = match[2].toLowerCase();
    const atributos = match[3] ?? '';

    if (descartandoTag) {
      if (fechamento && tag === descartandoTag) descartandoTag = null;
      i = fim + 1;
      continue;
    }

    if (TAGS_HTML_DESCARTAR.has(tag)) {
      if (!fechamento && !/\/\s*$/.test(atributos)) descartandoTag = tag;
      i = fim + 1;
      continue;
    }

    if (TAGS_HTML_PERMITIDAS.has(tag)) {
      if (TAGS_HTML_VAZIAS.has(tag)) {
        if (!fechamento) saida.push(`<${tag}>`);
      } else {
        saida.push(fechamento ? `</${tag}>` : `<${tag}>`);
      }
    }

    i = fim + 1;
  }

  return saida.join('');
}

/**
 * Converte o texto do contrato para HTML seguro de impressão no comprovante:
 * - Quando já é HTML rico sanitizado (`<p>`, `<h1>`..`<h3>`, `<strong>`, `<ul>`, etc.), higieniza mantendo só as tags seguras.
 * - Quando é texto plano legado (`**negrito**` e `__sublinhado__`), converte parágrafos/linhas e escapa todo texto via `esc()`.
 */
export function htmlDoTextoFormatado(texto: string | null | undefined): string {
  if (!texto || !texto.trim()) return '';
  if (PARECE_HTML_RICO.test(texto)) return sanitizarHtmlDoComprovante(texto);
  return textoFormatado(texto)
    .map((paragrafo) => `<p>${paragrafo
      .map((linha) => linha
        .map((t) => {
          let html = esc(t.texto);
          if (t.sublinhado) html = `<u>${html}</u>`;
          if (t.negrito) html = `<strong>${html}</strong>`;
          return html;
        })
        .join(''))
      .join('<br>')}</p>`)
    .join('');
}

// ---- texto de exemplo do modelo (D27) ----

/**
 * O texto com que nasce o "Novo modelo": um esqueleto curto e a cláusula de aceite eletrônico (D27), que todo modelo leva. Só
 * campos que todo aluno tem (`#ALUNO.NOME#`, `#CONSULTORIA.NOME#`, `#DATA.GERACAO#`): campo usado e sem valor impede gerar (D9),
 * então CPF, endereço, responsável e os do Financeiro ficam para o treinador inserir quando quiser.
 */
export const CLAUSULA_DE_ACEITE_ELETRONICO = 'As partes concordam que o aceite deste contrato é feito pelo aplicativo, com a digitação do nome '
  + 'completo e a confirmação de que leram e concordam, e que o aceite fica registrado com data, hora, endereço de IP, aparelho e código '
  + 'de verificação do documento. As partes reconhecem esse registro como forma válida de assinatura, nos termos do art. 10, § 2º, da '
  + 'Medida Provisória nº 2.200-2/2001 e da Lei nº 14.063/2020.';

export const TEXTO_DE_EXEMPLO_DO_MODELO = [
  '<h1>CONTRATO DE PRESTAÇÃO DE SERVIÇO DE CONSULTORIA</h1>',
  '<p><strong>Contratada:</strong> #CONSULTORIA.NOME#.<br><strong>Contratante:</strong> #ALUNO.NOME#.</p>',
  '<p><strong>1. Objeto.</strong> A contratada presta ao contratante o serviço de consultoria de treino e/ou dieta pelo aplicativo, conforme o plano escolhido.</p>',
  '<p><strong>2. Obrigações.</strong> Escreva aqui as obrigações das partes, a forma de pagamento e as regras de cancelamento.</p>',
  `<p><strong>3. Aceite eletrônico.</strong> ${CLAUSULA_DE_ACEITE_ELETRONICO}</p>`,
  '<p>Gerado em #DATA.GERACAO#.</p>',
].join('\n');

// ---- PDF próprio (passo 3) ----

export const ERRO_PDF_NAO_E_PDF = 'Envie um arquivo PDF.';
export const ERRO_PDF_GRANDE = 'O PDF passa de 900 KB.';

/**
 * Confere o PDF escolhido antes do envio, com as mesmas frases da API (que confere de novo). `inicio` = os primeiros bytes
 * do arquivo; nulo quando a tela não os leu (aí só o tipo e o tamanho valem). `tamanho` desconhecido não trava: a API decide.
 */
export function erroDoPdfEscolhido(a: { nome: string; tipo?: string | null; tamanho?: number | null; inicio?: Uint8Array | null }): string | null {
  const pareceSerPdf = a.tipo === 'application/pdf' || /\.pdf$/i.test(a.nome);
  const assinatura = a.inicio ? String.fromCharCode(...a.inicio.subarray(0, 5)) === '%PDF-' : true;
  if (!pareceSerPdf || !assinatura || a.tamanho === 0) return ERRO_PDF_NAO_E_PDF;
  if (a.tamanho != null && a.tamanho > LIMITES_DO_CONTRATO.arquivoPdf) return ERRO_PDF_GRANDE;
  return null;
}

// ---- modelo com tag desconhecida, uso do modelo e o menor sem o Financeiro (decisões do Gustavo, 15/12) ----

/** Modelo que salvou com tag fora da lista: não gera contrato até corrigir (o servidor recusa com 422). */
export function temTagDesconhecida(m: { tagsDesconhecidas?: readonly string[] }): boolean {
  return (m.tagsDesconhecidas?.length ?? 0) > 0;
}

/**
 * O modelo com que o "Gerar contrato" abre: o sugerido para a modalidade da contratação ou, sem ele, o mais usado (empate na
 * ordem alfabética). Só entre os que geram: arquivado e com tag desconhecida nunca são escolhidos sozinhos.
 */
export function modeloPadraoDeContrato<M extends Pick<ModeloDeContrato, 'nome' | 'arquivadoEm' | 'modalidadeSugerida' | 'tagsDesconhecidas' | 'usadoEm'>>(
  modelos: readonly M[], modalidade: ModalidadeSugeridaContrato | null,
): M | null {
  const usaveis = modelos.filter((m) => !m.arquivadoEm && !temTagDesconhecida(m))
    .sort((a, b) => (b.usadoEm ?? 0) - (a.usadoEm ?? 0) || a.nome.localeCompare(b.nome, 'pt-BR'));
  return (modalidade && usaveis.find((m) => m.modalidadeSugerida === modalidade)) || usaveis[0] || null;
}

/** Por que o modelo não gera contrato, com a lista das tags. */
export function motivoDaTagDesconhecida(tags: readonly string[]): string {
  return `Este modelo tem ${tags.length === 1 ? 'uma tag desconhecida' : 'tags desconhecidas'}: ${tags.join(', ')}. Corrija o modelo para gerar o contrato.`;
}

/** "Usado em N contratos" da lista de modelos; sem o dado, nada. */
export function textoDoUso(usadoEm: number | null | undefined): string | null {
  if (usadoEm == null) return null;
  if (usadoEm === 0) return 'Ainda não usado';
  return `Usado em ${usadoEm} ${usadoEm === 1 ? 'contrato' : 'contratos'}`;
}

/** Texto do Gustavo (15/12): sem `FINANCEIRO_LER`, o contrato do aluno menor não sai (o responsável mora no Financeiro). */
export const TEXTO_DO_MENOR_SEM_FINANCEIRO = 'Para aluno menor, o contrato usa dados do responsável no Financeiro. Peça a alguém com esse acesso.';
