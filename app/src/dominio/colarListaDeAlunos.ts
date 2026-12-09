/**
 * "Colar lista de alunos" (09/12, `docs/planos/importacao-e-cadastros-em-massa-09-12.md`): o treinador cola nome, e-mail e telefone
 * (do WhatsApp, de uma planilha, de um formulário) e o app preenche o cadastro de quem JÁ é aluno e libera o acesso. Aqui só
 * a regra pura: ler o texto, casar cada linha com um aluno pelo nome e montar o CSV que a importação de alunos já aceita
 * (`POST /importacoes/alunos`, chave nome, COMPLETAR). Nada aqui cria aluno: linha sem aluno correspondente fica de fora.
 */

export interface LinhaColada {
  /** Número da linha no texto colado (a partir de 1). */
  linha: number;
  nome: string;
  email: string | null;
  /** Só dígitos (DDD + número), sem o 55; nulo sem telefone legível. */
  telefone: string | null;
}

export type SituacaoDaLinha =
  | 'PRONTO' /** um aluno com o nome, sem acesso ainda: recebe o e-mail e o acesso */
  | 'JA_TEM_ACESSO'
  | 'NAO_ENCONTRADO'
  | 'NOME_REPETIDO_NOS_ALUNOS' /** dois alunos com o mesmo nome: o app não escolhe por você */
  | 'NOME_REPETIDO_NA_LISTA'
  | 'INATIVO'
  | 'SEM_EMAIL'
  | 'EMAIL_INVALIDO'
  | 'EMAIL_REPETIDO_NA_LISTA';

export interface LinhaConferida extends LinhaColada {
  situacao: SituacaoDaLinha;
  /** O aluno que casou (só em `PRONTO`, `JA_TEM_ACESSO` e `INATIVO`). */
  alunoId: string | null;
  alunoNome: string | null;
}

/** O mínimo do aluno que a conferência precisa (o `AlunoResumo` da lista tem tudo). */
export interface AlunoParaCasar { id: string; nome: string; ativo: boolean; temAcesso: boolean }

/** Quantas linhas a folha aceita de uma vez (a importação por trás aguenta mais; o teto mantém a prévia legível). */
export const LINHAS_MAXIMAS = 500;

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const EMAIL_INTEIRO = new RegExp(`^${EMAIL.source}$`);
/** Pedaço com cara de telefone: dígitos com espaço, parênteses, traço, ponto e + no meio (8 ou mais caracteres). */
const TELEFONE = /\+?\d[\d\s().-]{6,}\d/;

/**
 * A mesma normalização do servidor (`Buscas.semAcento`): sem acento, espaços seguidos viram um, sem espaço nas pontas,
 * minúsculas. É por ela que a importação acha o aluno pelo nome; se divergisse, a linha viraria aluno novo (a folha confere
 * isso na prévia e não confirma).
 */
