import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, AlunoResumo, Atualizacao, TagDaConsultoria, TagDeAluno } from '../src/api/tipos';
import { aparenciaDoChip } from '../src/dominio/corDaTag';
import { CLARO, contraste, ESCURO } from '../src/tema/tokens';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Tags de aluno (`docs/planos/tags-de-aluno.md`, passo 4): o campo dos Dados do aluno (chips, sugestões, criar ao digitar,
 * limite de 10, 409 de nome em uso, só leitura sem `ALUNO_ALTERAR`), as tags na linha da lista (2 e "+N"), o seletor no painel
 * "Filtros de alunos" (com o endereço) e a tela "Tags dos alunos" (28/11: lista + painel da tag escolhida a partir da faixa
 * normal, folha na compacta; 10 atalhos de cor em rádio e a cor personalizada, 30/11). Só dados fictícios; capturas em
 * `E2E_CAPTURAS` (ou `CAPTURAS_TAGS`) quando a variável existe (fora do repositório).
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000031';
const tag = (n: number, nome: string, cor: TagDeAluno['cor'] = '#2B6CD0'): TagDeAluno => ({ id: `70000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`, nome, cor });
const ONLINE = tag(1, 'Online', '#00799E');
const RETORNO = tag(2, 'Retorno', '#9B3FC4');
const PRESENCIAL = tag(3, 'Presencial', '#C02E93');
const AVANCADO = tag(4, 'Avançado', '#2B6CD0');
const daConsultoria = (t: TagDeAluno, totalAlunos: number, versao = 0): TagDaConsultoria => ({ ...t, totalAlunos, versao });
const CONSULTORIA: TagDaConsultoria[] = [daConsultoria(ONLINE, 3), daConsultoria(RETORNO, 1), daConsultoria(PRESENCIAL, 0), daConsultoria(AVANCADO, 2)];

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: 'Paula Fictícia', email: 'paula@exemplo.test', telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: 'paula@exemplo.test', aguardandoPrimeiroAcesso: false, tags: [ONLINE],
};
const SEM_ATUALIZACAO: Atualizacao = {
  id: null, pastaId: null, alunoId: ALUNO_ID, nomeAluno: null, dataAtualizacao: null, fase: 'NENHUMA', diasParaData: 0, diasDeAtraso: 0,
  atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 0, questionarioVersaoId: null, questionarioNome: null, modelo: null,
  respostas: null, enviadaEm: null, feedback: null, versao: null, resumo: null,
};
const PERMISSOES = [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'TREINO_LER'];
const SO_LEITURA = PERMISSOES.filter((p) => p !== 'ALUNO_ALTERAR');

/** Tags da consultoria e do aluno que o teste muda (a API falsa guarda o estado como o servidor). */
interface Estado { consultoria: TagDaConsultoria[]; doAluno: TagDeAluno[] }

function rotasDasTags(e: Estado, extra: RespostasApi = {}): RespostasApi {
  return {
    'GET /tags-de-alunos': (_p, r) => json(r, e.consultoria),
    'POST /tags-de-alunos': (p, r) => {
      const { nome, cor } = p.corpo as { nome: string; cor: TagDeAluno['cor'] };
      const nova = daConsultoria(tag(50 + e.consultoria.length, nome, cor), 0);
      e.consultoria = [...e.consultoria, nova];
      return json(r, nova, 201);
    },
    [`PUT /alunos/${ALUNO_ID}/tags`]: (p, r) => {
      const ids = (p.corpo as { tagIds: string[] }).tagIds;
      if (ids.length > 10) return json(r, erroApi(422, 'Confira as tags.', 'TAGS_LIMITE').corpo, 422);
      e.doAluno = ids.map((id) => e.consultoria.find((t) => t.id === id)!).map(({ id, nome, cor }) => ({ id, nome, cor }));
      return json(r, e.doAluno);
    },
    'PUT /tags-de-alunos/{id}': (p, r) => {
      const id = p.caminho.split('/').at(-1)!;
      const c = p.corpo as { nome: string; cor: TagDeAluno['cor']; versao: number };
      const atual = e.consultoria.find((t) => t.id === id)!;
      if (c.versao !== atual.versao) return json(r, erroApi(409, 'A tag mudou.', 'CONFLITO_EDICAO').corpo, 409);
      const nova = { ...atual, nome: c.nome, cor: c.cor, versao: atual.versao + 1 };
      e.consultoria = e.consultoria.map((t) => (t.id === id ? nova : t));
      return json(r, nova);
    },
    'DELETE /tags-de-alunos/{id}': (p, r) => {
      const id = p.caminho.split('/').at(-1)!;
      e.consultoria = e.consultoria.filter((t) => t.id !== id);
      return r.fulfill({ status: 204 });
    },
    ...extra,
  };
}

async function preparar(page: Page, o: { largura: number; altura?: number; tema?: string; permissoes?: string[]; ficha?: AlunoDetalhe; alunos?: AlunoResumo[]; rotas?: RespostasApi }) {
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, o.tema ?? 'CLARO']);
  await page.setViewportSize({ width: o.largura, height: o.altura ?? 900 });
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? PERMISSOES })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /questionarios/opcoes': { corpo: [] },
    'GET /alunos': { corpo: { itens: o.alunos ?? [], total: (o.alunos ?? []).length } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: o.ficha ?? FICHA },
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/lesoes`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/atualizacao`]: { corpo: SEM_ATUALIZACAO },
    [`GET /alunos/${ALUNO_ID}/execucoes`]: { corpo: [] },
    ...o.rotas,
  });
}

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS ?? process.env.CAPTURAS_TAGS;
  if (pasta) await page.screenshot({ path: `${pasta}/tags-${nome}.png`, fullPage: false });
}

const campo = (page: Page) => page.getByRole('combobox', { name: 'Adicionar tag ao aluno' });
const sugestoes = (page: Page) => page.getByRole('listbox', { name: 'Sugestões de tags' });
const linhaDasTags = (page: Page) => page.getByLabel(/^Tags: /);

async function abrirFicha(page: Page) {
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await expect(page.getByRole('heading', { level: 1, name: FICHA.nome })).toBeVisible();
}

