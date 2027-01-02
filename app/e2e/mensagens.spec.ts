import { expect, test, type Page } from '@playwright/test';

import type { EuResponse } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, semInternet, sessao, simularApi, TREINADOR, voltaAInternet, type PedidoFalso, type RespostasApi } from './api-falsa';
import { ANA, BRUNO, CARLA, paginasCompridas, PERMISSOES_DAS_MENSAGENS, SEM_CADASTRO, servidorDeConversas } from './sem-faixa-vazia/dados-b/mensagens';

/**
 * Mensagens (WhatsApp do treinador dentro do app, `docs/planos/whatsapp-conversas.md`): a lista e a conversa com texto. API
 * simulada, só dados fictícios; "hoje" é 19/10/2026, 12:00 de Brasília. `E2E_CAPTURAS=<pasta>` grava as capturas.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PERMISSOES = [...PERMISSOES_TREINADOR, ...PERMISSOES_DAS_MENSAGENS];
const ENVIAR = `POST /whatsapp/conversas/${ANA.id}/mensagens`;
const foto = async (page: Page, nome: string) => {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` });
};
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const lista = (page: Page) => page.getByRole('list', { name: 'Conversas' });
const linha = (page: Page, nome: string) => lista(page).getByRole('button', { name: new RegExp(`^${nome}`) });
const mensagens = (page: Page) => page.getByTestId('mensagens-da-conversa');
const campo = (page: Page) => page.getByRole('textbox', { name: 'Mensagem para Ana Fictícia' });
const enviar = (page: Page) => page.getByRole('button', { name: 'Enviar', exact: true });
const daRota = (pedidos: PedidoFalso[], chave: string) => pedidos.filter((p) => `${p.metodo} ${p.caminho}` === chave);

interface Opcoes { largura?: number; altura?: number; tema?: 'CLARO' | 'ESCURO'; eu?: Partial<EuResponse>; rotas?: RespostasApi; caminho?: string; abrirPela?: 'lista' | 'busca' }
async function abrir(page: Page, { largura = 1280, altura, tema, eu, rotas = servidorDeConversas().rotas, caminho = '/treinador/mensagens' }: Opcoes = {}) {
  await page.setViewportSize({ width: largura, height: altura ?? (largura < 768 ? 844 : 800) });
  await fixarHoje(page);
  if (tema) await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, whatsappConversasHabilitado: true, ...eu })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...rotas,
  });
  await page.goto(caminho);
  return api;
}
async function abrirAna(page: Page, opcoes: Opcoes = {}) {
  const api = await abrir(page, opcoes);
  if (opcoes.abrirPela === 'busca') await page.getByRole('textbox', { name: 'Buscar nome ou telefone' }).fill('ana');
  await linha(page, 'Ana Fictícia').click();
  await expect(mensagens(page).getByText('Posso subir de novo na próxima?')).toBeInViewport();
  return api;
}

for (const [largura, tema] of [390, 1280, 1366, 1920, 3440].flatMap((l) => [[l, 'CLARO'], [l, 'ESCURO']] as const)) {
  test(`${largura} px (${tema}): a lista, a conversa e responder`, async ({ page }) => {
    const api = await abrir(page, { largura, tema, altura: largura === 3440 ? 1440 : undefined });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mensagens');
    await expect(linha(page, 'Ana Fictícia, 2 não lidas, Aluno')).toBeVisible();
    // No celular o normal não ganha pílula: ela não caberia ao lado do título.
    await expect(page.getByText('Conectado', { exact: true })).toHaveCount(largura < 768 ? 0 : 1);
    // Sem nome, o telefone; mídia diz o que é.
    await expect(lista(page).getByRole('button', { name: /^\(45\).*Sem cadastro, Áudio/ })).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `lista-${largura}-${tema}`);

    await linha(page, 'Ana Fictícia').click();
    // Abre no fim da conversa, com o dia, a situação em palavra e o tipo que o app ainda não mostra.
    await expect(mensagens(page).getByText('Posso subir de novo na próxima?')).toBeInViewport();
    await expect(mensagens(page).getByText('Hoje', { exact: true })).toBeVisible();
    await expect(mensagens(page).getByText('Lida', { exact: true }).first()).toBeAttached();
    await expect(mensagens(page).getByText('Veja no celular')).toBeAttached();
    await expect(page.getByText('Resposta livre até amanhã, 11:42')).toBeVisible();
    // Abrir com o fim à vista marca como lida.
    await expect.poll(() => daRota(api.pedidos, `PUT /whatsapp/conversas/${ANA.id}/lida`).length).toBe(1);
    await foto(page, `conversa-${largura}-${tema}`);

    await campo(page).fill('Pode subir 2 kg.\n<b>Sem HTML</b>');
    await enviar(page).click();
    await expect(campo(page)).toHaveValue('');
    // Texto puro: a marca aparece como foi escrita.
    await expect(mensagens(page).getByText(/<b>Sem HTML<\/b>/)).toBeInViewport();
    await expect(mensagens(page).getByLabel('Enviada', { exact: true })).toBeVisible();
    const [envio] = daRota(api.pedidos, ENVIAR);
    expect(envio.corpo).toEqual({ idDoAparelho: expect.stringMatching(/^[0-9a-f-]{36}$/), texto: 'Pode subir 2 kg.\n<b>Sem HTML</b>' });
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `enviada-${largura}-${tema}`);

    // Nada da conversa no endereço, no título da aba ou no aparelho.
    expect(page.url()).toMatch(/\/treinador\/mensagens$/);
    const guardado = await page.evaluate(() => [document.title, ...Object.entries(localStorage).flat(), ...Object.entries(sessionStorage).flat()].join('\n'));
    for (const segredo of ['Fictícia', '5545900000', 'agachamento', 'Sem HTML', ANA.id]) expect(guardado).not.toContain(segredo);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas.filter((c) => c.includes('whatsapp'))).toEqual([]);
  });
}

test('teclado no PC: Enter envia, Shift+Enter quebra a linha, vazio não envia', async ({ page }) => {
  const api = await abrirAna(page);
  await expect(campo(page)).toBeFocused();
  await expect(enviar(page)).toBeDisabled();
  await page.keyboard.press('Enter');
  expect(daRota(api.pedidos, ENVIAR)).toEqual([]);
  await page.keyboard.type('Uma linha');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('outra');
  await page.keyboard.press('Enter');
  await expect.poll(() => daRota(api.pedidos, ENVIAR).map((p) => (p.corpo as { texto: string }).texto)).toEqual(['Uma linha\noutra']);
});

for (const largura of [390, 1280]) {
  test(`${largura} px: passou de 24 horas, o aviso toma o lugar do campo e a saída é o celular`, async ({ page }) => {
    await abrir(page, { largura });
    await linha(page, 'Bruno Fictício').click();
    await expect(page.getByText('Passaram 24 horas da última mensagem desta pessoa.')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /^Mensagem para/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Continuar no celular' })).toBeVisible();
    // O que é dos próximos passos não aparece.
    await expect(page.getByText(/modelo/i)).toHaveCount(0);
    await foto(page, `fora-das-24h-${largura}`);
  });

  test(`${largura} px: sem resposta do servidor fica "Não enviada" e repete com o mesmo id`, async ({ page }) => {
    const servidor = servidorDeConversas();
    let cair = true;
    const api = await abrirAna(page, { largura, rotas: { ...servidor.rotas, [ENVIAR]: (p, route) => {
      if (cair) return json(route, erroApi(500, 'Erro.').corpo, 500);
      return (servidor.rotas['POST /whatsapp/conversas/{id}/mensagens'] as (p: PedidoFalso, r: typeof route) => void)(p, route);
    } } });
    await campo(page).fill('Mensagem que não saiu');
    await enviar(page).click();
    await expect(mensagens(page).getByText('Não enviada', { exact: true })).toBeVisible();
    await expect(mensagens(page).getByText('Não deu para falar com o servidor.')).toBeVisible();
    await foto(page, `nao-enviada-${largura}`);
    cair = false;
    await mensagens(page).getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(mensagens(page).getByText('Não enviada', { exact: true })).toHaveCount(0);
    const ids = daRota(api.pedidos, ENVIAR).map((p) => (p.corpo as { idDoAparelho: string }).idDoAparelho);
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(new Set(ids).size).toBe(1);
    await expect(mensagens(page).getByText('Mensagem que não saiu')).toHaveCount(1);
  });

  test(`${largura} px: arquivar tira da lista e Desfazer traz de volta; marcar como não lida fecha a conversa`, async ({ page }) => {
    const api = await abrirAna(page, { largura });
    await page.getByRole('button', { name: 'Mais opções da conversa' }).click();
    await foto(page, `opcoes-${largura}`);
    await page.getByRole('button', { name: /^Arquivar/ }).click();
    await expect(linha(page, 'Ana Fictícia')).toHaveCount(0);
    await expect(page.getByText('Conversa arquivada. Ela continua na busca.')).toBeVisible();
    await foto(page, `arquivada-${largura}`);
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(linha(page, 'Ana Fictícia')).toBeVisible();
    expect(daRota(api.pedidos, `PUT /whatsapp/conversas/${ANA.id}/arquivada`).map((p) => p.corpo)).toEqual([{ arquivada: true }, { arquivada: false }]);

    await linha(page, 'Ana Fictícia').click();
    await expect(campo(page)).toBeVisible();
    await page.getByRole('button', { name: 'Mais opções da conversa' }).click();
    await page.getByRole('button', { name: /^Marcar como não lida/ }).click();
    await expect(campo(page)).toHaveCount(0);
    await expect(linha(page, 'Ana Fictícia, 1 não lida,')).toBeVisible();
  });

  test(`${largura} px: sem conexão e sem conversa, o vazio explica; o erro da lista tem saída`, async ({ page }) => {
    await abrir(page, { largura, rotas: servidorDeConversas({ conversas: [], situacao: 'NAO_CONECTADA' }).rotas });
    await expect(page.getByText('O WhatsApp ainda não está conectado')).toBeVisible();
    await expect(page.getByText('Escolha uma conversa')).toHaveCount(0);
    await foto(page, `vazio-${largura}`);
    await page.getByRole('radio', { name: 'Não lidas' }).or(page.getByRole('button', { name: 'Não lidas', exact: true })).first().click();
    await expect(page.getByText('Tudo lido')).toBeVisible();
  });

  test(`${largura} px: a lista que não carrega diz o erro e tenta de novo`, async ({ page }) => {
    const { rotas } = servidorDeConversas();
    let cair = true;
    await abrir(page, { largura, rotas: { ...rotas, 'GET /whatsapp/conversas': (p, route) => (cair ? json(route, erroApi(500, 'Erro.').corpo, 500) : (rotas['GET /whatsapp/conversas'] as (p: PedidoFalso, r: typeof route) => void)(p, route)) } });
    const tentar = page.getByRole('button', { name: 'Tentar de novo' });
    await expect(tentar).toBeVisible();
    await foto(page, `erro-da-lista-${largura}`);
    cair = false;
    await tentar.click();
    await expect(linha(page, 'Ana Fictícia')).toBeVisible();
  });
}

test('o servidor diz que passou de 24 horas no envio: o texto não se perde e o campo vira o aviso', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const { rotas } = servidorDeConversas();
  await abrirAna(page, { rotas: { ...rotas, [ENVIAR]: erroApi(409, 'Passaram 24 horas da última mensagem desta pessoa.', 'WHATSAPP_FORA_DA_JANELA') } });
  await campo(page).fill('Texto que não pode sumir');
  await enviar(page).click();
  await expect(page.getByText('Passaram 24 horas da última mensagem desta pessoa.')).toBeVisible();
  await expect(campo(page)).toHaveCount(0);
  await foto(page, 'recusa-das-24h-1280');
  await page.getByRole('button', { name: 'Copiar o que escrevi' }).click();
  await expect(page.getByText('Texto copiado.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Texto que não pode sumir');
});

test('outra recusa do servidor devolve o texto ao campo, com o motivo junto dele', async ({ page }) => {
  const { rotas } = servidorDeConversas();
  await abrirAna(page, { rotas: { ...rotas, [ENVIAR]: erroApi(422, 'Esta mensagem não pôde ser enviada.', 'WHATSAPP_INVALIDO') } });
  await campo(page).fill('Volta para o campo');
  await enviar(page).click();
  await expect(campo(page)).toHaveValue('Volta para o campo');
  await expect(page.getByText('Esta mensagem não pôde ser enviada.')).toBeVisible();
});

test('chega mensagem: com o fim à vista entra na conversa; lendo acima, avisa sem mexer na leitura', async ({ page }) => {
  const servidor = servidorDeConversas();
  await abrirAna(page, { rotas: servidor.rotas });
  servidor.chega(ANA, 'Chegou agora');
  await expect(mensagens(page).getByText('Chegou agora')).toBeInViewport({ timeout: 12_000 });
  await mensagens(page).hover();
  await page.mouse.wheel(0, -2000);
  await expect(mensagens(page).getByText('Chegou agora')).not.toBeInViewport();
  servidor.chega(ANA, 'Chegou enquanto lia acima');
  const novas = page.getByRole('button', { name: '1 mensagem nova' });
  await expect(novas).toBeVisible({ timeout: 12_000 });
  await foto(page, 'mensagem-nova-1280');
  await novas.click();
  await expect(mensagens(page).getByText('Chegou enquanto lia acima')).toBeInViewport();
  await expect(novas).toHaveCount(0);
});

for (const largura of [390, 1280]) {
  test(`${largura} px: ver mensagens anteriores não tira a leitura do lugar`, async ({ page }) => {
    await abrir(page, { largura, rotas: { ...servidorDeConversas().rotas, ...paginasCompridas() } });
    await linha(page, 'Ana Fictícia').click();
    await expect(mensagens(page).getByText('Mensagem fictícia 80', { exact: true })).toBeInViewport();
    const anteriores = mensagens(page).getByRole('button', { name: 'Ver mensagens anteriores' });
    await anteriores.scrollIntoViewIfNeeded();
    const primeira = mensagens(page).getByText('Mensagem fictícia 31', { exact: true });
    const antes = (await primeira.boundingBox())!.y;
    await anteriores.click();
    await expect(mensagens(page).getByText('Mensagem fictícia 30', { exact: true })).toBeAttached();
    await expect(anteriores).toHaveCount(0);
    // O botão sai e as anteriores entram acima: a que estava à vista continua onde estava (tolerância do botão).
    await expect.poll(async () => Math.abs((await primeira.boundingBox())!.y - antes)).toBeLessThan(60);
  });
}

test('a busca vai no corpo (nunca no endereço), inclui as arquivadas e o rascunho sobrevive à troca de conversa', async ({ page }) => {
  const servidor = servidorDeConversas({ conversas: [ANA, BRUNO, { ...CARLA, arquivada: true }] });
  const api = await abrirAna(page, { rotas: servidor.rotas });
  await campo(page).fill('Rascunho guardado');
  await linha(page, 'Bruno Fictício').click();
  await expect(page.getByText('Passaram 24 horas da última mensagem desta pessoa.')).toBeVisible();
  await linha(page, 'Ana Fictícia').click();
  await expect(campo(page)).toHaveValue('Rascunho guardado');

  await page.getByRole('textbox', { name: 'Buscar nome ou telefone' }).fill('carla');
  await expect(linha(page, 'Carla Interessada.*Arquivada')).toBeVisible();
  await foto(page, 'busca-1280');
  expect(daRota(api.pedidos, 'POST /whatsapp/conversas/buscar').at(-1)?.corpo).toEqual({ termo: 'carla' });
  expect(api.pedidos.filter((p) => p.metodo === 'GET' && /carla/i.test(p.busca.toString()))).toEqual([]);
  await page.getByRole('textbox', { name: 'Buscar nome ou telefone' }).fill('ninguém');
  await expect(page.getByText('Nenhuma conversa encontrada')).toBeVisible();
});

test('o rascunho sobrevive a desarquivar e à troca entre as duas colunas e a tela cheia', async ({ page }) => {
  await abrirAna(page, { rotas: servidorDeConversas({ conversas: [{ ...ANA, arquivada: true }, BRUNO] }).rotas, abrirPela: 'busca' });
  await campo(page).fill('Texto pela metade');
  await page.getByRole('button', { name: 'Mais opções da conversa' }).click();
  await page.getByRole('button', { name: /^Desarquivar/ }).click();
  await expect(page.getByText('Conversa desarquivada.')).toBeVisible();
  await expect(campo(page)).toHaveValue('Texto pela metade');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('dialog', { name: 'Ana Fictícia' })).toBeVisible();
  await expect(campo(page)).toHaveValue('Texto pela metade');
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole('region', { name: 'Conversa com Ana Fictícia' })).toBeVisible();
  await expect(campo(page)).toHaveValue('Texto pela metade');
});

test('a recusa que chega depois de ir e voltar de outra conversa devolve o texto ao campo', async ({ page }) => {
  const { rotas } = servidorDeConversas();
  let responder = () => {};
  const espera = new Promise<void>((ok) => { responder = ok; });
  await abrirAna(page, { rotas: { ...rotas, [ENVIAR]: async (_p, route) => { await espera; await json(route, erroApi(422, 'Recusada.', 'WHATSAPP_INVALIDO').corpo, 422); } } });
  await campo(page).fill('Não some');
  await enviar(page).click();
  await linha(page, 'Bruno Fictício').click();
  await linha(page, 'Ana Fictícia').click();
  await expect(campo(page)).toHaveValue('');
  responder();
  await expect(campo(page)).toHaveValue('Não some');
});

test('o servidor guardou mas a resposta se perdeu: a consulta das mudanças confirma e nada duplica', async ({ page }) => {
  const { rotas } = servidorDeConversas();
  await abrirAna(page, { rotas: { ...rotas, [ENVIAR]: async (p, route) => {
    const guardar = rotas['POST /whatsapp/conversas/{id}/mensagens'] as (p: PedidoFalso, r: unknown) => Promise<void>;
    await guardar(p, { fulfill: async () => undefined });
    await json(route, erroApi(500, 'Erro.').corpo, 500);
  } } });
  await campo(page).fill('Guardada sem resposta');
  await enviar(page).click();
  await expect(mensagens(page).getByLabel('Enviada', { exact: true })).toBeVisible({ timeout: 12_000 });
  await expect(mensagens(page).getByText('Guardada sem resposta')).toHaveCount(1);
  await expect(mensagens(page).getByText('Não enviada', { exact: true })).toHaveCount(0);
});

test('sem internet: o aviso aparece, o que está na tela fica e Enviar para com o motivo', async ({ page }) => {
  const { rotas } = servidorDeConversas();
  let cair = false;
  const falhar = (chave: string): RespostasApi[string] => (p, route) => (cair ? semInternet(page, route) : (rotas[chave] as (p: PedidoFalso, r: typeof route) => void)(p, route));
  await abrirAna(page, { rotas: { ...rotas, 'GET /whatsapp/conversas/{id}/mensagens': falhar('GET /whatsapp/conversas/{id}/mensagens') } });
  cair = true;
  await expect.poll(() => page.evaluate(() => navigator.onLine), { timeout: 12_000 }).toBe(false);
  // O NetInfo ouve `connection`, que no navegador muda junto.
  await page.evaluate(() => (navigator as Navigator & { connection?: EventTarget }).connection?.dispatchEvent(new Event('change')));
  await expect(page.getByText('Sem internet.', { exact: true })).toBeVisible({ timeout: 12_000 });
  await campo(page).fill('Escrita sem internet');
  await expect(enviar(page)).toBeDisabled();
  await expect(page.getByText('Sem internet: a mensagem sai quando a conexão voltar e você tocar em Enviar.')).toBeVisible();
  await expect(mensagens(page).getByText('Posso subir de novo na próxima?')).toBeVisible();
  await foto(page, 'sem-internet-1280');
  cair = false;
  await voltaAInternet(page);
  await expect(enviar(page)).toBeEnabled({ timeout: 12_000 });
  await expect(campo(page)).toHaveValue('Escrita sem internet');
});

test('WhatsApp desconectado: as conversas continuam para ler e a resposta aponta o celular', async ({ page }) => {
  await abrirAna(page, { rotas: servidorDeConversas({ situacao: 'DESCONECTADA' }).rotas });
  await expect(page.getByText('WhatsApp desconectado', { exact: true })).toBeVisible();
  await expect(page.getByText('O WhatsApp da consultoria está desconectado.')).toBeVisible();
  await expect(campo(page)).toHaveCount(0);
  await foto(page, 'desconectado-1280');
});

test('só leitura: lê, não responde nem arquiva', async ({ page }) => {
  await abrirAna(page, { eu: { permissoes: [...PERMISSOES_TREINADOR, 'WHATSAPP_CONVERSAS_VER'] } });
  await expect(page.getByText('Seu perfil lê as conversas, mas não responde.')).toBeVisible();
  await page.getByRole('button', { name: 'Mais opções da conversa' }).click();
  await expect(page.getByRole('button', { name: /^Marcar como não lida/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Arquivar/ })).toHaveCount(0);
});

for (const largura of [390, 1280]) {
  test(`${largura} px: a inscrição do mesmo telefone é sugestão, e ligar é um toque`, async ({ page }) => {
    const inscricaoId = 'd0000000-0000-4000-8000-000000000004';
    const rotas = servidorDeConversas({ conversas: [{ ...SEM_CADASTRO, sugestoes: [{ inscricaoId, nome: 'Dora Fictícia', jaEhAluno: false }] }] }).rotas;
    const api = await abrir(page, { largura, rotas });
    await lista(page).getByRole('button', { name: /^\(45\)/ }).click();
    await expect(page.getByText('Mesmo telefone da inscrição de Dora Fictícia')).toBeVisible();
    await foto(page, `sugestao-${largura}`);
    expect(await semRolagemLateral(page)).toBe(true);
    await page.getByRole('button', { name: 'Ligar ao interessado' }).click();
    await expect(page.getByRole('button', { name: 'Ligar ao interessado' })).toHaveCount(0);
    await expect(page.getByText(/^Interessado · \(45\)/).first()).toBeVisible();
    expect(daRota(api.pedidos, `PUT /whatsapp/conversas/${SEM_CADASTRO.id}/vinculo`).map((p) => p.corpo)).toEqual([{ inscricaoId }]);
  });
}

for (const largura of [390, 1920]) {
  test(`${largura} px: Sobre o aluno abre ao lado quando cabe, e no toque quando não`, async ({ page }) => {
    const api = await abrirAna(page, { largura });
    const sobre = `GET /whatsapp/conversas/${ANA.id}/sobre`;
    if (largura < 1280) {
      expect(daRota(api.pedidos, sobre)).toEqual([]);
      await page.getByRole('button', { name: 'Sobre o aluno' }).click();
    }
    await expect(page.getByText('Aluno desde 03/2026')).toBeVisible();
    await expect(page.getByText('Plano trimestral')).toBeVisible();
    // Sem o bloco na resposta (sem permissão na origem), nada dele aparece.
    await expect(page.getByText('Observações', { exact: true })).toHaveCount(0);
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `sobre-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`${largura} px: ligado, as Mensagens estão no menu com as não lidas`, async ({ page }) => {
    await abrir(page, { largura, caminho: '/treinador' });
    const entrada = page.getByRole('link', { name: /^Mensagens, 2 conversas não lidas$/ });
    await expect(entrada).toBeVisible();
    await foto(page, `inicio-${largura}`);
    await entrada.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Mensagens' })).toBeVisible();
  });

  for (const [caso, eu] of [
    ['com a chave desligada', { whatsappConversasHabilitado: false, perfil: { id: 'p-adm', nome: 'Administrador', acessoTotal: true } }],
    ['sem a permissão', { permissoes: PERMISSOES_TREINADOR }],
  ] as [string, Partial<EuResponse>][]) {
    test(`${largura} px: ${caso}, nada aparece e nenhum pedido sai`, async ({ page }) => {
      const api = await abrir(page, { largura, eu, caminho: '/treinador' });
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: /Mensagens/ })).toHaveCount(0);
      await page.goto('/treinador/perfil');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: /Mensagens/ })).toHaveCount(0);
      await page.goto('/treinador/ajuda');
      await expect(page.getByRole('heading', { level: 1, name: 'Ajuda' })).toBeVisible();
      await expect(page.getByText(/Mensagens \(WhatsApp\)/)).toHaveCount(0);
      await page.goto('/treinador/mensagens');
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('textbox', { name: 'Buscar nome ou telefone' })).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 1, name: caso === 'sem a permissão' ? 'Sem acesso a esta tela' : 'Recurso desativado' })).toBeVisible();
      await foto(page, `fechada-${caso.replace(/ /g, '-')}-${largura}`);
      expect(api.pedidos.filter((p) => p.caminho.startsWith('/whatsapp/conversas'))).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  }

  test(`${largura} px: o balão do assistente não cobre Enviar nem a última mensagem`, async ({ page }) => {
    await abrirAna(page, { largura, eu: { agenteHabilitado: true, permissoes: [...PERMISSOES, 'AGENTE_USAR'] } });
    await campo(page).fill('Oi');
    await foto(page, `com-o-balao-${largura}`);
    await enviar(page).click();
    await expect(mensagens(page).getByLabel('Enviada', { exact: true })).toBeVisible();
    // O clique só passa se nada estiver por cima dos dois.
    await mensagens(page).getByText('Oi', { exact: true }).click({ trial: true });
  });
}

for (const [largura, tema] of [[390, 'CLARO'], [1366, 'ESCURO']] as const) {
  test(`${largura} px: esconder, achar em Escondidas e trazer de volta`, async ({ page }) => {
    const api = await abrir(page, { largura, tema, rotas: servidorDeConversas().rotas });
    await lista(page).getByRole('button', { name: /^\(45\)/ }).click();
    await page.getByRole('button', { name: 'Quem é essa pessoa?' }).click();
    await page.getByRole('button', { name: 'Contato pessoal, esconder daqui' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Esconder' }).click();
    await expect(page.getByText('Conversa escondida.')).toBeVisible();
    await expect(lista(page).getByRole('button', { name: /^\(45\)/ })).toHaveCount(0);

    await page.getByRole('radio', { name: 'Escondidas' }).click();
    // No PC dá para estar com outra conversa aberta ao lado: trazer de volta não a fecha.
    if (largura >= 1280) {
      await page.getByRole('radio', { name: 'Todas' }).click();
      await linha(page, 'Ana Fictícia').click();
      await expect(mensagens(page).getByText('Posso subir de novo na próxima?')).toBeInViewport();
      await page.getByRole('radio', { name: 'Escondidas' }).click();
    }
    const trazer = page.getByRole('button', { name: /^Trazer de volta \(45\)/ });
    await expect(trazer).toBeVisible();
    await expect(lista(page).getByRole('listitem')).toHaveCount(1);
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `escondidas-${largura}-${tema}`);
    await trazer.click();
    await expect(page.getByText('A conversa voltou para a lista.')).toBeVisible();
    await expect(page.getByText('Nenhuma conversa escondida')).toBeVisible();
    if (largura >= 1280) await expect(mensagens(page).getByText('Posso subir de novo na próxima?')).toBeVisible();
    await foto(page, `sem-escondidas-${largura}-${tema}`);
    await page.getByRole('radio', { name: 'Todas' }).click();
    await expect(lista(page).getByRole('button', { name: /^\(45\)/ })).toBeVisible();
    expect(daRota(api.pedidos, `DELETE /whatsapp/conversas/${SEM_CADASTRO.id}/esconder`)).toHaveLength(1);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`${largura} px: apagar conversa de quem não é aluno pede confirmação na tela`, async ({ page }) => {
    let dialogoDoNavegador = false;
    page.on('dialog', (d) => { dialogoDoNavegador = true; void d.dismiss(); });
    const api = await abrir(page, { largura, tema, rotas: servidorDeConversas().rotas });
    await lista(page).getByRole('button', { name: /^Carla Interessada/ }).click();
    await page.getByRole('button', { name: 'Sobre o interessado' }).click();
    const apagar = page.getByRole('button', { name: 'Apagar conversa' });
    await apagar.click();
    const painel = page.getByRole('alertdialog');
    await expect(painel.getByText(/não dá para trazer de volta/)).toBeVisible();
    await foto(page, `apagar-${largura}-${tema}`);
    await painel.getByRole('button', { name: 'Cancelar' }).click();
    const rota = `DELETE /whatsapp/conversas/${CARLA.id}`;
    expect(daRota(api.pedidos, rota)).toEqual([]);
    await apagar.click();
    await painel.getByRole('button', { name: 'Apagar', exact: true }).click();
    await expect(page.getByText('Conversa apagada.')).toBeVisible();
    await expect(lista(page).getByRole('button', { name: /^Carla Interessada/ })).toHaveCount(0);
    expect(daRota(api.pedidos, rota)).toHaveLength(1);
    expect(dialogoDoNavegador).toBe(false);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('conversa de aluno não tem Apagar; só leitura não tem o filtro Escondidas', async ({ page }) => {
  await abrirAna(page, { largura: 390 });
  await page.getByRole('button', { name: 'Sobre o aluno' }).click();
  await expect(page.getByText('Plano trimestral')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Apagar conversa' })).toHaveCount(0);
  await abrir(page, { largura: 390, eu: { permissoes: [...PERMISSOES_TREINADOR, 'WHATSAPP_CONVERSAS_VER'] } });
  await expect(page.getByRole('radio', { name: 'Sem cadastro' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Escondidas' })).toHaveCount(0);
});
