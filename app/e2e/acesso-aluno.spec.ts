import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe } from '../src/api/tipos';
import { CLARO } from '../src/tema/tokens';
import { ALUNO, erroApi, json, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { historicoAssentado } from './historico';
import { caixaParada } from './layoutEstavel';

const rgbCss = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
/** O "●" do selo (6 x 6 px, só desenho) dentro do elemento: cor do ponto, do texto ao lado e do fundo da pílula. */
const pontosDoSelo = (el: Locator) => el.locator('[aria-hidden="true"]').evaluateAll((els) => els
  .filter((e) => (e as HTMLElement).offsetWidth === 6 && (e as HTMLElement).offsetHeight === 6)
  .map((e) => ({ ponto: getComputedStyle(e).backgroundColor, texto: getComputedStyle(e.nextElementSibling!).color, pilula: getComputedStyle(e.parentElement!).backgroundColor })));

/** Cartão "Acesso ao app": o treinador define e-mail e senha provisória. Só dados fictícios. */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const EMAIL_LOGIN = 'login-do-aluno@exemplo.test';

const SEM_CONTA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, ativo: true, temAcesso: false, conviteExpiraEm: null,
  versao: 1, diasAtualizacao: null, anonimizado: false, emailDeAcesso: null, aguardandoPrimeiroAcesso: false,
};
const COM_CONTA: AlunoDetalhe = { ...SEM_CONTA, temAcesso: true, emailDeAcesso: ALUNO.email };

