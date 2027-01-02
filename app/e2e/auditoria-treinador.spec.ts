import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page, type Route } from '@playwright/test';

import type { EventoAuditoria } from '../src/api/equipeTipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Auditoria mais útil (27/11): agrupada por dia (Hoje, Ontem, a data, em Brasília), hora na coluna Quando, bolinha da
 * categoria e iniciais de quem fez; resumo com o objeto afetado; atalhos (Tudo, Sem logins, Alunos…) que viram a lista de
 * ações da `acao`, em interseção com o filtro Ação; "Carregar mais"; detalhe num painel fixo à direita a partir de 1280
 * px de largura útil e na folha abaixo disso. Tela larga (28/11): atalhos em chips de uma escolha, "Filtros" ao lado, a contagem na barra
 * (sem o título "Eventos" no cartão), colunas por proporção, painel do topo do cartão até o fim da área visível e grudado ao
 * rolar, sem campo vazio no detalhe. Relógio em 19/10/2026 12:00 de Brasília; só dados fictícios. Capturas em
 * `E2E_CAPTURAS`, se definida.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const NOMES = ['Ana Fictícia', 'Bruno Exemplo', 'Carla Teste', 'Sistema'];
const PERFIS = ['Administrador', 'Treinador', 'Estagiário'];
type Molde = Pick<EventoAuditoria, 'acao' | 'entidade' | 'objetoNome' | 'origem' | 'camposAlterados'>;
const MOLDES: Molde[] = [
  { acao: 'LOGIN_SUCESSO', entidade: 'USUARIO', objetoNome: null, origem: 'App Android' },
  { acao: 'ALUNO_CRIADO', entidade: 'ALUNO', objetoNome: 'Vitor Exemplo Santos', origem: 'Web' },
  { acao: 'TREINO_PUBLICADO', entidade: 'TREINO', objetoNome: 'Treino de Bia Teste', origem: 'Web' },
  { acao: 'COBRANCA_CANCELADA', entidade: 'COBRANCA', objetoNome: '11/2026 de R$ 997,00', origem: 'Web' },
  { acao: 'QUESTIONARIO_PUBLICADO', entidade: 'QUESTIONARIO', objetoNome: 'Padrão', origem: 'Web' },
  { acao: 'LOGIN_SUCESSO', entidade: 'USUARIO', objetoNome: null, origem: 'Web' },
  { acao: 'PERFIL_ALTERADO', entidade: 'PERFIL', objetoNome: 'Estagiário', origem: 'Web' },
  { acao: 'MARCA_ALTERADA', entidade: 'CONSULTORIA', objetoNome: null, origem: 'Web' },
  { acao: 'ALUNO_ALTERADO', entidade: 'ALUNO', objetoNome: null, origem: 'App iOS', camposAlterados: ['Telefone', 'Data de nascimento'] },
  { acao: 'USUARIO_CONVIDADO', entidade: 'USUARIO', objetoNome: 'Diego Modelo', origem: 'Web' },
];
// O primeiro às 11:00 de Brasília de hoje e um a cada 47 minutos para trás: 252 eventos em uns oito dias.
const TODOS: EventoAuditoria[] = Array.from({ length: 252 }, (_, i) => {
  const m = MOLDES[i % MOLDES.length];
  const nome = NOMES[i % NOMES.length];
  return {
    id: `e-${i}`, usuarioId: nome === 'Sistema' ? null : `m-${i % 3}`, nomeUsuario: nome, ...m,
    usuarioPerfil: nome === 'Sistema' ? null : PERFIS[i % NOMES.length],
    entidadeId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, resumo: 'Texto fixo que repete a ação.',
    criadoEm: new Date(Date.parse('2026-10-19T14:00:00Z') - i * 47 * 60_000).toISOString(),
  };
});

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** `GET /auditoria` paginado de 50, filtrado por `acao` repetida e pela `busca` (sem caixa nem acento, contém), como a API. */
function auditoria(eventos: EventoAuditoria[], pedidos: PedidoFalso[]) {
  return (p: PedidoFalso, route: Route) => {
    pedidos.push(p);
    const acoes = p.busca.getAll('acao');
    const exceto = p.busca.getAll('acaoExceto');
    // Os tetos da API: `acao` até 150, `acaoExceto` até 50 (acima, 400).
    if (acoes.length > 150 || exceto.length > 50) return json(route, erroApi(400, 'Escolha menos valores.', 'FILTRO_INVALIDO').corpo, 400);
    const busca = semAcento(p.busca.get('busca') ?? '');
    const achou = (e: EventoAuditoria) => !busca || [e.resumo, e.objetoNome, e.nomeUsuario, e.origem].some((t) => !!t && semAcento(t).includes(busca));
    const filtrados = eventos.filter((e) => (!acoes.length || acoes.includes(e.acao)) && !exceto.includes(e.acao) && achou(e));
    const pagina = Number(p.busca.get('pagina') ?? 0);
    return json(route, { itens: filtrados.slice(pagina * 50, pagina * 50 + 50), total: filtrados.length, pagina });
  };
}

