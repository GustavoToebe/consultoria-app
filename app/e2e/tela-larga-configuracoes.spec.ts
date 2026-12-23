import { expect, test, type Page } from '@playwright/test';

import { CARTOES_DE_CONFIGURACAO } from '../src/dominio/configuracoes';
import { ROTA_INTEIRA_DO_ITEM } from '../src/dominio/rotasDasConfiguracoes';
import { CONSULTORIA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Configurações em tela larga (06/12, Gustavo: "telas largas, sem faixas vazias"): com a lista ao lado, todo item começa
 * colado a ela (só o recuo da `Tela`), nunca numa coluna estreita no meio da área. Passa por todos os itens do catálogo em
 * 1920 e 2560. Os blocos de teto próprio (Padrões do acompanhamento sem o ciclo, Editor de treino, Aviso para quem sumiu,
 * Planilha completa) seguem `useAlinhamentoDoBloco`. Só dados fictícios; rotas sem resposta mostram o erro da tela,
 * o que basta para medir onde o bloco começa.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ACESSO_TOTAL = [
  ...PERMISSOES_TREINADOR, 'MARCA_ALTERAR', 'CONTA_LER', 'EQUIPE_LER', 'AUDITORIA_LER', 'MODELO_LER', 'FINANCEIRO_LER',
  'BIBLIOTECA_ALTERAR', 'AGENDA_LER', 'BIBLIOTECA_LER', 'ATUALIZACAO_LER', 'WHATSAPP_ALTERAR', 'CONTRATO_LER', 'ALUNO_SENSIVEL_LER',
];

async function abrir(page: Page, largura: number, caminho: string) {
  await page.setViewportSize({ width: largura, height: 1000 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: ACESSO_TOTAL, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, pagamentosHabilitados: true,
      recebimentoOnlineHabilitado: true, overtrainingPayHabilitado: true, whatsappHabilitado: true, contratosHabilitados: true, regrasAtencaoHabilitada: true, emailDominioProprioHabilitado: true, googleAgendaHabilitado: true,
    })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /consultoria': { corpo: CONSULTORIA },
    'GET /contratos/modelos': { corpo: [] },
    'GET /reengajamento/configuracao': { corpo: { ligado: true, dias: 7, texto: 'Oi, {primeiro_nome}! Sentimos sua falta.', versao: 1 } },
  });
  await page.goto(caminho);
  return api;
}

/**
 * Distância da borda da lista de Configurações ao título e ao que se desenha mais à esquerda na área do item (texto, cartão,
 * campo), e da direita da área ao que se desenha mais à direita.
 */
async function margensDoItem(page: Page) {
  return page.evaluate(() => {
    let coluna = document.querySelector('nav[aria-label="Configurações"], [role="navigation"][aria-label="Configurações"]') as HTMLElement | null;
    while (coluna?.parentElement && coluna.getBoundingClientRect().width < 300) coluna = coluna.parentElement;
    const titulo = document.querySelector('h1, [role="heading"][aria-level="1"]') as HTMLElement | null;
    if (!coluna || !titulo) return null;
    let area: HTMLElement = titulo;
    while (area.parentElement && area.parentElement !== coluna.parentElement) area = area.parentElement;
    const bordas = area.getBoundingClientRect();
    let esquerda = Infinity;
    for (const el of Array.from(area.querySelectorAll('*')) as HTMLElement[]) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.width > bordas.width - 40) continue;
      const estilo = getComputedStyle(el);
      const desenha = el.children.length === 0 || parseFloat(estilo.borderLeftWidth) > 0 || !['rgba(0, 0, 0, 0)', 'transparent'].includes(estilo.backgroundColor);
      if (desenha) esquerda = Math.min(esquerda, r.left);
    }
    const fim = coluna.getBoundingClientRect().right;
    return { titulo: titulo.getBoundingClientRect().left - fim, conteudo: esquerda - fim };
  });
}

// O maior recuo de uma `Tela` (o da ultralarga e a folga própria de Ajustes e Ajuda ficam abaixo disto); a coluna estreita
// centralizada de antes começava a 362 (1920) e a 682 (2560) px da lista.
const RECUO_MAXIMO = 48;
// Termos e privacidade entra desde 11/12: o bloco (índice, texto de até 720 e notas) para em 1400 encostado na lista, com a
// sobra só à direita (`termos.spec.ts` confere a sobra e o teto).
// Os que mudaram de lugar (10/12) só redirecionam: Metodologias, Formulários, Contratos e Ajuda saem de Configurações, e a
// Planilha completa e o Dicionário viraram abas da Importação (medida pelo item Importação).
const FORA = new Set(['planilha-completa', 'dicionario-da-importacao', ...CARTOES_DE_CONFIGURACAO.filter((c) => c.lugar).map((c) => c.id)]);

for (const largura of [1920, 2560]) {
  test(`${largura}: todo item de Configurações começa colado à lista, sem faixa vazia entre os dois`, async ({ page }) => {
    test.setTimeout(300_000);
    for (const item of Object.keys(ROTA_INTEIRA_DO_ITEM).filter((i) => !FORA.has(i))) {
      const { errosDaPagina } = await abrir(page, largura, `/treinador/configuracoes/${item}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(async () => {
        const m = await margensDoItem(page);
        expect(m, item).not.toBeNull();
        expect(m!.titulo, `${item}: título`).toBeLessThanOrEqual(RECUO_MAXIMO + 1);
        expect(m!.conteudo, `${item}: conteúdo`).toBeLessThanOrEqual(RECUO_MAXIMO + 1);
      }).toPass({ timeout: 10_000 });
      expect(errosDaPagina, item).toEqual([]);
    }
  });
}
