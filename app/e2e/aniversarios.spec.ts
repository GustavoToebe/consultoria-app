import { expect, test, type Page } from '@playwright/test';

import type { AniversarianteDoAluno } from '../src/api/aniversariosTipos';
import type { PainelTreinador } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Bloco "Aniversários" do Início do treinador (`docs/planos/aniversarios.md`, T-012 de 25/11): um bloco da grade como os
 * outros, só com ALUNO_LER; iniciais, nome e "Hoje" (selo do bolo), "Amanhã · dia dd/mm" ou "Em N dias · dia dd/mm" (nunca ano nem idade);
 * P mostra 3, M 5 e G 10, e o "Ver todos (N)" abre a lista inteira; sem ninguém na janela, uma linha e o bloco fica. O cartão
 * tem a altura do conteúdo, mesmo ao lado de um bloco mais alto. A janela (Só hoje, 3, 7 ou 15 dias) é a opção do bloco, no
 * ⋯ da edição do Início; o `diasAniversario` antigo das preferências é migrado. Relógio em 19/10/2026. Só dados fictícios.
 */

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 24,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0,
  alunosSemRegistroTotal: 0, alunosSemAcesso: 3, alunosInativos: 3, sessoesConcluidas7Dias: 0,
};

const idDe = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ANIVERSARIANTES: AniversarianteDoAluno[] = [
  { alunoId: idDe(101), nome: 'Aluna Fictícia Um', dia: 19, mes: 10, diasAte: 0, telefone: '(11) 91234-5678' },
  { alunoId: idDe(102), nome: 'Aluno Fictício Dois', dia: 20, mes: 10, diasAte: 1, telefone: '(21) 98765-4321' },
  { alunoId: idDe(103), nome: 'Aluna Fictícia Três', dia: 25, mes: 10, diasAte: 6, telefone: null },
];
/** 12 aniversariantes, um por dia a partir de hoje (19/10 a 30/10). */
const DOZE: AniversarianteDoAluno[] = Array.from({ length: 12 }, (_, i) => ({ alunoId: idDe(200 + i), nome: `Pessoa Fictícia ${String.fromCharCode(65 + i)}`, dia: 19 + i, mes: 10, diasAte: i, telefone: null }));

async function abrir(page: Page, { permissoes = PERMISSOES_TREINADOR, lista = ANIVERSARIANTES, preferencias, falhar }: { permissoes?: string[]; lista?: AniversarianteDoAluno[]; preferencias?: object; falhar?: () => boolean } = {}) {
  await fixarHoje(page);
  if (preferencias) {
    await page.addInitScript(([id, p]) => { if (!localStorage.getItem(`treinos:${id}:preferencias`)) localStorage.setItem(`treinos:${id}:preferencias`, p); }, [TREINADOR.id, JSON.stringify(preferencias)] as const);
  }
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes, perfil: { id: 'p1', nome: 'Treinador', acessoTotal: false } })),
    'GET /painel': { corpo: PAINEL },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /layouts/ativos': { corpo: [] },
    'GET /alunos/aniversariantes': (_p, route) => route.fulfill(falhar?.()
      ? { status: 500, contentType: 'application/json', body: JSON.stringify(erroApi(500, 'Falha.').corpo) }
      : { contentType: 'application/json', body: JSON.stringify(lista) }),
    'GET /alunos/{id}': erroApi(404, 'Não encontrado.', 'NAO_ENCONTRADO'),
  });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
  return api;
}

const pedidosDeAniversario = (pedidos: { caminho: string; busca: URLSearchParams }[]) => pedidos.filter((p) => p.caminho === '/alunos/aniversariantes');
const linhasDoBloco = (page: Page) => page.getByRole('link', { name: /, (hoje|(amanhã|em \d+ dias), [^,]+, \d\d\/\d\d)$/ });
const cartaoDe = (page: Page, titulo: string) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, level: 2, exact: true }) });
const preferenciaGravada = (page: Page) => page.evaluate((id) => JSON.parse(localStorage.getItem(`treinos:${id}:preferencias`) ?? '{}'), TREINADOR.id);

