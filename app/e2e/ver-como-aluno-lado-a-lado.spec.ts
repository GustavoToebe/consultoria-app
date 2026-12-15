import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConteudoDieta, ConteudoTreino, FatoresDoAlimento, PlanoDetalhe, VersaoDetalhe } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { ALUNO, erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { fixarHoje, SESSOES_COM_DIAS, sessaoDeAlunoComTreino } from './aluno';

/**
 * "Ver como o aluno" igual ao celular (lote 5A, 14/12, `docs/planos/ver-como-aluno-14-12.md`): o mesmo plano aberto pelo
 * aluno (rotas `/aluno/*`, com o pacote da API falsa) e pela prévia do treinador, a 390 px nos temas claro, areia e escuro (e a 1280 no claro), com capturas lado
 * a lado e os textos que as duas telas têm de ter iguais. Só dados fictícios. `VER_COMO_CAPTURAS=<pasta>` grava as capturas
 * fora do repositório.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PASTA = process.env.VER_COMO_CAPTURAS;
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const TREINO_ID = 'p0000000-0000-4000-8000-0000000000a1';
const DIETA_ID = 'p0000000-0000-4000-8000-0000000000b1';
const ORIENTACOES = 'Leia antes do primeiro treino (fictício).';
const LARGURA = 390;

const CONTEUDO_TREINO: ConteudoTreino = {
  metodologia: { id: 'metodo-ficticio', nome: 'Metodologia de teste', configuracao: CONFIGURACAO_PADRAO },
  objetivo: 'Ganhar força (fictício)',
  orientacoes: ORIENTACOES,
  sessoes: SESSOES_COM_DIAS,
};

const CONTEUDO_DIETA: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [{ titulo: 'Hidratação fictícia', texto: 'Beba água ao longo do dia.' }],
  observacoes: 'Evite frituras fictícias.', suplementacao: [], ergogenicos: null, aguaLitros: 2, variacoes: [],
  refeicoes: [{
    uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null,
    opcoes: [{ uid: 'almoco-a', rotulo: 'A', itens: [{
      uid: 'arroz', alimentoId: 'arroz', nome: 'Arroz fictício', quantidade: 150, unidade: 'g',
      kcal: 190, proteina: 4, carboidrato: 42, gordura: 0.4, manual: false, fatorCorrecao: null, fatorCoccao: null,
    }] }],
  }],
};
const FATORES: FatoresDoAlimento[] = [{ alimentoId: 'arroz', fatorCorrecao: null, fatorCoccao: null, grupo: 'Cereais e derivados' }];

const resumo = (id: string, titulo: string) => ({
  id, alunoId: ALUNO_ID, pastaId: null, titulo, inicio: '2026-10-05', fim: '2026-11-01', ativo: true,
  versaoPublicada: 1, publicadoEm: '2026-10-05T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 3,
});
const TREINO: PlanoDetalhe<ConteudoTreino> = {
  plano: resumo(TREINO_ID, 'Treino de outubro'), rascunho: CONTEUDO_TREINO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000a1', numero: 1, publicadoEm: '2026-10-05T12:00:00Z' }],
};
const DIETA: PlanoDetalhe<ConteudoDieta> = {
  plano: resumo(DIETA_ID, 'Dieta de outubro'), rascunho: CONTEUDO_DIETA,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000b1', numero: 1, publicadoEm: '2026-10-05T12:00:00Z' }],
};
const DIETA_DO_ALUNO: VersaoDetalhe<ConteudoDieta> = {
  id: 'd0000000-0000-4000-8000-000000000001', planoId: DIETA_ID, numero: 1, titulo: 'Dieta de outubro',
  inicio: '2026-10-05', fim: '2026-11-01', publicadoEm: '2026-10-05T12:00:00Z', conteudo: CONTEUDO_DIETA,
};

type Tema = 'CLARO' | 'AREIA' | 'ESCURO';
const TEMAS: Tema[] = ['CLARO', 'AREIA', 'ESCURO'];

async function tema(page: Page, id: string, t: Tema) {
  await page.addInitScript(([u, x]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: x })), [id, t] as const);
  await fixarHoje(page);
}

async function comoAluno(page: Page, t: Tema) {
  await page.setViewportSize({ width: LARGURA, height: 1400 });
  await tema(page, ALUNO.id, t);
  const base = await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS);
  const painel = (base['GET /aluno/painel'] as { corpo: { treino: { conteudo: ConteudoTreino } } }).corpo;
  return simularApi(page, {
    ...base,
    'GET /aluno/painel': { corpo: { ...painel, treino: { ...painel.treino, conteudo: CONTEUDO_TREINO } } },
    'GET /aluno/dieta': { corpo: { dieta: DIETA_DO_ALUNO } },
    'GET /aluno/pesos': { corpo: [] },
  });
}

async function comoTreinador(page: Page, extra: RespostasApi, largura: number, t: Tema) {
  await page.setViewportSize({ width: largura, height: largura > LARGURA ? 900 : 1400 });
  await tema(page, TREINADOR.id, t);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluno Teste' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: [] },
    'GET /alimentos': { corpo: [] },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...extra,
  });
}

async function capturar(page: Page, nome: string) {
  if (PASTA) await page.screenshot({ path: `${PASTA}/${nome}.png` });
}

/** Um título (`heading`) ou um texto exato (string) ou parcial (RegExp). */
type Peca = string | RegExp | { titulo: string };

/**
 * As peças que o aluno vê, na ordem da tela (de cima para baixo). A mesma lista vale para as duas telas: é o que torna a
 * prévia "igual ao celular". O que é só da prévia (a faixa da D4, o motivo dos desabilitados) não entra.
 */
const TELAS: Record<'treino' | 'dia' | 'exercicio' | 'dieta', Peca[]> = {
  treino: [{ titulo: 'Treino' }, 'Divisões da semana', 'Peito e tríceps', 'Costas e bíceps', 'Pernas', 'Orientações do treinador', 'Baixar PDF do treino'],
  dia: [{ titulo: 'Segunda · Peito e tríceps' }, '5 exercícios programados', 'Hoje · 19/10/2026', /0 de 15 séries feitas/, 'Começar treino', 'Outras datas',
    'Registrar em outro dia', /Exercício sae1/, /Exercício sae5/, /^Cada série marcada fica salva no aparelho/],
  exercicio: ['Segunda - Peito e tríceps', 'Exercício 1 de 5', { titulo: 'Exercício sae1' }, 'Como fazer', /^Descanso/, 'Carga de trabalho de hoje', /^Séries/,
    'Lista do dia', /O que você digita também fica guardado no aparelho/],
  dieta: [{ titulo: 'Dieta' }, 'Água de hoje', 'Orientações', 'Observações', 'Lista de compras', 'Total do dia', 'Almoço', 'Arroz fictício', 'Baixar PDF da dieta'],
};

async function emOrdem(raiz: Page | Locator, pecas: Peca[]) {
  let antes = -Infinity;
  for (const p of pecas) {
    const l = (typeof p === 'object' && 'titulo' in p ? raiz.getByRole('heading', { name: p.titulo, exact: true }) : raiz.getByText(p, { exact: typeof p === 'string' })).first();
    await expect(l, `${String(typeof p === 'object' && 'titulo' in p ? p.titulo : p)} na tela`).toBeVisible();
    const y = (await l.boundingBox())!.y;
    // Folga de 4 px: peças na mesma linha (o selo "Hoje" e a contagem) alinham pelo centro, não pelo topo.
    expect(y, `${String(typeof p === 'object' && 'titulo' in p ? p.titulo : p)} depois da peça anterior`).toBeGreaterThanOrEqual(antes - 4);
    antes = y;
  }
}

for (const t of TEMAS) test(`aluno de verdade a 390 px (${t}): treino, dia, exercício e dieta`, async ({ page }) => {
  const sufixo = `aluno-${t.toLowerCase()}`;
  const { errosDaPagina } = await comoAluno(page, t);
  await page.goto('/aluno/treino');
  await emOrdem(page, TELAS.treino);
  await capturar(page, `1-treino-${sufixo}`);
  await page.goto('/aluno/sessao/sa?data=2026-10-19');
  await emOrdem(page, TELAS.dia);
  await capturar(page, `2-dia-${sufixo}`);
  await page.goto('/aluno/sessao/sa/sae1?data=2026-10-19');
  await emOrdem(page, TELAS.exercicio);
  await expect(page.getByRole('button', { name: 'Próximo: Exercício sae2' })).toBeVisible();
  await capturar(page, `3-exercicio-${sufixo}`);
  await page.goto('/aluno/dieta');
  await emOrdem(page, TELAS.dieta);
  await capturar(page, `4-dieta-${sufixo}`);
  expect(errosDaPagina).toEqual([]);
});

// 390 px nos três temas; 1280 px no claro (a moldura do celular no PC).
for (const [largura, t] of [...TEMAS.map((x) => [LARGURA, x] as const), [1280, 'CLARO'] as const]) {
  test(`"Ver como o aluno" a ${largura} px (${t}): as mesmas peças, na mesma ordem, e só GET`, async ({ page }) => {
    const sufixo = `previa-${largura}-${t.toLowerCase()}`;
    const { errosDaPagina, naoTratadas } = await comoTreinador(page, {
      [`GET /planos-treino/${TREINO_ID}`]: { corpo: TREINO },
      [`GET /planos-dieta/${DIETA_ID}`]: { corpo: DIETA },
      'GET /alimentos/fatores': { corpo: FATORES },
    }, largura, t);
    await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
    const escritas: string[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET' && !(r.method() === 'HEAD' && new URL(r.url()).pathname === '/')) escritas.push(`${r.method()} ${r.url()}`); });
    const doTreino = page.getByRole('button', { name: 'Ver como o aluno' });
    await expect(doTreino).toBeVisible();
    // Abrir a página renova a sessão (POST do refresh): isso é do editor, não da prévia; conta só daqui em diante.
    escritas.length = 0;
    await doTreino.click();
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await emOrdem(folha, TELAS.treino);
    // O título do plano é nome de trabalho do treinador: o aluno não o vê (25/11).
    await expect(folha.getByText(/Treino de outubro/)).toHaveCount(0);
    await capturar(page, `1-treino-${sufixo}`);
    await folha.getByRole('button', { name: /Peito e tríceps/ }).click();
    await emOrdem(folha, TELAS.dia);
    await capturar(page, `2-dia-${sufixo}`);
    // "Começar treino" só anda dentro da prévia: abre o primeiro exercício, sem gravar o início.
    await folha.getByRole('button', { name: 'Começar treino' }).click();
    await emOrdem(folha, TELAS.exercicio);
    // "Próximo" é a barra fixa de baixo (rodapé da folha): fica fora da ordem, que é a da rolagem.
    await expect(folha.getByRole('button', { name: /^Descanso/ })).toBeDisabled();
    await capturar(page, `3-exercicio-${sufixo}`);
    await folha.getByRole('button', { name: 'Próximo: Exercício sae2' }).click();
    await expect(folha.getByRole('heading', { name: 'Exercício sae2', exact: true })).toBeVisible();
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    expect(escritas).toEqual([]);
    await page.goto(`/treinador/dietas/${DIETA_ID}/editar`);
    const verComo = page.getByRole('button', { name: 'Ver como o aluno' });
    await expect(verComo).toBeVisible();
    escritas.length = 0;
    await verComo.click();
    const daDieta = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await emOrdem(daDieta, TELAS.dieta);
    await expect(daDieta.getByRole('button', { name: /^Mais um copo/ })).toBeDisabled();
    await capturar(page, `4-dieta-${sufixo}`);
    expect(escritas).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
