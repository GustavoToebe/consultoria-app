import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, ConteudoTreino, PlacasDoExercicio, PlanoDetalhe } from '../src/api/tipos';
import { carga, exercicio, serie, sessao as sessaoDeTreino } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { erroApi, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { maiorVazioNosCartoes, VAZIO_MAXIMO_NO_CARTAO } from './sem-faixa-vazia/vazio-nos-cartoes';

/**
 * "Ver como o aluno" com um exercício em placas, no PC e na tela larga (1280, 1366, 1920, 2560 e 3440): a prévia lê a
 * escolha kg ⇄ placas do aluno dono do plano (`GET /alunos/{id}/placas`, só leitura) e mostra o exercício de máquina como
 * ele o vê: a "Carga de trabalho de hoje" em placas, com o peso da placa, e as séries-guia em % saindo dessa base. A prévia
 * é uma "tela de celular" dentro da folha em qualquer largura; aqui se confere que nada dela vaza (sem rolagem horizontal
 * na página, nada passa da borda da tela do celular), que o cartão das placas não tem faixa vazia por dentro, que o ⓘ do
 * "Próximo" com nome longo abre o balão em cima, dentro da folha, e que só sai GET. Falha na leitura das placas: segue em kg.
 * Só dados fictícios. Capturas em `testInfo.outputPath` e, com `E2E_CAPTURAS`, na pasta dada.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const BASE = process.env.E2E_CAPTURAS;
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000c1';
const TREINO_ID = 'p0000000-0000-4000-8000-0000000000c1';
const LEG = 'e0000000-0000-4000-8000-0000000000c1';
const SUPINO = 'e0000000-0000-4000-8000-0000000000c2';
const NOME_DA_MAQUINA = 'Leg press fictício';
// Mais de 36 caracteres: o "Próximo" do rodapé da prévia ganha o ⓘ com o nome completo.
const NOME_DO_PROXIMO = 'Supino reto com barra e pausa de dois segundos no peito';
const TEXTO_DA_PREVIA = 'Prévia: é assim que o aluno vê. Nada é registrado aqui.';

const TAMANHOS = [
  { width: 1280, height: 800 },
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 3440, height: 1440 },
] as const;

/**
 * Pernas: o Leg press (máquina da biblioteca: aquecimento a 50% da WS, a WS e o back off a 80%) e o supino (peso livre),
 * para a prévia ter o "Próximo".
 */
const TREINO: PlanoDetalhe<ConteudoTreino> = {
  plano: {
    id: TREINO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Treino de teste', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 3,
  },
  rascunho: {
    objetivo: null,
    orientacoes: null,
    sessoes: [
      sessaoDeTreino('sp', [
        exercicio('leg', {
          exercicioId: LEG, nome: NOME_DA_MAQUINA, modalidade: 'MAQUINA', series: [
            serie('leg-aq', { tipo: 'WARM_UP', repsMin: 10, repsMax: 12, carga: carga('PERCENTUAL_WS', 50) }),
            serie('leg-ws', { repsMin: 6, repsMax: 8 }),
            serie('leg-bo', { tipo: 'BACK_OFF', repsMin: 8, repsMax: 10, carga: carga('PERCENTUAL_WS', 80) }),
          ],
        }),
        exercicio('supino', { exercicioId: SUPINO, nome: NOME_DO_PROXIMO, modalidade: 'LIVRE', series: [serie('sup-1'), serie('sup-2')] }),
      ], [], { nome: 'Pernas' }),
    ],
  },
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000c1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};

/** A ficha do aluno dono do plano (o editor da tela larga mostra o nome e a foto dele). */
const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: 'Aluno Teste', email: 'aluno.teste@exemplo.invalid', telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 15, anonimizado: false,
  emailDeAcesso: 'aluno.teste@exemplo.invalid', aguardandoPrimeiroAcesso: false,
};

/** O aluno registra o Leg press em placas de 7,5 kg (o supino não é de máquina: a escolha não vale para ele). */
const PLACAS: PlacasDoExercicio[] = [{ exercicioId: LEG, emPlacas: true, pesoDaPlacaKg: 7.5, alteradoEm: '2026-11-10T12:00:00Z' }];

