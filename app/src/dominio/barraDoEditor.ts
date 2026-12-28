import { horaDoSalvamento, textoDoSalvo } from './estadoDoRascunho';

/**
 * Textos da barra fixa dos editores (plano do aluno, modelo e questionário; revisão de telas de 19/10): **um** selo de
 * estado e uma linha curta de informação. Antes o topo empilhava "Rascunho salvo", "Ativo", "Publicado v1", período e
 * um parágrafo; o selo agora diz só a coisa que importa naquele momento.
 */

/** `novo`: ainda não existe para a pessoa (o post que nasce só na memória). */
export type SituacaoDoEditor = 'novo' | 'salvo' | 'pendente' | 'salvando' | 'erro' | 'conflito' | 'dataInvalida';
export type TipoDoSeloDoEditor = 'sucesso' | 'atencao' | 'perigo' | 'neutro';

export interface Publicacao {
  /** 0 = nunca publicado. */
  versao: number;
  /** O rascunho mudou desde a última publicação. */
  alterado: boolean;
}

/**
 * `naoSalvo`: a barra põe o marcador de edição (lápis) no selo. "Alterações não salvas" é neutro (cores-de-destaque D12):
 * âmbar é o que falta preencher ("Falta a carga") e vermelho o erro; o que só espera o Salvar fica no texto e no marcador.
 */
export interface SeloDoEditor { texto: string; tipo: TipoDoSeloDoEditor; naoSalvo?: true; ponto?: true }

const FORA_DO_SALVO: Record<Exclude<SituacaoDoEditor, 'salvo'>, SeloDoEditor> = {
  novo: { texto: 'Não salvo', tipo: 'neutro', naoSalvo: true },
  pendente: { texto: 'Alterações não salvas', tipo: 'neutro', naoSalvo: true },
  salvando: { texto: 'Salvando…', tipo: 'neutro' },
  erro: { texto: 'Falha ao salvar', tipo: 'perigo' },
  conflito: { texto: 'Alterado em outra aba', tipo: 'perigo' },
  dataInvalida: { texto: 'Data inválida: não salvo', tipo: 'perigo' },
};

/**
 * Selo único do editor. Ordem: o que está acontecendo agora (não salvo, salvando, erro); depois, com tudo salvo, a
 * relação com o que o aluno vê. `publicacao` nulo = modelo (não tem publicação): só "Salvo"/"Salvo às HH:MM".
 */
export function seloDoEditor(situacao: SituacaoDoEditor, salvoAs: Date | null, publicacao: Publicacao | null): SeloDoEditor {
  if (situacao !== 'salvo') return FORA_DO_SALVO[situacao];
  if (!publicacao) return { texto: textoDoSalvo(salvoAs), tipo: 'sucesso' };
  const falta = publicacao.versao === 0 || publicacao.alterado;
  if (falta && salvoAs) return { texto: `Salvo às ${horaDoSalvamento(salvoAs)}`, tipo: 'neutro' };
  // Rascunho salvo e sem erro é neutro (guia premium, pág. 8), como o "não salvas": âmbar fica para o que falta preencher.
  if (publicacao.versao === 0) return { texto: 'Ainda não publicado', tipo: 'neutro' };
  if (publicacao.alterado) return { texto: 'Alterações não publicadas', tipo: 'neutro' };
  return { texto: `Publicado v${publicacao.versao}`, tipo: 'sucesso' };
}

/**
 * Motivo de "Publicar" estar desabilitado (N18), ou `undefined` quando dá para publicar. A API publica uma versão idêntica
 * sem reclamar, então a tela segura: só quando há versão publicada, o plano é o ativo do aluno, nada mudou desde ela e
 * nada está por salvar. Plano inativo continua publicável (republicar é o jeito de reativá-lo). Nunca publicado, mesmo
 * vazio, fica habilitado: publicar valida e a lista de problemas diz o que falta. O texto fala de publicar (o "Já está
 * salvo." é do Salvar) e a próxima ação ("Ver como o aluno", PDF) fica na mesma barra.
 */
export function motivoSemPublicar(situacao: SituacaoDoEditor, p: { versao: number; alterado: boolean; ativo: boolean }): string | undefined {
  if (situacao !== 'salvo' || p.versao === 0 || p.alterado || !p.ativo) return undefined;
  return `Nada novo para publicar: o aluno já vê a v${p.versao}.`;
}

/**
 * Arranjo da barra do editor do plano do aluno (21/12), pela largura da faixa do título: `rotulos` (tudo por extenso, ao lado
 * do título), `icones` (Ver como o aluno, PDF e Validar só com o ícone), `mais` (os três em "Mais ações") e `duasLinhas` (celular
 * e janela estreita: o estado numa linha e Salvar e Publicar na de baixo). Estado, Salvar e Publicar aparecem em todos.
 * Larguras com o texto no tamanho normal, medidas na tela com o texto mais longo de cada peça; o texto maior as multiplica.
 */
