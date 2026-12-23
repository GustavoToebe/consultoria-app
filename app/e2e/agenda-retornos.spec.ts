import { expect, test, type Page } from '@playwright/test';

import type { RetornoPendente } from '../src/api/inscricoesTipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { detalheFalso, idDe, resumoFalso, rotasDaTela } from './inscricoes-falsas';

/**
 * Retornos de interessados na Agenda (Lote 5A de `docs/planos/interessados-crm-v2-21-12.md`): a agenda "Retornos de
 * interessados" ligada por padrão, o balão com "Concluir retorno" e "Abrir em Interessados", e o `?abrir=` da tela
 * Interessados. Relógio em 19/10/2026, 12:00 de Brasília. Só dados fictícios. Com CAPTURAS_DIR, guarda as imagens.
 */

const HOJE = '2026-10-19';
const pendente = (n: number, data: string, extra: Partial<RetornoPendente> = {}): RetornoPendente => ({
  id: `r-${n}`, descricao: 'Ligar para falar do plano', data, responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome, concluidoEm: null, concluidoPorNome: null, criadoEm: '2026-10-10T13:00:00Z', versao: 4,
  inscricaoId: idDe(n), inscricaoNome: `Pessoa Fictícia ${n}`, situacao: 'EM_CONTATO', atrasado: data < HOJE, ...extra,
});
const RETORNOS = [
  pendente(1, HOJE),
  pendente(2, '2026-10-20', { inscricaoNome: 'Maria Antonieta Fictícia de Albuquerque Cavalcanti Neta', descricao: 'Mandar a proposta do plano trimestral com o desconto combinado na primeira conversa e confirmar o horário' }),
];
const PERMISSOES = [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR', 'EQUIPE_LER'];
const NOME = /^Abrir retorno de Pessoa Fictícia 1,/;

async function abrirAgenda(page: Page, { retornos = RETORNOS, respostas = {}, permissoes = PERMISSOES, tema = 'CLARO', visao = 'semana', data = HOJE }:
  { retornos?: RetornoPendente[]; respostas?: RespostasApi; permissoes?: string[]; tema?: string; visao?: string; data?: string } = {}) {
  await fixarHoje(page);
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: permissoes as never })),
    ...rotasDaTela(),
    'GET /questionarios/opcoes': { corpo: [] },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /inscricoes/${idDe(1)}`]: { corpo: detalheFalso(resumoFalso(1)) },
    'GET /agenda/compromissos': { corpo: [] },
    'GET /agenda/agendas': { corpo: [] },
    'GET /agenda/eventos': { corpo: [] },
    'GET /agenda/resumo': { corpo: { dias: [] } },
    // Como a API: sem período, todos; com período, só os dele.
    'GET /inscricoes/retornos': (p, route) => json(route, retornos.filter((r) => r.data >= (p.busca.get('de') ?? '') && r.data <= (p.busca.get('ate') ?? '9999'))),
    ...respostas,
  });
  await page.goto(`/treinador/agenda?visao=${visao}&data=${data}`);
  await expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeVisible();
  return api;
}

const semRolagemDeLado = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
const capturar = async (page: Page, nome: string) => {
  if (process.env.CAPTURAS_DIR) await page.screenshot({ path: `${process.env.CAPTURAS_DIR}/${nome}.png`, animations: 'disabled' });
};
const filtro = (page: Page) => page.getByRole('checkbox', { name: 'Retornos de interessados' });
/** No celular "Minhas agendas" fica no botão Agendas. */
async function abrirAgendas(page: Page) {
  const botao = page.getByRole('button', { name: 'Agendas', exact: true });
  await expect(botao.or(filtro(page)).first()).toBeVisible();
  if (await botao.isVisible()) await botao.click();
}
async function fecharAgendas(page: Page) {
  if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

for (const [largura, altura] of [[390, 844], [1280, 900]] as const) {
  test.describe(`${largura} px`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    test('o retorno aparece ligado de saída; concluir tira da agenda', async ({ page }) => {
      let retornos = RETORNOS;
      const { pedidos, naoTratadas, errosDaPagina } = await abrirAgenda(page, { respostas: {
        'GET /inscricoes/retornos': (_p, route) => json(route, retornos),
        'POST /inscricoes/retornos/r-1/concluir': (_p, route) => { retornos = retornos.slice(1); return json(route, detalheFalso(resumoFalso(1))); },
      } });
      const item = page.getByRole('button', { name: NOME }).first();
      await expect(item).toBeVisible();
      const busca = pedidos.find((p) => p.caminho === '/inscricoes/retornos')!.busca;
      expect(busca.get('de')! <= HOJE && busca.get('ate')! >= HOJE).toBe(true);
      await semRolagemDeLado(page);
      await capturar(page, `agenda-claro-${largura}`);

      await item.click();
      const balao = page.getByRole('dialog', { name: 'Retorno de interessado' });
      await expect(balao.getByText('Pessoa Fictícia 1', { exact: true })).toBeVisible();
      await expect(balao.getByText('Ligar para falar do plano')).toBeVisible();
      await expect(balao.getByRole('button', { name: 'Abrir detalhes' })).toHaveCount(0);
      await expect(balao.getByRole('button', { name: 'Abrir em Interessados' })).toBeInViewport();
      const concluir = balao.getByRole('button', { name: 'Concluir retorno' });
      expect((await concluir.boundingBox())!.height).toBeGreaterThanOrEqual(largura < 1024 ? 44 : 32);
      await capturar(page, `balao-claro-${largura}`);
      await concluir.click();
      await expect(page.getByText('Retorno de Pessoa Fictícia 1 concluído.')).toBeVisible();
      await expect(balao).toHaveCount(0);
      await expect(page.getByRole('button', { name: NOME })).toHaveCount(0);
      expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/inscricoes')).map((p) => p.corpo)).toEqual([{ versao: 4 }]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('esconder pelo filtro tira os retornos; mostrar traz de volta', async ({ page }) => {
      await abrirAgenda(page);
      await expect(page.getByRole('button', { name: NOME }).first()).toBeVisible();
      await abrirAgendas(page);
      await expect(filtro(page)).toBeChecked();
      await capturar(page, `filtro-claro-${largura}`);
      await filtro(page).click();
      await expect(filtro(page)).not.toBeChecked();
      await fecharAgendas(page);
      await expect(page.getByRole('button', { name: NOME })).toHaveCount(0);
      await abrirAgendas(page);
      await filtro(page).click();
      await fecharAgendas(page);
      await expect(page.getByRole('button', { name: NOME }).first()).toBeVisible();
    });

    test('"Abrir em Interessados" abre a inscrição, limpa o endereço e o voltar retorna à Agenda', async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrirAgenda(page);
      await page.getByRole('button', { name: NOME }).first().click();
      await page.getByRole('button', { name: 'Abrir em Interessados' }).click();
      const inscricao = page.getByRole('dialog', { name: 'Pessoa Fictícia 1' });
      await expect(inscricao).toBeVisible();
      await expect(page).toHaveURL((u) => u.pathname === '/treinador/interessados' && !u.searchParams.has('abrir'));
      await capturar(page, `interessados-${largura}`);
      // A folha empilha e devolve a entrada dela depois de montar e de desmontar: voltar no meio disso só fecharia a folha.
      await page.waitForFunction(() => (window.history.state as { folhaNivel?: number } | null)?.folhaNivel === 1);
      await page.keyboard.press('Escape');
      await expect(inscricao).toHaveCount(0);
      await page.waitForFunction(() => !(window.history.state as { folhaNivel?: number } | null)?.folhaNivel);
      // A entrada de baixo, a que sobra, também não tem mais o `?abrir=` (senão a folha reabriria).
      await expect(page).toHaveURL((u) => u.pathname === '/treinador/interessados' && !u.searchParams.has('abrir'));
      await expect(page.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(/\/treinador\/agenda/);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('409 ao concluir: diz o que houve e o balão continua aberto', async ({ page }) => {
      await abrirAgenda(page, { tema: 'ESCURO', respostas: {
        'POST /inscricoes/retornos/r-1/concluir': (_p, route) => { const e = erroApi(409, 'Alterado em outro lugar.', 'CONFLITO_EDICAO'); return json(route, e.corpo, e.status); },
      } });
      await page.getByRole('button', { name: NOME }).first().click();
      const balao = page.getByRole('dialog', { name: 'Retorno de interessado' });
      await balao.getByRole('button', { name: 'Concluir retorno' }).click();
      await expect(balao.getByText(/^Este retorno mudou em outro lugar/)).toBeVisible();
      await expect(balao.getByRole('button', { name: 'Concluir retorno' })).toBeEnabled();
      await capturar(page, `erro-concluir-escuro-${largura}`);
    });

    test('a lista de retornos falha: avisa pelo nome e o resto da agenda segue', async ({ page }) => {
      await abrirAgenda(page, { respostas: { 'GET /inscricoes/retornos': erroApi(500, 'Falhou.') } });
      await expect(page.getByText(/Retornos de interessados/).first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Tentar de novo' }).first()).toBeVisible();
      await capturar(page, `erro-lista-claro-${largura}`);
    });

    test('atrasado e nome longo cabem na Lista, no tema escuro', async ({ page }) => {
      await abrirAgenda(page, { tema: 'ESCURO', visao: 'lista', data: '2026-10-17', retornos: [pendente(1, '2026-10-17'), RETORNOS[1]] });
      const atrasado = page.getByRole('button', { name: /^Abrir retorno de Pessoa Fictícia 1,.*, atrasado$/ }).first();
      await expect(atrasado).toBeVisible();
      await expect(page.getByText('Atrasado', { exact: true }).first()).toBeVisible();
      await semRolagemDeLado(page);
      await capturar(page, `lista-escuro-${largura}`);
      await page.getByRole('button', { name: /^Abrir retorno de Maria Antonieta/ }).first().click();
      await expect(page.getByRole('button', { name: 'Concluir retorno' })).toBeInViewport();
      await semRolagemDeLado(page);
      await capturar(page, `balao-longo-escuro-${largura}`);
    });

    test('no Mês e no Dia o nome do interessado aparece, sem rolagem de lado', async ({ page }) => {
      for (const visao of ['mes', 'dia']) {
        await abrirAgenda(page, { visao, retornos: [pendente(1, HOJE), pendente(3, '2026-10-15')] });
        await expect(page.getByText(/Pessoa Fictícia 1/).first()).toBeVisible();
        await semRolagemDeLado(page);
        await capturar(page, `${visao}-claro-${largura}`);
      }
    });

    test('sem retorno marcado, a agenda fica vazia e o filtro continua lá', async ({ page }) => {
      const { naoTratadas } = await abrirAgenda(page, { retornos: [] });
      await abrirAgendas(page);
      await expect(filtro(page)).toBeChecked();
      expect(naoTratadas).toEqual([]);
    });
  });
}

test('sem INSCRICAO_ALTERAR só abre; sem INSCRICAO_LER o filtro não existe e nada é pedido', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrirAgenda(page, { permissoes: PERMISSOES.filter((p) => p !== 'INSCRICAO_ALTERAR') });
  await page.getByRole('button', { name: NOME }).first().click();
  await expect(page.getByRole('button', { name: 'Abrir em Interessados' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Concluir retorno' })).toHaveCount(0);

  const outra = await context.newPage();
  await outra.setViewportSize({ width: 1280, height: 900 });
  const { pedidos } = await abrirAgenda(outra, { permissoes: PERMISSOES.filter((p) => !p.startsWith('INSCRICAO_')) });
  await expect(outra.getByRole('checkbox', { name: 'Compromissos com alunos' })).toBeVisible();
  await expect(filtro(outra)).toHaveCount(0);
  expect(pedidos.filter((p) => p.caminho === '/inscricoes/retornos')).toHaveLength(0);
});
