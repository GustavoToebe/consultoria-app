import type { RotaDoPainel } from './tipos';
import { ROTAS_A } from './rotas-a';
import { ROTAS_B } from './rotas-b';
import { ROTAS_C } from './rotas-c';

/**
 * Todas as rotas do painel do treinador no teste-guarda "sem faixa vazia". Três arquivos, um dono cada (dados fictícios
 * por área): A = início, alunos, atualizações, agenda, comunidade, biblioteca, números e conta; B = planejamento, editores,
 * financeiro, interessados, vitrine, WhatsApp, equipe, auditoria, contratos, documentos e importação; C = Configurações
 * (todos os itens) e as rotas que só redirecionam.
 */
export const ROTAS_DO_PAINEL: RotaDoPainel[] = [...ROTAS_A, ...ROTAS_B, ...ROTAS_C];