export type ArranjoDaBarra = 'rotulos' | 'icones' | 'mais' | 'duasLinhas';
/** 320 do título, o vão e a barra por extenso (1243); só com os ícones, a barra mede 980; com "Mais ações", 876. */
const CABEM_OS_ROTULOS = 1580;
const CABEM_OS_ICONES = 984;
const CABE_NUMA_LINHA = 880;

export function arranjoDaBarra(largura: number, fatorTexto: number): ArranjoDaBarra {
  const l = largura / Math.max(1, fatorTexto);
  if (l >= CABEM_OS_ROTULOS) return 'rotulos';
  return l >= CABEM_OS_ICONES ? 'icones' : l >= CABE_NUMA_LINHA ? 'mais' : 'duasLinhas';
}

/** `19/10/2026` → `19/10` quando o ano é o corrente (textos curtos omitem o ano de agora). */
export function dataSemAnoCorrente(tela: string, agora: Date = new Date()): string {
  const ano = String(agora.getFullYear());
  return tela.endsWith(`/${ano}`) ? tela.slice(0, -5) : tela;
}

/** `2026-10-19T18:32:00Z` → `19/10 às 18:32` (ano só se não for o corrente), no fuso do aparelho. */
export function quandoPublicado(instante: string, agora: Date = new Date()): string {
  const d = new Date(instante);
  if (Number.isNaN(d.getTime())) return '—';
  const dois = (n: number) => String(n).padStart(2, '0');
  const ano = d.getFullYear() === agora.getFullYear() ? '' : `/${d.getFullYear()}`;
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}${ano} às ${horaDoSalvamento(d)}`;
}

/**
 * Linha de informação do plano na barra: "19/10 a 03/11 (da pasta) · publicado em 19/10 às 18:32". Sem período, só a
 * publicação; nunca publicado, "o aluno ainda não vê".
 */
export function infoDoPlano(p: { inicio: string; fim: string; daPasta: boolean; publicadoEm: string | null }, agora: Date = new Date()): string {
  const partes: string[] = [];
  if (p.inicio || p.fim) {
    partes.push(`${p.inicio ? dataSemAnoCorrente(p.inicio, agora) : '—'} a ${p.fim ? dataSemAnoCorrente(p.fim, agora) : '—'}${p.daPasta ? ' (da pasta)' : ''}`);
  }
  partes.push(p.publicadoEm ? `publicado em ${quandoPublicado(p.publicadoEm, agora)}` : 'o aluno ainda não vê');
  const texto = partes.join(' · ');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * Faixa de estado do editor de treino do aluno (09/12): o período sozinho, "08/12 a 22/12 · da pasta" (sem datas, vazio).
 * A publicação vai à parte, no selo da `visibilidadeDoPlano`.
 */
export function periodoDoPlano(p: { inicio: string; fim: string; daPasta: boolean }, agora: Date = new Date()): string {
  if (!p.inicio && !p.fim) return '';
  return `${p.inicio ? dataSemAnoCorrente(p.inicio, agora) : '—'} a ${p.fim ? dataSemAnoCorrente(p.fim, agora) : '—'}${p.daPasta ? ' · da pasta' : ''}`;
}

/**
 * O que o aluno vê, no selo da faixa de estado do editor de treino (09/12). Nunca publicado: "O aluno ainda não vê". Com a
 * versão agendada ele ainda vê a anterior ("Publicado v2 · agendado para 30/11"); rascunho mudado depois de publicar,
 * "Alterações não publicadas"; senão, "Publicado v3 em 19/10 às 18:32", em verde. `agendado` é o `rotuloAgendado`.
 */
export function visibilidadeDoPlano(
  p: Publicacao & { publicadoEm: string | null; agendado: string | null },
  agora: Date = new Date(),
): { texto: string; tipo: 'sucesso' | 'neutro' } {
  if (p.versao === 0) return { texto: 'O aluno ainda não vê', tipo: 'neutro' };
  if (p.agendado) return { texto: `Publicado v${p.versao} · ${p.agendado.charAt(0).toLowerCase()}${p.agendado.slice(1)}`, tipo: 'neutro' };
  if (p.alterado) return { texto: 'Alterações não publicadas', tipo: 'neutro' };
  return { texto: p.publicadoEm ? `Publicado v${p.versao} em ${quandoPublicado(p.publicadoEm, agora)}` : `Publicado v${p.versao}`, tipo: 'sucesso' };
}
