import { expect, test, type Page } from '@playwright/test';

import type { LayoutDeEnvio, LayoutRequest } from '../src/api/layouts';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { layout } from './layouts-e-contratos-falsos';

/**
 * Editar layout reorganizado (pedido de 11/12, `docs/planos/editar-layout-reorganizado-11-12.md`), em 1280, 1920 e 390 px:
 * cabeçalho dos editores (trilha, "● Salvo"/"Alterações não salvas", Voltar e Salvar), Identificação em grade, as três
 * colunas (Mensagem, Prévia, Tags) com a mesma altura, destaque das tags no campo (a desconhecida em âmbar, sem mexer no
 * Salvar), prévia do WhatsApp com a formatação, "Inserir tag", salvar e recarregar, sair sem salvar. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const JANELAS = [
  { largura: 1280, altura: 720 },
  { largura: 1920, altura: 1080 },
  { largura: 390, altura: 844 },
] as const;
const PERM = [...PERMISSOES_TREINADOR, 'LAYOUT_LER', 'LAYOUT_ALTERAR'];
const TEXTO = 'Olá, *#PESSOA.PRIMEIRO_NOME#*!\nSeu contrato _#CONTRATO.TITULO#_ está pronto.';

const inicial = (): LayoutDeEnvio[] => [
  layout(1, { nome: 'Assinatura de contrato', tipoLayout: 'CONTRATO', conteudo: TEXTO, padrao: true }),
  layout(2, { nome: 'Boas-vindas por e-mail', tipoLayout: 'BOAS_VINDAS_ACESSO', tipoEnvio: 'EMAIL', conteudo: '<p>Olá, <strong>#PESSOA.PRIMEIRO_NOME#</strong>.</p>' }),
  layout(3, { nome: 'Agenda impressa', tipoLayout: 'AGENDA', tipoEnvio: 'IMPRESSAO', conteudo: '<p>Compromisso: #COMPROMISSO.DATA#</p>' }),
];

/** Abre a lista com uma API que guarda o que o PUT grava (para o "salvar, recarregar e conferir"). */
async function abrir(page: Page, janela: { largura: number; altura: number }) {
  await page.setViewportSize({ width: janela.largura, height: janela.altura });
  const todos = inicial();
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERM })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /layouts': (_p, r) => json(r, todos),
    'PUT /layouts/{id}': (p, r) => {
      const i = todos.findIndex((l) => p.caminho.endsWith(l.id));
      todos[i] = { ...todos[i], ...(p.corpo as LayoutRequest), versao: todos[i].versao + 1 } as LayoutDeEnvio;
      return json(r, todos[i]);
    },
  });
  await page.goto('/treinador/layouts');
  await expect(page.getByRole('heading', { level: 1, name: 'Layouts' })).toBeVisible();
  return api;
}

