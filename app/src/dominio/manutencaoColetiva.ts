import type { ModoDasTagsEmLote, ResultadoLiberarAcesso, ResultadoLote } from '../api/tipos';
import { dividirEmLotesDe100 } from './convitesEmLote';
import type { OpcaoSuspensa } from './escolhaSuspensa';
import { CODIGO_CONTRATO_FECHADO_VIGENTE } from './saidaDoPlano';

/**
 * Manutenção coletiva da lista de Alunos (`docs/planos/manutencao-coletiva-alunos.md`): uma folha só para o que se faz em
 * vários alunos de uma vez. A API aceita até 100 ids por chamada: o app fatia, chama em sequência, soma os resumos e para
 * na primeira fatia que falha (o que falta é ela e as seguintes; "Tentar de novo" manda só isso). Textos só com contagens,
 * nunca nome nem e-mail. Funções puras.
 */
export type AcaoColetiva =
  | 'liberar' | 'desativarAcesso' | 'reativarAcesso' | 'convites' | 'pausa'
  | 'tags' | 'responsavel' | 'questionario' | 'situacao';

export type SituacaoDoCadastro = 'INATIVAR' | 'REATIVAR';
export type RegraDaPausa = 'SEGUIR' | 'NUNCA';
/** Valor do questionário "Padrão da consultoria" (a API recebe `null`). */
export const QUESTIONARIO_PADRAO = 'padrao';

/** O que a pessoa escolheu nos campos da ação; nulo = ainda não escolheu. */
export interface CamposDaManutencao {
  modoDasTags: ModoDasTagsEmLote;
  tagIds: readonly string[];
  responsavelId: string | null;
  questionario: string | null;
  situacao: SituacaoDoCadastro | null;
  pausa: RegraDaPausa | null;
}

export const CAMPOS_VAZIOS: CamposDaManutencao = { modoDasTags: 'ADICIONAR', tagIds: [], responsavelId: null, questionario: null, situacao: null, pausa: null };

export interface PermissoesDaManutencao {
  pode: (codigo: string) => boolean;
  financeiroLigado: boolean;
  /** Trava "Só os próprios alunos": o responsável não tem o que escolher (a API força "Meus"). */
  soAlunosProprios: boolean;
}

const DEFINICOES: Record<AcaoColetiva, { rotulo: string; detalhe: string }> = {
  liberar: { rotulo: 'Liberar acesso pelo e-mail', detalhe: 'Acesso ao app' },
  desativarAcesso: { rotulo: 'Desativar acesso', detalhe: 'Acesso ao app' },
  reativarAcesso: { rotulo: 'Reativar acesso', detalhe: 'Acesso ao app' },
  convites: { rotulo: 'Gerar links de convite', detalhe: 'Acesso ao app, para enviar pelo WhatsApp' },
  pausa: { rotulo: 'Pausa automática por atraso', detalhe: 'Acesso ao app' },
  tags: { rotulo: 'Tags', detalhe: 'Adicionar, remover ou substituir' },
  responsavel: { rotulo: 'Responsável da equipe', detalhe: 'Quem acompanha os alunos' },
  questionario: { rotulo: 'Questionário de atualização', detalhe: 'O que os alunos respondem no fim da pasta' },
  situacao: { rotulo: 'Situação do cadastro', detalhe: 'Inativar ou reativar' },
};

/** As ações que o perfil pode aplicar, na ordem do seletor. Lista vazia = sem "Selecionar" na lista. */
export function acoesPermitidas({ pode, financeiroLigado, soAlunosProprios }: PermissoesDaManutencao): AcaoColetiva[] {
  const acoes: AcaoColetiva[] = [];
  if (pode('ALUNO_CONVITE')) acoes.push('liberar', 'desativarAcesso', 'reativarAcesso', 'convites');
  if (financeiroLigado && pode('FINANCEIRO_ALTERAR')) acoes.push('pausa');
  if (pode('ALUNO_ALTERAR')) {
    acoes.push('tags');
    if (!soAlunosProprios) acoes.push('responsavel');
    acoes.push('questionario', 'situacao');
  }
  return acoes;
}

