import type { Painel as PainelFinanceiro, PaginaInadimplentes } from '../api/financeiroTipos';
import type { AvisosDeNotaNoTreino } from '../api/avisosDeNota';
import type { FilaDeValidacao } from '../api/comunidadeTipos';
import type { ContagensInscricoes } from '../api/inscricoesTipos';
import type { PainelDaSatisfacao } from '../api/satisfacao';
import type { PaginaDeAtualizacoes, PainelTreinador, RecordesDaSemana, TrocasPendentes } from '../api/tipos';
import { descricaoDaJanela, OPCOES_DIAS_ANIVERSARIO } from './aniversariosDosAlunos';
import { DIAS_DOS_AVISOS, periodoDasNotas, TITULO_DAS_NOTAS } from './avisosDeNota';
import { periodoDaChave } from './satisfacao';
import { caminhoListaAtualizacoes } from './atualizacao';
import { dataRelativa } from './datasRelativas';
import { enfaseDoNumero, type EnfaseDoNumero, type FuncaoDeDestaque } from './destaque';
import { centavosParaTela, dataCurta, inteiroComMilhar as milhares, SEM_DADO } from './formatos';
import { hojeEmBrasilia, periodoDoPainel } from './financeiro';
import { contadorDeRetornos } from './inicioTreinador';
import { rotuloDoMes } from './numeros';
import { textoDoRecorde } from './recordesPessoais';
import { fraseDoAvisoEnviado } from './reengajamento';
import { enderecoDoSemRegistro, regraDoSemRegistro } from './semRegistro';
import { idDaTroca, metadadosDaTroca, textoDaTroca } from './trocasDeExercicio';
import type { UnidadeDeCarga } from './unidadeDeCarga';
import { ehFinanceiroDesligado, TEXTO_RECURSO_DESATIVADO } from './financeiroDesligado';
import { ehRetornoDesligado } from './retornoDesligado';
import { itensParaRevisar, itensVencidas, listaDoBloco, listaQueFalhou, type ListaDoBloco } from './listasDoInicio';
import {
  BLOCOS_DO_PAINEL, type BlocoDoPainelId, DIAS_PADRAO_DO_ANIVERSARIO, type DiasDoAniversario, ehBlocoDoPainel, ehDiasDoAniversario,
  ehTamanhoDoBloco, PAINEL_DO_INICIO_PADRAO, type PainelDoInicioPreferido, ROTULOS_DOS_TAMANHOS, TAMANHO_PADRAO_DO_BLOCO, tamanhoDoBloco, TAMANHOS_DO_BLOCO, type TamanhoDoBloco,
} from './painelBlocos';

export { BLOCOS_DO_PAINEL, ehBlocoDoPainel, PAINEL_DO_INICIO_PADRAO, ROTULOS_DOS_TAMANHOS, TAMANHO_PADRAO_DO_BLOCO, tamanhoDoBloco, TAMANHOS_DO_BLOCO };
export type { BlocoDoPainelId, DiasDoAniversario, PainelDoInicioPreferido, TamanhoDoBloco };

/**
 * Regras do painel novo do Início do treinador (passo 8 de `docs/planos/atualizacao-visual-app-full.md`, D7 e D9; protótipo
 * `docs/prototipos/painel.html`). Só regras puras, sem React: decide quais blocos aparecem (permissões, chaves do `/eu` e
 * preferência), quais consultas cada bloco precisa, e monta os cartões, a linha, os gráficos e as Folhas a partir do que a
 * tela já carregou. Os cartões só têm contagens (nenhum nome de aluno); as Folhas listam alunos e, na tela alta e larga
 * (`OpcoesDoBloco.linhas` > 0, `dominio/listasDoInicio`), quatro blocos ganham a lista com os primeiros nomes (D7 de 08/12).
 *
 * Regras de ausência (valem em tudo aqui):
 *  - recurso desligado ou sem permissão: o bloco ou o cartão SOME;
 *  - bloco visível, mas a consulta falhou ou veio sem o número: o cartão fica "Não carregou" (`estado: 'naoCarregou'`);
 *  - consulta que respondeu com nulo de PERMISSÃO (as quatro contagens de atualização do `/painel`, nulas sem `ATUALIZACAO_LER` +
 *    `ALUNO_SENSIVEL_LER`): o cartão diz "Sem permissão" (`estado: 'semPermissao'`), neutro, sem número, sem abrir lista;
 *  - `null` de dado ausente nunca vira zero (a API devolve 0 para a consulta válida e vazia, 13/11);
 *    zero de verdade fica em cinza com o "0" (`enfase: 'zero'`); o indisponível diz o motivo em palavras (D5 e D14 de
 *    `docs/planos/cores-de-destaque.md`).
 */

// ---- Blocos ----

export const TITULOS_DOS_BLOCOS: Record<BlocoDoPainelId, string> = {
  treinando: 'Treinando agora',
  semRegistro: 'Sem registro',
  atualizacoes: 'Atualizações',
  interessados: 'Interessados',
  treinos: 'Treinos',
  pastas: 'Pastas',
  agenda: 'Agenda',
  financeiro: 'Financeiro',
  recebido: 'Recebido e lançamentos',
  alunos: 'Alunos',
  aniversarios: 'Aniversários',
  notas: TITULO_DAS_NOTAS,
  satisfacao: 'Satisfação',
};

/** Frase pequena do "Editar" sob o nome de cada bloco. */
export const DESCRICOES_DOS_BLOCOS: Record<BlocoDoPainelId, string> = {
  treinando: 'Quem está com o treino aberto, atualizado sozinho',
  semRegistro: 'Alunos que pararam de registrar treino',
  atualizacoes: 'Para revisar, atrasadas e próximos 7 dias',
  interessados: 'Novos, retornos e em contato ou negociação',
  treinos: 'Concluídos, recordes e trocas para ver dos últimos 7 dias, sem registro (atalho)',
  pastas: 'A renovar em 7 dias e sem pasta com período',
  agenda: 'Calendário do mês, próximos 30 dias e prazos',
  financeiro: 'Vencidas, vencendo e recebido no mês',
  recebido: 'Gráfico de barras dos últimos 6 meses',
  alunos: 'Rosca: ativos com e sem acesso, inativos',
  aniversarios: 'Quem faz aniversário nos próximos dias.',
  notas: 'Notas dos alunos nos exercícios que você ainda não abriu.',
  satisfacao: 'Avaliações dos alunos que precisam de atenção.',
};

// ---- Textos fixos (protótipo) ----

export const FRASE_INICIO_SEM_ALUNOS = 'Os números da consultoria (atualizações, treinos, pastas e o resto) aparecem aqui quando houver alunos.';
export const MOTIVO_EDITAR_SEM_ALUNOS = 'O painel aparece quando houver alunos.';
export const FRASE_NENHUM_BLOCO = 'Nenhum bloco ligado. Use "Editar" para escolher o que aparece aqui.';
export const NOTA_SEM_RETORNO = 'Concluídos e recordes aparecem com o "Concluir treino" ligado.';
export const PERIODO_DOS_TREINOS = 'Últimos 7 dias';
export const SO_OS_MEUS = 'Só os meus alunos';
export const TEXTO_NAO_CARREGOU = 'Não carregou';
/**
 * Sob o bloco Financeiro: vencidas e vencendo só enxergam o que já foi gerado. Continua verdadeiro com a geração todo mês (D1,
 * rotina diária): o texto não promete nada além das cobranças que existem.
 */
export const NOTA_FINANCEIRO_GERADAS = 'Vencidas e vencendo consideram só as cobranças já geradas.';
/** Nulo de permissão: o servidor não deixou contar. Não é falha (sem "Tentar de novo") nem zero. */
export const TEXTO_SEM_PERMISSAO = 'Sem permissão';

/**
 * Início sem alunos: nenhum aluno ativo nem inativo. Recebe o `/painel` de **Todos** (`meus=false`): com "Meus", um
 * membro sem alunos próprios veria a consultoria inteira como vazia. `/painel` que falhou, está carregando ou veio nulo NÃO
 * é "sem alunos" (devolve `false`).
 */
export function inicioSemAlunos(painelDeTodos: Pick<PainelTreinador, 'alunosAtivos' | 'alunosInativos'> | null | undefined): boolean {
  if (!painelDeTodos) return false;
  return painelDeTodos.alunosAtivos === 0 && painelDeTodos.alunosInativos === 0;
}

/**
 * Por que o "Editar" fica desligado (`undefined` = liberado). Só a consultoria sem alunos desliga: o painel nem aparece.
 * Sem internet NÃO desliga: a lista do que a edição oferece sai do perfil salvo da sessão (`blocoDisponivel`: permissões,
 * `pagamentosHabilitados`), a preferência mora só no aparelho e o conteúdo de cada bloco continua mostrando o próprio estado
 * de erro ou sem conexão; a edição só mexe na ordem, no tamanho e na visibilidade.
 */
export function motivoDoEditar(semAlunos: boolean): string | undefined {
  return semAlunos ? MOTIVO_EDITAR_SEM_ALUNOS : undefined;
}

// ---- Contexto e disponibilidade ----

/** O que o painel precisa saber da sessão: `useSessao()` entrega os três. */
export interface ContextoDoPainel {
  pode: (codigo: string) => boolean;
  /** Chave do `/eu`: o financeiro está ligado na plataforma. */
  pagamentosHabilitados: boolean;
  /** Chave do `/eu`: "Concluir treino" ligado. */
  retornoHabilitado: boolean;
  /** Chave do `/eu`: regras de atenção ligadas (o aviso de nota no treino vem delas); ausente = desligadas. */
  regrasAtencaoHabilitada?: boolean;
}

/**
 * O bloco existe para esta pessoa? Permissões de cada fonte hoje: `/painel` pede `PAINEL_VER` (o Início inteiro já pede);
 * Atualizações, `ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER` (as duas; sem elas o `/painel` devolve as quatro contagens nulas, nunca 0);
 * Interessados, `INSCRICAO_LER`; Treinos, `REGISTRO_LER` + `ALUNO_LER`; Pastas, `TREINO_LER` + `ALUNO_LER`; Agenda,
 * `AGENDA_LER`; Financeiro e Recebido, `pagamentosHabilitados` + `FINANCEIRO_LER`; Alunos (rosca), `ALUNO_LER`;
 * Aniversários, `ALUNO_LER` (a lista tem consulta própria, fora do `/painel`); Notas para ver, `PAINEL_VER` + `REGISTRO_LER` +
 * `ALUNO_SENSIVEL_LER` (sem ela a nota não tem texto nem "Visto", e a lista nunca esvaziaria) com o retorno e as regras de
 * atenção ligados (os avisos vêm das regras; o "Ver treino" e o "Visto" exigem o retorno).
 */
