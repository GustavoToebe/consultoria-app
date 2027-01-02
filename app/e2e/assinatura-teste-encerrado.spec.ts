import { expect, test, type Page, type Route } from '@playwright/test';

import type { PlanoAssinavel } from '../src/api/assinatura';
import type { MinhaConta } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Teste de 7 dias encerrado (docs/integracao-central.md 4.1) e assinatura pela Minha conta, com a API simulada e só dados
 * fictícios: (a) o Administrador bloqueado vê a tela cheia sem menu, só chama `/eu` e `/minha-conta/**`, e chega a
 * Sua assinatura; (b) equipe e aluno veem a mensagem própria na entrada (login e sessão aberta derrubada, sem laço de renovação);
 * (c) assinar: caminho feliz com o Pix no app até o acesso voltar, e os erros (validação, documento pedido, Central fora,
 * sem conexão com a mesma chave, cobrança pendente, planos indisponíveis e lista vazia). Em 390 e 1280, claro e escuro.
 */

const ONLINE = process.env.EXPO_PUBLIC_CONTA_CONTRATAR_E_PAGAR_NO_APP === 'true';
const PASTA = process.env.CAPTURAS_ASSINATURA ?? 'test-results-capturas-assinatura';
const LARGURAS = [390, 1280] as const;
const TEMAS = ['CLARO', 'ESCURO'] as const;
const COBRANCA_ID = 'c0000000-0000-4000-8000-000000000701';
const MENSAGEM_EQUIPE = 'O período de teste desta consultoria terminou. Fale com o administrador da consultoria.';
const TITULO_DA_EQUIPE = 'O teste desta consultoria acabou';
const MENSAGEM_ALUNO = 'O acesso do seu treinador está suspenso. Fale com ele.';
/** Rotas que a API abre para o Administrador com o teste encerrado (mais as públicas que a web pede sozinha). */
const LIBERADAS = /^\/(eu|auth\/refresh|auth\/logout|minha-conta(\/.*)?|actuator\/health|publico\/configuracao)$/;

const PLANOS: PlanoAssinavel[] = [
  { codigo: 'ESSENCIAL', nome: 'Essencial', baseMensal: 79.9, baseAnual: 799, valorPorAluno: 0, limiteAlunos: 30, limiteEquipe: 1, funcionalidades: ['PDF'] },
  { codigo: 'PROFISSIONAL', nome: 'Profissional', baseMensal: 149.9, baseAnual: null, valorPorAluno: 2, limiteAlunos: null, limiteEquipe: 5,
    funcionalidades: ['PDF', 'MOBILIDADE', 'EQUIPE'] },
];

const RESUMO = { alunos: 8, equipe: 1, treinos: 14, dietas: 6 };
const TITULO_DO_FIM = 'Seu teste acabou. Tudo que você montou está guardado.';
/** Último dia do teste: 20/12. */
const PRAZO_ZERADO = { terminaEm: '2026-12-21T03:00:00Z', servidorEm: '2026-12-22T12:00:00Z' };

const ADMINISTRADOR = {
  perfil: { id: 'p-adm', nome: 'Administrador', acessoTotal: true }, permissoes: [...PERMISSOES_TREINADOR, 'CONTA_LER'], pagamentosHabilitados: true, overtrainingPayHabilitado: true,
};

async function definirTema(page: Page, tema: (typeof TEMAS)[number]) {
  await page.addInitScript(([id, t]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })); } catch { /* quadro sem armazenamento */ }
  }, [TREINADOR.id, tema] as const);
}

async function semRolagemHorizontal(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra).toBeLessThanOrEqual(0);
}

function contaEmTeste(cobrancas: MinhaConta['cobrancas'] = []): MinhaConta & { provedorAtivo: 'ASAAS' } {
  return {
    previa: false,
    provedorAtivo: 'ASAAS',
    cliente: { nome: 'Consultoria Fictícia', documento: '11222333000181', endereco: null, contatos: [] },
    contratacao: {
      planoNome: 'Teste grátis', valor: 0, periodicidade: 'MENSAL', diaVencimento: null, inicio: '2026-12-14', vigenteAte: '2026-12-20',
      situacaoComercial: 'TRIAL', nomeInstancia: 'consultoria-ficticia', adicionais: [],
    },
    cobrancas,
  };
}

