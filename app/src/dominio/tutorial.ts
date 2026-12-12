/**
 * Tutorial passo a passo da Ajuda (11/12, `docs/planos/tutorial-painel-lateral-11-12.md`): regra pura do painel lateral.
 * Os passos são os do guia (`ajuda/conteudo.ts`, `tutorial`); aqui só se decide quais a pessoa vê, onde ela está e o que o
 * botão da Ajuda diz. O progresso guardado é só o índice do passo na lista completa (estável quando o perfil muda), nas
 * preferências deste aparelho (`Preferencias.passoDoTutorial`).
 */

/** Teto do índice guardado: o maior tutorial tem 17 passos; valor fora disso é lixo e vira "sem progresso". */
const MAIOR_INDICE = 63;

/** O índice guardado, se for um inteiro plausível; qualquer outra coisa é "sem progresso" (`null`). */
export function normalizarPassoDoTutorial(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= 0 && valor <= MAIOR_INDICE ? valor : null;
}

/**
 * Índices (na lista completa) dos passos que a pessoa vê: passo sem tela vale sempre; com tela, só se o perfil pode
 * abri-la ("Só aparece o que o seu perfil permite"). A contagem "Passo N de M" usa só estes.
 */
export function passosVisiveisDoTutorial(passos: readonly { rota?: string }[], podeAbrir: (rota: string) => boolean): number[] {
  return passos.flatMap((p, i) => (!p.rota || podeAbrir(p.rota) ? [i] : []));
}

/**
 * Posição (entre os visíveis) de onde continuar: o passo guardado ou, se ele ficou invisível, o próximo visível depois
 * dele. Sem progresso, ou guardado depois do último visível, `null`.
 */
export function posicaoParaContinuar(visiveis: readonly number[], guardado: number | null): number | null {
  if (guardado === null) return null;
  const posicao = visiveis.findIndex((i) => i >= guardado);
  return posicao < 0 ? null : posicao;
}

/**
 * O botão do cartão da Ajuda: "Começar o tutorial" ou, com progresso depois do primeiro passo, "Continuar (passo N de M)".
 * "passo N de M" vai com espaços inquebráveis: no cartão estreito o rótulo quebra antes do parêntese, não no meio da contagem.
 */
export function rotuloDoBotaoDoTutorial(visiveis: readonly number[], guardado: number | null): string {
  const posicao = posicaoParaContinuar(visiveis, guardado);
  return posicao !== null && posicao > 0 ? `Continuar (passo\u00a0${posicao + 1}\u00a0de\u00a0${visiveis.length})` : 'Começar o tutorial';
}

/** Onde a pessoa está: "Passo 3 de 17", primeiro e último (o "Próximo" vira "Concluir"). */
export function andamentoDoTutorial(posicao: number, total: number): { posicao: number; primeiro: boolean; ultimo: boolean; progresso: string } {
  const p = Math.min(Math.max(posicao, 0), Math.max(total - 1, 0));
  return { posicao: p, primeiro: p === 0, ultimo: p >= total - 1, progresso: `Passo ${p + 1} de ${total}` };
}

/** Largura do painel lateral (pedido: ~380 a 420): 400 no PC; 360 no tablet, onde a tela ao lado já é estreita. */
export function larguraDoPainelDoTutorial(larguraDaJanela: number): number {
  return larguraDaJanela >= 1024 ? 400 : 360;
}

/**
 * Tecla com o foco dentro do painel: ← e → trocam de passo (menos num campo de texto, onde movem o cursor) e Esc fecha.
 * Fora do painel nenhuma tecla é do tutorial: a tela real continua com as dela.
 */
export function acaoDaTecla(tecla: string, emCampoDeTexto: boolean): 'anterior' | 'proximo' | 'fechar' | null {
  if (tecla === 'Escape') return 'fechar';
  if (emCampoDeTexto) return null;
  if (tecla === 'ArrowLeft') return 'anterior';
  if (tecla === 'ArrowRight') return 'proximo';
  return null;
}

/**
 * Elementos da tela que o tutorial destaca, além dos itens do menu (`menu:<caminho>`): quem desenha o elemento o registra
 * com `useAlvoDoPasseio` (o mesmo registro do "Conhecer o menu"). Sem o elemento na tela (perfil, lista vazia), o passo só
 * abre a tela.
 */
export const ALVOS_DO_TUTORIAL = {
  filtrosDosAlunos: 'tela:alunos:filtros',
  filtrosDasAtualizacoes: 'tela:atualizacoes:filtros',
  filtrosDaAgenda: 'tela:agenda:filtros',
} as const;
