import { requisicao } from './cliente';
import { doMesmoDono } from './dono';

/** Acompanhamento ao vivo (`TreinoAoVivoDtos`): o sinal do aluno e a leitura da equipe. Sem foto, nota nem observação. */
export interface SinalDoTreino {
  planoVersaoId: string;
  sessaoUid: string;
  data: string;
  exercicioUid: string | null;
  iniciadoEm: string | null;
  /** `false` = concluiu ou descartou. */
  ativo: boolean;
  /** Ordem dos sinais deste aparelho. */
  sequencia: number;
}

export interface AlunoTreinando {
  alunoId: string;
  nome: string;
  sessao: string;
  exercicio: string | null;
  seriesFeitas: number;
  seriesTotal: number;
  atualizadoHaSegundos: number;
  atrasado: boolean;
}

export interface TreinandoAgora {
  itens: AlunoTreinando[];
}

export interface SerieAoVivo {
  tipo: string;
  feita: boolean;
  carga: number | null;
  repeticoes: number | null;
}

export interface TreinoAoVivoDetalhe {
  sessao: string;
  iniciadoEm: string;
  duracaoSegundos: number;
  atualizadoHaSegundos: number;
  atrasado: boolean;
  seriesFeitas: number;
  seriesTotal: number;
  volumeKg: number | null;
  exercicios: { nome: string; atual: boolean; series: SerieAoVivo[] }[];
}

/**
 * Sem repetir (sinal atrasado não pode abrir presença). O fim não renova a sessão (no "Sair" ela está indo embora) e tem prazo
 * curto, para não segurar a saída.
 */
export const sinalDoTreino = (corpo: SinalDoTreino) => requisicao<void>('/aluno/treino-ao-vivo', {
  metodo: 'POST', corpo, semRepetir: true, semRenovar: !corpo.ativo, limiteMs: corpo.ativo ? undefined : 3000,
});

type Treino = Omit<SinalDoTreino, 'ativo' | 'sequencia'>;

let sequencia = 0;
let aberto: { treino: Treino; meu: ReturnType<typeof doMesmoDono> } | null = null;

/** Envio direto, fora da fila offline: sinal perdido é perdido. */
export function enviarSinal(treino: Treino, ativo: boolean, meu = doMesmoDono()): Promise<void> {
  aberto = ativo ? { treino, meu } : null;
  sequencia = Math.max(Date.now(), sequencia + 1);
  return meu(() => sinalDoTreino({ ...treino, ativo, sequencia })).catch(() => undefined);
}

/** A escolha do próprio aluno (`TreinoAoVivoDtos.Preferencia`); `undefined` = ainda não lida, e aí o app não envia sinal. */
let escolha: boolean | undefined;
const ouvintes = new Set<() => void>();

function guardarEscolha(ligado: boolean | undefined) {
  escolha = ligado;
  // Desligado: o servidor já apagou o sinal, não há fim a mandar.
  if (ligado === false) aberto = null;
  ouvintes.forEach((avisar) => avisar());
}

export const escolhaDoAoVivo = () => escolha;
export const esquecerEscolhaDoAoVivo = () => guardarEscolha(undefined);
export function ouvirEscolhaDoAoVivo(avisar: () => void) {
  ouvintes.add(avisar);
  return () => { ouvintes.delete(avisar); };
}

const CAMINHO_DA_ESCOLHA = '/aluno/treino-ao-vivo/preferencia';
const guardar = (resposta: { ligado: boolean }) => {
  guardarEscolha(resposta.ligado);
  return resposta;
};
export const lerEscolhaDoAoVivo = () => requisicao<{ ligado: boolean }>(CAMINHO_DA_ESCOLHA).then(guardar);
export const definirEscolhaDoAoVivo = (ligado: boolean) =>
  requisicao<{ ligado: boolean }>(CAMINHO_DA_ESCOLHA, { metodo: 'PUT', corpo: { ligado } }).then(guardar);

/** Fim do sinal aberto, se houver. Nunca rejeita. */
export const encerrarSinalAberto = (): Promise<void> => (aberto ? enviarSinal(aberto.treino, false, aberto.meu) : Promise.resolve());

export const treinandoAgora = (meus: boolean) => requisicao<TreinandoAgora>(`/painel/treinando-agora?meus=${meus}`, { semRepetir: true });

export const treinoAoVivoDoAluno = (alunoId: string) => requisicao<{ treino: TreinoAoVivoDetalhe | null }>(`/alunos/${encodeURIComponent(alunoId)}/treino-ao-vivo`, { semRepetir: true });
