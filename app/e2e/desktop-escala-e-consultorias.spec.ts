import { expect, test, type Page } from '@playwright/test';

import type { PainelTreinador } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Homologação do app de computador no que o navegador alcança, com o Tauri simulado: escala do Windows em 125% e 150% (a tela
 * em pixels do CSS e o `deviceScaleFactor`) e duas consultorias no mesmo computador. Não prova a janela nativa, o segundo
 * monitor nem o isolamento do SQLite (esse é teste do Rust). `CAPTURAS=<pasta>` grava as telas. Só dados fictícios.
 */
const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 7, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 24,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0,
  alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0, sessoesConcluidas7Dias: 0,
};

interface Conta { usuario: typeof TREINADOR; marca: typeof MARCA }
const A: Conta = { usuario: TREINADOR, marca: MARCA };
const B: Conta = {
  usuario: { ...TREINADOR, id: 'u0000000-0000-4000-8000-000000000009', nome: 'Treinador Norte', email: 'norte@exemplo.test' },
  marca: { ...MARCA, id: 'c0000000-0000-4000-8000-000000000009', nome: 'Equipe Norte' },
};

interface JanelaFalsa { bancosAbertos: string[] }

/** O banco falso é um por conta e fica no `localStorage` (faz de disco: passa de uma página para a outra). */
async function abrir(page: Page, conta: Conta, caminho: string, respostas: RespostasApi = { 'GET /painel': { corpo: PAINEL } }) {
  const base = await sessao(page, conta.usuario, { marca: conta.marca, permissoes: PERMISSOES_TREINADOR });
  const login = { ...(base['POST /auth/refresh'] as { corpo: object }).corpo, marca: conta.marca };
  await page.addInitScript((sessaoFalsa) => {
    const bancosAbertos: string[] = [];
    let aberto = '';
    const lerBanco = () => JSON.parse(localStorage.getItem(`banco-falso:${aberto}`) ?? '{}') as Record<string, string>;
    const gravarBanco = (b: Record<string, string>) => localStorage.setItem(`banco-falso:${aberto}`, JSON.stringify(b));
    const fila = { pendentes: 0, sincronizando: 0, conflitos: 0, erros: 0, estadoGeral: 'sincronizado' };
    let proximo = 1;
    const invocar = async (comando: string, args: Record<string, unknown> = {}): Promise<unknown> => {
      switch (comando) {
        case 'sessao_renovar': return { situacao: 'renovada', sessao: sessaoFalsa };
        case 'sessao_requisicao_api': {
          const e = args.entrada as { caminho: string; metodo: string; corpoJson?: unknown };
          const r = await fetch(`/api${e.caminho}`, {
            method: e.metodo, headers: { 'Content-Type': 'application/json' },
            body: e.corpoJson === undefined ? undefined : JSON.stringify(e.corpoJson),
          });
          const texto = await r.text();
          return { status: r.status, ok: r.ok, corpoJson: texto ? JSON.parse(texto) : undefined, sessaoEncerrada: false, trocaDeUsuario: false };
        }
        case 'obter_info_ambiente':
          return { versaoApp: '0.1.0', sistemaOperacional: 'windows', arquitetura: 'x86_64', ambiente: 'producao', urlApi: '', emDesenvolvimento: false };
        case 'banco_abrir_conta':
          aberto = `${args.consultoriaId}:${args.usuarioId}`;
          bancosAbertos.push(aberto);
          return { ambiente: 'producao', computadorCompartilhado: false, versaoEsquema: 1, resumoFila: fila };
        case 'banco_kv_ler': return lerBanco()[args.chave as string] ?? null;
        case 'banco_kv_gravar': gravarBanco({ ...lerBanco(), [args.chave as string]: args.valor as string }); return null;
        case 'banco_kv_remover': { const b = lerBanco(); for (const c of args.chaves as string[]) delete b[c]; gravarBanco(b); return null; }
        case 'banco_kv_listar_chaves': return Object.keys(lerBanco());
        case 'banco_fila_listar': case 'banco_rascunho_listar': return [];
        case 'banco_fila_resumo': return fila;
        case 'atualizacao_estado': return { fase: 'ociosa', versaoAtual: '0.1.0', canal: 'estavel', instalarAoSair: false };
        case 'plugin:event|listen': return proximo++;
        default: return null;
      }
    };
    Object.assign(window, {
      bancosAbertos,
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
        invoke: invocar, transformCallback: () => proximo++, unregisterCallback: () => undefined,
      },
    });
  }, login);
  const simulada = await simularApi(page, { ...base, ...respostas });
  await page.goto(caminho);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  return simulada;
}

