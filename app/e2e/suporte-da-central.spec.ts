import { expect, test } from '@playwright/test';

import type { EuResponse, LoginResponse, PainelTreinador, UsuarioResumo } from '../src/api/tipos';
import { erroApi, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/*
 * Suporte da Central (docs/planos/suporte-e-erros-10-12.md): a Central abre /suporte#codigo=...; a tela troca o código uma vez
 * (código só no corpo), tira o fragmento do endereço e entra na área do treinador com a faixa "Modo suporte". "Sair do suporte"
 * encerra no servidor (nunca o /auth/logout, que levaria o cookie de quem usa o navegador). O suporte age como o Administrador
 * (perfil de acesso total); cada ação vai para a auditoria com o operador. API simulada, só dados fictícios.
 */

const CODIGO = 'Cg1-_codigo-de-suporte-ficticio-0000000000a';
const OPERADOR: UsuarioResumo = { id: 's0000000-0000-4000-8000-000000000009', nome: 'Suporte — Operadora Fictícia', email: 'operadora@central.test', papel: 'TREINADOR' };
const LOGIN: LoginResponse = { accessToken: 'token-de-suporte-falso', expiresIn: 1800, usuario: OPERADOR, marca: MARCA };
const SUPORTE: Partial<EuResponse> = {
  perfil: { id: 'p0', nome: 'Administrador', acessoTotal: true },
  permissoes: [...PERMISSOES_TREINADOR, 'AUDITORIA_LER'],
  suporte: { operadorNome: 'Operadora Fictícia', expiraEm: '2026-12-10T12:30:00Z' },
};

/** O Início do dono numa consultoria sem alunos: todos os números do painel, zerados (o técnico vê o mesmo que o dono). */
const PAINEL_VAZIO: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 0,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0,
  alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0, sessoesConcluidas7Dias: 0,
};

for (const largura of [390, 1280]) {
  test.describe(`suporte da Central (${largura}px)`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
    });

    test('troca o código do fragmento, mostra a faixa e "Sair do suporte" encerra no servidor', async ({ page }, testInfo) => {
      expect(CODIGO).toHaveLength(43);
      const { pedidos, errosDaPagina, naoTratadas } = await simularApi(page, {
        ...(await sessao(page, OPERADOR, SUPORTE)),
        // Abre anônimo: a sessão de suporte nasce da troca, nunca do refresh.
        'POST /auth/refresh': erroApi(401, 'Sessão expirada.'),
        'POST /auth/suporte/trocar': { corpo: LOGIN },
        'POST /auth/suporte/sair': { status: 204 },
        'GET /alunos': { corpo: { itens: [], total: 0, pagina: 0 } },
        'GET /painel': { corpo: PAINEL_VAZIO },
        'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      });
      await page.goto(`/suporte#codigo=${CODIGO}`);
      const faixa = page.getByText('Modo suporte — Operadora Fictícia');
      await expect(faixa).toBeVisible();
      await expect(page.getByText('Não carregou.')).toHaveCount(0);
      await expect(page.getByText('Cada ação fica na auditoria da consultoria com o seu nome.')).toBeVisible();
      await expect.poll(() => page.url()).not.toContain('#codigo');
      // Acesso total, como o Administrador: a lista começa em todos.
      await expect(page.getByText('Responsável: Meus alunos')).toHaveCount(0);
      expect(pedidos.filter((p) => p.caminho === '/auth/suporte/trocar').map((p) => p.corpo)).toEqual([{ codigo: CODIGO }]);
      // Abrir a área do treinador não grava nada sozinho (a API recusa ao suporte a escrita na conta, como o token do push).
      expect(pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/'))).toEqual([]);
      // Com o acesso do dono o Início carrega inteiro: nenhuma rota que ele pede ficou sem resposta.
      expect(naoTratadas).toEqual([]);
      await page.screenshot({ path: testInfo.outputPath(`suporte-faixa-${largura}.png`), fullPage: true });

      await page.getByRole('button', { name: 'Sair do suporte' }).click();
      await expect(faixa).toHaveCount(0);
      expect(pedidos.filter((p) => p.caminho === '/auth/suporte/sair')).toHaveLength(1);
      expect(pedidos.filter((p) => p.caminho === '/auth/logout')).toHaveLength(0);
      // Nada da sessão de suporte fica no aparelho.
      expect(await page.evaluate(() => localStorage.getItem('treinos:perfil'))).toBeNull();
      expect(errosDaPagina).toEqual([]);
    });

    test('com a sessão de outra conta no navegador, a de suporte toma o lugar dela e a faixa fica', async ({ page }) => {
      const doTreinador = await sessao(page, TREINADOR);
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...doTreinador,
        // O refresh (cookie) abre a treinadora; o /eu muda para o do suporte só depois da troca.
        'GET /eu': (_pedido, route) => {
          const trocou = pedidos.some((x) => x.caminho === '/auth/suporte/trocar');
          const eu = trocou ? { ...(doTreinador['GET /eu'] as { corpo: EuResponse }).corpo, ...SUPORTE, usuario: OPERADOR }
            : (doTreinador['GET /eu'] as { corpo: EuResponse }).corpo;
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(eu) });
        },
        'POST /auth/suporte/trocar': { corpo: LOGIN },
        'GET /alunos': { corpo: { itens: [], total: 0, pagina: 0 } },
      });
      await page.goto(`/suporte#codigo=${CODIGO}`);
      const faixa = page.getByText('Modo suporte — Operadora Fictícia');
      await expect(faixa).toBeVisible();
      // A troca só sai depois do refresh, e nada abre a sessão da treinadora de novo por cima.
      const ordem = pedidos.map((p) => p.caminho);
      expect(ordem.indexOf('/auth/refresh')).toBeLessThan(ordem.indexOf('/auth/suporte/trocar'));
      await page.waitForTimeout(1500);
      await expect(faixa).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('código usado ou vencido mostra o aviso da API; link sem código não chama a API', async ({ page }, testInfo) => {
      const { pedidos, errosDaPagina } = await simularApi(page, {
        'POST /auth/suporte/trocar': erroApi(404, 'Código de suporte inválido ou vencido. Peça outro na Central.', 'NAO_ENCONTRADO'),
      });
      await page.goto(`/suporte#codigo=${CODIGO}`);
      await expect(page.getByRole('alert')).toContainText('Código de suporte inválido ou vencido. Peça outro na Central.');
      await page.screenshot({ path: testInfo.outputPath(`suporte-vencido-${largura}.png`), fullPage: true });

      await page.goto('/suporte');
      await expect(page.getByRole('alert')).toContainText('Este link de suporte não tem um código válido. Peça outro na Central.');
      expect(pedidos.filter((p) => p.caminho === '/auth/suporte/trocar')).toHaveLength(1);
      expect(errosDaPagina).toEqual([]);
    });
  });
}