async function preparar(page: Page, largura: number, altura: number, opcoes: { tema?: string; eventos?: EventoAuditoria[]; lista?: RespostasApi[string] } = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  await fixarHoje(page);
  await page.addInitScript(([id, prefs]) => {
    try {
      localStorage.removeItem('menu-lateral-recolhido');
      localStorage.setItem(`treinos:${id}:preferencias`, prefs);
    } catch { /* quadro sem armazenamento */ }
  }, [TREINADOR.id, JSON.stringify({ tema: opcoes.tema ?? 'ESCURO', larguraConteudo: 'AUTOMATICA' })] as const);
  const pedidos: PedidoFalso[] = [];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'AUDITORIA_LER'], perfil: { id: 'p-adm', nome: 'Administrador', acessoTotal: true } })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /auditoria/pessoas': { corpo: NOMES.slice(0, 3).map((nome, i) => ({ id: `m-${i}`, nome })) },
    'GET /auditoria': opcoes.lista ?? auditoria(opcoes.eventos ?? TODOS, pedidos),
  });
  return { ...api, pedidos };
}

const tabela = (page: Page) => page.getByRole('table', { name: 'Eventos da auditoria' });
const linhas = (page: Page) => tabela(page).locator('[role="row"][aria-selected]');
const painel = (page: Page) => page.getByRole('region', { name: 'Detalhe do evento' });
const contagem = (page: Page, n: number) => page.getByText(`${n} eventos neste filtro`, { exact: true });
const VAZIO_DO_PAINEL = 'Escolha um evento para ver o detalhe';

async function capturar(page: Page, nome: string) {
  if (!process.env.E2E_CAPTURAS) return;
  fs.mkdirSync(process.env.E2E_CAPTURAS, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(process.env.E2E_CAPTURAS, `auditoria-${nome}.png`) });
}