async function abrirLayout(page: Page, nome: string) {
  await page.getByRole('button', { name: `Abrir layout ${nome}` }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Editar layout' })).toBeVisible();
}

/** O "Voltar" com texto do editor (no celular a seta do cabeçalho tem o mesmo nome). */
const voltar = (page: Page) => page.getByRole('button', { name: 'Voltar', exact: true }).filter({ hasText: 'Voltar' });
const mensagem = (page: Page) => page.getByLabel('Mensagem do WhatsApp');

/** Estilo do trecho da camada espelhada (atrás do campo) que tem exatamente este texto. */
async function destaqueDe(page: Page, texto: string) {
  return page.evaluate((t) => {
    const el = [...document.querySelectorAll<HTMLElement>('[aria-hidden="true"] span, [aria-hidden="true"] div')]
      .find((e) => e.textContent === t && e.children.length === 0);
    if (!el) return null;
    const s = getComputedStyle(el);
    // O texto que se lê é o do campo: no meio do destaque, quem está por cima é o `textarea` (o espelho fica atrás). O espelho
    // não recebe o ponteiro (`pointer-events: none`), então liga-se o ponteiro nele só para a medida.
    const camada = el.closest<HTMLElement>('[aria-hidden="true"]');
    const todos = camada ? [camada, ...camada.querySelectorAll<HTMLElement>('*')] : [];
    for (const no of todos) no.style.setProperty('pointer-events', 'auto', 'important');
    const r = el.getClientRects()[0];
    const porCima = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.tagName : null;
    for (const no of todos) no.style.removeProperty('pointer-events');
    return { fundo: s.backgroundColor, sublinhado: s.textDecorationLine, corDoSublinhado: s.textDecorationColor, porCima };
  }, texto);
}

for (const janela of JANELAS) {
  const largo = janela.largura >= 1280;
  test.describe(`Editar layout em ${janela.largura} px`, () => {
    test('cabeçalho dos editores e Identificação: nome, tipos, Ativo e Padrão vão no PUT', async ({ page }) => {
      const api = await abrir(page, janela);
      await abrirLayout(page, 'Assinatura de contrato');
      if (largo) {
        const trilha = page.getByRole('navigation', { name: 'Trilha' });
        await expect(trilha.getByText('Configurações')).toBeVisible();
        await expect(trilha.getByText('Layouts')).toBeVisible();
      }
      await expect(page.getByText('Salvo', { exact: true })).toBeVisible();

      await page.getByLabel('Nome do layout').fill('Assinatura do contrato anual');
      await expect(page.getByText('Alterações não salvas')).toBeVisible();
      // Rótulo em cima, valor no campo; o nome acessível continua "Rótulo: valor. Escolher.".
      await page.getByRole('button', { name: /^Tipo de layout \*: Contratos/ }).click();
      // "Alunos (geral)" também oferece as tags de contrato do texto (outro tipo cairia na regra de tag não permitida).
      await page.getByRole('dialog').getByRole('radio', { name: 'Alunos (geral)', exact: true }).click();
      await expect(page.getByRole('button', { name: /^Tipo de layout \*: Alunos \(geral\)/ })).toBeVisible();

      // Inativo não pode ser padrão: o interruptor dá lugar ao motivo.
      await page.getByRole('switch', { name: 'Ativo' }).click();
      await expect(page.getByRole('switch', { name: 'Padrão' })).toHaveCount(0);
      await expect(page.getByText('Só um layout ativo pode ser o padrão.')).toBeVisible();
      await page.getByRole('switch', { name: 'Ativo' }).click();
      await expect(page.getByRole('switch', { name: 'Padrão' })).not.toBeChecked();
      await page.getByRole('switch', { name: 'Padrão' }).click();

      // Trocar o envio com texto pergunta se converte a formatação.
      await page.getByRole('button', { name: /^Tipo de envio \*: WhatsApp/ }).click();
      await page.getByRole('dialog').getByRole('radio', { name: 'E-mail', exact: true }).click();
      await page.getByRole('button', { name: 'Converter conteúdo' }).click();
      await expect(page.getByRole('textbox', { name: 'Conteúdo do e-mail' })).toContainText('está pronto.');

      await page.getByRole('button', { name: 'Salvar layout' }).click();
      await expect(page.getByText('Layout salvo.')).toBeVisible();
      const put = api.pedidos.find((p) => p.metodo === 'PUT');
      expect(put?.corpo).toMatchObject({
        nome: 'Assinatura do contrato anual', tipoLayout: 'ALUNO_GERAL', tipoEnvio: 'EMAIL', ativo: true, padrao: true, versao: 1,
      });
      expect((put?.corpo as LayoutRequest).conteudo).toContain('<strong>#PESSOA.PRIMEIRO_NOME#</strong>');
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('tag pela lista e pelo "Inserir tag", destaque no campo, tag desconhecida sem travar o Salvar e prévia ao vivo', async ({ page }) => {
      const api = await abrir(page, janela);
      await abrirLayout(page, 'Assinatura de contrato');
      const campo = mensagem(page);

      // Destaque das tags conhecidas atrás do texto (fundo de ação).
      const conhecida = await destaqueDe(page, '#PESSOA.PRIMEIRO_NOME#');
      expect(conhecida?.fundo).not.toBe('rgba(0, 0, 0, 0)');
      expect(conhecida?.sublinhado).not.toContain('underline');
      expect(conhecida?.porCima).toBe('TEXTAREA');

      // Pelo botão "Inserir tag" da barra (abre a mesma lista numa folha), na posição do cursor.
      await campo.fill('Oi ! Até.');
      await campo.press('Home');
      for (let i = 0; i < 3; i++) await campo.press('ArrowRight');
      await page.getByRole('button', { name: 'Inserir tag', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Inserir tag #PESSOA.PRIMEIRO_NOME#: Primeiro nome da pessoa' }).click();
      await expect(campo).toHaveValue('Oi #PESSOA.PRIMEIRO_NOME#! Até.');
      // Logo depois de inserir, a tag nova fica sublinhada na cor de ação por um instante.
      await expect.poll(async () => (await destaqueDe(page, '#PESSOA.PRIMEIRO_NOME#'))?.sublinhado).toContain('underline');

      if (largo) {
        // Pela coluna de tags (grupos recolhíveis, filtro): no fim do texto.
        await campo.press('End');
        const coluna = page.getByTestId('colunas-do-layout');
        await coluna.getByRole('button', { name: /^Contrato, \d+ tags$/ }).click();
        await expect(coluna.getByRole('button', { name: /^Inserir tag #LINK\.CONTRATO#/ })).toHaveCount(0);
        await coluna.getByRole('button', { name: /^Contrato, \d+ tags$/ }).click();
        await coluna.getByLabel('Filtrar tags').fill('link para leitura');
        await coluna.getByRole('button', { name: /^Inserir tag #LINK\.CONTRATO#/ }).click();
        await expect(campo).toHaveValue('Oi #PESSOA.PRIMEIRO_NOME#! Até.#LINK.CONTRATO#');
      }

      // Prévia acompanha o texto, com a formatação do WhatsApp desenhada.
      await campo.fill('*Olá* #PESSOA.PRIMEIRO_NOME#,\n_seu_ ~velho~ ```CÓDIGO```');
      const negrito = page.getByText('Olá', { exact: true });
      await expect(negrito).toBeVisible();
      await expect(negrito).toHaveCSS('font-family', /Bold/);
      await expect(page.getByText('seu', { exact: true })).toHaveCSS('font-style', 'italic');
      await expect(page.getByText('velho', { exact: true })).toHaveCSS('text-decoration-line', 'line-through');
      await expect(page.getByText('CÓDIGO', { exact: true })).toHaveCSS('font-family', /Mono/i);
      await expect(page.getByText(/Mariana,/)).toBeVisible();

      // Tag que o tipo não oferece: âmbar no campo e a nota escrita; o Salvar continua habilitado e a regra de hoje responde.
      await campo.fill('Olá #CONTRATO.MULTA#');
      await expect(page.getByText('Tag desconhecida: não será trocada no envio (#CONTRATO.MULTA#).')).toBeVisible();
      const desconhecida = await destaqueDe(page, '#CONTRATO.MULTA#');
      expect(desconhecida?.sublinhado).toContain('underline');
      const salvar = page.getByRole('button', { name: 'Salvar layout' });
      await expect(salvar).toBeEnabled();
      await salvar.click();
      await expect(page.getByText('Tags não permitidas neste tipo: #CONTRATO.MULTA#.')).toBeVisible();
      expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('salvar, recarregar e conferir; sair com alteração pergunta antes', async ({ page }) => {
      await abrir(page, janela);
      await abrirLayout(page, 'Assinatura de contrato');
      await mensagem(page).fill('Texto *novo* para #PESSOA.PRIMEIRO_NOME#.');
      // Sair com alteração pergunta; "Continuar editando" mantém o texto.
      await voltar(page).click();
      await expect(page.getByText('Sair sem salvar?')).toBeVisible();
      await page.getByRole('button', { name: 'Continuar editando' }).click();
      await expect(mensagem(page)).toHaveValue('Texto *novo* para #PESSOA.PRIMEIRO_NOME#.');

      await page.getByRole('button', { name: 'Salvar layout' }).click();
      await expect(page.getByText('Layout salvo.')).toBeVisible();
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: 'Layouts' })).toBeVisible();
      await abrirLayout(page, 'Assinatura de contrato');
      await expect(mensagem(page)).toHaveValue('Texto *novo* para #PESSOA.PRIMEIRO_NOME#.');
      await expect(page.getByText('Salvo', { exact: true })).toBeVisible();

      // Sem alteração, Voltar não pergunta.
      await voltar(page).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Layouts' })).toBeVisible();
    });

    if (largo) {
      for (const nome of ['Assinatura de contrato', 'Boas-vindas por e-mail', 'Agenda impressa']) {
        test(`as três colunas têm a mesma altura e ocupam a janela (${nome})`, async ({ page }) => {
          await abrir(page, janela);
          await abrirLayout(page, nome);
          const linha = page.getByTestId('colunas-do-layout');
          await expect(linha).toBeVisible();
          await page.waitForTimeout(300);
          const medidas = await linha.evaluate((el) => {
            const fins = [...el.children].map((c) => {
              const painel = (c.firstElementChild ?? c).getBoundingClientRect();
              return { topo: painel.top, fim: painel.bottom };
            });
            return { fins, janela: window.innerHeight, fimDaLinha: el.getBoundingClientRect().bottom };
          });
          expect(medidas.fins).toHaveLength(3);
          const fins = medidas.fins.map((f) => f.fim);
          expect(Math.max(...fins) - Math.min(...fins), `fins: ${fins.join(', ')}`).toBeLessThanOrEqual(4);
          const topos = medidas.fins.map((f) => f.topo);
          expect(Math.max(...topos) - Math.min(...topos)).toBeLessThanOrEqual(4);
          // Janela alta: a linha vai até o fim da janela (menos o recuo de 16); baixa, fica no mínimo e a página rola.
          if (janela.altura >= 1000) expect(Math.abs(medidas.janela - 16 - medidas.fimDaLinha)).toBeLessThanOrEqual(24);
        });
      }

      test('balão da prévia com no máximo 75% da conversa', async ({ page }) => {
        await abrir(page, janela);
        await abrirLayout(page, 'Assinatura de contrato');
        await mensagem(page).fill('Uma mensagem bem comprida para o balão chegar à largura máxima dele na conversa da prévia, '.repeat(3));
        const proporcao = await page.getByText('10:42 ✓✓').evaluate((hora) => {
          let balao = hora.parentElement;
          while (balao && getComputedStyle(balao).backgroundColor === 'rgba(0, 0, 0, 0)') balao = balao.parentElement;
          let conversa = balao?.parentElement ?? null;
          while (conversa && conversa.getBoundingClientRect().width <= (balao?.getBoundingClientRect().width ?? 0) + 1) conversa = conversa.parentElement;
          return balao && conversa ? balao.getBoundingClientRect().width / (conversa.getBoundingClientRect().width - 32) : 0;
        });
        expect(proporcao).toBeGreaterThan(0.6);
        expect(proporcao).toBeLessThanOrEqual(0.76);
      });
    }
  });
}
