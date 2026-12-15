import { expect, test, type Page } from '@playwright/test';

import type { AnamneseAtribuida, AnamneseDetalhe, AnamneseResumo, ConteudoQuestionario } from '../src/api/tipos';
import type { AnamnesePublica } from '../src/publico/anamnese/apiAnamnesePublica';
import { ALUNO, erroApi, json, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';

/**
 * Anamnese por link de uso único (D8, D9 e D17 de `docs/planos/onboarding-otp-anamnese-04-12.md`): `/anamnese#codigo=...`, sem
 * login. O código vem do fragmento, sai do endereço e só vai no corpo, no multipart ou no cabeçalho `X-Anamnese-Codigo`; nada
 * da página chama rota do aluno logado. Na ficha, "Enviar e copiar link", "Copiar link" (gera outro) e "Enviar no WhatsApp".
 * Só dados fictícios. Capturas em `CAPTURAS_ANAMNESE` quando a variável existe (fora do repositório).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CODIGO = 'Zx8vQ2_pLm4Tr7Wk-Ab3Cd9Ef1Gh';
const VERSAO_ID = 'v0000000-0000-4000-8000-0000000000a1';
const ANAMNESE_ID = 'n0000000-0000-4000-8000-0000000000a1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000a2';
const IMAGEM_ID = 'i0000000-0000-4000-8000-0000000000a3';
const LINK = `https://overtraining.app/anamnese#codigo=${CODIGO}`;
const LINK_NOVO = 'https://overtraining.app/anamnese#codigo=Novo7Codigo_Ficticio-Qw2Er4';
const MARCA: AnamnesePublica['consultoria'] = {
  id: 'c0000000-0000-4000-8000-0000000000c1', nome: 'Consultoria Fictícia', corPrimaria: '#1F6FEB', fonteTitulo: 'PADRAO',
  temaPadrao: 'CLARO', logoUrl: null, temaPdf: 'CLASSICO',
};
// PNG 1x1 (imagem de referência fictícia).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** Duas partes: a condição, uma obrigatória e a imagem de referência; a segunda com um texto livre. */
const MODELO: ConteudoQuestionario = {
  formato: 2,
  instrucoes: ['Responda com calma.'],
  secoes: [
    {
      uid: 's1',
      titulo: 'Histórico',
      perguntas: [
        { id: 'lesao', tipo: 'SIM_NAO', rotulo: 'Tem alguma lesão?', obrigatoria: true, imagemId: IMAGEM_ID },
        { id: 'qual', tipo: 'TEXTO', rotulo: 'Qual lesão?', obrigatoria: true, mostrarSe: { perguntaId: 'lesao', valores: ['sim'] } },
      ],
    },
    { uid: 's2', titulo: 'Objetivo', perguntas: [{ id: 'objetivo', tipo: 'TEXTO', rotulo: 'Qual é o seu objetivo?', obrigatoria: true }] },
  ],
};

const PUBLICA: AnamnesePublica = {
  consultoria: MARCA, primeiroNome: 'Fulana', anamneseId: ANAMNESE_ID, questionarioVersaoId: VERSAO_ID, modelo: MODELO, fotosHabilitadas: false,
};

async function capturar(page: Page, nome: string) {
  const pasta = process.env.CAPTURAS_ANAMNESE;
  if (pasta) await page.screenshot({ path: `${pasta}/${nome}.png`, fullPage: true });
}

async function abrir(page: Page, largura: number, rotas: RespostasApi = {}, fragmento = `#codigo=${CODIGO}`) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    'POST /publico/anamneses/consultar': { corpo: PUBLICA },
    'POST /publico/anamneses/imagens/{id}': (_p, r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    'POST /publico/anamneses/enviar': { status: 204 },
    ...rotas,
  });
  await page.goto(`/anamnese${fragmento}`);
  return api;
}

/** O código nunca no caminho nem na busca de nenhuma chamada; e a página pública não chama rota do aluno logado. */
function semCodigoNaUrlNemRotaDoAluno(pedidos: PedidoFalso[]) {
  for (const p of pedidos) {
    expect(`${p.caminho}?${p.busca.toString()}`).not.toContain(CODIGO);
    expect(p.caminho.startsWith('/aluno/'), `chamou ${p.caminho}`).toBe(false);
  }
}