export const opcoesDoQueAlterar = (acoes: readonly AcaoColetiva[]): OpcaoSuspensa<AcaoColetiva | null>[] =>
  acoes.map((a) => ({ valor: a, rotulo: DEFINICOES[a].rotulo, detalhe: DEFINICOES[a].detalhe }));

const alunos = (n: number) => `${n} ${n === 1 ? 'aluno' : 'alunos'}`;
const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

/** Faixa da folha: "12 alunos selecionados". */
export const textoDosSelecionados = (n: number): string => `${n} ${plural(n, 'aluno selecionado', 'alunos selecionados')}`;

/** Por que o "Aplicar" está apagado; `undefined` = pode aplicar. */
export function motivoParaNaoAplicar(acao: AcaoColetiva | null, c: CamposDaManutencao, quantos: number): string | undefined {
  if (quantos === 0) return 'Marque ao menos um aluno.';
  if (!acao) return 'Escolha o que alterar.';
  if (acao === 'tags' && c.modoDasTags !== 'SUBSTITUIR' && c.tagIds.length === 0) return 'Escolha ao menos uma tag.';
  // A API recusa a fatia inteira (422) com mais de 10 tags: "Tentar de novo" repetiria o erro.
  if (acao === 'tags' && c.tagIds.length > 10) return 'Escolha até 10 tags.';
  if (acao === 'responsavel' && !c.responsavelId) return 'Escolha o novo responsável.';
  if (acao === 'questionario' && !c.questionario) return 'Escolha o questionário.';
  if (acao === 'situacao' && !c.situacao) return 'Escolha inativar ou reativar.';
  if (acao === 'pausa' && !c.pausa) return 'Escolha a regra da pausa.';
  return undefined;
}

/** Só o que tira ou substitui pede confirmação: desativar o acesso, inativar e substituir as tags. */
export const precisaConfirmar = (acao: AcaoColetiva, c: CamposDaManutencao): boolean =>
  acao === 'desativarAcesso' || (acao === 'situacao' && c.situacao === 'INATIVAR') || (acao === 'tags' && c.modoDasTags === 'SUBSTITUIR');

/** Rótulo do botão do rodapé: verbo, objeto e quantos ("Liberar acesso (340)"). */
export function rotuloDoAplicar(acao: AcaoColetiva | null, c: CamposDaManutencao, n: number): string {
  const verbo = (() => {
    switch (acao) {
      case 'liberar': return 'Liberar acesso';
      case 'desativarAcesso': return 'Desativar acesso';
      case 'reativarAcesso': return 'Reativar acesso';
      case 'convites': return 'Gerar links de convite';
      case 'pausa': return 'Aplicar regra da pausa';
      case 'tags': return c.modoDasTags === 'ADICIONAR' ? 'Adicionar tags' : c.modoDasTags === 'REMOVER' ? 'Remover tags' : 'Substituir tags';
      case 'responsavel': return 'Trocar responsável';
      case 'questionario': return 'Trocar questionário';
      case 'situacao': return c.situacao === 'REATIVAR' ? 'Reativar alunos' : 'Inativar alunos';
      default: return 'Aplicar';
    }
  })();
  return `${verbo} (${n})`;
}

