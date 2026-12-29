import { expect, test, type Page } from '@playwright/test';

import type { AprovacaoResponse, InscricaoDetalhe, InscricaoResumo, PaginaInscricoes } from '../src/api/inscricoesTipos';
import { layoutPadraoDaFabrica } from '../src/dominio/layoutsPadrao.exemplo';
import { erroApi, json, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { CODIGO, contagensFalsas, detalheFalso, paginaPublica, resumoFalso, rotasDaTela } from './inscricoes-falsas';

const envios = (pedidos: { metodo: string; caminho: string; corpo?: unknown }[]) =>
  pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/publico/inscricoes/'));

/** O que a página guardou no `sessionStorage` desta guia (`null` = nada). */
const guardado = (page: Page) => page.evaluate((c) => window.sessionStorage.getItem(`inscricao_${c}`), CODIGO);

/** Parte 1 preenchida (nome e WhatsApp) e "Continuar": a página mostra a parte 2. */
async function irParaASegundaParte(page: Page) {
  await page.getByLabel('Nome').fill('Pessoa Fictícia');
  await page.getByLabel('WhatsApp com DDD').pressSequentially('11987654321');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Sobre você', level: 2 })).toBeVisible();
}

/** Captura para conferir à mão (390 e 1440, claro e escuro), só com `E2E_CAPTURAS` (uma pasta fora do repositório). */
async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/inscricao-${nome}.png`, fullPage: true });
}

// "Quero ser aluno" em duas partes antes de um envio só (D6 de docs/planos/auditoria-ui-ux-lote-1.md).
for (const largura of [390, 1440]) {
  test(`inscrição pública: a parte 1 confere só o contato, a 2 exige a ciência e o envio leva tudo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
      [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica({ texto: 'Usamos seus dados só para falar com você.', textoVersao: 'versao-1' }) },
      [`POST /publico/inscricoes/${CODIGO}`]: { status: 202, corpo: { mensagem: 'Recebemos sua inscrição. A equipe vai falar com você.' } },
    });
    await page.goto(`/inscricao/${CODIGO}`);
    await expect(page.getByRole('heading', { name: 'Quero ser aluno', level: 1 })).toBeVisible();
    // A barrinha de passos (27/11) se chama "Parte 1 de 2"; a atual leva aria-current="step".
    await expect(page.getByRole('list', { name: 'Parte 1 de 2', exact: true })).toBeVisible();
    await expect(page.locator('[aria-current="step"]')).toHaveAttribute('aria-label', 'Parte 1 de 2: Seu contato, atual');
    await expect(page.getByRole('heading', { name: 'Seu contato', level: 2 })).toBeVisible();
    // A parte 1 é só o contato: o resto e o envio ficam para a parte 2.
    await expect(page.getByLabel('Objetivo (opcional)')).toHaveCount(0);
    await expect(page.getByText('Perguntas rápidas')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Enviar inscrição' })).toHaveCount(0);
    await capturar(page, `parte1-${largura}`);

    // Sem nome nem WhatsApp: fica na parte 1, com o erro em cada campo e o foco no primeiro. A ciência não é cobrada aqui.
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('Confira os campos destacados.')).toBeVisible();
    await expect(page.getByText('Informe seu nome.')).toBeVisible();
    await expect(page.getByText('Informe o WhatsApp com DDD.')).toBeVisible();
    await expect(page.getByLabel('Nome')).toBeFocused();
    await expect(page.getByLabel('Nome')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Marque que você leu o texto acima.')).toHaveCount(0);
    await capturar(page, `parte1-erros-${largura}`);

    await page.getByLabel('Nome').fill('Pessoa Fictícia');
    // A máscara formata o número enquanto digita.
    await page.getByLabel('WhatsApp com DDD').pressSequentially('11987654321');
    await expect(page.getByLabel('WhatsApp com DDD')).toHaveValue('(11) 98765-4321');
    await page.getByRole('button', { name: 'Continuar' }).click();

    // Parte 2: o topo recebe o foco, o contato aparece resumido e o texto da consultoria está antes do envio.
    await expect(page.getByRole('list', { name: 'Parte 2 de 2', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sobre você', level: 2 })).toBeVisible();
    // O foco vai para o bloco do topo da parte (o texto é filho dele).
    await expect(page.locator(':focus')).toHaveAttribute('aria-label', 'Parte 2 de 2: Sobre você');
    await expect(page.getByText('Pessoa Fictícia · (11) 98765-4321')).toBeVisible();
    await expect(page.getByText('Usamos seus dados só para falar com você.')).toBeVisible();
    await expect(page.getByLabel('Nome')).toHaveCount(0);
    await capturar(page, `parte2-${largura}`);

    await page.getByRole('button', { name: 'Enviar inscrição' }).click();
    await expect(page.getByText('Marque que você leu o texto acima.')).toBeVisible();
    expect(envios(pedidos)).toHaveLength(0);

    await page.getByLabel('Objetivo (opcional)').fill('Ganhar condicionamento.');
    await page.getByRole('checkbox', { name: 'Li e estou ciente' }).click();
    // 23/12: a guia guarda tudo o que foi respondido (antes, só o contato), para o navegador do Instagram não perder nada. A ciência, não.
    await expect.poll(async () => JSON.parse((await guardado(page))!)).toEqual({
      nome: 'Pessoa Fictícia', whatsapp: '(11) 98765-4321', email: '', instagram: '', objetivo: 'Ganhar condicionamento.', sexo: '',
      interesse: '', modalidade: '', previsaoInicio: '', origem: '', indicadoPor: '', respostas: {}, escolhaDoPlano: null, textoDoOutroPlano: '',
    });
    await page.getByRole('button', { name: 'Enviar inscrição' }).click();

    await expect(page.getByRole('heading', { name: 'Inscrição enviada' })).toBeVisible();
    await expect(page.getByText('Recebemos sua inscrição. A equipe vai falar com você.')).toBeVisible();
    // Enviou com sucesso: nada fica na guia.
    await expect.poll(() => guardado(page)).toBeNull();
    expect(envios(pedidos)).toHaveLength(1);
    expect(envios(pedidos)[0].corpo).toEqual({
      nome: 'Pessoa Fictícia',
      whatsapp: '(11) 98765-4321',
      email: null,
      instagram: null,
      objetivo: 'Ganhar condicionamento.',
      interesse: null,
      modalidade: null,
      previsaoInicio: null,
      origem: null,
      indicadoPor: null,
      origemLink: null,
      cienciaPrivacidade: true,
      textoVersao: 'versao-1',
      questionarioVersaoId: null,
      respostas: null,
    });
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`inscrição pública: voltar e continuar não perdem nada do que foi digitado ou escolhido (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
      [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica() },
      [`POST /publico/inscricoes/${CODIGO}`]: { status: 202, corpo: { mensagem: 'Recebemos sua inscrição.' } },
    });
    await page.goto(`/inscricao/${CODIGO}`);
    await page.getByLabel('E-mail (opcional)').fill('pessoa@exemplo.test');
    await page.getByLabel('Instagram (opcional)').fill('@pessoa.ficticia');
    await irParaASegundaParte(page);
    await expect(page.getByText('Pessoa Fictícia · (11) 98765-4321 · pessoa@exemplo.test · @pessoa.ficticia')).toBeVisible();
    await page.getByLabel('Objetivo (opcional)').fill('Voltar a treinar.');
    await page.getByLabel('Tô só de passagem', { exact: true }).click();

    await page.getByRole('button', { name: 'Voltar ao contato' }).click();
    await expect(page.getByRole('heading', { name: 'Seu contato', level: 2 })).toBeVisible();
    await expect(page.locator(':focus')).toHaveAttribute('aria-label', 'Parte 1 de 2: Seu contato');
    await expect(page.getByLabel('Nome')).toHaveValue('Pessoa Fictícia');
    await expect(page.getByLabel('WhatsApp com DDD')).toHaveValue('(11) 98765-4321');
    await expect(page.getByLabel('E-mail (opcional)')).toHaveValue('pessoa@exemplo.test');
    await expect(page.getByLabel('Instagram (opcional)')).toHaveValue('@pessoa.ficticia');
    // O Instagram fica na guia com o resto do contato.
    expect(JSON.parse((await guardado(page))!)).toMatchObject({ instagram: '@pessoa.ficticia' });
    await page.getByLabel('Nome').fill('Pessoa Fictícia Corrigida');

    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByLabel('Objetivo (opcional)')).toHaveValue('Voltar a treinar.');
    await expect(page.getByRole('radiogroup', { name: 'Quando quer começar?' }).getByRole('radio', { name: 'Tô só de passagem' }))
      .toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Enviar inscrição' }).click();

    await expect(page.getByRole('heading', { name: 'Inscrição enviada' })).toBeVisible();
    expect(envios(pedidos)[0].corpo).toMatchObject({
      nome: 'Pessoa Fictícia Corrigida', email: 'pessoa@exemplo.test', instagram: '@pessoa.ficticia', objetivo: 'Voltar a treinar.',
      previsaoInicio: 'SO_DE_PASSAGEM',
    });
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`inscrição pública: erro da API num campo do contato volta à parte 1 e foca o campo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let tentativas = 0;
    const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
      [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica() },
      [`POST /publico/inscricoes/${CODIGO}`]: (_p, route) => {
        tentativas += 1;
        if (tentativas === 1) {
          const { status, corpo } = erroApi(422, 'Confira os campos.', 'INSCRICAO_INVALIDA', [
            { field: 'whatsapp', message: 'Este WhatsApp não parece válido.' },
          ]);
          return json(route, corpo, status);
        }
        return json(route, { mensagem: 'Recebemos sua inscrição.' }, 202);
      },
    });
    await page.goto(`/inscricao/${CODIGO}`);
    await irParaASegundaParte(page);
    await page.getByLabel('Objetivo (opcional)').fill('Força.');
    await page.getByRole('button', { name: 'Enviar inscrição' }).click();

    await expect(page.getByRole('heading', { name: 'Seu contato', level: 2 })).toBeVisible();
    await expect(page.getByText('Este WhatsApp não parece válido.')).toBeVisible();
    await expect(page.getByText('Confira os campos.')).toBeVisible();
    await expect(page.getByLabel('WhatsApp com DDD')).toBeFocused();
    await expect(page.getByLabel('WhatsApp com DDD')).toHaveAttribute('aria-invalid', 'true');
    await capturar(page, `erro-da-api-${largura}`);

    await page.getByLabel('WhatsApp com DDD').fill('');
    await page.getByLabel('WhatsApp com DDD').pressSequentially('11912345678');
    await page.getByRole('button', { name: 'Continuar' }).click();
    // O que estava na parte 2 continua lá.
    await expect(page.getByLabel('Objetivo (opcional)')).toHaveValue('Força.');
    await page.getByRole('button', { name: 'Enviar inscrição' }).click();
    await expect(page.getByRole('heading', { name: 'Inscrição enviada' })).toBeVisible();
    expect(envios(pedidos).map((p) => (p.corpo as { whatsapp: string }).whatsapp)).toEqual(['(11) 98765-4321', '(11) 91234-5678']);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`inscrição pública: Instagram opcional depois do contato, conferido no "Continuar" e com o erro da API no campo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let tentativas = 0;
    const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
      [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica() },
      [`POST /publico/inscricoes/${CODIGO}`]: (_p, route) => {
        tentativas += 1;
        if (tentativas === 1) {
          const { status, corpo } = erroApi(422, 'Confira os campos.', 'INSCRICAO_INVALIDA', [
            { field: 'instagram', message: 'Perfil do Instagram inválido.' },
          ]);
          return json(route, corpo, status);
        }
        return json(route, { mensagem: 'Recebemos sua inscrição.' }, 202);
      },
    });
    await page.goto(`/inscricao/${CODIGO}`);
    // Na parte 1, depois do WhatsApp e do e-mail, com a dica do formato.
    const campo = page.getByLabel('Instagram (opcional)');
    await expect(campo).toBeVisible();
    await expect(page.getByText('@usuario ou link do perfil.')).toBeVisible();
    await page.getByLabel('Nome').fill('Pessoa Fictícia');
    await page.getByLabel('WhatsApp com DDD').pressSequentially('11987654321');
    await campo.fill('tiktok.com/@pessoa');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('Use @usuario ou o link do perfil no Instagram.')).toBeVisible();
    await expect(campo).toBeFocused();

    // O link do perfil vale; a API recusa e o erro volta à parte 1, no campo.
    await campo.fill('https://www.instagram.com/pessoa.ficticia/');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Enviar inscrição' }).click();
    await expect(page.getByRole('heading', { name: 'Seu contato', level: 2 })).toBeVisible();
    await expect(page.getByText('Perfil do Instagram inválido.')).toBeVisible();
    await expect(campo).toBeFocused();
    await expect(campo).toHaveAttribute('aria-invalid', 'true');
    await capturar(page, `instagram-erro-${largura}`);

    // Em branco não é erro e vai nulo.
    await campo.fill('');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Enviar inscrição' }).click();
    await expect(page.getByRole('heading', { name: 'Inscrição enviada' })).toBeVisible();
    expect(envios(pedidos).map((p) => (p.corpo as { instagram: string | null }).instagram))
      .toEqual(['https://www.instagram.com/pessoa.ficticia/', null]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`inscrição pública: sem nada além do contato a página fica numa parte só (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
      [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica({ campos: ['EMAIL'], texto: 'Texto fictício.', textoVersao: 'versao-1' }) },
      [`POST /publico/inscricoes/${CODIGO}`]: { status: 202, corpo: { mensagem: 'Recebemos sua inscrição.' } },
    });
    await page.goto(`/inscricao/${CODIGO}`);
    await expect(page.getByRole('list', { name: 'Parte 1 de 2', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Continuar' })).toHaveCount(0);
    await expect(page.getByText('Texto fictício.')).toBeVisible();
    // Instagram fora de `campos` (04/12): o campo some e o envio leva nulo.
    await expect(page.getByLabel('Instagram (opcional)')).toHaveCount(0);
    await page.getByLabel('Nome').fill('Pessoa Fictícia');
    await page.getByLabel('WhatsApp com DDD').pressSequentially('11987654321');
    await page.getByRole('checkbox', { name: 'Li e estou ciente' }).click();
    await page.getByRole('button', { name: 'Enviar inscrição' }).click();
    await expect(page.getByRole('heading', { name: 'Inscrição enviada' })).toBeVisible();
    expect(envios(pedidos)).toHaveLength(1);
    expect((envios(pedidos)[0].corpo as { instagram: string | null }).instagram).toBeNull();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`inscrição pública: com "emailObrigatorio" o e-mail perde o "(opcional)" e é cobrado no "Continuar" (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
      [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica({ emailObrigatorio: true }) },
      [`POST /publico/inscricoes/${CODIGO}`]: { status: 202, corpo: { mensagem: 'Recebemos sua inscrição.' } },
    });
    await page.goto(`/inscricao/${CODIGO}`);
    await expect(page.getByLabel('E-mail (opcional)')).toHaveCount(0);
    const email = page.getByLabel('E-mail', { exact: true });
    await expect(email).toBeVisible();
    await expect(page.getByText('Se você virar aluno, entra no app com este e-mail e um código, sem criar senha.')).toBeVisible();
    await page.getByLabel('Nome').fill('Pessoa Fictícia');
    await page.getByLabel('WhatsApp com DDD').pressSequentially('11987654321');
    await page.getByRole('button', { name: 'Continuar' }).click();
    // Fica na parte 1, com o foco no e-mail.
    await expect(page.getByRole('heading', { name: 'Seu contato', level: 2 })).toBeVisible();
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(email).toBeFocused();
    await email.fill('pessoa@exemplo.test');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('heading', { name: 'Sobre você', level: 2 })).toBeVisible();
    expect(envios(pedidos)).toHaveLength(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('inscrição pública: tema escuro nas duas partes (390 e 1440 px)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await simularApi(page, {
    [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica({ texto: 'Usamos seus dados só para falar com você.', textoVersao: 'versao-1' }) },
  });
  for (const largura of [390, 1440]) {
    await page.setViewportSize({ width: largura, height: 900 });
    await page.goto(`/inscricao/${CODIGO}`);
    // A tela guarda o que foi digitado no sessionStorage e repõe ao recarregar: sem limpar, a 2ª largura abriria na parte 2.
    // Só com a tela montada: limpar antes disso deixava a página gravar de novo o contato que já tinha lido.
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
    await page.evaluate(() => window.sessionStorage.clear());
    await page.reload();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('Informe seu nome.')).toBeVisible();
    await capturar(page, `escuro-parte1-erros-${largura}`);
    await irParaASegundaParte(page);
    await capturar(page, `escuro-parte2-${largura}`);
  }
});

test('inscrição pública: origens do time, "Tô só de passagem" e o texto do link com negrito', async ({ page }) => {
  const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
    [`GET /publico/inscricoes/${CODIGO}`]: {
      corpo: paginaPublica({ texto: 'Primeiro parágrafo.\n\n**Obs: não preencha se não for entrar agora.**', textoVersao: 'versao-2' }),
    },
    [`POST /publico/inscricoes/${CODIGO}`]: { status: 202, corpo: { mensagem: 'Recebemos sua inscrição. A equipe vai falar com você.' } },
  });
  await page.goto(`/inscricao/${CODIGO}`);
  await irParaASegundaParte(page);
  // Os asteriscos somem e o trecho fica em negrito.
  await expect(page.getByText('**', { exact: false })).toHaveCount(0);
  await expect(page.getByText('Obs: não preencha se não for entrar agora.', { exact: true })).toHaveCSS('font-family', /Geist_700Bold/);

  // As quatro origens novas e a previsão nova estão entre as opções (as antigas continuam).
  for (const rotulo of ['Indicação', 'Instagram', 'Google', 'YouTube', 'TikTok', 'Influenciador(a) ou atleta do time', 'Aluno do time', 'Outra']) {
    await expect(page.getByLabel(rotulo, { exact: true })).toHaveCount(1);
  }
  for (const rotulo of ['Agora', 'Este mês', 'Próximo mês', 'Tô só de passagem', 'Ainda não sei']) {
    await expect(page.getByLabel(rotulo, { exact: true }).first()).toBeVisible();
  }

  await page.getByLabel('Tô só de passagem', { exact: true }).click();
  await page.getByLabel('TikTok', { exact: true }).click();
  await page.getByRole('checkbox', { name: 'Li e estou ciente' }).click();
  await page.getByRole('button', { name: 'Enviar inscrição' }).click();

  await expect(page.getByRole('heading', { name: 'Inscrição enviada' })).toBeVisible();
  const envio = pedidos.find((p) => p.metodo === 'POST' && p.caminho.startsWith('/publico/inscricoes/'));
  expect(envio?.corpo).toMatchObject({ previsaoInicio: 'SO_DE_PASSAGEM', origem: 'TIKTOK', textoVersao: 'versao-2' });
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('inscrição pública: a escolha mostra o erro que a API apontou', async ({ page }) => {
  await simularApi(page, {
    [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica() },
    [`POST /publico/inscricoes/${CODIGO}`]: erroApi(422, 'Confira os campos.', 'INSCRICAO_INVALIDA', [
      { field: 'interesse', message: 'Escolha o que você procura.' },
    ]),
  });
  await page.goto(`/inscricao/${CODIGO}`);
  await irParaASegundaParte(page);
  await page.getByRole('button', { name: 'Enviar inscrição' }).click();
  // O campo é da parte 2: a página fica nela.
  await expect(page.getByText('Escolha o que você procura.')).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'O que você procura? (opcional)' }).getByRole('radio').first()).toBeFocused();
});

test('inscrição pública: limite de envios (429) mostra o texto do formulário, não o do login', async ({ page }) => {
  await simularApi(page, {
    [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica() },
    [`POST /publico/inscricoes/${CODIGO}`]: erroApi(429, 'Muitas tentativas de acesso. Aguarde e tente novamente.', 'LOGIN_LIMITADO'),
  });
  await page.goto(`/inscricao/${CODIGO}`);
  await irParaASegundaParte(page);
  await page.getByRole('button', { name: 'Enviar inscrição' }).click();
  await expect(page.getByText('Recebemos muitos envios agora. Tente de novo mais tarde.')).toBeVisible();
  await expect(page.getByText(/tentativas de acesso/)).toHaveCount(0);
});

test('inscrição pública: link desligado ou inexistente mostra o erro, sem formulário', async ({ page }) => {
  await simularApi(page, {
    [`GET /publico/inscricoes/${CODIGO}`]: { status: 404, corpo: { status: 404, message: 'Link de inscrição não encontrado.', codigo: 'NAO_ENCONTRADO' } },
  });
  await page.goto(`/inscricao/${CODIGO}`);
  await expect(page.getByText('Link de inscrição não encontrado.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar inscrição' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Continuar' })).toHaveCount(0);
});

const INSCRICAO_ID = 'i0000000-0000-4000-8000-000000000001';
const ALUNO_NOVO = 'a0000000-0000-4000-8000-000000000099';

const resumo: InscricaoResumo = resumoFalso(1, {
  id: INSCRICAO_ID,
  nome: 'Pessoa Interessada',
  objetivo: 'Hipertrofia',
  email: 'interessada@exemplo.test',
  pagamento: 'CONFIRMADO_MANUAL',
  responsavelId: TREINADOR.id,
  responsavelNome: TREINADOR.nome,
  versao: 3,
  duplicidade: { alunoExistente: false, alunoId: null, outrasInscricoesAbertas: 1, outrasInscricoesAnteriores: 0 },
});

const detalhe: InscricaoDetalhe = detalheFalso(resumo, {
  cienciaEm: '2026-10-18T13:00:00Z',
  cienciaTexto: 'Texto da consultoria.',
});

const Q_GERAL = 'q0000000-0000-4000-8000-000000000001';
const Q_ESPORTIVA = 'q0000000-0000-4000-8000-000000000002';

/** Resposta da aprovação: acesso liberado pelo e-mail da inscrição; a anamnese, só se pedida. */
function aprovacao(anamnese: boolean): AprovacaoResponse {
  return {
    inscricaoId: INSCRICAO_ID, alunoId: ALUNO_NOVO, whatsapp: resumo.whatsapp, emailDeAcesso: 'interessada@exemplo.test', acessoLiberado: true,
    emailEmUso: false, contratacaoId: null, anamneseId: anamnese ? 'n0000000-0000-4000-8000-000000000001' : null,
    anamneseLink: anamnese ? 'https://consultoria.exemplo.test/anamnese#codigo=link-ficticio' : null, conviteContingencia: false,
  };
}

/**
 * Folha "Aprovar aluno" aberta, com duas anamneses publicadas (a geral é a padrão). Sessão sem o Financeiro: os modos são
 * "Cobrar depois" (sem plano, só aceita) e "Sem cobrança"; a lista de planos nem é buscada.
 */
async function abrirAprovacao(page: Page, extras: RespostasApi = {}) {
  const pagina: PaginaInscricoes = { itens: [resumo], total: 1 };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...rotasDaTela({ 'GET /inscricoes/contagens': { corpo: contagensFalsas({ NOVA: 1 }) } }),
    'GET /inscricoes': (p, route) => json(route, p.busca.get('situacao') === 'ABERTAS' ? pagina : { itens: [], total: 0 }),
    [`GET /inscricoes/${INSCRICAO_ID}`]: { corpo: detalhe },
    'GET /questionarios/opcoes': (p, route) => json(route, p.busca.get('finalidade') === 'ANAMNESE'
      ? [{ id: Q_ESPORTIVA, nome: 'Anamnese esportiva', padrao: false }, { id: Q_GERAL, nome: 'Anamnese geral', padrao: true }]
      : []),
    [`POST /inscricoes/${INSCRICAO_ID}/aprovar`]: (p, route) =>
      json(route, aprovacao(!!(p.corpo as { anamneseQuestionarioId: string | null }).anamneseQuestionarioId)),
    // As boas-vindas do "Aluno aprovado" usam o layout padrão de fábrica.
    'GET /layouts/ativos': { corpo: [layoutPadraoDaFabrica('BOAS_VINDAS_ACESSO')] },
    ...extras,
  });
  await page.goto('/treinador/interessados');
  await expect(page.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();
  await expect(page.getByText('Pessoa Interessada')).toBeVisible();
  await expect(page.getByText('Possível duplicidade')).toBeVisible();
  await page.getByRole('button', { name: 'Abrir inscrição de Pessoa Interessada' }).click();
  await page.getByRole('tab', { name: 'Inscrição' }).click();
  await expect(page.getByText('O que a pessoa escreveu')).toBeVisible();
  // Os botões antigos saíram: só "Aprovar aluno" cadastra.
  await expect(page.getByRole('button', { name: 'Aceitar', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Confirmar pagamento', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Aprovar aluno' });
  await expect(folha.getByText('Ao aprovar')).toBeVisible();
  expect(api.pedidos.some((p) => p.caminho.endsWith('/aprovar'))).toBe(false);
  expect(api.pedidos.some((p) => p.caminho.startsWith('/financeiro'))).toBe(false);
  return { ...api, folha };
}

const aprovacoes = (pedidos: { metodo: string; caminho: string; corpo?: unknown }[]) =>
  pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/aprovar'));

for (const largura of [390, 1280]) {
  test(`Interessados: Aprovar aluno manda a anamnese padrão e mostra a mensagem de boas-vindas com o link (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, naoTratadas, errosDaPagina, folha } = await abrirAprovacao(page);
    // E-mail da inscrição só de leitura; a padrão publicada já vem marcada; sem Financeiro, "Cobrar depois" já escolhido.
    await expect(folha.getByLabel('E-mail de acesso: interessada@exemplo.test')).toBeVisible();
    await expect(folha.getByRole('radio', { name: 'Anamnese geral (padrão)' })).toHaveAttribute('aria-checked', 'true');
    await expect(folha.getByRole('radio', { name: 'Não enviar agora' })).toHaveAttribute('aria-checked', 'false');
    await expect(folha.getByRole('radio', { name: /Cobrar depois/ })).toHaveAttribute('aria-checked', 'true');
    await expect(folha.getByRole('radio', { name: /Pagamento confirmado/ })).toHaveCount(0);
    await expect(folha.getByText('Envia a anamnese com um link para o aluno responder, sem precisar entrar no app.', { exact: false })).toBeVisible();
    await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();

    const feito = page.getByRole('dialog', { name: 'Aluno aprovado' });
    await expect(feito.getByText('Pessoa Interessada agora é aluno da consultoria.')).toBeVisible();
    await expect(feito.getByText('Acesso liberado')).toBeVisible();
    await expect(feito.getByText('https://consultoria.exemplo.test/anamnese#codigo=link-ficticio', { exact: false })).toBeVisible();
    await expect(feito.getByRole('button', { name: 'Enviar boas-vindas no WhatsApp' })).toBeEnabled();
    await expect(feito.getByRole('button', { name: 'Copiar mensagem' })).toBeVisible();
    expect(aprovacoes(pedidos)).toHaveLength(1);
    expect(aprovacoes(pedidos)[0].corpo).toEqual({ versao: 3, email: null, modoFinanceiro: 'COBRAR_DEPOIS', anamneseQuestionarioId: Q_GERAL });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Interessados: "Não enviar agora" e "Sem cobrança" aprovam sem anamnese e sem plano (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    // A cortesia só existe sem pagamento confirmado (a API recusa com 409 PAGAMENTO_JA_CONFIRMADO).
    const { pedidos, naoTratadas, errosDaPagina, folha } = await abrirAprovacao(page, {
      [`GET /inscricoes/${INSCRICAO_ID}`]: { corpo: { ...detalhe, pagamento: 'NAO_CONTROLADO' } },
    });
    await folha.getByRole('radio', { name: 'Não enviar agora', exact: true }).click();
    await expect(folha.getByRole('radio', { name: 'Não enviar agora' })).toHaveAttribute('aria-checked', 'true');
    await folha.getByRole('radio', { name: /Sem cobrança/ }).click();
    await expect(folha.getByText('Aceita como cortesia, sem plano nem cobrança.', { exact: false })).toBeVisible();
    await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();

    const feito = page.getByRole('dialog', { name: 'Aluno aprovado' });
    await expect(feito.getByText('Pessoa Interessada agora é aluno da consultoria.')).toBeVisible();
    // A mensagem já montada (fora do "Carregando a mensagem…"): senão o "nada de anamnese" abaixo passaria antes da hora.
    await expect(feito.getByText('Seu acesso ao app', { exact: false })).toBeVisible();
    await expect(feito.getByText(/Anamnese enviada|responda a anamnese/)).toHaveCount(0);
    expect(aprovacoes(pedidos)[0].corpo).toEqual({ versao: 3, email: null, modoFinanceiro: 'CORTESIA', anamneseQuestionarioId: null });
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Interessados: com muitas anamneses todas cabem na folha e a escolhida vai no corpo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const muitas = Array.from({ length: 8 }, (_, i) => ({ id: `q0000000-0000-4000-8000-0000000001${i}0`, nome: `Anamnese ${i + 1}`, padrao: i === 0 }));
    const { pedidos, naoTratadas, errosDaPagina, folha } = await abrirAprovacao(page, { 'GET /questionarios/opcoes': { corpo: muitas } });
    await expect(folha.getByRole('radio', { name: 'Anamnese 1 (padrão)', exact: true })).toHaveAttribute('aria-checked', 'true');
    await folha.getByRole('radio', { name: 'Anamnese 5', exact: true }).click();
    await expect(folha.getByRole('radio', { name: 'Anamnese 5', exact: true })).toHaveAttribute('aria-checked', 'true');
    await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Aluno aprovado' })).toBeVisible();
    expect((aprovacoes(pedidos)[0].corpo as { anamneseQuestionarioId: string }).anamneseQuestionarioId).toBe(muitas[4].id);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Interessados: o Instagram aparece no contato, com "Abrir Instagram", e a aprovação diz que ele vai para o aluno (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina, folha } = await abrirAprovacao(page, {
      [`GET /inscricoes/${INSCRICAO_ID}`]: { corpo: { ...detalhe, instagram: 'pessoa.interessada' } },
    });
    await expect(folha.getByText('Cadastra Pessoa Interessada como aluno, com o WhatsApp e o Instagram da inscrição.', { exact: false })).toBeVisible();
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    await page.getByRole('tab', { name: 'Atendimento', exact: true }).click();
    await expect(page.getByLabel('Instagram: @pessoa.interessada')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abrir Instagram' })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Interessados: sem Instagram o contato mostra "—", sem botão, e a aprovação não o cita (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina, folha } = await abrirAprovacao(page);
    await expect(folha.getByText('Cadastra Pessoa Interessada como aluno, com o WhatsApp da inscrição.', { exact: false })).toBeVisible();
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    await page.getByRole('tab', { name: 'Atendimento', exact: true }).click();
    await expect(page.getByLabel('Instagram: —')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abrir Instagram' })).toHaveCount(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Interessados: anamnese indisponível na aprovação avisa, recarrega as opções e a folha continua aberta (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let tentativas = 0;
    let buscasDeOpcoes = 0;
    const { pedidos, naoTratadas, errosDaPagina, folha } = await abrirAprovacao(page, {
      'GET /questionarios/opcoes': (_p, route) => {
        buscasDeOpcoes += 1;
        // Na segunda busca a esportiva (a escolhida) já não está publicada.
        return json(route, buscasDeOpcoes === 1
          ? [{ id: Q_ESPORTIVA, nome: 'Anamnese esportiva', padrao: false }, { id: Q_GERAL, nome: 'Anamnese geral', padrao: true }]
          : [{ id: Q_GERAL, nome: 'Anamnese geral', padrao: true }]);
      },
      [`POST /inscricoes/${INSCRICAO_ID}/aprovar`]: (_p, route) => {
        tentativas += 1;
        if (tentativas === 1) {
          const { status, corpo } = erroApi(409, 'Essa anamnese não está disponível.', 'QUESTIONARIO_INDISPONIVEL');
          return json(route, corpo, status);
        }
        return json(route, aprovacao(true));
      },
    });
    await folha.getByRole('radio', { name: 'Anamnese esportiva', exact: true }).click();
    await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();

    await expect(page.getByText('Essa anamnese não está mais disponível. Escolha outra.')).toBeVisible();
    await expect(folha.getByRole('radio', { name: 'Anamnese esportiva', exact: true })).toHaveCount(0);
    await expect(folha.getByRole('radio', { name: 'Anamnese geral (padrão)', exact: true })).toHaveAttribute('aria-checked', 'true');
    await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();

    await expect(page.getByRole('dialog', { name: 'Aluno aprovado' })).toBeVisible();
    expect(aprovacoes(pedidos).map((p) => (p.corpo as { anamneseQuestionarioId: string | null }).anamneseQuestionarioId)).toEqual([Q_ESPORTIVA, Q_GERAL]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