export function chaveDoNome(nome: string): string {
  return nome.normalize('NFD').replace(/\p{Mn}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Chave para casar a linha colada com o aluno: a do nome sem pontuação (aspas, parênteses, ponto), que o texto colado costuma
 * perder ou ganhar. Mais frouxa que a do servidor de propósito: o CSV leva o nome do cadastro, então quem decide é ela; dois
 * alunos que só diferem na pontuação caem em "dois alunos com este nome" e ficam para o treinador.
 */
export function chaveParaCasar(nome: string): string {
  return chaveDoNome(nome).replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
}

/** DDD + número (10 ou 11 dígitos), tirando o 55 da frente; nulo fora disso. */
export function telefoneDaLinha(texto: string): string | null {
  let digitos = texto.replace(/\D/g, '');
  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith('55')) digitos = digitos.slice(2);
  return digitos.length === 10 || digitos.length === 11 ? digitos : null;
}

/**
 * Lê o texto colado, uma pessoa por linha, em qualquer ordem e com qualquer separador (tabulação, ponto e vírgula, vírgula,
 * traço, barra): o e-mail é o pedaço com @, o telefone é o pedaço com 10 ou 11 dígitos, e o nome é o que sobra. Linha de
 * título ("Nome;E-mail") e linha em branco saem. Linha sem nome sai (não há como casar).
 */
export function lerListaColada(texto: string): LinhaColada[] {
  const linhas: LinhaColada[] = [];
  texto.split(/\r?\n/).forEach((bruta, i) => {
    let resto = bruta.replace(/^\s*\[?\d{1,2}[/.]\d{1,2}[^\]]*\]\s*/, ''); // carimbo "[09/12, 13:07]" do WhatsApp
    if (!resto.trim()) return;
    const email = EMAIL.exec(resto)?.[0] ?? null;
    if (email) resto = resto.replace(email, ' ');
    const pedacoTelefone = TELEFONE.exec(resto)?.[0] ?? null;
    const telefone = pedacoTelefone ? telefoneDaLinha(pedacoTelefone) : null;
    if (pedacoTelefone && telefone) resto = resto.replace(pedacoTelefone, ' ');
    const nome = resto.replace(/["'<>()[\]]/g, ' ').replace(/[\t;,|/:]+/g, ' ').replace(/\s[-–—]+\s/g, ' ').replace(/\s+/g, ' ').replace(/^[-–—\s]+|[-–—\s]+$/g, '').trim();
    if (!nome) return;
    if (!email && !telefone && /^(nome|aluno|alunos|e-?mail|telefone|whatsapp|celular)(\s+(completo|do aluno|e-?mail|telefone|whatsapp|celular))*$/i.test(chaveDoNome(nome))) return;
    linhas.push({ linha: i + 1, nome, email: email ? email.toLowerCase() : null, telefone });
  });
  return linhas;
}

/**
 * Casa cada linha com um aluno pelo nome (igual depois de normalizar) e diz o que acontece com ela. Só `PRONTO` vai para a
 * importação: um único aluno ativo e sem acesso com aquele nome, e-mail válido e sem repetir nome nem e-mail na lista.
 */
export function conferirLista(linhas: readonly LinhaColada[], alunos: readonly AlunoParaCasar[]): LinhaConferida[] {
  const porNome = new Map<string, AlunoParaCasar[]>();
  for (const a of alunos) porNome.set(chaveParaCasar(a.nome), [...(porNome.get(chaveParaCasar(a.nome)) ?? []), a]);
  const contar = (chaves: (string | null)[]) => chaves.reduce((m, c) => (c ? m.set(c, (m.get(c) ?? 0) + 1) : m), new Map<string, number>());
  const nomesNaLista = contar(linhas.map((l) => chaveParaCasar(l.nome)));
  const emailsNaLista = contar(linhas.map((l) => l.email));
  return linhas.map((l) => {
    const achados = porNome.get(chaveParaCasar(l.nome)) ?? [];
    const aluno = achados.length === 1 ? achados[0] : null;
    const situacao: SituacaoDaLinha = (nomesNaLista.get(chaveParaCasar(l.nome)) ?? 0) > 1 ? 'NOME_REPETIDO_NA_LISTA'
      : achados.length === 0 ? 'NAO_ENCONTRADO'
      : achados.length > 1 ? 'NOME_REPETIDO_NOS_ALUNOS'
      : aluno?.temAcesso ? 'JA_TEM_ACESSO'
      : !aluno?.ativo ? 'INATIVO'
      : !l.email ? 'SEM_EMAIL'
      : !EMAIL_INTEIRO.test(l.email) ? 'EMAIL_INVALIDO'
      : (emailsNaLista.get(l.email) ?? 0) > 1 ? 'EMAIL_REPETIDO_NA_LISTA'
      : 'PRONTO';
    return { ...l, situacao, alunoId: aluno?.id ?? null, alunoNome: aluno?.nome ?? null };
  });
}

export const prontas = (linhas: readonly LinhaConferida[]): LinhaConferida[] => linhas.filter((l) => l.situacao === 'PRONTO');

/** Texto curto de cada situação, para o selo da prévia. */
export const TEXTO_DA_SITUACAO: Record<SituacaoDaLinha, string> = {
  PRONTO: 'Pronto',
  JA_TEM_ACESSO: 'Já tem acesso',
  NAO_ENCONTRADO: 'Não é aluno',
  NOME_REPETIDO_NOS_ALUNOS: 'Dois alunos com este nome',
  NOME_REPETIDO_NA_LISTA: 'Nome repetido na lista',
  INATIVO: 'Aluno inativo',
  SEM_EMAIL: 'Sem e-mail: mande o convite',
  EMAIL_INVALIDO: 'E-mail inválido',
  EMAIL_REPETIDO_NA_LISTA: 'E-mail repetido na lista',
};

/** "12 prontos · 3 não são alunos · 1 já tem acesso": as situações que apareceram, a pronta primeiro. */
export function resumoDaConferencia(linhas: readonly LinhaConferida[]): string {
  const ordem: SituacaoDaLinha[] = ['PRONTO', 'NAO_ENCONTRADO', 'JA_TEM_ACESSO', 'NOME_REPETIDO_NOS_ALUNOS', 'NOME_REPETIDO_NA_LISTA', 'INATIVO', 'SEM_EMAIL', 'EMAIL_INVALIDO', 'EMAIL_REPETIDO_NA_LISTA'];
  const plural: Record<SituacaoDaLinha, [string, string]> = {
    PRONTO: ['pronto', 'prontos'], NAO_ENCONTRADO: ['não é aluno', 'não são alunos'], JA_TEM_ACESSO: ['já tem acesso', 'já têm acesso'],
    NOME_REPETIDO_NOS_ALUNOS: ['com nome de dois alunos', 'com nome de dois alunos'], NOME_REPETIDO_NA_LISTA: ['com nome repetido na lista', 'com nome repetido na lista'],
    INATIVO: ['inativo', 'inativos'], SEM_EMAIL: ['sem e-mail', 'sem e-mail'], EMAIL_INVALIDO: ['com e-mail inválido', 'com e-mail inválido'],
    EMAIL_REPETIDO_NA_LISTA: ['com e-mail repetido', 'com e-mail repetido'],
  };
  return ordem.map((s) => [s, linhas.filter((l) => l.situacao === s).length] as const).filter(([, n]) => n > 0)
    .map(([s, n]) => `${n} ${plural[s][n === 1 ? 0 : 1]}`).join(' · ');
}

const celula = (valor: string) => `"${valor.replace(/"/g, '""')}"`;

/**
 * O CSV das linhas prontas, no formato da importação de alunos: cabeçalho na linha 1 e o nome DO CADASTRO (não o colado),
 * para a importação achar o mesmo aluno que a conferência achou. A configuração que acompanha é `CONFIGURACAO_DO_CSV`.
 */
export function csvDasProntas(linhas: readonly LinhaConferida[]): string {
  const corpo = prontas(linhas).map((l) => [l.alunoNome ?? l.nome, l.email ?? '', l.telefone ?? ''].map(celula).join(';'));
  return ['"nome";"email";"telefone"', ...corpo].join('\r\n');
}

/** Chave nome e COMPLETAR: só preenche o que está vazio no cadastro (e-mail e telefone que já existem ficam). */
export const CONFIGURACAO_DO_CSV = { aba: 0, linhaDoCabecalho: 1, chave: 'nome', existentes: 'COMPLETAR', mapeamento: { nome: 0, email: 1, telefone: 2 } } as const;

/** Os que não entraram, para o treinador copiar e resolver à mão: "Nome <e-mail> · motivo". */
export function textoDosQueFicaramDeFora(linhas: readonly LinhaConferida[]): string {
  return linhas.filter((l) => l.situacao !== 'PRONTO' && l.situacao !== 'JA_TEM_ACESSO')
    .map((l) => `${l.nome}${l.email ? ` <${l.email}>` : ''} · ${TEXTO_DA_SITUACAO[l.situacao]}`).join('\n');
}

/**
 * Alunos da lista que não vieram com e-mail (ativos, sem acesso, um só aluno com o nome): para eles o treinador gera o link
 * de convite, e o próprio aluno informa o e-mail e cria a senha ao abrir o link.
 */
export const idsParaConvite = (linhas: readonly LinhaConferida[]): string[] =>
  linhas.filter((l) => l.situacao === 'SEM_EMAIL').map((l) => l.alunoId).filter((id): id is string => id !== null);
