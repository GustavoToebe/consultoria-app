import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, EscolhaDoItem, ItemDieta, PropostaDoPlano } from '../src/api/tipos';
import { carga, exercicio, serie, sessao } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { ALTERACAO, abrir, botao, campo, capturar, CONFIGURACAO, enviar, painel, PERMISSOES, RESPOSTA } from './agente-treinador.dados';
import { erroApi, json, type RespostasApi } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, planoDetalhe } from './editor-inspetor.dados';

/**
 * Prévia do plano novo no chat do Over (passo A4 de `docs/planos/over-do-treinador-24-12.md`): o plano inteiro, "Por que assim",
 * as fontes, o que a biblioteca não tem para escolher, Aplicar, Desfazer, erros e as oito larguras. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const NOVO_ID = 'p0000000-0000-4000-8000-0000000000f9';
const ID = 'e0000000-0000-4000-8000-0000000000a4';
const FICHA = `/treinador/alunos/${ALUNO_ID}`;
const PERMISSOES_COM_DIETA = [...PERMISSOES, 'DIETA_ALTERAR'];
const NOME_LONGO = 'Desenvolvimento unilateral com halter sentado no banco inclinado';

const series = (uid: string, n: number, p: Parameters<typeof serie>[1] = {}) => Array.from({ length: n }, (_, i) => serie(`${uid}-${i}`, { repsMin: 8, repsMax: 12, descansoSegundos: 90, carga: carga('CARGA_TRABALHO'), ...p }));
const daBiblioteca = (n: number) => ({ exercicioId: BIBLIOTECA[n].id, nome: BIBLIOTECA[n].nome, modalidade: BIBLIOTECA[n].modalidade as string });

function propostaDeTreino(): PropostaDoPlano {
  return {
    id: ID, tipo: 'TREINO', planoId: null, alunoId: ALUNO_ID, aluno: 'Aluna Fictícia', plano: 'Hipertrofia em 2 dias', diferencas: [],
    consideracoes: [{ dado: 'Treina duas vezes por semana', origem: 'anamnese de 12/12/2026' }],
    situacao: 'ABERTA', expiraEm: new Date(Date.now() + 60 * 60_000).toISOString(), alteracaoId: null, desfeita: false,
    novo: {
      treino: {
        objetivo: 'Hipertrofia', orientacoes: null,
        sessoes: [
          sessao('na', [
            exercicio('n1', { ...daBiblioteca(0), series: series('n1', 4) }),
            exercicio('n2', { exercicioId: null, nome: 'Crossover na polia baixa', modalidade: null, series: series('n2', 3, { repsMin: null, repsMax: null, descansoSegundos: null, carga: null }) }),
          ], [], { nome: 'Superiores', diaSemana: 1 }),
          sessao('nb', [
            exercicio('n3', { ...daBiblioteca(3), series: series('n3', 3) }),
            exercicio('n4', { exercicioId: null, nome: NOME_LONGO, modalidade: null, series: series('n4', 3) }),
          ], [], { nome: 'Ombros e braços', diaSemana: 4 }),
        ],
      },
      porQue: ['Dois dias por semana: cada grupo aparece uma vez, com volume concentrado.', 'Descanso de 90 segundos, como no seu Como eu trabalho.'],
      fontes: [{ id: 'f0000000-0000-4000-8000-0000000000b1', nome: 'Método de hipertrofia (apostila fictícia)' }],
      naoEncontrados: [
        { uid: 'n2', onde: 'Superiores', nome: 'Crossover na polia baixa', candidatos: [{ id: BIBLIOTECA[2].id, nome: BIBLIOTECA[2].nome }, { id: BIBLIOTECA[1].id, nome: BIBLIOTECA[1].nome }] },
        { uid: 'n4', onde: 'Ombros e braços', nome: NOME_LONGO, candidatos: [] },
      ],
    },
  };
}

const item = (uid: string, nome: string, quantidade: number | null, valores: Partial<ItemDieta> = {}): ItemDieta =>
  ({ uid, alimentoId: `a-${uid}`, nome, quantidade, unidade: 'g', kcal: 160, proteina: 12, carboidrato: 20, gordura: 4, manual: false, ...valores });
const refeicao = (uid: string, nome: string, horario: string, itens: ItemDieta[]) =>
  ({ uid, nome, horario, observacao: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }] });
const SEM_VALOR = { alimentoId: null, kcal: null, proteina: null, carboidrato: null, gordura: null };

function propostaDeDieta(): PropostaDoPlano {
  const dieta: ConteudoDieta = {
    objetivo: 'Emagrecimento', dataInicio: null, profissional: null, variacoes: [], orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: null, aguaLitros: null,
    refeicoes: [
      refeicao('r1', 'Café da manhã', '07:00', [item('i1', 'Aveia em flocos', 40), item('i2', 'Iogurte fictício', 170, SEM_VALOR)]),
      refeicao('r2', 'Almoço', '12:30', [item('i3', 'Arroz branco cozido', 120), item('i4', 'Peito de frango grelhado', 150)]),
    ],
  };
  return {
    ...propostaDeTreino(), tipo: 'DIETA', plano: 'Dieta de 1.600 kcal', consideracoes: [],
    novo: { dieta, porQue: ['Proteína em todas as refeições.'], fontes: [], naoEncontrados: [{ uid: 'i2', onde: 'Café da manhã', nome: 'Iogurte fictício', candidatos: [] }] },
  };
}

const ALIMENTOS = [['b1', 'Iogurte natural'], ['b2', 'Leite desnatado']].map(([id, nome]) => ({
  id, nome, tipo: 'ALIMENTO', baseQuantidade: 100, baseUnidade: 'g', kcal: 60, proteina: 4, carboidrato: 6, gordura: 2, fibra: 0, grupo: 'Leite e derivados', origem: 'PROPRIO',
})) as unknown as Alimento[];

/** O servidor do plano novo: guarda as escolhas, cria o rascunho ao confirmar e o arquiva ao desfazer. */
function servidor(inicial: PropostaDoPlano, extras: RespostasApi = {}) {
  let p = inicial;
  const nomeDe = (id: string) => [...BIBLIOTECA, ...ALIMENTOS].find((x) => x.id === id)!.nome;
  const escolher = (e: EscolhaDoItem) => {
    p = structuredClone(p);
    const novo = p.novo!;
    novo.naoEncontrados = novo.naoEncontrados.filter((n) => n.uid !== e.uid);
    const listas: { uid: string; nome: string }[][] = [...(novo.treino?.sessoes.map((s) => s.exercicios) ?? []), ...(novo.dieta?.refeicoes.map((r) => r.opcoes[0].itens) ?? [])];
    for (const lista of listas) {
      const i = lista.findIndex((x) => x.uid === e.uid);
      if (i < 0) continue;
      if (e.bibliotecaId) lista[i].nome = nomeDe(e.bibliotecaId); else lista.splice(i, 1);
    }
  };
  const plano = () => { const d = planoDetalhe(false); return { ...d.plano, id: NOVO_ID, titulo: inicial.plano }; };
  const rotas: RespostasApi = {
    'GET /alimentos': { corpo: ALIMENTOS },
    'POST /agente/conversas/{id}/mensagens': { corpo: { ...RESPOSTA, resposta: 'Montei a prévia. Confira antes de aplicar.', proposta: inicial } },
    [`GET /agente/propostas/${ID}`]: (_r, route) => json(route, p),
    [`POST /agente/propostas/${ID}/escolhas`]: (r, route) => { (r.corpo as { escolhas: EscolhaDoItem[] }).escolhas.forEach(escolher); return json(route, p); },
    [`POST /agente/propostas/${ID}/recusar`]: (_r, route) => { p = { ...p, situacao: 'RECUSADA' }; return json(route, p); },
    [`POST /agente/propostas/${ID}/confirmar`]: (_r, route) => { p = { ...p, situacao: 'APLICADA', planoId: NOVO_ID, alteracaoId: ALTERACAO.id }; return json(route, p); },
    [`GET /planos-treino/${NOVO_ID}`]: (_r, route) => json(route, { ...planoDetalhe(false), plano: plano() }),
    ...extras,
  };
  return rotas;
}

