import { expect, test, type Page } from '@playwright/test';

import type { Compromisso, CompromissoDoAluno, ItemExtra } from '../src/api/agendaTipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje, sessaoDeAlunoComTreino, SESSOES_COM_DIAS } from './aluno';

/**
 * Agenda, etapa 4 (`docs/planos/agenda-etapa4-22-12.md`): agendas extras desligadas por padrão e presas à permissão, "Entrar"
 * no compromisso online, a confirmação do aluno e a cor por responsável. Guarda de largura em 390, 1280, 1366, 1920, 2560 e
 * 3440. Relógio em 19/10/2026, 12:00 de Brasília. Só dados fictícios.
 */

const HOJE = '2026-10-19';
const LINK = 'https://meet.example.com/sala-ficticia';
const ANA = { id: 'a0000000-0000-4000-8000-000000000001', nome: 'Ana Fictícia' };
const BRUNO = { id: 'u0000000-0000-4000-8000-000000000003', nome: 'Bruno Equipe' };

const ONLINE: Compromisso = {
  id: 'k1', responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome, participantes: [{ ...ANA, situacao: 'AGENDADO', confirmacao: 'VOU' }],
  cancelado: false, serieId: null, tipo: 'CONSULTA', ocorrenciaDaSerie: null, totalDaSerie: null, inicio: '2026-10-19T17:00:00Z', fim: '2026-10-19T18:00:00Z',
  data: HOJE, hora: '14:00', horaFim: '15:00', duracaoMinutos: 60, local: null, observacao: null, versao: 0, lembretesMinutos: [], linkChamada: LINK,
};
const COBRANCA: ItemExtra = { tipo: 'COBRANCA', data: '2026-10-20', alunoId: ANA.id, alunoNome: ANA.nome, valorCentavos: 15000 };

const PERMISSOES = ['AGENDA_LER', 'AGENDA_ALTERAR', 'FINANCEIRO_LER', 'EQUIPE_LER'];

async function abrirAgenda(page: Page, permissoes = PERMISSOES) {
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { pagamentosHabilitados: true, permissoes: [...PERMISSOES_TREINADOR, ...permissoes] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }, BRUNO] },
    'GET /agenda/compromissos': (p, route) => json(route, [ONLINE].filter((c) => c.data >= (p.busca.get('de') ?? '') && c.data <= (p.busca.get('ate') ?? ''))),
    'GET /agenda/agendas': { corpo: [] },
    'GET /agenda/eventos': { corpo: [] },
    'GET /agenda/resumo': { corpo: { dias: [] } },
    'GET /agenda/extras': { corpo: [COBRANCA] },
  });
  await page.goto(`/treinador/agenda?visao=semana&data=${HOJE}`);
  return api;
}

const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
/** No celular e nas larguras estreitas "Minhas agendas" fica no botão Agendas. */
async function abrirAgendas(page: Page) {
  const botao = page.getByRole('button', { name: 'Agendas', exact: true });
  await expect(botao.or(page.getByRole('checkbox', { name: 'Feriados nacionais' })).first()).toBeVisible();
  if (await botao.isVisible()) await botao.click();
}

test.describe('1280 px', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('as extras nascem desligadas; ligadas, aparecem só para leitura; a confirmação e o "Entrar" estão no resumo', async ({ page }) => {
    const { pedidos, errosDaPagina, naoTratadas } = await abrirAgenda(page);
    const compromisso = page.getByRole('button', { name: /^Abrir compromisso de Ana Fictícia.*confirmado/ });
    await expect(compromisso).toBeVisible();
    expect(pedidos.filter((p) => p.caminho === '/agenda/extras')).toHaveLength(0);
    for (const nome of ['Cobranças a vencer', 'Fim de contrato', 'Aniversários', 'Feriados nacionais']) {
      await expect(page.getByRole('checkbox', { name: nome })).not.toBeChecked();
    }

    await page.getByRole('checkbox', { name: 'Cobranças a vencer' }).click();
    await page.getByRole('button', { name: /^Abrir cobrança a vencer de Ana Fictícia/ }).click();
    const resumo = page.getByRole('dialog', { name: 'Cobrança a vencer' });
    await expect(resumo.getByText('R$ 150,00')).toBeVisible();
    await expect(resumo.getByRole('button', { name: 'Editar' })).toHaveCount(0);
    await expect(resumo.getByRole('button', { name: 'Abrir ficha' })).toBeVisible();
    await page.keyboard.press('Escape');

    await compromisso.click();
    const balao = page.getByRole('dialog', { name: 'Resumo do compromisso' });
    await expect(balao.getByText('Confirmou presença')).toBeVisible();
    await expect(balao.getByRole('button', { name: 'Entrar na chamada' })).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('switch', { name: 'Cor por responsável' }).click();
    await expect(page.getByRole('checkbox', { name: BRUNO.nome })).toBeChecked();
    await page.getByRole('checkbox', { name: TREINADOR.nome }).click();
    await expect(compromisso).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
    expect(naoTratadas).toEqual([]);
  });

  test('sem as permissões de financeiro, alunos e equipe, nada disso é oferecido', async ({ page }) => {
    await abrirAgenda(page, ['AGENDA_LER']);
    await expect(page.getByRole('checkbox', { name: 'Feriados nacionais' })).toBeVisible();
    for (const nome of ['Cobranças a vencer', 'Fim de contrato']) await expect(page.getByRole('checkbox', { name: nome })).toHaveCount(0);
    await expect(page.getByRole('switch', { name: 'Cor por responsável' })).toHaveCount(0);
  });
});