const foto = async (page: Page, nome: string) => {
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nome}.png` });
};
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// Pixels do CSS = resolução ÷ escala, menos a barra de tarefas (48). O mínimo da janela é 1024×680 (`tauri.conf.json`): em
// 1366×768 a 125% a área útil é menor que ele, e aqui se confere só a parte visível.
const ESCALAS = [
  { nome: '1920x1080-125', escala: 1.25, viewport: { width: 1536, height: 816 } },
  { nome: '1920x1080-150', escala: 1.5, viewport: { width: 1280, height: 672 } },
  { nome: '1366x768-125', escala: 1.25, viewport: { width: 1093, height: 566 } },
];

for (const { nome, escala, viewport } of ESCALAS) {
  test.describe(`escala ${nome}`, () => {
    test.use({ viewport, deviceScaleFactor: escala });

    test(`barras, botões da janela e menu dentro da tela, sem rolagem lateral (${nome})`, async ({ page }) => {
      const { errosDaPagina } = await abrir(page, A, '/treinador');
      expect(await page.evaluate(() => window.devicePixelRatio)).toBe(escala);
      for (const caminho of ['/treinador', '/treinador/alunos', '/treinador/configuracoes']) {
        if (caminho !== '/treinador') await page.goto(caminho);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
        for (const id of ['janela-btn-minimizar', 'janela-btn-maximizar', 'janela-btn-fechar', 'barra-sync-pill', 'barra-menu-opcoes']) {
          await expect(page.getByTestId(id), `${id} em ${caminho}`).toBeInViewport({ ratio: 1 });
        }
        expect(await semRolagemLateral(page), caminho).toBe(true);
        await foto(page, `${nome}-${caminho.split('/').pop()}`);
      }
      await page.getByTestId('barra-menu-opcoes').click();
      await expect(page.getByTestId('menu-principal-desktop')).toBeInViewport({ ratio: 1 });
      await foto(page, `${nome}-menu`);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('duas consultorias no mesmo computador: cada uma abre o banco dela e não vê o Início guardado da outra', async ({ context }) => {
  const abertos = (p: Page) => p.evaluate(() => (window as unknown as JanelaFalsa).bancosAbertos);
  const guardado = (p: Page, c: Conta) => p.evaluate((conta) => Object.keys(JSON.parse(localStorage.getItem(`banco-falso:${conta}`) ?? '{}') as object)
    .filter((chave) => chave.startsWith('copia-inicio:painel')).sort(), `${c.marca.id}:${c.usuario.id}`);
  // Quem não tem acesso total lê o painel duas vezes: o de Todos (Início sem alunos) e o dos seus.
  const DO_PAINEL = ['copia-inicio:painel:meus:7', 'copia-inicio:painel:todos:7'];
  const carimbo = (p: Page) => p.getByText(/^Atualizado às \d{1,2}h\d{2}$/);
  // Só existe com a resposta do painel na tela. O carimbo não serve para isto: as outras consultas do Início também o põem.
  const doPainel = (p: Page) => p.getByText('Ativos com acesso');
  const semPainel: RespostasApi = { 'GET /painel': { status: 500, corpo: { erro: 'fora' } } };

  const daA = await context.newPage();
  await abrir(daA, A, '/treinador');
  await expect(carimbo(daA)).toBeVisible();
  await expect(doPainel(daA)).toBeVisible();
  await expect.poll(() => guardado(daA, A)).toEqual(DO_PAINEL);
  expect(await abertos(daA)).toContain(`${A.marca.id}:${A.usuario.id}`);
  await daA.close();

  // A B entra com o servidor sem responder o painel: se o app lesse o banco da A, o Início dela apareceria.
  const daB = await context.newPage();
  await abrir(daB, B, '/treinador', semPainel);
  await expect(daB.getByText(B.marca.nome).first()).toBeVisible();
  await expect(daB.getByText('Não carregou.').first()).toBeVisible();
  await expect(doPainel(daB)).toHaveCount(0);
  await expect(daB.getByText(A.marca.nome)).toHaveCount(0);
  expect(await abertos(daB)).toEqual([`${B.marca.id}:${B.usuario.id}`]);
  expect(await guardado(daB, A)).toEqual(DO_PAINEL);
  await foto(daB, 'duas-consultorias-b-sem-resposta');
  await daB.close();

  // A A volta, também sem resposta: o que ela guardou continua lá.
  const deVolta = await context.newPage();
  await abrir(deVolta, A, '/treinador', semPainel);
  await expect(doPainel(deVolta)).toBeVisible();
  await expect(deVolta.getByText(B.marca.nome)).toHaveCount(0);
  await foto(deVolta, 'duas-consultorias-a-de-volta');
});