const opcao = (page: Page, grupo: string, rotulo: string) =>
  page.getByRole('radiogroup', { name: grupo }).getByRole('radio', { name: rotulo, exact: true });
const avancar = (page: Page) => page.getByRole('button', { name: 'Avançar para a próxima parte' });
const enviarAnamnese = (page: Page) => page.getByRole('button', { name: 'Enviar anamnese' });

for (const largura of [390, 1280]) {
  test.describe(`anamnese pelo link em ${largura} px`, () => {
    test('abre pela marca, limpa o fragmento, confere a página, envia e mostra "Anamnese enviada" sem as respostas', async ({ page }) => {
      const api = await abrir(page, largura);
      await expect(page.getByRole('heading', { level: 1, name: 'Olá, Fulana!' })).toBeVisible();
      await expect(page.getByText('Consultoria Fictícia').first()).toBeVisible();
      await expect(page.getByText('Responda com calma.')).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('');
      expect(page.url()).not.toContain(CODIGO);
      expect(api.pedidos.find((p) => p.caminho === '/publico/anamneses/consultar')?.corpo).toEqual({ codigo: CODIGO });
      // A imagem de referência vem pela rota pública, com o código no corpo.
      await expect(page.getByLabel(/Imagem da pergunta: Tem alguma lesão/).first()).toBeVisible();
      expect(api.pedidos.find((p) => p.caminho === `/publico/anamneses/imagens/${IMAGEM_ID}`)?.corpo).toEqual({ codigo: CODIGO });
      await capturar(page, `link-parte1-${largura}`);

      // Avançar com a obrigatória vazia: erro e fica na parte 1.
      await avancar(page).click();
      await expect(page.getByText('Preencha este campo.').first()).toBeVisible();
      await expect(page.getByText('Parte 1 de 2')).toBeVisible();

      // A condição mostra e esconde a pergunta.
      const qual = page.getByLabel('Qual lesão? *');
      await opcao(page, 'Tem alguma lesão? *', 'Sim').click();
      await expect(qual).toBeVisible();
      await qual.fill('Joelho');
      await opcao(page, 'Tem alguma lesão? *', 'Não').click();
      await expect(qual).toHaveCount(0);
      await avancar(page).click();
      await expect(page.getByText('Parte 2 de 2')).toBeVisible();

      await enviarAnamnese(page).click();
      await expect(page.getByText('Preencha este campo.').first()).toBeVisible();
      expect(api.pedidos.filter((p) => p.caminho === '/publico/anamneses/enviar')).toEqual([]);

      await page.getByLabel('Qual é o seu objetivo? *').fill('Ganhar condicionamento');
      await enviarAnamnese(page).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Anamnese enviada' })).toBeVisible();
      await expect(page.getByText('Obrigado, Fulana! Consultoria Fictícia já recebeu suas respostas. Este link não vale mais.')).toBeVisible();
      await expect(page.getByText('Ganhar condicionamento')).toHaveCount(0);
      // A resposta da pergunta escondida não vai.
      expect(api.pedidos.find((p) => p.caminho === '/publico/anamneses/enviar')?.corpo).toEqual({
        codigo: CODIGO, questionarioVersaoId: VERSAO_ID, respostas: { lesao: false, objetivo: 'Ganhar condicionamento' },
      });
      await capturar(page, `link-enviada-${largura}`);

      semCodigoNaUrlNemRotaDoAluno(api.pedidos);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('link inválido (404) e link sem código: o mesmo estado, e sem código nem chama a API', async ({ page }) => {
      const api = await abrir(page, largura, {
        'POST /publico/anamneses/consultar': erroApi(404, 'Link inválido ou já usado. Peça um novo ao seu treinador.', 'NAO_ENCONTRADO'),
      });
      await expect(page.getByRole('heading', { level: 1, name: 'Link inválido ou já usado' })).toBeVisible();
      await expect(page.getByText(/Peça um novo ao seu treinador\./)).toBeVisible();
      await expect(page.getByRole('link', { name: 'Entrar no app' })).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('');
      await capturar(page, `link-invalido-${largura}`);
      expect(api.naoTratadas).toEqual([]);

      const semCodigo = await abrir(page, largura, {}, '');
      await expect(page.getByRole('heading', { level: 1, name: 'Link inválido ou já usado' })).toBeVisible();
      expect(semCodigo.pedidos.filter((p) => p.caminho.startsWith('/publico/anamneses'))).toEqual([]);
      expect(semCodigo.errosDaPagina).toEqual([]);
    });

    test('erro da API por pergunta (422) volta à pergunta; link que morre no envio (404) vira o estado de link inválido', async ({ page }) => {
      let envios = 0;
      const api = await abrir(page, largura, {
        'POST /publico/anamneses/enviar': (_p, r) => {
          envios += 1;
          return envios === 1
            ? json(r, erroApi(422, 'Confira as respostas.', 'ANAMNESE_INVALIDA', [{ field: 'lesao', message: 'Resposta não aceita.' }]).corpo, 422)
            : json(r, erroApi(404, 'Link inválido ou já usado. Peça um novo ao seu treinador.', 'NAO_ENCONTRADO').corpo, 404);
        },
      });
      await opcao(page, 'Tem alguma lesão? *', 'Não').click();
      await avancar(page).click();
      await page.getByLabel('Qual é o seu objetivo? *').fill('Correr 10 km');
      await enviarAnamnese(page).click();
      // O erro é da parte 1: a página volta até ela e mostra a mensagem na pergunta.
      await expect(page.getByText('Parte 1 de 2')).toBeVisible();
      await expect(page.getByText('Resposta não aceita.')).toBeVisible();
      await capturar(page, `link-erro-pergunta-${largura}`);

      await opcao(page, 'Tem alguma lesão? *', 'Não').click();
      await avancar(page).click();
      await enviarAnamnese(page).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Link inválido ou já usado' })).toBeVisible();
      semCodigoNaUrlNemRotaDoAluno(api.pedidos);
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

/** JPEG fictício gerado no navegador (um quadrado de uma cor, sem pessoa nenhuma). */
async function jpegFicticio(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#5a7d9a';
    ctx.fillRect(0, 0, 64, 64);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  return Buffer.from(base64, 'base64');
}

/**
 * Fotos pelo link (D17): sobem na hora com o código no multipart, saem com o código no cabeçalho e vão na resposta. A miniatura
 * vem da memória da página (`carregarEnviada`): depende de o `CampoFotos` usar esse carregador, por isso fica num teste à parte.
 */
test('fotos pelo link: sobe com o código no formulário, remove com o código no cabeçalho e envia o id na resposta', async ({ page }) => {
  const modelo: ConteudoQuestionario = {
    formato: 2, instrucoes: [],
    secoes: [{ uid: 'f1', titulo: 'Fotos', perguntas: [{ id: 'frente', tipo: 'FOTOS', rotulo: 'Foto de frente', obrigatoria: true, max: 1 }] }],
  };
  let proxima = 0;
  const cabecalhosDoDelete: (string | undefined)[] = [];
  const api = await abrir(page, 390, {
    'POST /publico/anamneses/consultar': { corpo: { ...PUBLICA, modelo, fotosHabilitadas: true } },
    'POST /publico/anamneses/fotos': (_p, r) => { proxima += 1; return json(r, { id: `f000000${proxima}-0000-4000-8000-000000000000` }); },
    'DELETE /publico/anamneses/fotos/{id}': (_p, r) => { cabecalhosDoDelete.push(r.request().headers()['x-anamnese-codigo']); return r.fulfill({ status: 204 }); },
  });
  await expect(page.getByText('Foto de frente *')).toBeVisible();
  const jpeg = await jpegFicticio(page);
  const anexar = async () => {
    const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Adicionar foto' }).click()]);
    await seletor.setFiles({ name: 'foto-ficticia.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  };
  await anexar();
  await expect(page.getByRole('button', { name: 'Remover esta foto' })).toBeVisible();
  const subida = api.pedidos.find((p) => p.caminho === '/publico/anamneses/fotos');
  expect(String(subida?.corpo)).toContain('name="codigo"');
  expect(String(subida?.corpo)).toContain(CODIGO);
  await capturar(page, 'link-fotos-390');

  await page.getByRole('button', { name: 'Remover esta foto' }).click();
  await page.getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Adicionar foto' })).toBeVisible();
  expect(cabecalhosDoDelete).toEqual([CODIGO]);

  await anexar();
  await expect(page.getByRole('button', { name: 'Remover esta foto' })).toBeVisible();
  await enviarAnamnese(page).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Anamnese enviada' })).toBeVisible();
  expect(api.pedidos.find((p) => p.caminho === '/publico/anamneses/enviar')?.corpo).toEqual({
    codigo: CODIGO, questionarioVersaoId: VERSAO_ID, respostas: { frente: ['f0000002-0000-4000-8000-000000000000'] },
  });
  semCodigoNaUrlNemRotaDoAluno(api.pedidos);
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

// ---- Ficha do aluno: enviar com link, copiar (gera outro) e WhatsApp ----

const RESUMO_PENDENTE: AnamneseResumo = {
  id: ANAMNESE_ID, situacao: 'PENDENTE', questionarioNome: 'Anamnese inicial', questionarioVersaoNumero: 1, atribuidaEm: '2026-12-04T12:00:00Z',
  enviadaEm: null, revisadaEm: null, dispensadaEm: null, dispensaMotivo: null, alteracoesParaRevisar: 0, versao: 1,
};
const DETALHE_PENDENTE: AnamneseDetalhe = {
  id: ANAMNESE_ID, alunoId: ALUNO_ID, nomeAluno: ALUNO.nome, situacao: 'PENDENTE', questionarioVersaoId: VERSAO_ID, questionarioVersaoNumero: 1,
  questionarioNome: 'Anamnese inicial', modelo: MODELO, respostas: {}, atribuidaEm: '2026-12-04T12:00:00Z', atribuidaPorNome: TREINADOR.nome,
  enviadaEm: null, revisadaEm: null, revisadaPorNome: null, dispensadaEm: null, dispensadaPorNome: null, alteracoes: [], dispensaMotivo: null, versao: 1,
};

async function ficha(page: Page, largura: number, telefone: string | null, rotas: RespostasApi) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: {
      corpo: {
        id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone, ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1,
        diasAtualizacao: null, anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
      },
    },
    ...rotas,
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await expect(page.getByText('Questionário inicial que o aluno responde no app ou por um link, sem entrar.')).toBeVisible();
  return api;
}

for (const largura of [390, 1280]) {
  test(`ficha: "Enviar e copiar link" mostra o link com Copiar e WhatsApp (${largura} px)`, async ({ page }) => {
    let atribuida = false;
    const resposta: AnamneseAtribuida = { anamnese: DETALHE_PENDENTE, link: LINK };
    const api = await ficha(page, largura, '(11) 98765-4321', {
      [`GET /alunos/${ALUNO_ID}/anamneses`]: (_p, r) => json(r, atribuida ? [RESUMO_PENDENTE] : []),
      'GET /questionarios/opcoes': { corpo: [{ id: 'q1', nome: 'Anamnese inicial', padrao: true }] },
      [`POST /alunos/${ALUNO_ID}/anamneses`]: (_p, r) => { atribuida = true; return json(r, resposta, 201); },
    });
    await page.getByRole('button', { name: 'Enviar anamnese', exact: true }).click();
    const folha = page.getByRole('dialog');
    await folha.getByRole('button', { name: 'Enviar e copiar link' }).click();
    await expect(folha.getByRole('heading', { name: 'Anamnese enviada' })).toBeVisible();
    await expect(folha.getByText(LINK)).toBeVisible();
    // Se copiou fica na folha, embaixo dos botões; nenhum aviso flutuante por cima deles.
    await expect(folha.getByText(/^(Link copiado\.|Não foi possível copiar)/)).toBeVisible();
    await expect(page.getByText(/^Anamnese enviada\./)).toHaveCount(0);
    await expect(folha.getByRole('button', { name: 'Copiar link', exact: true })).toBeEnabled();
    await expect(folha.getByRole('button', { name: /^Enviar no WhatsApp/ })).toBeEnabled();
    await capturar(page, `ficha-enviada-${largura}`);
    expect(api.pedidos.find((p) => p.caminho === `/alunos/${ALUNO_ID}/anamneses` && p.metodo === 'POST')?.corpo).toEqual({ questionarioId: 'q1' });

    await folha.getByRole('button', { name: 'Concluir' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // A lista recarregou: a aguardando aparece com os botões do link na linha dela (o aviso do link novo fica na dica, sem frase solta).
    await expect(page.getByTestId(`anamnese-${ANAMNESE_ID}`).getByRole('button', { name: 'Copiar link', exact: true })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`ficha: na pendente, "Copiar link" gera outro com o aviso; sem telefone o WhatsApp fica desabilitado com o motivo (${largura} px)`, async ({ page }) => {
    const api = await ficha(page, largura, null, {
      [`GET /alunos/${ALUNO_ID}/anamneses`]: { corpo: [RESUMO_PENDENTE] },
      [`POST /anamneses/${ANAMNESE_ID}/link`]: { corpo: { link: LINK_NOVO } },
    });
    const pendente = page.getByTestId(`anamnese-${ANAMNESE_ID}`);
    const whatsapp = pendente.getByRole('button', { name: 'Enviar no WhatsApp', exact: true });
    // O motivo: escrito embaixo no celular; na dica com o menu lateral (sem frase solta).
    if (largura < 768) {
      await expect(whatsapp).toBeDisabled();
      await expect(page.getByText('Cadastre o telefone do aluno para abrir o WhatsApp. Você ainda pode copiar o link.')).toBeVisible();
    } else {
      await expect(whatsapp).toHaveAttribute('aria-disabled', 'true');
      await whatsapp.hover();
      await expect(page.getByTestId('dica-do-botao')).toHaveText('Cadastre o telefone do aluno para abrir o WhatsApp. Você ainda pode copiar o link.');
    }
    await capturar(page, `ficha-pendente-${largura}`);

    await pendente.getByRole('button', { name: 'Copiar link', exact: true }).click();
    await expect(page.getByText('Link novo gerado · o anterior deixou de valer')).toBeVisible();
    expect(api.pedidos.filter((p) => p.caminho === `/anamneses/${ANAMNESE_ID}/link`)).toHaveLength(1);
    // Copiou: nenhuma folha; se o navegador recusou, a folha do link abre para copiar à mão.
    if (await page.getByRole('dialog').count()) await expect(page.getByRole('dialog').getByText(LINK_NOVO)).toBeVisible();
    await capturar(page, `ficha-link-renovado-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`ficha: a folha da pendente tem o link e o Dispensar no rodapé, sem repetir "Aguardando" (${largura} px)`, async ({ page }) => {
    const api = await ficha(page, largura, '(11) 98765-4321', {
      [`GET /alunos/${ALUNO_ID}/anamneses`]: { corpo: [RESUMO_PENDENTE] },
      [`GET /anamneses/${ANAMNESE_ID}`]: { corpo: DETALHE_PENDENTE },
      [`POST /anamneses/${ANAMNESE_ID}/link`]: { corpo: { link: LINK_NOVO } },
    });
    await page.getByRole('button', { name: /^Anamnese inicial/ }).first().click();
    const folha = page.getByRole('dialog');
    // A frase solta virou a lista "Como o aluno responde" (15/12).
    await expect(folha.getByRole('group', { name: 'Como o aluno responde' }).getByText('Ou pelo link, sem precisar entrar')).toBeVisible();
    await expect(folha.getByText('Aguardando o aluno responder.')).toHaveCount(0);
    await expect(folha.getByRole('button', { name: 'Dispensar anamnese' })).toBeVisible();
    await capturar(page, `ficha-folha-pendente-${largura}`);

    // Copiar no modal: o aviso confirma e o modal continua aberto (a folha do link só abre se a cópia falhar).
    await folha.getByRole('button', { name: 'Copiar link', exact: true }).click();
    await expect(page.getByText('Link novo gerado · o anterior deixou de valer')).toBeVisible();
    await expect(page.getByRole('dialog').first()).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}
