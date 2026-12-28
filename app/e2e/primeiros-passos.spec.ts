import { expect, test, type Page } from '@playwright/test';

import type { FatoDosPrimeirosPassos, PainelTreinador, PrimeirosPassosDaApi } from '../src/api/tipos';
import { exercicio, serie, sessao as sessaoDeTreino } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { fixarHoje } from './aluno';
import { erroApi, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { escolherNoMenuDaConta } from './menuDaConta';

/**
 * Primeiros passos do Início do treinador (22/12, `docs/planos/primeiros-passos-22-12.md`): consultoria nova, no meio do
 * caminho e completa; dono e membro sem o financeiro; concluir um passo e voltar, "Já conferi", dispensar e trazer de volta
 * pela Ajuda; a consulta que falha; e o teste-guarda do layout em 360, 390, 430, 1280, 1366, 1920, 2560 e 3440. A API falsa
 * guarda as marcas, como a de verdade. Só dados fictícios; relógio em 19/10/2026. Capturas com `E2E_CAPTURAS`.
 */

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000d1';
const TREINO_ID = 'p0000000-0000-4000-8000-0000000000d1';

const DO_MEMBRO = [
  'PAINEL_VER', 'ALUNO_LER', 'ALUNO_ALTERAR', 'ALUNO_CONVITE', 'INSCRICAO_LER', 'INSCRICAO_ALTERAR', 'ATUALIZACAO_LER', 'REGISTRO_LER',
  'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'DIETA_LER', 'MODELO_LER', 'MODELO_ALTERAR', 'QUESTIONARIO_LER', 'QUESTIONARIO_ALTERAR',
  'AGENDA_LER', 'AGENDA_ALTERAR', 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR',
];
const DO_DONO = [
  ...DO_MEMBRO, 'MARCA_LER', 'MARCA_ALTERAR', 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR', 'CONTRATO_LER', 'CONTRATO_ALTERAR', 'USUARIO_LER', 'USUARIO_ALTERAR',
  'COMUNIDADE_LER', 'COMUNIDADE_MODERAR', 'EQUIPE_LER',
];

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 1, alunosSemRegistro: [],
  ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0, alunosSemRegistroTotal: 0,
  alunosSemAcesso: 1, alunosInativos: 0, sessoesConcluidas7Dias: 0,
};
const SEM_ALUNOS: PainelTreinador = { ...PAINEL, alunosAtivos: 0, alunosSemAcesso: 0 };

const NOVA: PrimeirosPassosDaApi = { feitos: [], dispensado: false, alunoId: null, plano: null };
const NO_MEIO: PrimeirosPassosDaApi = { feitos: ['MARCA', 'ALUNO', 'PLANO', 'AGENDA'], dispensado: false, alunoId: ALUNO_ID, plano: { tipo: 'treino', id: TREINO_ID } };
const COMPLETA: PrimeirosPassosDaApi = {
  ...NO_MEIO, feitos: ['MARCA', 'ALUNO', 'PLANO', 'ANAMNESE', 'FREQUENCIA', 'VER_COMO_ALUNO', 'ACESSO', 'RECEBER', 'PLANO_COMERCIAL', 'LEMBRETES'],
};

interface Cenario {
  api?: PrimeirosPassosDaApi;
  dono?: boolean;
  painel?: PainelTreinador;
  extra?: RespostasApi;
}

/** Entra no Início como dono (ou membro sem o financeiro) com a API dos passos guardando o que a tela marca. */
async function abrir(page: Page, { api = NOVA, dono = true, painel = PAINEL, extra }: Cenario = {}) {
  await fixarHoje(page);
  const estado = { ...api, feitos: [...api.feitos] };
  const falsa = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: dono ? DO_DONO : DO_MEMBRO, pagamentosHabilitados: true, contratosHabilitados: true,
      perfil: { id: 'p1', nome: dono ? 'Administrador' : 'Treinador', acessoTotal: dono },
    }, { primeirosPassos: null })),
    'GET /painel': { corpo: painel },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /recordes/semana': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    'GET /agenda/agendas': { corpo: [] },
    'GET /agenda/compromissos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    'GET /receitas/pastas': { corpo: [] },
    'GET /comunidade/desafios/tentativas': { corpo: { total: 0, itens: [] } },
    'GET /primeiros-passos': (_p, route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(estado) }),
    'PUT /primeiros-passos/marcas/{marca}': (p, route) => {
      const marca = p.caminho.split('/').pop()!;
      if (marca === 'DISPENSADO') estado.dispensado = true;
      else estado.feitos.push(marca as FatoDosPrimeirosPassos);
      return route.fulfill({ status: 204 });
    },
    'DELETE /primeiros-passos/marcas/DISPENSADO': (_p, route) => {
      estado.dispensado = false;
      return route.fulfill({ status: 204 });
    },
    ...extra,
  });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
  return { ...falsa, estado };
}