export function blocoDisponivel(id: BlocoDoPainelId, ctx: ContextoDoPainel): boolean {
  const { pode } = ctx;
  switch (id) {
    // A presença nasce do treino em andamento do app, que só existe com o "Concluir treino" ligado.
    case 'treinando': return pode('PAINEL_VER') && pode('REGISTRO_LER') && pode('ALUNO_LER') && ctx.retornoHabilitado;
    case 'atualizacoes': return pode('PAINEL_VER') && pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER');
    case 'interessados': return pode('INSCRICAO_LER');
    // "Sem registro" vem do mesmo `/painel` do Treinos: as mesmas permissões (o servidor só manda a lista com `REGISTRO_LER`).
    case 'semRegistro':
    case 'treinos': return pode('PAINEL_VER') && pode('REGISTRO_LER') && pode('ALUNO_LER');
    case 'pastas': return pode('PAINEL_VER') && pode('TREINO_LER') && pode('ALUNO_LER');
    case 'agenda': return pode('AGENDA_LER');
    case 'financeiro':
    case 'recebido': return ctx.pagamentosHabilitados && pode('FINANCEIRO_LER');
    case 'alunos': return pode('PAINEL_VER') && pode('ALUNO_LER');
    case 'aniversarios': return pode('ALUNO_LER');
    case 'notas': return pode('PAINEL_VER') && pode('REGISTRO_LER') && pode('ALUNO_SENSIVEL_LER') && ctx.retornoHabilitado && !!ctx.regrasAtencaoHabilitada;
    // O painel da pesquisa de satisfação é da consultoria toda (sem "Meus"): precisa de SATISFACAO_LER além do painel.
    case 'satisfacao': return pode('PAINEL_VER') && pode('SATISFACAO_LER');
  }
}

/** Blocos que a pessoa pode ver, na ordem da preferência (inclui os escondidos: é a lista do "Editar"). */
export function blocosPermitidos(ctx: ContextoDoPainel, pref: PainelDoInicioPreferido = PAINEL_DO_INICIO_PADRAO): BlocoDoPainelId[] {
  return pref.ordem.filter((id) => blocoDisponivel(id, ctx));
}

/** Blocos que aparecem no painel: permitidos e não escondidos, na ordem da preferência. */
export function blocosVisiveis(ctx: ContextoDoPainel, pref: PainelDoInicioPreferido = PAINEL_DO_INICIO_PADRAO): BlocoDoPainelId[] {
  return blocosPermitidos(ctx, pref).filter((id) => !pref.escondidos.includes(id));
}

export interface BlocoParaEditar {
  id: BlocoDoPainelId;
  titulo: string;
  descricao: string;
  /** Aparece no Início (fora de "Adicionar blocos"). */
  ligado: boolean;
  /** Posição entre os que aparecem (1 a N) e o total, para "posição 2 de 7"; `null` no bloco oculto. */
  posicao: number | null;
  total: number;
  podeSubir: boolean;
  podeDescer: boolean;
  /** Tamanho que vale (o escolhido ou o de fábrica). */
  tamanho: TamanhoDoBloco;
  /** Opções além do tamanho (só os aniversários, hoje); ausente = o bloco não tem. */
  opcoes?: OpcaoDoBloco[];
}

/** Uma opção do bloco na edição: o que a pessoa escolhe, os valores com rótulo e o que vale agora. */
export interface OpcaoDoBloco {
  chave: 'dias';
  rotulo: string;
  valores: { valor: number; rotulo: string }[];
  atual: number;
}

export const ROTULO_DOS_DIAS_DO_ANIVERSARIO = 'Mostrar aniversários de';
export const rotuloDosDiasDoAniversario = (n: number): string => (n === 0 ? 'Só hoje' : `${n} dias`);

/** Janela dos aniversários que vale (a escolhida no bloco ou 7). */
export function diasDoBlocoAniversarios(pref: Pick<PainelDoInicioPreferido, 'opcoes'>): DiasDoAniversario {
  return pref.opcoes?.aniversarios?.dias ?? DIAS_PADRAO_DO_ANIVERSARIO;
}

function opcoesDoBloco(id: BlocoDoPainelId, pref: PainelDoInicioPreferido): OpcaoDoBloco[] | undefined {
  if (id !== 'aniversarios') return undefined;
  return [{
    chave: 'dias', rotulo: ROTULO_DOS_DIAS_DO_ANIVERSARIO, atual: diasDoBlocoAniversarios(pref),
    valores: OPCOES_DIAS_ANIVERSARIO.map((valor) => ({ valor, rotulo: rotuloDosDiasDoAniversario(valor) })),
  }];
}

/**
 * O "Editar": todos os blocos permitidos, na ordem. Subir e Descer andam entre os que **aparecem** (trocar de lugar com
 * um oculto não mudaria nada na tela); o oculto fica em "Adicionar blocos" e guarda o lugar (a tela o põe no fim ao adicionar).
 */
export function blocosParaEditar(ctx: ContextoDoPainel, pref: PainelDoInicioPreferido): BlocoParaEditar[] {
  const visiveis = blocosVisiveis(ctx, pref);
  return blocosPermitidos(ctx, pref).map((id) => {
    const i = visiveis.indexOf(id);
    return {
      id, titulo: TITULOS_DOS_BLOCOS[id], descricao: DESCRICOES_DOS_BLOCOS[id], ligado: i >= 0,
      posicao: i >= 0 ? i + 1 : null, total: visiveis.length, podeSubir: i > 0, podeDescer: i >= 0 && i < visiveis.length - 1,
      tamanho: tamanhoDoBloco(id, pref.tamanhos),
      ...(id === 'aniversarios' ? { opcoes: opcoesDoBloco(id, pref) } : {}),
    };
  });
}

const copia = (pref: PainelDoInicioPreferido): PainelDoInicioPreferido => ({
  ordem: [...pref.ordem], escondidos: [...pref.escondidos], meus: { ...pref.meus }, tamanhos: { ...pref.tamanhos },
  opcoes: pref.opcoes?.aniversarios ? { aniversarios: { ...pref.opcoes.aniversarios } } : {},
});

/** Mostra (`true`, o "Adicionar" de "Adicionar blocos") ou oculta um bloco. Id desconhecido não muda nada; o resto é preservado. */
export function mostrarBloco(pref: PainelDoInicioPreferido, id: BlocoDoPainelId, mostrar: boolean): PainelDoInicioPreferido {
  if (!ehBlocoDoPainel(id)) return pref;
  const sem = pref.escondidos.filter((x) => x !== id);
  return { ...copia(pref), escondidos: mostrar ? sem : [...sem, id] };
}

/**
 * Leva um bloco para a posição `destino` (0 a N−1) entre `permitidos` (a tela passa os que aparecem). Só as vagas desses
 * blocos mudam: o oculto e o que a pessoa não vê (outro perfil, permissão que pode voltar) ficam no mesmo lugar.
 */
export function moverBlocoPara(pref: PainelDoInicioPreferido, id: BlocoDoPainelId, destino: number, permitidos: readonly BlocoDoPainelId[]): PainelDoInicioPreferido {
  const entre = pref.ordem.filter((x) => permitidos.includes(x));
  const i = entre.indexOf(id);
  if (i < 0 || destino < 0 || destino >= entre.length || destino === i) return pref;
  const nova = entre.filter((x) => x !== id);
  nova.splice(destino, 0, id);
  let k = 0;
  return { ...copia(pref), ordem: pref.ordem.map((x) => (permitidos.includes(x) ? nova[k++] : x)) };
}

/** Sobe (`-1`) ou desce (`1`) um bloco entre `permitidos`: troca com o vizinho, sem mexer nos outros. */
export function moverBloco(pref: PainelDoInicioPreferido, id: BlocoDoPainelId, sentido: -1 | 1, permitidos: readonly BlocoDoPainelId[]): PainelDoInicioPreferido {
  const i = pref.ordem.filter((x) => permitidos.includes(x)).indexOf(id);
  return i < 0 ? pref : moverBlocoPara(pref, id, i + sentido, permitidos);
}

/** Escolhe o tamanho do bloco. O de fábrica não fica gravado (some da preferência); valor fora de 1 a 3 não muda nada. */
export function redimensionarBloco(pref: PainelDoInicioPreferido, id: BlocoDoPainelId, tamanho: TamanhoDoBloco): PainelDoInicioPreferido {
  if (!ehBlocoDoPainel(id) || !ehTamanhoDoBloco(tamanho)) return pref;
  const tamanhos = { ...pref.tamanhos };
  if (tamanho === TAMANHO_PADRAO_DO_BLOCO[id]) delete tamanhos[id];
  else tamanhos[id] = tamanho;
  return { ...copia(pref), tamanhos };
}

/**
 * Escolhe uma opção do bloco. Fica gravada por inteiro, até no valor padrão (assim o `diasAniversario` antigo não é migrado
 * de novo depois de "Restaurar padrão"). Bloco sem essa opção, chave desconhecida ou valor fora do conjunto não mudam nada.
 */
export function definirOpcaoDoBloco(pref: PainelDoInicioPreferido, bloco: BlocoDoPainelId, chave: OpcaoDoBloco['chave'], valor: number): PainelDoInicioPreferido {
  if (bloco !== 'aniversarios' || chave !== 'dias' || !ehDiasDoAniversario(valor)) return pref;
  return { ...copia(pref), opcoes: { aniversarios: { dias: valor } } };
}

/** "Restaurar padrão": ordem, ocultos, tamanhos, opções e Todos/Meus de fábrica, numa cópia nova (o rascunho pode mexer nela). */
export function restaurarPadrao(): PainelDoInicioPreferido {
  return copia(PAINEL_DO_INICIO_PADRAO);
}

// ---- Barra da edição ----

/** Menor número de blocos que mudaram de lugar: os que não estão na maior subsequência da ordem salva que o rascunho manteve. */
function blocosMovidos(salvo: readonly BlocoDoPainelId[], rascunho: readonly BlocoDoPainelId[]): number {
  const seq = rascunho.filter((id) => salvo.includes(id)).map((id) => salvo.indexOf(id));
  const maior: number[] = [];
  seq.forEach((v, i) => {
    maior[i] = 1 + Math.max(0, ...seq.slice(0, i).map((w, j) => (w < v ? maior[j] : 0)));
  });
  return seq.length - Math.max(0, ...maior);
}

/**
 * Alterações do rascunho sobre o que está salvo, para a barra de baixo. Cada mudança conta uma vez: bloco movido (subir um
 * bloco é uma alteração, não quantas vagas mudaram), mostrado ou ocultado, tamanho, Todos/Meus gravado (o "Restaurar
 * padrão" o limpa) e opção diferentes. Compara o valor que
 * vale (o de fábrica e o gravado igual a ele não contam).
 */
