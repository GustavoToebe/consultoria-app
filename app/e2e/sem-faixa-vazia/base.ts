import type { Page } from '@playwright/test';

import { CONSULTORIA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from '../api-falsa';
import type { RotaDoPainel } from './tipos';

/** Todas as permissões do painel: o teste mede onde o conteúdo fica, não o que a pessoa pode ver. */
export const ACESSO_TOTAL = [
  ...PERMISSOES_TREINADOR, 'MARCA_ALTERAR', 'CONTA_LER', 'EQUIPE_LER', 'AUDITORIA_LER', 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'FINANCEIRO_LER',
  'FINANCEIRO_ALTERAR', 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR', 'AGENDA_LER', 'ATUALIZACAO_LER', 'WHATSAPP_ALTERAR', 'CONTRATO_LER', 'ALUNO_SENSIVEL_LER',
  'ALUNO_SENSIVEL_ALTERAR', 'QUESTIONARIO_LER', 'QUESTIONARIO_ALTERAR', 'INSCRICAO_LER', 'INSCRICAO_ALTERAR', 'ANAMNESE_LER', 'ANAMNESE_ALTERAR',
  'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR', 'REGISTRO_LER', 'PAINEL_VER', 'VITRINE_LER',
  'VITRINE_ALTERAR', 'PASTA_ALTERAR', 'ERGOGENICO_LER', 'ERGOGENICO_ALTERAR', 'DOCUMENTO_LER', 'DOCUMENTO_ALTERAR', 'COMUNIDADE_LER', 'COMUNIDADE_ALTERAR',
  'PERFIL_ALTERAR', 'USUARIO_ALTERAR', 'SATISFACAO_LER', 'SATISFACAO_ALTERAR',
];

/** O que o painel pede em quase toda tela: nada além de respostas vazias. Cada rota põe os dados que enchem a sua. */
export const PAINEL_BASE: RespostasApi = {
  'GET /inscricoes': { corpo: { itens: [], total: 0 } },
  'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
  'GET /consultoria': { corpo: CONSULTORIA },
};

export interface Resolucao { largura: number; altura: number; nome: string }

/** Os dois públicos de monitor do pedido de 07/12: 16:9 (1920×1080, e os notebooks 1366×768 e 1280×720) e 21:9 (2560×1080 e 3440×1440). */
export const RESOLUCOES: Resolucao[] = [
  { largura: 1280, altura: 720, nome: '1280×720' },
  { largura: 1366, altura: 768, nome: '1366×768' },
  { largura: 1920, altura: 1080, nome: '1920×1080' },
  { largura: 2560, altura: 1080, nome: '2560×1080' },
  { largura: 3440, altura: 1440, nome: '3440×1440' },
];

/** Abre a rota com a sessão de acesso total, na resolução e com o menu lateral aberto ou recolhido. */
export async function abrirRota(page: Page, rota: RotaDoPainel, resolucao: Resolucao, menuRecolhido: boolean) {
  await page.setViewportSize({ width: resolucao.largura, height: resolucao.altura });
  await page.addInitScript((recolhido) => {
    try { localStorage.setItem('menu-lateral-recolhido', recolhido ? '1' : '0'); } catch { /* sem armazenamento */ }
  }, menuRecolhido);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: ACESSO_TOTAL, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, pagamentosHabilitados: true, recebimentoOnlineHabilitado: true,
      overtrainingPayHabilitado: true, whatsappHabilitado: true, contratosHabilitados: true, regrasAtencaoHabilitada: true, vitrineHabilitada: true,
      cicloHabilitado: true, retornoHabilitado: true, migracaoAssistidaHabilitada: true, pushHabilitado: true,
      funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'], ...rota.eu,
    })),
    ...PAINEL_BASE,
    ...rota.api,
  });
  await rota.preparar?.(page);
  await page.goto(rota.caminho);
  await rota.abrir?.(page);
  return api;
}