for (const largura of [390, 1280]) {
  test(`o bloco mostra nome e Hoje/Amanhã/dd/mm em ordem, sem ano nem idade, e o nome abre a ficha (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page);
    await expect(page.getByRole('heading', { name: 'Aniversários', level: 2 })).toBeVisible();
    await expect(page.getByText('Hoje e nos próximos 7 dias · Só os meus alunos', { exact: true })).toBeVisible();
    await expect(linhasDoBloco(page)).toHaveText([/Aluna Fictícia Um\s*Hoje/, /Aluno Fictício Dois\s*Amanhã · ter 20\/10/, /Aluna Fictícia Três\s*Em 6 dias · dom 25\/10/]);
    expect(await linhasDoBloco(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))))
      .toEqual(['Aluna Fictícia Um, hoje', 'Aluno Fictício Dois, amanhã, terça-feira, 20/10', 'Aluna Fictícia Três, em 6 dias, domingo, 25/10']);
    // Nunca a idade nem o ano de nascimento.
    await expect(page.getByText(/\banos?\b|\b(19|20)\d\d\b/i)).toHaveCount(0);
    // O telefone também não aparece na tela: só vira o link do botão.
    await expect(page.getByText(/\d{4,5}-\d{4}/)).toHaveCount(0);
    // Padrão: 7 dias; o membro (sem acesso total) começa em "Meus".
    expect(pedidosDeAniversario(pedidos).at(-1)?.busca.toString()).toBe('dias=7&meus=true');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
    await expect(linhasDoBloco(page).first()).toHaveAttribute('href', `/treinador/alunos/${idDe(101)}`);
    await linhasDoBloco(page).first().click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${idDe(101)}$`));
  });

  test(`sem aniversário na janela: uma linha só e o bloco continua (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await abrir(page, { lista: [], preferencias: { painelDoInicio: { ordem: ['aniversarios'], escondidos: [], meus: {}, opcoes: { aniversarios: { dias: 15 } } } } });
    await expect(page.getByRole('heading', { name: 'Aniversários', level: 2 })).toBeVisible();
    const frase = page.getByText('Nenhum aniversário nos próximos 15 dias', { exact: true });
    await expect(frase).toBeVisible();
    // Uma linha, também em 390.
    const caixa = (await caixaParada(frase))!;
    const linha = await frase.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight));
    expect(caixa.height).toBeLessThan(linha * 1.5);
  });

  for (const [t, n, letra] of [[1, 3, 'P'], [2, 5, 'M'], [3, 10, 'G']] as const) {
    test(`${letra} mostra até ${n}; o "Ver todos (12)" abre a lista inteira (${largura}px)`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await abrir(page, { lista: DOZE, preferencias: { painelDoInicio: { ordem: ['aniversarios'], escondidos: [], meus: {}, tamanhos: { aniversarios: t }, opcoes: { aniversarios: { dias: 15 } } } } });
      await expect(linhasDoBloco(page)).toHaveCount(n);
      await expect(page.getByText('Ver todos os aniversários (12)', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Ver todos os aniversários (12)' }).click();
      const folha = page.getByRole('dialog', { name: 'Aniversários' });
      await expect(folha.getByText('12 aniversários · Hoje e nos próximos 15 dias')).toBeVisible();
      await expect(folha.getByRole('link', { name: /^Pessoa Fictícia / })).toHaveCount(12);
      await folha.getByRole('link', { name: 'Pessoa Fictícia L, em 11 dias, sexta-feira, 30/10' }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${idDe(211)}$`));
    });
  }
}

