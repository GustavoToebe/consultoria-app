import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ComoEuTrabalho, FonteDoAgente, SugestaoDoAgente } from '../src/api/tipos';
import { abrir, capturar, CONFIGURACAO, PERMISSOES, type Opcoes } from './agente-treinador.dados';
import { erroApi, json, type RespostasApi } from './api-falsa';
import { medirColunasQueAcabamCedo } from './sem-faixa-vazia/colunas';
import { medirFaixasInternas } from './sem-faixa-vazia/faixas';
import { limiteDeSobra, medirSobra } from './sem-faixa-vazia/medida';
import { cortaNaBorda } from './sem-faixa-vazia/sem-rolagem-horizontal';

/**
 * Configurações › Assistente de IA, a explicação das três abas (`docs/planos/assistente-explicado-28-12.md`): na página com a aba
 * vazia, na folha "Como funciona" com conteúdo. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const GRAVA = [...PERMISSOES, 'MARCA_ALTERAR'];
const FRASE_DO_CPF = /CPF, e-mail, telefone, CEP e nome completo de aluno saem antes de guardar/;
const RECUSADA = /A recusada não volta/;
const SO_VE = 'Quem cuida da marca da consultoria pode adicionar.';
const ABAS = [
  { aba: 'fontes', titulo: 'Fontes', vazio: 'Nenhuma fonte', cheio: '1 fonte', cartoes: ['Como funciona', 'O que vale a pena enviar', 'O que acontece com o arquivo', 'Na prática'] },
  { aba: 'trabalho', titulo: 'Como eu trabalho', vazio: '0 de 100 combinados', cheio: '2 de 100 combinados', cartoes: ['Comece por aqui', 'Fonte ou combinado?', 'Combinados que ajudam'] },
  { aba: 'percebeu', titulo: 'O que o Over percebeu', vazio: 'Nada novo', cheio: '1 sugestão', cartoes: ['Como funciona', 'De onde vem', 'Como aparece'] },
] as const;
type Aba = (typeof ABAS)[number]['aba'];

const FONTE: FonteDoAgente = {
  id: '60000001-0000-4000-8000-000000000000', versao: 1, nome: 'Método fictício', tipo: 'PDF', situacao: 'PRONTA', motivo: null, resumo: 'Resumo fictício do volume da semana.', resumoPendente: false, perguntas: [],
  usarEmTreinos: true, usarEmDietas: true, usarEmPosts: false, ligada: true, paginas: 12, caracteres: 18200, creditosGastos: 1, trechosBloqueados: 0, nomesAConferir: 0,
  enviadaEm: '2026-12-24T15:00:00Z', confirmadaPor: 'Treinador Fictício', confirmadaEm: '2026-12-24T15:00:00Z',
};
const SUGESTAO: SugestaoDoAgente = { id: '80000001-0000-4000-8000-000000000000', secao: 'DIETA', texto: 'Quatro refeições por dia', motivo: 'Visto em 9 de 12 alunos', origem: 'PLANOS' };
const TITULOS = [['DIVISAO', 'Divisão de treino'], ['VOLUME', 'Volume e séries'], ['DESCANSO', 'Descanso'], ['TECNICAS', 'Técnicas'], ['EXERCICIOS', 'Exercícios preferidos e evitados'], ['DIETA', 'Dieta'],
  ['JEITO_DE_FALAR', 'Jeito de falar com o aluno'], ['OUTROS', 'Outros']] as const;
const metodo = (cheio: boolean): ComoEuTrabalho => ({
  secoes: TITULOS.map(([secao, titulo]) => ({ secao, titulo, texto: cheio && secao === 'VOLUME' ? 'Três séries nos isolados\nQuatro nos compostos' : '', versao: 'v0' })), total: cheio ? 2 : 0, maximo: 100,
  comecoRapido: [
    { secao: 'VOLUME', pergunta: 'Quantas séries por exercício?', opcoes: ['3 séries por exercício', '4 séries nos compostos e 3 nos isolados', '2 séries até a falha'] },
    { secao: 'DESCANSO', pergunta: 'Quanto de descanso?', opcoes: ['60 a 90 segundos', '2 minutos nos compostos e 60 segundos nos isolados', '3 minutos'] },
    { secao: 'DIETA', pergunta: 'Como você troca alimentos?', opcoes: ['Só do mesmo grupo', 'Troca de alimento só por outro do mesmo grupo', 'Livre'] },
  ],
});
const rotas = (cheio: boolean): RespostasApi => ({
  'GET /agente/fontes': { corpo: cheio ? [FONTE] : [] },
  'GET /agente/fontes/{id}': { corpo: { fonte: FONTE, ocultado: {}, nomesAConferir: [], trechos: [] } },
  'GET /agente/como-eu-trabalho': { corpo: metodo(cheio) },
  'GET /agente/sugestoes': { corpo: { ativas: true, itens: cheio ? [SUGESTAO] : [] } },
});

const abrirAba = (page: Page, aba: Aba, cheio: boolean, o: Partial<Opcoes> & { largura: number }) =>
  abrir(page, { permissoes: GRAVA, caminho: aba === 'fontes' ? CONFIGURACAO : `${CONFIGURACAO}?aba=${aba}`, ...o, rotas: { ...rotas(cheio), ...o.rotas } });
const tela = (page: Page) => page.getByTestId('configuracao-do-agente');
const doTopo = (page: Page) => tela(page).getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Como o Over aprende com você' }) });
const bloco = (onde: Page | Locator, titulo: string) => onde.getByRole('button', { name: new RegExp(`^\\d\\. ${titulo}\\.`) });
const comoFunciona = (page: Page) => page.getByRole('button', { name: /^Como funciona/ });
const folhaComoFunciona = (page: Page) => page.getByRole('dialog', { name: /^Como funciona/ });
const topoDe = async (l: Locator) => (await l.boundingBox())!.y;

for (const largura of [390, 1280]) {
  test.describe(`Assistente explicado em ${largura} px`, () => {
    for (const { aba, titulo, vazio, cheio, cartoes } of ABAS) {
      test(`${titulo} vazia: a explicação está na página, com a situação das três no topo`, async ({ page }) => {
        const api = await abrirAba(page, aba, false, { largura });
        for (const a of ABAS) await expect(bloco(doTopo(page), a.titulo)).toHaveAccessibleName(new RegExp(a.vazio));
        await expect(bloco(doTopo(page), titulo)).toHaveAttribute('aria-current', 'true');
        await expect(doTopo(page).locator('[aria-current]')).toHaveCount(1);
        await expect(page.getByText(vazio, { exact: true })).toHaveCount(1);
        for (const c of cartoes) await expect(tela(page).getByRole('heading', { name: c, exact: true })).toBeVisible();
        await expect(comoFunciona(page)).toHaveCount(0);
        await capturar(page, `explicado-${aba}-vazia-${largura}`, true);
        expect(api.errosDaPagina).toEqual([]);
      });

      test(`${titulo} com conteúdo: a explicação vai para a folha`, async ({ page }) => {
        const api = await abrirAba(page, aba, true, { largura });
        await expect(page.getByText(cheio, { exact: true })).toHaveCount(1);
        for (const c of cartoes) await expect(tela(page).getByRole('heading', { name: c, exact: true })).toHaveCount(0);
        await capturar(page, `explicado-${aba}-cheia-${largura}`, true);
        await comoFunciona(page).click();
        const folha = folhaComoFunciona(page);
        for (const c of cartoes.filter((c) => c !== 'Como funciona')) await expect(folha.getByRole('heading', { name: c, exact: true })).toBeVisible();
        await capturar(page, `explicado-${aba}-folha-${largura}`, true);
        await folha.getByRole('button', { name: 'Fechar' }).click();
        await expect(folha).toHaveCount(0);
        await expect(comoFunciona(page)).toBeFocused();
        expect(api.errosDaPagina).toEqual([]);
      });

      test(`${titulo}: quem só vê lê a explicação sem botão de agir`, async ({ page }) => {
        await abrirAba(page, aba, false, { largura, permissoes: PERMISSOES });
        for (const c of cartoes) await expect(tela(page).getByRole('heading', { name: c, exact: true })).toBeVisible();
        await expect(tela(page).getByText(SO_VE)).toHaveCount(1);
        await expect(tela(page).getByText(/^(Adicionar fontes|Começo rápido|Aceitar|Editar|Recusar)$/)).toHaveCount(0);
        await expect(tela(page).getByRole('switch')).toHaveCount(0);
        await capturar(page, `explicado-${aba}-leitura-${largura}`, true);
      });
    }

    test('"Entendi" recolhe, continua recolhido depois de recarregar, e "Como funciona" traz de volta', async ({ page }) => {
      await abrirAba(page, 'fontes', false, { largura });
      await page.getByRole('button', { name: /^Entendi/ }).click();
      await expect(doTopo(page)).toHaveCount(0);
      await expect(comoFunciona(page)).toBeFocused();
      await capturar(page, `explicado-recolhido-${largura}`);
      await page.reload();
      await expect(page.getByText('Nenhuma fonte ainda')).toBeVisible();
      await expect(doTopo(page)).toHaveCount(0);
      // Vale para as três abas.
      await page.getByRole('tab', { name: 'O que o Over percebeu' }).click();
      await expect(page.getByText('Nada novo por enquanto')).toBeVisible();
      await expect(doTopo(page)).toHaveCount(0);
      await comoFunciona(page).click();
      await expect(doTopo(page)).toBeVisible();
      await page.reload();
      await expect(doTopo(page)).toBeVisible();
    });

    test('recolhido e com conteúdo: a contagem fica na lista, e a folha leva os blocos e mostra o cartão de novo', async ({ page }) => {
      await abrirAba(page, 'trabalho', true, { largura });
      await page.getByRole('button', { name: /^Entendi/ }).click();
      await expect(page.getByText('2 de 100 combinados', { exact: true })).toHaveCount(1);
      await comoFunciona(page).click();
      await bloco(folhaComoFunciona(page), 'O que o Over percebeu').click();
      await expect(page).toHaveURL(/aba=percebeu/);
      await expect(page.getByText('Sugestões · 1')).toBeVisible();
      await comoFunciona(page).click();
      await folhaComoFunciona(page).getByRole('button', { name: 'Mostrar na página' }).click();
      await expect(folhaComoFunciona(page)).toHaveCount(0);
      await expect(doTopo(page)).toBeVisible();
    });

    test('tocar num bloco abre a aba dele', async ({ page }) => {
      await abrirAba(page, 'fontes', false, { largura });
      await bloco(doTopo(page), 'O que o Over percebeu').click();
      await expect(page).toHaveURL(/aba=percebeu/);
      await expect(page.getByRole('tab', { name: 'O que o Over percebeu' })).toHaveAttribute('aria-selected', 'true');
      await bloco(doTopo(page), 'Fontes').click();
      await expect(page).not.toHaveURL(/aba=/);
      await expect(page.getByText('Nenhuma fonte ainda')).toBeVisible();
    });

    test('número que não carrega: o bloco aparece sem ele, sem erro na tela', async ({ page }) => {
      const erro = erroApi(500, 'Erro interno.');
      await abrirAba(page, 'fontes', false, { largura, rotas: { 'GET /agente/como-eu-trabalho': erro, 'GET /agente/sugestoes': erro } });
      await expect(page.getByText('Nenhuma fonte ainda')).toBeVisible();
      await expect(bloco(doTopo(page), 'Como eu trabalho')).toHaveAccessibleName('2. Como eu trabalho. O que vale em toda conversa. Os combinados da sua consultoria. “Nos meus posts” vale só nos posts.');
      await expect(bloco(doTopo(page), 'O que o Over percebeu')).not.toHaveAccessibleName(/Nada novo/);
      await expect(page.getByText(/Não foi possível|Erro interno/)).toHaveCount(0);
    });

    test('cada informação aparece uma vez: CPF na página e nunca na janela, a recusada num lugar só', async ({ page }) => {
      await abrirAba(page, 'fontes', false, { largura });
      await expect(page.getByText(FRASE_DO_CPF)).toHaveCount(1);
      await expect(page.getByText(/10 MB|Até 100 fontes/)).toHaveCount(0);
      await page.getByRole('button', { name: 'Adicionar fontes' }).click();
      const janela = page.getByRole('dialog', { name: 'Adicionar fontes' });
      await expect(janela.getByText(/10 MB por arquivo/)).toBeVisible();
      await expect(janela.getByText('O resumo gasta créditos de IA. Sem créditos, a fonte entra sem ele.')).toBeVisible();
      await expect(janela.getByText(/CPF/)).toHaveCount(0);
      await janela.getByRole('button', { name: 'Cancelar' }).click();
      await page.getByRole('tab', { name: 'Como eu trabalho' }).click();
      await expect(page.getByText('Começo rápido', { exact: true })).toHaveCount(1);
      await page.getByRole('tab', { name: 'O que o Over percebeu' }).click();
      await expect(page.getByText(RECUSADA)).toHaveCount(1);
    });

    test('com sugestões, "A recusada não volta" fica só no cartão da lista', async ({ page }) => {
      await abrirAba(page, 'percebeu', true, { largura });
      await expect(page.getByText(RECUSADA)).toHaveCount(1);
      await comoFunciona(page).click();
      await expect(folhaComoFunciona(page).getByText('Aceitar, editar ou recusar.')).toBeVisible();
      await expect(folhaComoFunciona(page).getByText(RECUSADA)).toHaveCount(0);
    });

    test('o link da janela abre a explicação, e ao voltar arquivos, texto e escolhas continuam lá', async ({ page }) => {
      await abrirAba(page, 'fontes', false, { largura, rotas: {
        'POST /agente/fontes/previsao': (_p, r) => json(r, { tipo: 'IMAGEM', precisaDoProvedor: true, paginas: null, creditosPrevistos: 3, creditosDisponiveis: 130, envioPermitido: true }),
      } });
      await page.getByRole('button', { name: 'Adicionar fontes' }).click();
      const janela = page.getByRole('dialog', { name: 'Adicionar fontes' });
      const [seletor] = await Promise.all([page.waitForEvent('filechooser'), janela.getByRole('button', { name: 'Escolher arquivos' }).click()]);
      await seletor.setFiles([{ name: 'quadro.png', mimeType: 'image/png', buffer: Buffer.alloc(32, 'a') }]);
      await expect(janela.getByText('1 arquivo vai inteiro ao provedor de IA')).toBeVisible();
      await janela.getByRole('radio', { name: 'Colar texto' }).click();
      await janela.getByRole('textbox', { name: 'Texto', exact: true }).fill('Três séries nos isolados.');
      await janela.getByRole('button', { name: 'Dietas' }).click();
      await janela.getByRole('checkbox', { name: 'Posso usar este material' }).click();
      await capturar(page, `explicado-janela-${largura}`);
      await janela.getByRole('button', { name: 'O que acontece com o arquivo' }).click();
      const explicacao = page.getByRole('dialog', { name: 'O que acontece com o arquivo' });
      await expect(explicacao.getByText(FRASE_DO_CPF)).toBeVisible();
      await capturar(page, `explicado-janela-explicacao-${largura}`);
      // Voltar do aparelho no celular, Esc no PC: fecha só a de cima, sem perguntar nada.
      if (largura < 1280) await page.goBack(); else await page.keyboard.press('Escape');
      await expect(explicacao).toHaveCount(0);
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
      await expect(janela.getByRole('textbox', { name: 'Texto', exact: true })).toHaveValue('Três séries nos isolados.');
      await expect(janela.getByRole('checkbox', { name: 'Posso usar este material' })).toBeChecked();
      await expect(janela.getByRole('button', { name: 'Dietas' })).toHaveAttribute('aria-pressed', 'false');
      await expect(janela.getByRole('button', { name: 'Treinos' })).toHaveAttribute('aria-pressed', 'true');
      await janela.getByRole('radio', { name: 'Arquivos' }).click();
      await expect(janela.getByText('quadro.png')).toBeVisible();
      await expect(janela.getByText('1 arquivo vai inteiro ao provedor de IA')).toBeVisible();
    });

    test('a fonte sem nenhum uso pede para escolher onde usar, e Posts é uma das opções', async ({ page }) => {
      const corpos: unknown[] = [];
      const antiga = { ...FONTE, usarEmTreinos: false, usarEmDietas: false, usarEmPosts: false, perguntas: ['Quantas séries por semana?'] };
      await abrirAba(page, 'fontes', true, { largura, rotas: {
        'GET /agente/fontes': { corpo: [antiga] }, 'GET /agente/fontes/{id}': { corpo: { fonte: antiga, ocultado: {}, nomesAConferir: [], trechos: [] } },
        'PUT /agente/fontes/{id}': (p, r) => { corpos.push(p.corpo); return json(r, { ...antiga, ...(p.corpo as object), versao: 2 }); },
      } });
      await expect(page.getByRole('list', { name: 'Fontes' }).getByText('Escolha onde usar')).toBeVisible();
      if (largura < 1280) await page.getByRole('button', { name: /^Método fictício/ }).click();
      const detalhe = largura < 1280 ? page.getByRole('dialog', { name: /^Método fictício/ }) : page.getByTestId('detalhe-da-fonte');
      await expect(detalhe.getByText('Escolha onde usar: sem isso, o Over não a usa.')).toBeVisible();
      await capturar(page, `explicado-sem-uso-${largura}`);
      await detalhe.getByRole('button', { name: 'Posts' }).click();
      await expect(page.getByText(/Escolha onde usar/)).toHaveCount(0);
      await expect.poll(() => corpos.at(-1)).toMatchObject({ usarEmTreinos: false, usarEmDietas: false, usarEmPosts: true });
      // Só de Posts a conversa não a consulta: as perguntas que a abrem ficam de fora.
      await expect(page.getByText('Perguntas para começar')).toHaveCount(0);
      await detalhe.getByRole('button', { name: 'Treinos' }).click();
      await expect(detalhe.getByText('Perguntas para começar')).toBeVisible();
    });

    test('o exemplo da sugestão é só desenho: sem foco, sem toque e fora do leitor de tela', async ({ page }) => {
      const api = await abrirAba(page, 'percebeu', false, { largura });
      const exemplo = page.getByTestId('sugestao-de-exemplo');
      await expect(exemplo.getByText('Aceitar', { exact: true })).toBeVisible();
      await expect(exemplo.getByRole('button')).toHaveCount(0);
      expect(await exemplo.locator('button, [role="button"], [tabindex="0"]').evaluateAll((bs) => bs.filter((b) => !b.closest('[inert]')).length)).toBe(0);
      expect(api.pedidos.filter((p) => p.metodo !== 'GET' && p.caminho.startsWith('/agente'))).toEqual([]);
    });
  });
}

test('texto não salvo: o bloco pergunta antes de trocar de aba', async ({ page }) => {
  await abrirAba(page, 'trabalho', false, { largura: 1280 });
  const campo = page.getByRole('textbox', { name: /^Combinados de/ });
  await campo.fill('Superior e inferior');
  await bloco(doTopo(page), 'Fontes').click();
  const aviso = page.getByRole('alertdialog');
  await aviso.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(page).toHaveURL(/aba=trabalho/);
  await expect(campo).toHaveValue('Superior e inferior');
  await bloco(doTopo(page), 'Fontes').click();
  await aviso.getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(page.getByText('Nenhuma fonte ainda')).toBeVisible();
});

test('a releitura da entrada na aba não desfaz o que a pessoa tocou enquanto ela vinha', async ({ page }) => {
  let doServidor = { ...FONTE };
  const presas: (() => void)[] = [];
  let leituras = 0;
  await abrirAba(page, 'fontes', true, { largura: 1280, rotas: {
    'GET /agente/fontes': async (_p, r) => {
      const agora = [doServidor];
      leituras += 1;
      if (leituras === 2) await new Promise<void>((solta) => { presas.push(solta); });
      return json(r, agora);
    },
    'PUT /agente/fontes/{id}': (p, r) => { doServidor = { ...doServidor, ...(p.corpo as object), versao: doServidor.versao + 1 }; return json(r, doServidor); },
  } });
  const chave = page.getByRole('switch', { name: 'Ligada: Método fictício' });
  await expect(chave).toBeChecked();
  await page.getByRole('tab', { name: 'Como eu trabalho' }).click();
  await page.getByRole('tab', { name: 'Fontes' }).click();
  await expect.poll(() => presas.length).toBe(1);
  await chave.click();
  await expect.poll(() => doServidor.ligada).toBe(false);
  presas[0]();
  await expect.poll(() => leituras).toBe(3);
  await expect(chave).not.toBeChecked();
  await chave.click();
  await expect.poll(() => doServidor).toMatchObject({ ligada: true, versao: 3 });
});

test('celular: o botão principal está à vista sem rolar, e a ordem é botão, passos, topo e o resto', async ({ page }) => {
  await abrirAba(page, 'fontes', false, { largura: 390 });
  const adicionar = page.getByRole('button', { name: 'Adicionar fontes' });
  await expect(adicionar).toBeInViewport({ ratio: 1 });
  const ordem = [adicionar, tela(page).getByRole('heading', { name: 'Como funciona' }), doTopo(page), tela(page).getByRole('heading', { name: 'O que vale a pena enviar' })];
  const alturas = await Promise.all(ordem.map(topoDe));
  expect(alturas).toEqual([...alturas].sort((a, b) => a - b));
  await page.getByRole('tab', { name: 'Como eu trabalho' }).click();
  await expect(page.getByRole('button', { name: 'Começo rápido' })).toBeInViewport({ ratio: 1 });
});

/** Texto que não cabe na própria caixa: cortado com reticências ou pela borda do cartão. */
const textosCortados = (page: Page) => page.getByTestId('configuracao-do-agente').evaluate((raiz) => [...raiz.querySelectorAll<HTMLElement>('[data-testid="cartao"] *')]
  .filter((e) => e.childElementCount === 0 && e.textContent?.trim() && getComputedStyle(e).display !== 'none')
  .filter((e) => {
    const c = e.closest('[data-testid="cartao"]')!.getBoundingClientRect();
    const r = e.getBoundingClientRect();
    return (getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1) || r.right > c.right + 1 || r.bottom > c.bottom + 1;
  }).map((e) => e.textContent!.slice(0, 40)));
