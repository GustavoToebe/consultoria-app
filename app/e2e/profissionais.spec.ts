import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import type { CartaoDoProfissional, PerfilProfissional, PerfilPublico, PlanoParaDestacar, ProfissionaisResposta } from '../src/api/profissionais';
import type { ItemDaLojaPublica } from '../src/api/vitrineTipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { pngDeCor } from './imagens-falsas';

/**
 * Perfil profissional (E6A, refeito em 28/12: `docs/planos/pagina-do-treinador.md`): a busca pública, a página com "Quero conversar"
 * (consentimento e WhatsApp) e o editor do próprio perfil com a prévia ao vivo. Capturas em `E2E_CAPTURAS` (fora do repositório).
 * Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAPTURAS = process.env.E2E_CAPTURAS;

async function capturar(page: Page, nome: string) {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/profissionais-${nome}.png`, fullPage: true });
}

const CODIGO = 'perfilFicticio_0001';
const CARTAO: CartaoDoProfissional = {
  codigo: CODIGO, nome: 'Profissional Fictício Aurora', especialidades: 'Musculação, Corrida', atendeOnline: true, atendePresencial: true,
  cidade: 'São Fictício', uf: 'PR', precoMensalCentavos: 20000, registroConferidoEm: '2026-12-01', temFoto: false, fotoAtualizadaEm: null,
  consultoria: 'Equipe Aurora',
};
const PUBLICO: PerfilPublico = {
  codigo: CODIGO, nome: CARTAO.nome, apresentacao: 'Acompanho corrida e musculação para quem está começando.',
  formacao: 'Educação Física, instituição fictícia', especialidades: CARTAO.especialidades, atendeOnline: true, atendePresencial: true,
  cidade: CARTAO.cidade, uf: CARTAO.uf, precoMensalCentavos: 20000, avaliacaoInicial: 'Conversa de 30 minutos',
  oferta: [{ icone: 'TREINO', texto: 'Treino novo todo mês' }, { icone: 'CONVERSA', texto: 'Resposta em até um dia útil' }],
  registroProfissional: 'CREF 000000-G/PR', registroConferidoEm: '2026-12-01', temFoto: false, fotoAtualizadaEm: null, temCapa: false, capaAtualizadaEm: null, endereco: null,
  temWhatsapp: true,
  planos: [
    { nome: 'Acompanhamento', periodicidade: 'MENSAL', valorCentavos: 20000, destaque: false },
    { nome: 'Acompanhamento trimestral', periodicidade: 'TRIMESTRAL', valorCentavos: 54000, destaque: true },
  ],
  marca: { nome: 'Equipe Aurora', corPrimaria: '#1D4ED8', fonteTitulo: 'PADRAO', temaPadrao: 'CLARO', logoUrl: null },
  codigoDaLoja: 'lojaFicticia_0001',
  textoConsentimento: 'Autorizo enviar meu nome e WhatsApp à consultoria Equipe Aurora para ela entrar em contato comigo.',
};
const item = (n: number): ItemDaLojaPublica => ({
  id: `l0000000-0000-4000-8000-00000000000${n}`, nome: `Produto fictício ${n}`, descricao: 'Descrição fictícia.', precoCentavos: 9900, precoVigenteCentavos: 9900,
  especialAte: null, cupom: null, linkUrl: 'https://loja.exemplo.invalid/produto', temFoto: n === 1, fotoAtualizadaEm: null,
});
/** Tudo preenchido, com fotos e um horário para agendar. */
const COMPLETO: PerfilPublico = {
  ...PUBLICO, temFoto: true, fotoAtualizadaEm: '2026-12-20T12:00:00Z', temCapa: true, capaAtualizadaEm: '2026-12-20T12:00:00Z',
  atendimentos: [{ codigo: 'reservaFicticia_0001', nome: 'Avaliação', duracaoMinutos: 60 }],
};
/** Só o que a publicação exige. */
const QUASE_VAZIO: PerfilPublico = {
  ...PUBLICO, apresentacao: null, formacao: null, especialidades: 'Corrida', atendePresencial: false, cidade: null, uf: null, precoMensalCentavos: null,
  avaliacaoInicial: null, registroProfissional: null, registroConferidoEm: null, planos: [], oferta: [], codigoDaLoja: null, temWhatsapp: false,
};
const imagem = (cor: [number, number, number]): RespostasApi[string] =>
  (_, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(400, cor) });
const lista = (profissionais: CartaoDoProfissional[]): ProfissionaisResposta => ({ profissionais, total: profissionais.length, pagina: 0, tamanho: 24 });

