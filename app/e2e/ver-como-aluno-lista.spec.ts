import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ConteudoTreino, FatoresDoAlimento, ItemDieta, PlanoDetalhe, PlanoResumo } from '../src/api/tipos';
import { exercicio, serie, sessao as sessaoDeTreino } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * "Ver como o aluno" com a lista de compras dentro (pedido do Gustavo, 15/12; `docs/planos/ver-como-aluno-14-12.md`):
 * na aba Dieta da prévia, "Lista de compras" fica habilitada e abre a tela da lista do aluno dentro da folha, com o que está
 * no editor (salvo ou não) e os fatores já buscados; a faixa da prévia continua no topo; período, opção e marcações valem
 * só enquanto a folha está aberta (nada no aparelho: nem lê a lista guardada nem grava uma); o "Baixar PDF da lista" fica
 * desabilitado com o motivo; a seta volta à dieta sem fechar a folha. O editor da dieta do aluno não tem mais o botão
 * (o modelo tem, `lista-de-compras.spec.ts`). E as abas das semanas do treino na prévia, com "Agora".
 * Só dados fictícios. Capturas em `E2E_CAPTURAS` (sem ela, na pasta do teste).
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const DIETA_ID = 'p0000000-0000-4000-8000-0000000000b1';
const TREINO_ID = 'p0000000-0000-4000-8000-0000000000a1';
const TEXTO_DA_PREVIA = 'Prévia: é assim que o aluno vê. Nada é registrado aqui.';
const MOTIVO = 'Só o aluno abre isto no app dele.';

const captura = (nome: string) => (process.env.E2E_CAPTURAS ? `${process.env.E2E_CAPTURAS}/${nome}` : test.info().outputPath(nome));

function item(uid: string, nome: string, quantidade: number, unidade: ItemDieta['unidade']): ItemDieta {
  return {
    uid, alimentoId: uid, nome, quantidade, unidade, kcal: null, proteina: null, carboidrato: null, gordura: null, manual: false,
    fatorCorrecao: null, fatorCoccao: null,
  };
}

const CAFE = { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, opcoes: [{ uid: 'cafe-a', rotulo: 'A', itens: [item('ovo', 'Ovo', 2, 'un')] }] };
const ALMOCO = {
  uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null,
  opcoes: [
    { uid: 'almoco-a', rotulo: 'A', itens: [item('arroz', 'Arroz branco cozido', 150, 'g'), item('frango', 'Frango grelhado', 100, 'g')] },
    { uid: 'almoco-b', rotulo: 'B', itens: [item('batata', 'Batata cozida', 200, 'g')] },
  ],
};
const BASE: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: null,
  aguaLitros: null, variacoes: [], refeicoes: [CAFE, ALMOCO],
};
/** Os fatores e o grupo vêm da biblioteca na hora (a prévia não usa os do rascunho): arroz 2,5 de cocção, frango 1,12 e 0,78. */
const FATORES: FatoresDoAlimento[] = [
  { alimentoId: 'arroz', fatorCorrecao: 1, fatorCoccao: 2.5, grupo: 'Cereais e derivados' },
  { alimentoId: 'frango', fatorCorrecao: 1.12, fatorCoccao: 0.78, grupo: 'Carnes e derivados' },
  { alimentoId: 'ovo', fatorCorrecao: null, fatorCoccao: null, grupo: 'Ovos e derivados' },
  { alimentoId: 'batata', fatorCorrecao: 1.25, fatorCoccao: 1, grupo: null },
];

function resumo(id: string, titulo: string, inicio = '2026-11-01'): PlanoResumo {
  return {
    id, alunoId: ALUNO_ID, pastaId: null, titulo, inicio, fim: '2027-01-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 3,
  };
}

