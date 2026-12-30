import type { Configuracao, ConteudoDieta, ConteudoTreino, ExercicioPlano, FatoresDoAlimento, Serie, TreinoAtual, VersaoDetalhe } from '../api/tipos';
import { normalizarDieta } from './dieta';
import { ehReceitaDeCardio } from './receitasDeCardio';
import { normalizarTreino } from './editorTreino';
import { dataDaTela } from './formatos';
import { comFatoresDaBiblioteca } from './listaDeCompras';

/**
 * "Ver como o aluno" (C34): o que está no editor (salvo ou não) na forma que as telas do aluno consomem. É o inverso da
 * publicação: aqui o rascunho é montado como se tivesse sido publicado agora, sem gravar nada. Pura (sem rede, sem
 * relógio: `agora` vem de fora).
 *
 * O que a publicação copia e o rascunho ainda não tem:
 * - dieta: fator de correção, fator de cocção e grupo de cada item (`PlanoDietaService.paraPublicar`); vêm da biblioteca
 *   (`GET /alimentos/fatores`) e entram por `comFatoresDaBiblioteca`, como na prévia da lista de compras;
 * - os dois planos: `id` e `numero` da versão e `publicadoEm` (a prévia usa os da versão que seria publicada) e o período
 *   congelado na versão (a prévia usa o que está na tela; data em branco ou inválida vira nula);
 * - o pacote do aluno (`GET /aluno/painel`) ainda traz o que só o histórico dele sabe (`ultimasCargas`, `recordes`,
 *   `anteriores`) e o servidor lê a versão publicada de volta; nada disso existe no rascunho e a prévia não simula (fora
 *   do escopo do plano `ver-como-aluno`);
 * - ergogênicos: sem `ERGOGENICO_LER` o editor não os recebe, então a prévia da dieta sai sem eles mesmo que o aluno os veja.
 */

/** O que a prévia lê do `editor.estado` do `usePlanoEditor` (`plano`, `titulo`, `inicio`, `fim` e `conteudo`). */
export interface PlanoNoEditor<C> {
  /** `alunoId`: o aluno dono do plano (nulo ou ausente no modelo); a prévia o usa para ler a escolha de placas dele. */
  plano: { id: string; versaoPublicada: number; alunoId?: string | null };
  titulo: string;
  /** Como está na caixa de data da tela (`dd/mm/aaaa`); vazio ou inválido = sem data. */
  inicio: string;
  fim: string;
  conteudo: C;
}

/** Identidade da versão que a publicação criaria: a seguinte à última publicada. */
function versaoDaPrevia<C>(e: PlanoNoEditor<C>, agora: Date, tituloPadrao: string) {
  return {
    id: `previa-${e.plano.id}`,
    planoId: e.plano.id,
    numero: e.plano.versaoPublicada + 1,
    titulo: e.titulo.trim() || tituloPadrao,
    inicio: dataDaTela(e.inicio) ?? null,
    fim: dataDaTela(e.fim) ?? null,
    publicadoEm: agora.toISOString(),
  };
}

/** O treino do editor como `pacote.pacote.treino` (o `TreinoAtual` que as telas do aluno recebem). */
export function treinoDaPrevia(e: PlanoNoEditor<ConteudoTreino>, agora: Date): TreinoAtual {
  const { id, ...resto } = versaoDaPrevia(e, agora, 'Treino');
  return { ...resto, versaoId: id, conteudo: normalizarTreino(e.conteudo) };
}

/**
 * "Ver como o aluno" da receita de séries do Planejamento (D7 de 01/12): as séries num exercício de exemplo, o único de uma
 * sessão sem nome nem dia, com a metodologia da consultoria (os nomes FS e WS são os dela). Nada é inventado: o exercício
 * não tem nome (a tela diz "Exercício"), vídeo, observação nem carga; `progressao` ligada para não aparecer o "Foco em
 * controle" do Como fazer.
 */
export function planoDaReceitaDeSeries(receita: { id: string; nome: string }, series: Serie[], config: Configuracao): PlanoNoEditor<ConteudoTreino> {
  const exercicio: ExercicioPlano = { uid: 'receita', exercicioId: null, nome: '', modalidade: ehReceitaDeCardio({ series }) ? 'CARDIO' : null, videoUrl: null, observacao: null, progressao: true, unidade: 'kg', series };
  return {
    plano: { id: receita.id, versaoPublicada: 0 },
    titulo: receita.nome,
    inicio: '',
    fim: '',
    conteudo: {
      metodologia: { id: receita.id, nome: '', configuracao: config },
      objetivo: null,
      orientacoes: null,
      sessoes: [{ uid: 'receita', nome: '', diaSemana: null, tipo: 'TREINO', frequenciaSemanal: null, observacao: null, cardio: null, exercicios: [exercicio], grupos: [] }],
    },
  };
}

/**
 * "Ver como o aluno" do modelo de uma refeição do Planejamento (01/12): só as refeições do modelo (a raiz, que é onde o
 * "Salvar como modelo" e o editor de uma refeição as guardam), numa dieta sem mais nada. Orientações, observações,
 * suplementação, água, objetivo e o resto que um conteúdo antigo possa trazer ficam de fora: o aluno veria só a refeição.
 * Passa depois por `dietaDaPrevia`, como a dieta.
 */
export function planoDaRefeicao(e: PlanoNoEditor<ConteudoDieta>): PlanoNoEditor<ConteudoDieta> {
  return { ...e, conteudo: { ...normalizarDieta(null), refeicoes: e.conteudo.refeicoes } };
}

/**
 * A dieta do editor como `dieta` da `DietaAtual` do aluno, com fatores e grupo da biblioteca nos itens. `fatores` é o
 * resultado de `GET /alimentos/fatores` para `alimentosDaDieta(e.conteudo)`; lista vazia deixa os itens sem fator. Leva o
 * que o aluno vê dos valores (`exibicaoValores`, D1 de 14/12): a prévia esconde o mesmo que a tela do aluno.
 */
export function dietaDaPrevia(e: PlanoNoEditor<ConteudoDieta>, fatores: readonly FatoresDoAlimento[], agora: Date): VersaoDetalhe<ConteudoDieta> {
  return { ...versaoDaPrevia(e, agora, 'Dieta'), conteudo: comFatoresDaBiblioteca(normalizarDieta(e.conteudo), fatores) };
}
