import type { Compromisso } from '../api/agendaTipos';
import type { PessoaDaTarefa, Tarefa, Tema } from '../api/tipos';
import { tituloDoCompromisso } from './agendaDoInicio';
import { plural } from './formatos';
import type { Preferencias } from './preferencias';
import { temporizadorEmTexto, type Contagem, type VisaoDoRelogio } from './relogio';
import { gruposDeTarefas, legendaDaTarefa } from './tarefas';

// Painel flutuante do app de computador. A janela principal busca e monta o resumo; o painel só mostra. Entra campo a campo:
// nada de observação, saúde, dieta, peso ou cobrança, e o que o "olho" esconde é decidido aqui.

export type DestinoDoPainel = 'INICIO' | 'AGENDA' | 'ATUALIZACOES' | 'MENSAGENS' | 'INTERESSADOS' | 'TAREFAS' | 'FOCO';
export const ROTA_DO_PAINEL: Record<DestinoDoPainel, string> = {
  INICIO: '/treinador',
  AGENDA: '/treinador/agenda',
  ATUALIZACOES: '/treinador/atualizacoes',
  MENSAGENS: '/treinador/mensagens',
  INTERESSADOS: '/treinador/interessados',
  TAREFAS: '/treinador/tarefas',
  FOCO: '/treinador/foco',
};

/** O espelho de `Pedido` (`painel.rs`). */
export type PedidoDoPainel =
  | { tipo: 'CRIAR_TAREFA'; pedidoId: string; titulo: string }
  | { tipo: 'CONCLUIR_TAREFA' | 'REABRIR_TAREFA'; id: string };

export interface PreferenciasDoPainel { aberto: boolean; barra: boolean; fixado: boolean; oculto: boolean; musica: boolean }

/** O que está tocando no computador (`Tocando`, em `musica.rs`). Fica só na janela do painel: nunca no resumo, que vai ao banco. */
export interface MusicaDoPainel {
  titulo: string;
  artista: string;
  /** Vazio quando o programa não foi reconhecido. */
  programa: string;
  /** Falso = em pausa. */
  tocando: boolean;
  podeAlternar: boolean;
  podeVoltar: boolean;
  podeAvancar: boolean;
}
export type AcaoDaMusica = 'TOCAR' | 'PAUSAR' | 'VOLTAR' | 'AVANCAR';

/** O programa vem antes do artista: nome comprido de artista não o corta. */
export const textosDaMusica = ({ titulo, artista, programa }: Pick<MusicaDoPainel, 'titulo' | 'artista' | 'programa'>) => ({
  titulo: titulo || 'Sem título', legenda: [programa, artista].filter(Boolean).join(' · '),
});

/** O bastante para o painel ficar com a cara do app: ele não tem sessão. */
export interface AparenciaDoPainel {
  preferencias: Pick<Preferencias, 'tema' | 'contraste' | 'corDeAcao' | 'corDeAcaoPersonalizada' | 'tamanhoTexto' | 'bordasReforcadas'>;
  temaPadrao: Tema | null;
  corPrimaria: string | null;
}

// O resumo guarda o dia e a hora, não o texto: guardado para quando faltar internet, ele é lido em outro dia.
export interface CompromissoDoPainel { id: string; data: string; hora: string; titulo: string; alunos: number }
export interface TarefaDoPainel {
  id: string; titulo: string; data: string | null; hora: string | null; pessoa: { tipo: PessoaDaTarefa['tipo']; nome: string | null } | null;
}

export interface ResumoDoPainel {
  aparencia: AparenciaDoPainel | null;
  /** O dia de Brasília em que foi montado. */
  hoje: string;
  /** Quando os dados chegaram do servidor; nulo = ainda não chegaram. */
  atualizadoEm: number | null;
  semConexao: boolean;
  /** Nulo = sem permissão ou ainda não veio. O mesmo nos outros. */
  compromissos: CompromissoDoPainel[] | null;
  paraRevisar: number | null;
  naoLidas: number | null;
  interessados: number | null;
  tarefas: TarefaDoPainel[] | null;
}