/** Administrador com o teste encerrado: `/eu` com `bloqueio` enquanto `estado.bloqueado`; Minha conta 404 por padrão (sem contratação). */
async function abrirBloqueado(page: Page, extras: RespostasApi = {}, estado = { bloqueado: true }) {
  const base = await sessao(page, TREINADOR, { ...ADMINISTRADOR, prazoTeste: PRAZO_ZERADO, bloqueio: { motivo: 'TESTE_ENCERRADO', testeJaUsado: false } });
  const euBloqueado = (base['GET /eu'] as { corpo: Record<string, unknown> }).corpo;
  const euLivre = { ...euBloqueado };
  delete euLivre.bloqueio;
  const api = await simularApi(page, {
    ...base,
    'GET /eu': (_p, route) => json(route, estado.bloqueado ? euBloqueado : euLivre),
    'GET /minha-conta': erroApi(404, 'Os dados da conta ainda não estão disponíveis.', 'CONTA_NAO_ENCONTRADA'),
    'GET /minha-conta/consumo': erroApi(404, 'Os dados da conta ainda não estão disponíveis.', 'CONTA_NAO_ENCONTRADA'),
    'GET /minha-conta/planos': { corpo: PLANOS },
    'GET /minha-conta/resumo': { corpo: RESUMO },
    ...extras,
  });
  return api;
}

/** Os três planos, com o menor que comporta os 8 alunos já escolhido. */
async function conferirPlanos(page: Page) {
  for (const preco of ['R$ 59,90 por mês', 'R$ 79,90 por mês', 'R$ 189,90 por mês']) {
    await expect(page.getByText(preco, { exact: true })).toBeVisible();
  }
  await expect(page.getByRole('radio', { name: 'Starter' })).toBeChecked();
  await expect(page.getByText('Atende os seus 8 alunos')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Contratar Starter pelo WhatsApp' })).toBeVisible();
}

async function guardarAbertos(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __abertos: string[] }).__abertos = [];
    window.open = ((url?: string | URL) => { (window as unknown as { __abertos: string[] }).__abertos.push(String(url)); return null; }) as typeof window.open;
  });
}

/** O texto da mensagem do último WhatsApp aberto, com o espaço do "R$" normalizado. */
async function mensagemAberta(page: Page) {
  const abertos = await page.evaluate(() => (window as unknown as { __abertos: string[] }).__abertos);
  return new URL(abertos.at(-1) ?? 'https://vazio.test').searchParams.get('text')?.replace(/\u00a0/g, ' ');
}

test('fim do teste: escolhe o plano pelo teclado e o WhatsApp sai com o plano e o prazo', async ({ page }) => {
  test.skip(ONLINE);
  await guardarAbertos(page);
  const api = await abrirBloqueado(page);
  await page.goto('/treinador/alunos');
  await page.getByRole('radio', { name: 'Starter' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Premium' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Premium' })).toBeFocused();
  // O selo continua no recomendado.
  await expect(page.getByText('Atende os seus 8 alunos')).toBeVisible();
  await page.getByRole('button', { name: 'Contratar Premium pelo WhatsApp' }).click();
  await expect.poll(() => mensagemAberta(page))
    .toMatch(/^Oi! Quero assinar o plano Premium \(R\$ 79,90 por mês\) para .+\. Meu teste terminou em 20\/12\.$/);
  expect(api.errosDaPagina).toEqual([]);
});

test('o "Escolher plano" do e-mail leva aos planos depois de entrar', async ({ page }) => {
  const login = (await sessao(page, TREINADOR, ADMINISTRADOR))['POST /auth/refresh'];
  await abrirBloqueado(page, { 'POST /auth/refresh': erroApi(401, 'Sessão expirada.'), 'POST /auth/login': login });
  await page.goto('/treinador/minha-conta?de=aviso');
  await page.getByLabel('E-mail').fill('equipe@exemplo.test');
  await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia-1');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/treinador\/minha-conta/);
});

