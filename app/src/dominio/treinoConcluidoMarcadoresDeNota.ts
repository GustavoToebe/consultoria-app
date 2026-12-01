import type { NotaDoExercicioParaTreinador } from '../api/tipos';
import { ROTULO_DA_NOTA, SELO_COM_NOTA, SEM_PERMISSAO_PARA_O_TEXTO } from './treinoConcluidoNaFicha';

/**
 * Marcador de nota no Progresso por exercício do treinador (D5 de `docs/planos/execucao-e-fim-do-treino-30-11.md`): o ponto
 * de uma data em que o aluno escreveu nota naquele exercício. Casa pelo `exercicioId` da biblioteca (o uid muda a cada
 * versão; com troca, vale o da alternativa) e pela `data`. Nota sem `exercicioId` (exercício livre) não tem progresso e
 * fica fora. A nota é dado do aluno: só na tela. Pura.
 */

export interface MarcadorDeNota {
  data: string;
  /** Os textos do dia (mais de uma sessão no mesmo dia dá mais de uma nota); vazio = só "Com nota". */
  textos: string[];
  /** Há nota cujo texto não veio (sem `ALUNO_SENSIVEL_LER`: a API só manda nota com texto, e o texto nulo). */
  semTexto: boolean;
}

/** As notas do exercício por data. */
export function marcadoresDoExercicio(notas: readonly NotaDoExercicioParaTreinador[], exercicioId: string): ReadonlyMap<string, MarcadorDeNota> {
  const porData = new Map<string, MarcadorDeNota>();
  for (const n of notas) {
    if (!n.exercicioId || n.exercicioId !== exercicioId) continue;
    const m = porData.get(n.data) ?? { data: n.data, textos: [], semTexto: false };
    const texto = n.texto?.trim();
    if (texto) m.textos.push(texto);
    else m.semTexto = true;
    porData.set(n.data, m);
  }
  return porData;
}

/** Corta o texto para o balão do gráfico (o texto inteiro fica na tabela): até `max` caracteres, com "…". */
export function textoCurto(texto: string, max = 80): string {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  return limpo.length <= max ? limpo : `${limpo.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Linha do balão e do leitor de tela: "Nota do aluno: texto" (os textos do dia juntos por " · ") ou, sem a permissão,
 * "Com nota · Conteúdo restrito à sua permissão".
 */
export function linhaDoMarcador(m: MarcadorDeNota, max = 80): string {
  if (!m.textos.length) return `${SELO_COM_NOTA} · ${SEM_PERMISSAO_PARA_O_TEXTO}`;
  return `${ROTULO_DA_NOTA}: ${textoCurto(m.textos.join(' · '), max)}`;
}