for (const largura of [390, 1280]) {
  test(`"Dar parabéns" abre o WhatsApp com a mensagem pronta; sem telefone, desabilitado com o motivo e sem alert (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const dialogos: string[] = [];
    page.on('dialog', (d) => { dialogos.push(d.message()); void d.dismiss(); });
    // O wa.me não é aberto de verdade: só se registra o endereço que o `window.open` receberia.
    await page.addInitScript(() => {
      const w = window as unknown as { __abertas: string[] };
      w.__abertas = [];
      window.open = ((url?: string | URL) => { w.__abertas.push(String(url)); return null; }) as typeof window.open;
    });
    await abrir(page);
    const abertas = () => page.evaluate(() => (window as unknown as { __abertas: string[] }).__abertas);
    const com = page.getByRole('button', { name: 'Dar parabéns a Aluna Fictícia Um pelo WhatsApp' });
    const sem = page.getByRole('button', { name: 'Dar parabéns a Aluna Fictícia Três pelo WhatsApp' });
    await expect(com).toBeEnabled();
    // Sem telefone: o botão fica, apagado, com o motivo escrito e lido (nunca some sem explicação).
    await expect(sem).toBeDisabled();
    await expect(page.getByRole('listitem').filter({ hasText: 'Aluna Fictícia Três' }).getByText('Sem telefone cadastrado.', { exact: true })).toBeVisible();
    await expect(page.getByText('Sem telefone cadastrado.', { exact: true })).toHaveCount(1);
    // O botão não está dentro do link da ficha (dois alvos aninhados).
    expect(await com.evaluate((e) => !!e.closest('a'))).toBe(false);
    await com.click();
    await expect.poll(abertas).toEqual([
      `https://wa.me/5511912345678?text=${encodeURIComponent('Feliz aniversário, Aluna! Tudo de bom no seu novo ano. Conta comigo nos treinos!')}`,
    ]);
    // Antes do dia (amanhã): o botão também está lá, com a mesma mensagem.
    await page.getByRole('button', { name: 'Dar parabéns a Aluno Fictício Dois pelo WhatsApp' }).click();
    await expect.poll(async () => (await abertas()).length).toBe(2);
    // Tocar no botão não abre a ficha.
    await expect(page).toHaveURL(/\/treinador$/);
    expect(dialogos).toEqual([]);
  });
}

test('sem ALUNO_LER o bloco não existe, nem em Adicionar blocos, e nada é consultado', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { pedidos } = await abrir(page, {
    permissoes: PERMISSOES_TREINADOR.filter((p) => p !== 'ALUNO_LER'),
    preferencias: { painelDoInicio: { ordem: [], escondidos: ['aniversarios', 'interessados'], meus: {} } },
  });
  await expect(page.getByRole('heading', { name: 'Aniversários', level: 2 })).toHaveCount(0);
  await page.getByRole('button', { name: 'Editar os blocos do Início' }).click();
  await expect(page.getByRole('button', { name: 'Adicionar Interessados ao Início' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Adicionar Aniversários ao Início' })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Aniversários' })).toHaveCount(0);
  expect(pedidosDeAniversario(pedidos)).toEqual([]);
});

test('a consulta que falhou diz "Não carregou" no bloco e o Atualizar tenta de novo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let falhar = true;
  const { pedidos } = await abrir(page, { falhar: () => falhar });
  const bloco = page.getByRole('heading', { name: 'Aniversários', level: 2 });
  await expect(bloco).toBeVisible();
  await expect(page.getByText('Não carregou.', { exact: true })).toBeVisible();
  falhar = false;
  const antes = pedidosDeAniversario(pedidos).length;
  await page.getByRole('button', { name: 'Atualizar Aniversários' }).last().click();
  await expect.poll(() => pedidosDeAniversario(pedidos).length).toBeGreaterThan(antes);
  await expect(linhasDoBloco(page)).toHaveCount(3);
});

