import { favoritosVisiveis, type TelaDoCatalogo } from './telas';

/** Já estão na barra de baixo ou no próprio Perfil: como favoritas, seriam a mesma linha duas vezes na tela. */
const JA_A_VISTA = new Set(['inicio', 'alunos', 'planejamento', 'biblioteca', 'configuracoes', 'ajuda', 'novidades', 'meus-dados', 'seguranca', 'minha-conta', 'marca', 'ajustes']);

/** Os atalhos fixos, na ordem da tela, e o que cada um abre. */
const DETALHES: Record<string, string> = {
  mensagens: 'Conversas do WhatsApp com alunos e interessados',
  agenda: 'Compromissos presenciais com os alunos, por dia ou semana',
  interessados: 'Link de inscrição e a fila de quem quer ser aluno',
  financeiro: 'Planos comerciais, cobranças e recebimentos dos alunos',
  contratos: 'Modelos de contrato e as assinaturas dos alunos',
  numeros: 'Alunos ativos, atualizações no prazo e meses anteriores',
  comunidade: 'Mural, vídeos e aulões para os alunos',
  posts: 'Artes e legendas para as redes sociais',
  vitrine: 'O que você oferece aos alunos',
  automacoes: 'Mensagens automáticas e as que esperam a sua revisão',
  satisfacao: 'Notas e comentários da pesquisa com os alunos',
  'sem-registro': 'Quem parou de registrar o treino',
};

export interface AtalhoDoPerfil { id: string; rotulo: string; href: string; detalhe?: string }

/**
 * Perfil › Atalhos, no celular (31/12): as telas do menu que não cabem na barra de baixo, as favoritas da pessoa primeiro (na ordem em que
 * ela marcou), cada tela uma vez. `permitidas` já vem de `telasPermitidas`: sem a permissão, o atalho não existe.
 */
export function atalhosDoPerfil(permitidas: readonly TelaDoCatalogo[], favoritos: readonly string[]): AtalhoDoPerfil[] {
  const favoritas = favoritosVisiveis(favoritos, permitidas).filter((t) => !JA_A_VISTA.has(t.id));
  const fixas = Object.keys(DETALHES).flatMap((id) => permitidas.find((t) => t.id === id) ?? []);
  return [...new Set([...favoritas, ...fixas])].map((t) => ({ id: t.id, rotulo: t.rotulo, href: t.href, detalhe: DETALHES[t.id] ?? t.lugar }));
}
