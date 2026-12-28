import { expect, type APIRequestContext, type Page, type Request } from '@playwright/test';

/** Contas do seed de demonstração da API (`SeedDemo`): duas consultorias fictícias, um treinador e um aluno em cada. */
export const TREINADOR_A = 'saraiva@demo.local';
export const TREINADOR_B = 'exemplo@demo.local';
export const ALUNO_B = 'aluno2@demo.local';
/** A senha das quatro contas, sorteada em `playwright.api.config.ts` e passada à API como `DEMO_SENHA`. */
export const SENHA = process.env.E2E_API_SENHA ?? '';

export interface Conta {
  /** Chama a API real como esta conta e devolve status e corpo. */
  chamar: (metodo: string, caminho: string, corpo?: unknown) => Promise<{ status: number; corpo: any }>;
  usuarioId: string;
}

export async function entrarPelaApi(request: APIRequestContext, email: string, senha = SENHA): Promise<Conta> {
  const login = await request.post('/api/auth/login', { data: { email, senha } });
  expect(login.status(), `login de ${email}`).toBe(200);
  const { accessToken, usuario } = await login.json();
  return {
    usuarioId: usuario.id,
    chamar: async (metodo, caminho, corpo) => {
      const r = await request.fetch(`/api${caminho}`, { method: metodo, data: corpo, headers: { Authorization: `Bearer ${accessToken}` } });
      return { status: r.status(), corpo: await r.json().catch(() => null) };
    },
  };
}

/** Deixa o treinador da demonstração sem as telas de primeiro acesso: termos aceitos e a janela de novidades adiada. */
export async function prepararTreinador(request: APIRequestContext, email: string) {
  const conta = await entrarPelaApi(request, email);
  const { corpo: termos } = await conta.chamar('GET', '/termos');
  expect((await conta.chamar('POST', '/termos/aceite', { versao: termos.versao })).status).toBe(200);
  expect((await conta.chamar('POST', '/novidades/adiar')).status).toBe(200);
  return conta;
}

/** Estados vazios que a API responde com 404 e a tela trata como "ainda não há". */
const VAZIOS = /^404 GET (\/aluno\/(foto-perfil|atualizacao|indicacao|mobilidade|anamnese)|\/alunos\/[^/]+\/(foto-perfil|atualizacao)|\/minha-conta(\/consumo)?)(\?.*)?$/;

/**
 * Vigia a conversa entre a tela e a API: qualquer resposta de erro de `/api` (fora o refresh sem sessão) ou exceção da
 * página vira falha no `conferir()`. É o que pega campo, rota ou permissão que a tela e o back entendem diferente.
 */
export function vigiar(page: Page, esperados: RegExp[] = []) {
  const problemas: string[] = [];
  const emVoo = new Set<Request>();
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/')) emVoo.add(r);
  });
  // Pelo `response`, não pelo `requestfinished`: o app não lê o corpo do 401 do refresh, e aí o Chromium não dá o pedido por encerrado.
  page.on('response', (r) => emVoo.delete(r.request()));
  page.on('requestfailed', (r) => emVoo.delete(r));
  page.on('pageerror', (e) => problemas.push(`exceção na tela: ${e.message}`));
  page.on('response', (r) => {
    const url = new URL(r.url());
    if (!url.pathname.startsWith('/api/') || r.status() < 400) return;
    const linha = `${r.status()} ${r.request().method()} ${url.pathname.slice(4)}`;
    if (linha === '401 POST /auth/refresh' || VAZIOS.test(linha) || esperados.some((e) => e.test(linha))) return;
    problemas.push(linha);
  });
  return {
    // No lugar do `networkidle`, que estoura o teste sem dizer qual pedido ficou preso: espera só as chamadas à API.
    esperar: () =>
      expect.poll(() => [...emVoo].map((r) => `${r.method()} ${new URL(r.url()).pathname}`), { message: 'chamadas à API sem resposta' }).toEqual([]),
    conferir: () => expect(problemas, 'respostas de erro da API e exceções da tela').toEqual([]),
  };
}

/** O passeio do primeiro acesso é do aparelho (localStorage) e cobriria a tela. */
export async function semPasseio(page: Page) {
  await page.addInitScript(() => {
    const ler = Storage.prototype.getItem;
    Storage.prototype.getItem = function (chave: string) {
      return chave.endsWith(':passeioVisto') ? '1' : ler.call(this, chave);
    };
    localStorage.setItem('treinos:semAbertura', '1');
  });
}

export async function entrar(page: Page, publico: 'treinador' | 'aluno', email: string, senha = SENHA) {
  await semPasseio(page);
  await page.goto(`/${publico}/entrar`);
  await page.getByRole('textbox', { name: 'E-mail', exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}