for (const [largura, altura] of [[1920, 1080], [3440, 1440]] as const) {
  for (const tema of ['ESCURO', 'CLARO']) {
    test(`${largura} px, ${tema.toLowerCase()}: grupos por dia, painel fixo à direita e o detalhe do evento`, async ({ page }) => {
      const { errosDaPagina, naoTratadas } = await preparar(page, largura, altura, { tema });
      await page.goto('/treinador/auditoria', { waitUntil: 'domcontentloaded' });
      await expect(tabela(page)).toBeVisible();
      await expect(contagem(page, 252)).toBeVisible();
      // O cartão da lista não tem mais o título "Eventos": a contagem mora na barra.
      await expect(page.getByRole('heading', { name: 'Eventos', exact: true })).toHaveCount(0);
      await expect(tabela(page).getByRole('columnheader')).toHaveText(['Quando', 'Quem', 'Ação', 'Resumo']);
      await expect(tabela(page).getByRole('heading', { level: 2, name: 'Hoje' })).toBeVisible();
      await expect(tabela(page).getByRole('heading', { level: 2, name: 'Ontem' })).toBeVisible();
      await expect(tabela(page).getByRole('heading', { level: 2, name: '17/10/2026' })).toBeVisible();
      // Sem teto (regra "sem faixa vazia", 07/12): a hora tem 80 px e Quem, Ação e Resumo dividem o resto na proporção 1 : 1,4 : 2.
      const cabecalhos = await tabela(page).getByRole('columnheader').evaluateAll((els) => els.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, width: r.width };
      }));
      expect(Math.abs(cabecalhos[0].width - 80)).toBeLessThanOrEqual(1);
      expect(Math.abs(cabecalhos[2].width / cabecalhos[1].width - 1.4)).toBeLessThanOrEqual(0.1);
      expect(Math.abs(cabecalhos[3].width / cabecalhos[1].width - 2)).toBeLessThanOrEqual(0.1);
      // A primeira linha: só a hora, quem, a ação e o objeto (nunca o resumo fixo que repete a ação).
      const primeira = linhas(page).first();
      await expect(primeira).toContainText('11:00');
      await expect(primeira).toContainText('Login realizado');
      await expect(primeira).toContainText('App Android');
      await expect(linhas(page).nth(1)).toContainText('Aluno Vitor Exemplo Santos');
      await expect(linhas(page).nth(4)).toContainText('Questionário “Padrão”');
      await expect(page.getByText('Texto fixo que repete a ação.')).toHaveCount(0);

      // Sem evento escolhido, o painel diz o que fazer; fica à direita da tabela, com ~420 px, começa no topo do cartão
      // (a tabela está dentro dele, logo abaixo do recuo) e desce até perto do fim da área visível.
      await expect(painel(page)).toContainText(VAZIO_DO_PAINEL);
      const t = (await caixaParada(tabela(page)))!;
      const p = (await caixaParada(painel(page)))!;
      expect(p.x).toBeGreaterThan(t.x + t.width);
      expect(Math.abs(p.width - 420)).toBeLessThanOrEqual(1);
      expect(p.y).toBeLessThanOrEqual(t.y);
      expect(t.y - p.y).toBeLessThanOrEqual(40);
      expect(p.height).toBeGreaterThan(altura / 2);
      // O Resumo vai até a seta que fecha a linha (20 px, mais o vão de 16 e o recuo de 12 da linha), em qualquer largura: sem faixa vazia depois dele.
      const fimDoResumo = cabecalhos[3].x + cabecalhos[3].width;
      expect(fimDoResumo).toBeLessThanOrEqual(t.x + t.width);
      expect(fimDoResumo).toBeGreaterThan(t.x + t.width - 72);
      await capturar(page, `${largura}-${tema.toLowerCase()}-sem-selecao`);

      // Login: sem objeto, o detalhe não mostra "Objeto —"; a origem fica.
      await linhas(page).first().click();
      await expect(painel(page).getByLabel('Origem: App Android')).toBeVisible();
      await expect(painel(page).getByLabel(/^Objeto:/)).toHaveCount(0);
      await expect(painel(page)).not.toContainText('Objeto');

      await linhas(page).nth(1).click();
      await expect(linhas(page).nth(1)).toHaveAttribute('aria-selected', 'true');
      // Quem: nome e perfil de acesso; o perfil fica só no detalhe, a linha da lista segue com as iniciais e o nome.
      await expect(painel(page).getByLabel('Quem: Bruno Exemplo · Treinador', { exact: true })).toBeVisible();
      await expect(linhas(page).nth(1)).not.toContainText('Treinador');
      await expect(painel(page).getByLabel('Quando: 19/10/2026 às 10:13:00')).toBeVisible();
      await expect(painel(page).getByLabel('Objeto: Aluno Vitor Exemplo Santos')).toBeVisible();
      await expect(painel(page).getByLabel('Origem: Web')).toBeVisible();
      await expect(painel(page).getByText('Alunos', { exact: true })).toBeVisible();
      await expect(painel(page).getByRole('link', { name: 'Abrir ficha do aluno' })).toHaveAttribute('href', `/treinador/alunos/${TODOS[1].entidadeId}`);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await capturar(page, `${largura}-${tema.toLowerCase()}-com-selecao`);

      // Teclado: Enter numa linha troca o detalhe; Esc fecha e devolve o foco à linha.
      await linhas(page).nth(3).focus();
      await page.keyboard.press('Enter');
      await expect(painel(page).getByLabel('Objeto: Cobrança 11/2026 de R$ 997,00')).toBeVisible();
      // Evento do sistema: sem perfil, só "Sistema".
      await expect(painel(page).getByLabel('Quem: Sistema', { exact: true })).toBeVisible();
      await expect(painel(page).getByRole('link')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(painel(page)).toContainText(VAZIO_DO_PAINEL);
      await expect(linhas(page).nth(3)).toBeFocused();

      // Ao rolar a página o painel fica grudado e inteiro na área visível, enquanto a tabela sobe.
      await page.mouse.move(t.x + t.width / 2, t.y + 200);
      await page.mouse.wheel(0, 1500);
      await expect.poll(async () => (await tabela(page).boundingBox())!.y).toBeLessThan(t.y - 500);
      const grudado = (await caixaParada(painel(page)))!;
      expect(grudado.y).toBeGreaterThanOrEqual(0);
      expect(grudado.y + grudado.height).toBeLessThanOrEqual(altura + 1);
      await page.mouse.wheel(0, -5000);
      await expect.poll(async () => (await tabela(page).boundingBox())!.y).toBeGreaterThan(t.y - 1);

      // "Sem logins": a `acao` leva o catálogo menos os logins, e nenhuma linha de login sobra.
      await page.getByRole('radio', { name: 'Sem logins' }).click();
      await expect(page).toHaveURL(/atalho=sem-logins/);
      await expect(linhas(page).first()).toContainText('Aluno cadastrado');
      await expect(tabela(page).getByText('Login realizado')).toHaveCount(0);
      await expect(contagem(page, 252 - 51)).toBeVisible();
      await capturar(page, `${largura}-${tema.toLowerCase()}-sem-logins`);

      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('atalhos: viram a lista de ações, combinam com o filtro Ação e o conflito não chama a API', async ({ page }) => {
  const { pedidos, errosDaPagina } = await preparar(page, 1920, 1080);
  await page.goto('/treinador/auditoria?atalho=sem-logins', { waitUntil: 'domcontentloaded' });
  await expect(linhas(page).first()).toContainText('Aluno cadastrado');
  // "Sem logins" exclui os logins pela `acaoExceto`, sem mandar o catálogo inteiro na `acao`.
  const ultimo = () => pedidos.filter((p) => p.caminho === '/auditoria').at(-1)!.busca;
  expect(ultimo().getAll('acaoExceto')).toEqual(['LOGIN_SUCESSO', 'LOGIN_BLOQUEADO']);
  expect(ultimo().getAll('acao')).toEqual([]);

  // Com o filtro Ação, os logins saem localmente e vai só a `acao`.
  await page.goto('/treinador/auditoria?atalho=sem-logins&acao=LOGIN_SUCESSO,ALUNO_CRIADO', { waitUntil: 'domcontentloaded' });
  await expect(linhas(page).first()).toContainText('Aluno cadastrado');
  expect(ultimo().getAll('acao')).toEqual(['ALUNO_CRIADO']);
  expect(ultimo().getAll('acaoExceto')).toEqual([]);

  // Alunos: a lista da categoria cabe no teto da `acao` (a API falsa recusaria acima de 150).
  await page.goto('/treinador/auditoria?atalho=alunos', { waitUntil: 'domcontentloaded' });
  await expect(linhas(page).first()).toContainText('Aluno cadastrado');
  // Espelho de `categoriasDeAuditoria.test.ts`: +2 regras de atenção (leva 1), +1 convite em lote (leva 2), +1 peso da placa (placas),
  // +1 atualização revisada sem feedback (`ATUALIZACAO_REVISADA`, #207), +11 de 21/12: notas para ver, fotos antigas, meta de água e exames,
  // +2 de 22/12: interessado cadastrado à mão (`INSCRICAO_CRIADA_MANUAL`) e arquivo do laudo removido (`EXAME_ARQUIVO_REMOVIDO`).
  // +2 do lote 3 de interessados: responsável e encerramento em lote (`INSCRICAO_RESPONSAVEL_LOTE`, `INSCRICAO_ENCERRADA_LOTE`).
  // +1 de 22/12: compromisso cancelado excluído da agenda (`COMPROMISSO_EXCLUIDO`).
  // +5 ações sensíveis do assistente (`AGENTE_ACAO_*`, 22/12).
  // +1 das Automações: mensagem enviada (`AUTOMACAO_MENSAGEM_ENVIADA`).
  // +2 de 23/12: foto de evolução baixada e excluída (`FOTO_BAIXADA`, `FOTO_EXCLUIDA`).
  // +1 de 24/12: prazo de acesso do aluno alterado (`ALUNO_ACESSO_PRAZO_ALTERADO`).
  // +1 de 24/12: anamnese importada (`ANAMNESE_IMPORTADA`).
  // +3 de 24/12 (Over): lesões e respostas lidas pelo assistente e a opção da ficha sobre IA com dados de saúde.
  // +2 de 24/12: o aluno liga e desliga o "Treinando agora" (`TREINO_AO_VIVO_LIGADO`, `TREINO_AO_VIVO_DESLIGADO`).
  // +1 de 28/12: profissão preenchida pelas respostas (`ALUNO_PROFISSOES_PREENCHIDAS`).
  // +4 de 01/01: resultado da vitrine criado e removido, fotos na página autorizadas e revogadas.
  // +7 dos cuidados de saúde (`CUIDADO_*`, 5) e da liberação médica (`LIBERACAO_MEDICA_*`, 2).
  // +2 de 02/01: o aluno autoriza e retira o uso do que escreveu em posts (`FEEDBACK_EM_POST_*`).
  expect(ultimo().getAll('acao').length).toBe(123);

  // Equipe com a Ação "Aluno cadastrado" e "Perfil editado": fica só o que está nos dois.
  await page.goto('/treinador/auditoria?atalho=equipe&acao=ALUNO_CRIADO,PERFIL_ALTERADO', { waitUntil: 'domcontentloaded' });
  await expect(linhas(page).first()).toContainText('Perfil editado');
  expect(pedidos[pedidos.length - 1].busca.getAll('acao')).toEqual(['PERFIL_ALTERADO']);

  // Sem ação em comum: o vazio diz por quê e a API não é chamada (lista vazia seria "todas").
  const antes = pedidos.length;
  await page.goto('/treinador/auditoria?atalho=sem-logins&acao=LOGIN_SUCESSO', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Nenhuma ação em comum', { exact: true })).toBeVisible();
  await capturar(page, '1920-escuro-sem-acao-em-comum');
  await page.waitForTimeout(300);
  expect(pedidos.slice(antes).filter((p) => p.caminho === '/auditoria')).toHaveLength(0);
  await page.getByRole('button', { name: 'Ver tudo' }).click();
  await expect(linhas(page).first()).toContainText('Login realizado');
  expect(errosDaPagina).toEqual([]);
});

/**
 * Barra numa linha só, à esquerda: atalhos, "Filtros · N", os chips "Filtrando" com o "Limpar" e a contagem por último
 * (variante `arranjo="linhaUnica"` da `ui/BarraDeFiltros`). Os seis atalhos são chips de uma escolha da regra única dos
 * filtros (28/11, decisão do Gustavo: segmento só com 2 ou 3 opções), com o escolhido tonal e com ✓.
 */
test('1920 px: barra de filtros numa linha só, alinhada à esquerda, com a contagem no fim', async ({ page }) => {
  const { errosDaPagina } = await preparar(page, 1920, 1080);
  await page.goto('/treinador/auditoria?acao=ALUNO_CRIADO', { waitUntil: 'domcontentloaded' });
  await expect(linhas(page).first()).toContainText('Aluno cadastrado');
  const segmento = page.getByRole('radiogroup', { name: 'Atalhos de eventos' });
  await expect(segmento.getByRole('radio')).toHaveText(['Tudo', 'Sem logins', 'Alunos', 'Planos', 'Financeiro', 'Equipe']);
  await expect(segmento.getByRole('radio', { name: 'Tudo' })).toHaveAttribute('aria-checked', 'true');
  // Chips de uma escolha: só o escolhido tem o ✓.
  await expect(segmento.locator('svg')).toHaveCount(1);
  await expect(segmento.getByRole('radio', { name: 'Tudo' }).locator('svg')).toHaveCount(1);
  // O atalho não conta como filtro avançado: só a Ação.
  const filtros = page.getByRole('button', { name: 'Filtros, 1 ligado' });
  await expect(filtros).toHaveText('Filtros · 1');
  const limpar = page.getByRole('button', { name: 'Limpar filtros aplicados' });
  // 252 eventos, um "Aluno cadastrado" a cada dez a partir do segundo.
  const n = contagem(page, 26);
  await expect(n).toBeVisible();
  const busca = page.getByRole('searchbox', { name: 'Buscar evento' });
  const [s, b0, f, l, c] = await Promise.all([segmento, busca, filtros, limpar, n].map(async (x) => (await caixaParada(x))!));
  // Uma linha só, na ordem atalhos → busca → Filtros → Limpar → contagem, e nada encostado na borda direita.
  for (const b of [f, l, c]) expect(Math.abs((b.y + b.height / 2) - (s.y + s.height / 2))).toBeLessThanOrEqual(4);
  // O campo tem o rótulo em cima: a caixa dele fica na mesma linha, com a base alinhada aos chips.
  expect(Math.abs((b0.y + b0.height / 2) - (s.y + s.height / 2))).toBeLessThanOrEqual(24);
  expect(b0.x).toBeGreaterThan(s.x + s.width);
  expect(b0.x - (s.x + s.width)).toBeLessThanOrEqual(24);
  expect(f.x).toBeGreaterThan(b0.x + b0.width);
  expect(f.x - (b0.x + b0.width)).toBeLessThanOrEqual(24);
  expect(l.x).toBeGreaterThan(f.x + f.width);
  expect(c.x).toBeGreaterThan(l.x + l.width);
  expect(c.x - (l.x + l.width)).toBeLessThanOrEqual(24);
  // Teclado nos atalhos (grupo de rádio): Espaço escolhe a opção em foco, que ganha o ✓.
  await segmento.getByRole('radio', { name: 'Sem logins' }).focus();
  await page.keyboard.press(' ');
  await expect(page).toHaveURL(/atalho=sem-logins/);
  await expect(segmento.getByRole('radio', { name: 'Sem logins' })).toHaveAttribute('aria-checked', 'true');
  await expect(segmento.getByRole('radio', { name: 'Sem logins' }).locator('svg')).toHaveCount(1);
  expect(errosDaPagina).toEqual([]);
});

test('Carregar mais acrescenta a página seguinte e a contagem fica', async ({ page }) => {
  const { pedidos, errosDaPagina } = await preparar(page, 1920, 1080);
  await page.goto('/treinador/auditoria', { waitUntil: 'domcontentloaded' });
  await expect(linhas(page)).toHaveCount(50);
  await page.getByRole('button', { name: 'Carregar mais' }).click();
  await expect(linhas(page)).toHaveCount(100);
  expect(pedidos[pedidos.length - 1].busca.get('pagina')).toBe('1');
  await expect(contagem(page, 252)).toBeVisible();
  await page.getByRole('button', { name: 'Carregar mais' }).click();
  await page.getByRole('button', { name: 'Carregar mais' }).click();
  await expect(linhas(page)).toHaveCount(200);
  await page.getByRole('button', { name: 'Carregar mais' }).click();
  await expect(linhas(page)).toHaveCount(250);
  await page.getByRole('button', { name: 'Carregar mais' }).click();
  await expect(linhas(page)).toHaveCount(252);
  await expect(page.getByRole('button', { name: 'Carregar mais' })).toHaveCount(0);
  // Trocar o atalho recomeça da primeira página.
  await page.getByRole('radio', { name: 'Equipe' }).click();
  await expect(linhas(page).first()).toContainText('Perfil editado');
  await expect(linhas(page)).toHaveCount(50);
  expect(errosDaPagina).toEqual([]);
});

test('1280 px: sem painel fixo, o detalhe abre na folha', async ({ page }) => {
  const { errosDaPagina } = await preparar(page, 1280, 900);
  await page.goto('/treinador/auditoria', { waitUntil: 'domcontentloaded' });
  await expect(tabela(page)).toBeVisible();
  await expect(painel(page)).toHaveCount(0);
  await linhas(page).nth(4).click();
  const folha = page.getByRole('dialog', { name: 'Detalhe do evento' });
  await expect(folha.getByLabel('Objeto: Questionário “Padrão”')).toBeVisible();
  await expect(folha.getByRole('link', { name: 'Abrir questionário' })).toBeVisible();
  await capturar(page, '1280-escuro-folha');
  expect(errosDaPagina).toEqual([]);
});

test('390 px: cartões agrupados por dia e o detalhe na folha', async ({ page }) => {
  const { errosDaPagina } = await preparar(page, 390, 844, { tema: 'CLARO' });
  await page.goto('/treinador/auditoria', { waitUntil: 'domcontentloaded' });
  const lista = page.getByRole('list', { name: 'Eventos da auditoria' });
  await expect(lista.getByRole('heading', { level: 2, name: 'Hoje' })).toBeVisible();
  // Os chips dos atalhos quebram em fileiras e a contagem fica na barra; nada sai da largura (conferido no fim).
  await expect(page.getByRole('radiogroup', { name: 'Atalhos de eventos' })).toBeVisible();
  await expect(contagem(page, 252)).toBeVisible();
  await expect(tabela(page)).toHaveCount(0);
  await capturar(page, '390-claro-cartoes');
  await lista.getByRole('button', { name: /^10:13, Aluno cadastrado, por Bruno Exemplo/ }).click();
  await expect(page.getByRole('dialog', { name: 'Detalhe do evento' }).getByLabel('Quem: Bruno Exemplo · Treinador', { exact: true })).toBeVisible();
  await capturar(page, '390-claro-folha');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(errosDaPagina).toEqual([]);
});

test('erro da API e lista vazia', async ({ page }) => {
  let falhar = true;
  const { errosDaPagina } = await preparar(page, 1920, 1080, {
    lista: (_p, route) => (falhar ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify(erroApi(500, 'Erro interno.').corpo) }) : json(route, { itens: [], total: 0, pagina: 0 })),
  });
  await page.goto('/treinador/auditoria', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  await capturar(page, '1920-escuro-erro');
  falhar = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  // Consultoria sem evento nenhum: o vazio inicial, "0 eventos" na barra, sem ação e sem indicador girando.
  await expect(page.getByText('Nenhum evento ainda', { exact: true })).toBeVisible();
  await expect(contagem(page, 0)).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(painel(page)).toHaveCount(0);
  await capturar(page, '1920-escuro-vazio');
  expect(errosDaPagina).toEqual([]);
});

/**
 * Busca livre (21/12, A6): "Buscar evento" manda `busca` (aparada, 300 ms depois da última tecla) junto com os filtros, na
 * primeira página, no "Carregar mais" e na contagem do painel. Sem resultado: "0 eventos neste filtro", o vazio diz o termo e
 * oferece "Limpar busca", sem indicador girando. O detalhe mostra os campos alterados só pelo nome, e o bloco some sem eles.
 */
for (const [largura, altura, tema] of [[1920, 1080, 'ESCURO'], [390, 844, 'CLARO']] as const) {
  test(`${largura} px, ${tema.toLowerCase()}: busca livre, vazio da busca e campos alterados no detalhe`, async ({ page }) => {
    const { pedidos, errosDaPagina, naoTratadas } = await preparar(page, largura, altura, { tema });
    const daLista = () => pedidos.filter((p) => p.caminho === '/auditoria');
    await page.goto('/treinador/auditoria', { waitUntil: 'domcontentloaded' });
    await expect(contagem(page, 252)).toBeVisible();
    expect(daLista().at(-1)!.busca.has('busca')).toBe(false);

    // "app ios" acha a origem "App iOS" (sem caixa): os eventos de "Aluno editado", um a cada dez.
    const busca = page.getByRole('searchbox', { name: 'Buscar evento' });
    await busca.fill('  app ios ');
    await expect(contagem(page, 25)).toBeVisible();
    expect(daLista().at(-1)!.busca.get('busca')).toBe('app ios');
    await capturar(page, `${largura}-${tema.toLowerCase()}-busca`);

    // O detalhe em blocos: o quê, quem, quando, origem e os campos alterados (só os nomes).
    if (largura === 390) await page.getByRole('list', { name: 'Eventos da auditoria' }).getByRole('button').first().click();
    else await linhas(page).first().click();
    const detalhe = largura === 390 ? page.getByRole('dialog', { name: 'Detalhe do evento' }) : painel(page);
    await expect(detalhe.getByText('O quê', { exact: true })).toBeVisible();
    await expect(detalhe.getByRole('heading', { name: 'Aluno editado' })).toBeVisible();
    await expect(detalhe.getByLabel('Origem: App iOS')).toBeVisible();
    await expect(detalhe.getByLabel('Campos alterados: Telefone, Data de nascimento', { exact: true })).toBeVisible();
    await expect(detalhe.getByText('Só o nome de cada campo: os valores não ficam guardados.')).toBeVisible();
    await capturar(page, `${largura}-${tema.toLowerCase()}-campos-alterados`);
    if (largura === 390) await page.keyboard.press('Escape');

    // Busca sem resultado: o vazio diz o termo, a contagem diz 0 e nada gira.
    await busca.fill('nada parecido');
    await expect(page.getByText('Nenhum evento encontrado', { exact: true })).toBeVisible();
    await expect(page.getByText('Nada com “nada parecido”. Confira a escrita ou limpe a busca.')).toBeVisible();
    await expect(contagem(page, 0)).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    await capturar(page, `${largura}-${tema.toLowerCase()}-busca-vazia`);
    await page.getByRole('button', { name: 'Limpar busca' }).click();
    await expect(busca).toHaveValue('');
    await expect(contagem(page, 252)).toBeVisible();
    expect(daLista().at(-1)!.busca.has('busca')).toBe(false);

    // Sem `camposAlterados`, o detalhe não tem o bloco.
    if (largura === 390) await page.getByRole('list', { name: 'Eventos da auditoria' }).getByRole('button').first().click();
    else await linhas(page).first().click();
    await expect(detalhe.getByLabel(/^Origem:/)).toBeVisible();
    await expect(detalhe.getByText('Campos alterados')).toHaveCount(0);

    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('busca vale também no "Carregar mais"', async ({ page }) => {
  const { pedidos, errosDaPagina } = await preparar(page, 1920, 1080);
  await page.goto('/treinador/auditoria', { waitUntil: 'domcontentloaded' });
  await expect(linhas(page)).toHaveCount(50);
  // "web" acha a origem de 8 em cada 10 moldes: 201 eventos, mais de uma página.
  await page.getByRole('searchbox', { name: 'Buscar evento' }).fill('web');
  await expect(contagem(page, 201)).toBeVisible();
  await page.getByRole('button', { name: 'Carregar mais' }).click();
  await expect(linhas(page)).toHaveCount(100);
  const ultimo = pedidos.filter((p) => p.caminho === '/auditoria').at(-1)!.busca;
  expect(ultimo.get('pagina')).toBe('1');
  expect(ultimo.get('busca')).toBe('web');
  expect(errosDaPagina).toEqual([]);
});

for (const [largura, altura] of [[390, 844], [1280, 900], [1920, 1080]] as const) {
  test(`${largura} px: o que o assistente fez mostra quem pediu`, async ({ page }) => {
    const over: EventoAuditoria = {
      ...TODOS[1], id: 'over-1', acao: 'AGENTE_MODELO_APLICADO', entidade: 'PASTA', objetoNome: 'Ciclo de base', nomeUsuario: 'Over', usuarioPerfil: null,
      origem: 'Over, a pedido de Bia Fictícia', aPedidoDe: 'Bia Fictícia',
    };
    const { errosDaPagina } = await preparar(page, largura, altura, { eventos: [over, TODOS[2]] });
    await page.goto('/treinador/auditoria', { waitUntil: 'domcontentloaded' });
    const evento = largura < 760 ? page.getByRole('list', { name: 'Eventos da auditoria' }).getByRole('button').first() : linhas(page).first();
    await expect(evento).toContainText('Over, a pedido de Bia Fictícia');
    await expect(evento).toContainText('Assistente aplicou um modelo');
    await capturar(page, `assistente-${largura}`);
    await evento.click();
    const detalhe = largura >= 1920 ? painel(page) : page.getByRole('dialog', { name: 'Detalhe do evento' });
    // Uma vez só: a origem repetiria o mesmo texto.
    await expect(detalhe.getByText('Over, a pedido de Bia Fictícia')).toHaveCount(1);
    await expect(detalhe.getByText('Planos', { exact: true })).toBeVisible();
    await capturar(page, `assistente-detalhe-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });
}