test('migração: o diasAniversario salvo vira a opção do bloco (3 dias na consulta e na lista)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { pedidos } = await abrir(page, { preferencias: { diasAniversario: 3 } });
  await expect(page.getByText('Hoje e nos próximos 3 dias · Só os meus alunos', { exact: true })).toBeVisible();
  expect(pedidosDeAniversario(pedidos).at(-1)?.busca.get('dias')).toBe('3');
  // A resposta traz também quem faz em 6 dias (fora da janela): a regra do app não o mostra.
  await expect(page.getByRole('link', { name: /^Aluna Fictícia Três/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Aluno Fictício Dois, amanhã' })).toBeVisible();
});

test('layout antigo salvo, sem o bloco: Aniversários entra por último, visível', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page, { preferencias: { painelDoInicio: { ordem: ['alunos', 'interessados'], escondidos: [], meus: {} } } });
  await expect(page.getByRole('heading', { name: 'Aniversários', level: 2 })).toBeVisible();
  expect((await page.getByRole('heading', { level: 2 }).allTextContents()).at(-1)).toBe('Aniversários');
});

for (const largura of [390, 1280]) {
  test(`o Início espera a preferência antes de pedir: nenhum pedido sai com a janela padrão (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos } = await abrir(page, { preferencias: { painelDoInicio: { ordem: [], escondidos: [], meus: {}, opcoes: { aniversarios: { dias: 15 } } } } });
    await expect(page.getByText('Hoje e nos próximos 15 dias · Só os meus alunos', { exact: true })).toBeVisible();
    await expect(page.getByText(/Hoje e nos próximos 7 dias/)).toHaveCount(0);
    const janelas = pedidosDeAniversario(pedidos).map((p) => p.busca.get('dias'));
    expect(janelas.length).toBeGreaterThan(0);
    expect(new Set(janelas)).toEqual(new Set(['15']));
  });

  test(`"Mostrar aniversários de" no ⋯ do bloco muda a lista na hora e fica salvo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos } = await abrir(page);
    await expect(linhasDoBloco(page)).toHaveCount(3);
    await page.getByRole('button', { name: 'Editar os blocos do Início' }).click();
    await page.getByRole('button', { name: 'Mais ações de Aniversários' }).click();
    const menu = page.getByRole('menu', { name: 'Mais ações de Aniversários' });
    await expect(menu.getByRole('group', { name: 'Mostrar aniversários de' })).toBeVisible();
    await expect(menu.getByRole('menuitemradio', { name: '7 dias' })).toHaveAttribute('aria-checked', 'true');
    await menu.getByRole('menuitemradio', { name: 'Só hoje' }).click();
    await expect.poll(() => pedidosDeAniversario(pedidos).at(-1)?.busca.get('dias')).toBe('0');
    await expect(page.getByText('1 alteração', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Salvar o Início' }).click();
    await expect(linhasDoBloco(page)).toHaveCount(1);
    await expect(page.getByText('Hoje · Só os meus alunos', { exact: true })).toBeVisible();
    expect((await preferenciaGravada(page)).painelDoInicio.opcoes).toEqual({ aniversarios: { dias: 0 } });
    expect('diasAniversario' in (await preferenciaGravada(page))).toBe(false);
  });
}

/** 6 aniversariantes, um por dia a partir de hoje (19/10 a 24/10): o Médio (de fábrica) mostra 5 e o "Ver todos (6)". */
const SEIS = DOZE.slice(0, 6);
/** O bloco ao lado dos Alunos (a rosca, mais alta): na mesma linha, os dois ficam com a altura do maior. */
const AO_LADO_DOS_ALUNOS = { painelDoInicio: { ordem: ['alunos', 'aniversarios'], escondidos: [], meus: {} } };