/** Sessão do treinador e as rotas que o editor lê ao abrir, nas larguras do PC (as que não forem pedidas não atrapalham). */
async function abrirApi(page: Page, extra: RespostasApi = {}) {
  await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), TREINADOR.id);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'REGISTRO_LER', 'MODELO_LER'] })),
    [`GET /planos-treino/${TREINO_ID}`]: { corpo: TREINO },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/placas`]: { corpo: PLACAS },
    'GET /exercicios': { corpo: [] },
    'GET /receitas': { corpo: [] },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /alunos': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...extra,
  });
}

/** Guarda todo pedido que não é GET a partir de agora (o `HEAD /` do NetInfo, que só confere a conexão, fica de fora). */
function gravarEscritas(page: Page) {
  const escritas: string[] = [];
  const pedidos: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    pedidos.push(`${r.method()} ${url.pathname}`);
    if (r.method() !== 'GET' && !(r.method() === 'HEAD' && url.pathname === '/')) escritas.push(`${r.method()} ${r.url()}`);
  });
  return { escritas, pedidos };
}

/**
 * Do editor até o Leg press dentro da prévia: Ver como o aluno › Pernas › o exercício. Os pedidos são gravados só depois do
 * editor na tela (a abertura da sessão faz `POST /auth/refresh`), como no `ver-como-aluno.spec.ts`.
 */
async function abrirOExercicio(page: Page) {
  await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
  const ver = page.getByRole('button', { name: 'Ver como o aluno' }).first();
  await expect(ver).toBeVisible();
  const gravados = gravarEscritas(page);
  await ver.click();
  const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
  await expect(folha.getByText(TEXTO_DA_PREVIA)).toBeVisible();
  await expect(folha.getByText('Divisões da semana', { exact: true })).toBeVisible();
  await folha.getByRole('button', { name: /Pernas/ }).first().click();
  await expect(folha.getByText('2 exercícios programados')).toBeVisible();
  await folha.getByRole('link', { name: new RegExp(NOME_DA_MAQUINA) }).first().click();
  await expect(folha.getByText(/Exercício 1 de 2/)).toBeVisible();
  return { folha, ...gravados };
}

const baseEmPlacas = (folha: Locator) => folha.getByRole('textbox', { name: 'Carga de trabalho de hoje, em placas', exact: true });
const baseEmKg = (folha: Locator) => folha.getByRole('textbox', { name: 'Carga de trabalho de hoje, em quilos', exact: true });

/** A página não rola para o lado e nada da "tela de celular" da prévia passa da borda dela (fora as rolagens horizontais). */
async function nadaVaza(page: Page) {
  const r = await page.evaluate(() => {
    const tela = document.querySelector('[data-testid="previa-do-aluno"]');
    if (!tela) return { pagina: document.documentElement.scrollWidth, janela: innerWidth, fora: ['sem a tela da prévia'] };
    const caixa = tela.getBoundingClientRect();
    const fora: string[] = [];
    for (const el of Array.from(tela.querySelectorAll('*'))) {
      if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
      const e = getComputedStyle(el);
      if (e.display === 'none' || e.visibility === 'hidden' || e.position === 'fixed') continue;
      let emRolagem = false;
      for (let p = el.parentElement; p && p !== tela; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === 'auto' || ox === 'scroll') { emRolagem = true; break; }
      }
      if (emRolagem) continue;
      // Só o que se vê (texto próprio, mídia, borda ou fundo), como o `cortaNaBorda`: o envoltório invisível não conta.
      const transparente = (cor: string) => cor === 'transparent' || /rgba\(.*,\s*0\)$/.test(cor);
      const texto = Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && !!n.textContent?.trim());
      const midia = ['img', 'svg', 'input', 'textarea', 'video', 'canvas'].includes(el.tagName.toLowerCase());
      const borda = ['top', 'right', 'bottom', 'left'].some((l) => parseFloat(e.getPropertyValue(`border-${l}-width`)) > 0 && !transparente(e.getPropertyValue(`border-${l}-color`)));
      if (!texto && !midia && !borda && transparente(e.backgroundColor)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.left < caixa.left - 1 || r.right > caixa.right + 1) fora.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 30)}" de ${Math.round(r.left - caixa.left)} a ${Math.round(r.right - caixa.left)} (tela de ${Math.round(caixa.width)})`);
    }
    return { pagina: document.documentElement.scrollWidth, janela: innerWidth, fora: fora.slice(0, 5) };
  });
  expect(r.pagina, 'rolagem horizontal na página').toBeLessThanOrEqual(r.janela);
  expect(r.fora, 'peças que passam da borda da tela da prévia').toEqual([]);
}