/** O que a ação faz, sob os campos (antes de aplicar). */
export function explicacaoDaAcao(acao: AcaoColetiva, c: CamposDaManutencao): string {
  switch (acao) {
    case 'liberar': return 'Quem tem e-mail no cadastro e ainda não tem acesso passa a entrar no app com esse e-mail. Fica de fora quem não tem e-mail, tem o e-mail de outra conta ou o mesmo e-mail de outro aluno sem acesso; o resumo diz quantos.';
    case 'desativarAcesso': return 'Os alunos deixam de entrar no app e as sessões abertas são encerradas. Nada é apagado e o cadastro continua ativo. Quem não tem acesso ou já está desativado é pulado.';
    case 'reativarAcesso': return 'Volta o acesso de quem teve o acesso desativado ou pausado. Quem já tem acesso ou nunca teve é pulado; aluno inativo fica de fora.';
    case 'convites': return 'Gera um link de acesso por aluno para enviar pelo WhatsApp; o link anterior de cada um deixa de valer. Serve para quem não tem e-mail no cadastro.';
    case 'pausa': return c.pausa === 'NUNCA'
      ? 'O acesso destes alunos nunca é pausado automaticamente por atraso. Pausar à mão continua possível.'
      : 'Os alunos seguem a regra de pausa automática por atraso da consultoria.';
    case 'tags':
      if (c.modoDasTags === 'ADICIONAR') return 'As tags escolhidas entram nos alunos, sem tirar as que eles já têm (até 10 por aluno).';
      if (c.modoDasTags === 'REMOVER') return 'As tags escolhidas saem dos alunos; as outras ficam.';
      return c.tagIds.length === 0 ? 'Sem tag escolhida, todas as tags dos alunos selecionados são removidas.' : 'As tags dos alunos passam a ser só as escolhidas; as outras saem.';
    case 'responsavel': return 'O responsável dos alunos passa a ser o escolhido.';
    case 'questionario': return 'Os alunos passam a usar o questionário de atualização escolhido.';
    case 'situacao': return c.situacao === 'REATIVAR'
      ? 'Os alunos voltam a ficar ativos, dentro do limite de alunos ativos do plano e do limite de cada responsável. O acesso desativado à mão continua desativado.'
      : 'Os alunos saem do app na hora e os compromissos futuros são cancelados. Planos e registros ficam guardados e dá para reativar. Quem tem contrato fechado vigente fica de fora.';
  }
}

/**
 * Aviso do "Reativar acesso" (só com o financeiro ligado): a pausa automática pode voltar, e sem `FINANCEIRO_ALTERAR` o
 * aluno pausado por atraso trava o lote inteiro (403 antes de qualquer efeito).
 */
export function avisoDoReativarAcesso(financeiroLigado: boolean, podeFinanceiro: boolean): string | null {
  if (!financeiroLigado) return null;
  const pausa = 'Sem a exceção "Nunca pausar automaticamente", a regra da consultoria pode pausar de novo quem continuar com pagamento atrasado.';
  return podeFinanceiro ? pausa : `${pausa} Aluno pausado por atraso só volta com a permissão de alterar o Financeiro: sem ela, a parte com ele não é reativada.`;
}

export interface Confirmacao { titulo: string; mensagem: string; rotulo: string }

/** Texto do `PainelConfirmacao` (só para o que `precisaConfirmar`). */
export function confirmacaoDa(acao: AcaoColetiva, c: CamposDaManutencao, n: number): Confirmacao {
  if (acao === 'desativarAcesso') {
    return { titulo: 'Desativar o acesso ao app?', rotulo: 'Desativar acesso',
      mensagem: `${alunos(n)} ${plural(n, 'deixa', 'deixam')} de entrar no app e as sessões abertas são encerradas. Dá para reativar depois.` };
  }
  if (acao === 'situacao') {
    return { titulo: 'Inativar os alunos selecionados?', rotulo: 'Inativar',
      mensagem: `${alunos(n)} ${plural(n, 'sai', 'saem')} do app na hora e os compromissos futuros são cancelados. Planos e registros ficam guardados; dá para reativar.` };
  }
  if (c.tagIds.length === 0) {
    return { titulo: 'Remover todas as tags?', rotulo: 'Remover todas as tags', mensagem: `Todas as tags de ${alunos(n)} são removidas.` };
  }
  const k = c.tagIds.length;
  return { titulo: 'Substituir as tags?', rotulo: 'Substituir tags',
    mensagem: `As tags de ${alunos(n)} passam a ser só ${plural(k, 'a escolhida', `as ${k} escolhidas`)}; as outras saem.` };
}

/** "Aplicando 200 de 340": a fatia em andamento termina no primeiro número. */
export const textoDoProgresso = (aplicando: number, total: number): string => `Aplicando ${aplicando} de ${total}`;

export type ResumoDaManutencao = ResultadoLiberarAcesso | ResultadoLote;

/**
 * Soma dois resumos campo a campo: número soma, lista junta (os `recusados`), o resto fica o do primeiro. Genérica porque os
 * resumos das rotas têm formatos diferentes; campo que só um deles traz entra como veio.
 */
