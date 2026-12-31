/** Textos e regras do cartão do Início e da janela do fim do teste (`docs/planos/teste-gratis-avisos-e-fim.md`, PR 2). */

export const tituloDoCartao = (dias: number): string =>
  dias === 1 ? 'Teste grátis · último dia' : `Teste grátis · faltam ${dias} dias`;

export const tituloDaJanela = (dias: number): string =>
  dias === 1 ? 'Hoje é o último dia do seu teste' : `Faltam ${dias} dias do seu teste`;

/** Sem a contagem (ou sem aluno), a frase vai sem número. */
export function textoDosGuardados(alunos: number | null | undefined): string {
  if (!alunos) return 'Seus alunos, treinos e dietas ficam guardados';
  return alunos === 1 ? 'Seu 1 aluno, treinos e dietas ficam guardados' : `Seus ${alunos} alunos, treinos e dietas ficam guardados`;
}

/** "3 de 10 alunos do teste", com o limite que a API mandar; sem limite ou sem o item, nada. */
export function alunosDoTeste(itens: readonly { codigo: string; usado: number; limite: number | null }[] | undefined): string | null {
  const item = itens?.find((i) => i.codigo === 'alunos_ativos');
  if (!item || item.limite === null) return null;
  return `${item.usado} de ${item.limite} ${item.limite === 1 ? 'aluno' : 'alunos'} do teste`;
}

/**
 * As listas do menu, sem formulário na própria tela. A janela nunca abre fora delas (editor, ficha, formulário, Minha conta,
 * configurações): espera a pessoa chegar numa destas.
 */
const TELAS_LIVRES: ReadonlySet<string> = new Set([
  '/treinador', '/treinador/alunos', '/treinador/agenda', '/treinador/planejamento', '/treinador/biblioteca',
  '/treinador/interessados', '/treinador/numeros', '/treinador/atualizacoes', '/treinador/perfil',
]);

export const telaLivreParaJanela = (caminho: string): boolean => TELAS_LIVRES.has(caminho);