const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function abrirPublico(page: Page, caminho: string, { largura = 1280, altura = 900, escuro = false, extra = {} }: {
  largura?: number; altura?: number; escuro?: boolean; extra?: RespostasApi;
} = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  if (escuro) await page.emulateMedia({ colorScheme: 'dark' });
  const api = await simularApi(page, {
    'GET /publico/profissionais': { corpo: lista([CARTAO]) },
    // Sem consultoria nem loja publicada, a entrada é só a busca de profissionais (as três abas: `vitrine-de-consultorias.spec.ts`).
    'GET /publico/consultorias': { corpo: { consultorias: [], total: 0, pagina: 0, tamanho: 24 } },
    'GET /publico/lojas': { corpo: { lojas: [], total: 0, pagina: 0, tamanho: 30 } },
    'GET /publico/profissionais/{codigo}': { corpo: PUBLICO },
    'GET /publico/profissionais/{codigo}/foto': imagem([90, 110, 140]),
    'GET /publico/profissionais/{codigo}/capa': imagem([190, 170, 120]),
    'GET /publico/loja/{codigo}': { corpo: { marca: PUBLICO.marca, itens: [1, 2, 3, 4, 5].map(item) } },
    'GET /publico/loja/{codigo}/itens/{id}/foto': imagem([120, 90, 90]),
    'POST /publico/profissionais/{codigo}/interesse': { status: 202, corpo: { mensagem: 'Recebemos seu contato. A equipe vai falar com você pelo WhatsApp.', whatsapp: '(45) 98888-7777' } },
    ...extra,
  });
  await page.goto(caminho);
  return api;
}