export function somarResumos<R extends object>(a: R, b: R): R {
  const soma = { ...a };
  for (const chave of Object.keys(b) as (keyof R)[]) {
    const x = a[chave];
    const y = b[chave];
    if (typeof y === 'number') soma[chave] = ((typeof x === 'number' ? x : 0) + y) as R[keyof R];
    else if (Array.isArray(y)) soma[chave] = [...(Array.isArray(x) ? x : []), ...y] as R[keyof R];
    else if (x === undefined) soma[chave] = y;
  }
  return soma;
}

export interface Desfecho<R> {
  /** Soma do que deu certo; nulo se nenhuma fatia passou. */
  resumo: R | null;
  aplicados: string[];
  /** A fatia que falhou e as que nem foram enviadas (vazio = tudo aplicado). */
  pendentes: string[];
  /** O erro da fatia que falhou; nulo se não falhou. */
  erro: unknown;
}

/**
 * Chama em fatias de até 100, uma depois da outra (a API trava os alunos de cada fatia), e para na primeira que falha:
 * as que deram certo não são repetidas numa nova tentativa. `aoAvancar` recebe até onde vai a fatia em andamento.
 */
export async function aplicarEmFatias<R extends object>(
  ids: readonly string[], chamar: (lote: string[]) => Promise<R>, aoAvancar: (aplicando: number, total: number) => void,
): Promise<Desfecho<R>> {
  const lotes = dividirEmLotesDe100(ids);
  let resumo: R | null = null;
  const aplicados: string[] = [];
  for (const [i, lote] of lotes.entries()) {
    aoAvancar(aplicados.length + lote.length, ids.length);
    try {
      const r = await chamar(lote);
      resumo = resumo ? somarResumos(resumo, r) : r;
      aplicados.push(...lote);
    } catch (erro) {
      return { resumo, aplicados, pendentes: lotes.slice(i).flat(), erro };
    }
  }
  return { resumo, aplicados, pendentes: [], erro: null };
}

export interface ResultadoNaTela {
  titulo: string;
  /** Impedidos e "já estavam assim", uma linha por motivo, só os que aconteceram. */
  linhas: string[];
  /** Dica do que fazer com quem ficou de fora; nula se não há. */
  dica: string | null;
  /** Âmbar quando alguém ficou de fora por um motivo que pede ação; verde quando tudo foi feito. */
  tom: 'sucesso' | 'atencao';
}

export function resultadoDaLiberacao(r: ResultadoLiberarAcesso): ResultadoNaTela {
  const titulo = r.liberados > 0 ? `${r.liberados} ${plural(r.liberados, 'acesso liberado', 'acessos liberados')}` : 'Nenhum acesso liberado';
  const linhas = [
    r.jaTinhamAcesso > 0 ? `${r.jaTinhamAcesso} já ${plural(r.jaTinhamAcesso, 'tinha', 'tinham')} acesso` : null,
    r.semEmail > 0 ? `${r.semEmail} sem e-mail no cadastro` : null,
    r.emailEmUso > 0 ? `${r.emailEmUso} com o e-mail de outra conta` : null,
    r.emailRepetidoNaSelecao > 0 ? `${r.emailRepetidoNaSelecao} com o mesmo e-mail de outro aluno sem acesso (nenhum deles ganhou acesso)` : null,
    r.inativosOuDesativados > 0 ? `${r.inativosOuDesativados} ${plural(r.inativosOuDesativados, 'inativo ou com acesso desativado', 'inativos ou com acesso desativado')}` : null,
    r.anonimizados > 0 ? `${r.anonimizados} ${plural(r.anonimizados, 'anonimizado', 'anonimizados')}` : null,
  ].filter((l): l is string => l !== null);
  const deEmail = r.semEmail + r.emailEmUso + r.emailRepetidoNaSelecao;
  return {
    titulo, linhas,
    dica: deEmail > 0 ? 'Para quem ficou de fora pelo e-mail: corrija o e-mail na ficha e libere de novo, ou gere links de convite.' : null,
    tom: deEmail > 0 ? 'atencao' : 'sucesso',
  };
}