function dieta(rascunho: ConteudoDieta): PlanoDetalhe<ConteudoDieta> {
  return { plano: resumo(DIETA_ID, 'Dieta de teste'), rascunho, versoes: [{ id: 'v0000000-0000-4000-8000-0000000000b1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }] };
}

/**
 * Uma lista guardada no aparelho para o treinador logado e para um aluno, com 30 dias: se a prévia lesse o documento
 * `listaDeCompras` de alguém, abriria em 30 dias; se gravasse, o valor mudaria.
 */
const GUARDADA = JSON.stringify({ versaoId: 'previa', periodo: 'mes', escolhas: {}, periodos: {} });

async function abrir(page: Page, tema: 'CLARO' | 'ESCURO' | 'AREIA', extra: RespostasApi) {
  await page.addInitScript(([id, aluno, t, guardada]) => {
    localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t }));
    localStorage.setItem(`treinos:${id}:listaDeCompras`, guardada);
    localStorage.setItem(`treinos:${aluno}:listaDeCompras`, guardada);
    (window as unknown as { __impressoes: number }).__impressoes = 0;
    window.print = () => { (window as unknown as { __impressoes: number }).__impressoes += 1; };
  }, [TREINADOR.id, ALUNO_ID, tema, GUARDADA] as const);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluno Teste' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: [] },
    'GET /alimentos': { corpo: [] },
    'GET /alimentos/fatores': { corpo: FATORES },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...extra,
  });
}

/** Todo pedido que não é GET, a partir de agora (o `HEAD /` do NetInfo só confere a conexão). */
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

/** O que está no aparelho (web): todo o `localStorage` e os bancos do IndexedDB. */
async function aparelho(page: Page) {
  return page.evaluate(async () => ({
    local: Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])),
    bancos: (await indexedDB.databases()).map((b) => b.name).sort(),
  }));
}