for (const largura of [390, 1280]) {
  for (const escuro of [false, true]) {
    const tema = escuro ? 'escuro' : 'claro';
    test(`busca, perfil e "Quero conversar" com consentimento (${largura}px, ${tema})`, async ({ page }) => {
      const { pedidos, naoTratadas, errosDaPagina } = await abrirPublico(page, '/profissionais', { largura, escuro });
      await expect(page.getByRole('heading', { level: 1, name: 'Encontre um profissional' })).toBeVisible();
      // Só o que vai à API pública: o app sempre tenta renovar a sessão (`POST /auth/refresh`) ao abrir.
      const enviados = () => pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/publico/'));
      const link = page.getByRole('link', { name: /^Ver perfil de Profissional Fictício Aurora/ });
      await expect(link).toBeVisible();
      await expect(page.getByRole('tab')).toHaveCount(0);
      await expect(page.getByText(/A partir de R\$\s?200,00 por mês/)).toBeVisible();
      await expect(page.getByText('Registro conferido em 01/12/2026')).toBeVisible();
      const ultimaBusca = () => pedidos.filter((p) => p.caminho === '/publico/profissionais').at(-1)?.busca.toString();
      const campo = page.getByRole('searchbox', { name: 'Cidade, objetivo ou nome' });
      await campo.fill('sao ficticio');
      await expect.poll(ultimaBusca).toBe('busca=sao+ficticio&pagina=0');
      await page.getByRole('radio', { name: 'Online' }).click();
      await expect.poll(ultimaBusca).toBe('busca=sao+ficticio&online=true&pagina=0');
      await expect(page).toHaveURL(/\?q=sao(\+|%20)ficticio&atendimento=online$/);
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `busca-${tema}-${largura}`);

      await link.click();
      await expect(page).toHaveURL(new RegExp(`/profissionais/${CODIGO}$`));
      await expect(page.getByRole('heading', { level: 1, name: CARTAO.nome })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Ver página de Equipe Aurora' })).toHaveAttribute('href', '/loja/lojaFicticia_0001');
      // O título segue a regra das páginas públicas ("Tela · de quem"), como a da loja.
      await expect.poll(() => page.title()).toBe(`Profissionais · ${CARTAO.nome}`);
      // O número do profissional não está na página antes do consentimento.
      await expect(page.getByText('98888')).toHaveCount(0);

      await expect(page.getByRole('heading', { level: 2 })).toHaveText([
        'Apresentação', 'O que você recebe', 'Planos', 'Produtos e parceiros', 'Avaliação inicial', 'Formação', 'Atende pela consultoria',
      ]);
      await capturar(page, `perfil-${tema}-${largura}`);
      await page.getByRole('button', { name: 'Quero conversar' }).click();
      const folha = page.getByRole('dialog');
      await folha.getByRole('button', { name: 'Enviar meu contato' }).click();
      await expect(page.getByText('Informe seu nome.')).toBeVisible();
      await expect(page.getByText('Marque a autorização para enviar.')).toBeVisible();
      await page.getByRole('textbox', { name: 'Seu nome' }).fill('Pessoa Fictícia');
      await page.getByRole('textbox', { name: 'Seu WhatsApp' }).fill('45977776666');
      await page.getByRole('checkbox', { name: PUBLICO.textoConsentimento }).click();
      await expect(page.getByText(/^(Informe seu|Marque a autorização)/)).toHaveCount(0);
      expect(enviados()).toEqual([]);
      await capturar(page, `conversar-${tema}-${largura}`);
      await folha.getByRole('button', { name: 'Enviar meu contato' }).click();
      const whatsapp = page.getByRole('link', { name: 'Abrir WhatsApp' });
      await expect(whatsapp).toHaveAttribute('href', /^https:\/\/wa\.me\/5545988887777/);
      await expect(whatsapp).toHaveAttribute('rel', /noopener/);
      await capturar(page, `enviado-${tema}-${largura}`);
      expect(enviados().map((p) => p.corpo)).toEqual([
        { nome: 'Pessoa Fictícia', whatsapp: '(45) 97777-6666', ciencia: true, textoConsentimento: PUBLICO.textoConsentimento },
      ]);
      expect(await semRolagemLateral(page)).toBe(true);
      // Fechar a folha e voltar: a busca está como ficou.
      await page.keyboard.press('Escape');
      await expect(folha).toHaveCount(0);
      await page.getByRole('button', { name: 'Voltar', exact: true }).click();
      await expect(page).toHaveURL(/\?q=sao(\+|%20)ficticio&atendimento=online$/);
      await expect(campo).toHaveValue('sao ficticio');
      await expect(page.getByRole('radio', { name: 'Online' })).toBeChecked();
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('perfil retirado e chave desligada dão a mesma página não encontrada', async ({ page }) => {
  await abrirPublico(page, `/profissionais/${CODIGO}`, {
    extra: { 'GET /publico/profissionais/{codigo}': erroApi(404, 'NAO_ENCONTRADO', 'Página não encontrada.') },
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada.' })).toBeVisible();
});

test('link com nome: o antigo leva ao atual, e o desconhecido não é encontrado', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirPublico(page, '/t/Nome-Antigo', {
    largura: 390,
    extra: {
      'GET /publico/enderecos/{nome}': (p, route) => (p.caminho.endsWith('/nao-existe')
        ? json(route, erroApi(404, 'NAO_ENCONTRADO', 'Página não encontrada.').corpo, 404)
        : json(route, { codigo: CODIGO, endereco: 'nome-novo' })),
    },
  });
  await expect(page.getByRole('heading', { level: 1, name: CARTAO.nome })).toBeVisible();
  await expect(page).toHaveURL(/\/t\/nome-novo$/);
  await expect.poll(() => page.title()).toBe(`Profissionais · ${CARTAO.nome}`);
  expect(errosDaPagina).toEqual([]);
  expect(naoTratadas).toEqual([]);

  await page.goto('/t/nao-existe');
  await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada.' })).toBeVisible();
});

for (const largura of [390, 1366]) {
  test(`link com nome: carregando, sem conexão, página e não encontrado (${largura}px)`, async ({ page }) => {
    let semRede = true;
    let soltar = () => {};
    const presa = new Promise<void>((resolver) => { soltar = resolver; });
    const { naoTratadas, errosDaPagina } = await abrirPublico(page, '/t/Aurora-Antiga', {
      largura,
      extra: {
        'GET /publico/enderecos/{nome}': async (p, route) => {
          if (p.caminho.endsWith('/nao-existe')) return json(route, erroApi(404, 'Página não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
          // O nome atual (pedido depois da troca do endereço) demora: a página já aberta não pode piscar.
          if (p.caminho.endsWith('/aurora')) await new Promise((resolver) => setTimeout(resolver, 1500));
          else await presa;
          return semRede ? route.abort('internetdisconnected') : json(route, { codigo: CODIGO, endereco: 'aurora' });
        },
      },
    });
    await expect(page.getByLabel('Carregando o perfil')).toBeVisible();
    await capturar(page, `endereco-carregando-${largura}`);
    soltar();
    await expect(page.getByRole('heading', { level: 1, name: 'Sem conexão' })).toBeVisible();
    await expect.poll(() => page.title()).toBe('Profissionais · Overtraining');
    expect(await semRolagemLateral(page)).toBe(true);
    await capturar(page, `endereco-sem-conexao-${largura}`);

    semRede = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    const nome = page.getByRole('heading', { level: 1, name: CARTAO.nome });
    await expect(nome).toBeVisible();
    await expect(page).toHaveURL(/\/t\/aurora$/);
    await nome.evaluate((no) => { (window as unknown as { nomeDaPagina: Element }).nomeDaPagina = no; });
    await page.waitForResponse((resposta) => resposta.url().endsWith('/publico/enderecos/aurora'));
    await expect(nome).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { nomeDaPagina: Element }).nomeDaPagina.isConnected)).toBe(true);
    await expect.poll(() => page.title()).toBe(`Profissionais · ${CARTAO.nome}`);
    expect(await semRolagemLateral(page)).toBe(true);
    await capturar(page, `endereco-pagina-${largura}`);

    await page.goto('/t/nao-existe');
    await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
    await capturar(page, `endereco-nao-encontrado-${largura}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('busca: filtros do painel, ninguém encontrado e limpar', async ({ page }) => {
  const { pedidos } = await abrirPublico(page, '/profissionais?atendimento=presencial', {
    largura: 390, extra: { 'GET /publico/profissionais': (p, route) => json(route, lista(p.busca.get('uf') ? [] : [CARTAO])) },
  });
  await expect(page.getByRole('radio', { name: 'Presencial' })).toBeChecked();
  await expect(page.getByText('1 profissional, em ordem alfabética')).toBeVisible();
  await page.getByRole('button', { name: /^Filtros/ }).click();
  const painel = page.getByRole('dialog');
  await painel.getByRole('textbox', { name: 'Preço até (por mês)' }).pressSequentially('30000');
  await painel.getByRole('button', { name: /^Estado/ }).click();
  await page.getByRole('radio', { name: 'PR', exact: true }).click();
  await capturar(page, 'filtros-claro-390');
  await painel.getByRole('button', { name: /^(Aplicar|Ver)/ }).click();
  await expect.poll(() => pedidos.filter((p) => p.caminho === '/publico/profissionais').at(-1)?.busca.toString())
    .toBe('presencial=true&uf=PR&precoAte=30000&pagina=0');
  await expect(page.getByRole('heading', { name: 'Ninguém com essa busca' })).toBeVisible();
  await capturar(page, 'busca-sem-ninguem-claro-390');
  await page.getByRole('button', { name: 'Limpar a busca' }).click();
  await expect(page.getByTestId(`profissional-${CODIGO}`)).toBeVisible();
  await expect(page).toHaveURL(/\/profissionais$/);
});

test('busca: erro da API mostra o motivo e tenta de novo', async ({ page }) => {
  let falhar = true;
  await abrirPublico(page, '/profissionais', {
    largura: 390, extra: { 'GET /publico/profissionais': (_, route) => (falhar ? json(route, erroApi(500, 'Falha fictícia.', 'ERRO_INTERNO').corpo, 500) : json(route, lista([CARTAO]))) },
  });
  const deNovo = page.getByRole('button', { name: 'Tentar de novo' });
  await expect(deNovo).toBeVisible();
  await capturar(page, 'busca-erro-claro-390');
  falhar = false;
  await deNovo.click();
  await expect(page.getByTestId(`profissional-${CODIGO}`)).toBeVisible();
});

for (const [largura, altura] of [[1280, 900], [1920, 1080], [3440, 1440]]) {
  test(`busca com muitos: cartões na largura toda, com nome longo e sem preço (${largura}px)`, async ({ page }) => {
    const muitos = Array.from({ length: 14 }, (_, i): CartaoDoProfissional => ({
      ...CARTAO, codigo: `perfilFicticio_01${String(i).padStart(2, '0')}`, nome: i === 1 ? 'Profissional Fictícia de Nome Muito Comprido da Silva Sauro Aurora' : `Profissional Fictício ${i + 1}`,
      precoMensalCentavos: i % 3 === 1 ? null : 20000, registroConferidoEm: i % 2 ? null : '2026-12-01', temFoto: i % 4 !== 3, atendePresencial: i % 3 !== 2,
    }));
    await abrirPublico(page, '/profissionais', { largura, altura, extra: { 'GET /publico/profissionais': { corpo: lista(muitos) } } });
    await expect(page.getByText('Consulte o valor').first()).toBeVisible();
    const cartoes = page.locator('[data-testid^="profissional-"]');
    await expect(cartoes).toHaveCount(14);
    const direita = await cartoes.evaluateAll((todos) => Math.max(...todos.map((c) => c.getBoundingClientRect().right)));
    expect(largura - direita).toBeLessThan(80);
    expect(await semRolagemLateral(page)).toBe(true);
    await capturar(page, `busca-muitos-claro-${largura}`);
  });
}

for (const [largura, altura, escuro] of [[320, 640, false], [390, 844, true], [1280, 900, false], [1920, 1080, true], [3440, 1440, false]] as const) {
  test(`página completa, com foto e capa (${largura}px, ${escuro ? 'escuro' : 'claro'})`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirPublico(page, `/profissionais/${CODIGO}`, {
      largura, altura, escuro, extra: { 'GET /publico/profissionais/{codigo}': { corpo: COMPLETO } },
    });
    await expect(page.getByRole('heading', { level: 1, name: CARTAO.nome })).toBeVisible();
    await expect(page.getByRole('img', { name: `Foto de ${CARTAO.nome}` })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Agendar Avaliação' })).toBeVisible();
    await expect(page.getByText('Em destaque')).toHaveCount(1);
    // Quatro produtos no começo; o resto a um toque.
    await expect(page.getByText(/^Produto fictício/)).toHaveCount(4);
    await capturar(page, `completo-${escuro ? 'escuro' : 'claro'}-${largura}`);
    if (CAPTURAS) {
      // A página rola por dentro: só uma janela alta mostra tudo numa imagem.
      await page.setViewportSize({ width: largura, height: largura < 1024 ? 3000 : 1900 });
      await page.screenshot({ path: `${CAPTURAS}/profissionais-inteira-${escuro ? 'escuro' : 'claro'}-${largura}.png` });
      await page.setViewportSize({ width: largura, height: altura });
    }
    await page.getByRole('button', { name: 'Mostrar todos (5)' }).click();
    await expect(page.getByText(/^Produto fictício/)).toHaveCount(5);
    // O botão continua à vista e tocável no fim da página, e não cobre o último conteúdo.
    const conversar = page.getByRole('button', { name: 'Quero conversar' });
    await page.getByRole('link', { name: 'Ver página de Equipe Aurora' }).scrollIntoViewIfNeeded();
    await page.mouse.move(largura / 3, altura / 2);
    await page.mouse.wheel(0, 20000);
    await expect(conversar).toBeInViewport({ ratio: 1 });
    if (largura < 1024) {
      const rodape = (await page.getByTestId('rodape-do-perfil').boundingBox())!;
      const termos = (await page.getByRole('link', { name: /privacidade/i }).last().boundingBox())!;
      expect(termos.y + termos.height).toBeLessThanOrEqual(rodape.y);
    }
    await conversar.click();
    await expect(page.getByRole('dialog').getByRole('textbox', { name: 'Seu nome' })).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`página quase vazia: sem foto, sem planos, só online, nada inventado (${largura}px)`, async ({ page }) => {
    const nome = 'Profissional Fictícia de Nome Muito Comprido da Silva Sauro Aurora';
    const { pedidos, naoTratadas, errosDaPagina } = await abrirPublico(page, `/profissionais/${CODIGO}`, {
      largura, extra: { 'GET /publico/profissionais/{codigo}': { corpo: { ...QUASE_VAZIO, nome } } },
    });
    await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Especialidades', 'Atende pela consultoria']);
    await expect(page.getByText('Online', { exact: true })).toBeVisible();
    await expect(page.getByText('Presencial', { exact: true })).toHaveCount(0);
    await expect(page.getByText(/Registro/)).toHaveCount(0);
    await expect(page.getByText('Consulte o valor')).toBeVisible();
    // Sem loja, nem pergunta por ela; quem abriu o link direto volta para a busca.
    expect(pedidos.filter((p) => p.caminho.startsWith('/publico/loja'))).toEqual([]);
    await expect(page.getByRole('button', { name: 'Ver outros profissionais' })).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await capturar(page, `quase-vazio-claro-${largura}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('registro não conferido é dito como tal, e a loja fora do ar não derruba a página', async ({ page }) => {
  await abrirPublico(page, `/profissionais/${CODIGO}`, {
    largura: 390, extra: {
      'GET /publico/profissionais/{codigo}': { corpo: { ...PUBLICO, registroConferidoEm: null } }, 'GET /publico/loja/{codigo}': erroApi(500, 'Falha fictícia.', 'ERRO_INTERNO'),
    },
  });
  await expect(page.getByText('Informado pelo profissional, ainda não conferido.')).toBeVisible();
  await expect(page.getByText(/Registro conferido/)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Produtos e parceiros' })).toHaveCount(0);
});

test('envio recusado: o motivo aparece na folha e o que foi digitado continua lá', async ({ page }) => {
  await abrirPublico(page, `/profissionais/${CODIGO}`, {
    largura: 390, extra: { 'POST /publico/profissionais/{codigo}/interesse': erroApi(429, 'Muitas tentativas. Espere um pouco.', 'MUITAS_TENTATIVAS') },
  });
  await page.getByRole('button', { name: 'Quero conversar' }).click();
  await page.getByRole('textbox', { name: 'Seu nome' }).fill('Pessoa Fictícia');
  await page.getByRole('textbox', { name: 'Seu WhatsApp' }).fill('45977776666');
  await page.getByRole('checkbox', { name: PUBLICO.textoConsentimento }).click();
  await page.getByRole('button', { name: 'Enviar meu contato' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
  await capturar(page, 'envio-recusado-claro-390');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Quero conversar' }).click();
  await expect(page.getByRole('textbox', { name: 'Seu nome' })).toHaveValue('Pessoa Fictícia');
  await expect(page.getByText('98888')).toHaveCount(0);
});

for (const usuario of [ALUNO, TREINADOR]) {
  test(`logado (${usuario.papel.toLowerCase()}) vê a mesma página e continua com a sessão`, async ({ page }) => {
    const respostas = await sessao(page, usuario);
    const { pedidos } = await abrirPublico(page, `/profissionais/${CODIGO}`, { largura: 390, extra: respostas });
    await expect(page.getByRole('heading', { level: 1, name: CARTAO.nome })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Quero conversar' })).toBeVisible();
    expect(pedidos.filter((p) => p.caminho === '/auth/logout')).toEqual([]);
    await page.goto('/');
    await expect(page).toHaveURL(new RegExp(`/${usuario.papel.toLowerCase()}`));
  });
}

const PERFIL: PerfilProfissional = {
  id: 'f0000000-0000-4000-8000-000000000001', codigo: CODIGO, publicado: false, nomePublico: CARTAO.nome, apresentacao: PUBLICO.apresentacao,
  formacao: PUBLICO.formacao, especialidades: CARTAO.especialidades, atendeOnline: true, atendePresencial: false, cidade: null, uf: null,
  precoMensalCentavos: 20000, mostrarPlanos: true, avaliacaoInicial: null, whatsapp: '(45) 98888-7777', registroProfissional: 'CREF 000000-G/PR',
  verificacao: null, temFoto: false, fotoAtualizadaEm: null, temCapa: false, capaAtualizadaEm: null, oferta: [], planoDestacadoId: null, versao: 1, endereco: null,
};
const PLANOS: PlanoParaDestacar[] = [
  { id: 'a0000000-0000-4000-8000-000000000001', nome: 'Acompanhamento', periodicidade: 'MENSAL', valorCentavos: 20000 },
  { id: 'a0000000-0000-4000-8000-000000000002', nome: 'Acompanhamento trimestral', periodicidade: 'TRIMESTRAL', valorCentavos: 54000 },
];

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`editor: o que falta, prévia ao vivo, salvar, publicar e copiar o link (${largura}px, ${tema.toLowerCase()})`, async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.setViewportSize({ width: largura, height: 900 });
      await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
      const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'VITRINE_LER', 'VITRINE_ALTERAR', 'FINANCEIRO_LER'], vitrineHabilitada: true })),
        'GET /inscricoes': { corpo: { itens: [], total: 0 } },
        'GET /perfil-profissional': { corpo: PERFIL },
        'GET /perfis-profissionais': { corpo: [PERFIL] },
        'PUT /perfil-profissional': { corpo: { ...PERFIL, cidade: 'São Fictício', versao: 2 } },
        'PUT /perfil-profissional/publicacao': { corpo: { ...PERFIL, cidade: 'São Fictício', publicado: true, versao: 3 } },
        'GET /perfil-profissional/previa': { corpo: PUBLICO },
        'GET /perfil-profissional/planos': { corpo: PLANOS },
        'GET /publico/loja/{codigo}': { corpo: { marca: PUBLICO.marca, itens: [] } },
        'DELETE /perfil-profissional': { status: 204 },
      });
      await page.goto('/treinador/vitrine/perfil-profissional');
      await expect(page.getByRole('heading', { level: 1, name: 'Perfil profissional' })).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Nome que aparece' })).toHaveValue(CARTAO.nome);
      await expect(page.getByRole('button', { name: 'Conferir registro' })).toHaveCount(0);
      // O que falta leva ao campo; a prévia acompanha o formulário sem salvar (ao lado no PC, numa folha no celular).
      const falta = page.getByRole('group', { name: 'Falta na sua página' });
      await expect(falta.getByRole('button')).toHaveText(['Foto', 'O que você recebe']);
      await expect(page.getByRole('button', { name: 'Ver minha página' })).toBeDisabled();
      await capturar(page, `editor-inicio-${tema.toLowerCase()}-${largura}`);
      await falta.getByRole('button', { name: /^O que você recebe/ }).click();
      await page.getByRole('button', { name: 'Adicionar linha' }).click();
      await page.getByRole('textbox', { name: 'Texto da linha 1' }).fill('Treino novo todo mês');
      await expect(falta.getByRole('button')).toHaveText(['Foto']);
      await page.getByRole('button', { name: /^Plano em destaque/ }).click();
      await page.getByRole('radio', { name: 'Acompanhamento trimestral' }).click();
      const abrirPrevia = async () => { if (largura === 390) await page.getByRole('button', { name: 'Ver prévia' }).click(); };
      const previa = largura === 390 ? page.getByRole('dialog') : page.getByRole('region', { name: 'Prévia da página' });
      await abrirPrevia();
      await expect(previa.getByText('Treino novo todo mês')).toBeVisible();
      await expect(previa.getByText('Em destaque')).toBeVisible();
      await capturar(page, `previa-${tema.toLowerCase()}-${largura}`);
      if (largura === 390) await page.keyboard.press('Escape');
      expect(pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
      await page.getByRole('textbox', { name: 'Cidade' }).fill('São Fictício');
      await page.getByRole('button', { name: 'Salvar perfil' }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/perfil-profissional')?.corpo)
        .toMatchObject({
          cidade: 'São Fictício', precoMensalCentavos: 20000, versao: 1, oferta: [{ icone: 'TREINO', texto: 'Treino novo todo mês' }], planoDestacadoId: PLANOS[1].id,
        });
      await page.getByRole('button', { name: 'Publicar perfil' }).click();
      await expect(page.getByRole('button', { name: 'Retirar do ar', exact: true })).toBeVisible();
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `editor-${tema.toLowerCase()}-${largura}`);
      await page.getByRole('button', { name: 'Copiar link' }).click();
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(new RegExp(`/profissionais/${CODIGO}$`));
      await abrirPrevia();
      await expect(previa.getByRole('heading', { name: PUBLICO.nome })).toBeVisible();
      // Excluir pede confirmação no painel antes de chamar a API.
      await page.reload();
      await page.getByRole('button', { name: 'Excluir perfil' }).click();
      expect(pedidos.filter((p) => p.metodo === 'DELETE')).toEqual([]);
      await page.getByRole('button', { name: 'Excluir perfil' }).last().click();
      await expect.poll(() => pedidos.filter((p) => p.metodo === 'DELETE').map((p) => p.caminho)).toEqual(['/perfil-profissional']);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

for (const largura of [390, 1280]) {
  test(`editor: telefone em texto público avisa e não bloqueia (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'VITRINE_LER', 'VITRINE_ALTERAR', 'FINANCEIRO_LER'], vitrineHabilitada: true })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /perfil-profissional': { corpo: PERFIL },
      'GET /perfis-profissionais': { corpo: [PERFIL] },
      'PUT /perfil-profissional': { corpo: { ...PERFIL, versao: 2 } },
      'GET /perfil-profissional/previa': { corpo: PUBLICO },
      'GET /perfil-profissional/planos': { corpo: PLANOS },
      'GET /publico/loja/{codigo}': { corpo: { marca: PUBLICO.marca, itens: [] } },
    });
    await page.goto('/treinador/vitrine/perfil-profissional');
    const aviso = page.getByText('Parece um telefone, e este texto é público.', { exact: false });
    const apresentacao = page.getByRole('textbox', { name: 'Apresentação' });
    await expect(apresentacao).toHaveValue(PUBLICO.apresentacao!);
    // O CREF e o campo do WhatsApp, já preenchidos, não avisam.
    await expect(aviso).toHaveCount(0);
    // Tecla a tecla: o aviso entra no meio da digitação sem tirar o foco do campo.
    await apresentacao.fill('Chame: ');
    await apresentacao.pressSequentially('(45) 98888-7777 sempre');
    await expect(aviso).toHaveCount(1);
    await expect(apresentacao).toBeFocused();
    await expect(apresentacao).toHaveValue('Chame: (45) 98888-7777 sempre');
    await page.getByRole('button', { name: 'Adicionar linha' }).click();
    await page.getByRole('textbox', { name: 'Texto da linha 1' }).fill('Fale no 98888-7777');
    await expect(aviso).toHaveCount(2);
    expect(await semRolagemLateral(page)).toBe(true);
    await capturar(page, `editor-aviso-de-telefone-${largura}`);
    await page.getByRole('button', { name: 'Salvar perfil' }).click();
    await expect.poll(() => pedidos.find((p) => p.metodo === 'PUT')?.corpo).toMatchObject({ apresentacao: 'Chame: (45) 98888-7777 sempre' });
    // O PUT simulado devolve o perfil sem o número: o aviso some junto.
    await expect(aviso).toHaveCount(0);
    await apresentacao.fill('Fone 3333-4444');
    await expect(aviso).toHaveCount(1);
    await apresentacao.fill('Turmas 2019-2023');
    await expect(aviso).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

const abrirEditor = async (page: Page, largura: number, perfil: PerfilProfissional, extra: RespostasApi = {}) => {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'VITRINE_LER', 'VITRINE_ALTERAR', 'FINANCEIRO_LER'], vitrineHabilitada: true })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /perfil-profissional': { corpo: perfil },
    'GET /perfis-profissionais': { corpo: [] },
    'GET /perfil-profissional/previa': { corpo: PUBLICO },
    'GET /perfil-profissional/planos': { corpo: PLANOS },
    'GET /publico/loja/{codigo}': { corpo: { marca: PUBLICO.marca, itens: [] } },
    ...extra,
  });
  await page.goto('/treinador/vitrine/perfil-profissional');
  return api;
};
const AVISO_DO_ENDERECO = /não dá para apagar. São até 5 por pessoa/;

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`editor: escolher o endereço, ver o link e baixar o QR (${largura}px, ${tema.toLowerCase()})`, async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
      const publicado: PerfilProfissional = { ...PERFIL, publicado: true };
      let semRede = true;
      const { pedidos, naoTratadas, errosDaPagina } = await abrirEditor(page, largura, publicado, {
        'PUT /perfil-profissional/endereco': (p, route) => {
          const { endereco } = p.corpo as { endereco: string };
          if (endereco === 'ajuda') {
            const mensagem = 'Esse endereço não está disponível. Escolha outro.';
            return json(route, erroApi(422, mensagem, 'PERFIL_PROFISSIONAL_INVALIDO', [{ field: 'endereco', message: mensagem }]).corpo, 422);
          }
          if (semRede) return route.abort('internetdisconnected');
          // `versao` maior: outra aba salvou o perfil no meio. A tela não pode adotá-la com o rascunho velho.
          return json(route, { ...publicado, endereco, versao: 7 });
        },
        'PUT /perfil-profissional': { corpo: { ...publicado, endereco: 'aurora-silva', versao: 2 } },
        'GET /publico/enderecos/{nome}': { corpo: { codigo: CODIGO, endereco: 'aurora-silva' } },
        'GET /publico/profissionais/{codigo}': { corpo: { ...PUBLICO, endereco: 'aurora-silva' } },
      });
      const enviados = () => pedidos.filter((p) => p.caminho === '/perfil-profissional/endereco').map((p) => (p.corpo as { endereco: string }).endereco);
      const campo = page.getByRole('textbox', { name: 'Endereço da página' });
      const salvar = page.getByRole('button', { name: 'Salvar endereço' });
      await expect(campo).toHaveValue('');
      await expect(salvar).toBeDisabled();
      await expect(page.getByText(AVISO_DO_ENDERECO)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Baixar QR code' })).toHaveCount(0);
      await capturar(page, `link-sem-endereco-${tema.toLowerCase()}-${largura}`);

      // Curto demais: a tela recusa sem chamar a API.
      await campo.fill('Au');
      await campo.press('Enter');
      await expect(page.getByText(/^Use de 3 a 40 letras/)).toBeVisible();
      await expect(campo).toBeFocused();
      expect(enviados()).toEqual([]);
      // Reservado ou em uso: só a API sabe, e o motivo fica no campo.
      await campo.fill('Ajuda');
      await expect(page.getByText(/^Use de 3 a 40 letras/)).toHaveCount(0);
      await salvar.click();
      await expect(page.getByText('Esse endereço não está disponível. Escolha outro.')).toBeVisible();
      await expect(page.getByText(AVISO_DO_ENDERECO)).toBeVisible();
      await expect(campo).toBeFocused();
      await capturar(page, `link-recusado-${tema.toLowerCase()}-${largura}`);

      // Acento, maiúscula e o espaço que o teclado do celular deixa no fim.
      await campo.fill('');
      await campo.pressSequentially('Aurora Silvá ');
      await expect(campo).toHaveValue('aurora-silva-');
      await page.getByRole('textbox', { name: 'Cidade' }).fill('São Fictício');
      await expect(campo).toHaveValue('aurora-silva');
      await expect(page.getByText(/^O link fica assim: .*\/t\/aurora-silva$/)).toBeVisible();
      await salvar.click();
      await expect(page.getByText(/conexão|internet/i).first()).toBeVisible();
      await expect(campo).toHaveValue('aurora-silva');
      await capturar(page, `link-sem-conexao-${tema.toLowerCase()}-${largura}`);
      semRede = false;
      await salvar.click();
      await expect(page.getByText('Endereço salvo.')).toBeVisible();
      await expect(salvar).toBeDisabled();
      expect(enviados()).toEqual(['ajuda', 'aurora-silva', 'aurora-silva']);

      const doQr = page.getByRole('group', { name: 'QR code da página' });
      await expect(doQr.getByText(/\/t\/aurora-silva$/)).toBeVisible();
      await expect(doQr.getByRole('img', { name: /^QR code que abre .*\/t\/aurora-silva$/ })).toBeVisible();
      expect(await semRolagemLateral(page)).toBe(true);
      await doQr.scrollIntoViewIfNeeded();
      await capturar(page, `link-com-endereco-${tema.toLowerCase()}-${largura}`);
      const baixando = page.waitForEvent('download');
      await doQr.getByRole('button', { name: 'Baixar QR code' }).click();
      const arquivo = await baixando;
      expect(arquivo.suggestedFilename()).toBe('qr-aurora-silva.png');
      const png = await readFile(await arquivo.path());
      expect(png.subarray(1, 4).toString()).toBe('PNG');
      expect(png.readUInt32BE(16)).toBeGreaterThanOrEqual(1024);
      expect(png.readUInt32BE(20)).toBe(png.readUInt32BE(16));
      if (CAPTURAS) await arquivo.saveAs(`${CAPTURAS}/profissionais-qr-baixado.png`);
      await page.getByRole('button', { name: 'Copiar link' }).click();
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/t\/aurora-silva$/);

      // O que estava no formulário continua lá e vai com a versão em que foi escrito.
      await expect(page.getByRole('textbox', { name: 'Cidade' })).toHaveValue('São Fictício');
      await page.getByRole('button', { name: 'Salvar perfil' }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/perfil-profissional')?.corpo).toMatchObject({ cidade: 'São Fictício', versao: 1 });
      await expect(page.getByText('Perfil salvo.')).toBeVisible();

      // Digitado e não salvo: sair pergunta, sem oferecer gravar um nome definitivo.
      await campo.fill('outro-nome');
      await page.getByRole('button', { name: 'Ver minha página' }).click();
      await expect(page.getByRole('button', { name: 'Salvar e sair' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Sair sem salvar' }).click();
      await expect(page).toHaveURL(/\/t\/aurora-silva$/);
      await expect(page.getByRole('heading', { level: 1, name: PUBLICO.nome })).toBeVisible();
      expect(enviados()).toHaveLength(3);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

for (const largura of [390, 1280]) {
  test(`editor: endereço com o perfil fora do ar e nunca salvo (${largura}px)`, async ({ page }) => {
    const nomeLongo = 'profissional-ficticio-de-nome-bem-compri';
    await abrirEditor(page, largura, { ...PERFIL, endereco: nomeLongo });
    await expect(page.getByRole('textbox', { name: 'Endereço da página' })).toHaveValue(nomeLongo);
    await expect(page.getByRole('button', { name: 'Baixar QR code' })).toBeDisabled();
    await expect(page.getByText('Publique para baixar.')).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await page.getByText('Publique para baixar.').scrollIntoViewIfNeeded();
    await capturar(page, `link-fora-do-ar-${largura}`);

    // Excluído: o nome continua da pessoa, mas não há página para abrir.
    const vazio: PerfilProfissional = { ...PERFIL, id: null, codigo: null, versao: null, endereco: 'aurora' };
    await page.route('**/api/perfil-profissional', (route) => json(route, vazio));
    await page.reload();
    await expect(page.getByText(/\/t\/aurora continua guardado para você/)).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Endereço da página' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ver minha página' })).toBeDisabled();
    vazio.endereco = null;
    await page.reload();
    await expect(page.getByText('Salve o perfil uma vez para escolher o endereço da sua página.')).toBeVisible();
    await capturar(page, `link-nunca-salvo-${largura}`);
  });
}

for (const [largura, altura] of [[1366, 768], [1920, 1080], [3440, 1440]]) {
  test(`editor: prévia ao lado com foto e capa (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const completo: PerfilProfissional = {
      ...PERFIL, publicado: true, cidade: 'São Fictício', uf: 'PR', atendePresencial: true, oferta: PUBLICO.oferta, temFoto: true, fotoAtualizadaEm: '2026-12-20T12:00:00Z', temCapa: true,
      capaAtualizadaEm: '2026-12-20T12:00:00Z',
    };
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'VITRINE_LER', 'VITRINE_ALTERAR', 'FINANCEIRO_LER'], vitrineHabilitada: true })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /perfil-profissional': { corpo: completo },
      'GET /perfis-profissionais': { corpo: [completo] },
      'GET /perfil-profissional/previa': { corpo: COMPLETO },
      'GET /perfil-profissional/planos': { corpo: PLANOS },
      'GET /perfil-profissional/foto': imagem([90, 110, 140]),
      'GET /perfil-profissional/capa': imagem([190, 170, 120]),
      'GET /publico/loja/{codigo}': { corpo: { marca: PUBLICO.marca, itens: [1, 2].map(item) } },
      'GET /publico/loja/{codigo}/itens/{id}/foto': imagem([120, 90, 90]),
    });
    await page.goto('/treinador/vitrine/perfil-profissional');
    const previa = page.getByRole('region', { name: 'Prévia da página' });
    await expect(previa.getByRole('heading', { name: PUBLICO.nome })).toBeVisible();
    await expect(page.getByText(/^Sua página tem foto/)).toBeVisible();
    await expect(previa.getByText('Produto fictício 1')).toBeVisible();
    await page.getByRole('textbox', { name: 'Nome que aparece' }).fill('Outro Nome Fictício');
    await expect(previa.getByRole('heading', { name: 'Outro Nome Fictício' })).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await capturar(page, `editor-completo-claro-${largura}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