/**
 * Marca o cartão da "Carga de trabalho de hoje" (o primeiro ancestral do título com borda e canto) e devolve a caixa dele e
 * a da tela da prévia. Atributo só do teste, no DOM da página.
 */
async function marcarCartaoDasPlacas(page: Page) {
  return page.evaluate(() => {
    const tela = document.querySelector('[data-testid="previa-do-aluno"]');
    const titulo = Array.from(tela?.querySelectorAll('h1, h2, h3, [role="heading"]') ?? []).find((h) => h.textContent?.trim() === 'Qual carga vai usar hoje na série de trabalho?');
    for (let el = titulo?.parentElement ?? null; el && el !== tela; el = el.parentElement) {
      const e = getComputedStyle(el);
      if (parseFloat(e.borderTopWidth) > 0 && parseFloat(e.borderTopLeftRadius) > 0) {
        el.setAttribute('data-e2e-cartao', 'placas');
        const c = el.getBoundingClientRect();
        const t = tela!.getBoundingClientRect();
        return { cartao: { left: c.left, right: c.right, top: c.top, bottom: c.bottom }, tela: { left: t.left, right: t.right } };
      }
    }
    return null;
  });
}

/**
 * O balão do ⓘ: mora num portal fora da folha (`ui/Balao`, PR #360), leva `data-balao` e só um fica aberto por vez.
 * Devolve a caixa dele, a do ⓘ e os pontos encobertos.
 */
function medirBalao(botao: Locator) {
  return botao.evaluate((b) => {
    const balao = document.querySelector('[data-balao]');
    const r = balao?.getBoundingClientRect() ?? null;
    const rb = b.getBoundingClientRect();
    const encobertos: string[] = [];
    if (balao && r) {
      for (const [fx, fy] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const x = r.left + 6 + fx * (r.width - 12);
        const y = r.top + 6 + fy * (r.height - 12);
        const el = document.elementFromPoint(x, y);
        if (!el || !balao.contains(el)) encobertos.push(`(${Math.round(x)}, ${Math.round(y)}): ${el ? el.tagName.toLowerCase() : 'fora da janela'}`);
      }
    }
    return {
      balao: r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null,
      botao: { top: rb.top, bottom: rb.bottom },
      texto: balao?.textContent ?? '',
      janela: { largura: innerWidth, altura: innerHeight },
      encobertos,
    };
  });
}

async function capturar(page: Page, nome: string) {
  await page.screenshot({ path: test.info().outputPath(`${nome}.png`) });
  if (BASE) await page.screenshot({ path: `${BASE}/${nome}.png` });
}