export function contarAlteracoes(salvo: PainelDoInicioPreferido, rascunho: PainelDoInicioPreferido): number {
  let n = blocosMovidos(salvo.ordem, rascunho.ordem);
  for (const id of BLOCOS_DO_PAINEL) {
    if (salvo.escondidos.includes(id) !== rascunho.escondidos.includes(id)) n++;
    if (tamanhoDoBloco(id, salvo.tamanhos) !== tamanhoDoBloco(id, rascunho.tamanhos)) n++;
  }
  for (const id of BLOCOS_DO_PAINEL) if (salvo.meus[id] !== rascunho.meus[id]) n++;
  if (diasDoBlocoAniversarios(salvo) !== diasDoBlocoAniversarios(rascunho)) n++;
  return n;
}

export function textoDaBarra(alteracoes: number): string {
  if (alteracoes <= 0) return 'Nenhuma alteração ainda';
  return alteracoes === 1 ? '1 alteração' : `${alteracoes} alterações`;
}

/** Anúncio ao mover: "Agenda, posição 3 de 8" (posição entre os blocos que aparecem, de 1 a N). */
export const textoDaPosicao = (titulo: string, posicao: number, total: number): string => `${titulo}, posição ${posicao} de ${total}`;

// ---- Fontes (o que a tela já carregou) ----

/** Estado de uma consulta, como a tela a entrega. */
export type Fonte<T> =
  | { situacao: 'carregando' }
  | { situacao: 'falhou' }
  /** O recurso está desligado na plataforma (503 `RETORNO_INDISPONIVEL`, `FINANCEIRO_INDISPONIVEL` ou `RECEBIMENTO_ONLINE_INDISPONIVEL`): não é erro. O retorno some; o financeiro diz "Recurso desativado". */
  | { situacao: 'desligada' }
  | { situacao: 'pronta'; dados: T };

export const FONTE_CARREGANDO: Fonte<never> = { situacao: 'carregando' };
export const FONTE_FALHOU: Fonte<never> = { situacao: 'falhou' };
export const FONTE_DESLIGADA: Fonte<never> = { situacao: 'desligada' };
export const fontePronta = <T>(dados: T): Fonte<T> => ({ situacao: 'pronta', dados });

/**
 * Converte o retorno do `useCarregar` (`dados`, `erro`, `carregando`) em `Fonte`. Erro: o 503 `RETORNO_INDISPONIVEL` ou o do
 * financeiro desligado (`FINANCEIRO_INDISPONIVEL`) é `desligada`, o resto é `falhou`. Dados `null` (consulta que o chamador engoliu) também é `falhou`. Sem dados, sem erro e
 * ainda carregando: `carregando`. Consulta que a tela não fez (chave nula) é `falhou`: não pedir o que não aparece.
 */
export function fonteDaConsulta<T>(c: { dados?: T | null; erro?: unknown; carregando?: boolean }): Fonte<T> {
  if (c.erro !== undefined && c.erro !== null) return ehRetornoDesligado(c.erro) || ehFinanceiroDesligado(c.erro) ? FONTE_DESLIGADA : FONTE_FALHOU;
  if (c.dados !== undefined && c.dados !== null) return fontePronta(c.dados);
  if (c.dados === undefined && c.carregando) return FONTE_CARREGANDO;
  return FONTE_FALHOU;
}

/**
 * Lista de uma Folha do painel. Carregando não é falha: a Folha mostra o esqueleto, sem os números da consulta
 * anterior e sem o alerta de erro. Falha, recurso desligado ou dado que não monta a lista viram `falhou`.
 */
export function listaDaFolha<T>(
  fonte: Fonte<T>,
  montar: (dados: T) => FolhaDoPainel | null,
): { situacao: 'carregando' | 'falhou' | 'pronta'; dados: FolhaDoPainel | null } {
  if (fonte.situacao === 'carregando') return { situacao: 'carregando', dados: null };
  if (fonte.situacao !== 'pronta') return { situacao: 'falhou', dados: null };
  const dados = montar(fonte.dados);
  return dados ? { situacao: 'pronta', dados } : { situacao: 'falhou', dados: null };
}

export interface FontesDoPainel {
  /** `GET /painel?meus=&dias=` do escopo do bloco. */
  painel?: Fonte<PainelTreinador>;
  /** `GET /inscricoes/contagens` do escopo do bloco. */
  interessados?: Fonte<ContagensInscricoes>;
  /** `GET /recordes/semana?meus=`. */
  recordes?: Fonte<RecordesDaSemana>;
  /** `GET /trocas-de-exercicio/pendentes?meus=`. */
  trocas?: Fonte<TrocasPendentes>;
  /**
   * A agenda em lista (compromissos, eventos e aniversariantes; `treinador/painel/useAgendaDoInicio`,
   * consulta própria da tela, fora das vagas): só a situação importa aqui.
   */
  agenda?: Fonte<unknown>;
  /** `GET /financeiro/inadimplentes/por-aluno?meus=` (página 0: só `cobrancas` e `valorTotalCentavos` importam). */
  inadimplentes?: Fonte<PaginaInadimplentes>;
  /** `GET /financeiro/painel` do período {@link periodoDoFinanceiroNoPainel} e do escopo do bloco. */
  financeiro?: Fonte<PainelFinanceiro>;
  /** `GET /alunos/aniversariantes?dias=&meus=` (consulta própria da tela, fora das vagas): só a situação importa aqui. */
  aniversarios?: Fonte<unknown>;
  /** `GET /painel/treinando-agora?meus=` (consulta própria da tela, a cada 30 s): só a situação importa aqui. */
  treinando?: Fonte<unknown>;
  /** `GET /notas-de-exercicio/avisos?meus=`: só a situação importa aqui; a lista é o corpo do bloco. */
  notas?: Fonte<AvisosDeNotaNoTreino>;
  /** `GET /satisfacao/painel` dos últimos 30 dias, sem "Meus": da consultoria toda, ou só dos próprios alunos no perfil com a trava. */
  satisfacao?: Fonte<PainelDaSatisfacao>;
  /** `GET /atualizacoes/pagina?situacao=PARA_REVISAR` (página 0): a lista do bloco Atualizações, só com `linhas` > 0. */
  revisar?: Fonte<PaginaDeAtualizacoes>;
  /** `GET /comunidade/desafios/tentativas` (sem "Meus"): só o `total` importa aqui. */
  validacao?: Fonte<FilaDeValidacao>;
}

// ---- Consultas ----

export type ConsultaDoPainel =
  | { fonte: 'painel'; meus: boolean; dias: number }
  | { fonte: 'interessados'; meus: boolean }
  | { fonte: 'recordes'; meus: boolean }
  | { fonte: 'trocas'; meus: boolean }
  | { fonte: 'notas'; meus: boolean; dias: number }
  | { fonte: 'satisfacao'; meus: false; de: string; ate: string }
  | { fonte: 'inadimplentes'; meus: boolean }
  | { fonte: 'revisar'; meus: boolean }
  | { fonte: 'validacao'; meus: false }
  | { fonte: 'financeiro'; meus: boolean; de: string; ate: string };

/** Chave estável da consulta: dois blocos com a mesma chave compartilham a resposta (uma chamada só). */
export function chaveDaConsulta(c: ConsultaDoPainel): string {
  switch (c.fonte) {
    case 'painel': return `painel:${c.meus ? 'meus' : 'todos'}:${c.dias}`;
    case 'interessados': return `interessados:${c.meus ? 'meus' : 'todos'}`;
    case 'recordes': return `recordes:${c.meus ? 'meus' : 'todos'}`;
    case 'trocas': return `trocas:${c.meus ? 'meus' : 'todos'}`;
    case 'notas': return `notas:${c.meus ? 'meus' : 'todos'}:${c.dias}`;
    case 'satisfacao': return `satisfacao:${c.de}:${c.ate}`;
    case 'inadimplentes': return `inadimplentes:${c.meus ? 'meus' : 'todos'}`;
    case 'revisar': return `revisar:${c.meus ? 'meus' : 'todos'}`;
    case 'validacao': return 'validacao';
    case 'financeiro': return `financeiro:${c.meus ? 'meus' : 'todos'}:${c.de}:${c.ate}`;
  }
}

/** Período das barras e do "Recebido no mês": os 6 meses que terminam no mês corrente (o mesmo padrão da API). */
export function periodoDoFinanceiroNoPainel(hoje: string): { de: string; ate: string } {
  return periodoDoPainel('6m', hoje);
}

export interface OpcoesDoBloco {
  meus: boolean;
  /** Preferência `diasSemRegistro`. */
  dias: number;
  /** Preferência `graficos`: desligado, os gráficos vêm sem desenho (`desenhar: false`) e fica a lista. */
  graficos: boolean;
  /** Hoje de Brasília (`hojeEmBrasilia()`), AAAA-MM-DD. */
  hoje: string;
  /** Id do usuário da sessão (para o "Meus" da Agenda). */
  usuarioId: string | null;
  /** O filtro "Período" do bloco Notas para ver; ausente = 14. */
  diasDasNotas?: number;
  /** "Mostrar aniversários de" do bloco ({@link diasDoBlocoAniversarios}); ausente = 7. */
  diasDoAniversario?: number;
  /** Quantas agendas o filtro do bloco Agenda esconde (entram no número do funil); ausente = 0. */
  agendasEscondidas?: number;
  /** Linhas das listas com nomes dos blocos (`linhasNasListasDoInicio`); ausente ou 0 = só os cartões, e o pedido da lista não sai. */
  linhas?: number;
}

/** A fila "Para validar" dos campeonatos: a mesma consulta no bloco Atualizações e no Próximo passo. */
export const CONSULTA_DA_VALIDACAO: ConsultaDoPainel = { fonte: 'validacao', meus: false };
/** A aba Campeonatos com a fila já aberta. */
export const ENDERECO_DA_VALIDACAO = '/treinador/comunidade?aba=desafios&validar=1';

