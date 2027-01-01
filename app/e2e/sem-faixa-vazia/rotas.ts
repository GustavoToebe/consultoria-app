import type { RotaDoPainel } from './tipos';
import { ROTA_DAS_NOVIDADES_EM_MES_FRACO, ROTAS_A } from './rotas-a';
import { ROTAS_B } from './rotas-b';
import { ROTAS_C } from './rotas-c';
import { ROTAS_DOS_EDITORES_VAZIOS_NO_GUARDA } from './rotas-editores-vazios';
import { ROTAS_DA_FICHA } from './rotas-ficha';

/**
 * Todas as rotas do painel do treinador no teste-guarda "sem faixa vazia". Três arquivos, um dono cada (dados fictícios
 * por área): A = início, alunos, atualizações, agenda, comunidade, biblioteca, números e conta; B = planejamento, editores,
 * financeiro, interessados, vitrine, WhatsApp, equipe, auditoria, contratos, documentos e importação; C = Configurações
 * (todos os itens) e as rotas que só redirecionam. Mais os editores com o plano novo (`rotas-editores-vazios.ts`, 11/12), as abas da ficha do aluno sem dados e as que faltavam (`rotas-ficha.ts`, 11/12).
 */
export const ROTAS_DO_PAINEL: RotaDoPainel[] = [...ROTAS_A, ...ROTAS_B, ...ROTAS_C, ...ROTAS_DA_FICHA, ...ROTAS_DOS_EDITORES_VAZIOS_NO_GUARDA, ROTA_DAS_NOVIDADES_EM_MES_FRACO];
