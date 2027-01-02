import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, AlunoResumo, Atualizacao, TagDaConsultoria, TagDeAluno } from '../src/api/tipos';
import { aparenciaDoChip } from '../src/dominio/corDaTag';
import { CLARO, contraste, ESCURO } from '../src/tema/tokens';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { RESOLUCOES } from './sem-faixa-vazia/base';
import { SOBRA_NA_BASE } from './sem-faixa-vazia/base-da-janela';
import { medirColunasQueAcabamCedo } from './sem-faixa-vazia/colunas';
import { medirFaixasInternas } from './sem-faixa-vazia/faixas';
import { medirRolagemInterna } from './sem-faixa-vazia/rolagem-interna';
import { maiorVazioNosCartoes, VAZIO_MAXIMO_NO_CARTAO } from './sem-faixa-vazia/vazio-nos-cartoes';
import { caixaParada } from './layoutEstavel';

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
    [`PUT /alunos/${ALUNO_ID}`]: (p, r) => json(r, { ...FICHA, ...(p.corpo as object), versao: 2 }),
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
    [`GET /alunos/${ALUNO_ID}/cuidados`]: { corpo: [] },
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
    test('Dados do aluno: chips na leitura; na edição sugere, cria ao digitar e remove pelo botão, e só o Salvar grava (21/12)', async ({ page }) => {
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [ONLINE] };
      const { pedidos, errosDaPagina } = await preparar(page, { largura, rotas: rotasDasTags(e) });
      await abrirFicha(page);
      await expect(linhaDasTags(page)).toHaveAttribute('aria-label', 'Tags: Online');
      await capturar(page, `ficha-leitura-${largura}-claro`);
      // A leitura não busca a lista da consultoria.
      expect(pedidos.filter((p) => p.caminho === '/tags-de-alunos')).toHaveLength(0);

      await editar(page);
      // Lote F (15/12): o aviso virou o selo de privacidade no rótulo, com o texto inteiro no ⓘ.
      await expect(page.getByText('Só a equipe vê', { exact: true }).first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Só a equipe vê' }).first()).toBeVisible();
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

      // Digitar um nome novo: "Criar tag" e o Enter cria com a primeira cor livre (Ciano, Roxo, Rosa e Azul em uso: Cinza) e põe no aluno.
      await campo(page).fill('Manhã');
      await expect(sugestoes(page).getByRole('option', { name: 'Criar tag “Manhã”' })).toBeVisible();
      await campo(page).press('Enter');
      await expect(page.getByRole('button', { name: 'Remover tag Manhã' })).toBeVisible();
      await expect(campo(page)).toHaveValue('');

      // O nome de uma tag que já existe (sem acento e caixa) usa a existente, sem criar outra.
      await campo(page).fill('AVANCADO');
      await expect(sugestoes(page).getByRole('option')).toHaveText(['Avançado']);
      await campo(page).press('Enter');
      await expect(page.getByRole('button', { name: 'Remover tag Avançado' })).toBeVisible();

      // Remover pelo botão (alvo de 44 px).
      const remover = page.getByRole('button', { name: 'Remover tag Online' });
      const alvo = (await caixaParada(remover))!;
      expect([Math.round(alvo.width), Math.round(alvo.height)]).toEqual([44, 44]);
      await remover.click();
      await expect(remover).toHaveCount(0);

      // Esc fecha só a lista.
      await campo(page).click();
      await expect(sugestoes(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sugestoes(page)).toHaveCount(0);
      await expect(campo(page)).toBeVisible();

      // Nada foi gravado até aqui; o Salvar cria a tag nova (uma só) e troca as do aluno de uma vez.
      expect(pedidos.filter((p) => p.metodo !== 'GET' && /tags/.test(p.caminho))).toHaveLength(0);
      await page.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(linhaDasTags(page)).toHaveAttribute('aria-label', 'Tags: Presencial, Manhã, Avançado');
      expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/tags-de-alunos').map((p) => p.corpo)).toEqual([{ nome: 'Manhã', cor: '#6B7280' }]);
      expect(pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.endsWith('/tags'))).toHaveLength(1);
      expect(e.doAluno.map((t) => t.nome)).toEqual(['Presencial', 'Manhã', 'Avançado']);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(errosDaPagina).toEqual([]);
    });

    test('Dados do aluno: 409 de nome em uso no Salvar usa a tag que já existe; limite de 10 tira o campo', async ({ page }) => {
      // Outra pessoa criou "Noite" agora: o POST dá 409 e a lista nova já a traz.
      const noite = daConsultoria(tag(9, 'Noite', '#00799E'), 1);
      const oito = Array.from({ length: 8 }, (_, i) => daConsultoria(tag(20 + i, `Grupo ${i + 1}`), 1));
      const e: Estado = { consultoria: [...CONSULTORIA, ...oito], doAluno: [ONLINE] };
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
      await expect(page.getByRole('button', { name: 'Remover tag noite' })).toBeVisible();

      // Dez tags: o campo sai com a mensagem e as sugestões somem.
      for (const t of oito) {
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
      await page.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(linhaDasTags(page)).toHaveAttribute('aria-label', /^Tags: Online, Noite, Grupo 1/);
      expect(pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.endsWith('/tags')).map((p) => p.corpo)).toEqual([{ tagIds: [ONLINE.id, noite.id, ...oito.slice(0, 7).map((t) => t.id)] }]);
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
      await lista.getByRole('checkbox', { name: 'Online, 3 alunos', exact: true }).click();
      await lista.getByRole('checkbox', { name: 'Retorno, 1 aluno', exact: true }).click();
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

/**
 * Tela Tags dos alunos (15/12, `docs/planos/configuracoes-tres-telas-15-12.md`, lote C): o aviso de saúde numa faixa âmbar no
 * topo; a lista em linhas (chip, "N alunos", ⋯) e o painel "Nova tag" / "Editar tag" ao lado, as duas colunas da mesma altura
 * (a da lista, até a base da janela, ou a do painel, se for mais alto; 15/12); no estreito (390) o painel fica em cima da lista. 1600 px de janela: área ~1310 com o menu aberto.
 */
for (const [largura, aoLado] of [[1600, true], [390, false]] as const) {
  test.describe(`Tags dos alunos ${largura} px`, () => {
    const painel = (page: Page, titulo: 'Nova tag' | 'Editar tag') => page.getByRole('region', { name: titulo, exact: true });
    const linha = (page: Page, nome: string) => page.getByRole('button', { name: `Editar a tag ${nome}`, exact: true });
    async function editar(page: Page, nome: string) {
      await page.getByRole('button', { name: `Mais ações da tag ${nome}` }).click();
      await page.getByRole('button', { name: /^Editar, / }).click();
      const p = painel(page, 'Editar tag');
      await expect(p.getByRole('textbox', { name: `Nome da tag ${nome}` })).toHaveValue(nome);
      // A tela leva o foco ao nome 250 ms depois (a folha do ⋯ devolve o dela antes): agir antes disso perde o foco no meio do passo.
      await expect(p.getByRole('textbox', { name: `Nome da tag ${nome}` })).toBeFocused();
      return p;
    }

    test('aviso visível, lista em linhas com chip, contagem e ⋯, e o painel "Nova tag"', async ({ page }) => {
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
      const { errosDaPagina } = await preparar(page, { largura, rotas: rotasDasTags(e, alunosDaTag()) });
      await page.goto('/treinador/alunos/tags');
      await expect(page.getByRole('heading', { level: 1, name: 'Tags dos alunos' })).toBeVisible();
      // O aviso de privacidade à vista, na faixa âmbar do topo, com as duas frases.
      const aviso = page.getByTestId('aviso-das-tags');
      await expect(aviso.getByText('Não use tags para dado de saúde (ex.: lesão, diagnóstico, medicação).')).toBeVisible();
      await expect(aviso.getByText('Tags aparecem em listas e filtros.')).toBeVisible();
      expect((await caixaParada(aviso))!.y).toBeLessThan((await caixaParada(page.getByRole('heading', { name: /^Tags da consultoria/ })))!.y);
      await expect(page.getByRole('heading', { name: 'Tags da consultoria · 4' })).toBeVisible();
      // Ordem alfabética sem acento; cada linha: o chip (botão que edita), a contagem (link para Alunos filtrado) e o ⋯.
      const nomes = await page.getByRole('button', { name: /^Editar a tag / }).evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')));
      expect(nomes).toEqual(['Editar a tag Avançado', 'Editar a tag Online', 'Editar a tag Presencial', 'Editar a tag Retorno']);
      await expect(page.getByRole('link', { name: '3 alunos', exact: true })).toHaveAttribute('href', new RegExp(`tag=${ONLINE.id}`));
      await expect(page.getByText('Nenhum aluno', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Mais ações da tag Online' })).toBeVisible();
      // Linhas, não grade: uma tag por linha, todas na mesma coluna e com a mesma largura.
      const caixas = await Promise.all(['Avançado', 'Online', 'Presencial', 'Retorno'].map(async (n) => (await caixaParada(page.getByTestId(`linha-da-tag-${CONSULTORIA.find((t) => t.nome === n)!.id}`)))!));
      for (const c of caixas) { expect(Math.abs(c.x - caixas[0].x)).toBeLessThan(1); expect(Math.abs(c.width - caixas[0].width)).toBeLessThan(1); }
      for (let i = 1; i < caixas.length; i++) expect(caixas[i].y).toBeGreaterThan(caixas[i - 1].y + caixas[i - 1].height - 1);
      // Sem "+ Nova tag" no cabeçalho: o painel "Nova tag" já está à vista, com a primeira cor livre.
      await expect(page.getByRole('button', { name: 'Nova tag', exact: true })).toHaveCount(0);
      const nova = painel(page, 'Nova tag');
      await expect(nova.getByRole('textbox', { name: 'Nome da nova tag' })).toBeVisible();
      await expect(nova.getByRole('radio', { name: 'Cor: Cinza' })).toHaveAttribute('aria-checked', 'true');
      // As 10 cores como hoje, em rádio, numa grade sem buraco (as linhas com o mesmo número de cores).
      const radios = nova.getByRole('radiogroup', { name: 'Cor da nova tag' }).getByRole('radio');
      expect(await radios.evaluateAll((l) => l.map((r) => r.getAttribute('aria-label')))).toEqual(NOMES_DAS_CORES.map((n) => `Cor: ${n}`));
      const topos = await radios.evaluateAll((l) => l.map((r) => Math.round(r.getBoundingClientRect().top)));
      const porLinha = [...new Set(topos)].map((t) => topos.filter((x) => Math.abs(x - t) < 2).length);
      expect(new Set(porLinha).size, porLinha.join(' + ')).toBe(1);
      await expect(page.getByRole('textbox', { name: 'Buscar tag' })).toHaveCount(0);
      const cp = (await caixaParada(nova))!;
      const cl = (await caixaParada(page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: /^Tags da consultoria/ }) })))!;
      if (aoLado) {
        // A lateral à direita, com ~420 px, e cada coluna com a altura do próprio conteúdo (decisão de 15/12): "Como
        // funcionam" no topo da lateral, alinhado ao topo da lista, e o painel logo abaixo, sem vão dentro.
        expect(cp.x).toBeGreaterThan(cl.x + cl.width - 1);
        expect(Math.abs(cp.width - 420)).toBeLessThanOrEqual(2);
        const como = (await caixaParada(comoFuncionamNaLateral(page)))!;
        expect(Math.abs(como.y - cl.y)).toBeLessThanOrEqual(1);
        expect(como.y + como.height).toBeLessThanOrEqual(cp.y);
        await semVazioNoPainel(page);
      } else {
        // No estreito o painel vai para cima da lista e "Como funcionam" é o ⓘ ao lado do título dela, com a lista no balão.
        expect(cp.y + cp.height).toBeLessThanOrEqual(cl.y + 1);
        const dica = page.getByRole('button', { name: 'Como funcionam', exact: true });
        const tituloDaLista = (await caixaParada(page.getByRole('heading', { name: /^Tags da consultoria/ })))!;
        const caixaDaDica = (await caixaParada(dica))!;
        expect(Math.abs(caixaDaDica.y + caixaDaDica.height / 2 - (tituloDaLista.y + tituloDaLista.height / 2))).toBeLessThan(12);
        await expect(page.getByText('Só a equipe vê as tags: o aluno não vê.', { exact: true })).toHaveCount(0);
        await dica.click();
        await expect(page.getByText('Só a equipe vê as tags: o aluno não vê.', { exact: true })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByText('Só a equipe vê as tags: o aluno não vê.', { exact: true })).toHaveCount(0);
      }
      await capturar(page, `tela-${largura}-claro`);
      await page.getByRole('link', { name: '3 alunos', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/alunos\\?.*tag=${ONLINE.id}`));
      expect(errosDaPagina).toEqual([]);
    });

    test('editar carrega a tag no painel e salva nome e cor; cancelar não grava; a linha editada fica destacada', async ({ page }) => {
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
      const { pedidos, errosDaPagina } = await preparar(page, { largura, rotas: rotasDasTags(e, alunosDaTag()) });
      const puts = () => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.startsWith('/tags-de-alunos/'));
      await page.goto('/treinador/alunos/tags');

      // Cancelar: nada gravado e o painel volta a "Nova tag".
      let retorno = await editar(page, 'Retorno');
      await expect(linha(page, 'Retorno')).toHaveAttribute('aria-current', 'true');
      await retorno.getByRole('textbox', { name: 'Nome da tag Retorno' }).fill('Volta');
      await retorno.getByRole('radio', { name: 'Cor: Azul' }).click();
      await retorno.getByRole('button', { name: 'Cancelar edição da tag Retorno' }).click();
      await expect(painel(page, 'Nova tag')).toBeVisible();
      await expect(linha(page, 'Retorno')).not.toHaveAttribute('aria-current', 'true');
      expect(puts()).toHaveLength(0);

      // Editar e salvar: nome e cor num PUT só, com a versão lida; a cor só grava no "Salvar".
      const online = await editar(page, 'Online');
      await expect(online.getByText('A tag está em 3 alunos; a mudança vale em todos.')).toBeVisible();
      await online.getByRole('radio', { name: 'Cor: Roxo' }).click();
      expect(puts()).toHaveLength(0);
      await online.getByRole('textbox', { name: 'Nome da tag Online' }).fill('Online ao vivo');
      await online.getByRole('button', { name: 'Salvar a tag Online' }).click();
      await expect(linha(page, 'Online ao vivo')).toBeVisible();
      expect(puts()).toHaveLength(1);
      expect(puts()[0].corpo).toEqual({ nome: 'Online ao vivo', cor: '#9B3FC4', versao: 0 });
      await expect(painel(page, 'Nova tag')).toBeVisible();

      // Tocar na linha também abre a edição; nome repetido é recusado antes da API.
      await linha(page, 'Retorno').click();
      retorno = painel(page, 'Editar tag');
      await retorno.getByRole('textbox', { name: 'Nome da tag Retorno' }).fill('presencial');
      await retorno.getByRole('button', { name: 'Salvar a tag Retorno' }).click();
      await expect(retorno.getByText('Já existe uma tag com esse nome.')).toBeVisible();
      expect(puts()).toHaveLength(1);

      // Outra pessoa mudou a tag: 409, a lista volta e o aviso fica no topo do painel.
      e.consultoria = e.consultoria.map((t) => (t.id === RETORNO.id ? { ...t, versao: 5 } : t));
      await retorno.getByRole('textbox', { name: 'Nome da tag Retorno' }).fill('Volta');
      await retorno.getByRole('button', { name: 'Salvar a tag Retorno' }).click();
      await expect(retorno.getByText('A tag mudou enquanto você editava. Confira e tente de novo.')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(errosDaPagina).toEqual([]);
    });

    test('criar tag nova pelo painel e excluir com a confirmação dizendo quantos alunos', async ({ page }) => {
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
      const { pedidos, errosDaPagina } = await preparar(page, { largura, rotas: rotasDasTags(e, alunosDaTag()) });
      await page.goto('/treinador/alunos/tags');
      const nova = painel(page, 'Nova tag');
      const nome = nova.getByRole('textbox', { name: 'Nome da nova tag' });
      await nome.fill('retorno');
      await nome.press('Enter');
      await expect(nova.getByText('Já existe uma tag com esse nome.')).toBeVisible();
      await nome.fill('Tarde');
      await nova.getByRole('radio', { name: 'Cor: Verde-água' }).click();
      await nova.getByRole('button', { name: 'Criar tag', exact: true }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/tags-de-alunos')?.corpo).toEqual({ nome: 'Tarde', cor: '#138A7E' });
      await expect(linha(page, 'Tarde')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Tags da consultoria · 5' })).toBeVisible();
      // O painel volta vazio para a próxima.
      await expect(nome).toHaveValue('');

      await page.getByRole('button', { name: 'Mais ações da tag Avançado' }).click();
      await page.getByRole('button', { name: /^Excluir, / }).click();
      await expect(page.getByText('A tag sai de 2 alunos; os alunos continuam como estão. Não dá para desfazer.')).toBeVisible();
      await page.getByRole('button', { name: 'Excluir tag', exact: true }).click();
      await expect(linha(page, 'Avançado')).toHaveCount(0);
      const apagou = pedidos.find((p) => p.metodo === 'DELETE')!;
      expect([apagou.caminho, apagou.busca.get('versao')]).toEqual([`/tags-de-alunos/${AVANCADO.id}`, '0']);
      expect(errosDaPagina).toEqual([]);
    });

    test('cor personalizada na edição: só grava no "Salvar"; na nova, vai no POST', async ({ page }) => {
      const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
      const { pedidos, errosDaPagina } = await preparar(page, { largura, rotas: rotasDasTags(e, alunosDaTag()) });
      const puts = () => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.startsWith('/tags-de-alunos/'));
      await page.goto('/treinador/alunos/tags');
      const online = await editar(page, 'Online');
      const botao = online.getByRole('button', { name: 'Cor personalizada', exact: true });
      await expect(botao).toHaveAttribute('aria-haspopup', 'dialog');
      await botao.click();
      const seletor = page.getByRole('dialog', { name: 'Cor personalizada' });
      await expect(seletor.getByRole('slider', { name: 'Saturação e brilho' })).toBeFocused();
      const hex = seletor.getByRole('textbox', { name: 'Código HEX' });
      await expect(hex).toHaveValue('#00799E');
      await hex.fill('#12ab3');
      await hex.press('Enter');
      await expect(seletor.getByText('Use 6 dígitos de 0 a 9 ou de A a F, como #2B6CD0.')).toBeVisible();
      await hex.fill('12ab34');
      await expect(online.getByLabel('Na lista de alunos: Online, Personalizada #12AB34')).toHaveCount(1);
      await seletor.getByRole('button', { name: 'Usar a cor #12AB34' }).click();
      await expect(seletor).toHaveCount(0);
      await expect(online.getByRole('button', { name: 'Cor personalizada: #12AB34, escolhida' })).toBeVisible();
      expect(puts()).toHaveLength(0);
      await online.getByRole('button', { name: 'Salvar a tag Online' }).click();
      await expect.poll(() => puts().length).toBe(1);
      expect(puts()[0].corpo).toEqual({ nome: 'Online', cor: '#12AB34', versao: 0 });

      const nova = painel(page, 'Nova tag');
      await nova.getByRole('textbox', { name: 'Nome da nova tag' }).fill('Noite');
      await nova.getByRole('button', { name: 'Cor personalizada', exact: true }).click();
      await seletor.getByRole('textbox', { name: 'Código HEX' }).fill('#12AB34');
      await expect(seletor.getByLabel('Prévia: Noite')).toBeVisible();
      await seletor.getByRole('button', { name: 'Usar a cor #12AB34' }).click();
      await expect(nova.getByRole('radio', { checked: true })).toHaveCount(0);
      await nova.getByRole('button', { name: 'Criar tag', exact: true }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/tags-de-alunos')?.corpo).toEqual({ nome: 'Noite', cor: '#12AB34' });
      expect(errosDaPagina).toEqual([]);
    });

    test('409 e 422 ao criar; mais de 10 tags mostra a busca sem acento e a lista rola por dentro', async ({ page }) => {
      const muitas = [...CONSULTORIA, ...Array.from({ length: 26 }, (_, i) => daConsultoria(tag(30 + i, i === 25 ? 'Grupo 26 com nome bem comprido' : `Grupo ${i + 1}`), i))];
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
      const nova = painel(page, 'Nova tag');
      const nome = nova.getByRole('textbox', { name: 'Nome da nova tag' });
      await nome.fill('Noite');
      await nome.press('Enter');
      await expect(nova.getByText('Já existe uma tag com esse nome.')).toBeVisible();
      await nome.fill('Outra');
      await nome.press('Enter');
      await expect(nova.getByText('Confira o nome da tag: de 1 a 30 caracteres.')).toBeVisible();
      if (aoLado) {
        // 30 tags: a lista vai até a base da janela e rola por dentro (o painel fica com a altura do conteúdo).
        const rolagem = (await rolagemDaLista(page))!;
        expect(rolagem.rola).toBe(true);
        expect(rolagem.janela - rolagem.base).toBeLessThanOrEqual(SOBRA_NA_BASE);
        await expect(linha(page, 'Retorno')).not.toBeInViewport();
      }
      const busca = page.getByRole('textbox', { name: 'Buscar tag' });
      await busca.fill('AVANC');
      await expect(page.getByRole('button', { name: /^Editar a tag / })).toHaveCount(1);
      await busca.fill('zzz');
      await expect(page.getByText('Nenhuma tag encontrada')).toBeVisible();
      await busca.fill('grupo 26');
      await expect(page.getByRole('button', { name: /^Editar a tag / })).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });

    test('erro ao carregar, vazio explicando para que servem e só leitura sem ALUNO_ALTERAR', async ({ page }) => {
      await preparar(page, { largura, rotas: { 'GET /tags-de-alunos': erroApi(503, 'Fora do ar.') } });
      await page.goto('/treinador/alunos/tags');
      await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();

      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await preparar(page, { largura, rotas: { 'GET /tags-de-alunos': { corpo: [] } } });
      await page.goto('/treinador/alunos/tags');
      await expect(page.getByText('Nenhuma tag ainda')).toBeVisible();
      await expect(page.getByRole('group', { name: 'Para que servem' }).getByRole('listitem')).toHaveCount(4);
      await expect(painel(page, 'Nova tag')).toBeVisible();

      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await preparar(page, { largura, permissoes: SO_LEITURA, rotas: { 'GET /tags-de-alunos': { corpo: CONSULTORIA } } });
      await page.goto('/treinador/alunos/tags');
      await expect(page.getByRole('link', { name: '3 alunos', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Mais ações da tag/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Editar a tag/ })).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Nova tag' })).toHaveCount(0);
      await expect(page.getByText('Online', { exact: true })).toBeVisible();
    });
  });
}

// ---- Colunas da mesma altura sem área vazia interna (15/12), com 0, 2, 5 e 30 tags, nas cinco resoluções do teste-guarda ----

const LISTAS: Record<string, TagDaConsultoria[]> = {
  '0 tags': [],
  '2 tags': CONSULTORIA.slice(0, 2),
  '5 tags': [...CONSULTORIA, daConsultoria(tag(9, 'Manhã'), 1)],
  '30 tags': [...CONSULTORIA, ...Array.from({ length: 26 }, (_, i) => daConsultoria(tag(30 + i, `Grupo ${i + 1}`), i))],
};
for (const r of RESOLUCOES) for (const [nome, tags] of Object.entries(LISTAS)) {
  test(`${r.nome}, ${nome}: lista e lateral com a altura do conteúdo, sem área vazia nos cartões`, async ({ page }) => {
    const e: Estado = { consultoria: [...tags], doAluno: [] };
    const { errosDaPagina } = await preparar(page, { largura: r.largura, altura: r.altura, rotas: rotasDasTags(e, alunosDaTag()) });
    await page.goto('/treinador/alunos/tags');
    const nova = page.getByRole('region', { name: 'Nova tag', exact: true });
    await expect(nova).toBeVisible();
    await expect(page.getByRole('heading', { name: `Tags da consultoria · ${tags.length}` })).toBeVisible();
    expect(await medirColunasQueAcabamCedo(page)).toEqual([]);
    // A lista pode ganhar a altura um quadro depois do título: espera o layout assentar.
    await expect.poll(() => medirRolagemInterna(page), { timeout: 8000 }).toEqual([]);
    const vazio = await maiorVazioNosCartoes(page, '[data-testid="cartao"]');
    expect(vazio.vazio, `vazio dentro de "${vazio.cartao}"`).toBeLessThan(VAZIO_MAXIMO_NO_CARTAO);
    expect(errosDaPagina).toEqual([]);
  });
}

test('Configurações › Tags dos alunos abre a mesma tela dentro do hub', async ({ page }) => {
  const e: Estado = { consultoria: [...CONSULTORIA], doAluno: [] };
  const { errosDaPagina } = await preparar(page, { largura: 1280, rotas: rotasDasTags(e, alunosDaTag()) });
  await page.goto('/treinador/configuracoes');
  await page.getByRole('link', { name: /Tags dos alunos/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tags dos alunos' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar a tag Online', exact: true })).toBeVisible();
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
      const linha = page.getByRole('button', { name: 'Editar a tag Online', exact: true });
      await expect(linha).toBeVisible();

      // A pílula, a contagem e o ⋯ no mesmo centro vertical da linha (antes a pílula ficava ~11 px acima).
      const item = page.getByRole('listitem').filter({ has: linha });
      const pilula = (await caixaParada(linha.getByText('Online', { exact: true })))!;
      const contagem = (await caixaParada(item.getByRole('link', { name: '3 alunos', exact: true })))!;
      const acoes = (await caixaParada(item.getByRole('button', { name: 'Mais ações da tag Online' })))!;
      expect(Math.abs(centroY(pilula) - centroY(contagem))).toBeLessThanOrEqual(1);
      expect(Math.abs(centroY(pilula) - centroY(acoes))).toBeLessThanOrEqual(1);
      // A contagem logo depois da pílula (15/12: a linha vai de uma borda à outra da lista, a contagem não vai para a outra ponta).
      expect(contagem.x - (pilula.x + pilula.width)).toBeLessThanOrEqual(48);

      await linha.click();
      const painel = page.getByRole('region', { name: 'Editar tag', exact: true });
      await expect(painel.getByRole('radiogroup', { name: 'Cor da tag Online' })).toBeVisible();
      if (comPainel) await capturar(page, `lista-painel-${largura}-${nomeDoTema}`);

      const botao = painel.getByRole('button', { name: 'Cor personalizada', exact: true });
      await botao.click();
      const seletor = page.getByRole('dialog', { name: 'Cor personalizada' });
      // Só aparece depois de medido (o lugar provisório não pisca).
      await expect(seletor).toHaveCSS('opacity', '1');
      const caixa = (await caixaParada(seletor))!;
      expect(caixa.x).toBeGreaterThanOrEqual(16);
      expect(caixa.y).toBeGreaterThanOrEqual(16);
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura - 16);
      expect(caixa.y + caixa.height).toBeLessThanOrEqual(altura - 16);
      // Nunca por cima do botão que o abriu; com o painel ao lado, também não cobre as cores da tag.
      expect(sobrepoe(caixa, (await caixaParada(botao))!)).toBe(false);
      if (comPainel) {
        expect(sobrepoe(caixa, (await caixaParada(painel.getByRole('radiogroup', { name: 'Cor da tag Online' })))!)).toBe(false);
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
      const linha = page.getByRole('button', { name: `Editar a tag ${t.nome}`, exact: true });
      await linha.click();
      await expect(page.getByRole('region', { name: 'Editar tag', exact: true })).toBeVisible();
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

// ---- Decisões de 15/12: a lista cresce e só rola passando da base; a lateral tem a altura do conteúdo ----

const linhaDaTag = (page: Page, nome: string) => page.getByRole('button', { name: `Editar a tag ${nome}`, exact: true });
const comoFuncionamNaLateral = (page: Page) => page.getByTestId('lateral-das-tags').getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Como funcionam' }) });
const grupos = (n: number) => Array.from({ length: n }, (_, i) => daConsultoria(tag(30 + i, `Grupo ${String(i + 1).padStart(2, '0')}`), i));
const QUARENTA = [...CONSULTORIA, ...grupos(36)];
/** 3, 15 e 40 tags: "Retorno" é sempre a última (ordem alfabética). */
const CASOS = { 3: CONSULTORIA.filter((t) => t.id !== PRESENCIAL.id), 15: [...CONSULTORIA, ...grupos(11)], 40: QUARENTA } as const;
/** A caixa que rola dentro do cartão da lista (a `ScrollView`), se houver. */
async function rolagemDaLista(page: Page) {
  return page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: /^Tags da consultoria/ }) }).first().evaluate((cartao) => {
    const caixa = [...cartao.querySelectorAll<HTMLElement>('div')].find((el) => /^(auto|scroll)$/.test(getComputedStyle(el).overflowY));
    if (!caixa) return null;
    const r = caixa.getBoundingClientRect();
    return { rola: caixa.scrollHeight > caixa.clientHeight + 1, cabe: r.top + caixa.scrollHeight <= window.innerHeight - 36, base: r.bottom, janela: window.innerHeight, barra: caixa.getAttribute('data-rolagem-fina') };
  });
}
/** O painel "Nova tag" com a altura do conteúdo: "Como aparece" junto do botão e nenhuma faixa vazia na área. */
async function semVazioNoPainel(page: Page) {
  const nova = page.getByRole('region', { name: 'Nova tag', exact: true });
  const exemplo = (await caixaParada(nova.getByLabel(/^Na lista de alunos: /)))!;
  const botao = (await caixaParada(nova.getByRole('button', { name: 'Criar tag' })))!;
  expect(botao.y - (exemplo.y + exemplo.height)).toBeLessThan(VAZIO_MAXIMO_NO_CARTAO);
  const vazio = await maiorVazioNosCartoes(page, '[data-testid="lateral-das-tags"] [data-testid="cartao"]');
  expect(vazio.vazio, `vazio dentro de "${vazio.cartao}"`).toBeLessThan(VAZIO_MAXIMO_NO_CARTAO);
  expect((await medirFaixasInternas(page))?.faixas ?? []).toEqual([]);
}
/** Os vãos entre as seções do painel (Nome → Cor, Cor → Como aparece, Como aparece → botão) e a altura dele. */
async function vaosDoPainel(page: Page) {
  const nova = page.getByRole('region', { name: 'Nova tag', exact: true });
  const caixa = async (l: ReturnType<Page['locator']>) => (await caixaParada(l))!;
  const nome = await caixa(nova.getByRole('textbox', { name: 'Nome da nova tag' }));
  const cor = await caixa(nova.getByRole('heading', { name: 'Cor da tag' }));
  const cores = await caixa(nova.getByRole('radiogroup', { name: 'Cor da nova tag' }));
  const como = await caixa(nova.getByRole('heading', { name: 'Como aparece' }));
  const exemplo = await caixa(nova.getByLabel(/^Na lista de alunos: /));
  const botao = await caixa(nova.getByRole('button', { name: 'Criar tag' }));
  const fim = (c: { y: number; height: number }) => c.y + c.height;
  return { vaos: [cor.y - fim(nome), como.y - fim(cores), botao.y - fim(exemplo)].map(Math.round), altura: Math.round((await caixa(nova)).height) };
}

for (const tema of ['CLARO', 'ESCURO', 'AREIA'] as const) for (const r of RESOLUCOES) {
  test(`${r.nome} ${tema}: 3, 15 e 40 tags; a lista só rola passando da base, "Como funcionam" à vista e o painel igual`, async ({ page }) => {
    const medidas: Awaited<ReturnType<typeof vaosDoPainel>>[] = [];
    for (const [n, tags] of Object.entries(CASOS)) {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      const e: Estado = { consultoria: [...tags], doAluno: [] };
      const { errosDaPagina } = await preparar(page, { largura: r.largura, altura: r.altura, tema, rotas: rotasDasTags(e, alunosDaTag()) });
      await page.goto('/treinador/alunos/tags');
      await expect(page.getByRole('heading', { name: `Tags da consultoria · ${n}` })).toBeVisible();
      // "Como funcionam" no topo da lateral, à vista sem rolar (nunca no fim da lista).
      await expect(comoFuncionamNaLateral(page)).toBeInViewport({ ratio: 1 });
      const rolagem = (await rolagemDaLista(page))!;
      // Rola por dentro só se as tags não cabem até a base; rolando, vai até a base, com a barra fina do app.
      expect(rolagem.rola, `${n} tags`).toBe(!rolagem.cabe);
      if (n === '3') expect(rolagem.rola).toBe(false);
      if (n === '40') expect(rolagem.rola).toBe(true);
      if (rolagem.rola) {
        expect(rolagem.janela - rolagem.base).toBeLessThanOrEqual(SOBRA_NA_BASE);
        expect(rolagem.barra).toBe('tema');
        await expect(linhaDaTag(page, 'Retorno')).not.toBeInViewport();
      } else {
        for (const t of tags) await expect(linhaDaTag(page, t.nome)).toBeInViewport({ ratio: 1 });
      }
      expect(await medirRolagemInterna(page)).toEqual([]);
      await semVazioNoPainel(page);
      medidas.push(await vaosDoPainel(page));
      expect(errosDaPagina).toEqual([]);
    }
    // O painel não muda com o tamanho da lista: os mesmos vãos e a mesma altura nos três casos.
    for (const m of medidas) expect(m).toEqual(medidas[0]);
  });
}

test('tema escuro com "Barras de rolagem escuras" desligada: a barra da lista é a clara', async ({ page }) => {
  const e: Estado = { consultoria: [...QUARENTA], doAluno: [] };
  await preparar(page, { largura: 1366, altura: 768, tema: 'ESCURO', rotas: rotasDasTags(e, alunosDaTag()) });
  await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO', barrasEscuras: false })), TREINADOR.id);
  await page.goto('/treinador/alunos/tags');
  await expect(page.getByRole('heading', { name: 'Tags da consultoria · 40' })).toBeVisible();
  expect((await rolagemDaLista(page))?.barra).toBe('clara');
});

/** A verificação nova pega o caso antigo: a lista de altura fixa pequena (2,5 de 5 tags) acusa; a que cresce, não. */
test('verificação "rolagem interna desnecessária": acusa a caixa pequena que rola com espaço embaixo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const montar = (estiloDaLista: string, linhas: number) => page.setContent(`<body style="margin:0">
    <div style="height:100vh;width:1000px;overflow-y:auto"><div style="padding:16px">
      <div id="lista" style="width:400px;overflow-y:auto;${estiloDaLista}">${'<div style="height:52px">tag</div>'.repeat(linhas)}</div>
    </div></div></body>`);
  await montar('height:130px', 5);
  const falhas = await medirRolagemInterna(page);
  expect(falhas).toHaveLength(1);
  expect(falhas[0]).toContain('o conteúdo caberia');
  await montar('', 5);
  expect(await medirRolagemInterna(page)).toEqual([]);
  // Muitas linhas: rola, mas até a base da janela.
  await montar('max-height:calc(100vh - 32px)', 40);
  expect(await medirRolagemInterna(page)).toEqual([]);
  // Muitas linhas numa altura fixa pequena: acusa (cortava havendo espaço), sem dizer que caberia.
  await montar('max-height:460px', 40);
  const cortada = await medirRolagemInterna(page);
  expect(cortada).toHaveLength(1);
  expect(cortada[0]).not.toContain('o conteúdo caberia');
  // Um `sticky` sem a marca `data-coluna-que-gruda` continua acusando; com a marca, a caixa dentro dela passa.
  const dentroDeSticky = (marca: string) => page.setContent(`<body style="margin:0">
    <div style="height:100vh;width:1000px;overflow-y:auto"><div style="padding:16px">
      <div ${marca} style="position:sticky;top:0;height:300px"><div style="width:400px;height:130px;overflow-y:auto">${'<div style="height:52px">tag</div>'.repeat(5)}</div></div>
    </div></div></body>`);
  await dentroDeSticky('');
  expect(await medirRolagemInterna(page)).toHaveLength(1);
  await dentroDeSticky('data-coluna-que-gruda');
  expect(await medirRolagemInterna(page)).toEqual([]);
});
