import type { DestinoDoAgente, TelaDoDestino } from '../api/tipos';

/**
 * O botão que abre a tela certa quando o Over não faz o que a pessoa pediu. O servidor manda um código (espelho de `DestinoNoApp`,
 * no pacote `agente` da API), já com a permissão conferida; o endereço é daqui. Código novo = uma linha aqui.
 */
const DESTINOS: Readonly<Record<TelaDoDestino, (aluno: { id: string; nome: string }) => { rotulo: string; href: string }>> = {
  PLANOS_DO_ALUNO: (a) => ({ rotulo: `Abrir os planos de ${a.nome}`, href: `/treinador/alunos/${a.id}?aba=planos` }),
  CADASTRO_DO_ALUNO: (a) => ({ rotulo: `Abrir a ficha de ${a.nome}`, href: `/treinador/alunos/${a.id}?aba=ficha` }),
  ACESSO_DO_ALUNO: (a) => ({ rotulo: `Abrir o acesso de ${a.nome}`, href: `/treinador/alunos/${a.id}?aba=ficha&secao=acesso` }),
  COBRANCAS: () => ({ rotulo: 'Abrir as cobranças', href: '/treinador/financeiro?aba=cobrancas' }),
  COMO_EU_TRABALHO: () => ({ rotulo: 'Abrir Como eu trabalho', href: '/treinador/configuracoes/assistente-de-ia?aba=trabalho' }),
  NOVO_ALUNO: () => ({ rotulo: 'Abrir Novo aluno', href: '/treinador/alunos/novo' }),
  AGENDA: () => ({ rotulo: 'Abrir a Agenda', href: '/treinador/agenda' }),
  BIBLIOTECA: () => ({ rotulo: 'Abrir a Biblioteca', href: '/treinador/biblioteca' }),
  PLANEJAMENTO: () => ({ rotulo: 'Abrir o Planejamento', href: '/treinador/planejamento' }),
  POSTS: () => ({ rotulo: 'Abrir os Posts', href: '/treinador/posts' }),
  EQUIPE: () => ({ rotulo: 'Abrir a Equipe', href: '/treinador/equipe' }),
};

/** Nulo = sem botão: código que este app não conhece, tela de aluno sem o aluno ou tela que a pessoa não abre. */
export function botaoDoDestino(d: DestinoDoAgente, podeAbrir: (caminho: string) => boolean): { rotulo: string; href: string } | null {
  if (!Object.hasOwn(DESTINOS, d.tela) || (d.tela.endsWith('_DO_ALUNO') && !d.alunoId)) return null;
  const botao = DESTINOS[d.tela]({ id: d.alunoId ?? '', nome: d.aluno ?? 'o aluno' });
  return podeAbrir(botao.href.split('?')[0]) ? botao : null;
}