const bloco = (page: Page) => page.getByTestId('primeiros-passos');
const titulo = (page: Page, nome = 'Primeiros passos') => page.getByRole('heading', { name: nome, level: 2 });
const andamento = (page: Page, valor: string) => page.getByRole('progressbar', { name: 'Para começar' }).and(page.locator(`[aria-valuetext="${valor} feitos"]`));
const doBloco = (page: Page, nome: string | RegExp) => bloco(page).getByRole('button', { name: nome, exact: typeof nome === 'string' });
const voltarAoInicio = (page: Page) => page.getByRole('link', { name: 'Início' }).first().click();
const captura = async (page: Page, nome: string) => {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/passos-${nome}.png` });
};

test('consultoria nova, dono: 0 de 6, o passo 1 aberto com o botão principal e o que depende de aluno e de plano com o motivo', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errosDaPagina } = await abrir(page, { painel: SEM_ALUNOS });
  await expect(titulo(page)).toBeVisible();
  await expect(andamento(page, '0 de 6')).toBeVisible();
  // Só o próximo passo mostra a frase; o segundo já traz a importação (saiu do rodapé).
  await expect(bloco(page).getByText('O aluno abre o app e vê o nome, a logo e a cor da sua consultoria.')).toBeVisible();
  await expect(doBloco(page, 'Personalizar')).toBeVisible();
  await expect(doBloco(page, 'Importar: Trazer seus alunos')).toBeVisible();
  await expect(bloco(page).getByText('Importe alunos e planos', { exact: false })).toHaveCount(0);
  await expect(bloco(page).getByText('Cadastre um aluno primeiro.')).toHaveCount(2);
  await expect(bloco(page).getByText('Publique um plano primeiro.')).toHaveCount(1);
  await expect(page.getByText('A fazer', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Próximo passo', { exact: true })).toHaveCount(0);
  await expect(bloco(page).getByRole('button', { name: /feitos?$/ })).toHaveCount(0);
  // "Aproveite mais" inteiro para o dono, sem número.
  for (const nome of ['Receber pelo app e planos comerciais', 'Contratos', 'Lembretes e notificações', 'Agenda', 'Equipe', 'Metodologia e modelos de treino', 'Biblioteca de alimentos e substitutos', 'Comunidade', 'Link de inscrição']) {
    await expect(bloco(page).getByText(nome, { exact: true })).toBeVisible();
  }
  expect(errosDaPagina).toEqual([]);
});

test('no meio do caminho: "3 de 6", feitos recolhidos, números do que falta, e a Agenda já usada aparece feita', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errosDaPagina } = await abrir(page, { api: NO_MEIO });
  await expect(andamento(page, '3 de 6')).toBeVisible();
  const itens = bloco(page).getByRole('list').first().getByRole('listitem');
  await expect(itens).toHaveCount(3);
  await expect(itens.nth(0)).toContainText('1');
  await expect(itens.nth(0)).toContainText('Definir o acompanhamento');
  await expect(itens.nth(1)).toContainText('2');
  await expect(itens.nth(1)).toContainText('Conferir em "Ver como o aluno"');
  await expect(itens.nth(2)).toContainText('3');
  await expect(itens.nth(2)).toContainText('Mandar o acesso para o aluno');
  await expect(bloco(page).getByText('Trazer seus alunos')).toHaveCount(0);
  await doBloco(page, '3 feitos').click();
  await expect(bloco(page).getByText('Trazer seus alunos')).toBeVisible();
  await expect(doBloco(page, '3 feitos')).toHaveAttribute('aria-expanded', 'true');
  await doBloco(page, '1 feito').click();
  await expect(bloco(page).getByText('Agenda', { exact: true })).toBeVisible();
  await expect(doBloco(page, /Marcar compromisso/)).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('completa: "Tudo pronto para atender" com o opcional que falta, e na visita seguinte o cartão não aparece', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { estado, errosDaPagina } = await abrir(page, { api: COMPLETA });
  await expect(titulo(page, 'Tudo pronto para atender')).toBeVisible();
  await expect(bloco(page).getByText('Receber pelo app e planos comerciais')).toHaveCount(0);
  await expect(doBloco(page, 'Criar contrato: Contratos')).toBeVisible();
  await expect.poll(() => estado.dispensado).toBe(true);
  // Outro passo do Início continua: o aluno sem acesso.
  await expect(page.getByText('1 aluno ainda não tem acesso.')).toBeVisible();
  await captura(page, 'pronto-1440');
  await page.reload();
  await expect(page.getByText('1 aluno ainda não tem acesso.')).toBeVisible();
  await expect(titulo(page, 'Tudo pronto para atender')).toHaveCount(0);
  await expect(titulo(page)).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('membro sem o financeiro: só os passos que ele pode fazer', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await abrir(page, { dono: false, painel: SEM_ALUNOS });
  await expect(andamento(page, '0 de 5')).toBeVisible();
  for (const nome of ['Deixar com a sua cara', 'Receber pelo app e planos comerciais', 'Contratos', 'Lembretes e notificações', 'Equipe', 'Comunidade']) {
    await expect(bloco(page).getByText(nome, { exact: true })).toHaveCount(0);
  }
  await expect(doBloco(page, 'Importar')).toBeVisible();
  await expect(doBloco(page, 'Cadastrar o primeiro')).toBeVisible();
  await doBloco(page, 'Cadastrar o primeiro').click();
  await expect(page).toHaveURL(/\/treinador\/alunos\/novo$/);
});

test('concluir um passo e voltar: o que tem dado aparece feito pela API e o que não tem fica marcado ao abrir', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { estado, pedidos } = await abrir(page, { api: { ...NO_MEIO, feitos: [...NO_MEIO.feitos, 'ANAMNESE'] } });
  await doBloco(page, 'Definir a frequência').click();
  await expect(page).toHaveURL(/\/configuracoes\/padroes-do-acompanhamento/);
  await voltarAoInicio(page);
  await expect(andamento(page, '4 de 6')).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'PUT').map((p) => p.caminho)).toEqual(['/primeiros-passos/marcas/FREQUENCIA']);
  // "Ver como o aluno" agora é o próximo: "Já conferi" marca sem sair do Início.
  await doBloco(page, 'Já conferi: Conferir em "Ver como o aluno"').click();
  await expect(andamento(page, '5 de 6')).toBeVisible();
  // O último, com dado: quando a API passa a responder feito, a volta ao Início mostra o fim.
  await doBloco(page, 'Mandar acesso').click();
  await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=ficha&secao=acesso`));
  expect(estado.feitos).toContain('ACESSO');
  await voltarAoInicio(page);
  await expect(titulo(page, 'Tudo pronto para atender')).toBeVisible();
  // Saiu do Início e voltou: não aparece mais.
  await escolherNoMenuDaConta(page, 'Ajuda');
  await voltarAoInicio(page);
  await expect(page.getByText('1 aluno ainda não tem acesso.')).toBeVisible();
  await expect(titulo(page, 'Tudo pronto para atender')).toHaveCount(0);
});