/** Cartões que começam na mesma altura e não terminam juntos. */
const linhasDesiguais = (page: Page) => page.getByTestId('configuracao-do-agente').getByTestId('cartao').evaluateAll((es) => {
  const linhas = new Map<number, number[]>();
  for (const r of es.map((e) => e.getBoundingClientRect())) linhas.set(Math.round(r.top), [...(linhas.get(Math.round(r.top)) ?? []), r.bottom]);
  return [...linhas.values()].filter((b) => Math.max(...b) - Math.min(...b) > 1).length;
});

for (const largura of [390, 1280, 1920, 3440]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`sem rolagem lateral, texto cortado nem faixa vazia em ${largura} px (${tema.toLowerCase()})`, async ({ page }) => {
      for (const cheio of [false, true]) {
        await abrirAba(page, 'fontes', cheio, { largura, tema });
        for (const { aba, titulo, cartoes } of ABAS) {
          await page.getByRole('tab', { name: titulo }).click();
          await expect(bloco(doTopo(page), titulo)).toHaveAttribute('aria-current', 'true');
          await expect(tela(page).getByText(cheio ? { fontes: 'Método fictício', trabalho: 'Três séries nos isolados', percebeu: SUGESTAO.texto }[aba] : cartoes[1], { exact: true }).first()).toBeVisible();
          if (cheio && aba === 'fontes' && largura >= 1280) await expect(page.getByTestId('detalhe-da-fonte').getByText('Resumo fictício do volume da semana.')).toBeVisible();
          const onde = `${aba} ${cheio ? 'com conteúdo' : 'vazia'}`;
          await capturar(page, `explicado-larguras-${aba}-${cheio ? 'cheia' : 'vazia'}-${largura}-${tema}`, true);
          // A grade nasce em uma coluna e se divide depois de medida.
          await expect(async () => {
            expect(await cortaNaBorda(page), onde).toBeNull();
            expect(await textosCortados(page), onde).toEqual([]);
            if (largura < 1280) return;
            const sobra = (await medirSobra(page))!;
            expect(Math.max(sobra.esquerda, sobra.direita), `${onde}: ${sobra.maisADireita}`).toBeLessThanOrEqual(limiteDeSobra(sobra.area));
            expect((await medirFaixasInternas(page))?.faixas, onde).toEqual([]);
            if (cheio) return;
            expect(await linhasDesiguais(page), onde).toBe(0);
            expect(await medirColunasQueAcabamCedo(page), onde).toEqual([]);
          }).toPass({ timeout: 10_000 });
        }
      }
    });
  }
}