test('teste em curso: a mensagem de Assinatura e faturas diz até quando vai', async ({ page }) => {
  test.skip(ONLINE);
  await guardarAbertos(page);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { ...ADMINISTRADOR, prazoTeste: { terminaEm: '2026-12-22T03:00:00Z', servidorEm: '2026-12-19T12:00:00Z' } })),
    'GET /minha-conta': { corpo: contaEmTeste() },
    'GET /minha-conta/consumo': erroApi(404, 'Sem consumo.', 'CONTA_NAO_ENCONTRADA'),
    'GET /minha-conta/resumo': { corpo: RESUMO },
  });
  await page.goto('/treinador/minha-conta');
  await page.getByRole('button', { name: 'Contratar Starter pelo WhatsApp' }).click();
  await expect.poll(() => mensagemAberta(page)).toMatch(/Meu teste vai até 21\/12\.$/);
});

test('fim do teste: quem tem CONTA_LER sem ser administrador vê os números e os planos', async ({ page }) => {
  test.skip(ONLINE);
  const base = await sessao(page, TREINADOR, {
    ...ADMINISTRADOR, perfil: { id: 'p-fin', nome: 'Financeiro', acessoTotal: false }, prazoTeste: PRAZO_ZERADO,
    bloqueio: { motivo: 'TESTE_ENCERRADO', testeJaUsado: false },
  });
  const api = await simularApi(page, { ...base, 'GET /minha-conta/resumo': { corpo: RESUMO } });
  await page.goto('/treinador/alunos');
  await expect(page.getByRole('heading', { level: 1, name: TITULO_DO_FIM })).toBeVisible();
  await conferirPlanos(page);
  expect(api.naoTratadas).toEqual([]);
});

test('fim do teste: quem só vê os próprios alunos não vê nenhum total nem plano pré-escolhido', async ({ page }) => {
  test.skip(ONLINE);
  await page.setViewportSize({ width: 390, height: 844 });
  const base = await sessao(page, TREINADOR, {
    ...ADMINISTRADOR, perfil: { id: 'p-travado', nome: 'Financeiro', acessoTotal: false, soAlunosProprios: true }, prazoTeste: PRAZO_ZERADO,
    bloqueio: { motivo: 'TESTE_ENCERRADO', testeJaUsado: false },
  });
  const api = await simularApi(page, { ...base, 'GET /minha-conta/resumo': { corpo: { alunos: null, equipe: null, treinos: null, dietas: null } } });
  await page.goto('/treinador/alunos');
  await expect(page.getByRole('heading', { level: 1, name: TITULO_DO_FIM })).toBeVisible();
  await expect(page.getByText('R$ 79,90 por mês', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Contratar pelo WhatsApp' })).toBeVisible();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(page.getByLabel(/^(Alunos|Treinos|Dietas):/)).toHaveCount(0);
  await expect(page.getByText(/^Atende /)).toHaveCount(0);
  await expect(page.getByText('null')).toHaveCount(0);
  await semRolagemHorizontal(page);
  if (process.env.CAPTURAS_ASSINATURA) await page.screenshot({ path: `${PASTA}/fim-sem-totais-390.png`, fullPage: true });
  expect(api.naoTratadas).toEqual([]);
});

test('fim do teste: sem a contagem, a tela aparece sem números, selo nem plano escolhido', async ({ page }) => {
  test.skip(ONLINE);
  await abrirBloqueado(page, { 'GET /minha-conta/resumo': erroApi(500, 'Inesperado.') });
  await page.goto('/treinador/alunos');
  await expect(page.getByRole('heading', { level: 1, name: TITULO_DO_FIM })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Contratar pelo WhatsApp' })).toBeVisible();
  await expect(page.getByLabel(/^(Alunos|Treinos|Dietas):/)).toHaveCount(0);
  await expect(page.getByText(/^Atende /)).toHaveCount(0);
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
});

/** Administrador em teste com o app aberto; `acabar()` faz o `/eu` passar a vir bloqueado. */
async function abrirEmTeste(page: Page, restamSegundos: number, extras: RespostasApi = {}) {
  const servidorEm = new Date(Date.parse('2026-12-22T03:00:00Z') - restamSegundos * 1000).toISOString();
  const base = await sessao(page, TREINADOR, {
    ...ADMINISTRADOR, permissoes: [...new Set([...ADMINISTRADOR.permissoes, 'ALUNO_LER', 'ALUNO_CRIAR'])],
    prazoTeste: { terminaEm: '2026-12-22T03:00:00Z', servidorEm },
  });
  const eu = (base['GET /eu'] as { corpo: Record<string, unknown> }).corpo;
  const estado = { acabou: false };
  const api = await simularApi(page, {
    ...base,
    'GET /eu': (_p, route) => json(route, estado.acabou ? { ...eu, bloqueio: { motivo: 'TESTE_ENCERRADO', testeJaUsado: false } } : eu),
    'GET /alunos': { corpo: { itens: [], total: 0, pagina: 0, tamanho: 20 } },
    ...extras,
  });
  return { api, acabar: () => { estado.acabou = true; } };
}

test('o prazo zera com um formulário aberto: o digitado fica até a pessoa continuar', async ({ page }) => {
  const { acabar } = await abrirEmTeste(page, 6);
  await page.goto('/treinador/alunos/novo');
  const nome = page.getByLabel('Nome', { exact: false }).first();
  await nome.fill('Aluno Fictício Digitando');
  acabar();
  const aviso = page.getByRole('alert').filter({ hasText: 'Seu teste acabou.' });
  await expect(aviso).toBeVisible({ timeout: 20_000 });
  await expect(nome).toHaveValue('Aluno Fictício Digitando');
  await aviso.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: TITULO_DO_FIM })).toBeVisible();
});