/** As consultas que o bloco precisa agora (vazio se o bloco não existe para a pessoa). */
export function consultasDoBloco(id: BlocoDoPainelId, ctx: ContextoDoPainel, o: OpcoesDoBloco): ConsultaDoPainel[] {
  if (!blocoDisponivel(id, ctx)) return [];
  const { meus } = o;
  switch (id) {
    // A lista "Para revisar" (tela alta e larga) é o único pedido a mais das listas: as outras vêm do `/painel` e dos inadimplentes.
    case 'atualizacoes': {
      const lista: ConsultaDoPainel[] = [{ fonte: 'painel', meus, dias: o.dias }];
      if (o.linhas) lista.push({ fonte: 'revisar', meus });
      if (ctx.pode('COMUNIDADE_MODERAR')) lista.push(CONSULTA_DA_VALIDACAO);
      return lista;
    }
    case 'semRegistro':
    case 'pastas':
    case 'alunos': return [{ fonte: 'painel', meus, dias: o.dias }];
    case 'interessados': return [{ fonte: 'interessados', meus }];
    case 'treinos': {
      const lista: ConsultaDoPainel[] = [{ fonte: 'painel', meus, dias: o.dias }];
      if (ctx.retornoHabilitado) lista.push({ fonte: 'recordes', meus });
      // A troca "só hoje" vem das séries: não depende do "Concluir treino".
      lista.push({ fonte: 'trocas', meus });
      return lista;
    }
    case 'financeiro': {
      const lista: ConsultaDoPainel[] = [{ fonte: 'financeiro', meus, ...periodoDoFinanceiroNoPainel(o.hoje) }];
      // `/financeiro/inadimplentes/por-aluno` pede também `ALUNO_LER`; sem ela o cartão Vencidas nem existe.
      if (ctx.pode('ALUNO_LER')) lista.push({ fonte: 'inadimplentes', meus });
      return lista;
    }
    case 'recebido': return [{ fonte: 'financeiro', meus, ...periodoDoFinanceiroNoPainel(o.hoje) }];
    case 'notas': return [{ fonte: 'notas', meus, dias: o.diasDasNotas ?? DIAS_DOS_AVISOS }];
    case 'satisfacao': {
      const p = periodoDaChave('30', o.hoje);
      return [{ fonte: 'satisfacao', meus: false, de: p.de ?? o.hoje, ate: p.ate ?? o.hoje }];
    }
    // O calendário e a lista têm consulta própria (`useAgendaDoInicio`); aqui só as contagens do resumo de prazos
    // (`dominio/resumoDaAgendaDoInicio`), quase sempre a mesma consulta dos blocos do Financeiro.
    case 'agenda': return blocoDisponivel('recebido', ctx) ? [{ fonte: 'financeiro', meus, ...periodoDoFinanceiroNoPainel(o.hoje) }] : [];
    // A lista de aniversariantes tem consulta própria, fora das vagas do painel.
    case 'aniversarios': return [];
    // Consulta própria, renovada a cada 30 s (`treinador/treinoAoVivo/useCarregarAoVivo`).
    case 'treinando': return [];
  }
}

// ---- Cartões ----

export type DestinoDoCartao =
  | { tipo: 'endereco'; href: string }
  /** Abre uma `Folha` (use {@link folhaSemRegistro}, {@link folhaPastasARenovar}, {@link folhaRecordes} ou {@link folhaTrocas}). */
  | { tipo: 'folha'; folha: FolhaDoPainelId };

export type FolhaDoPainelId = 'semRegistro' | 'pastasARenovar' | 'recordes' | 'trocas';

export interface CartaoDoPainel {
  chave: string;
  /** Rótulo curto do cartão ("Para revisar"). */
  rotulo: string;
  /**
   * `valor`: número disponível; `naoCarregou`: consulta falhou ou veio sem o número ("Não carregou" escrito); `semPermissao`:
   * o servidor devolveu nulo por falta de permissão ("Sem permissão", sem abrir lista nem "Atualizar"); `desativado`: o recurso está
   * desligado na plataforma ("Recurso desativado", sem abrir lista nem "Atualizar"); `carregando`.
   * Não há "—" solto no Início: o que falta diz por quê em palavras (D14).
   */
  estado: 'valor' | 'naoCarregou' | 'semPermissao' | 'desativado' | 'carregando';
  /** Contagem, ou centavos quando `moeda`. `null` fora de `estado: 'valor'`. */
  valor: number | null;
  /** O que a tela escreve: "12", "R$ 1.240" (sem centavos), "Não carregou", "—" ou "…". */
  texto: string;
  moeda: boolean;
  /** Linha pequena sob o número ("4 cobranças", "1 atrasado · 1 para hoje"). */
  detalhe: string | null;
  /** Cor do número (D6 de `cores-de-destaque.md`): a função quando há valor positivo; zero e sem dado `apagado`. */
  enfase: EnfaseDoNumero;
  /** Rótulo do leitor de tela (valor completo em R$ com centavos). */
  falado: string;
  /** `null` quando não dá para abrir (Folha sem dados). */
  destino: DestinoDoCartao | null;
  /** Ocupa a linha inteira da grade de cartões. */
  largo: boolean;
}

