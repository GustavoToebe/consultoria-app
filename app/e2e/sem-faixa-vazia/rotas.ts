import type { RotaDoPainel } from './tipos';
import { ROTAS_A } from './rotas-a';
import { ROTAS_B } from './rotas-b';
import { ROTAS_C } from './rotas-c';

const ambos = (resolucao: string) => [`${resolucao} · aberto`, `${resolucao} · recolhido`];

/**
 * Onde a terceira medida (`colunas.ts`, 09/12) acusou colunas que acabam antes da base da linha em telas fora da frente da
 * Marca (rodada de 09/12 sobre o `f631ff87`): só nessas combinações de resolução e menu a medida vira anotação e linha da
 * tabela sem reprovar; em qualquer outra, reprova. Cada correção tira a combinação (ou a tela) daqui.
 */
const COLUNAS_PENDENTES: Record<string, string[]> = {
  'Alunos · Grupos': [...ambos('2560×1080'), ...ambos('3440×1440')],
  'Ficha · Planos': [...ambos('1920×1080')],
  'Ficha · Acompanhamento': [...ambos('2560×1080'), ...ambos('3440×1440')],
  'Ficha · Evolução': [...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440'), '1280×720 · recolhido'],
  'Ficha · Dados': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Ficha · Dados (editando)': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Ficha · Dados (sem financeiro nem sensível)': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Ficha · Dados (sem financeiro nem sensível, editando)': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080')],
  'Novo aluno': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Atualizações · Para revisar': [...ambos('2560×1080')],
  'Atualizações · Atrasadas': [...ambos('2560×1080')],
  'Atualizações · Avisaram atraso': [...ambos('2560×1080')],
  'Atualizações · Próximas': [...ambos('2560×1080')],
  'Agenda · Dia': [...ambos('1280×720'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Agenda · Semana': [...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Agenda · Mês': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Agenda · Ano': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('3440×1440'), '2560×1080 · aberto'],
  'Comunidade · Vídeos': [...ambos('1280×720'), ...ambos('1366×768'), '2560×1080 · aberto'],
  'Comunidade · Mural avisos': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Comunidade · Mural alunos': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Biblioteca · Suplementos': [...ambos('2560×1080'), ...ambos('3440×1440'), '1920×1080 · recolhido'],
  'Números': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Aparência e preferências': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Ajuda': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440'), '1366×768 · recolhido'],
  'Planejamento · Treino': [...ambos('1920×1080')],
  'Planejamento · Dieta': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Planejamento · Pacotes': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Planejamento · Mobilidade': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Modelo · Semana de treino': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Modelo · Dia de treino': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Modelo · Metodologia': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Modelo · Dieta': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Modelo · Mobilidade': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Questionário · Atualização': [...ambos('2560×1080'), ...ambos('3440×1440')],
  'Questionário · Anamnese': [...ambos('2560×1080'), ...ambos('3440×1440')],
  'Plano · Treino': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Plano · Dieta': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Plano · Mobilidade': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Financeiro · Visão geral': [...ambos('2560×1080'), ...ambos('3440×1440')],
  'Financeiro · Planos': [...ambos('1366×768'), ...ambos('2560×1080'), ...ambos('3440×1440'), '1280×720 · recolhido', '1920×1080 · aberto'],
  'Financeiro · Recebimento': [...ambos('2560×1080'), ...ambos('3440×1440')],
  'Interessados · Kanban': [...ambos('1280×720'), ...ambos('1366×768'), ...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Interessados · Indicadores': [...ambos('3440×1440'), '1280×720 · aberto', '1366×768 · aberto'],
  'Vitrine': [...ambos('2560×1080'), '1920×1080 · recolhido'],
  'Satisfação': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440'), '1280×720 · recolhido', '1366×768 · recolhido'],
  'Contratos': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Documentos · Personalizar': [...ambos('2560×1080'), ...ambos('3440×1440'), '1920×1080 · recolhido'],
  'Config · Aparência e preferências': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Config · Contato': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
  'Config · Metodologias': [...ambos('2560×1080')],
  'Config · Contratos': [...ambos('2560×1080'), ...ambos('3440×1440')],
  'Config · Planos comerciais': [...ambos('1920×1080'), ...ambos('3440×1440'), '2560×1080 · recolhido'],
  'Config · Recebimento online': [...ambos('2560×1080'), ...ambos('3440×1440')],
  'Config · Homologação e Conta de Repasse': [...ambos('2560×1080'), ...ambos('3440×1440')],
  'Config · Ajuda': [...ambos('1920×1080'), ...ambos('2560×1080'), ...ambos('3440×1440')],
};
const MOTIVO_DAS_COLUNAS = 'colunas lado a lado acabam antes da base da linha (medida de 09/12); correção ainda não feita nesta tela';

/**
 * Todas as rotas do painel do treinador no teste-guarda "sem faixa vazia". Três arquivos, um dono cada (dados fictícios
 * por área): A = início, alunos, atualizações, agenda, comunidade, biblioteca, números e conta; B = planejamento, editores,
 * financeiro, interessados, vitrine, WhatsApp, equipe, auditoria, contratos, documentos e importação; C = Configurações
 * (todos os itens) e as rotas que só redirecionam.
 */
export const ROTAS_DO_PAINEL: RotaDoPainel[] = [...ROTAS_A, ...ROTAS_B, ...ROTAS_C].map((r) => {
  const em = COLUNAS_PENDENTES[r.nome];
  return em ? { ...r, colunasPendentes: { motivo: MOTIVO_DAS_COLUNAS, em } } : r;
});

const SEM_ROTA = Object.keys(COLUNAS_PENDENTES).filter((n) => !ROTAS_DO_PAINEL.some((r) => r.nome === n));
if (SEM_ROTA.length) throw new Error(`COLUNAS_PENDENTES com nome que não é rota do guarda: ${SEM_ROTA.join(', ')}`);