test('o bloqueio chega numa resposta: avisa, mantém o digitado e a próxima navegação leva à tela do fim', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let acabar = () => {};
  const mensagem = 'O período de teste terminou. Assine um plano em Minha conta para continuar.';
  const aberto = await abrirEmTeste(page, 3 * 86_400, {
    'GET /alunos': (pedido, route) => {
      if (!pedido.busca.get('busca')) return json(route, { itens: [], total: 0, pagina: 0, tamanho: 20 });
      acabar();
      return json(route, erroApi(403, mensagem, 'ACESSO_BLOQUEADO', [{ field: 'TESTE_ENCERRADO', message: mensagem }]).corpo, 403);
    },
  });
  acabar = aberto.acabar;
  await page.goto('/treinador/alunos');
  const busca = page.getByRole('textbox').first();
  await busca.fill('texto digitado');
  await expect(page.getByRole('alert').filter({ hasText: 'Seu teste acabou.' })).toBeVisible();
  await expect(busca).toHaveValue('texto digitado');
  await page.getByRole('link', { name: 'Início' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: TITULO_DO_FIM })).toBeVisible();
});

for (const largura of LARGURAS) {
  test(`teste já usado ${largura}px: a tela diz e oferece o WhatsApp da equipe com a mensagem pronta`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await page.addInitScript(() => {
      (window as unknown as { __abertos: string[] }).__abertos = [];
      window.open = ((url?: string | URL) => { (window as unknown as { __abertos: string[] }).__abertos.push(String(url)); return null; }) as typeof window.open;
    });
    const base = await sessao(page, TREINADOR, { ...ADMINISTRADOR, bloqueio: { motivo: 'TESTE_ENCERRADO', testeJaUsado: true } });
    await simularApi(page, { ...base, 'GET /minha-conta': erroApi(404, 'Os dados da conta ainda não estão disponíveis.', 'CONTA_NAO_ENCONTRADA') });
    await page.goto('/treinador/alunos');
    await expect(page.getByRole('heading', { level: 1, name: 'Você já usou seu teste grátis' })).toBeVisible();
    await expect(page.getByText('Fale com a gente para continuar.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Falar com o suporte' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Falar com a gente pelo WhatsApp' }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __abertos: string[] }).__abertos))
      .toEqual([`https://wa.me/5545998108716?text=${encodeURIComponent('Oi! Já usei o teste do Overtraining e quero continuar.')}`]);
    await page.screenshot({ path: `${PASTA}/teste-ja-usado-${largura}.png`, fullPage: true });
  });
}

for (const tema of TEMAS) {
  for (const largura of [...LARGURAS, 1440, 1920]) {
    test(`(a) ${tema} ${largura}px: Administrador com o teste encerrado vê a tela cheia e chega à assinatura`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await definirTema(page, tema);
      const api = await abrirBloqueado(page);
      await page.goto('/treinador/alunos');

      await expect(page.getByRole('heading', { level: 1, name: TITULO_DO_FIM })).toBeVisible();
      await expect(page.getByText('Escolha um plano para voltar de onde parou.')).toBeVisible();
      for (const numero of ['Alunos: 8', 'Treinos: 14', 'Dietas: 6']) await expect(page.getByLabel(numero)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Falar com o suporte' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible();
      // Sem menu.
      await expect(page.getByRole('link', { name: 'Alunos' })).toHaveCount(0);
      if (ONLINE) {
        await expect(page.getByRole('button', { name: 'Escolher um plano' })).toBeVisible();
        await expect(page.getByText(/R\$/)).toHaveCount(0);
      } else {
        await conferirPlanos(page);
      }
      await semRolagemHorizontal(page);
      await page.screenshot({ path: `${PASTA}/bloqueio-${tema.toLowerCase()}-${largura}.png`, fullPage: true });

      if (ONLINE) await page.getByRole('button', { name: 'Escolher um plano' }).click();
      else {
        await page.getByRole('button', { name: 'Teste grátis terminou' }).click();
        await page.getByRole('button', { name: 'Escolher plano', exact: true }).click();
      }
      await expect(page).toHaveURL(/\/treinador\/minha-conta$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Assinatura e faturas' })).toBeVisible();
      if (ONLINE) {
        await expect(page.getByRole('button', { name: 'Assinar e pagar' })).toBeVisible();
      } else {
        await expect(page.getByText('Free', { exact: true })).toBeVisible();
        await conferirPlanos(page);
        await expect(page.getByText('Hoje não há cobrança por aluno. Isso muda quando o Overtraining Pay ficar pronto.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Assinar e pagar' })).toHaveCount(0);
      }
      await semRolagemHorizontal(page);
      await page.screenshot({ path: `${PASTA}/assinatura-${tema.toLowerCase()}-${largura}.png`, fullPage: true });

      // O voltar da Minha conta leva de volta à tela de bloqueio.
      await page.getByRole('button', { name: 'Voltar' }).first().click();
      await expect(page.getByRole('heading', { level: 1, name: TITULO_DO_FIM })).toBeVisible();

      // Só rotas da lista do teste encerrado: nada do menu (painel, interessados, novidades) foi chamado.
      const fora = api.pedidos.map((p) => p.caminho).filter((c) => !LIBERADAS.test(c));
      expect(fora).toEqual([]);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

// Assinatura em atraso: a mesma tela, com o texto do pagamento; só as rotas de pagar (sem planos nem CEP).
for (const largura of LARGURAS) {
  test(`atraso ${largura}px: o Administrador chega às faturas para pagar`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const base = await sessao(page, TREINADOR, { ...ADMINISTRADOR, bloqueio: { motivo: 'ATRASO_PAGAMENTO', testeJaUsado: false } });
    const conta = contaEmTeste([{ id: COBRANCA_ID, competenciaInicio: '2026-12-01', competenciaFim: '2026-12-31', vencimento: '2026-12-10', valor: 149.9,
      situacao: 'ABERTA', vencida: true, pagoEm: null }]);
    conta.contratacao = { ...conta.contratacao, planoNome: 'Profissional', valor: 149.9, diaVencimento: 10, vigenteAte: null, situacaoComercial: 'BLOQUEADA' };
    const api = await simularApi(page, {
      ...base,
      'GET /minha-conta': { corpo: conta },
      'GET /minha-conta/consumo': erroApi(404, 'Sem consumo.', 'CONTA_NAO_ENCONTRADA'),
    });
    await page.goto('/treinador/alunos');

    await expect(page.getByRole('heading', { level: 1, name: 'Pagamento em atraso' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Alunos' })).toHaveCount(0);
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${PASTA}/atraso-bloqueio-${largura}.png`, fullPage: true });

    await page.getByRole('button', { name: 'Ver faturas' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Assinatura e faturas' })).toBeVisible();
    await expect(page.getByRole('button', { name: ONLINE ? 'Pagar' : 'Pagar pelo WhatsApp' })).toBeVisible();
    await expect(page.getByText('Teste encerrado')).toHaveCount(0);
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${PASTA}/atraso-faturas-${largura}.png`, fullPage: true });

    await page.getByRole('button', { name: 'Voltar' }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Pagamento em atraso' })).toBeVisible();
    expect(api.pedidos.map((p) => p.caminho).filter((c) => !LIBERADAS.test(c) || c === '/minha-conta/planos')).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of LARGURAS) {
  test(`(c) ${largura}px: assinar, pagar pelo Pix no app e o acesso volta`, async ({ page }) => {
    test.skip(!ONLINE);
    await page.setViewportSize({ width: largura, height: 900 });
    const estado = { bloqueado: true, paga: false };
    let conta = contaEmTeste();
    const chaves: string[] = [];
    const corpos: unknown[] = [];
    const api = await abrirBloqueado(page, {
      'GET /minha-conta': (_p, route) => json(route, conta),
      'GET /minha-conta/consumo': erroApi(404, 'Sem consumo.', 'CONTA_NAO_ENCONTRADA'),
      'POST /minha-conta/assinatura': (pedido, route) => {
        chaves.push(route.request().headers()['idempotency-key'] ?? '');
        corpos.push(pedido.corpo);
        conta = contaEmTeste([{ id: COBRANCA_ID, competenciaInicio: '2026-12-21', competenciaFim: '2027-01-20', vencimento: '2026-12-21', valor: 149.9,
          situacao: 'ABERTA', vencida: false, pagoEm: null }]);
        return json(route, { cobrancaId: COBRANCA_ID, valor: 149.9, vencimento: '2026-12-21', descricao: 'Plano Profissional · primeira mensalidade' });
      },
      [`POST /minha-conta/cobrancas/${COBRANCA_ID}/asaas/pix`]: (_p, route) => json(route, {
        cobrancaId: COBRANCA_ID, idExterno: 'pix-ficticio', valorCentavos: 14_990, qrCodeBase64: '', codigoCopiaECola: '00020126pix-ficticio-assinatura', expiraEm: null,
      }),
      [`GET /minha-conta/cobrancas/${COBRANCA_ID}/situacao`]: (_p, route) => {
        // Pago: a Central libera e o `/eu` deixa de trazer o bloqueio.
        if (estado.paga) estado.bloqueado = false;
        return json(route, { cobrancaId: COBRANCA_ID, situacao: estado.paga ? 'PAGA' : 'ABERTA', pagoEm: estado.paga ? '2026-12-21T12:00:00Z' : null });
      },
      // Depois de liberado, o Início do treinador consulta o painel e o resto do menu.
      'GET /painel': { corpo: null },
    }, estado);
    await page.goto('/treinador/minha-conta?aba=assinatura');

    await expect(page.getByText('Seu teste terminou em 20/12.')).toBeVisible();
    await page.getByRole('radio', { name: 'Profissional' }).click();
    await expect(page.getByText('Mobilidade e alongamento', { exact: false })).toBeVisible();
    await page.getByRole('checkbox', { name: 'Li e aceito os termos de uso do Overtraining' }).click();
    await page.getByRole('button', { name: 'Assinar e pagar' }).click();

    // A folha do Pix abre sozinha com a descrição da API.
    const folha = page.getByRole('dialog', { name: 'Pagar fatura da assinatura' });
    await expect(folha).toBeVisible();
    await expect(folha.getByText('Plano Profissional · primeira mensalidade')).toBeVisible();
    expect(corpos).toEqual([{ planoCodigo: 'PROFISSIONAL', periodicidade: 'MENSAL', aceiteTermos: true }]);
    expect(chaves[0]).toMatch(/^[0-9a-f-]{36}$/);
    await page.screenshot({ path: `${PASTA}/assinatura-folha-pix-${largura}.png` });

    await folha.getByRole('button', { name: 'Gerar QR Code Pix' }).click();
    await expect(folha.getByRole('button', { name: 'Copiar código Pix copia e cola' })).toBeVisible();
    estado.paga = true;
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

    // O `/eu` sem bloqueio devolve o app inteiro e avisa.
    await expect(page.getByText('O acesso da consultoria está liberado.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('heading', { level: 1, name: TITULO_DO_FIM })).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`(c) ${largura}px: erros da assinatura e a chave de idempotência`, async ({ page }) => {
    test.skip(!ONLINE);
    await page.setViewportSize({ width: largura, height: 900 });
    const chaves: string[] = [];
    const corpos: unknown[] = [];
    const respostas: ((route: Route) => Promise<void>)[] = [
      (route) => json(route, erroApi(422, 'Documento obrigatório.', 'DOCUMENTO_OBRIGATORIO').corpo, 422),
      (route) => json(route, erroApi(503, 'Central fora.', 'CENTRAL_INDISPONIVEL').corpo, 503),
      (route) => route.abort('connectionreset'),
      (route) => json(route, erroApi(409, 'Pendente.', 'ASSINATURA_PENDENTE').corpo, 409),
    ];
    const api = await abrirBloqueado(page, {
      'POST /minha-conta/assinatura': (pedido, route) => {
        chaves.push(route.request().headers()['idempotency-key'] ?? '');
        corpos.push(pedido.corpo);
        const responder = respostas.shift();
        return responder ? responder(route) : json(route, erroApi(500, 'Inesperado.').corpo, 500);
      },
    });
    await page.goto('/treinador/minha-conta?aba=assinatura');
    const assinar = page.getByRole('button', { name: 'Assinar e pagar' });

    // Validação local: nada sai sem plano e sem o aceite.
    await assinar.click();
    await expect(page.getByText('Escolha um plano para assinar.')).toBeVisible();
    await expect(page.getByText('Para assinar, aceite os termos de uso.')).toBeVisible();
    expect(corpos).toHaveLength(0);

    await page.getByRole('radio', { name: 'Essencial' }).click();
    await page.getByRole('checkbox', { name: 'Li e aceito os termos de uso do Overtraining' }).click();
    await assinar.click();

    // DOCUMENTO_OBRIGATORIO: o campo aparece com a mensagem.
    const documento = page.getByLabel('CPF ou CNPJ de quem paga');
    await expect(documento).toBeVisible();
    await expect(page.getByText('Informe o CPF ou o CNPJ de quem vai pagar para gerar a cobrança.')).toBeVisible();
    await documento.fill('52998224724');
    await assinar.click();
    await expect(page.getByText('CPF inválido. Confira os números.')).toBeVisible();
    expect(corpos).toHaveLength(1);
    await page.screenshot({ path: `${PASTA}/assinatura-documento-${largura}.png`, fullPage: true });

    // CENTRAL_INDISPONIVEL (503): aviso para tentar de novo; a chave é nova só porque o corpo mudou depois do 422.
    // Daqui em diante a chave se mantém: 5xx e falha de rede não dizem se a Central criou a cobrança.
    await documento.fill('52998224725');
    await expect(documento).toHaveValue('529.982.247-25');
    await assinar.click();
    await expect(page.getByText('O sistema de assinaturas não respondeu agora. Tente de novo em alguns minutos.')).toBeVisible();
    expect(corpos[1]).toEqual({ planoCodigo: 'ESSENCIAL', periodicidade: 'MENSAL', aceiteTermos: true, documento: '52998224725' });
    expect(chaves[1]).not.toBe(chaves[0]);
    await page.screenshot({ path: `${PASTA}/assinatura-central-fora-${largura}.png`, fullPage: true });

    // Depois do 503 e do sem conexão, a repetição leva a MESMA chave, para não criar outra cobrança.
    await assinar.click();
    await expect(page.getByText(/Sem resposta do servidor/)).toBeVisible();
    await assinar.click();
    await expect(page.getByRole('button', { name: 'Pagar a cobrança em aberto' })).toBeVisible();
    expect(chaves[2]).toBe(chaves[1]);
    expect(chaves[3]).toBe(chaves[2]);
    await page.screenshot({ path: `${PASTA}/assinatura-pendente-${largura}.png`, fullPage: true });
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`(c) ${largura}px: planos indisponíveis e lista vazia`, async ({ page }) => {
    test.skip(!ONLINE);
    await page.setViewportSize({ width: largura, height: 900 });
    // A Central fica fora até o "Tentar de novo" (e não só no 1º pedido): no runner mais lento o cartão monta de novo ao
    // assentar as colunas e pede outra vez, e a 2ª resposta escondia o erro.
    let fora = true;
    const api = await abrirBloqueado(page, {
      'GET /minha-conta/planos': (_p, route) => (fora
        ? json(route, erroApi(503, 'Central fora.', 'CENTRAL_INDISPONIVEL').corpo, 503)
        : json(route, [])),
    });
    await page.goto('/treinador/minha-conta?aba=assinatura');
    await expect(page.getByText('O sistema de assinaturas não respondeu agora. Tente de novo em alguns minutos.')).toBeVisible();
    await page.screenshot({ path: `${PASTA}/assinatura-planos-erro-${largura}.png`, fullPage: true });
    fora = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByText('Nenhum plano disponível agora')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Assinar e pagar' })).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`(b) ${largura}px: equipe e aluno bloqueados veem a mensagem própria na entrada`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await simularApi(page, {
      'POST /auth/login': (pedido, route) => {
        const email = (pedido.corpo as { email?: string }).email ?? '';
        const aluno = email.startsWith('aluno');
        const mensagem = aluno ? MENSAGEM_ALUNO : MENSAGEM_EQUIPE;
        return json(route, erroApi(403, mensagem, 'ACESSO_BLOQUEADO',
          [{ field: 'TESTE_ENCERRADO', message: mensagem }, ...(aluno ? [{ field: 'PAPEL', message: 'ALUNO' }] : [])]).corpo, 403);
      },
    });

    await page.goto('/treinador/entrar');
    await page.getByLabel('E-mail').fill('equipe@exemplo.test');
    await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia-1');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: TITULO_DA_EQUIPE })).toBeVisible();
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${PASTA}/entrada-equipe-bloqueada-${largura}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Entrar com outra conta' }).click();
    await expect(page.getByLabel('E-mail')).toBeVisible();

    await page.goto('/aluno/entrar');
    await page.getByLabel('E-mail').fill('aluno@exemplo.test');
    await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia-1');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Seu acesso está pausado' })).toBeVisible();
    await expect(page.getByText(/cobran|pagamento|assin/i)).toHaveCount(0);
    await page.screenshot({ path: `${PASTA}/entrada-aluno-bloqueada-${largura}.png`, fullPage: true });
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`(b) ${largura}px: sessão aberta da equipe cai na entrada com a mensagem, sem laço de renovação`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const base = await sessao(page, TREINADOR);
    let renovacoes = 0;
    const api = await simularApi(page, {
      ...base,
      'POST /auth/refresh': (_p, route) => (renovacoes++ === 0
        ? json(route, (base['POST /auth/refresh'] as { corpo: unknown }).corpo)
        : json(route, erroApi(403, MENSAGEM_EQUIPE, 'ACESSO_BLOQUEADO', [{ field: 'TESTE_ENCERRADO', message: MENSAGEM_EQUIPE }]).corpo, 403)),
      // O teste acabou com a sessão aberta: a próxima requisição leva 401.
      'GET /painel': erroApi(401, 'Sessão expirada.'),
    });
    await page.goto('/treinador');
    await expect(page.getByRole('heading', { level: 1, name: TITULO_DA_EQUIPE })).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/treinador\/entrar/);
    // Uma abertura e uma renovação recusada: nada de renovar em laço.
    await page.waitForTimeout(1500);
    expect(renovacoes).toBeLessThanOrEqual(2);
    expect(api.errosDaPagina).toEqual([]);
  });
}
