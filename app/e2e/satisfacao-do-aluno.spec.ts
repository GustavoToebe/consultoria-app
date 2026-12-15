import { expect, test, type Page } from '@playwright/test';

import type { PesquisaPendente, RespostaDaPesquisa } from '../src/api/satisfacao';
import { ALUNO, erroApi, json, simularApi, type RespostasApi } from './api-falsa';
import { fixarHoje, SESSOES_COM_DIAS, sessaoDeAlunoComTreino } from './aluno';

/**
 * Pesquisa de satisfação do aluno (`docs/planos/pesquisa-de-satisfacao-nps.md`): o cartão do Início (aparece com convite,
 * "Agora não" some e avisa o servidor, o "Ver meu treino" continua na primeira tela em 390), os passos (3 com áreas, 2 sem),
 * o corpo enviado e o "não está mais disponível" (404 `SEM_CONVITE`, o que a API devolve, e 409), em 390 e 1280. Capturas
 * em `E2E_CAPTURAS`. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAPTURAS = process.env.E2E_CAPTURAS;

const COM_AREAS: PesquisaPendente = {
  disponivel: true, conviteId: 'c0000000-0000-4000-8000-000000000001', expiraEm: '2026-11-02T12:00:00Z',
  areas: [{ codigo: 'MONTAGEM_TREINOS', nome: 'Montagem dos treinos' }, { codigo: 'DIETA', nome: 'Dieta e alimentação' }],
};
const SEM_AREAS: PesquisaPendente = { ...COM_AREAS, areas: [] };
const NENHUMA: PesquisaPendente = { disponivel: false, conviteId: null, expiraEm: null, areas: [] };

async function abrir(page: Page, { largura, pendente = COM_AREAS, responder = { status: 201 }, tema = 'CLARO' }: {
  largura: number; pendente?: PesquisaPendente; responder?: { status: number; corpo?: unknown }; tema?: 'CLARO' | 'ESCURO';
}) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 800 });
  await fixarHoje(page);
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema]);
  let respondida = false;
  const rotas: RespostasApi = {
    ...(await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS)),
    'GET /aluno/dieta': { corpo: { dieta: null } },
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    // Depois de respondida, o servidor não oferece mais o convite: o cartão some ao voltar ao Início.
    'GET /aluno/satisfacao/pendente': (_, route) => json(route, respondida ? NENHUMA : pendente),
    'POST /aluno/satisfacao/adiar': { status: 204 },
    'POST /aluno/satisfacao/responder': (_, route) => {
      if (responder.status < 300) respondida = true;
      return responder.corpo === undefined ? route.fulfill({ status: responder.status }) : json(route, responder.corpo, responder.status);
    },
  };
  const api = await simularApi(page, rotas);
  await page.goto('/aluno');
  return api;
}

const corpoEnviado = (pedidos: { metodo: string; caminho: string; corpo: unknown }[]) =>
  pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/satisfacao/responder').map((p) => p.corpo as RespostaDaPesquisa);

const nota = (page: Page, grupo: string, rotulo: string) =>
  page.getByRole('radiogroup', { name: grupo }).getByRole('radio', { name: rotulo, exact: true });
const GERAL = 'De 0 a 10, quanto você recomendaria a consultoria a um amigo?';

for (const largura of [390, 1280]) {
  test(`cartão do Início: aparece com convite e "Agora não" esconde (${largura}px)`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, { largura });
    const cartao = page.getByTestId('cartao-satisfacao');
    await expect(cartao).toBeVisible();
    await expect(cartao.getByRole('heading', { name: 'Como está sendo sua experiência?' })).toBeVisible();
    // O primário da tela continua sendo o do Hoje, e no celular ele segue na primeira tela.
    const hoje = await page.getByRole('button', { name: /^Ver meu treino/ }).boundingBox();
    expect(hoje && hoje.y + hoje.height).toBeLessThan(largura < 768 ? 844 : 800);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/satisfacao-cartao-${largura}.png` });

    await cartao.getByRole('button', { name: 'Agora não: lembrar depois' }).click();
    await expect(cartao).toHaveCount(0);
    await expect.poll(() => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/satisfacao/adiar').length).toBe(1);
    expect(errosDaPagina).toEqual([]);
  });

  test(`três passos com áreas: valida, envia o corpo certo e agradece (${largura}px)`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, { largura, tema: largura === 390 ? 'CLARO' : 'ESCURO' });
    await page.getByTestId('cartao-satisfacao').getByRole('button', { name: 'Avaliar a consultoria' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Avaliar a consultoria' })).toBeVisible();
    // A linha de transparência (LGPD) vem logo abaixo do título, antes do passo.
    await expect(page.getByTestId('transparencia-da-pesquisa')).toHaveText('Sua resposta chega à consultoria com o seu nome.');
    await expect(page.getByText('Passo 1 de 3')).toBeVisible();

    // Avançar sem nota: o erro aparece e o passo não muda.
    await page.getByRole('button', { name: 'Avançar para a próxima parte' }).click();
    await expect(page.getByText('Escolha uma nota de 0 a 10.')).toBeVisible();
    await expect(page.getByText('Passo 1 de 3')).toBeVisible();
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/satisfacao-passo1-erro-${largura}.png`, fullPage: true });

    await nota(page, GERAL, 'Nota 9 de 10').click();
    await expect(nota(page, GERAL, 'Nota 9 de 10')).toHaveAttribute('aria-checked', 'true');
    await page.getByLabel('Por que essa nota?').fill('  Atendimento rápido.  ');
    await page.getByRole('radiogroup', { name: 'Podemos entrar em contato com você sobre esta resposta?' }).getByRole('radio', { name: 'Sim' }).click();
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/satisfacao-passo1-${largura}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Avançar para a próxima parte' }).click();

    await expect(page.getByText('Passo 2 de 3')).toBeVisible();
    await nota(page, 'Montagem dos treinos', 'Nota 7 de 10').click();
    await page.getByRole('button', { name: 'Avançar para a próxima parte' }).click();
    await expect(page.getByText('Falta avaliar esta área.')).toBeVisible();
    // Teclado: a seta move a escolha dentro da régua (radiogroup da APG).
    await nota(page, 'Dieta e alimentação', 'Nota 0 de 10').focus();
    await page.keyboard.press('End');
    await expect(nota(page, 'Dieta e alimentação', 'Não se aplica')).toHaveAttribute('aria-checked', 'true');
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/satisfacao-passo2-${largura}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Avançar para a próxima parte' }).click();

    await expect(page.getByText('Passo 3 de 3')).toBeVisible();
    const problema = page.getByRole('radiogroup', { name: 'Você teve algum problema com a gente?' });
    await problema.getByRole('radio', { name: 'Sim' }).click();
    await page.getByLabel('Conte o que aconteceu').fill('Texto fictício que vai sumir.');
    // Voltar para "Não" limpa o relato (escolherProblema).
    await problema.getByRole('radio', { name: 'Não' }).click();
    await expect(page.getByLabel('Conte o que aconteceu')).toHaveCount(0);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/satisfacao-passo3-${largura}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Enviar avaliação' }).click();

    await expect(page.getByTestId('satisfacao-enviada')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Obrigado pela avaliação!' })).toBeVisible();
    expect(corpoEnviado(pedidos)).toEqual([{
      notaGeral: 9, motivo: 'Atendimento rápido.', autorizaContato: true, teveProblema: false, relatoProblema: null,
      areas: [{ codigo: 'MONTAGEM_TREINOS', nota: 7 }, { codigo: 'DIETA', nota: null }],
    }]);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/satisfacao-enviada-${largura}.png` });

    await page.getByRole('button', { name: 'Voltar ao início' }).click();
    await expect(page.getByRole('button', { name: /^Ver meu treino/ })).toBeVisible();
    await expect(page.getByTestId('cartao-satisfacao')).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

test('dois passos sem áreas: "Passo 1 de 2" e o relato vai com Sim (390px)', async ({ page }) => {
  const { pedidos } = await abrir(page, { largura: 390, pendente: SEM_AREAS });
  await page.getByTestId('cartao-satisfacao').getByRole('button', { name: 'Avaliar a consultoria' }).click();
  await expect(page.getByText('Passo 1 de 2')).toBeVisible();
  await nota(page, GERAL, 'Nota 3 de 10').click();
  await page.getByRole('radiogroup', { name: 'Podemos entrar em contato com você sobre esta resposta?' }).getByRole('radio', { name: 'Não' }).click();
  await page.getByRole('button', { name: 'Avançar para a próxima parte' }).click();
  await expect(page.getByText('Passo 2 de 2')).toBeVisible();
  await page.getByRole('radiogroup', { name: 'Você teve algum problema com a gente?' }).getByRole('radio', { name: 'Sim' }).click();
  await page.getByLabel('Conte o que aconteceu').fill('A resposta demorou.');
  await page.getByRole('button', { name: 'Enviar avaliação' }).click();
  await expect(page.getByTestId('satisfacao-enviada')).toBeVisible();
  expect(corpoEnviado(pedidos)).toEqual([{
    notaGeral: 3, motivo: null, autorizaContato: false, teveProblema: true, relatoProblema: 'A resposta demorou.', areas: [],
  }]);
});

for (const [largura, status, codigo] of [[390, 404, 'SEM_CONVITE'], [1280, 409, 'CONFLITO']] as const) {
  test(`envio recusado (${status}): "não está mais disponível" e volta ao Início (${largura}px)`, async ({ page }) => {
    await abrir(page, { largura, pendente: SEM_AREAS, responder: erroApi(status, 'Não há avaliação pedida no momento.', codigo) });
    await page.getByTestId('cartao-satisfacao').getByRole('button', { name: 'Avaliar a consultoria' }).click();
    await nota(page, GERAL, 'Nota 10 de 10').click();
    await page.getByRole('radiogroup', { name: 'Podemos entrar em contato com você sobre esta resposta?' }).getByRole('radio', { name: 'Sim' }).click();
    await page.getByRole('button', { name: 'Avançar para a próxima parte' }).click();
    await page.getByRole('radiogroup', { name: 'Você teve algum problema com a gente?' }).getByRole('radio', { name: 'Não' }).click();
    await page.getByRole('button', { name: 'Enviar avaliação' }).click();
    await expect(page.getByText('Esta avaliação não está mais disponível')).toBeVisible();
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/satisfacao-indisponivel-${status}-${largura}.png` });
    await page.getByRole('button', { name: 'Voltar ao início' }).click();
    await expect(page.getByRole('button', { name: /^Ver meu treino/ })).toBeVisible();
  });
}

test('sem convite aberto o Início não mostra o cartão e a rota diz que não há avaliação (1280px)', async ({ page }) => {
  await abrir(page, { largura: 1280, pendente: NENHUMA });
  await expect(page.getByRole('button', { name: /^Ver meu treino/ })).toBeVisible();
  await expect(page.getByTestId('cartao-satisfacao')).toHaveCount(0);
  await page.goto('/aluno/satisfacao');
  await expect(page.getByText('Nenhuma avaliação pendente')).toBeVisible();
});
