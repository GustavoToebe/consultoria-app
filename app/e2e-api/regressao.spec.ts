import { expect, test, type Page } from '@playwright/test';

import { ALUNO_B, entrar, entrarPelaApi, prepararTreinador, TREINADOR_A, TREINADOR_B, vigiar } from './apoio';

/**
 * O caminho principal com a API real: treinador cadastra o aluno, publica treino e dieta, o aluno entra e registra, e a
 * outra consultoria não enxerga nada disso. Encadeado (um banco só); os nomes são fictícios e únicos por execução.
 */
test.describe.configure({ mode: 'serial' });

const marca = Date.now().toString(36);
const NOME = `Aluno Fictício ${marca}`;
const EMAIL = `aluno-${marca}@exemplo.test`;
const PROVISORIA = `Provisoria-${marca}`;
const NOVA_SENHA = `Definitiva-${marca}`;
let alunoId = '';
let treinoId = '';
let dietaId = '';

const titulo = (page: Page, nome: string | RegExp) => page.getByRole('heading', { level: 1, name: nome });

/** Na aba Planos da ficha: abre a pasta, cria o plano e devolve o id que o editor mostra no endereço. */
async function novoPlano(page: Page, botao: 'Novo treino' | 'Nova dieta', nome: string, endereco: RegExp) {
  await page.getByRole('button', { name: new RegExp(`^Pasta Pasta ${marca},`) }).click();
  const pasta = page.getByRole('dialog', { name: /^Pasta de / });
  if (botao === 'Nova dieta') await pasta.getByRole('tab', { name: /^Dieta/ }).click();
  await pasta.getByRole('button', { name: botao, exact: true }).first().click();
  const folha = page.getByRole('dialog', { name: new RegExp(`^${botao} na pasta`) });
  await folha.getByRole('textbox', { name: 'Título', exact: true }).fill(nome);
  // No "Simples" o exercício entra com as séries padrão; no avançado entraria sem nenhuma e a publicação seria recusada.
  if (botao === 'Novo treino') {
    await folha.getByRole('radiogroup', { name: 'Como você quer montar' }).getByRole('radio', { name: /^Simples[,.]/ }).click();
  }
  await folha.getByRole('button', { name: 'Criar e abrir', exact: true }).click();
  await expect(page).toHaveURL(endereco);
  return page.url().match(endereco)![1];
}

/** A resposta do próximo POST de publicação. */
const respostaDaPublicacao = (page: Page) =>
  page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/publicar'));

/** Plano de pasta publica pelo "Publicar alterações (N)", que salva o rascunho e publica direto, sem diálogo. */
async function publicarAlteracoes(page: Page) {
  const resposta = respostaDaPublicacao(page);
  await page.getByRole('button', { name: /^Publicar alterações( \(\d+\))?$/ }).click();
  return (await resposta).status();
}

test('treinador entra e passa pelas telas principais', async ({ page, request }) => {
  await prepararTreinador(request, TREINADOR_A);
  const api = vigiar(page);
  await entrar(page, 'treinador', TREINADOR_A);
  await expect(page).toHaveURL(/\/treinador\/?$/);
  for (const [caminho, nome] of [
    ['alunos', 'Alunos'], ['biblioteca', 'Biblioteca'], ['planejamento', 'Planejamento'], ['financeiro', 'Financeiro'],
  ] as const) {
    await page.locator(`a[href="/treinador/${caminho}"]`).first().click();
    await expect(titulo(page, nome)).toBeVisible();
  }
  await api.esperar();
  api.conferir();
});