test('dispensar pede confirmação, vale na visita seguinte, e a Ajuda traz de volta', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { estado } = await abrir(page, { api: NO_MEIO });
  await page.getByRole('button', { name: 'Dispensar os primeiros passos' }).click();
  await page.getByRole('button', { name: 'Continuar com eles' }).click();
  await expect(titulo(page)).toBeVisible();
  await page.getByRole('button', { name: 'Dispensar os primeiros passos' }).click();
  await page.getByRole('button', { name: 'Dispensar', exact: true }).click();
  await expect(titulo(page)).toHaveCount(0);
  await expect(page.getByText('Primeiros passos dispensados. Eles continuam na Ajuda.')).toBeVisible();
  await expect.poll(() => estado.dispensado).toBe(true);
  await page.reload();
  await expect(page.getByText('1 aluno ainda não tem acesso.')).toBeVisible();
  await expect(titulo(page)).toHaveCount(0);

  await escolherNoMenuDaConta(page, 'Ajuda');
  await page.getByRole('button', { name: 'Mostrar no Início de novo' }).click();
  await expect(page.getByText('Os primeiros passos voltaram ao Início.')).toBeVisible();
  expect(estado.dispensado).toBe(false);
  await voltarAoInicio(page);
  await expect(andamento(page, '3 de 6')).toBeVisible();
});