async function pedir(page: Page, largura: number, rotas: RespostasApi, extra: { tema?: 'CLARO' | 'ESCURO'; permissoes?: string[]; caminho?: string } = {}) {
  const api = await abrir(page, { largura, permissoes: PERMISSOES_COM_DIETA, ...extra, rotas });
  await botao(page).first().click();
  await campo(page).fill('Monte um plano novo para dois dias');
  await enviar(page).click();
  const cartao = painel(page, largura).getByTestId('proposta-do-agente');
  await expect(cartao).toBeVisible();
  return { api, cartao };
}
const postsDaProposta = (pedidos: { metodo: string; caminho: string; corpo?: unknown }[]) => pedidos.filter((x) => x.metodo === 'POST' && x.caminho.startsWith('/agente/propostas'));
/** A folha da biblioteca, por cima da conversa (no celular, ela também é uma folha). */
const folha = (page: Page) => page.getByRole('dialog', { name: /^Escolher (exercício|alimento)/ });

for (const largura of [390, 1280]) {
  test.describe(`plano novo em ${largura} px`, () => {
    test('treino: confere o plano inteiro, resolve o que falta, aplica, abre e desfaz', async ({ page }) => {
      const { api, cartao } = await pedir(page, largura, servidor(propostaDeTreino()));
      await expect(cartao.getByText('Faltam 2 escolhas')).toBeVisible();
      await expect(cartao.getByText('2 sessões · 4 exercícios · 13 séries')).toBeVisible();
      const plano = cartao.getByTestId('plano-inteiro');
      await expect(plano.getByRole('group', { name: 'Segunda · Superiores' }).getByText('Supino reto com barra')).toBeVisible();
      await expect(plano.getByText('4 × 8 a 12 reps · Descanso 1 min 30 s · Carga de trabalho')).toBeVisible();
      await expect(plano.getByText('3 × — reps · Descanso — · Carga —')).toBeVisible();
      await expect(plano.getByText('Não encontrado')).toHaveCount(2);
      await expect(cartao.getByTestId('por-que-assim').getByRole('listitem')).toHaveCount(2);
      await expect(cartao.getByRole('button', { name: /Método de hipertrofia/ })).toBeVisible();
      await expect(cartao.getByRole('button', { name: 'Aplicar como rascunho novo' })).toBeDisabled();
      await expect(cartao.getByText('Antes, resolva o que não foi encontrado.')).toBeVisible();

      const faltam = cartao.getByTestId('nao-encontrados');
      await faltam.getByRole('radio', { name: 'Crucifixo na máquina' }).click();
      // O segundo não tem parecido: vem da biblioteca, que não oferece cardio nem exercício manual.
      await faltam.getByRole('button', { name: new RegExp(`^Procurar na biblioteca no lugar de ${NOME_LONGO}`) }).click();
      await expect(folha(page).getByText('Paralelas')).toBeVisible();
      await expect(folha(page).getByText('Esteira')).toHaveCount(0);
      await capturar(page, `procurar-${largura}`);
      await folha(page).getByText('Paralelas').click();
      await expect(folha(page)).toHaveCount(0);
      await expect(faltam.getByRole('radio', { name: 'Paralelas' })).toBeChecked();
      expect(postsDaProposta(api.pedidos)).toEqual([]);
      await capturar(page, `escolhas-${largura}`, true);
      await faltam.getByRole('button', { name: 'Confirmar 2 escolhas' }).click();
      await expect(faltam).toHaveCount(0);
      expect(postsDaProposta(api.pedidos).at(-1)?.corpo).toEqual({ escolhas: [{ uid: 'n2', bibliotecaId: BIBLIOTECA[2].id }, { uid: 'n4', bibliotecaId: BIBLIOTECA[5].id }] });
      await expect(cartao.getByText('Falta confirmar')).toBeVisible();
      await expect(plano.getByText('Paralelas')).toBeVisible();
      await expect(plano.getByText('Não encontrado')).toHaveCount(0);

      await cartao.getByRole('button', { name: 'Aplicar como rascunho novo' }).click();
      await expect(cartao.getByText('Aplicada')).toBeVisible();
      await expect(cartao.getByText(/O rascunho novo está na pasta do aluno/)).toBeVisible();
      await capturar(page, `aplicada-${largura}`, true);
      await cartao.getByRole('button', { name: 'Desfazer' }).click();
      await expect(cartao.getByText('Desfeita')).toBeVisible();
      await expect(cartao.getByRole('button', { name: 'Desfazer' })).toHaveCount(0);
      await expect(cartao.getByRole('button', { name: 'Abrir rascunho' })).toHaveCount(0);
      await expect(cartao.getByRole('button', { name: 'Abrir a ficha' })).toBeVisible();
      await capturar(page, `desfeita-${largura}`, true);
    });

    test('aplicada: as listas de planos do aluno são lidas de novo e o rascunho novo abre no editor', async ({ page }) => {
      const p = propostaDeTreino();
      p.novo!.naoEncontrados = [];
      const { api, cartao } = await pedir(page, largura, servidor(p));
      const listas = () => api.pedidos.filter((x) => x.caminho === `/alunos/${ALUNO_ID}/planos-treino`).length;
      await expect.poll(listas).toBeGreaterThan(0);
      const antes = listas();
      await cartao.getByRole('button', { name: 'Aplicar como rascunho novo' }).click();
      await expect(cartao.getByText('Aplicada')).toBeVisible();
      await expect.poll(listas).toBeGreaterThan(antes);
      await cartao.getByRole('button', { name: 'Abrir rascunho' }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/treinos/${NOVO_ID}/editar`));
    });

    test('dieta: total, "—" no que falta, escolher na biblioteca sem TACO e tirar do plano', async ({ page }) => {
      const { api, cartao } = await pedir(page, largura, servidor(propostaDeDieta()));
      await expect(cartao.getByText('Falta 1 escolha')).toBeVisible();
      await expect(cartao.getByText('2 refeições · 4 itens')).toBeVisible();
      await expect(cartao.getByTestId('plano-inteiro').getByText('Peito de frango grelhado')).toBeVisible();
      await expect(cartao.getByTestId('fontes-da-proposta')).toHaveCount(0);
      await capturar(page, `dieta-${largura}`, true);
      const faltam = cartao.getByTestId('nao-encontrados');
      await faltam.getByRole('button', { name: /^Procurar na biblioteca/ }).click();
      await folha(page).getByRole('textbox', { name: 'Buscar alimento' }).fill('iogurte');
      await expect(folha(page).getByText('Iogurte natural')).toBeVisible();
      await page.waitForTimeout(500);
      expect(api.pedidos.some((x) => x.caminho.includes('taco'))).toBe(false);
      await folha(page).getByText('Iogurte natural').click();
      await expect(faltam.getByRole('radio', { name: 'Iogurte natural' })).toBeChecked();
      // Mudou de ideia antes de confirmar: só a última escolha vai.
      await faltam.getByRole('radio', { name: 'Tirar do plano' }).click();
      await faltam.getByRole('button', { name: 'Confirmar 1 escolha' }).click();
      await expect(faltam).toHaveCount(0);
      expect(postsDaProposta(api.pedidos).map((x) => x.corpo)).toEqual([{ escolhas: [{ uid: 'i2', bibliotecaId: null }] }]);
      await expect(cartao.getByText('2 refeições · 3 itens')).toBeVisible();
      await expect(cartao.getByRole('button', { name: 'Aplicar como rascunho novo' })).toBeEnabled();
    });

    test('sem pasta aberta: diz o que fazer e leva à ficha', async ({ page }) => {
      const p = propostaDeTreino();
      p.novo!.naoEncontrados = [];
      const { cartao } = await pedir(page, largura, servidor(p, {
        [`POST /agente/propostas/${ID}/confirmar`]: erroApi(409, 'Este aluno não tem uma pasta aberta. Crie uma na ficha dele e aplique de novo.', 'ALUNO_SEM_PASTA'),
      }));
      await cartao.getByRole('button', { name: 'Aplicar como rascunho novo' }).click();
      await expect(cartao.getByText(/não tem uma pasta aberta/)).toBeVisible();
      await capturar(page, `sem-pasta-${largura}`, true);
      await cartao.getByRole('button', { name: 'Abrir a ficha' }).click();
      await expect(page).toHaveURL(new RegExp(`${FICHA}$`));
    });

    test('a API recusa a escolha: o erro aparece, a escolha fica e dá para tentar de novo', async ({ page }) => {
      const { cartao } = await pedir(page, largura, servidor(propostaDeTreino(), { [`POST /agente/propostas/${ID}/escolhas`]: erroApi(404, 'Este item não existe mais na biblioteca.', 'NAO_ENCONTRADO') }));
      const faltam = cartao.getByTestId('nao-encontrados');
      await faltam.getByRole('radio', { name: 'Crucifixo na máquina' }).click();
      await faltam.getByRole('button', { name: 'Confirmar 1 escolha' }).click();
      await expect(cartao.getByText('Este item não existe mais na biblioteca.')).toBeVisible();
      await expect(faltam.getByRole('radio', { name: 'Crucifixo na máquina' })).toBeChecked();
      await expect(faltam.getByRole('button', { name: 'Confirmar 1 escolha' })).toBeEnabled();
    });

    test('sem ver a biblioteca: lê o plano e recusa, mas não escolhe nem aplica', async ({ page }) => {
      const { cartao } = await pedir(page, largura, servidor(propostaDeTreino()), { permissoes: PERMISSOES.filter((c) => c !== 'BIBLIOTECA_LER') });
      await expect(cartao.getByText(/O seu perfil não tem essa permissão/)).toBeVisible();
      await expect(cartao.getByRole('radio')).toHaveCount(0);
      await expect(cartao.getByRole('button', { name: /^(Procurar|Confirmar)/ })).toHaveCount(0);
      await expect(cartao.getByRole('button', { name: 'Aplicar como rascunho novo' })).toBeDisabled();
      await capturar(page, `sem-biblioteca-${largura}`, true);
      await cartao.getByRole('button', { name: 'Recusar' }).click();
      await expect(cartao.getByText('Recusada')).toBeVisible();
    });

    test('resposta interrompida com a prévia pronta, seis candidatos quase iguais e o prazo que anda a cada escolha', async ({ page }) => {
      const hora = (d: string) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
      const p = propostaDeTreino();
      p.expiraEm = new Date(Date.now() + 5 * 60_000).toISOString();
      const nomes = ['Crossover na polia média', 'Crossover na polia media', 'Crossover na Polia Média', 'Cross-over na polia média', 'Crossover, polia média', 'Crossover (polia média)'];
      p.novo!.naoEncontrados = [{ ...p.novo!.naoEncontrados[0], candidatos: nomes.map((nome, i) => ({ id: `c${i}`, nome })) }];
      const depois = { ...p, expiraEm: new Date(Date.now() + 60 * 60_000).toISOString(), novo: { ...p.novo!, naoEncontrados: [] } };
      const aviso = 'Parei antes de terminar o texto, mas a prévia do plano está pronta no cartão.';
      const { api, cartao } = await pedir(page, largura, servidor(p, {
        'POST /agente/conversas/{id}/mensagens': { corpo: { ...RESPOSTA, resposta: aviso, citacoes: [], proposta: p } },
        [`POST /agente/propostas/${ID}/escolhas`]: { corpo: depois },
      }));
      await expect(painel(page, largura).getByText(aviso)).toBeVisible();
      await expect(cartao.getByText(`Vale até ${hora(p.expiraEm)}.`)).toBeVisible();
      await expect(cartao.getByRole('radio')).toHaveCount(7);
      await cartao.getByRole('radio', { name: nomes[1], exact: true }).click();
      await capturar(page, `seis-candidatos-${largura}`, true);
      await cartao.getByRole('button', { name: 'Confirmar 1 escolha' }).click();
      await expect(cartao.getByText(`Vale até ${hora(depois.expiraEm)}.`)).toBeVisible();
      expect(postsDaProposta(api.pedidos)[0].corpo).toEqual({ escolhas: [{ uid: 'n2', bibliotecaId: 'c1' }] });
    });

    test('vencida: o plano fica fechado para ler e não há o que aplicar', async ({ page }) => {
      const { cartao } = await pedir(page, largura, servidor({ ...propostaDeTreino(), situacao: 'VENCIDA' }));
      await expect(cartao.getByText('Venceu')).toBeVisible();
      await expect(cartao.getByRole('button', { name: /^(Aplicar|Recusar|Confirmar|Abrir rascunho)/ })).toHaveCount(0);
      await expect(cartao.getByTestId('plano-inteiro')).toHaveCount(0);
      await capturar(page, `vencida-${largura}`);
      await cartao.getByRole('button', { name: 'Plano inteiro' }).click();
      await expect(cartao.getByTestId('plano-inteiro')).toBeVisible();
    });
  });
}

for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`a prévia cabe em ${largura} px (${tema.toLowerCase()}): sem rolagem lateral e nada passa do cartão`, async ({ page }) => {
      const { cartao } = await pedir(page, largura, servidor(propostaDeTreino()), { tema });
      await expect(cartao.getByTestId('nao-encontrados')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      const sobra = await cartao.evaluate((el) => {
        const { left, right } = el.getBoundingClientRect();
        return [...el.querySelectorAll('*')].filter((n) => { const r = n.getBoundingClientRect(); return r.width > 1 && (r.right > right + 1 || r.left < left - 1); }).map((n) => n.textContent?.slice(0, 40));
      });
      expect(sobra).toEqual([]);
      await capturar(page, `larguras-${largura}-${tema}`, true);
      if (largura < 1280) return;
      await page.getByRole('button', { name: 'Expandir' }).click();
      await expect(cartao.getByTestId('nao-encontrados')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await capturar(page, `coluna-${largura}-${tema}`, true);
    });
  }
}

for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`abas em 390 px (${tema.toLowerCase()}): a seta cobre a letra cortada até a borda da rolagem`, async ({ page }) => {
    await abrir(page, { largura: 390, tema, caminho: `${CONFIGURACAO}?aba=percebeu` });
    const seta = page.getByTestId('seta-esquerda');
    await expect(seta).toBeVisible();
    const faixa = (await page.getByTestId('faixa-rolavel').first().locator('> div').first().boundingBox())!;
    expect((await seta.boundingBox())!.x).toBeLessThanOrEqual(faixa.x + 0.5);
    await capturar(page, `abas-390-${tema}`);
  });
}