test('treinador cadastra o aluno, abre o acesso e publica treino e dieta', async ({ page }) => {
  // O 422 é o esperado do treino de um dia só: a API pede confirmação porque a semana não tem Descanso.
  const api = vigiar(page, [/^422 POST \/planos-treino\/[^/]+\/publicar$/]);
  await entrar(page, 'treinador', TREINADOR_A);
  await expect(page).toHaveURL(/\/treinador\/?$/);

  await page.goto('/treinador/alunos/novo');
  await page.getByRole('textbox', { name: 'Nome', exact: true }).fill(NOME);
  await page.getByRole('textbox', { name: 'E-mail (opcional)', exact: true }).fill(EMAIL);
  await page.getByRole('button', { name: 'Salvar aluno', exact: true }).first().click();
  await expect(titulo(page, NOME)).toBeVisible();
  alunoId = new URL(page.url()).pathname.split('/').pop()!;

  await page.goto(`/treinador/alunos/${alunoId}?aba=ficha`);
  // Aluno com e-mail já nasce com a conta liberada e sem senha: o botão é o da provisória, e há confirmação.
  await page.getByRole('button', { name: 'Definir senha provisória', exact: true }).click();
  await page.getByLabel('Senha provisória').fill(PROVISORIA);
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await page.getByRole('button', { name: 'Definir senha', exact: true }).click();
  await expect(page.getByText(PROVISORIA, { exact: true })).toBeVisible();

  await page.goto(`/treinador/alunos/${alunoId}?aba=planos`);
  await page.getByRole('button', { name: 'Nova pasta', exact: true }).first().click();
  const nova = page.getByRole('dialog', { name: 'Nova pasta' });
  await nova.getByRole('textbox', { name: 'Título', exact: true }).fill(`Pasta ${marca}`);
  await nova.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(nova).toHaveCount(0);

  // Treino: um dia com um exercício da biblioteca, publicado.
  treinoId = await novoPlano(page, 'Novo treino', `Treino ${marca}`, /\/treinador\/treinos\/([^/]+)\/editar/);
  await page.getByRole('button', { name: 'Adicionar sessão', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar exercício', exact: true }).first().click();
  const exercicios = page.getByRole('dialog', { name: 'Escolher exercício' });
  // Com seleção múltipla a folha tem o próprio botão de confirmar; sem ela, o toque na opção já fecha.
  const confirmar = exercicios.getByRole('button', { name: 'Adicionar exercício', exact: true });
  await expect(exercicios.getByRole('option', { name: /^Mesa flexora,/ })).toBeVisible();
  const multiplo = (await confirmar.count()) > 0;
  await exercicios.getByRole('option', { name: /^Mesa flexora,/ }).click();
  if (multiplo) await confirmar.click();
  await expect(exercicios).toHaveCount(0);
  expect(await publicarAlteracoes(page), 'publicar sem confirmar o aviso').toBe(422);
  const confirmada = respostaDaPublicacao(page);
  await page.getByRole('button', { name: 'Publicar mesmo assim', exact: true }).click();
  expect((await confirmada).status(), 'publicar o treino').toBe(200);

  // Dieta: uma refeição com um alimento da biblioteca, publicada.
  await page.goto(`/treinador/alunos/${alunoId}?aba=planos`);
  dietaId = await novoPlano(page, 'Nova dieta', `Dieta ${marca}`, /\/treinador\/dietas\/([^/]+)\/editar/);
  await page.getByRole('button', { name: 'Adicionar refeição', exact: true }).click();
  await page.getByRole('button', { name: /^Novo alimento/ }).click();
  const alimentos = page.getByRole('dialog', { name: 'Escolher alimento' });
  await alimentos.getByRole('option', { name: /^Banana prata/ }).click();
  // Vários de uma vez (menos cliques 2): o toque marca e o botão adiciona.
  await alimentos.getByRole('button', { name: 'Adicionar alimento', exact: true }).click();
  await expect(alimentos).toHaveCount(0);
  expect(await publicarAlteracoes(page), 'publicar a dieta').toBe(200);
  api.conferir();
});

test('o aluno troca a senha, vê treino e dieta, registra uma série e conclui; o treinador enxerga', async ({ page, request }) => {
  // O 401 é o do primeiro login: a API exige a senha nova antes de abrir a sessão.
  const api = vigiar(page, [/^401 POST \/auth\/login$/]);
  await entrar(page, 'aluno', EMAIL, PROVISORIA);
  await page.getByLabel('Nova senha', { exact: true }).fill(NOVA_SENHA);
  await page.getByLabel('Repita a nova senha', { exact: true }).fill(NOVA_SENHA);
  await page.getByRole('button', { name: 'Salvar e entrar', exact: true }).click();
  await page.getByRole('button', { name: 'Li e aceito', exact: true }).click();

  await page.locator('a[href="/aluno/dieta"]').first().click();
  await expect(page.getByText(/Banana prata/).filter({ visible: true }).first()).toBeVisible();

  await page.locator('a[href="/aluno/treino"]').first().click();
  await expect(page.getByText(/Mesa flexora/).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\//);

  await page.getByRole('textbox', { name: /^Carga da série 1, em / }).fill('40');
  await page.getByRole('textbox', { name: 'Repetições da série 1', exact: true }).fill('10');
  const serie = page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ });
  await serie.click();
  await expect(serie).toBeChecked();
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Salvar treino' })).toBeVisible();
  await page.getByRole('button', { name: 'Salvar treino', exact: true }).click();
  await expect(page).toHaveURL(/\/concluido\?data=/);

  // O envio é em segundo plano (fila do aparelho): espera chegar no servidor, lido pelo treinador.
  const treinador = await entrarPelaApi(request, TREINADOR_A);
  await expect
    .poll(async () => (await treinador.chamar('GET', `/alunos/${alunoId}/sessoes-concluidas`)).corpo?.totalConcluidos)
    .toBe(1);
  api.conferir();
});

test('outra consultoria e papéis errados não alcançam nada', async ({ page, request }) => {
  await prepararTreinador(request, TREINADOR_B);
  const b = await entrarPelaApi(request, TREINADOR_B);
  const doAluno = `/alunos/${alunoId}`;
  const treino = `/planos-treino/${treinoId}`;
  const dieta = `/planos-dieta/${dietaId}`;
  const pedido = { versao: 1, confirmarAvisos: true };
  const tentativas: [string, string, unknown?][] = [
    ['GET', doAluno], ['PUT', doAluno, { nome: 'Invasor Fictício' }],
    ['GET', `${doAluno}/pastas`], ['GET', `${doAluno}/planos-treino`], ['GET', `${doAluno}/planos-dieta`],
    ['GET', treino], ['POST', `${treino}/publicar`, pedido],
    ['GET', dieta], ['POST', `${dieta}/publicar`, pedido], ['DELETE', dieta],
  ];
  for (const [metodo, caminho, corpo] of tentativas) {
    expect((await b.chamar(metodo, caminho, corpo)).status, `outra consultoria em ${metodo} ${caminho}`).toBe(404);
  }
  expect(JSON.stringify((await b.chamar('GET', '/alunos')).corpo)).not.toContain(alunoId);

  // Aluno só vê o que é dele; sem sessão, nada.
  const alunoB = await entrarPelaApi(request, ALUNO_B);
  for (const caminho of ['/alunos', doAluno, treino, dieta]) {
    expect((await alunoB.chamar('GET', caminho)).status, `aluno em GET ${caminho}`).toBe(403);
  }
  expect((await request.get(`/api${doAluno}`, { headers: { Authorization: '' } })).status()).toBe(401);

  // E a tela da outra consultoria, com o endereço do aluno na mão, não mostra o nome dele.
  await entrar(page, 'treinador', TREINADOR_B);
  await expect(page).toHaveURL(/\/treinador\/?$/);
  const resposta = page.waitForResponse((r) => new URL(r.url()).pathname === `/api${doAluno}`);
  await page.goto(`/treinador/alunos/${alunoId}`);
  expect((await resposta).status()).toBe(404);
  await expect(page.getByText(NOME)).toHaveCount(0);
});