for (const largura of [390, 1280]) {
  for (const [n, lista] of [[0, []], [1, ANIVERSARIANTES.slice(0, 1)], [6, SEIS]] as const) {
    test(`${n} aniversariante(s): sozinho, o cartão tem a altura do conteúdo; na linha, a do maior bloco (${largura}px)`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await abrir(page, { lista: [...lista], preferencias: AO_LADO_DOS_ALUNOS });
      const cartao = cartaoDe(page, 'Aniversários');
      await expect(cartao).toBeVisible();
      // O que fecha o cartão: a frase do vazio, a única linha ou o "Ver todos (6)".
      const ultimo = n === 0 ? cartao.getByText('Nenhum aniversário nos próximos 7 dias', { exact: true })
        : n === 1 ? linhasDoBloco(page).last() : cartao.getByRole('button', { name: 'Ver todos os aniversários (6)' });
      await expect(ultimo).toBeVisible();
      await expect(linhasDoBloco(page)).toHaveCount(Math.min(n, 5));
      await expect(cartao.getByText(/^Ver todos os aniversários \(\d+\)$/)).toHaveCount(n === 6 ? 1 : 0);
      const c = (await caixaParada(cartao))!;
      const u = (await caixaParada(ultimo))!;
      if (largura === 1280) {
        // Linhas como na edição (08/12, `b82277f1`): na linha dos Alunos o cartão estica à altura do maior, como no modo edição.
        const a = (await caixaParada(cartaoDe(page, 'Alunos')))!;
        expect(Math.abs(a.y - c.y)).toBeLessThan(2);
        expect(Math.abs(a.height - c.height)).toBeLessThan(2);
      } else {
        // Sozinho na linha: só o recuo do corpo do cartão (e a borda) abaixo do último item.
        expect(c.y + c.height - (u.y + u.height)).toBeLessThan(40);
      }
      // Um "Dar parabéns" por linha do cartão (sem telefone, desabilitado; ver o teste do WhatsApp abaixo).
      await expect(page.getByRole('button', { name: /^Dar parabéns a .+ pelo WhatsApp$/ })).toHaveCount(Math.min(n, 5));
    });
  }

  test(`o aniversário de hoje vem em destaque, com o bolo; os outros, só o "quando" (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await abrir(page);
    const [hoje, amanha, depois] = [0, 1, 2].map((i) => linhasDoBloco(page).nth(i));
    await expect(hoje.getByText('Hoje', { exact: true })).toBeVisible();
    await expect(amanha.getByText('Amanhã · ter 20/10', { exact: true })).toBeVisible();
    await expect(depois.getByText('Em 6 dias · dom 25/10', { exact: true })).toBeVisible();
    // Bolo + seta na linha de hoje; só a seta nas outras.
    await expect(hoje.locator('svg')).toHaveCount(2);
    await expect(amanha.locator('svg')).toHaveCount(1);
    await expect(depois.locator('svg')).toHaveCount(1);
    // O selo tem fundo próprio (tingido da cor dos Aniversários); o texto dos outros não.
    const fundo = (l: typeof hoje, texto: string) => l.getByText(texto, { exact: true }).evaluate((e) => {
      for (let n: Element | null = e; n && n.getAttribute('role') !== 'link'; n = n.parentElement) {
        const cor = getComputedStyle(n).backgroundColor;
        if (cor !== 'rgba(0, 0, 0, 0)' && cor !== 'transparent') return cor;
      }
      return null;
    });
    expect(await fundo(hoje, 'Hoje')).not.toBeNull();
    expect(await fundo(amanha, 'Amanhã · ter 20/10')).toBeNull();
  });
}

/** Vários com telefone, um nome comprido no meio (fictício): a linha não pode empurrar o botão nem a seta. */
const VARIOS: AniversarianteDoAluno[] = [
  ANIVERSARIANTES[0],
  { alunoId: idDe(301), nome: 'Pessoa Fictícia Com Um Nome Bem Comprido Mesmo', dia: 20, mes: 10, diasAte: 1, telefone: '(31) 99876-5432' },
  { alunoId: idDe(302), nome: 'Aluno Fictício Quatro', dia: 22, mes: 10, diasAte: 3, telefone: '(41) 99123-4567' },
  ANIVERSARIANTES[2],
];

for (const largura of [390, 1280]) {
  for (const [rotulo, lista] of [['1 aniversariante', ANIVERSARIANTES.slice(0, 1)], ['vários aniversariantes', VARIOS]] as const) {
    test(`${rotulo}: uma linha só, botão centrado na altura da linha antes da seta, e o botão abre só o WhatsApp (${largura}px)`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.addInitScript(() => {
        const w = window as unknown as { __abertas: string[] };
        w.__abertas = [];
        window.open = ((url?: string | URL) => { w.__abertas.push(String(url)); return null; }) as typeof window.open;
      });
      await abrir(page, { lista: [...lista], preferencias: { painelDoInicio: { ordem: ['aniversarios'], escondidos: [], meus: {} } } });
      await expect(linhasDoBloco(page)).toHaveCount(lista.length);
      for (const [i, a] of lista.entries()) {
        const link = linhasDoBloco(page).nth(i);
        const botao = page.getByRole('button', { name: `Dar parabéns a ${a.nome} pelo WhatsApp` });
        // As caixas são lidas uma a uma: o Início ainda pode empurrar o bloco (o "Próximo passo" chega depois), então repete a medida.
        await expect(async () => {
          const [l, b, seta] = [(await link.boundingBox())!, (await botao.boundingBox())!, (await link.locator('svg').last().boundingBox())!];
          // O botão é irmão do link (nunca dentro dele), mas fica dentro da caixa da linha: uma linha só.
          expect(await botao.evaluate((e) => !!e.closest('a'))).toBe(false);
          expect(b.y).toBeGreaterThanOrEqual(l.y - 1);
          expect(b.y + b.height).toBeLessThanOrEqual(l.y + l.height + 1);
          // Alvo de 44 no botão.
          expect(b.height).toBeGreaterThanOrEqual(44);
          // À direita: depois do nome, antes da seta, e a seta colada na borda direita da linha.
          expect(b.x + b.width).toBeLessThanOrEqual(seta.x + 1);
          expect(l.x + l.width - (seta.x + seta.width)).toBeLessThan(12);
          const nome = (await link.getByText(a.nome, { exact: true }).boundingBox())!;
          expect(nome.x + nome.width).toBeLessThanOrEqual(b.x + 1);
          if (a.telefone) {
            // Com telefone (sem o motivo embaixo), o centro do botão é o centro da linha (e o das iniciais).
            expect(Math.abs((b.y + b.height / 2) - (l.y + l.height / 2))).toBeLessThan(2);
            expect(Math.abs((b.y + b.height / 2) - (seta.y + seta.height / 2))).toBeLessThan(2);
          }
        }).toPass();
      }
      // O mouse em cima do botão: a linha inteira acende (o mesmo fundo atrás do nome e do botão).
      const primeiro = page.getByRole('button', { name: `Dar parabéns a ${lista[0].nome} pelo WhatsApp` });
      await primeiro.hover();
      const fundoDaLinha = await primeiro.evaluate((e) => {
        for (let n: Element | null = e; n && n.getAttribute('role') !== 'listitem'; n = n.parentElement) {
          const cor = getComputedStyle(n).backgroundColor;
          if (n.querySelector('a') && cor !== 'rgba(0, 0, 0, 0)' && cor !== 'transparent') return { cor, contemOLink: true };
        }
        return null;
      });
      expect(fundoDaLinha?.contemOLink).toBe(true);
      // Tocar no botão abre só o WhatsApp: a ficha não abre.
      await primeiro.click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { __abertas: string[] }).__abertas.length)).toBe(1);
      await expect(page).toHaveURL(/\/treinador$/);
      // O resto da linha (o nome) abre a ficha.
      await linhasDoBloco(page).first().getByText(lista[0].nome, { exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${lista[0].alunoId}$`));
    });
  }
}