async function abrirPrevia(page: Page) {
  await page.goto(`/treinador/dietas/${DIETA_ID}/editar`);
  await expect(page.getByText('Almoço').first()).toBeVisible();
  // O botão saiu da linha "Refeições" da dieta do aluno: a lista é vista pelo "Ver como o aluno".
  await expect(page.getByRole('button', { name: 'Lista de compras' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver como o aluno' }).click();
  const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
  await expect(folha.getByRole('heading', { name: 'Dieta', level: 2 })).toBeVisible();
  return folha;
}

const periodo = (folha: ReturnType<Page['getByRole']>, rotulo: string) =>
  folha.getByRole('radiogroup', { name: 'Período da lista' }).getByRole('radio', { name: rotulo, exact: true });

for (const tema of ['CLARO', 'ESCURO', 'AREIA'] as const) {
  for (const largura of [390, 1280]) {
    test(`lista na prévia: abre na folha, troca período e opção, PDF desabilitado, volta à dieta e nada no aparelho (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      const { naoTratadas, errosDaPagina } = await abrir(page, tema, { [`GET /planos-dieta/${DIETA_ID}`]: { corpo: dieta(BASE) } });
      const folha = await abrirPrevia(page);
      const { escritas, pedidos } = gravarEscritas(page);
      const antes = await aparelho(page);
      const url = page.url();

      const abrirLista = folha.getByRole('button', { name: 'Lista de compras' });
      await expect(abrirLista).toBeEnabled();
      await page.waitForTimeout(300);
      await page.screenshot({ path: captura(`ver-como-aluno-lista-${largura}-${tema.toLowerCase()}-dieta.png`) });
      await abrirLista.click();
      await expect(folha.getByRole('heading', { name: 'Lista de compras', level: 2 })).toBeVisible();
      // A faixa da prévia continua no topo da folha; a rota do aluno não abriu.
      await expect(folha.getByText(TEXTO_DA_PREVIA)).toBeVisible();
      expect(page.url()).toBe(url);
      // Não leu a lista guardada (30 dias): abre em 7, com a conta dos fatores buscados ao abrir a prévia.
      await expect(folha.getByText('Lista de 7 dias')).toBeVisible();
      await expect(periodo(folha, '7 dias')).toBeChecked();
      await expect(folha.getByText('420 g cru', { exact: true })).toBeVisible();
      await expect(folha.getByText('1,01 kg cru', { exact: true })).toBeVisible();
      await expect(folha.getByText('14 un', { exact: true })).toBeVisible();
      await page.waitForTimeout(300);
      await page.screenshot({ path: captura(`ver-como-aluno-lista-${largura}-${tema.toLowerCase()}-topo.png`) });

      // PDF desabilitado com o motivo padrão, sem efeito.
      const pdf = folha.getByRole('button', { name: 'Baixar PDF da lista' });
      await expect(pdf).toBeDisabled();
      await expect(folha.getByText(MOTIVO)).toBeVisible();
      await pdf.click({ force: true });

      // Período e opção mudam a lista (só na memória da prévia).
      await periodo(folha, '30 dias').click();
      await expect(folha.getByText('Lista de 30 dias')).toBeVisible();
      await expect(folha.getByText('1,80 kg cru', { exact: true })).toBeVisible();
      await folha.getByRole('radiogroup', { name: '12:00 · Almoço' }).getByRole('radio', { name: 'Opção B' }).click();
      await expect(folha.getByText('Batata cozida')).toBeVisible();
      await expect(folha.getByText('Arroz branco cozido')).toHaveCount(0);
      await folha.getByRole('checkbox', { name: 'Ovo, marcar como comprado' }).click();
      await expect(folha.getByText('1 de 2 comprados')).toBeVisible();
      await page.waitForTimeout(300);
      await page.screenshot({ path: captura(`ver-como-aluno-lista-${largura}-${tema.toLowerCase()}.png`) });

      // A seta volta à dieta da prévia, sem fechar a folha; reabrir mantém o que foi escolhido enquanto ela está aberta.
      await folha.getByRole('button', { name: 'Voltar', exact: true }).click();
      await expect(folha.getByRole('heading', { name: 'Dieta', level: 2 })).toBeVisible();
      await expect(folha.getByText(TEXTO_DA_PREVIA)).toBeVisible();
      await folha.getByRole('button', { name: 'Lista de compras' }).click();
      await expect(folha.getByText('Lista de 30 dias')).toBeVisible();
      await expect(folha.getByRole('radiogroup', { name: '12:00 · Almoço' }).getByRole('radio', { name: 'Opção B' })).toBeChecked();
      await expect(folha.getByText('1 de 2 comprados')).toBeVisible();

      // Nada foi ao aparelho (nem ao do treinador nem ao do aluno), nem à API, nem à impressão.
      expect(await aparelho(page)).toEqual(antes);
      expect(antes.local[`treinos:${TREINADOR.id}:listaDeCompras`]).toBe(GUARDADA);
      expect(await page.evaluate(() => (window as unknown as { __impressoes: number }).__impressoes)).toBe(0);

      // Fechar e abrir de novo começa do zero: o estado era só da folha.
      await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(folha).toHaveCount(0);
      await page.getByRole('button', { name: 'Ver como o aluno' }).click();
      await folha.getByRole('button', { name: 'Lista de compras' }).click();
      await expect(folha.getByText('Lista de 7 dias')).toBeVisible();
      await expect(folha.getByText('0 de 3 comprados')).toBeVisible();

      expect(escritas).toEqual([]);
      expect(pedidos.filter((p) => p.includes('/api/aluno/'))).toEqual([]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

/** Duas variações por dia: Treino (seg a sex, almoço com duas opções) e Descanso (sáb e dom, só o café). */
const COM_VARIACOES: ConteudoDieta = {
  ...BASE,
  refeicoes: [],
  variacoes: [
    { uid: 'treino', rotulo: 'Treino', dias: [1, 2, 3, 4, 5], refeicoes: [ALMOCO] },
    { uid: 'descanso', rotulo: 'Descanso', dias: [6, 7], refeicoes: [CAFE] },
  ],
};

for (const largura of [390, 1280]) {
  test(`lista na prévia com variações por dia: a opção diz a variação, a conta usa os dias e "Adicionar item" fica só na folha (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina } = await abrir(page, 'CLARO', { [`GET /planos-dieta/${DIETA_ID}`]: { corpo: dieta(COM_VARIACOES) } });
    const folha = await abrirPrevia(page);
    const { escritas } = gravarEscritas(page);
    const antes = await aparelho(page);
    await folha.getByRole('button', { name: 'Lista de compras' }).click();
    await expect(folha.getByRole('heading', { name: 'Lista de compras', level: 2 })).toBeVisible();
    // 7 dias: o almoço do Treino vale 5 dias (arroz 60 g cru × 5 = 300 g) e o café do Descanso, 2 (ovo 2 × 2 = 4).
    await expect(folha.getByRole('radiogroup', { name: 'Treino · 12:00 · Almoço' })).toBeVisible();
    await expect(folha.getByText('300 g cru', { exact: true })).toBeVisible();
    await expect(folha.getByText('4 un', { exact: true })).toBeVisible();
    await folha.getByRole('radiogroup', { name: 'Treino · 12:00 · Almoço' }).getByRole('radio', { name: 'Opção B' }).click();
    await expect(folha.getByText('Batata cozida')).toBeVisible();

    // A folha do item por cima da prévia: Esc fecha só ela; "Adicionar" põe o item na lista da prévia.
    await folha.getByRole('button', { name: 'Adicionar item' }).click();
    const novo = page.getByRole('dialog', { name: 'Adicionar item' });
    await expect(novo).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(novo).toHaveCount(0);
    await expect(folha.getByRole('heading', { name: 'Lista de compras', level: 2 })).toBeVisible();
    await folha.getByRole('button', { name: 'Adicionar item' }).click();
    await novo.getByLabel('Nome', { exact: true }).fill('Papel-toalha fictício');
    await novo.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(novo).toHaveCount(0);
    await expect(folha.getByText('Papel-toalha fictício')).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: captura(`ver-como-aluno-lista-variacoes-${largura}.png`) });

    expect(await aparelho(page)).toEqual(antes);
    expect(escritas).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

/** Ver como o aluno de um treino com duas semanas: as abas das semanas, com "Agora" na que o aluno veria hoje. */
function hojeMenos(dias: number) {
  return new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 10);
}
const TREINO_POR_SEMANAS: PlanoDetalhe<ConteudoTreino> = {
  // Começou há 3 dias: a sugerida é a Semana 1.
  plano: resumo(TREINO_ID, 'Treino de teste', hojeMenos(3)),
  rascunho: {
    objetivo: null, orientacoes: null, sessoes: [],
    semanas: [
      { sessoes: [sessaoDeTreino('w1', [exercicio('remada', { nome: 'Remada fictícia', series: [serie('s1')] })], [], { nome: 'Costas da semana 1' })] },
      { sessoes: [sessaoDeTreino('w2', [exercicio('agacha', { nome: 'Agachamento fictício', series: [serie('s2')] })], [], { nome: 'Pernas da semana 2' })] },
    ],
  },
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000a1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};

for (const largura of [390, 1280]) {
  test(`treino por semanas na prévia: abas das semanas com "Agora" e troca de semana (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina } = await abrir(page, 'CLARO', { [`GET /planos-treino/${TREINO_ID}`]: { corpo: TREINO_POR_SEMANAS } });
    await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
    await expect(page.getByRole('tablist', { name: 'Semanas do treino' })).toBeVisible();
    await page.getByRole('button', { name: 'Ver como o aluno' }).click();
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await expect(folha.getByText('Divisões da semana', { exact: true })).toBeVisible();
    const semana1 = folha.getByRole('tab', { name: 'Semana 1, Agora' });
    await expect(semana1).toHaveAttribute('aria-selected', 'true');
    await expect(folha.getByText('Costas da semana 1').first()).toBeVisible();
    await folha.getByRole('tab', { name: /^Semana 2/ }).click();
    await expect(folha.getByRole('tab', { name: /^Semana 2/ })).toHaveAttribute('aria-selected', 'true');
    await expect(folha.getByText('Pernas da semana 2').first()).toBeVisible();
    await expect(folha.getByText('Costas da semana 1')).toHaveCount(0);
    await page.waitForTimeout(300);
    await page.screenshot({ path: captura(`ver-como-aluno-semanas-${largura}.png`) });
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