async function editar(page: Page) {
  await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
  await expect(campo(page)).toBeVisible();
  await campo(page).scrollIntoViewIfNeeded();
}

for (const largura of [1280, 390]) {
  test.describe(`${largura} px`, () => {
    test('Dados do aluno: chips na leitura; na edição sugere, cria ao digitar e remove pelo botão', async ({ page }) => {
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [ONLINE] };
      const { pedidos, errosDaPagina } = await preparar(page, { largura, rotas: rotasDasTags(e) });
      await abrirFicha(page);
      await expect(linhaDasTags(page)).toHaveAttribute('aria-label', 'Tags: Online');
      await capturar(page, `ficha-leitura-${largura}-claro`);
      // A leitura não busca a lista da consultoria.
      expect(pedidos.filter((p) => p.caminho === '/tags-de-alunos')).toHaveLength(0);

      await editar(page);
      await expect(page.getByText('Rótulos só da equipe: o aluno não vê. Não use para saúde.')).toBeVisible();
      await campo(page).click();
      // Sugestões: as da consultoria que o aluno ainda não tem.
      await expect(sugestoes(page).getByRole('option')).toHaveText(['Retorno', 'Presencial', 'Avançado']);
      await capturar(page, `ficha-sugestoes-${largura}-claro`);

      // Backspace no campo vazio não apaga nenhuma tag.
      await page.keyboard.press('Backspace');
      await page.keyboard.press('Backspace');
      expect(pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);

      // Setas andam nas sugestões e o Enter escolhe a destacada.
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('button', { name: 'Remover tag Presencial' })).toBeVisible();
      expect(pedidos.filter((p) => p.metodo === 'PUT').at(-1)!.corpo).toEqual({ tagIds: [ONLINE.id, PRESENCIAL.id] });

      // Digitar um nome novo: "Criar tag" e o Enter cria com a primeira cor livre (Ciano, Roxo, Rosa e Azul em uso: Cinza) e põe no aluno.
      await campo(page).fill('Manhã');
      await expect(sugestoes(page).getByRole('option', { name: 'Criar tag “Manhã”' })).toBeVisible();
      await campo(page).press('Enter');
      await expect(page.getByRole('button', { name: 'Remover tag Manhã' })).toBeVisible();
      expect(pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/tags-de-alunos')!.corpo).toEqual({ nome: 'Manhã', cor: '#6B7280' });
      expect((pedidos.filter((p) => p.metodo === 'PUT').at(-1)!.corpo as { tagIds: string[] }).tagIds).toHaveLength(3);
      await expect(campo(page)).toHaveValue('');

      // O nome de uma tag que já existe (sem acento e caixa) usa a existente, sem criar outra.
      await campo(page).fill('AVANCADO');
      await expect(sugestoes(page).getByRole('option')).toHaveText(['Avançado']);
      await campo(page).press('Enter');
      await expect(page.getByRole('button', { name: 'Remover tag Avançado' })).toBeVisible();
      expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/tags-de-alunos')).toHaveLength(1);

      // Remover pelo botão (alvo de 44 px): espera a resposta, sem otimismo.
      const remover = page.getByRole('button', { name: 'Remover tag Online' });
      const alvo = (await remover.boundingBox())!;
      expect([Math.round(alvo.width), Math.round(alvo.height)]).toEqual([44, 44]);
      await remover.click();
      await expect(remover).toHaveCount(0);
      expect(e.doAluno.map((t) => t.nome)).toEqual(['Presencial', 'Manhã', 'Avançado']);

      // Esc fecha só a lista.
      await campo(page).click();
      await expect(sugestoes(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sugestoes(page)).toHaveCount(0);
      await expect(campo(page)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(errosDaPagina).toEqual([]);
    });

    test('Dados do aluno: 409 de nome em uso recarrega a lista e usa a tag existente; limite de 10 trava o campo', async ({ page }) => {
      // Outra pessoa criou "Noite" agora: o POST dá 409 e a lista nova já a traz.
      const noite = daConsultoria(tag(9, 'Noite', '#00799E'), 1);
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [ONLINE] };
      let listas = 0;
      const { pedidos } = await preparar(page, {
        largura, tema: 'ESCURO',
        rotas: rotasDasTags(e, {
          'GET /tags-de-alunos': (_p, r) => { listas += 1; return json(r, listas > 1 ? [...e.consultoria, noite] : e.consultoria); },
          'POST /tags-de-alunos': (_p, r) => { e.consultoria = [...e.consultoria, noite]; return json(r, erroApi(409, 'Nome em uso.', 'TAG_NOME_EM_USO').corpo, 409); },
        }),
      });
      await abrirFicha(page);
      await editar(page);
      await campo(page).fill('noite');
      await campo(page).press('Enter');
      await expect(page.getByRole('button', { name: 'Remover tag Noite' })).toBeVisible();
      expect(pedidos.filter((p) => p.metodo === 'PUT').at(-1)!.corpo).toEqual({ tagIds: [ONLINE.id, noite.id] });

      // Dez tags: o campo trava com a mensagem e as sugestões somem.
      const dez = Array.from({ length: 8 }, (_, i) => daConsultoria(tag(20 + i, `Grupo ${i + 1}`), 1));
      e.consultoria = [...e.consultoria, ...dez];
      for (const t of dez) {
        await campo(page).fill(t.nome);
        await campo(page).press('Enter');
        await expect(page.getByRole('button', { name: `Remover tag ${t.nome}` })).toBeVisible();
      }
      await expect(page.getByText('O aluno pode ter até 10 tags. Remova uma para adicionar outra.')).toBeVisible();
      // No limite o campo sai (a frase diz o porquê); remover uma o traz de volta.
      await expect(campo(page)).toHaveCount(0);
      await capturar(page, `ficha-limite-${largura}-escuro`);
      await page.getByRole('button', { name: 'Remover tag Grupo 8' }).click();
      await expect(campo(page)).toBeVisible();
    });

    test('sem ALUNO_ALTERAR: chips só de leitura, nenhum campo e nenhuma busca da lista; sem tags, a linha some', async ({ page }) => {
      const { pedidos } = await preparar(page, { largura, permissoes: SO_LEITURA, ficha: { ...FICHA, tags: [ONLINE, RETORNO] } });
      await abrirFicha(page);
      await expect(linhaDasTags(page)).toHaveAttribute('aria-label', 'Tags: Online, Retorno');
      await expect(page.getByRole('button', { name: 'Editar dados', exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Remover tag/ })).toHaveCount(0);
      expect(pedidos.filter((p) => p.caminho === '/tags-de-alunos')).toHaveLength(0);

      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await preparar(page, { largura, permissoes: SO_LEITURA, ficha: { ...FICHA, tags: [] } });
      await abrirFicha(page);
      await expect(page.getByText('Treinador responsável', { exact: true })).toBeVisible();
      await expect(linhaDasTags(page)).toHaveCount(0);
    });

    test('lista: duas tags e "+N" na linha, com o nome acessível; o painel filtra por tags e vai ao endereço', async ({ page }) => {
      const alunos: AlunoResumo[] = [
        { id: ALUNO_ID, nome: 'Paula Fictícia', ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null, responsavelId: TREINADOR.id, atualizacao: null, tags: [ONLINE, RETORNO, PRESENCIAL, AVANCADO] },
        { id: 'a0000000-0000-4000-8000-000000000032', nome: 'Rui Exemplo', ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null, responsavelId: null, atualizacao: null },
      ];
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
      const { pedidos, errosDaPagina } = await preparar(page, { largura, alunos, rotas: rotasDasTags(e) });
      await page.goto('/treinador/alunos');
      const link = page.getByRole('link', { name: /^Abrir Paula Fictícia/ });
      await expect(link).toHaveAttribute('aria-label', /Tags: Online, Retorno e mais 2/);
      await expect(page.getByText('+2', { exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: /^Abrir Rui Exemplo/ })).not.toHaveAttribute('aria-label', /Tags:/);
      await capturar(page, `lista-${largura}-claro`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

      await page.getByRole('button', { name: /^Filtros, / }).click();
      const painel = page.getByRole('dialog', { name: 'Filtros de alunos' });
      await expect(painel).toBeVisible();
      await painel.getByRole('button', { name: 'Tags: Qualquer. Escolher.' }).click();
      const lista = page.getByRole('dialog', { name: 'Tags' });
      await lista.getByRole('checkbox', { name: 'Online', exact: true }).click();
      await lista.getByRole('checkbox', { name: 'Retorno', exact: true }).click();
      await capturar(page, `painel-tags-${largura}-claro`);
      await page.keyboard.press('Escape');
      await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
      await expect(page).toHaveURL(new RegExp(`tag=${ONLINE.id}(%2C|,)${RETORNO.id}`));
      await expect(page.getByText('Tags: Online, Retorno')).toBeVisible();
      await expect.poll(() => pedidos.filter((p) => p.caminho === '/alunos').at(-1)!.busca.getAll('tag')).toEqual([ONLINE.id, RETORNO.id]);
      expect(errosDaPagina).toEqual([]);
    });

    test('lista: a lista de tags falha, a de alunos segue e o painel avisa no lugar do seletor', async ({ page }) => {
      await preparar(page, {
        largura, tema: 'ESCURO',
        alunos: [{ id: ALUNO_ID, nome: 'Paula Fictícia', ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null, responsavelId: null, atualizacao: null, tags: [ONLINE] }],
        rotas: { 'GET /tags-de-alunos': erroApi(500, 'Falhou.') },
      });
      await page.goto(`/treinador/alunos?tag=${ONLINE.id}`);
      await expect(page.getByRole('link', { name: /^Abrir Paula Fictícia/ })).toBeVisible();
      // Id que a tela não conhece vira "Outra tag".
      await expect(page.getByText('Tags: Outra tag')).toBeVisible();
      await page.getByRole('button', { name: /^Filtros, / }).click();
      const painel = page.getByRole('dialog', { name: 'Filtros de alunos' });
      await expect(painel.getByText('Não foi possível carregar as tags para filtrar.')).toBeVisible();
      await expect(painel.getByRole('button', { name: /^Tags: / })).toHaveCount(0);
      await capturar(page, `painel-falha-${largura}-escuro`);
    });
  });
}

// ---- Tela Tags dos alunos (28/11): lista + painel (≥ 1024 de área) e folha (compacta) ----

const NOMES_DAS_CORES = ['Cinza', 'Vermelho', 'Laranja', 'Âmbar', 'Verde', 'Verde-água', 'Ciano', 'Azul', 'Roxo', 'Rosa'];
const resumo = (n: number, nome: string, ativo = true): AlunoResumo => ({
  id: `a0000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`, nome, ativo, temAcesso: true, planoAtivo: null, ultimoRegistro: null, responsavelId: null, atualizacao: null, tags: [],
});
/** `GET /alunos?tag=` do painel: os alunos de cada tag (o total é o da tag). */
const ALUNOS_DA_TAG: Record<string, AlunoResumo[]> = {
  [ONLINE.id]: [resumo(1, 'Paula Fictícia'), resumo(2, 'Rui Exemplo'), resumo(3, 'Lia Teste', false)],
  [AVANCADO.id]: [resumo(4, 'Caio Modelo'), resumo(5, 'Duda Amostra')],
  [RETORNO.id]: [resumo(6, 'Bia Fictícia')],
};
const alunosDaTag = (): RespostasApi => ({
  'GET /alunos': (p, r) => {
    const itens = ALUNOS_DA_TAG[p.busca.get('tag') ?? ''] ?? [];
    return json(r, { itens, total: itens.length });
  },
});

/** 1600 px de janela (área ~1310 com o menu aberto): painel ao lado; 390: folha. */
for (const [largura, comPainel] of [[1600, true], [390, false]] as const) {
  test.describe(`Tags dos alunos ${largura} px`, () => {
    /** O painel da tag: a região ao lado da lista ou a folha (diálogo) na largura compacta. */
    const painel = (page: Page, titulo: string) => page.getByRole(comPainel ? 'region' : 'dialog', { name: titulo, exact: true });
    const linha = (page: Page, nome: string) => page.getByRole('button', { name: `Tag ${nome}`, exact: true });
    async function escolher(page: Page, nome: string) {
      await linha(page, nome).click();
      await expect(painel(page, nome)).toBeVisible();
      return painel(page, nome);
    }
    async function fecharFolha(page: Page) {
      if (!comPainel) await page.keyboard.press('Escape');
    }

    test('lista com chip, contagem e ⋯ (sem bolinhas na linha); escolher a linha abre o painel com Nome, 10 cores, Como aparece e os alunos', async ({ page }) => {
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
      const { pedidos, errosDaPagina } = await preparar(page, { largura, rotas: rotasDasTags(e, alunosDaTag()) });
      await page.goto('/treinador/alunos/tags');
      await expect(page.getByRole('heading', { level: 1, name: 'Tags dos alunos' })).toBeVisible();
      await expect(page.getByText('Não use tags para dado de saúde.')).toBeVisible();
      // Ordem alfabética sem acento; cada linha: o botão da tag, a contagem (link para Alunos filtrado) e o ⋯.
      const nomes = await page.getByRole('button', { name: /^Tag / }).evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')));
      expect(nomes).toEqual(['Tag Avançado', 'Tag Online', 'Tag Presencial', 'Tag Retorno']);
      await expect(page.getByRole('radiogroup', { name: /^Cor da tag / })).toHaveCount(0);
      await expect(page.getByRole('link', { name: '3 alunos', exact: true })).toHaveAttribute('href', new RegExp(`tag=${ONLINE.id}`));
      await expect(page.getByText('Nenhum aluno', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Mais ações da tag Online' })).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Buscar tag' })).toHaveCount(0);
      if (comPainel) {
        // Sem tag escolhida, o painel é o formulário de criar, com a primeira cor que nenhuma tag usa.
        const nova = painel(page, 'Nova tag');
        await expect(nova.getByRole('textbox', { name: 'Nome da nova tag' })).toBeVisible();
        await expect(nova.getByRole('radio', { name: 'Cor: Cinza' })).toHaveAttribute('aria-checked', 'true');
      } else {
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }
      await capturar(page, `tela-${largura}-claro`);

      const online = await escolher(page, 'Online');
      if (comPainel) await expect(linha(page, 'Online')).toHaveAttribute('aria-current', 'true');
      await expect(online.getByRole('textbox', { name: 'Nome da tag Online' })).toHaveValue('Online');
      // 10 cores, escolha única: rádios com o nome da cor, alvo de 32 px e o ✓ só na escolhida.
      const cores = online.getByRole('radiogroup', { name: 'Cor da tag Online' });
      const radios = cores.getByRole('radio');
      expect(await radios.evaluateAll((l) => l.map((r) => r.getAttribute('aria-label')))).toEqual(NOMES_DAS_CORES.map((n) => `Cor: ${n}`));
      await expect(cores.getByRole('radio', { name: 'Cor: Ciano' })).toHaveAttribute('aria-checked', 'true');
      await expect(cores.getByRole('radio', { name: 'Cor: Ciano' }).locator('svg')).toHaveCount(1);
      await expect(cores.getByRole('radio', { name: 'Cor: Azul' }).locator('svg')).toHaveCount(0);
      const alvo = await cores.getByRole('radio', { name: 'Cor: Verde', exact: true }).boundingBox();
      expect([Math.round(alvo!.width), Math.round(alvo!.height)]).toEqual([32, 32]);
      await expect(online.getByLabel('Na lista de alunos: Online, Ciano')).toBeVisible();
      // Os alunos da tag: até 10, todos (inativos também), e "Ver todos" para Alunos com o filtro.
      await expect(online.getByRole('link', { name: 'Paula Fictícia', exact: true })).toBeVisible();
      await expect(online.getByText('Inativo', { exact: true })).toBeVisible();
      const pedido = pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/alunos').at(-1)!;
      expect([pedido.busca.get('tag'), pedido.busca.get('tamanho'), pedido.busca.get('situacao'), pedido.busca.get('meus')]).toEqual([ONLINE.id, '10', 'TODOS', 'false']);
      await expect(online.getByRole('link', { name: 'Ver todos os 3 na lista de alunos' })).toHaveAttribute('href', new RegExp(`tag=${ONLINE.id}`));
      await expect(online.getByRole('button', { name: 'Excluir a tag Online' })).toBeVisible();
      if (comPainel) {
        // Sem teto (30/11): o painel tem de 480 a 640 e os dois cartões, a mesma altura (a linha estica).
        const caixaDoPainel = (await online.boundingBox())!;
        expect(caixaDoPainel.width).toBeGreaterThanOrEqual(480);
        expect(caixaDoPainel.width).toBeLessThanOrEqual(640);
        const cartaoDaLista = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: /^Tags da consultoria/ }) });
        const caixaDaLista = (await cartaoDaLista.boundingBox())!;
        const caixaDoCartao = (await online.getByTestId('cartao').boundingBox())!;
        expect(Math.abs(caixaDaLista.height - caixaDoCartao.height)).toBeLessThanOrEqual(1);
      }
      await capturar(page, `painel-${largura}-claro`);

      // Tag sem aluno: o painel diz de onde adicioná-la, sem buscar alunos.
      await fecharFolha(page);
      const presencial = await escolher(page, 'Presencial');
      await expect(presencial.getByText('Nenhum aluno tem esta tag. Adicione em Dados do aluno.')).toBeVisible();
      expect(pedidos.some((p) => p.caminho === '/alunos' && p.busca.get('tag') === PRESENCIAL.id)).toBe(false);
      await fecharFolha(page);
      await page.getByRole('link', { name: '3 alunos', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/alunos\\?.*tag=${ONLINE.id}`));
      expect(errosDaPagina).toEqual([]);
    });

    test('cor na hora com Desfazer, teclado de rádio, renomear no painel, excluir com a contagem e criar com a primeira cor livre', async ({ page }) => {
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
      const { pedidos, errosDaPagina } = await preparar(page, { largura, rotas: rotasDasTags(e, alunosDaTag()) });
      const puts = () => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.startsWith('/tags-de-alunos/'));
      await page.goto('/treinador/alunos/tags');

      // Trocar a cor grava na hora, com a versão lida; o "Desfazer" do aviso volta à cor de antes com a versão nova.
      let online = await escolher(page, 'Online');
      const coresDoOnline = online.getByRole('radiogroup', { name: 'Cor da tag Online' });
      await coresDoOnline.getByRole('radio', { name: 'Cor: Roxo' }).click();
      await expect(coresDoOnline.getByRole('radio', { name: 'Cor: Roxo' })).toHaveAttribute('aria-checked', 'true');
      expect(puts().at(-1)!.corpo).toEqual({ nome: 'Online', cor: '#9B3FC4', versao: 0 });
      await expect(page.getByText('Cor da tag “Online”: Roxo.')).toBeVisible();
      await page.getByRole('button', { name: 'Desfazer' }).click();
      await expect.poll(() => puts().at(-1)!.corpo).toEqual({ nome: 'Online', cor: '#00799E', versao: 1 });
      await expect(coresDoOnline.getByRole('radio', { name: 'Cor: Ciano' })).toHaveAttribute('aria-checked', 'true');

      // Teclado de rádio: um só ponto no Tab (a escolhida); cada seta move o foco E escolhe, uma gravação por seta.
      await fecharFolha(page);
      const presencial = await escolher(page, 'Presencial');
      const coresDoPresencial = presencial.getByRole('radiogroup', { name: 'Cor da tag Presencial' });
      await expect(coresDoPresencial.getByRole('radio', { name: 'Cor: Rosa' })).toHaveAttribute('tabindex', '0');
      await expect(coresDoPresencial.getByRole('radio', { name: 'Cor: Roxo' })).toHaveAttribute('tabindex', '-1');
      const antesDasSetas = puts().length;
      await coresDoPresencial.getByRole('radio', { name: 'Cor: Rosa' }).focus();
      await page.keyboard.press('ArrowLeft');
      await expect(coresDoPresencial.getByRole('radio', { name: 'Cor: Roxo' })).toBeFocused();
      await expect(coresDoPresencial.getByRole('radio', { name: 'Cor: Roxo' })).toHaveAttribute('aria-checked', 'true');
      expect(puts().at(-1)!.corpo).toEqual({ nome: 'Presencial', cor: '#9B3FC4', versao: 0 });
      await page.keyboard.press('Home');
      await expect(coresDoPresencial.getByRole('radio', { name: 'Cor: Cinza' })).toBeFocused();
      await expect(coresDoPresencial.getByRole('radio', { name: 'Cor: Cinza' })).toHaveAttribute('aria-checked', 'true');
      expect(puts().at(-1)!.corpo).toEqual({ nome: 'Presencial', cor: '#6B7280', versao: 1 });
      expect(puts()).toHaveLength(antesDasSetas + 2);
      await fecharFolha(page);

      // Renomear no painel: "Salvar nome" só aparece depois de mexer; Esc desfaz sem gravar, Enter salva.
      const antes = puts().length;
      const retorno = await escolher(page, 'Retorno');
      const nomeDoRetorno = retorno.getByRole('textbox', { name: 'Nome da tag Retorno' });
      await expect(retorno.getByRole('button', { name: 'Salvar nome da tag Retorno' })).toHaveCount(0);
      await nomeDoRetorno.fill('Volta');
      await expect(retorno.getByRole('button', { name: 'Salvar nome da tag Retorno' })).toBeVisible();
      await nomeDoRetorno.press('Escape');
      if (comPainel) {
        await expect(nomeDoRetorno).toHaveValue('Retorno');
      } else {
        // Na folha o Esc também a fecha, sem gravar.
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }
      expect(puts()).toHaveLength(antes);
      online = await escolher(page, 'Online');
      await expect(online.getByText('A tag está em 3 alunos; a mudança vale em todos.')).toBeVisible();
      const nomeDoOnline = online.getByRole('textbox', { name: 'Nome da tag Online' });
      await nomeDoOnline.fill('Online ao vivo');
      await capturar(page, `renomeando-${largura}-claro`);
      await nomeDoOnline.press('Enter');
      await expect(linha(page, 'Online ao vivo')).toBeVisible();
      await expect(painel(page, 'Online ao vivo')).toBeVisible();
      expect(puts()).toHaveLength(antes + 1);
      expect(puts().at(-1)!.corpo).toEqual({ nome: 'Online ao vivo', cor: '#00799E', versao: 2 });
      await fecharFolha(page);

      // ⋯ › Renomear: escolhe a tag e leva o foco ao nome.
      await page.getByRole('button', { name: 'Mais ações da tag Retorno' }).click();
      await page.getByRole('button', { name: /^Renomear/ }).click();
      await expect(painel(page, 'Retorno').getByRole('textbox', { name: 'Nome da tag Retorno' })).toBeFocused();
      await fecharFolha(page);

      // Excluir pelo painel: perigo tonal; o painel de confirmação diz de quantos alunos a tag sai.
      const avancado = await escolher(page, 'Avançado');
      await avancado.getByRole('button', { name: 'Excluir a tag Avançado' }).click();
      await expect(page.getByText('A tag sai de 2 alunos; os alunos continuam como estão. Não dá para desfazer.')).toBeVisible();
      await capturar(page, `excluir-${largura}-claro`);
      await page.getByRole('button', { name: 'Excluir tag', exact: true }).click();
      await expect(linha(page, 'Avançado')).toHaveCount(0);
      const apagou = pedidos.find((p) => p.metodo === 'DELETE')!;
      expect([apagou.caminho, apagou.busca.get('versao')]).toEqual([`/tags-de-alunos/${AVANCADO.id}`, '0']);
      // A escolhida saiu: na coluna o painel volta ao formulário de criar; na compacta a folha fecha.
      if (comPainel) await expect(painel(page, 'Nova tag')).toBeVisible();
      else await expect(page.getByRole('dialog')).toHaveCount(0);

      // "Nova tag": nome repetido é recusado antes da API; a cor começa na primeira livre (Cinza, Ciano e Roxo em uso).
      await page.getByRole('button', { name: 'Nova tag', exact: true }).click();
      const nova = painel(page, 'Nova tag');
      const nome = nova.getByRole('textbox', { name: 'Nome da nova tag' });
      await expect(nome).toBeFocused();
      await expect(nova.getByRole('radio', { name: 'Cor: Vermelho' })).toHaveAttribute('aria-checked', 'true');
      await nome.fill('retorno');
      await nome.press('Enter');
      await expect(nova.getByText('Já existe uma tag com esse nome.')).toBeVisible();
      await nome.fill('Tarde');
      await nova.getByRole('radio', { name: 'Cor: Verde-água' }).click();
      await nova.getByRole('button', { name: 'Criar tag', exact: true }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/tags-de-alunos')?.corpo).toEqual({ nome: 'Tarde', cor: '#138A7E' });
      // A criada fica escolhida.
      const tarde = painel(page, 'Tarde');
      await expect(tarde.getByText('Nenhum aluno tem esta tag. Adicione em Dados do aluno.')).toBeVisible();
      await expect(tarde.getByRole('radio', { name: 'Cor: Verde-água' })).toHaveAttribute('aria-checked', 'true');
      await fecharFolha(page);

      // Outra pessoa mudou a tag: 409, a lista volta e o aviso fica no topo do painel.
      e.consultoria = e.consultoria.map((t) => (t.id === RETORNO.id ? { ...t, versao: 5 } : t));
      const deNovo = await escolher(page, 'Retorno');
      await deNovo.getByRole('radio', { name: 'Cor: Azul' }).click();
      await expect(deNovo.getByText('A tag mudou enquanto você editava. Confira e tente de novo.')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(errosDaPagina).toEqual([]);
    });

    test('cor personalizada: quadrado e matiz pelo teclado, HEX com erro, prévia ao vivo, Esc desiste e "Usar esta cor" grava uma vez', async ({ page }) => {
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
      const { pedidos, errosDaPagina } = await preparar(page, { largura, rotas: rotasDasTags(e, alunosDaTag()) });
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      const puts = () => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.startsWith('/tags-de-alunos/'));
      await page.goto('/treinador/alunos/tags');
      const online = await escolher(page, 'Online');
      const botao = online.getByRole('button', { name: 'Cor personalizada', exact: true });
      await expect(botao).toHaveAttribute('aria-haspopup', 'dialog');
      await botao.click();
      const seletor = page.getByRole('dialog', { name: 'Cor personalizada' });
      await expect(seletor).toBeVisible();
      // O foco entra no quadrado; setas mexem na saturação e no brilho (Shift = 10), a matiz vai de 0 a 359.
      const quadrado = seletor.getByRole('slider', { name: 'Saturação e brilho' });
      await expect(quadrado).toBeFocused();
      const antes = await quadrado.getAttribute('aria-valuetext');
      await page.keyboard.press('Shift+ArrowDown');
      await expect(quadrado).not.toHaveAttribute('aria-valuetext', antes!);
      const matiz = seletor.getByRole('slider', { name: 'Matiz' });
      await matiz.focus();
      await page.keyboard.press('Home');
      await expect(matiz).toHaveAttribute('aria-valuetext', 'Matiz 0 graus, vermelho');
      await capturar(page, `cor-personalizada-${largura}-claro`);
      // O Tab dá a volta dentro da caixa: do X para trás, o foco continua num controle dela (nunca no fundo invisível).
      await page.keyboard.press('Shift+Tab');
      await expect(quadrado).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(seletor.getByRole('button', { name: 'Fechar sem mudar a cor' })).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect.poll(() => seletor.evaluate((caixa) => caixa.contains(document.activeElement) && document.activeElement !== caixa)).toBe(true);
      // Esc desiste: nada gravado, o foco volta ao botão.
      await page.keyboard.press('Escape');
      await expect(seletor).toHaveCount(0);
      await expect(botao).toBeFocused();
      expect(puts()).toHaveLength(0);

      await botao.click();
      const hex = seletor.getByRole('textbox', { name: 'Código HEX' });
      await expect(hex).toHaveValue('#00799E');
      await hex.fill('#12ab3');
      await hex.press('Enter');
      await expect(seletor.getByText('Use 6 dígitos de 0 a 9 ou de A a F, como #2B6CD0.')).toBeVisible();
      await hex.fill('12ab34');
      await expect(seletor.getByRole('slider', { name: 'Matiz' })).toHaveAttribute('aria-valuetext', 'Matiz 133 graus, verde');
      await expect(online.getByLabel('Na lista de alunos: Online, Personalizada #12AB34')).toHaveCount(1);
      await seletor.getByRole('button', { name: 'Copiar o código #12AB34' }).click();
      await expect(seletor.getByText('Código #12AB34 copiado.')).toBeVisible();
      await seletor.getByRole('button', { name: 'Usar a cor #12AB34' }).click();
      await expect(seletor).toHaveCount(0);
      await expect.poll(() => puts().length).toBe(1);
      expect(puts()[0].corpo).toEqual({ nome: 'Online', cor: '#12AB34', versao: 0 });
      await expect(online.getByRole('button', { name: 'Cor personalizada: #12AB34, escolhida' })).toBeVisible();
      await expect(online.getByRole('radio', { checked: true })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(errosDaPagina).toEqual([]);
    });

    test('"Nova tag" com a cor personalizada: o mesmo "Personalizada" da Marca, prévia ao vivo e o POST com o HEX', async ({ page }) => {
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
      const { pedidos, errosDaPagina } = await preparar(page, { largura, rotas: rotasDasTags(e, alunosDaTag()) });
      await page.goto('/treinador/alunos/tags');
      await expect(linha(page, 'Online')).toBeVisible();
      await page.getByRole('button', { name: 'Nova tag', exact: true }).click();
      const nova = painel(page, 'Nova tag');
      await nova.getByRole('textbox', { name: 'Nome da nova tag' }).fill('Noite');
      const botao = nova.getByRole('button', { name: 'Cor personalizada', exact: true });
      await expect(botao).toHaveAttribute('aria-haspopup', 'dialog');
      await botao.click();
      const seletor = page.getByRole('dialog', { name: 'Cor personalizada' });
      await expect(seletor.getByRole('slider', { name: 'Saturação e brilho' })).toBeFocused();
      await seletor.getByRole('textbox', { name: 'Código HEX' }).fill('#12AB34');
      // A prévia do seletor é o chip da tag na cor em edição.
      await expect(seletor.getByLabel('Prévia: Noite')).toBeVisible();
      await seletor.getByRole('button', { name: 'Usar a cor #12AB34' }).click();
      await expect(seletor).toHaveCount(0);
      await expect(nova.getByRole('button', { name: 'Cor personalizada: #12AB34, escolhida' })).toBeFocused();
      await expect(nova.getByRole('radio', { checked: true })).toHaveCount(0);
      expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/tags-de-alunos')).toHaveLength(0);
      await nova.getByRole('button', { name: 'Criar tag', exact: true }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/tags-de-alunos')?.corpo).toEqual({ nome: 'Noite', cor: '#12AB34' });
      expect(errosDaPagina).toEqual([]);
    });

    test('409 e 422 da API no formulário de criar; mais de 12 tags mostra a busca sem acento', async ({ page }) => {
      const muitas = [...CONSULTORIA, ...Array.from({ length: 9 }, (_, i) => daConsultoria(tag(30 + i, i === 8 ? 'Grupo 9 com nome bem comprido' : `Grupo ${i + 1}`), i))];
      let posts = 0;
      const e: Estado = { consultoria: muitas, doAluno: [] };
      await preparar(page, {
        largura, tema: 'ESCURO',
        rotas: rotasDasTags(e, {
          ...alunosDaTag(),
          'POST /tags-de-alunos': (_p, r) => {
            posts += 1;
            return posts === 1
              ? json(r, erroApi(409, 'Nome em uso.', 'TAG_NOME_EM_USO').corpo, 409)
              : json(r, erroApi(422, 'Inválida.', 'TAG_INVALIDA', [{ field: 'nome', message: 'x' }]).corpo, 422);
          },
        }),
      });
      await page.goto('/treinador/alunos/tags');
      await page.getByRole('button', { name: 'Nova tag', exact: true }).click();
      const nova = painel(page, 'Nova tag');
      const nome = nova.getByRole('textbox', { name: 'Nome da nova tag' });
      await nome.fill('Noite');
      await nome.press('Enter');
      await expect(nova.getByText('Já existe uma tag com esse nome.')).toBeVisible();
      await nome.fill('Outra');
      await nome.press('Enter');
      await expect(nova.getByText('Confira o nome da tag: de 1 a 30 caracteres.')).toBeVisible();
      await capturar(page, `criar-erro-${largura}-escuro`);
      await fecharFolha(page);

      const busca = page.getByRole('textbox', { name: 'Buscar tag' });
      await busca.fill('AVANC');
      await expect(page.getByRole('button', { name: /^Tag / })).toHaveCount(1);
      await busca.fill('zzz');
      await expect(page.getByText('Nenhuma tag encontrada')).toBeVisible();
      // Nome no limite (30): o chip corta numa linha e nada passa da largura da tela.
      await busca.fill('grupo 9');
      await expect(page.getByRole('button', { name: /^Tag / })).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });

    test('tema escuro: lista, painel e o painel de excluir', async ({ page }) => {
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
      const { errosDaPagina } = await preparar(page, { largura, tema: 'ESCURO', rotas: rotasDasTags(e, alunosDaTag()) });
      await page.goto('/treinador/alunos/tags');
      const retorno = await escolher(page, 'Retorno');
      await expect(retorno.getByRole('link', { name: 'Bia Fictícia', exact: true })).toBeVisible();
      await expect(retorno.getByRole('link', { name: 'Ver na lista de alunos' })).toBeVisible();
      await capturar(page, `painel-${largura}-escuro`);
      await retorno.getByRole('button', { name: 'Excluir a tag Retorno' }).click();
      await expect(page.getByText('A tag sai de 1 aluno; os alunos continuam como estão. Não dá para desfazer.')).toBeVisible();
      await capturar(page, `excluir-${largura}-escuro`);
      expect(errosDaPagina).toEqual([]);
    });

    test('erro ao carregar, vazio, alunos da tag que falham e só leitura sem ALUNO_ALTERAR', async ({ page }) => {
      await preparar(page, { largura, rotas: { 'GET /tags-de-alunos': erroApi(503, 'Fora do ar.') } });
      await page.goto('/treinador/alunos/tags');
      await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();

      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await preparar(page, { largura, tema: 'ESCURO', permissoes: SO_LEITURA, rotas: { 'GET /tags-de-alunos': { corpo: [] } } });
      await page.goto('/treinador/alunos/tags');
      await expect(page.getByRole('heading', { level: 1, name: 'Tags dos alunos' })).toBeVisible();
      await expect(page.getByText('A equipe ainda não criou tags para os alunos.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Nova tag' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Criar tag' })).toHaveCount(0);
      await capturar(page, `vazio-${largura}-escuro`);

      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await preparar(page, { largura, permissoes: SO_LEITURA, rotas: { 'GET /tags-de-alunos': { corpo: CONSULTORIA }, 'GET /alunos': erroApi(503, 'Fora do ar.') } });
      await page.goto('/treinador/alunos/tags');
      await expect(page.getByRole('link', { name: '3 alunos', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Mais ações da tag/ })).toHaveCount(0);
      // Só leitura: escolher mostra Como aparece e os alunos, sem nome, cores nem excluir; a lista de alunos que falha tem "Tentar de novo".
      const online = await escolher(page, 'Online');
      await expect(online.getByRole('radiogroup')).toHaveCount(0);
      await expect(online.getByRole('textbox')).toHaveCount(0);
      await expect(online.getByRole('button', { name: /^Excluir/ })).toHaveCount(0);
      await expect(online.getByLabel('Na lista de alunos: Online, Ciano')).toBeVisible();
      await expect(online.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
      await capturar(page, `so-leitura-${largura}-claro`);
    });
  });
}

test('Configurações › Tags dos alunos abre a mesma tela dentro do hub', async ({ page }) => {
  const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
  const { errosDaPagina } = await preparar(page, { largura: 1280, rotas: rotasDasTags(e, alunosDaTag()) });
  await page.goto('/treinador/configuracoes');
  await page.getByRole('link', { name: /Tags dos alunos/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tags dos alunos' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tag Online', exact: true })).toBeVisible();
  await capturar(page, 'configuracoes-1280-claro');
  expect(errosDaPagina).toEqual([]);
});

// ---- Correções de 30/11: popover sempre na janela, linha alinhada e com teto, contraste das cores extremas ----

type Caixa = { x: number; y: number; width: number; height: number };
const sobrepoe = (a: Caixa, b: Caixa) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const centroY = (c: Caixa) => c.y + c.height / 2;
const JANELAS = [[390, 844], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440]] as const;

for (const tema of ['CLARO', 'ESCURO'] as const) {
  for (const [largura, altura] of JANELAS) {
    test(`popover "Cor personalizada" inteiro na janela (16 px) e fora da linha de cores; linha alinhada: ${largura}×${altura} ${tema}`, async ({ page }) => {
      const comPainel = largura >= 1366;
      const nomeDoTema = tema.toLowerCase();
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
      const { errosDaPagina } = await preparar(page, { largura, altura, tema, rotas: rotasDasTags(e, alunosDaTag()) });
      await page.goto('/treinador/alunos/tags');
      const linha = page.getByRole('button', { name: 'Tag Online', exact: true });
      await expect(linha).toBeVisible();

      // A pílula, a contagem e o ⋯ no mesmo centro vertical da linha (antes a pílula ficava ~11 px acima).
      const item = page.getByRole('listitem').filter({ has: linha });
      const pilula = (await linha.getByText('Online', { exact: true }).boundingBox())!;
      const contagem = (await item.getByRole('link', { name: '3 alunos', exact: true }).boundingBox())!;
      const acoes = (await item.getByRole('button', { name: 'Mais ações da tag Online' }).boundingBox())!;
      expect(Math.abs(centroY(pilula) - centroY(contagem))).toBeLessThanOrEqual(1);
      expect(Math.abs(centroY(pilula) - centroY(acoes))).toBeLessThanOrEqual(1);
      // Teto da linha: no monitor largo a contagem fica perto da pílula.
      expect((await item.boundingBox())!.width).toBeLessThanOrEqual(640);
      expect(contagem.x - (pilula.x + pilula.width)).toBeLessThanOrEqual(560);

      await linha.click();
      const painel = page.getByRole(comPainel ? 'region' : 'dialog', { name: 'Online', exact: true });
      await expect(painel.getByRole('radiogroup', { name: 'Cor da tag Online' })).toBeVisible();
      if (comPainel) await capturar(page, `lista-painel-${largura}-${nomeDoTema}`);

      const botao = painel.getByRole('button', { name: 'Cor personalizada', exact: true });
      await botao.click();
      const seletor = page.getByRole('dialog', { name: 'Cor personalizada' });
      // Só aparece depois de medido (o lugar provisório não pisca).
      await expect(seletor).toHaveCSS('opacity', '1');
      const caixa = (await seletor.boundingBox())!;
      expect(caixa.x).toBeGreaterThanOrEqual(16);
      expect(caixa.y).toBeGreaterThanOrEqual(16);
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura - 16);
      expect(caixa.y + caixa.height).toBeLessThanOrEqual(altura - 16);
      // Nunca por cima do botão que o abriu; com o painel ao lado, também não cobre as cores da tag.
      expect(sobrepoe(caixa, (await botao.boundingBox())!)).toBe(false);
      if (comPainel) {
        expect(sobrepoe(caixa, (await painel.getByRole('radiogroup', { name: 'Cor da tag Online' }).boundingBox())!)).toBe(false);
      }
      // O "Usar esta cor" (o fim da caixa) continua alcançável.
      await expect(seletor.getByRole('button', { name: /^Usar a cor / })).toBeInViewport();
      if (comPainel) await capturar(page, `popover-personalizada-${largura}-${nomeDoTema}`);
      expect(errosDaPagina).toEqual([]);
    });
  }

  test(`contraste das cores extremas: texto do chip ≥ 4,5:1 sobre o fundo pintado (${tema})`, async ({ page }) => {
    const extremas = ['#FFFF00', '#00FFFF', '#000000', '#FFFFFF'].map((cor, i) => daConsultoria(tag(60 + i, `Extrema ${cor}`, cor), 0));
    const e: Estado = { consultoria: extremas, doAluno: [] };
    const { errosDaPagina } = await preparar(page, { largura: 1366, altura: 768, tema, rotas: rotasDasTags(e, alunosDaTag()) });
    await page.goto('/treinador/alunos/tags');
    for (const t of extremas) {
      const linha = page.getByRole('button', { name: `Tag ${t.nome}`, exact: true });
      await linha.click();
      await expect(page.getByRole('region', { name: t.nome, exact: true })).toBeVisible();
      // A cor do texto e a do fundo da pílula, como o navegador pintou (rgb → hex).
      const [texto, fundo] = await linha.getByText(t.nome, { exact: true }).evaluate((el) => {
        const hex = (rgb: string) => `#${(rgb.match(/\d+/g) ?? []).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
        return [hex(getComputedStyle(el).color), hex(getComputedStyle(el.parentElement!).backgroundColor)];
      });
      // O fundo lido é o da pílula (senão um transparente viraria #000000 e passaria por engano).
      const esperado = aparenciaDoChip(t.cor, (tema === 'CLARO' ? CLARO : ESCURO).superficie);
      expect([texto, fundo]).toEqual([esperado.texto, esperado.fundo]);
      expect(contraste(texto, fundo)).toBeGreaterThanOrEqual(4.5);
      await capturar(page, `contraste-${t.cor.slice(1)}-${tema.toLowerCase()}`);
    }
    expect(errosDaPagina).toEqual([]);
  });
}