for (const tamanho of TAMANHOS) {
  const sufixo = `${tamanho.width}x${tamanho.height}`;

  test(`(${sufixo}) prévia do treino com o Leg press em placas: cartão em placas, guia em placas, sem vazar nem faixa vazia, só GET`, async ({ page }) => {
    await page.setViewportSize(tamanho);
    const { naoTratadas, errosDaPagina } = await abrirApi(page);
    const { folha, escritas, pedidos } = await abrirOExercicio(page);

    // A escolha do aluno chegou: a base do dia é em placas, nunca em kg.
    await expect(baseEmPlacas(folha)).toBeVisible();
    await expect(baseEmKg(folha)).toHaveCount(0);
    expect(pedidos).toContain(`GET /api/alunos/${ALUNO_ID}/placas`);
    await nadaVaza(page);
    await capturar(page, `previa-placas-${sufixo}`);

    // 8 placas de 7,5 kg = 60 kg (só na memória da prévia); o aquecimento a 50% sai dessa base: 30 kg = 4 placas.
    await baseEmPlacas(folha).fill('8');
    await expect(folha.getByText(/≈ 60 kg \(placa de 7,5 kg\)/)).toBeVisible();
    await expect(folha.getByTestId('serie-leg-aq')).toContainText(/4\s*placas/);
    await nadaVaza(page);

    const cartao = await marcarCartaoDasPlacas(page);
    expect(cartao, 'cartão da carga de trabalho de hoje').not.toBeNull();
    expect(cartao!.cartao.left).toBeGreaterThanOrEqual(cartao!.tela.left - 1);
    expect(cartao!.cartao.right).toBeLessThanOrEqual(cartao!.tela.right + 1);
    const vazio = await maiorVazioNosCartoes(page, '[data-e2e-cartao="placas"]');
    // Os outros cartões da prévia só vão ao registro (não são o assunto deste teste).
    const outros = await maiorVazioNosCartoes(page, '[data-testid="previa-do-aluno"] [data-testid="cartao"]');
    console.log(`[medida] prévia em placas ${sufixo}: cartão ${JSON.stringify(cartao)}, vazio no cartão das placas ${JSON.stringify(vazio)}, maior vazio nos outros ${JSON.stringify(outros)}`);
    expect(vazio.vazio, `faixa vazia dentro do cartão "${vazio.cartao}"`).toBeLessThanOrEqual(VAZIO_MAXIMO_NO_CARTAO);
    await capturar(page, `previa-placas-60kg-${sufixo}`);

    expect(escritas).toEqual([]);
    expect(pedidos.filter((p) => p.includes('/api/aluno/'))).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`(${sufixo}) prévia: o ⓘ do "Próximo" com nome longo no rodapé da folha abre o balão inteiro na janela, por cima e sem cobrir o ⓘ`, async ({ page }) => {
    await page.setViewportSize(tamanho);
    const { naoTratadas, errosDaPagina } = await abrirApi(page);
    const { folha } = await abrirOExercicio(page);
    const botao = folha.getByRole('button', { name: 'Ver nome completo do próximo exercício', exact: true });
    await expect(botao).toBeVisible();
    await botao.click();
    // A regra única do PR #360 (`dominio/lugarDoBalao`): o balão abre embaixo e só vira para cima quando não cabe na janela
    // (ele mora fora da folha, então o fim da folha não conta). Até 800 px de altura a folha vai ao pé da janela.
    const ladoEsperado = tamanho.height <= 800 ? 'acima' : 'abaixo';
    await expect.poll(async () => {
      const m = await medirBalao(botao);
      if (!m.balao) return 'fechado';
      if (m.balao.bottom <= m.botao.top + 0.5) return 'acima';
      return m.balao.top >= m.botao.bottom - 0.5 ? 'abaixo' : 'sobre o ⓘ';
    }, { message: 'lado do balão' }).toBe(ladoEsperado);
    const m = await medirBalao(botao);
    console.log(`[medida] ⓘ do próximo na prévia ${sufixo}: ${JSON.stringify(m)}`);
    expect(m.balao!.top).toBeGreaterThanOrEqual(0);
    expect(m.balao!.left).toBeGreaterThanOrEqual(0);
    expect(m.balao!.right).toBeLessThanOrEqual(m.janela.largura);
    expect(m.balao!.bottom).toBeLessThanOrEqual(m.janela.altura);
    expect(m.encobertos, 'partes do balão cortadas pela folha ou cobertas').toEqual([]);
    expect(m.texto.replace(/\s+/g, ' ').trim()).toBe(NOME_DO_PROXIMO);
    await capturar(page, `previa-dica-proximo-${sufixo}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('(1920x1080) as placas do aluno não carregam (500): a prévia segue em kg, sem erro na tela', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const { naoTratadas, errosDaPagina } = await abrirApi(page, { [`GET /alunos/${ALUNO_ID}/placas`]: erroApi(500, 'Erro.') });
  const { folha } = await abrirOExercicio(page);
  await expect(baseEmKg(folha)).toBeVisible();
  await expect(baseEmPlacas(folha)).toHaveCount(0);
  await nadaVaza(page);
  await capturar(page, 'previa-placas-erro-1920x1080');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});