const ROTAS_DA_FICHA = { 'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } } };
/** O acesso tem bloco próprio na aba Ficha do aluno, logo depois de Dados do aluno. */
const acessoDoAluno = (page: Page) => page.getByLabel('Acesso ao app', { exact: true });
/** A linha da lista de dados do cartão pelo rótulo: confere em qual linha cada ação está (05/12). */
const linhaDe = (acesso: Locator, rotulo: string) => acesso.getByRole('listitem').filter({ has: acesso.page().getByText(rotulo, { exact: true }) });

// 390 (uma coluna) e 1280 (duas): nas duas a rolagem chega ao bloco e o endereço fica limpo.
// Na estreita o `?secao=acesso` já ficou preso uma vez (30/12).
for (const largura of [390, 1280]) {
  test(`${largura}px: Resumo de quem não entra no app: "Abrir acesso ao app" leva ao bloco do acesso, sem gerar convite nem senha`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 720 });
    const pasta = { id: 'f0000000-0000-4000-8000-0000000000a1', alunoId: ALUNO_ID, titulo: 'Pasta fictícia', inicio: null, fim: null, concluidaEm: null };
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...ROTAS_DA_FICHA,
      [`GET /alunos/${ALUNO_ID}`]: { corpo: SEM_CONTA },
      // Com pasta, o passo de cima ("crie a primeira pasta") não vale e sobra o do acesso.
      [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [pasta] },
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}`);
    await expect(page.getByText('O aluno ainda não entra no app. Abra o acesso e escolha como convidar.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Abrir acesso ao app', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Ficha do aluno', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(/[?&]aba=ficha/);
    await expect(page).not.toHaveURL(/secao=/);
    const acesso = acessoDoAluno(page);
    await expect(acesso).toBeInViewport();
    // ficha: acesso ao app (24/11): o convite na linha Convite e o e-mail e senha na linha Senha; nada foi enviado.
    await expect(acesso.getByLabel('Convite: —')).toBeVisible();
    await expect(acesso.getByRole('button', { name: 'Gerar convite' })).toBeVisible();
    await expect(acesso.getByRole('button', { name: 'Definir e-mail e senha' })).toBeVisible();
    expect(pedidos.filter((p) => p.metodo !== 'GET' && p.caminho !== '/auth/refresh')).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('aluno sem conta: define e-mail e senha gerada, mostra o e-mail em uso no campo e a senha uma vez', async ({ page }) => {
  let tentativas = 0;
  const { pedidos, errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: SEM_CONTA },
    [`PUT /alunos/${ALUNO_ID}/acesso`]: (p, route) => {
      tentativas++;
      if (tentativas === 1) return json(route, erroApi(409, 'Este e-mail já tem uma conta.', 'EMAIL_EM_USO').corpo, 409);
      const { email } = p.corpo as { email: string };
      return json(route, { ...SEM_CONTA, temAcesso: true, aguardandoPrimeiroAcesso: true, emailDeAcesso: email });
    },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  const acesso = acessoDoAluno(page);
  await expect(acesso.getByText('Sem acesso', { exact: true })).toBeVisible();
  await expect(acesso.getByRole('button', { name: 'Gerar convite' })).toBeVisible();
  await acesso.getByRole('button', { name: 'Definir e-mail e senha' }).click();

  // O e-mail começa com o do cadastro; senha curta não sai.
  const email = page.getByRole('textbox', { name: 'E-mail de acesso' });
  await expect(email).toHaveValue(ALUNO.email);
  await page.getByLabel('Senha provisória').fill('curta');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('A senha precisa ter pelo menos 8 caracteres.')).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);

  await page.getByRole('button', { name: 'Gerar senha' }).click();
  const senha = await page.getByLabel('Senha provisória').inputValue();
  expect(senha).toMatch(/^[a-km-zA-HJ-NP-Z2-9]{10}$/);
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  // 25/11: o 409 EMAIL_EM_USO vira o texto do app no campo (pelo código, não pelo texto da API).
  await expect(page.getByText('Este e-mail já é usado por outra conta.')).toBeVisible();

  await email.fill(EMAIL_LOGIN);
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Passe ao aluno o e-mail e esta senha. Ela não aparece de novo.')).toBeVisible();
  await expect(acesso.getByText(senha, { exact: true })).toBeVisible();
  // ficha: acesso ao app (24/11): o e-mail na linha "E-mail de acesso" e no destaque da senha; o "Usuário no app" saiu.
  await expect(acesso.getByText(EMAIL_LOGIN, { exact: true })).toHaveCount(2);
  await expect(acesso.getByLabel(`E-mail de acesso: ${EMAIL_LOGIN}`)).toBeVisible();
  await expect(acesso.getByText('Usuário no app')).toHaveCount(0);
  await expect(acesso.getByText('Aguardando primeiro acesso', { exact: true })).toBeVisible();
  await expect(acesso.getByLabel('Situação: Aguardando primeiro acesso')).toBeVisible();
  const envios = pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === `/alunos/${ALUNO_ID}/acesso`);
  expect(envios).toHaveLength(2);
  expect(envios[1].corpo).toEqual({ email: EMAIL_LOGIN, senha });
  // A senha fica só na tela, nunca no armazenamento do navegador.
  const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(guardado).not.toContain(senha);
  expect(errosDaPagina).toEqual([]);
});

test('aluno com conta: "Definir nova senha" fica na linha Senha (fora do ⋯) e confirma que as sessões serão encerradas', async ({ page }) => {
  const { pedidos, errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: COM_CONTA },
    [`PUT /alunos/${ALUNO_ID}/acesso`]: { corpo: { ...COM_CONTA, aguardandoPrimeiroAcesso: true } },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  const acesso = acessoDoAluno(page);
  // 04/12 (D5): conta liberada pelo e-mail é "Acesso liberado", com a forma de entrar na nota; o e-mail na própria linha, com o copiar.
  await expect(acesso.getByText('Acesso liberado', { exact: true })).toBeVisible();
  await expect(acesso.getByText('Entra digitando o e-mail e o código de 6 dígitos que chega nele.', { exact: true })).toBeVisible();
  await expect(acesso.getByLabel(`E-mail de acesso: ${ALUNO.email}`)).toBeVisible();
  await expect(acesso.getByRole('button', { name: 'Copiar e-mail de acesso' })).toBeVisible();
  await expect(acesso.getByRole('button', { name: 'Gerar convite' })).toHaveCount(0);
  // 05/12: a senha volta para a linha Senha; o ⋯ "Ações do acesso" não a repete (nem o convite, de quem já tem senha).
  await acesso.getByRole('button', { name: 'Ações do acesso', exact: true }).click();
  const menu = page.getByRole('dialog', { name: 'Ações do acesso' });
  await expect(menu.getByRole('button', { name: /^Desativar acesso/ })).toBeVisible();
  await expect(menu.getByRole('button', { name: /^Definir .*senha/ })).toHaveCount(0);
  await expect(menu.getByRole('button', { name: /^Gerar link de convite/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await linhaDe(acesso, 'Senha').getByRole('button', { name: 'Definir nova senha', exact: true }).click();
  await page.getByLabel('Senha provisória').fill('provisoria-123');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();

  const dialogo = page.getByRole('alertdialog', { name: 'Definir nova senha?' });
  await expect(dialogo.getByText('As sessões abertas do aluno serão encerradas e ele vai precisar da senha nova.')).toBeVisible();
  // O véu atrás do painel é o `VEU` dos tokens (o mesmo da Folha), não uma cor fixa.
  await expect(dialogo.locator('xpath=..')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.55)');
  expect(pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);
  await dialogo.getByRole('button', { name: 'Definir senha' }).click();
  await expect(acesso.getByText('provisoria-123', { exact: true })).toBeVisible();
  await expect(acesso.getByText('Aguardando primeiro acesso', { exact: true })).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(1);
  expect(errosDaPagina).toEqual([]);
});

test('cartão dos cuidados de saúde vazio segue o formato dos outros cartões da ficha', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: SEM_CONTA },
    [`GET /alunos/${ALUNO_ID}/cuidados`]: { corpo: [] },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  const cartaoDe = (nome: string) => page.getByRole('heading', { name: nome }).locator('xpath=ancestor::div[3]');
  const cuidados = cartaoDe('Cuidados de saúde');
  // ficha: os cuidados ficam embaixo das duas colunas (24/11), na largura delas somadas: começa onde o Contato começa e é mais largo.
  const peso = cartaoDe('Contato e endereço');
  // ficha do aluno: dados (23/11): sem a descrição fixa; a contagem só existe com cuidados.
  await expect(cuidados.getByText('Nenhum cuidado cadastrado')).toBeVisible();
  await expect(cuidados.getByRole('button', { name: 'Cadastrar' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Cuidados de saúde, (recolhido|expandido)/ })).toHaveCount(0);
  await expect(page.getByRole('progressbar', { name: 'Carregando cuidados de saúde' })).toHaveCount(0);
  const cuidadosBox = await caixaParada(cuidados);
  const pesoBox = await caixaParada(peso);
  expect(cuidadosBox && pesoBox).toBeTruthy();
  expect(Math.abs(cuidadosBox!.x - pesoBox!.x)).toBeLessThan(2);
  expect(cuidadosBox!.width).toBeGreaterThan(pesoBox!.width * 1.4);
  expect(errosDaPagina).toEqual([]);
});

test('aluno aguardando o primeiro acesso: "Definir nova senha" na linha Senha; inativo não mostra as ações', async ({ page }) => {
  let ficha: AlunoDetalhe = { ...COM_CONTA, aguardandoPrimeiroAcesso: true };
  await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: (_p, route) => json(route, ficha),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  const acesso = acessoDoAluno(page);
  await expect(acesso.getByText('Provisória: o aluno cria a dele no primeiro login.', { exact: true })).toBeVisible();
  await expect(acesso.getByLabel('Senha: provisória')).toBeVisible();
  await expect(acesso.getByLabel('Situação: Aguardando primeiro acesso')).toBeVisible();
  // 05/12: outra provisória sai pela linha Senha; o ⋯ não tem mais a senha, e o convite não serve a quem já tem uma.
  await expect(linhaDe(acesso, 'Senha').getByRole('button', { name: 'Definir nova senha', exact: true })).toBeVisible();
  await acesso.getByRole('button', { name: 'Ações do acesso', exact: true }).click();
  const menu = page.getByRole('dialog', { name: 'Ações do acesso' });
  await expect(menu.getByRole('button', { name: /^Desativar acesso/ })).toBeVisible();
  await expect(menu.getByRole('button', { name: /^Definir .*senha/ })).toHaveCount(0);
  await expect(menu.getByRole('button', { name: /^Gerar link de convite/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // O Esc fecha a folha pelo histórico (volta a entrada dela): recarregar antes de a volta chegar abortava o reload.
  await historicoAssentado(page);

  ficha = { ...SEM_CONTA, ativo: false };
  // Sem esperar o `load` (fontes e imagens): na bateria com 4 workers ele chegou a passar de 60 s; a ficha nova é esperada logo abaixo.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(acessoDoAluno(page).getByText('Sem acesso', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Definir e-mail e senha' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Definir nova senha' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Gerar convite' })).toHaveCount(0);
});

// revisão 24/11: aluno inativo com conta mostra a situação dele, não "Com acesso".
test('aluno inativo com conta: a situação é "Inativo" e não "Com acesso"', async ({ page }) => {
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...COM_CONTA, ativo: false } },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  const acesso = acessoDoAluno(page);
  await expect(acesso.getByLabel('Situação: Inativo', { exact: true })).toBeVisible();
  await expect(acesso.getByText('Inativo', { exact: true })).toBeVisible();
  await expect(acesso.getByText('Com acesso', { exact: true })).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

// ficha: acesso ao app (24/11): lista de dados com o cabeçalho só com o título, o último login relativo em Brasília e "—"
// para quem nunca entrou; sem conta, o convite e o e-mail e senha ficam nas linhas Convite e Senha.
for (const largura of [390, 1280]) {
  test(`${largura}px: acesso em lista: "Ontem, 18:38" com a data completa, "—" sem login e as ações nas linhas`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    await fixarHoje(page);
    const EMAIL_LONGO = 'aluno.ficticio.teste@exemplo.test';
    let ficha: AlunoDetalhe = { ...COM_CONTA, emailDeAcesso: EMAIL_LONGO, ultimoAcesso: { tipo: 'LOGIN', em: '2026-10-18T21:38:00Z' } };
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...ROTAS_DA_FICHA,
      [`GET /alunos/${ALUNO_ID}`]: (_p, route) => json(route, ficha),
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    const acesso = acessoDoAluno(page);
    await expect(acesso.getByLabel('Último login: Ontem, 18:38 (18/10/2026 às 18:38)', { exact: true })).toBeVisible();
    await expect(acesso.getByText('Ontem, ', { exact: false })).toBeVisible();
    // 05/12: o e-mail de acesso no texto das outras linhas (sem o 16 em negrito) e nunca partido no meio: o "@domínio" fica
    // numa linha só e, se o e-mail quebra (as ações ao lado deixam o valor estreito), ele começa na borda do valor.
    const linhaDoEmail = linhaDe(acesso, 'E-mail de acesso');
    const valorDoEmail = linhaDoEmail.getByText(EMAIL_LONGO, { exact: true });
    const pontos = acesso.getByText('••••••', { exact: true });
    const fonte = (l: Locator) => l.evaluate((e) => [getComputedStyle(e).fontSize, getComputedStyle(e).fontWeight, getComputedStyle(e).fontFamily]);
    expect(await fonte(valorDoEmail)).toEqual(await fonte(pontos));
    const [d, v, umaLinha] = await Promise.all([linhaDoEmail.getByText('@exemplo.test', { exact: true }), valorDoEmail, pontos].map(async (l) => (await caixaParada(l))!));
    expect(d.height).toBeLessThanOrEqual(umaLinha.height + 1);
    if (v.height > umaLinha.height + 1) expect(Math.abs(d.x - v.x)).toBeLessThanOrEqual(1);
    if (largura === 390) expect(v.height).toBeGreaterThan(umaLinha.height + 1);
    // 05/12: "Definir nova senha" na linha Senha; a Situação só com o selo e a nota; "Enviar acesso no WhatsApp" (sem
    // telefone, desabilitado) e "Copiar mensagem" no rodapé do cartão, fora das linhas. Desde 11/12 (pedido do rodapé, item 1)
    // o motivo saiu de baixo do botão: a dica com "cadastrar telefone" fica à esquerda ou em cima (`acesso-ao-app-rodape.spec.ts`).
    await expect(acesso.getByLabel('Senha: definida', { exact: true })).toBeVisible();
    const linhaDaSenha = linhaDe(acesso, 'Senha');
    await expect(linhaDaSenha.getByRole('button', { name: 'Definir nova senha', exact: true })).toBeVisible();
    await expect(linhaDe(acesso, 'Situação').getByRole('button')).toHaveCount(0);
    const whatsapp = acesso.getByRole('button', { name: 'Enviar acesso no WhatsApp' });
    const copiarMensagem = acesso.getByRole('button', { name: 'Copiar mensagem de acesso' });
    await expect(whatsapp).toBeDisabled();
    await expect(acesso.getByText('Sem telefone cadastrado: copie a mensagem ou cadastrar telefone.', { exact: true })).toBeVisible();
    await expect(copiarMensagem).toBeEnabled();
    await expect(acesso.getByRole('listitem').getByRole('button', { name: /WhatsApp|Copiar mensagem/ })).toHaveCount(0);
    const [w, c, s] = await Promise.all([whatsapp, copiarMensagem, linhaDaSenha].map(async (l) => (await caixaParada(l))!));
    // Abaixo da última linha (Senha), com o alvo de 44.
    for (const b of [w, c]) {
      expect(b.y).toBeGreaterThanOrEqual(s.y + s.height);
      expect(b.height).toBeGreaterThanOrEqual(44);
    }
    // 11/12 (pedido do rodapé, itens 1 e 5): sempre lado a lado, na mesma altura, o WhatsApp na ponta direita; no cartão
    // estreito (celular, e a coluna da ficha em 1280) os dois ocupam a largura, embaixo da dica.
    expect(Math.abs(w.y - c.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(w.height - c.height)).toBeLessThanOrEqual(1);
    expect(c.x + c.width).toBeLessThanOrEqual(w.x);

    ficha = { ...SEM_CONTA, conviteExpiraEm: '2026-10-25T15:00:00Z' };
    await page.reload();
    await expect(acesso.getByLabel('Situação: Sem acesso', { exact: true })).toBeVisible();
    // Nunca teve acesso: "Sem acesso" neutro sem o "●" (o desativado tem; só o ponto separa os dois).
    expect(await pontosDoSelo(acesso.getByLabel('Situação: Sem acesso', { exact: true }))).toEqual([]);
    await expect(acesso.getByLabel('Último login: —', { exact: true })).toBeVisible();
    await expect(acesso.getByLabel('E-mail de acesso: —', { exact: true })).toBeVisible();
    await expect(acesso.getByLabel('Convite: Válido até 25/10/2026 12:00', { exact: true })).toBeVisible();
    await expect(acesso.getByRole('button', { name: 'Gerar outro convite' })).toBeVisible();
    await expect(acesso.getByRole('button', { name: 'Definir e-mail e senha' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}

// Acesso ao app (25/11, D3 de `docs/planos/ajustes-da-tarde-25-11.md`): alterar e-mail, desativar e reativar.
const EMAIL_NOVO = 'novo-login@exemplo.test';

for (const largura of [390, 1280]) {
  test(`${largura}px: "Alterar e-mail" confere formato, igualdade e o atual; o 409 fica no campo e o sucesso troca a linha`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    let tentativas = 0;
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...ROTAS_DA_FICHA,
      [`GET /alunos/${ALUNO_ID}`]: { corpo: COM_CONTA },
      [`PUT /alunos/${ALUNO_ID}/acesso/email`]: (p, route) => {
        tentativas++;
        if (tentativas === 1) return json(route, erroApi(409, 'Conflito.', 'EMAIL_EM_USO').corpo, 409);
        return json(route, { aluno: { ...COM_CONTA, emailDeAcesso: (p.corpo as { email: string }).email }, emailEnviado: true });
      },
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    const acesso = acessoDoAluno(page);
    await acesso.getByRole('button', { name: 'Alterar e-mail de acesso' }).click();
    const folha = page.getByRole('dialog', { name: 'Alterar e-mail de acesso' });
    await expect(folha.getByLabel(`E-mail atual: ${ALUNO.email}`)).toBeVisible();
    await expect(folha.getByText(/as sessões abertas do aluno são encerradas/)).toBeVisible();
    const novo = folha.getByRole('textbox', { name: 'Novo e-mail', exact: true });
    const confirmacao = folha.getByRole('textbox', { name: 'Confirme o novo e-mail' });
    const alterar = folha.getByRole('button', { name: 'Alterar e-mail', exact: true });

    await alterar.click();
    await expect(folha.getByText('Informe o novo e-mail.')).toBeVisible();
    await expect(folha.getByText('Repita o novo e-mail.')).toBeVisible();
    await expect(novo).toBeFocused();
    await novo.fill('sem-arroba');
    await novo.blur();
    await expect(folha.getByText('Informe um e-mail válido, como nome@exemplo.com.')).toBeVisible();
    await novo.fill(ALUNO.email.toUpperCase());
    await confirmacao.fill(ALUNO.email);
    await alterar.click();
    await expect(folha.getByText('Este já é o e-mail de acesso do aluno. Informe outro.')).toBeVisible();
    await novo.fill(EMAIL_NOVO);
    await confirmacao.fill('outro@exemplo.test');
    await alterar.click();
    await expect(folha.getByText('Os dois e-mails não são iguais.')).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);

    await confirmacao.fill(EMAIL_NOVO);
    await alterar.click();
    await expect(folha.getByText('Este e-mail já é usado por outra conta.')).toBeVisible();
    await alterar.click();
    await expect(folha).toHaveCount(0);
    await expect(acesso.getByLabel(`E-mail de acesso: ${EMAIL_NOVO}`)).toBeVisible();
    await expect(page.getByText('E-mail de acesso alterado. As sessões do aluno foram encerradas. Avisamos o aluno no e-mail novo.')).toBeVisible();
    const envios = pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === `/alunos/${ALUNO_ID}/acesso/email`);
    expect(envios.map((p) => p.corpo)).toEqual([{ email: EMAIL_NOVO }, { email: EMAIL_NOVO }]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}

test('"Alterar e-mail" com o envio de e-mails desligado diz para avisar o aluno', async ({ page }) => {
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: COM_CONTA },
    [`PUT /alunos/${ALUNO_ID}/acesso/email`]: (p, route) => json(route, { aluno: { ...COM_CONTA, emailDeAcesso: (p.corpo as { email: string }).email }, emailEnviado: false }),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  const acesso = acessoDoAluno(page);
  await acesso.getByRole('button', { name: 'Alterar e-mail de acesso' }).click();
  const folha = page.getByRole('dialog', { name: 'Alterar e-mail de acesso' });
  await folha.getByRole('textbox', { name: 'Novo e-mail', exact: true }).fill(EMAIL_NOVO);
  await folha.getByRole('textbox', { name: 'Confirme o novo e-mail' }).fill(EMAIL_NOVO);
  await folha.getByRole('button', { name: 'Alterar e-mail', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(acesso.getByLabel(`E-mail de acesso: ${EMAIL_NOVO}`)).toBeVisible();
  await expect(page.getByText('E-mail de acesso alterado. As sessões do aluno foram encerradas. O envio de e-mails está desligado; avise o aluno.')).toBeVisible();
  await expect(page.getByText(/Avisamos o aluno/)).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('"Desativar acesso" no ⋯ "Ações do acesso" pede confirmação; desativado mostra a data e só "Reativar acesso", que volta ao normal', async ({ page }) => {
  await fixarHoje(page);
  const DESATIVADO: AlunoDetalhe = { ...COM_CONTA, acessoDesativadoEm: '2026-10-17T15:00:00Z', acessoDesativadoMotivo: 'MANUAL' };
  const { pedidos, errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: COM_CONTA },
    [`POST /alunos/${ALUNO_ID}/acesso/desativar`]: { corpo: DESATIVADO },
    [`POST /alunos/${ALUNO_ID}/acesso/reativar`]: { corpo: COM_CONTA },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  const acesso = acessoDoAluno(page);
  const posts = () => pedidos.filter((p) => p.metodo === 'POST' && p.caminho.includes('/acesso/'));

  // 26/11: "Desativar acesso" saiu da Situação e foi para o ⋯ do cabeçalho do cartão (item de perigo, texto vermelho).
  const abrirDesativar = async () => {
    await acesso.getByRole('button', { name: 'Ações do acesso', exact: true }).click();
    const menu = page.getByRole('dialog', { name: 'Ações do acesso' });
    // Sem a permissão do Financeiro, o "Pausar acesso até quitar" nem aparece.
    await expect(menu.getByRole('button', { name: /^Pausar acesso até quitar/ })).toHaveCount(0);
    await menu.getByRole('button', { name: /^Desativar acesso/ }).click();
  };
  await expect(acesso.getByRole('button', { name: 'Desativar acesso' })).toHaveCount(0);
  // Cancelar não envia nada.
  await abrirDesativar();
  const dialogo = page.getByRole('alertdialog', { name: 'Desativar acesso ao app?' });
  await expect(dialogo.getByText(/Nada é apagado/)).toBeVisible();
  await dialogo.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialogo).toHaveCount(0);
  expect(posts()).toHaveLength(0);

  await abrirDesativar();
  await dialogo.getByRole('button', { name: 'Desativar acesso' }).click();
  const situacao = acesso.getByLabel('Situação: Acesso desativado', { exact: true });
  await expect(situacao).toBeVisible();
  // 26/11: o selo do desativado é "Acesso desativado" neutro (texto secundário, sem pílula; âmbar é o pausado) com o "●" na
  // mesma cor; o "Sem acesso" de quem nunca teve conta não tem o ponto (caso de cima). Tema claro, o padrão sem preferência.
  const suave = rgbCss(CLARO.textoSuave);
  // O mouse fica onde a confirmação estava, agora em cima do selo: o `Badge` ganha fundo ao passar o mouse e o devolve com uma
  // transição de cor, que mascararia a medida: tira o mouse e espera ela terminar.
  await page.mouse.move(0, 0);
  await expect.poll(() => pontosDoSelo(situacao)).toEqual([{ ponto: suave, texto: suave, pilula: 'rgba(0, 0, 0, 0)' }]);
  // A data vai na nota (o selo tem as mesmas palavras do cabeçalho e da lista).
  await expect(acesso.getByText('Desativado em 17/10. O aluno não entra até ser reativado. Nada foi apagado.', { exact: true })).toBeVisible();
  await expect(page.getByText('Acesso desativado', { exact: true })).toHaveCount(2);
  await expect(acesso.getByRole('button', { name: 'Definir nova senha' })).toHaveCount(0);
  await expect(linhaDe(acesso, 'Senha').getByRole('button')).toHaveCount(0);
  await expect(acesso.getByRole('button', { name: 'Alterar e-mail de acesso' })).toHaveCount(0);
  // Desativado, o ⋯ não tem o que oferecer e some.
  await expect(acesso.getByRole('button', { name: 'Ações do acesso', exact: true })).toHaveCount(0);
  // O e-mail continua à vista e copiável.
  await expect(acesso.getByRole('button', { name: 'Copiar e-mail de acesso' })).toBeVisible();
  expect(posts().map((p) => [p.caminho, p.corpo])).toEqual([[`/alunos/${ALUNO_ID}/acesso/desativar`, { motivo: 'MANUAL' }]]);

  await acesso.getByRole('button', { name: 'Reativar acesso' }).click();
  await expect(acesso.getByLabel('Situação: Acesso liberado', { exact: true })).toBeVisible();
  await expect(acesso.getByRole('button', { name: 'Ações do acesso', exact: true })).toBeVisible();
  await expect(page.getByText('Acesso reativado.')).toBeVisible();
  // O MANUAL sai pela rota da equipe (ALUNO_CONVITE), nunca pela do Financeiro.
  expect(posts().map((p) => p.caminho)).toEqual([`/alunos/${ALUNO_ID}/acesso/desativar`, `/alunos/${ALUNO_ID}/acesso/reativar`]);
  expect(errosDaPagina).toEqual([]);
});

test('acesso desativado de aluno inativo: "Inativo" sem a data e sem "Reativar acesso"; ativo de novo, o botão volta', async ({ page }) => {
  let ficha: AlunoDetalhe = { ...COM_CONTA, ativo: false, acessoDesativadoEm: '2026-10-17T15:00:00Z', acessoDesativadoMotivo: 'MANUAL' };
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: (_p, route) => json(route, ficha),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  const acesso = acessoDoAluno(page);
  await expect(acesso.getByLabel('Situação: Inativo', { exact: true })).toBeVisible();
  await expect(acesso.getByRole('button', { name: 'Reativar acesso' })).toHaveCount(0);
  ficha = { ...ficha, ativo: true };
  await page.reload();
  await expect(acesso.getByRole('button', { name: 'Reativar acesso' })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

// Acesso pelo e-mail (04/12, D5 de `docs/planos/onboarding-otp-anamnese-04-12.md`): conta liberada sem senha, envio do acesso
// pelo WhatsApp; desde 05/12 a senha provisória fica na linha Senha; desde 10/12 o convite, só sem senha, na linha Convite (fora do ⋯).
const TELEFONE = '(45) 99999-8888';
for (const largura of [390, 1280]) {
  test(`${largura}px: acesso liberado só por código: WhatsApp com a mensagem pronta, "Senha: não criada" com a provisória na linha e "Gerar convite" na linha Convite`, async ({ page, context }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    await context.route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>WhatsApp</title>' }));
    const SO_CODIGO: AlunoDetalhe = { ...COM_CONTA, telefone: TELEFONE, temSenhaDefinida: false };
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...ROTAS_DA_FICHA,
      [`GET /alunos/${ALUNO_ID}`]: { corpo: SO_CODIGO },
      [`POST /alunos/${ALUNO_ID}/convite`]: { corpo: { codigo: 'CODIGOFICT', link: 'https://exemplo.test/convite#codigo=CODIGOFICT', expiraEm: '2026-10-25T15:00:00Z' } },
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    const acesso = acessoDoAluno(page);
    await expect(acesso.getByLabel('Situação: Acesso liberado', { exact: true })).toBeVisible();
    await expect(acesso.getByText('Entra digitando o e-mail e o código de 6 dígitos que chega nele.', { exact: true })).toBeVisible();
    await expect(acesso.getByLabel('Senha: não criada', { exact: true })).toBeVisible();
    // 10/12: ninguém criou senha (o treinador achava que o sistema tinha criado uma).
    await expect(acesso.getByText('Nenhuma senha foi criada. O aluno não precisa de senha para entrar.', { exact: true })).toBeVisible();
    await expect(linhaDe(acesso, 'Convite').getByRole('button', { name: 'Gerar convite', exact: true })).toBeVisible();
    await expect(acesso.getByText('••••••', { exact: true })).toHaveCount(0);
    await expect(linhaDe(acesso, 'Senha').getByRole('button', { name: 'Definir senha provisória', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath(`acesso-liberado-${largura}.png`), fullPage: true });

    // O WhatsApp abre fora do app com a mensagem do domínio (nome, consultoria, e-mail e as instruções do código, sem senha).
    const enviar = acesso.getByRole('button', { name: 'Enviar acesso no WhatsApp' });
    await expect(enviar).toBeEnabled();
    const [popup] = await Promise.all([page.waitForEvent('popup'), enviar.click()]);
    await popup.waitForLoadState();
    const url = new URL(popup.url());
    expect(url.origin + url.pathname).toBe('https://wa.me/5545999998888');
    const texto = url.searchParams.get('text') ?? '';
    expect(texto).toContain(ALUNO.email);
    expect(texto).toContain('código de 6 dígitos');
    expect(texto).not.toContain('senha que criou');
    await popup.close();

    // No ⋯ só o "Desativar acesso": nem a senha nem o convite (os dois estão nas linhas).
    await acesso.getByRole('button', { name: 'Ações do acesso', exact: true }).click();
    const menu = page.getByRole('dialog', { name: 'Ações do acesso' });
    await expect(menu.getByRole('button', { name: /^Desativar acesso/ })).toBeVisible();
    await expect(menu.getByRole('button', { name: /^Definir .*senha/ })).toHaveCount(0);
    await expect(menu.getByRole('button', { name: /convite/i })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    // "Gerar convite" na linha: o destaque com o código e o link, a validade na linha e "Gerar outro convite".
    await linhaDe(acesso, 'Convite').getByRole('button', { name: 'Gerar convite', exact: true }).click();
    await expect(acesso.getByText('CODIGOFICT', { exact: true })).toBeVisible();
    await expect(acesso.getByText('https://exemplo.test/convite#codigo=CODIGOFICT', { exact: true })).toBeVisible();
    await expect(linhaDe(acesso, 'Convite').getByRole('button', { name: 'Gerar outro convite', exact: true })).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/alunos/${ALUNO_ID}/convite`)).toHaveLength(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await acesso.screenshot({ path: test.info().outputPath(`acesso-liberado-convite-${largura}.png`) });
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`${largura}px: aluno que já criou senha: "Definir nova senha" na linha e nenhum convite (nem linha, nem no ⋯)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const COM_SENHA: AlunoDetalhe = { ...COM_CONTA, telefone: TELEFONE, temSenhaDefinida: true };
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...ROTAS_DA_FICHA,
      [`GET /alunos/${ALUNO_ID}`]: { corpo: COM_SENHA },
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    const acesso = acessoDoAluno(page);
    await expect(acesso.getByText('Entra com o código de 6 dígitos enviado ao e-mail ou com a senha que criou.', { exact: true })).toBeVisible();
    await expect(acesso.getByLabel('Senha: definida', { exact: true })).toBeVisible();
    await expect(linhaDe(acesso, 'Senha').getByRole('button', { name: 'Definir nova senha', exact: true })).toBeVisible();
    // O convite não serve a quem já criou senha: sem a linha Convite e sem item no ⋯ (some em vez de aparecer desabilitado).
    await expect(linhaDe(acesso, 'Convite')).toHaveCount(0);
    await expect(acesso.getByRole('button', { name: /convite/i })).toHaveCount(0);
    await expect(acesso.getByText('Nenhuma senha foi criada. O aluno não precisa de senha para entrar.', { exact: true })).toHaveCount(0);
    await acesso.getByRole('button', { name: 'Ações do acesso', exact: true }).click();
    const menu = page.getByRole('dialog', { name: 'Ações do acesso' });
    await expect(menu.getByRole('button', { name: /^Desativar acesso/ })).toBeVisible();
    await expect(menu.getByRole('button', { name: /convite/i })).toHaveCount(0);
    await expect(menu.getByRole('button', { name: /^Definir .*senha/ })).toHaveCount(0);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho !== '/auth/refresh')).toHaveLength(0);
    expect(errosDaPagina).toEqual([]);
  });
}

test('aluno sem e-mail e sem conta: a nota diz o caminho e "Cadastrar e-mail" abre a ficha editando', async ({ page }) => {
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...SEM_CONTA, email: null } },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  const acesso = acessoDoAluno(page);
  await expect(acesso.getByLabel('Situação: Sem acesso', { exact: true })).toBeVisible();
  await expect(acesso.getByText(/^Sem e-mail de acesso\. Informe o e-mail do aluno para liberar o acesso ao app\./)).toBeVisible();
  await expect(acesso.getByRole('button', { name: 'Gerar convite' })).toBeVisible();
  await acesso.getByRole('button', { name: 'Cadastrar e-mail do aluno' }).click();
  // A ficha abre a edição do cadastro (o mesmo `?editar=1` do lápis da lista) e tira o parâmetro do endereço.
  await expect(page.getByRole('textbox', { name: /^E-mail/ }).first()).toBeVisible();
  await expect(page).not.toHaveURL(/editar=1/);
  expect(errosDaPagina).toEqual([]);
});