export const COMPROMISSOS_NO_PAINEL = 4;
const TAREFAS_NO_PAINEL = 30;
/** Quantos dias à frente a principal pede. */
export const DIAS_DOS_COMPROMISSOS = 7;

export function montarResumo({ hoje, agora, compromissos, tarefas, ...resto }: Omit<ResumoDoPainel, 'hoje' | 'compromissos' | 'tarefas'> & {
  hoje: string; agora: number; compromissos: readonly Compromisso[] | null; tarefas: readonly Tarefa[] | null;
}): ResumoDoPainel {
  const grupos = tarefas && gruposDeTarefas(tarefas, hoje);
  return {
    ...resto,
    hoje,
    compromissos: compromissos && compromissos
      .filter((c) => !c.cancelado && Date.parse(c.fim) >= agora)
      .sort((a, b) => a.inicio.localeCompare(b.inicio))
      .slice(0, COMPROMISSOS_NO_PAINEL)
      .map((c) => ({ id: c.id, data: c.data, hora: c.hora, titulo: tituloDoCompromisso(c), alunos: c.participantes.length })),
    tarefas: grupos && [...grupos.atrasadas, ...grupos.hoje, ...grupos.depois, ...grupos.semData].slice(0, TAREFAS_NO_PAINEL).map((t) => ({
      id: t.id,
      titulo: t.titulo,
      data: t.data,
      hora: t.hora,
      pessoa: t.pessoa && { tipo: t.pessoa.tipo, nome: t.pessoa.nome },
    })),
  };
}

const rotuloDaPessoa = (tipo: PessoaDaTarefa['tipo']) => (tipo === 'ALUNO' ? 'Aluno' : 'Interessado');

const quandoE = (data: string | null, hora: string | null, hoje: string) => legendaDaTarefa({ pessoa: null, data, hora }, hoje);

export function compromissosDoPainel({ compromissos, hoje }: Pick<ResumoDoPainel, 'compromissos' | 'hoje'>, oculto: boolean): (CompromissoDoPainel & { quando: string })[] {
  return (compromissos ?? []).filter((c) => c.data >= hoje).map((c) => ({
    ...c, quando: quandoE(c.data, c.hora, hoje), titulo: oculto ? (c.alunos > 1 ? plural(c.alunos, 'aluno', 'alunos') : 'Aluno') : c.titulo,
  }));
}

export function tarefasDoPainel({ tarefas, hoje }: Pick<ResumoDoPainel, 'tarefas' | 'hoje'>, oculto: boolean): (TarefaDoPainel & { legenda: string; atrasada: boolean })[] {
  return (tarefas ?? []).map((t) => {
    const nome = t.pessoa && ((!oculto && t.pessoa.nome) || rotuloDaPessoa(t.pessoa.tipo));
    return {
      ...t, titulo: oculto ? 'Tarefa' : t.titulo, pessoa: t.pessoa && { tipo: t.pessoa.tipo, nome: oculto ? null : t.pessoa.nome },
      legenda: [nome, quandoE(t.data, t.hora, hoje)].filter(Boolean).join(' · '), atrasada: !!t.data && t.data < hoje,
    };
  });
}

/** O que a barra fina conta: o foco (ou a pausa); sem ele, o temporizador que acaba primeiro. */
export function tempoDaBarra(visao: VisaoDoRelogio | null, oculto: boolean): { rotulo: string; contagem: Contagem } | null {
  const foco = visao?.foco;
  if (foco && (foco.fase === 'FOCO' || foco.fase === 'PAUSA')) return { rotulo: foco.fase === 'FOCO' ? 'Foco' : 'Pausa', contagem: foco.contagem };
  const primeiro = (visao?.temporizadores ?? [])
    .filter((t) => t.contagem?.rodando)
    .sort((a, b) => a.contagem!.restanteMs - b.contagem!.restanteMs)[0];
  if (!primeiro) return null;
  return { rotulo: oculto ? 'Temporizador' : primeiro.nome || temporizadorEmTexto(primeiro.segundos), contagem: primeiro.contagem! };
}