/** R$ sem centavos, arredondado (R$ 1.240,60 → "R$ 1.241"); o valor completo vai no `falado`. Sem `Intl` (Hermes). */
export function reaisSemCentavos(centavos: number): string {
  const reais = Math.round(Math.abs(centavos) / 100);
  return `${centavos < 0 && reais > 0 ? '-' : ''}R$\u00a0${String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

const ehNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

interface EntradaDeCartao {
  chave: string;
  rotulo: string;
  /** Nome completo, para o leitor de tela ("Atualizações para revisar"). */
  nome: string;
  situacao: Fonte<unknown>['situacao'];
  valor: number | null | undefined;
  /** Função da cor do número (D6); `null` = neutro. */
  destaque: FuncaoDeDestaque | null;
  destino: DestinoDoCartao | null;
  moeda?: boolean;
  largo?: boolean;
  detalhe?: string | null;
  detalheFalado?: string | null;
  /** O cartão abre Folha: o leitor de tela avisa. */
  abreLista?: boolean;
  /** `null` com a consulta pronta é falta de permissão (contrato do `/painel`), não falha: "Sem permissão". */
  nuloEPermissao?: boolean;
}

function cartao(e: EntradaDeCartao): CartaoDoPainel {
  const base = { chave: e.chave, rotulo: e.rotulo, moeda: !!e.moeda, largo: !!e.largo };
  if (e.situacao === 'carregando') {
    return { ...base, estado: 'carregando', valor: null, texto: '…', detalhe: null, enfase: 'indisponivel', falado: `${e.nome}: carregando`, destino: e.destino };
  }
  if (e.situacao === 'desligada') {
    return { ...base, estado: 'desativado', valor: null, texto: TEXTO_RECURSO_DESATIVADO, detalhe: null, enfase: 'indisponivel', falado: `${e.nome}: ${TEXTO_RECURSO_DESATIVADO.toLowerCase()}`, destino: null };
  }
  if (e.situacao === 'pronta' && e.valor === null && e.nuloEPermissao) {
    return { ...base, estado: 'semPermissao', valor: null, texto: TEXTO_SEM_PERMISSAO, detalhe: null, enfase: 'indisponivel', falado: `${e.nome}: ${TEXTO_SEM_PERMISSAO.toLowerCase()}`, destino: null };
  }
  if (e.situacao !== 'pronta' || !ehNumero(e.valor)) {
    // Folha sem dados não abre; a lista de endereço continua valendo.
    const destino = e.destino?.tipo === 'folha' ? null : e.destino;
    return { ...base, estado: 'naoCarregou', valor: null, texto: TEXTO_NAO_CARREGOU, detalhe: null, enfase: 'indisponivel', falado: `${e.nome}: não carregou`, destino };
  }
  const texto = e.moeda ? reaisSemCentavos(e.valor) : milhares(Math.round(e.valor));
  const falado = e.moeda ? centavosParaTela(e.valor) : milhares(Math.round(e.valor));
  const aviso = e.abreLista && e.destino ? '. Abre a lista' : '';
  return {
    ...base, estado: 'valor', valor: e.valor, texto, detalhe: e.detalhe ?? null,
    enfase: enfaseDoNumero(e.destaque, e.valor),
    falado: `${e.nome}: ${falado}${e.detalheFalado ? `, ${e.detalheFalado}` : ''}${aviso}`,
    destino: e.destino,
  };
}

// ---- Endereços ----

function comConsulta(base: string, ...params: (string | false | null | undefined)[]): string {
  const q = params.filter((p): p is string => !!p).join('&');
  return q ? `${base}${base.includes('?') ? '&' : '?'}${q}` : base;
}

const meusQ = (meus: boolean) => meus && 'meus=true';

/**
 * Lista de alunos já filtrada (`dominio/filtrosDeAlunos`, filtros no endereço). O Meus/Todos vai sempre explícito
 * (`meus=true` ou `meus=false`): sem ele, quem não tem acesso total abriria a lista nos próprios alunos mesmo vindo de um
 * bloco em Todos.
 */
export function listaDeAlunos(meus: boolean, ...filtros: (string | false | null | undefined)[]): string {
  return comConsulta('/treinador/alunos', ...filtros, meus ? 'meus=true' : 'meus=false');
}

/** Destino do quadro "Concluídos" (Frente 5): a lista de treinos concluídos no mesmo escopo do bloco, com o Meus/Todos explícito. */
export const enderecoDosConcluidos = (meus: boolean) => comConsulta('/treinador/treinos-concluidos', meus ? 'meus=true' : 'meus=false');

/** As cobranças a vencer de hoje a hoje + 7 (o cartão "Vencendo em 7 dias" e o resumo da Agenda). */
export const enderecoDasCobrancasEm7Dias = (meus: boolean) => comConsulta('/treinador/financeiro', 'aba=cobrancas', 'situacao=A_VENCER', 'vencimento=PROXIMOS_7_DIAS', meusQ(meus));

/** Destino do ícone "abrir a tela" da faixa de cada bloco; nulo = o bloco não tem tela própria (Notas para ver: a lista é o bloco). */
export function enderecoDoBloco(id: Exclude<BlocoDoPainelId, 'notas' | 'treinando'>, meus: boolean): string;
export function enderecoDoBloco(id: BlocoDoPainelId, meus: boolean): string | null;
export function enderecoDoBloco(id: BlocoDoPainelId, meus: boolean): string | null {
  switch (id) {
    case 'atualizacoes': return comConsulta('/treinador/atualizacoes', meusQ(meus));
    case 'interessados': return comConsulta('/treinador/interessados', meusQ(meus));
    case 'treinos':
    case 'pastas':
    case 'alunos':
    case 'aniversarios': return listaDeAlunos(meus);
    case 'agenda': return comConsulta('/treinador/agenda', 'visao=semana', meusQ(meus));
    case 'financeiro': return comConsulta('/treinador/financeiro', meusQ(meus));
    // As barras vêm do mesmo `/financeiro/painel` da Visão geral, que respeita `?meus=`; a aba Movimentações não filtra por aluno.
    case 'recebido': return comConsulta('/treinador/financeiro', 'aba=visao', meusQ(meus));
    case 'semRegistro': return enderecoDoSemRegistro(meus);
    case 'notas':
    case 'treinando': return null;
    case 'satisfacao': return comConsulta('/treinador/satisfacao', 'periodo=30');
  }
}

// ---- Gráficos ----

export type TomDaRosca = 'forte' | 'medio' | 'suave';

export interface FatiaDaRosca {
  chave: 'comAcesso' | 'semAcesso' | 'inativos';
  rotulo: string;
  valor: number;
  /** Graduação de cinza (`forte` > `medio` > `suave`): a rosca é neutra, sem cor onde não há situação (25/11). */
  cor: TomDaRosca;
  /** Fração do total (0 a 1) e onde começa (0 a 1, a partir do topo, sentido horário). */
  fracao: number;
  inicio: number;
  /** A lista de alunos filtrada por esta fatia (o item da legenda é o link). */
  href: string;
}

export interface RoscaDoPainel {
  tipo: 'rosca';
  titulo: string;
  /** Ativos + inativos. */
  total: number;
  fatias: FatiaDaRosca[];
  /** Preferência `graficos` desligada: só a lista (legenda/tabela), sem desenhar o anel. */
  desenhar: boolean;
  /** Sem nenhum aluno: não há o que desenhar. */
  vazia: boolean;
  resumo: string;
  /** Texto alternativo do desenho, para o leitor de tela. */
  descricao: string;
}

export type SerieDaBarra = 'recebido' | 'lancamentos';
/** Verde do recebido das cobranças (`sucesso`) e verde mais claro da entrada avulsa (`corDaEntradaAvulsa` em `tema/tokens`). */
export type CorDaBarra = 'verde' | 'verdeClaro';
/** Meses que o gráfico mostra no mínimo: o mês em andamento e os dois anteriores, mesmo sem nenhum valor. */
export const MESES_MINIMOS_DAS_BARRAS = 3;

export interface MesDasBarras {
  mes: string;
  rotulo: string;
  parcial: boolean;
  recebido: number | null;
  entradasAvulsas: number | null;
  saidasAvulsas: number | null;
  /** O valor que vira a segunda barra (ver {@link LANCAMENTOS_NAS_BARRAS}). */
  lancamentos: number | null;
  recebidoTexto: string;
  lancamentosTexto: string;
  entradasTexto: string;
  saidasTexto: string;
}

/**
 * Qual lançamento avulso é a segunda barra. O `MesDoPainel` traz entradas e saídas avulsas, não um "lançamentos": o protótipo
 * não diz qual. Provisório: `entradas` (PERGUNTA ao Gustavo); os dois valores seguem em cada mês para trocar sem mudar a API.
 */
export const LANCAMENTOS_NAS_BARRAS: 'entradas' | 'saidas' = 'entradas';

export interface BarrasDoPainel {
  tipo: 'barras';
  titulo: string;
  desenhar: boolean;
  series: { chave: SerieDaBarra; rotulo: string; cor: CorDaBarra }[];
  meses: MesDasBarras[];
  /** Maior valor das barras (centavos), 0 sem nenhum dado. */
  maximo: number;
  semDados: boolean;
  /** Legendas de rodapé ("* mês em andamento", "Com Meus..."). */
  notas: string[];
  descricao: string;
}

// ---- Bloco ----

export interface BlocoDoPainel {
  id: BlocoDoPainelId;
  titulo: string;
  /** "Últimos 7 dias" (Treinos com o retorno ligado). */
  periodo: string | null;
  /** "Só os meus alunos" quando o bloco está em Meus. */
  escopo: string | null;
  meus: boolean;
  /** Mostra o ícone Todos/Meus (todos os blocos, D9). */
  temFiltro: boolean;
  /** Rótulo do leitor de tela do ícone Todos/Meus (na Agenda, o funil abre o filtro de agendas). */
  rotuloDoFiltro: string;
  /** Quantos filtros valem (o número no funil da Agenda); ausente = o funil só tem a moldura, por `meus`. */
  filtrosAtivos?: number;
  /** Endereço do ícone "abrir a tela"; nulo = sem o ícone. */
  abrir: string | null;
  cartoes: CartaoDoPainel[];
  /** A linha neutra de baixo ("Nos próximos 7 dias" das Atualizações). */
  linha: CartaoDoPainel | null;
  grafico: RoscaDoPainel | BarrasDoPainel | null;
  /** Frase pequena sob os cartões. */
  nota: string | null;
  /** A lista com os primeiros nomes, sob os cartões (só com `linhas` > 0 e alguém na lista). */
  lista: ListaDoBloco | null;
  /** O recurso do bloco está desligado na plataforma: a tela diz "Recurso desativado" (sem cartões, sem "Atualizar"). */
  desativado: boolean;
  /** Alguma consulta do bloco ainda carrega. */
  carregando: boolean;
  /** Nada do bloco carregou (todos os cartões "Não carregou", ou o gráfico sem dados): a tela pode mostrar o alerta com "Atualizar". */
  falhou: boolean;
}

function cabecalho(id: BlocoDoPainelId, meus: boolean, extra: { periodo?: string | null } = {}): Omit<BlocoDoPainel, 'cartoes' | 'linha' | 'grafico' | 'nota' | 'lista' | 'desativado' | 'carregando' | 'falhou'> {
  const titulo = TITULOS_DOS_BLOCOS[id];
  return {
    id, titulo, periodo: extra.periodo ?? null, escopo: meus ? SO_OS_MEUS : null, meus, temFiltro: id !== 'satisfacao',
    // O funil sozinho não diz o que é: o nome começa pelo filtro, diz o que está valendo e o que o toque faz.
    rotuloDoFiltro: `Filtro de ${titulo}: ${meus ? 'mostrando só os meus alunos' : 'mostrando todos os alunos'}. ${meus ? 'Mostrar todos' : 'Mostrar só os meus'}`,
    abrir: enderecoDoBloco(id, meus),
  };
}

function fechar(base: ReturnType<typeof cabecalho>, partes: { cartoes?: CartaoDoPainel[]; linha?: CartaoDoPainel | null; grafico?: BlocoDoPainel['grafico']; nota?: string | null; lista?: ListaDoBloco | null; falhouGrafico?: boolean }): BlocoDoPainel {
  const cartoes = partes.cartoes ?? [];
  const todos = [...cartoes, ...(partes.linha ? [partes.linha] : [])];
  return {
    ...base, cartoes, linha: partes.linha ?? null, grafico: partes.grafico ?? null, nota: partes.nota ?? null, lista: partes.lista ?? null,
    desativado: false,
    carregando: todos.some((c) => c.estado === 'carregando'),
    falhou: todos.length > 0 ? todos.every((c) => c.estado === 'naoCarregou') : !!partes.falhouGrafico,
  };
}

const situacaoDe = (f: Fonte<unknown> | undefined): Fonte<unknown>['situacao'] => f?.situacao ?? 'carregando';
const dadosDe = <T>(f: Fonte<T> | undefined): T | null => (f && f.situacao === 'pronta' ? f.dados : null);

/**
 * Monta um bloco. Devolve `null` quando ele não existe para a pessoa (permissão ou chave do `/eu`). `fontes` traz só as
 * consultas do bloco (veja {@link consultasDoBloco}); fonte ausente conta como `carregando`.
 */
export function montarBloco(id: BlocoDoPainelId, ctx: ContextoDoPainel, o: OpcoesDoBloco & { fontes: FontesDoPainel }): BlocoDoPainel | null {
  if (!blocoDisponivel(id, ctx)) return null;
  switch (id) {
    case 'treinando': return blocoTreinando(o);
    case 'atualizacoes': return blocoAtualizacoes(o);
    case 'interessados': return blocoInteressados(o);
    case 'semRegistro': return blocoSemRegistro(o);
    case 'treinos': return blocoTreinos(ctx, o);
    case 'pastas': return blocoPastas(ctx, o);
    case 'agenda': return blocoAgenda(o);
    case 'financeiro': return blocoFinanceiro(ctx, o);
    case 'recebido': return blocoRecebido(o);
    case 'alunos': return blocoAlunos(o);
    case 'aniversarios': return blocoAniversarios(o);
    case 'notas': return blocoNotas(o);
    case 'satisfacao': return blocoSatisfacao(o);
  }
}

type Entrada = OpcoesDoBloco & { fontes: FontesDoPainel };

/**
 * Aniversários: só a faixa (título, janela, Todos/Meus) e a situação da consulta. A lista é o corpo próprio do bloco
 * (`treinador/painel/BlocoAniversarios`), posto pela tela dentro do `BlocoDoPainel`; carregando e "Não carregou" são os
 * de sempre (sem cartões: o esqueleto e o alerta com "Atualizar").
 */
function blocoAniversarios(o: Entrada): BlocoDoPainel {
  const sit = situacaoDe(o.fontes.aniversarios);
  return {
    ...fechar(cabecalho('aniversarios', o.meus, { periodo: descricaoDaJanela(o.diasDoAniversario ?? DIAS_PADRAO_DO_ANIVERSARIO) }), {}),
    carregando: sit === 'carregando', falhou: sit === 'falhou',
  };
}

/** Treinando agora: como os Aniversários, só a faixa e a situação; a lista é o corpo (`treinador/painel/CartaoTreinandoAgora`). */
function blocoTreinando(o: Entrada): BlocoDoPainel {
  const sit = situacaoDe(o.fontes.treinando);
  return { ...fechar(cabecalho('treinando', o.meus), {}), carregando: sit === 'carregando', falhou: sit === 'falhou' };
}

/**
 * Notas para ver: como os Aniversários, só a faixa (o período, Todos/Meus) e a situação da consulta; o funil abre os dois
 * filtros e conta os que valem. A lista é o corpo
 * próprio (`treinador/painel/CartaoNotasNoTreino`). Sem tela própria para abrir (sem o ícone).
 */
function blocoNotas(o: Entrada): BlocoDoPainel {
  const sit = situacaoDe(o.fontes.notas);
  const dias = o.diasDasNotas ?? DIAS_DOS_AVISOS;
  const base = cabecalho('notas', o.meus, { periodo: periodoDasNotas(dias) });
  const rotuloDoFiltro = `Filtrar as notas: ${o.meus ? 'só os meus alunos' : 'todos os alunos'}, ${periodoDasNotas(dias).toLowerCase()}`;
  return {
    ...fechar({ ...base, rotuloDoFiltro, filtrosAtivos: (o.meus ? 1 : 0) + (dias === DIAS_DOS_AVISOS ? 0 : 1) }, {}),
    carregando: sit === 'carregando', falhou: sit === 'falhou', desativado: sit === 'desligada',
  };
}

/**
 * Satisfação: os dois números dos últimos 30 dias (os que precisam de atenção e o total de respostas), cada um abrindo a tela
 * da Satisfação já no período e no filtro certos. Sem "Meus": o painel da pesquisa é da consultoria toda (ou só dos
 * próprios alunos no perfil com a trava, que a API recorta), então a faixa não tem funil. Com poucas respostas só os números, sem conclusão (o NPS fica na tela própria).
 */
function blocoSatisfacao(o: Entrada): BlocoDoPainel {
  const sit = situacaoDe(o.fontes.satisfacao);
  const p = dadosDe(o.fontes.satisfacao);
  const href = (filtro?: string): DestinoDoCartao => ({ tipo: 'endereco', href: comConsulta('/treinador/satisfacao', 'periodo=30', filtro && `filtro=${filtro}`) });
  return fechar(cabecalho('satisfacao', false, { periodo: 'Últimos 30 dias' }), {
    cartoes: [
      cartao({ chave: 'satisfacao.atencao', rotulo: 'Precisam de atenção', nome: 'Avaliações que precisam de atenção', situacao: sit, valor: p?.comAtencao, destaque: 'ambar', destino: href('ATENCAO') }),
      cartao({ chave: 'satisfacao.respostas', rotulo: 'Respostas', nome: 'Respostas da pesquisa de satisfação', situacao: sit, valor: p?.totalRespostas, destaque: null, destino: href() }),
    ],
  });
}

/** A Folha do `/painel` (sem registro, a renovar) virando a lista do bloco: as mesmas linhas, cortadas nas `linhas`. */
function listaDaFolhaNoBloco(f: FolhaDoPainel | null, rotulo: string, linhas: number | undefined): ListaDoBloco | null {
  return f && linhas ? listaDoBloco(rotulo, f.itens, f.total, linhas, { tipo: 'folha', folha: f.id }) : null;
}

function listaParaRevisar(o: Entrada, verTodos: DestinoDoCartao): ListaDoBloco | null {
  const f = o.fontes.revisar;
  if (!o.linhas || !f || f.situacao === 'carregando' || f.situacao === 'desligada') return null;
  const d = dadosDe(f);
  if (!d || !Array.isArray(d.itens) || !ehNumero(d.total)) return listaQueFalhou('Para revisar');
  return listaDoBloco('Para revisar', itensParaRevisar(d, o.meus, o.hoje), d.total, o.linhas, verTodos);
}

function blocoAtualizacoes(o: Entrada): BlocoDoPainel {
  const sit = situacaoDe(o.fontes.painel);
  const p = dadosDe(o.fontes.painel);
  // O cartão dos vídeos só existe com algum esperando: sem campeonato de marca (ou se a busca falhar), o bloco é o de sempre.
  const videos = dadosDe(o.fontes.validacao)?.total ?? 0;
  const base = { situacao: sit };
  const ir = (situacao: 'PARA_REVISAR' | 'ATRASADAS' | 'PROXIMAS'): DestinoDoCartao => ({ tipo: 'endereco', href: caminhoListaAtualizacoes(situacao, o.meus) });
  const bloco = fechar(cabecalho('atualizacoes', o.meus), {
    lista: listaParaRevisar(o, ir('PARA_REVISAR')),
    cartoes: [
      cartao({ ...base, chave: 'atualizacoes.paraRevisar', rotulo: 'Para revisar', nome: 'Atualizações para revisar', valor: p?.atualizacoesParaRevisar, destaque: 'ambar', destino: ir('PARA_REVISAR'), nuloEPermissao: true }),
      cartao({ ...base, chave: 'atualizacoes.atrasadas', rotulo: 'Atrasadas', nome: 'Atualizações atrasadas', valor: p?.atualizacoesAtrasadas, destaque: 'vermelho', destino: ir('ATRASADAS'), nuloEPermissao: true }),
      ...(videos > 0 ? [cartao({ chave: 'atualizacoes.paraValidar', rotulo: 'Vídeos para validar', nome: 'Vídeos de campeonato para validar', situacao: 'pronta', valor: videos, destaque: 'ambar', destino: { tipo: 'endereco', href: ENDERECO_DA_VALIDACAO }, largo: true })] : []),
    ],
    linha: cartao({ ...base, chave: 'atualizacoes.proximas', rotulo: 'Nos próximos 7 dias', nome: 'Atualizações nos próximos 7 dias', valor: p?.atualizacoesProximas, destaque: 'azul', destino: ir('PROXIMAS'), nuloEPermissao: true }),
  });
  // Com a lista ligada, o bloco só fica pronto quando ela chega: a altura medida já a inclui (senão as colunas se refariam na frente da pessoa).
  return o.linhas && situacaoDe(o.fontes.revisar) === 'carregando' ? { ...bloco, carregando: true } : bloco;
}

function blocoInteressados(o: Entrada): BlocoDoPainel {
  const sit = situacaoDe(o.fontes.interessados);
  const c = dadosDe(o.fontes.interessados);
  const fim = meusQ(o.meus);
  const href = (...p: string[]): DestinoDoCartao => ({ tipo: 'endereco', href: comConsulta('/treinador/interessados', ...p, fim) });
  const novos = c?.porSituacao?.NOVA;
  const contato = ehNumero(c?.porSituacao?.EM_CONTATO) && ehNumero(c?.porSituacao?.EM_NEGOCIACAO) ? c.porSituacao.EM_CONTATO + c.porSituacao.EM_NEGOCIACAO : null;
  const retornosOk = ehNumero(c?.retornosAtrasados) && ehNumero(c?.retornosHoje);
  const r = retornosOk ? contadorDeRetornos(c.retornosAtrasados, c.retornosHoje) : null;
  const falado = r ? [c!.retornosAtrasados > 0 ? plural(c!.retornosAtrasados, 'atrasado', 'atrasados') : '', c!.retornosHoje > 0 ? `${c!.retornosHoje} de hoje` : ''].filter(Boolean).join(' e ') : '';
  return fechar(cabecalho('interessados', o.meus), {
    cartoes: [
      cartao({ chave: 'interessados.novos', rotulo: 'Novos', nome: 'Interessados novos', situacao: sit, valor: novos, destaque: 'ciano', destino: href('situacao=NOVA') }),
      cartao({
        chave: 'interessados.retornos', rotulo: 'Retornos', nome: 'Retornos a interessados atrasados ou de hoje', situacao: sit, valor: r?.numero,
        destaque: r?.tom === 'perigo' ? 'vermelho' : 'ambar', destino: href('retornos=ATE_HOJE'), detalhe: r?.detalhe ?? null, detalheFalado: falado || null,
      }),
      cartao({
        chave: 'interessados.contato', rotulo: 'Em contato ou negociação', nome: 'Interessados em contato ou negociação', situacao: sit, valor: contato,
        destaque: null, destino: href('visao=kanban', 'etapas=EM_CONTATO,EM_NEGOCIACAO'), largo: true,
      }),
    ],
  });
}

/**
 * Sem registro (14/12): o número grande em âmbar com a regra escrita (abre a tela "Sem registro") e, no corpo próprio
 * (`treinador/painel/CartaoSemRegistro`, com a lista de `GET /painel/sem-registro`), as faixas e a lista ordenada por dias.
 */
function blocoSemRegistro(o: Entrada): BlocoDoPainel {
  const p = dadosDe(o.fontes.painel);
  return fechar(cabecalho('semRegistro', o.meus), {
    cartoes: [cartao({
      chave: 'semRegistro.total', rotulo: regraDoSemRegistro(o.dias), nome: regraDoSemRegistro(o.dias), situacao: situacaoDe(o.fontes.painel),
      valor: p?.alunosSemRegistroTotal, destaque: 'ambar', destino: { tipo: 'endereco', href: enderecoDoSemRegistro(o.meus) }, largo: true, nuloEPermissao: true,
    })],
  });
}

function blocoTreinos(ctx: ContextoDoPainel, o: Entrada): BlocoDoPainel {
  const sitPainel = situacaoDe(o.fontes.painel);
  const p = dadosDe(o.fontes.painel);
  const { dias } = o;
  // Retorno desligado: pela chave do `/eu` ou porque `/recordes/semana` respondeu 503 (a chave ainda não tinha caído).
  const retorno = ctx.retornoHabilitado && o.fontes.recordes?.situacao !== 'desligada';
  const sitRecordes = situacaoDe(o.fontes.recordes);
  const semRegistro = cartao({
    chave: 'treinos.semRegistro', rotulo: `Sem registro há ${dias} dias`, nome: `Alunos sem registro há ${dias} dias`, situacao: sitPainel,
    // Atalho para a tela "Sem registro" (14/12): a lista mora lá e no bloco próprio.
    valor: p?.alunosSemRegistroTotal, destaque: 'ambar', destino: { tipo: 'endereco', href: enderecoDoSemRegistro(o.meus) }, largo: true,
  });
  // A troca "só hoje" vem das séries, então aparece com ou sem o "Concluir treino". Trocas e Sem registro deitados, um por
  // linha: o rótulo longo não quebra ao lado de outro cartão.
  const trocas = cartao({
    chave: 'treinos.trocas', rotulo: 'Trocas para ver', nome: 'Trocas de exercício para ver nos últimos 7 dias', situacao: situacaoDe(o.fontes.trocas),
    valor: dadosDe(o.fontes.trocas)?.total, destaque: 'ambar', destino: { tipo: 'folha', folha: 'trocas' }, largo: true, abreLista: true,
  });
  // A lista dos alunos sem registro saiu daqui (14/12): mora no bloco "Sem registro"; o cartão é o atalho até ele.
  if (!retorno) return fechar(cabecalho('treinos', o.meus), { cartoes: [trocas, semRegistro], nota: NOTA_SEM_RETORNO });
  // "Concluídos" abre a lista dos treinos (a mesma regra do número, `GET /treinos-concluidos`), não a lista de alunos.
  const concluidos: DestinoDoCartao = { tipo: 'endereco', href: enderecoDosConcluidos(o.meus) };
  const recordes = dadosDe(o.fontes.recordes);
  return fechar(cabecalho('treinos', o.meus, { periodo: PERIODO_DOS_TREINOS }), {
    cartoes: [
      cartao({ chave: 'treinos.concluidos', rotulo: 'Concluídos', nome: 'Sessões concluídas nos últimos 7 dias, completas e parciais', situacao: sitPainel, valor: p?.sessoesConcluidas7Dias, destaque: 'verde', destino: concluidos }),
      cartao({ chave: 'treinos.recordes', rotulo: 'Recordes', nome: 'Recordes nos últimos 7 dias', situacao: sitRecordes, valor: recordes?.total, destaque: 'violeta', destino: { tipo: 'folha', folha: 'recordes' }, abreLista: true }),
      trocas,
      semRegistro,
    ],
  });
}

function blocoPastas(ctx: ContextoDoPainel, o: Entrada): BlocoDoPainel {
  const sit = situacaoDe(o.fontes.painel);
  const p = dadosDe(o.fontes.painel);
  // O filtro "Sem pasta com período" da lista é o da atualização (pede ATUALIZACAO_LER + ALUNO_SENSIVEL_LER); sem ele, a
  // lista abre sem esse filtro (o grupo "Sem pasta com período" aparece lá) em vez de mandar um filtro que daria 403.
  const filtroSemPasta = ctx.pode('ATUALIZACAO_LER') && ctx.pode('ALUNO_SENSIVEL_LER') && 'atualizacao=SEM_PASTA';
  // O cartão só conta aluno com acesso ao app (a API); a lista abre com o mesmo recorte para o número bater.
  return fechar(cabecalho('pastas', o.meus), {
    cartoes: [
      cartao({ chave: 'pastas.aRenovar', rotulo: 'A renovar em 7 dias', nome: 'Pastas a renovar em 7 dias', situacao: sit, valor: p?.pastasARenovar, destaque: 'ambar', destino: { tipo: 'folha', folha: 'pastasARenovar' }, abreLista: true }),
      cartao({ chave: 'pastas.semPasta', rotulo: 'Sem pasta com período', nome: 'Alunos sem pasta com período', situacao: sit, valor: p?.alunosSemPastaComPeriodo, destaque: null, destino: { tipo: 'endereco', href: listaDeAlunos(o.meus, filtroSemPasta, 'acesso=COM') } }),
    ],
    lista: listaDaFolhaNoBloco(p && Array.isArray(p.pastasParaRenovar) ? folhaPastasARenovar(p, { meus: o.meus, hoje: o.hoje }) : null, 'A renovar em 7 dias', o.linhas),
  });
}

/**
 * Agenda: o calendário, a lista e o resumo são o corpo próprio do bloco (`treinador/painel/CartaoAgendaDoInicio`), como nos
 * Aniversários. Aqui só a faixa e o carregando: a falha (total ou de uma das fontes) o corpo mostra com "Tentar de novo". O
 * funil abre o filtro (Todos/Só os meus e quais agendas) e conta os que valem.
 */
function blocoAgenda(o: Entrada): BlocoDoPainel {
  const escondidas = o.agendasEscondidas ?? 0;
  const valendo = [
    o.meus ? 'só os meus compromissos' : 'compromissos de todos',
    escondidas ? plural(escondidas, 'agenda escondida', 'agendas escondidas') : '',
  ].filter(Boolean).join(', ');
  const base = cabecalho('agenda', o.meus);
  return {
    ...fechar({ ...base, rotuloDoFiltro: `Filtrar a agenda: ${valendo}`, filtrosAtivos: (o.meus ? 1 : 0) + escondidas }, {}),
    carregando: situacaoDe(o.fontes.agenda) === 'carregando',
  };
}

function blocoFinanceiro(ctx: ContextoDoPainel, o: Entrada): BlocoDoPainel {
  const fim = meusQ(o.meus);
  const href = (...p: string[]): DestinoDoCartao => ({ tipo: 'endereco', href: comConsulta('/treinador/financeiro', ...p, fim) });
  const cartoes: CartaoDoPainel[] = [];
  const quantidade = (n: number) => (n > 0 ? plural(n, 'cobrança', 'cobranças') : null);
  let lista: ListaDoBloco | null = null;

  // Vencidas: todas as vencidas, a mesma consulta da lista `?situacao=VENCIDA` (não o `cartoes.emAtraso`, que recorta o período).
  if (ctx.pode('ALUNO_LER')) {
    const sit = situacaoDe(o.fontes.inadimplentes);
    const i = dadosDe(o.fontes.inadimplentes);
    const destino = href('aba=cobrancas', 'situacao=VENCIDA');
    // `cobrancas` (cobranças vencidas), não `total` (que conta alunos): o mesmo número do "Vencidas" do painel do Financeiro.
    const n = i && ehNumero(i.cobrancas) ? i.cobrancas : null;
    cartoes.push(cartao({
      chave: 'financeiro.vencidas', rotulo: 'Vencidas', nome: 'Cobranças vencidas', situacao: n === null && sit === 'pronta' ? 'falhou' : sit, valor: i?.valorTotalCentavos,
      destaque: 'vermelho', destino, moeda: true, detalhe: n ? quantidade(n) : null, detalheFalado: n ? quantidade(n) : null,
    }));
    // Quem deve: a mesma página que o cartão já pede; "Ver todos" conta alunos (`total`), não cobranças.
    if (o.linhas && i && Array.isArray(i.itens) && ehNumero(i.total)) {
      lista = listaDoBloco('Com cobrança vencida', itensVencidas(i), i.total, o.linhas, destino);
    }
  }

  const sitF = situacaoDe(o.fontes.financeiro);
  const f = dadosDe(o.fontes.financeiro);
  const em7 = f?.proximosRecebimentos?.em7Dias;
  const q7 = em7 && ehNumero(em7.cobrancas) ? em7.cobrancas : null;
  cartoes.push(cartao({
    chave: 'financeiro.vencendo', rotulo: 'Vencendo em 7 dias', nome: 'Cobranças vencendo em 7 dias', situacao: q7 === null && sitF === 'pronta' ? 'falhou' : sitF,
    valor: em7?.valorCentavos, destaque: 'ambar', moeda: true, detalhe: q7 ? quantidade(q7) : null, detalheFalado: q7 ? quantidade(q7) : null,
    destino: { tipo: 'endereco', href: enderecoDasCobrancasEm7Dias(o.meus) },
  }));

  // Recebido no mês: o `cartoes.recebidoCentavos` cobre o período inteiro (6 meses); o do mês corrente é o do
  // `resultadoDoMes` (mesma consulta, do dia 1 a hoje, que sempre roda). Sem pagamento no mês a API manda 0; nulo ou sem
  // `resultadoDoMes` é "Não carregou" (nunca zero inventado).
  const recebido = f?.resultadoDoMes?.recebidoCentavos;
  const entradaRecebido = {
    chave: 'financeiro.recebido', rotulo: 'Recebido no mês (bruto)', nome: 'Recebido no mês, valor bruto', destaque: 'verde' as const, moeda: true, largo: true,
    destino: href('aba=visao'),
  };
  cartoes.push(cartao({ ...entradaRecebido, situacao: sitF, valor: recebido }));
  // O histórico parcial (`historicoFinanceiroParcial`) não aparece no Início (25/11): fica no Financeiro e no CSV.
  return fechar(cabecalho('financeiro', o.meus), { cartoes, lista, nota: sitF === 'desligada' ? null : NOTA_FINANCEIRO_GERADAS });
}

function blocoRecebido(o: Entrada): BlocoDoPainel {
  const sit = situacaoDe(o.fontes.financeiro);
  const f = dadosDe(o.fontes.financeiro);
  const base = cabecalho('recebido', o.meus);
  if (sit === 'carregando') return { ...fechar(base, {}), carregando: true };
  if (sit === 'desligada') return { ...fechar(base, {}), desativado: true };
  if (!f || !Array.isArray(f.serie)) return { ...fechar(base, { falhouGrafico: true }), falhou: true };
  return fechar(base, { grafico: barrasDoRecebido(f.serie, o.meus, o.graficos) });
}

/** Dados prontos das barras: `serie[]` do `/financeiro/painel`. Valor ausente fica `null` ("—"), nunca zero. */
export function barrasDoRecebido(serie: PainelFinanceiro['serie'], meus: boolean, graficos: boolean): BarrasDoPainel {
  const nomeLanc = LANCAMENTOS_NAS_BARRAS === 'entradas' ? 'Entradas avulsas' : 'Saídas avulsas';
  const valor = (v: number | null | undefined) => (ehNumero(v) ? v : null);
  const texto = (v: number | null) => (v === null ? SEM_DADO : reaisSemCentavos(v));
  const todos: MesDasBarras[] = serie.map((m) => {
    const recebido = valor(m.recebidoCentavos);
    const entradasAvulsas = valor(m.entradasAvulsasCentavos);
    const saidasAvulsas = valor(m.saidasAvulsasCentavos);
    const lancamentos = LANCAMENTOS_NAS_BARRAS === 'entradas' ? entradasAvulsas : saidasAvulsas;
    return {
      mes: m.mes, rotulo: rotuloDoMes(m.mes), parcial: !!m.parcial, recebido, entradasAvulsas, saidasAvulsas, lancamentos,
      recebidoTexto: texto(recebido), lancamentosTexto: texto(lancamentos), entradasTexto: texto(entradasAvulsas), saidasTexto: texto(saidasAvulsas),
    };
  });
  // Começa no primeiro mês com valor (sem "R$ 0" nem "—" vazios à esquerda), com no mínimo 3 meses; o mês em andamento fica sempre.
  const primeiroComValor = todos.findIndex((m) => (m.recebido ?? 0) > 0 || (m.lancamentos ?? 0) > 0);
  const meses = todos.slice(Math.min(primeiroComValor < 0 ? todos.length : primeiroComValor, Math.max(todos.length - MESES_MINIMOS_DAS_BARRAS, 0)));
  const valores = meses.flatMap((m) => [m.recebido, m.lancamentos]).filter((v): v is number => v !== null);
  const falado = (v: number | null) => (v === null ? 'sem dado' : centavosParaTela(v));
  const ultimo = meses[meses.length - 1];
  const notas: string[] = [];
  if (ultimo?.parcial) notas.push(`* ${ultimo.rotulo} ainda em andamento (parcial).`);
  notas.push('"—" = sem dado no mês. Taxas e líquido não aparecem: a API não os informa.');
  if (meus) notas.push('Com "Meus", os lançamentos avulsos ficam de fora: não pertencem a um aluno.');
  return {
    tipo: 'barras', titulo: 'Recebido e lançamentos por mês', desenhar: graficos,
    series: [{ chave: 'recebido', rotulo: 'Recebido (bruto)', cor: 'verde' }, { chave: 'lancamentos', rotulo: nomeLanc, cor: 'verdeClaro' }],
    meses, maximo: valores.length ? Math.max(...valores) : 0, semDados: valores.length === 0, notas,
    descricao: meses.length
      ? `Recebido (bruto) e ${nomeLanc.toLowerCase()} por mês, de ${meses[0].rotulo} a ${ultimo.rotulo}. ${meses.map((m) => `${m.rotulo}: recebido ${falado(m.recebido)}, ${nomeLanc.toLowerCase()} ${falado(m.lancamentos)}`).join('; ')}.${ultimo.parcial ? ' O último mês é parcial.' : ''}`
      : 'Sem meses para mostrar.',
  };
}

function blocoAlunos(o: Entrada): BlocoDoPainel {
  const sit = situacaoDe(o.fontes.painel);
  const base = cabecalho('alunos', o.meus);
  const p = dadosDe(o.fontes.painel);
  if (sit === 'carregando') return { ...fechar(base, {}), carregando: true };
  // Resposta sem as contagens (API antiga ou campo faltando): sem rosca, nunca "NaN" ou "undefined ativos".
  if (!p || !ehNumero(p.alunosAtivos) || !ehNumero(p.alunosInativos) || !ehNumero(p.alunosSemAcesso)) return { ...fechar(base, { falhouGrafico: true }), falhou: true };
  return fechar(base, { grafico: roscaDosAlunos(p, o.graficos, o.meus) });
}

/**
 * Rosca dos alunos, uma visão só (D9): ativos com acesso, ativos sem acesso e inativos. `alunosSemAcesso` é parte de
 * `alunosAtivos`, então nenhum aluno conta duas vezes; o total é ativos + inativos.
 */
export function roscaDosAlunos(p: Pick<PainelTreinador, 'alunosAtivos' | 'alunosInativos' | 'alunosSemAcesso'>, graficos: boolean, meus = false): RoscaDoPainel {
  const ativos = p.alunosAtivos;
  const inativos = p.alunosInativos;
  const semAcesso = Math.min(ativos, Math.max(0, p.alunosSemAcesso));
  const total = ativos + inativos;
  // Cada fatia abre a lista de alunos já filtrada (a situação "Ativos" é o padrão da lista).
  const brutas: Pick<FatiaDaRosca, 'chave' | 'rotulo' | 'valor' | 'cor' | 'href'>[] = [
    { chave: 'comAcesso', rotulo: 'Ativos com acesso', valor: ativos - semAcesso, cor: 'forte', href: listaDeAlunos(meus, 'acesso=COM') },
    { chave: 'semAcesso', rotulo: 'Ativos sem acesso', valor: semAcesso, cor: 'medio', href: listaDeAlunos(meus, 'acesso=SEM') },
    { chave: 'inativos', rotulo: 'Inativos', valor: inativos, cor: 'suave', href: listaDeAlunos(meus, 'situacao=INATIVO') },
  ];
  let acumulado = 0;
  const fatias: FatiaDaRosca[] = brutas.map((f) => {
    const fracao = total > 0 ? f.valor / total : 0;
    const fatia = { ...f, fracao, inicio: acumulado };
    acumulado += fracao;
    return fatia;
  });
  return {
    tipo: 'rosca', titulo: 'Ativos e inativos', total, fatias, desenhar: graficos, vazia: total === 0,
    resumo: `${plural(ativos, 'ativo', 'ativos')}, ${semAcesso} sem acesso ao app · ${plural(inativos, 'inativo', 'inativos')}`,
    descricao: `Alunos: ${fatias.map((f) => `${f.rotulo}, ${f.valor}`).join('; ')}. Total ${total}.`,
  };
}

// ---- Folhas ----

/** Teto das listas do `/painel` (alunos sem registro e pastas a renovar). */
export const TETO_DAS_LISTAS_DO_PAINEL = 20;
/** Teto de `GET /recordes/semana` (séries). */
export const TETO_DOS_RECORDES = 50;

/**
 * Linha de cima da Folha. Passou do que a lista traz: "Mostrando 20 de 34 alunos."; senão "3 alunos.". `mostrados` é quantos
 * itens a lista tem de fato (o teto da API: 20, ou 50 nos recordes); `total` nunca fica abaixo dele.
 */
export function resumoDaFolha(total: number, mostrados: number, unidade: readonly [singular: string, plural: string]): string {
  const n = Math.max(total, mostrados);
  const un = unidade[n === 1 ? 0 : 1];
  return n > mostrados ? `Mostrando ${mostrados} de ${milhares(n)} ${un}.` : `${milhares(n)} ${un}.`;
}

export interface ItemDaFolha {
  chave: string;
  alunoId: string;
  nome: string;
  /** Segunda linha ("Último registro em 12/10", "Ciclo 2 · termina em 05/11", o exercício). */
  descricao: string;
  /** Linhas extras (os recordes batidos). */
  detalhes: string[];
  /** À direita ("9 dias", "em 3 dias"). */
  direita: string | null;
  falado: string;
  /** Ficha do aluno. */
  href: string;
}

export interface FolhaDoPainel {
  id: FolhaDoPainelId;
  titulo: string;
  /** "Só os meus alunos" em Meus. */
  escopo: string | null;
  total: number;
  /** "Mostrando 20 de 34 alunos." ou "3 alunos."; `null` quando a lista está vazia (use `vazio`). */
  resumo: string | null;
  /** Frase da lista vazia. */
  vazio: string | null;
  itens: ItemDaFolha[];
}

const fichaDoAluno = (id: string, aba?: string) => (aba ? `/treinador/alunos/${id}?aba=${aba}` : `/treinador/alunos/${id}`);

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(ate.slice(0, 10)) - Date.parse(de.slice(0, 10))) / 86_400_000);
}

function folha(id: FolhaDoPainelId, titulo: string, meus: boolean, total: number, itens: ItemDaFolha[], unidade: readonly [string, string], vazio: string): FolhaDoPainel {
  const n = Math.max(total, itens.length);
  return { id, titulo, escopo: meus ? SO_OS_MEUS : null, total: n, resumo: n > 0 ? resumoDaFolha(n, itens.length, unidade) : null, vazio: n > 0 ? null : vazio, itens };
}

/** Folha "Sem registro há N dias": `alunosSemRegistro` do `/painel` (até 20) e `alunosSemRegistroTotal`. `null` se o total não veio. */
export function folhaSemRegistro(p: Pick<PainelTreinador, 'alunosSemRegistro' | 'alunosSemRegistroTotal'>, o: { dias: number; meus: boolean; hoje: string }): FolhaDoPainel | null {
  if (!ehNumero(p.alunosSemRegistroTotal)) return null;
  const itens = p.alunosSemRegistro.map<ItemDaFolha>((a) => {
    const dias = a.ultimoRegistro ? diasEntre(a.ultimoRegistro, o.hoje) : null;
    // O push de reengajamento deste sumiço; vai também no `falado`, que é o nome da linha inteira para o leitor de tela.
    const aviso = fraseDoAvisoEnviado(a.avisoEnviadoEm, o.hoje);
    return {
      chave: a.id, alunoId: a.id, nome: a.nome, detalhes: aviso ? [aviso] : [], href: fichaDoAluno(a.id),
      descricao: a.ultimoRegistro ? `Último registro em ${dataCurta(a.ultimoRegistro)}` : 'Nunca registrou',
      direita: dias === null ? null : `${dias} ${dias === 1 ? 'dia' : 'dias'}`,
      falado: `${a.nome}, ${dias === null ? 'nunca registrou' : `sem registro há ${dias} ${dias === 1 ? 'dia' : 'dias'}`}${aviso ? `, ${aviso.toLowerCase()}` : ''}. Abrir a ficha`,
    };
  });
  return folha('semRegistro', `Sem registro há ${o.dias} dias`, o.meus, p.alunosSemRegistroTotal, itens, ['aluno', 'alunos'], `Nenhum aluno sem registro há ${o.dias} dias.`);
}

/** Folha "A renovar em 7 dias": `pastasParaRenovar` do `/painel` (aluno e fim, até 20) e `pastasARenovar`. `null` se o total não veio. */
export function folhaPastasARenovar(p: Pick<PainelTreinador, 'pastasParaRenovar' | 'pastasARenovar'>, o: { meus: boolean; hoje: string }): FolhaDoPainel | null {
  if (!ehNumero(p.pastasARenovar)) return null;
  const itens = p.pastasParaRenovar.map<ItemDaFolha>((x) => {
    const terminou = x.fim < o.hoje;
    const quando = dataRelativa(x.fim, o.hoje);
    return {
      chave: x.pasta.id, alunoId: x.aluno.id, nome: x.aluno.nome, detalhes: [], href: fichaDoAluno(x.aluno.id),
      descricao: `${x.pasta.titulo} · ${terminou ? 'terminou' : 'termina'} em ${dataCurta(x.fim)}`,
      direita: quando,
      falado: `${x.aluno.nome}, pasta ${x.pasta.titulo}, ${terminou ? 'terminou' : 'termina'} em ${dataCurta(x.fim)}, ${quando}. Abrir a ficha`,
    };
  });
  return folha('pastasARenovar', 'A renovar em 7 dias', o.meus, p.pastasARenovar, itens, ['pasta', 'pastas'], 'Nenhuma pasta termina nos próximos 7 dias.');
}

/** Folha "Recordes dos últimos 7 dias": `GET /recordes/semana` (até 50 séries; `total` conta séries). */
export function folhaRecordes(r: Pick<RecordesDaSemana, 'total' | 'series'>, o: { meus: boolean; hoje: string; unidade?: UnidadeDeCarga }): FolhaDoPainel {
  const itens = r.series.map<ItemDaFolha>((s, i) => {
    const detalhes = s.recordes.map((r) => textoDoRecorde(r, o.unidade));
    const quando = dataRelativa(s.data, o.hoje);
    return {
      chave: `${s.alunoId}:${s.data}:${s.exercicioId}:${i}`, alunoId: s.alunoId, nome: s.alunoNome, descricao: s.exercicioNome, detalhes, direita: quando,
      href: fichaDoAluno(s.alunoId, 'acompanhamento'), falado: `${s.alunoNome}, ${s.exercicioNome}, ${detalhes.join(' e ')}, ${quando}. Abrir a ficha`,
    };
  });
  return folha('recordes', 'Recordes dos últimos 7 dias', o.meus, r.total, itens, ['série com recorde', 'séries com recorde'], 'Nenhum recorde nos últimos 7 dias.');
}

/** Folha "Trocas para ver": `GET /trocas-de-exercicio/pendentes` (até 50 trocas sem visto; `total` conta trocas). */
export function folhaTrocas(r: Pick<TrocasPendentes, 'total' | 'trocas'>, o: { meus: boolean; hoje: string }): FolhaDoPainel {
  const itens = r.trocas.map<ItemDaFolha>(({ alunoId, alunoNome, troca }) => {
    const texto = textoDaTroca(troca);
    const meta = metadadosDaTroca(troca, o.hoje);
    return {
      chave: `${alunoId}:${idDaTroca(troca)}`, alunoId, nome: alunoNome, descricao: texto, detalhes: [meta], direita: null,
      href: `${fichaDoAluno(alunoId, 'acompanhamento')}&secao=trocas`, falado: `${alunoNome}, ${texto}, ${meta}. Abrir a ficha`,
    };
  });
  return folha('trocas', 'Trocas para ver', o.meus, r.total, itens, ['troca', 'trocas'], 'Nenhuma troca para ver nos últimos 7 dias.');
}

export { hojeEmBrasilia };