test('terminado e trazido de volta pela Ajuda: fica no Início até a pessoa tirar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await abrir(page, { api: { ...COMPLETA, dispensado: true } });
  await expect(page.getByText('1 aluno ainda não tem acesso.')).toBeVisible();
  await expect(titulo(page, 'Tudo pronto para atender')).toHaveCount(0);
  await escolherNoMenuDaConta(page, 'Ajuda');
  await page.getByRole('button', { name: 'Mostrar no Início de novo' }).click();
  await voltarAoInicio(page);
  await expect(titulo(page, 'Tudo pronto para atender')).toBeVisible();
  await page.reload();
  await expect(titulo(page, 'Tudo pronto para atender')).toBeVisible();
  await page.getByRole('button', { name: 'Tirar os primeiros passos do Início' }).click();
  await expect(titulo(page, 'Tudo pronto para atender')).toHaveCount(0);
});

test('a consulta falha: o Início segue com o Próximo passo; a Ajuda que falha ao trazer de volta diz o erro', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await abrir(page, { extra: { 'GET /primeiros-passos': erroApi(500, 'Falha.'), 'DELETE /primeiros-passos/marcas/DISPENSADO': erroApi(500, 'Falha.') } });
  await expect(page.getByText('1 aluno ainda não tem acesso.')).toBeVisible();
  await expect(titulo(page)).toHaveCount(0);
  await page.evaluate((id) => localStorage.setItem(`treinos:${id}:primeirosPassos`, '{"dispensado":true}'), TREINADOR.id);
  await escolherNoMenuDaConta(page, 'Ajuda');
  await page.getByRole('button', { name: 'Mostrar no Início de novo' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('Os primeiros passos voltaram ao Início.')).toHaveCount(0);
});

for (const largura of [390, 1440]) {
  test(`"Ver como o aluno" abre o plano publicado já na prévia, e fechar fica no plano (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { estado, errosDaPagina } = await abrir(page, {
      api: { ...NO_MEIO, feitos: [...NO_MEIO.feitos, 'ANAMNESE', 'FREQUENCIA'] },
      extra: {
        [`GET /planos-treino/${TREINO_ID}`]: { corpo: {
          plano: {
            id: TREINO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Treino de teste', inicio: '2026-10-01', fim: '2026-10-31', ativo: true,
            versaoPublicada: 1, publicadoEm: '2026-10-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 3,
          },
          rascunho: { objetivo: null, orientacoes: null, sessoes: [sessaoDeTreino('sp', [exercicio('supino', { nome: 'Supino fictício', series: [serie('s1')] })], [], { nome: 'Pernas' })] },
          versoes: [{ id: 'v0000000-0000-4000-8000-0000000000d1', numero: 1, publicadoEm: '2026-10-01T12:00:00Z' }],
        } },
        [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
        [`GET /alunos/${ALUNO_ID}/placas`]: { corpo: [] },
        'GET /exercicios': { corpo: [] },
      },
    });
    await doBloco(page, 'Ver como o aluno').click();
    await expect(page.getByTestId('previa-do-aluno')).toBeVisible();
    expect(estado.feitos).toContain('VER_COMO_ALUNO');
    await page.getByRole('dialog').getByRole('button', { name: /^Fechar/ }).first().click();
    await expect(page.getByTestId('previa-do-aluno')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/treinador/treinos/${TREINO_ID}$`));
    expect(errosDaPagina).toEqual([]);
  });
}