for (const [largura, altura] of [[390, 844], [1280, 800], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440]] as const) {
  test.describe(`guarda ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    test('extras ligadas e o resumo do compromisso cabem, sem rolagem de lado e com alvo de toque', async ({ page }) => {
      await abrirAgenda(page);
      await abrirAgendas(page);
      const feriados = page.getByRole('checkbox', { name: 'Feriados nacionais' });
      await feriados.click();
      await page.getByRole('checkbox', { name: 'Cobranças a vencer' }).click();
      await expect(feriados).toBeChecked();
      if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(await semRolagemDeLado(page)).toBe(true);

      // No celular a Semana é lista, e o "Abrir" da linha tem o mesmo nome.
      await page.getByRole('button', { name: /^Abrir compromisso de Ana Fictícia/ }).first().click();
      const entrar = page.getByRole('button', { name: 'Entrar na chamada' });
      await expect(entrar).toBeInViewport();
      expect((await entrar.boundingBox())!.height).toBeGreaterThanOrEqual(largura < 1024 ? 44 : 32);
      await page.screenshot({ path: test.info().outputPath(`agenda-etapa4-${largura}.png`) });
      expect(await semRolagemDeLado(page)).toBe(true);
    });
  });
}

for (const [largura, altura] of [[390, 844], [1280, 900]] as const) {
  test.describe(`aluno ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    test('responde "Não posso" e vê o "Entrar"', async ({ page }) => {
      await fixarHoje(page);
      const meu: CompromissoDoAluno = {
        id: 'k1', inicio: '2026-11-05T12:00:00Z', fim: '2026-11-05T13:00:00Z', data: '2026-11-05', hora: '09:00', horaFim: '10:00', duracaoMinutos: 60,
        local: null, situacao: 'AGENDADO', responsavelNome: 'Treinadora Teste', lembretesMinutos: [], linkChamada: LINK, confirmacao: null,
      };
      // O treinador remarca entre o que a tela mostra e o toque: o próximo POST recebe o 409.
      let remarcadoNoServidor = false;
      const api = await simularApi(page, {
        ...(await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS)),
        'GET /aluno/dieta': { corpo: { dieta: null } },
        'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
        'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
        'GET /aluno/compromissos': (_p, route) => json(route, [meu]),
        'GET /aluno/avisos-de-compromisso': { corpo: [] },
        'POST /aluno/compromissos/{id}/confirmacao': (p, route) => {
          const corpo = p.corpo as { resposta: 'VOU' | 'NAO_VOU'; inicio: string };
          if (remarcadoNoServidor || corpo.inicio !== meu.inicio) {
            remarcadoNoServidor = false;
            return json(route, erroApi(409, 'O compromisso mudou de horário.', 'COMPROMISSO_REMARCADO').corpo, 409);
          }
          meu.confirmacao = corpo.resposta;
          return route.fulfill({ status: 204 });
        },
      });
      await page.goto('/aluno');
      const naoPosso = page.getByRole('radio', { name: 'Não posso' });
      await naoPosso.scrollIntoViewIfNeeded();
      expect((await naoPosso.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await naoPosso.click();
      await expect(naoPosso).toBeChecked();
      await expect.poll(() => api.pedidos.filter((p) => p.caminho === '/aluno/compromissos/k1/confirmacao').map((p) => p.corpo)).toEqual([{ resposta: 'NAO_VOU', inicio: '2026-11-05T12:00:00Z' }]);
      await expect(page.getByRole('button', { name: /^Entrar na chamada/ })).toBeVisible();

      // Remarcado e recarregado (a volta para a aba busca de novo): a resposta antiga não fica marcada.
      const recarregar = () => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
      Object.assign(meu, { inicio: '2026-11-06T12:00:00Z', fim: '2026-11-06T13:00:00Z', data: '2026-11-06', confirmacao: null });
      await recarregar();
      await expect(page.getByText(/06\/11 · 09:00/)).toBeVisible();
      await expect(naoPosso).not.toBeChecked();

      // Toque com o horário que acabou de mudar: 409, a marca sai e o aviso diz o porquê.
      remarcadoNoServidor = true;
      await naoPosso.click();
      await expect(page.getByText('O compromisso mudou de horário.')).toBeVisible();
      await expect(naoPosso).not.toBeChecked();
      await page.screenshot({ path: test.info().outputPath(`aluno-etapa4-${largura}.png`) });
      expect(await semRolagemDeLado(page)).toBe(true);
    });
  });
}
