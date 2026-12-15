import { expect, test, type Page } from '@playwright/test';

import type { ConfiguracaoDaSatisfacao, PainelDaSatisfacao, PaginaDeRespostas, RespostaDaLista } from '../src/api/satisfacao';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';

/**
 * Satisfação do treinador (NPS, 07/12): ligar a pesquisa e as áreas (corpo do PUT), 409 `CONFLITO_EDICAO`, "Pedir avaliação"
 * com confirmação e resultado, números do período (NPS, faixas, taxa, médias e o aviso de poucas respostas), filtros, o
 * WhatsApp só com autorização, vazio, erro e o perfil só de leitura. API simulada, só dados fictícios; relógio em 19/10/2026.
 * Com `E2E_CAPTURAS=<pasta>` grava as imagens (390 e 1280, claro e escuro).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAMINHO = '/treinador/satisfacao';
const LER = [...PERMISSOES_TREINADOR, 'SATISFACAO_LER'];
const ALTERAR = [...LER, 'SATISFACAO_ALTERAR'];
const ADMINISTRADOR = { id: 'p1', nome: 'Administrador', acessoTotal: true };

const AREAS = [
  { codigo: 'MONTAGEM_TREINOS', nome: 'Montagem dos treinos', ativa: true },
  { codigo: 'DIETA', nome: 'Dieta e alimentação', ativa: true },
  { codigo: 'ATENDIMENTO', nome: 'Atendimento e suporte', ativa: true },
  { codigo: 'PRAZO_ATUALIZACOES', nome: 'Prazo das atualizações', ativa: true },
  { codigo: 'APLICATIVO', nome: 'Uso do aplicativo', ativa: true },
] as const;
const DESLIGADA: ConfiguracaoDaSatisfacao = { ligada: false, areas: AREAS.map((a) => ({ ...a })), versao: null };
const LIGADA: ConfiguracaoDaSatisfacao = { ...DESLIGADA, ligada: true, versao: 3 };

const PAINEL: PainelDaSatisfacao = {
  totalRespostas: 4, nps: 25, promotores: 2, neutros: 1, detratores: 1, convidados: 10, respondidos: 4, taxaDeResposta: 0.4,
  comAtencao: 1, poucasRespostas: true,
  areas: [
    { codigo: 'MONTAGEM_TREINOS', nome: 'Montagem dos treinos', media: 8.5, avaliacoes: 4, naoSeAplica: 0 },
    { codigo: 'DIETA', nome: 'Dieta e alimentação', media: null, avaliacoes: 0, naoSeAplica: 4 },
  ],
};
const SEM_NADA: PainelDaSatisfacao = {
  totalRespostas: 0, nps: null, promotores: 0, neutros: 0, detratores: 0, convidados: 0, respondidos: 0, taxaDeResposta: null,
  comAtencao: 0, poucasRespostas: true, areas: [],
};

const ANA: RespostaDaLista = {
  id: 'r1', alunoId: 'a0000000-0000-4000-8000-0000000000a1', alunoNome: 'Ana Fictícia', alunoAtivo: true, alunoAnonimizado: false,
  telefoneContato: '(11) 98888-7777', notaGeral: 10, motivo: 'Treinos muito bem montados.', autorizaContato: true, teveProblema: false,
  relatoProblema: null, atencao: false, criadoEm: '2026-10-10T13:00:00Z',
  areas: [{ codigo: 'MONTAGEM_TREINOS', nome: 'Montagem dos treinos', naoSeAplica: false, nota: 9 }, { codigo: 'DIETA', nome: 'Dieta e alimentação', naoSeAplica: true, nota: null }],
};
const BRUNO: RespostaDaLista = {
  id: 'r2', alunoId: 'a0000000-0000-4000-8000-0000000000b2', alunoNome: 'Bruno Fictício', alunoAtivo: true, alunoAnonimizado: false,
  telefoneContato: null, notaGeral: 4, motivo: 'Demorou para responder.', autorizaContato: false, teveProblema: true,
  relatoProblema: 'O app travou no registro.', atencao: true, criadoEm: '2026-10-12T13:00:00Z', areas: [],
};

function respostas(pedido: PedidoFalso): PaginaDeRespostas {
  const filtro = pedido.busca.get('filtro');
  const itens = filtro === 'ATENCAO' || filtro === 'PROBLEMA' ? [BRUNO] : filtro === 'CONTATO' ? [ANA] : [ANA, BRUNO];
  return { itens, total: itens.length };
}

type Tema = 'CLARO' | 'ESCURO';

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  const janela = page.viewportSize()!;
  await page.setViewportSize({ width: janela.width, height: 1800 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${pasta}/${nome}.png` });
  await page.setViewportSize(janela);
}

async function abrir(page: Page, o: { largura: number; permissoes?: string[]; tema?: Tema; rotas?: RespostasApi; config?: ConfiguracaoDaSatisfacao; painel?: PainelDaSatisfacao }) {
  await page.setViewportSize({ width: o.largura, height: 900 });
  await fixarHoje(page);
  if (o.tema) await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, o.tema] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? ALTERAR, perfil: ADMINISTRADOR })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /satisfacao/configuracao': { corpo: o.config ?? LIGADA },
    'GET /satisfacao/painel': { corpo: o.painel ?? PAINEL },
    'GET /satisfacao/respostas': (p, r) => json(r, respostas(p)),
    'GET /satisfacao/pedir/previa': { corpo: { receberao: 12, foraPorConviteRecente: 3, foraSemApp: 2 } },
    ...o.rotas,
  });
  await page.goto(CAMINHO);
  await expect(page.getByRole('heading', { level: 1, name: 'Satisfação' })).toBeVisible();
  return api;
}

const interruptor = (page: Page) => page.getByRole('switch', { name: 'Pesquisa de satisfação' });
const pedirNoTopo = (page: Page) => page.getByRole('button', { name: 'Pedir avaliação' }).first();
const configurar = (page: Page) => page.getByRole('button', { name: 'Configurar pesquisa' });
const dialogo = (page: Page) => page.getByRole('alertdialog', { name: 'Pedir avaliação aos alunos?' });
const doCaminho = (pedidos: PedidoFalso[], metodo: string, caminho: string) => pedidos.filter((p) => p.metodo === metodo && p.caminho === caminho);
const semRolagemHorizontal = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

for (const largura of [390, 1280]) {
  test.describe(`Satisfação em ${largura} px`, () => {
    test('ligar a pesquisa, desligar uma área, salvar com o corpo inteiro e pedir avaliação', async ({ page }) => {
      let config = DESLIGADA;
      const api = await abrir(page, {
        largura, config: DESLIGADA,
        rotas: {
          'GET /satisfacao/configuracao': (_p, r) => json(r, config),
          'PUT /satisfacao/configuracao': (p, r) => { config = { ...(p.corpo as ConfiguracaoDaSatisfacao), areas: AREAS.map((a) => ({ ...a, ativa: a.codigo !== 'DIETA' })), versao: 1 }; return json(r, config); },
          'POST /satisfacao/pedir': { corpo: { convidados: 12, ignorados: 3 } },
        },
      });
      // Desligada com respostas (14/12): a faixa âmbar diz que o aluno não vê convite e o pedir espera a pesquisa ligada.
      await expect(page.getByText('Pesquisa desligada: o aluno não vê convite. As respostas já recebidas continuam aqui.')).toBeVisible();
      await expect(pedirNoTopo(page)).toBeDisabled();
      await expect(page.getByText('Ligue a pesquisa e salve para pedir avaliações.')).toBeVisible();
      await capturar(page, `satisfacao-${largura}-claro-desligada`);

      // A configuração abre no painel "Configurar pesquisa" (fechado por padrão).
      await configurar(page).click();
      await interruptor(page).click();
      await expect(interruptor(page)).toBeChecked();
      await page.getByRole('switch', { name: 'Avaliar Dieta e alimentação' }).click();
      await expect(page.getByText('Alterações não salvas')).toBeVisible();
      await page.getByRole('button', { name: 'Salvar pesquisa' }).click();
      await expect(page.getByText('Pesquisa salva e ligada.')).toBeVisible();
      const puts = doCaminho(api.pedidos, 'PUT', '/satisfacao/configuracao');
      expect(puts).toHaveLength(1);
      expect(puts[0].corpo).toEqual({
        ligada: true, versao: null,
        areas: AREAS.map((a) => ({ codigo: a.codigo, ativa: a.codigo !== 'DIETA' })),
      });
      await expect(page.getByRole('switch', { name: 'Avaliar Dieta e alimentação' })).not.toBeChecked();

      // Pedir: confirmação com o que acontece, um envio só (o duplo toque não duplica) e o resultado na tela.
      await expect(pedirNoTopo(page)).toBeEnabled();
      await pedirNoTopo(page).click();
      await expect(dialogo(page)).toBeVisible();
      // 14/12: os números da prévia antes de enviar (`GET /satisfacao/pedir/previa`) e por onde vai.
      await expect(dialogo(page)).toContainText('12 alunos vão receber');
      await expect(dialogo(page)).toContainText('3 ficam de fora: já convidados nos últimos 30 dias');
      await expect(dialogo(page)).toContainText('Cartão no Início do app + aviso no celular (sem e-mail)');
      await expect(dialogo(page)).toContainText('O convite vale 14 dias');
      await capturar(page, `satisfacao-${largura}-claro-confirmar`);
      await dialogo(page).getByRole('button', { name: 'Enviar' }).dblclick();
      await expect(page.getByText('12 alunos convidados · 3 já tinham convite recente.')).toBeVisible();
      await expect(dialogo(page)).toHaveCount(0);
      expect(doCaminho(api.pedidos, 'POST', '/satisfacao/pedir')).toHaveLength(1);
      await semRolagemHorizontal(page);
    });

    test('409 ao salvar: avisa que outra pessoa alterou e recarrega', async ({ page }) => {
      let lidas = 0;
      const api = await abrir(page, {
        largura,
        rotas: {
          'GET /satisfacao/configuracao': (_p, r) => json(r, ++lidas === 1 ? LIGADA : { ...LIGADA, ligada: false, versao: 4 }),
          'PUT /satisfacao/configuracao': erroApi(409, 'Conflito de edição.', 'CONFLITO_EDICAO'),
        },
      });
      await configurar(page).click();
      await expect(interruptor(page)).toBeChecked();
      await expect(pedirNoTopo(page)).toBeEnabled();
      await page.getByRole('switch', { name: 'Avaliar Uso do aplicativo' }).click();
      // Rascunho pendente segura o pedir, com o motivo.
      await expect(pedirNoTopo(page)).toBeDisabled();
      await expect(page.getByText('Salve ou descarte as alterações da pesquisa antes de pedir.')).toBeVisible();
      await page.getByRole('button', { name: 'Salvar pesquisa' }).click();
      await expect(page.getByText(/Outra pessoa alterou a pesquisa/)).toBeVisible();
      // Recarregou: a versão nova veio desligada e o rascunho sumiu.
      await expect(interruptor(page)).not.toBeChecked();
      await expect(page.getByText('Alterações não salvas')).toHaveCount(0);
      expect(doCaminho(api.pedidos, 'GET', '/satisfacao/configuracao')).toHaveLength(2);
    });

    test('números do período, poucas respostas, filtros e WhatsApp só com autorização', async ({ page }) => {
      const api = await abrir(page, { largura });
      // Período padrão: 90 dias até hoje (Brasília).
      const painel = doCaminho(api.pedidos, 'GET', '/satisfacao/painel')[0];
      expect([painel.busca.get('de'), painel.busca.get('ate')]).toEqual(['2026-07-22', '2026-10-19']);
      await expect(page.getByText('Poucas respostas: use os números com cuidado.')).toBeVisible();
      await expect(page.getByLabel('NPS: +25. 4 respostas')).toBeVisible();
      await expect(page.getByLabel('Taxa de resposta: 40%. 4 de 10 convites respondidos')).toBeVisible();
      for (const t of ['Promotores (9–10)', 'Neutros (7–8)', 'Detratores (0–6)', 'Montagem dos treinos', '8,5', '0 avaliações · 4 “Não se aplica”']) {
        await expect(page.getByText(t, { exact: true }).first()).toBeVisible();
      }
      // A média sem avaliação é "—", nunca 0.
      await expect(page.getByText('—', { exact: true }).first()).toBeVisible();

      const lista = page.getByRole('list').filter({ hasText: 'Ana Fictícia' });
      await expect(lista.getByRole('listitem')).toHaveCount(2);
      await expect(page.getByRole('link', { name: 'Ana Fictícia' })).toHaveAttribute('href', `/treinador/alunos/${ANA.alunoId}`);
      await expect(page.getByText('O app travou no registro.')).toBeVisible();
      await expect(page.getByText('Preferiu não ser contatado')).toHaveCount(1);
      await expect(page.getByRole('button', { name: /^Conversar no WhatsApp/ })).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'Conversar no WhatsApp com Ana Fictícia' })).toBeVisible();
      // O telefone nunca aparece como texto.
      await expect(page.getByText('98888-7777')).toHaveCount(0);
      await capturar(page, `satisfacao-${largura}-claro-resultado`);

      await page.getByRole('radio', { name: 'Precisam de atenção' }).click();
      await expect(lista.getByRole('listitem')).toHaveCount(0);
      await expect(page.getByRole('listitem').filter({ hasText: 'Bruno Fictício' })).toHaveCount(1);
      await expect(page.getByRole('button', { name: /^Conversar no WhatsApp/ })).toHaveCount(0);
      const pedidos = doCaminho(api.pedidos, 'GET', '/satisfacao/respostas');
      expect(pedidos.at(-1)!.busca.get('filtro')).toBe('ATENCAO');
      expect(pedidos.at(-1)!.busca.get('pagina')).toBe('0');
      await expect(page).toHaveURL(/filtro=ATENCAO/);

      // Trocar o período pede de novo os números e a lista, sem datas em "Todo o período".
      await page.getByRole('radio', { name: 'Todo o período' }).click();
      await expect.poll(() => doCaminho(api.pedidos, 'GET', '/satisfacao/painel').length).toBe(2);
      const todo = doCaminho(api.pedidos, 'GET', '/satisfacao/painel').at(-1)!;
      expect(todo.busca.get('de')).toBeNull();
      await semRolagemHorizontal(page);
    });

    test('sem respostas no período: o vazio leva ao pedido; erro dos números com "Tentar de novo"', async ({ page }) => {
      let falhar = true;
      await abrir(page, {
        largura, painel: SEM_NADA,
        rotas: {
          'GET /satisfacao/painel': (_p, r) => (falhar ? json(r, { status: 500, message: 'Falha.', codigo: null, fieldErrors: [] }, 500) : json(r, SEM_NADA)),
          'GET /satisfacao/respostas': { corpo: { itens: [], total: 0 } },
        },
      });
      await expect(page.getByText(/Não foi possível carregar os números/)).toBeVisible();
      await capturar(page, `satisfacao-${largura}-claro-erro`);
      falhar = false;
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(page.getByText('Sem respostas no período')).toBeVisible();
      await expect(page.getByText('Nenhum convite neste período. Use “Pedir avaliação” para convidar os alunos ativos.')).toBeVisible();
      // Um vazio só: sem resposta no período, a lista não aparece.
      await expect(page.getByRole('heading', { name: 'Respostas' })).toHaveCount(0);
      await capturar(page, `satisfacao-${largura}-claro-vazio`);
      await pedirNoTopo(page).click();
      await expect(dialogo(page)).toBeVisible();
    });

    test('perfil só de leitura: controles à vista, desabilitados e com o motivo', async ({ page }) => {
      const api = await abrir(page, { largura, permissoes: LER, config: LIGADA });
      await configurar(page).click();
      await expect(interruptor(page)).toBeDisabled();
      await expect(page.getByRole('switch', { name: 'Avaliar Dieta e alimentação' })).toBeDisabled();
      await expect(pedirNoTopo(page)).toBeDisabled();
      await expect(page.getByText('Só quem administra a consultoria muda a pesquisa e pede avaliações.').first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Salvar pesquisa' })).toHaveCount(0);
      // Os números e a lista continuam.
      await expect(page.getByLabel('NPS: +25. 4 respostas')).toBeVisible();
      expect(doCaminho(api.pedidos, 'PUT', '/satisfacao/configuracao')).toHaveLength(0);
    });

    test('tema escuro (captura)', async ({ page }) => {
      test.skip(!process.env.E2E_CAPTURAS, 'só gera as imagens');
      await abrir(page, { largura, tema: 'ESCURO' });
      await expect(page.getByLabel('NPS: +25. 4 respostas')).toBeVisible();
      await capturar(page, `satisfacao-${largura}-escuro-resultado`);
    });
  });
}