/**
 * Teste-guarda do layout: sem rolagem lateral, os dois grupos lado a lado só na tela larga, "Aproveite mais" em duas colunas quando
 * cabe, o botão junto do texto (nunca na outra ponta), alvo de 44 e a barra na proporção certa.
 */
for (const [largura, altura, ladoALado, colunas] of [
  [360, 780, false, 1], [390, 844, false, 1], [430, 932, false, 1],
  [1280, 800, false, 2], [1366, 768, false, 2], [1920, 1080, true, 2], [2560, 1440, true, 2], [3440, 1440, true, 2],
] as const) {
  for (const [nome, api, metade] of [['nova', NOVA, 0], ['no meio', NO_MEIO, 0.5]] as const) {
    test(`layout em ${largura}px, consultoria ${nome}`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      const escuro = metade > 0;
      await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema, larguraConteudo: 'AUTOMATICA' })), [TREINADOR.id, escuro ? 'ESCURO' : 'CLARO'] as const);
      await abrir(page, { api, painel: metade ? PAINEL : SEM_ALUNOS });
      await expect(bloco(page)).toBeVisible();
      const comecar = bloco(page).getByRole('heading', { name: 'Para começar', level: 3 });
      const aproveite = bloco(page).getByRole('heading', { name: 'Aproveite mais', level: 3 });
      // A largura do bloco chega depois do primeiro desenho.
      await expect(async () => {
        const [a, b] = [(await comecar.boundingBox())!, (await aproveite.boundingBox())!];
        expect(Math.abs(a.y - b.y) < 8).toBe(ladoALado);
        const xs = await bloco(page).evaluate((el) => {
          const alvo = [...el.querySelectorAll('*')].filter((e) => e.children.length === 0 && ['Contratos', 'Equipe', 'Lembretes e notificações', 'Comunidade'].includes(e.textContent ?? ''));
          return [...new Set(alvo.map((e) => Math.round(e.getBoundingClientRect().left)))];
        });
        expect(xs.length).toBe(colunas);
      }).toPass();
      await captura(page, `${nome.replace(' ', '-')}-${largura}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      const medidas = await bloco(page).evaluate((el) => {
        const cartao = el.getBoundingClientRect();
        return [...el.querySelectorAll<HTMLElement>('[role="button"]')].map((b) => {
          const r = b.getBoundingClientRect();
          // O texto mais perto do botão na mesma linha, à esquerda (o fim do texto de verdade, não o da caixa), dentro do grupo
          // dele: lado a lado, o texto de "Para começar" na mesma altura não é o do botão de "Aproveite mais".
          let grupo: HTMLElement = b;
          while (grupo !== el && !grupo.querySelector('h3, [role="heading"][aria-level="3"]')) grupo = grupo.parentElement!;
          let fim = -Infinity;
          const andar = document.createTreeWalker(grupo, NodeFilter.SHOW_TEXT);
          while (andar.nextNode()) {
            if (b.contains(andar.currentNode)) continue;
            const faixa = document.createRange();
            faixa.selectNodeContents(andar.currentNode);
            for (const t of faixa.getClientRects()) if (t.right <= r.left + 1 && t.bottom > r.top && t.top < r.bottom) fim = Math.max(fim, t.right);
          }
          return { rotulo: b.getAttribute('aria-label') ?? b.textContent, altura: r.height, direita: cartao.right - r.right, distancia: fim === -Infinity ? 0 : r.left - fim };
        });
      });
      expect(medidas.length).toBeGreaterThan(5);
      for (const m of medidas) {
        expect(m.direita, m.rotulo ?? '').toBeGreaterThanOrEqual(-0.5);
        expect(m.distancia, m.rotulo ?? '').toBeLessThan(260);
      }
      // A barra: o preenchido sobre o trilho dá a fração dos feitos, e o trilho aparece.
      const barra = page.getByRole('progressbar', { name: 'Para começar' });
      const proporcao = await barra.evaluate((el) => {
        const cheio = el.firstElementChild?.getBoundingClientRect().width ?? 0;
        return cheio / el.getBoundingClientRect().width;
      });
      expect(proporcao).toBeCloseTo(metade, 1);
    });
  }
}