/** Palavras de cada ação para o resumo das rotas que respondem `{selecionados, alterados}`. */
function palavras(acao: AcaoColetiva, c: CamposDaManutencao): { um: string; varios: string; nenhum: string; iguais: [string, string] } {
  switch (acao) {
    case 'desativarAcesso': return { um: 'acesso desativado', varios: 'acessos desativados', nenhum: 'Nenhum acesso desativado', iguais: ['já estava desativado ou sem acesso', 'já estavam desativados ou sem acesso'] };
    case 'reativarAcesso': return { um: 'acesso reativado', varios: 'acessos reativados', nenhum: 'Nenhum acesso reativado', iguais: ['já tinha acesso ou nunca teve', 'já tinham acesso ou nunca tiveram'] };
    case 'situacao': return c.situacao === 'REATIVAR'
      ? { um: 'aluno reativado', varios: 'alunos reativados', nenhum: 'Nenhum aluno reativado', iguais: ['já estava ativo', 'já estavam ativos'] }
      : { um: 'aluno inativado', varios: 'alunos inativados', nenhum: 'Nenhum aluno inativado', iguais: ['já estava inativo', 'já estavam inativos'] };
    default: return { um: 'aluno atualizado', varios: 'alunos atualizados', nenhum: 'Nenhum aluno atualizado', iguais: ['já estava assim', 'já estavam assim'] };
  }
}

/** Por que cada código de `recusados` ficou de fora (n = quantos, para o plural). */
function motivoDaRecusa(codigo: string, n: number, mensagem: string): string {
  switch (codigo) {
    case CODIGO_CONTRATO_FECHADO_VIGENTE: return `encerre ${plural(n, 'o contrato', 'os contratos')} antes (com ou sem multa)`;
    case 'ALUNO_ANONIMIZADO': return plural(n, 'aluno anonimizado', 'alunos anonimizados');
    case 'ALUNO_INATIVO': return 'reative o cadastro antes';
    case 'LIMITE_DO_PLANO': return 'limite de alunos ativos do plano';
    case 'LIMITE_DO_TREINADOR': return 'limite de alunos do responsável na equipe';
    case 'TAGS_LIMITE': return `já ${plural(n, 'tem', 'têm')} 10 tags`;
    default: return mensagem.replace(/\.$/, '');
  }
}

/** O resumo depois de aplicar (a soma de todas as fatias que passaram); os recusados vêm agrupados pelo motivo. */
export function resultadoNaTela(acao: AcaoColetiva, c: CamposDaManutencao, r: ResumoDaManutencao): ResultadoNaTela {
  if ('liberados' in r) return resultadoDaLiberacao(r);
  const p = palavras(acao, c);
  const recusados = r.recusados ?? [];
  const porCodigo = new Map<string, { n: number; mensagem: string }>();
  for (const x of recusados) {
    const antes = porCodigo.get(x.codigo);
    porCodigo.set(x.codigo, { n: (antes?.n ?? 0) + 1, mensagem: antes?.mensagem ?? x.mensagem });
  }
  const linhas = [...porCodigo].map(([codigo, { n, mensagem }]) => `${n} ${plural(n, 'ficou', 'ficaram')} de fora: ${motivoDaRecusa(codigo, n, mensagem)}`);
  const iguais = r.selecionados - r.alterados - recusados.length;
  if (iguais > 0) linhas.push(`${iguais} ${plural(iguais, p.iguais[0], p.iguais[1])}`);
  return {
    titulo: r.alterados > 0 ? `${r.alterados} ${plural(r.alterados, p.um, p.varios)}` : p.nenhum,
    linhas, dica: null, tom: recusados.length > 0 ? 'atencao' : 'sucesso',
  };
}

/** Parada no meio: quanto já foi aplicado e quanto ficou sem enviar (o motivo vem do erro da API). */
export function textoDaParada(aplicados: number, total: number, pendentes: number): { titulo: string; texto: string } {
  return {
    titulo: aplicados > 0 ? `Parou em ${aplicados} de ${total}` : 'Nada foi aplicado',
    texto: `${alunos(pendentes)} ${plural(pendentes, 'ficou', 'ficaram')} sem alteração.${aplicados > 0 ? ' O que já foi aplicado continua valendo e não é repetido.' : ''}`,
  };
}

/** Botão do resultado da importação: "Liberar acesso dos 12 importados". */
export const rotuloDoLiberarImportados = (n: number): string => (n === 1 ? 'Liberar acesso do aluno importado' : `Liberar acesso dos ${n} importados`);
