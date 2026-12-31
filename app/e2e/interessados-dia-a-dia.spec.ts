import { expect, test, type Page } from '@playwright/test';

import type { Destaques, InscricaoDetalhe, InscricaoResumo, ItemParaFazer, PerguntaDeDestaque } from '../src/api/inscricoesTipos';
import { hojeEmBrasilia } from '../src/dominio/agendaPresencial';
import { dataParaTela, somarDias } from '../src/dominio/formatos';
import { erroApi, json, PERMISSOES_TREINADOR, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { contagensFalsas, detalheFalso, idDe, resumoFalso, rotasDaTela } from './inscricoes-falsas';

/**
 * O dia a dia de Interessados (`docs/planos/interessados-crm-v3.md`, passos 4 a 7): "Para fazer agora", "Como foi?", perguntas
 * em destaque, primeiros passos e "Chamar de novo em". API simulada; só dados fictícios. Capturas com `E2E_CAPTURAS`.
 */

const HOJE = hojeEmBrasilia();
const ONTEM = somarDias(HOJE, -1);
const LARGURAS = [390, 1280];

const item = (n: number, extra: Partial<ItemParaFazer>): ItemParaFazer => ({
  inscricaoId: idDe(n), nome: `Pessoa Fictícia ${n}`, whatsapp: '(11) 98765-4321', situacao: 'EM_CONTATO', versao: 1,
  motivo: 'PARADA_SEM_RETORNO', acao: 'MARCAR_RETORNO', ultimaAtividadeEm: '2026-10-18T13:00:00Z', retornoId: null, retornoData: null,
  retornoDescricao: null, responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome, motivoEncerramento: null, chamarDeNovoEm: null, ...extra,
});
const FILA: ItemParaFazer[] = [
  item(1, { nome: 'Ana Pagou', situacao: 'EM_NEGOCIACAO', motivo: 'PAGOU_FALTA_APROVAR', acao: 'APROVAR' }),
  item(2, { nome: 'Bruno Atrasado', motivo: 'RETORNO_ATRASADO', acao: 'ABRIR_WHATSAPP', retornoId: 'r-2', retornoData: ONTEM, retornoDescricao: 'Mandar a proposta' }),
  item(3, { nome: 'Caio Novo', situacao: 'NOVA', motivo: 'NOVA_SEM_CONTATO', acao: 'ABRIR_WHATSAPP', responsavelId: null, responsavelNome: null }),
  item(4, { nome: 'Dora Hoje', motivo: 'RETORNO_HOJE', acao: 'ABRIR_WHATSAPP', retornoId: 'r-4', retornoData: HOJE, retornoDescricao: 'Ligar à tarde' }),
  item(5, { nome: 'Maximiliano Alexandre Fictício de Albuquerque Cavalcanti', situacao: 'DESISTIU', motivo: 'CHAMAR_DE_NOVO', acao: 'REABRIR_E_CHAMAR', motivoEncerramento: 'PRECO', chamarDeNovoEm: HOJE }),
  item(6, { nome: 'Edu Parado' }),
];
const PERGUNTAS: PerguntaDeDestaque[] = ['Já treinou antes?', 'Qual o melhor horário?', 'Tem alguma lesão?', 'Treina em casa?'].map((rotulo, i) => ({
  perguntaId: `p${i + 1}`, rotulo, tipo: 'SIM_NAO', opcoes: [{ valor: 'SIM', rotulo: 'Sim' }, { valor: 'NAO', rotulo: 'Não' }], noFormulario: true,
}));

const captura = async (page: Page, nome: string) => {
  if (!process.env.E2E_CAPTURAS) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` });
};

async function abrir(page: Page, largura: number, respostas: RespostasApi = {}, { caminho = '/treinador/interessados', permissoes = PERMISSOES_TREINADOR, tema = 'CLARO' }: { caminho?: string; permissoes?: string[]; tema?: string } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    ...rotasDaTela(),
    'GET /questionarios/opcoes': { corpo: [] },
    'GET /inscricoes/contagens': { corpo: contagensFalsas({ NOVA: 1 }) },
    'GET /inscricoes': { corpo: { itens: [resumoFalso(1)], total: 1 } },
    ...respostas,
  });
  await page.goto(caminho);
  await expect(page.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();
  return api;
}
type Api = Awaited<ReturnType<typeof abrir>>;
const semErros = async (page: Page, { naoTratadas, errosDaPagina }: Api) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
};
const bloco = (page: Page, nome: string) => page.getByRole('group', { name: nome });
async function abrirWhatsApp(page: Page, botao: string) {
  const [aba] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: botao }).click()]);
  await aba.waitForURL(/wa\.me\/5511987654321/);
  await aba.close();
}

test.beforeEach(({ context }) => context.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' })));

for (const largura of LARGURAS) {
  test.describe(`${largura}px`, () => {
    test('Para fazer agora: cinco na ordem da API, uma ação cada, "Ver todos" e Meus', async ({ page }) => {
      const api = await abrir(page, largura, {
        'GET /inscricoes/para-fazer': (p, route) => {
          const itens = p.busca.get('meus') === 'true' ? FILA.slice(0, 1) : FILA;
          return json(route, { itens: itens.slice(0, Number(p.busca.get('tamanho'))), total: itens.length });
        },
      });
      await expect(page.getByRole('heading', { name: 'Para fazer agora' })).toBeVisible();
      const acoes = page.getByRole('button', { name: /^(Aprovar|Abrir WhatsApp|Marcar retorno|Reabrir e chamar): / });
      await expect(acoes).toHaveText(['Aprovar', 'Abrir WhatsApp', 'Abrir WhatsApp', 'Abrir WhatsApp', 'Reabrir e chamar']);
      await expect(page.getByText('Ontem: Mandar a proposta')).toBeVisible();
      await expect(page.getByText('Tinha desistido: Preço')).toBeVisible();
      await captura(page, `fila-${largura}`);
      await page.getByRole('button', { name: 'Ver todos (6)' }).click();
      await expect(acoes).toHaveCount(6);
      await page.getByRole('button', { name: 'Mostrar menos' }).click();
      await expect(acoes).toHaveCount(5);
      await page.getByRole('radio', { name: 'Meus', exact: true }).click();
      await expect(acoes).toHaveText(['Aprovar']);
      // Só a fila mudou: a Lista e o endereço seguem os mesmos.
      expect(new URL(page.url()).search).toBe('');
      await semErros(page, api);
    });

    test('Para fazer agora: falha com Tentar de novo e, sem ninguém, "Tudo em dia"', async ({ page }) => {
      let falhar = true;
      const api = await abrir(page, largura, {
        'GET /inscricoes/para-fazer': (_p, route) => {
          const { status, corpo } = erroApi(500, 'Falha.');
          return falhar ? json(route, corpo, status) : json(route, { itens: [], total: 0 });
        },
      });
      await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
      await expect(page.getByText('Tudo em dia')).toHaveCount(0);
      falhar = false;
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(page.getByText('Tudo em dia')).toBeVisible();
      await captura(page, `fila-vazia-${largura}`);
      await semErros(page, api);
    });

    test('Como foi? "Não respondeu" que falha reenvia o mesmo pedido e remarca o retorno vencido', async ({ page }) => {
      const r = resumoFalso(2, { nome: 'Bruno Atrasado', situacao: 'EM_CONTATO' });
      const retorno = { id: 'r-2', descricao: 'Mandar a proposta', data: ONTEM, responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome, concluidoEm: null, concluidoPorNome: null, criadoEm: '2026-10-17T20:00:00Z', versao: 3 };
      let falhar = true;
      let atual = detalheFalso(r, { retornos: [retorno] });
      const api = await abrir(page, largura, {
        'GET /inscricoes/para-fazer': { corpo: { itens: [FILA[1]], total: 1 } },
        [`GET /inscricoes/${r.id}`]: (_p, route) => json(route, atual),
        [`POST /inscricoes/${r.id}/mensagens`]: { status: 204 },
        [`POST /inscricoes/${r.id}/contatos`]: (_p, route) => {
          if (falhar) { falhar = false; const e = erroApi(500, 'Falha.'); return json(route, e.corpo, e.status); }
          atual = { ...atual, tentativasSemResposta: 2 };
          return json(route, atual);
        },
        'PUT /inscricoes/retornos/r-2': (p, route) => {
          atual = { ...atual, retornos: [{ ...retorno, ...(p.corpo as object), versao: 4 }] };
          return json(route, atual);
        },
      });
      await abrirWhatsApp(page, 'Abrir WhatsApp: Bruno Atrasado');
      const pergunta = bloco(page, 'Como foi?');
      await expect(pergunta).toBeFocused();
      await expect(pergunta.getByRole('button')).toHaveText(['Respondeu', 'Não respondeu', 'Depois']);
      await captura(page, `como-foi-${largura}`);
      await pergunta.getByRole('button', { name: 'Não respondeu' }).click();
      await expect.poll(() => api.pedidos.filter((p) => p.caminho.endsWith('/contatos')).length).toBe(1);
      await expect(pergunta.getByRole('button', { name: 'Não respondeu' })).toBeEnabled();
      await captura(page, `como-foi-erro-${largura}`);
      await pergunta.getByRole('button', { name: 'Não respondeu' }).click();
      const remarcar = bloco(page, `Nova data para o retorno de ${dataParaTela(ONTEM)}`);
      await expect(remarcar).toBeVisible();
      await expect(page.getByText('2 tentativas sem resposta').first()).toBeVisible();
      await captura(page, `remarcar-${largura}`);
      const [um, dois] = api.pedidos.filter((p) => p.caminho.endsWith('/contatos')).map((p) => p.corpo as { pedidoId: string });
      expect(um).toMatchObject({ canal: 'WHATSAPP', resultado: 'NAO_RESPONDEU' });
      expect(dois).toEqual(um);
      await remarcar.getByRole('button', { name: '+ 3 dias' }).click();
      await expect(page.getByText(`Retorno marcado para ${dataParaTela(somarDias(HOJE, 3))}.`)).toBeVisible();
      await expect(remarcar).toHaveCount(0);
      expect(api.pedidos.find((p) => p.metodo === 'PUT')?.corpo).toMatchObject({ data: somarDias(HOJE, 3), descricao: 'Mandar a proposta', versao: 3 });
      await semErros(page, api);
    });

    test('Registrar contato: ligação sem abrir o WhatsApp; "Respondeu" numa nova oferece Em contato e não muda sozinho', async ({ page }) => {
      const r = resumoFalso(1);
      let atual = detalheFalso(r);
      const api = await abrir(page, largura, {
        [`GET /inscricoes/${r.id}`]: (_p, route) => json(route, atual),
        [`POST /inscricoes/${r.id}/contatos`]: (_p, route) => json(route, atual),
        [`PUT /inscricoes/${r.id}/etapa`]: (_p, route) => {
          atual = detalheFalso({ ...r, situacao: 'EM_CONTATO', versao: 2 });
          return json(route, atual);
        },
      });
      await page.getByRole('button', { name: 'Abrir inscrição de Pessoa Fictícia 1' }).click();
      await page.getByRole('button', { name: 'Registrar contato' }).click();
      const registro = bloco(page, 'Registrar contato');
      await expect(registro.getByRole('radio', { name: 'Ligação' })).toBeChecked();
      await registro.getByRole('button', { name: 'Respondeu', exact: true }).click();
      const oferta = bloco(page, 'Contato registrado. E agora?');
      await expect(oferta).toBeVisible();
      expect(api.pedidos.filter((p) => p.metodo !== 'GET' && p.caminho.startsWith('/inscricoes')).map((p) => p.corpo)).toEqual([{ pedidoId: expect.any(String), canal: 'LIGACAO', resultado: 'RESPONDEU' }]);
      await captura(page, `respondeu-${largura}`);
      await oferta.getByRole('button', { name: 'Passar para Em contato' }).click();
      await expect(page.getByText('Movido para Em contato.')).toBeVisible();
      await expect(oferta).toHaveCount(0);
      expect(api.pedidos.find((p) => p.metodo === 'PUT')?.corpo).toEqual({ situacao: 'EM_CONTATO', versao: 1 });
      await semErros(page, api);
    });

    test('Destaques: escolher até três, a falha não perde a escolha, e a resposta aparece e filtra', async ({ page }) => {
      let destaques: Destaques = { escolhidas: [], disponiveis: PERGUNTAS };
      let falhar = true;
      const resposta = { perguntaId: 'p1', pergunta: 'Já treinou antes?', valor: 'SIM', texto: 'Sim' };
      const api = await abrir(page, largura, {
        'GET /inscricoes/destaques': (_p, route) => json(route, destaques),
        'PUT /inscricoes/destaques': (p, route) => {
          if (falhar) { falhar = false; const e = erroApi(500, 'Falha.'); return json(route, e.corpo, e.status); }
          const { perguntaIds } = p.corpo as { perguntaIds: string[] };
          destaques = { ...destaques, escolhidas: perguntaIds.map((id) => PERGUNTAS.find((x) => x.perguntaId === id)!) };
          return json(route, destaques);
        },
        'GET /inscricoes': (_p, route) => json(route, { itens: [resumoFalso(1, { tentativasSemResposta: 1, destaques: destaques.escolhidas.length ? [resposta] : [] })], total: 1 }),
      });
      await page.getByRole('button', { name: 'Configurar', exact: true }).click();
      await page.getByRole('button', { name: 'Escolher perguntas' }).click();
      const folha = page.getByRole('dialog', { name: 'Perguntas em destaque' });
      await expect(folha.getByRole('button', { name: /^Salvar destaques/ })).toBeDisabled();
      for (const p of PERGUNTAS.slice(0, 3)) await folha.getByRole('checkbox', { name: p.rotulo! }).click();
      await expect(folha.getByText('Escolha até 3 (3 de 3)')).toBeVisible();
      await expect(folha.getByRole('checkbox', { name: 'Treina em casa?' })).toBeDisabled();
      await expect(folha.getByText('Desmarque outra para escolher esta.')).toBeVisible();
      await captura(page, `destaques-${largura}`);
      await folha.getByRole('button', { name: 'Salvar destaques' }).click();
      await expect(folha.getByRole('alert')).toBeVisible();
      await expect(folha.getByRole('checkbox', { name: 'Já treinou antes?' })).toBeChecked();
      await folha.getByRole('button', { name: 'Salvar destaques' }).click();
      await expect(page.getByText('Perguntas em destaque salvas.')).toBeVisible();
      await expect(folha).toHaveCount(0);
      expect(api.pedidos.filter((p) => p.metodo === 'PUT').at(-1)?.corpo).toEqual({ perguntaIds: ['p1', 'p2', 'p3'] });
      await page.getByRole('dialog', { name: 'Configurar o link de inscrição' }).getByRole('button', { name: 'Fechar' }).first().click();
      await expect(page.getByText('Sim · Já treinou antes?')).toBeVisible();
      await expect(page.getByText('1 tentativa sem resposta')).toBeVisible();

      // O filtro vale na Lista, nas contagens e no Kanban, e o chip diz a pergunta e a resposta.
      await page.goto('/treinador/interessados?destaque=p1:SIM');
      await expect(bloco(page, 'Filtros aplicados').getByText('Já treinou antes?: Sim')).toBeVisible();
      await captura(page, `destaques-lista-${largura}`);
      const comFiltro = (caminho: string) => api.pedidos.some((p) => p.caminho === caminho && p.busca.get('destaque') === 'p1:SIM');
      await expect.poll(() => comFiltro('/inscricoes') && comFiltro('/inscricoes/contagens')).toBe(true);
      await page.getByRole('tab', { name: 'Kanban' }).click();
      await expect(page.getByText('Sim · Já treinou antes?').first()).toBeVisible();
      await captura(page, `destaques-kanban-${largura}`);
      expect([...new Set(api.pedidos.filter((p) => p.caminho === '/inscricoes' && p.busca.get('situacao') === 'NOVA').map((p) => p.busca.get('destaque')))]).toEqual(['p1:SIM']);

      // Pelo painel: duas respostas da mesma pergunta, até o endereço e a API.
      await page.goto('/treinador/interessados');
      await page.getByRole('button', { name: /^Filtros/ }).click();
      const painel = page.getByRole('dialog', { name: 'Filtros de inscrições' });
      await painel.getByRole('button', { name: /^Já treinou antes\?/ }).click();
      for (const o of ['Sim', 'Não respondeu']) await page.getByRole('checkbox', { name: o, exact: true }).click();
      await captura(page, `destaques-filtro-${largura}`);
      await page.keyboard.press('Escape');
      await painel.getByRole('button', { name: /^(Aplicar|Ver|Mostrar)/ }).click();
      await expect(bloco(page, 'Filtros aplicados').getByText('Já treinou antes?: Sim, Não respondeu')).toBeVisible();
      const comOsDois = (caminho: string) => api.pedidos.some((p) => p.caminho === caminho && p.busca.getAll('destaque').join() === 'p1:SIM,p1:SEM_RESPOSTA');
      await expect.poll(() => comOsDois('/inscricoes') && comOsDois('/inscricoes/contagens')).toBe(true);
      await semErros(page, api);
    });

    test('Destaques: sem pergunta que sirva, a folha diz o que fazer; link antigo com pergunta fora não vai à API', async ({ page }) => {
      const api = await abrir(page, largura, {}, { caminho: '/treinador/interessados?destaque=antiga:SIM' });
      await expect(page.getByRole('button', { name: 'Abrir inscrição de Pessoa Fictícia 1' })).toBeVisible();
      expect(api.pedidos.some((p) => p.busca.has('destaque'))).toBe(false);
      await page.getByRole('button', { name: 'Configurar', exact: true }).click();
      await page.getByRole('button', { name: 'Escolher perguntas' }).click();
      await expect(page.getByText('Nenhuma pergunta para destacar')).toBeVisible();
      await semErros(page, api);
    });

    test('Aceitos: o próximo passo que falta, "Tudo pronto" e o filtro "Com passo pendente"', async ({ page }) => {
      const passos = (proximo: 'ANAMNESE_RESPONDIDA' | null): InscricaoResumo['primeirosPassos'] => ({ proximo, passos: [{ passo: 'ENTROU_NO_APP', feito: true }, { passo: 'ANAMNESE_RESPONDIDA', feito: !proximo }] });
      const falta = resumoFalso(1, { situacao: 'ACEITA', aceitaEm: '2026-10-13T12:00:00Z', primeirosPassos: passos('ANAMNESE_RESPONDIDA') });
      const pronta = resumoFalso(2, { situacao: 'ACEITA', aceitaEm: '2026-10-13T12:00:00Z', primeirosPassos: passos(null) });
      const semPermissao = resumoFalso(3, { situacao: 'ACEITA', aceitaEm: '2026-10-13T12:00:00Z' });
      const api = await abrir(page, largura, {
        'GET /inscricoes/contagens': { corpo: contagensFalsas({ ACEITA: 3 }) },
        'GET /inscricoes': (p, route) => json(route, p.busca.get('passoPendente') === 'true' ? { itens: [falta], total: 1 } : { itens: [falta, pronta, semPermissao], total: 3 }),
      }, { caminho: '/treinador/interessados?situacao=ACEITA' });
      await expect(page.getByText('Falta a anamnese')).toBeVisible();
      await expect(page.getByText('Tudo pronto')).toHaveCount(1);
      await page.getByText('Tudo pronto').scrollIntoViewIfNeeded();
      await captura(page, `passos-${largura}`);
      await page.getByRole('button', { name: /^Filtros/ }).click();
      await page.getByRole('checkbox', { name: 'Com passo pendente' }).click();
      await page.getByRole('dialog').getByRole('button', { name: /^(Aplicar|Ver|Mostrar)/ }).click();
      await expect(page).toHaveURL(/passoPendente=true/);
      await expect(page.getByText('Tudo pronto')).toHaveCount(0);
      await expect(bloco(page, 'Filtros aplicados').getByText('Com passo pendente')).toBeVisible();
      await semErros(page, api);
    });

    test('Chamar de novo em: só na desistência, dentro do prazo; no dia, "Reabrir e chamar" reabre e depois chama', async ({ page }) => {
      const r = resumoFalso(5, { nome: 'Fábio Desistente', situacao: 'EM_CONTATO' });
      let atual: InscricaoDetalhe = detalheFalso(r);
      const data = somarDias(HOJE, 30);
      const api = await abrir(page, largura, {
        'GET /inscricoes/para-fazer': (_p, route) => json(route, atual.situacao === 'DESISTIU'
          ? { itens: [{ ...FILA[4], nome: r.nome, chamarDeNovoEm: data }], total: 1 } : { itens: [], total: 0 }),
        'GET /inscricoes': { corpo: { itens: [r], total: 1 } },
        [`GET /inscricoes/${r.id}`]: (_p, route) => json(route, atual),
        [`POST /inscricoes/${r.id}/encerrar`]: (_p, route) => {
          atual = detalheFalso({ ...r, situacao: 'DESISTIU', versao: 2, chamarDeNovoEm: data }, { motivoEncerramento: 'PRECO', encerradaEm: '2026-10-29T13:00:00Z' });
          return json(route, atual);
        },
        [`POST /inscricoes/${r.id}/reabrir`]: (_p, route) => {
          atual = detalheFalso({ ...r, ciclo: 2, versao: 3 });
          return json(route, atual);
        },
        [`POST /inscricoes/${r.id}/mensagens`]: { status: 204 },
      });
      await page.getByRole('button', { name: 'Abrir inscrição de Fábio Desistente' }).click();
      await page.getByRole('button', { name: 'Encerrar', exact: true }).click();
      const quando = page.getByLabel('Chamar de novo em (opcional)');
      await page.getByRole('radio', { name: 'Recusada pela equipe', exact: true }).click();
      await expect(quando).toHaveCount(0);
      await page.getByRole('radio', { name: 'A pessoa desistiu', exact: true }).click();
      await page.getByRole('radio', { name: 'Preço', exact: true }).click();
      await quando.fill(dataParaTela(somarDias(HOJE, 180)));
      await expect(page.getByText(`Use uma data entre ${dataParaTela(somarDias(HOJE, 1))} e ${dataParaTela(somarDias(HOJE, 179))}.`)).toBeVisible();
      await expect(page.getByRole('button', { name: /^Registrar desistência/ })).toBeDisabled();
      await captura(page, `chamar-de-novo-${largura}`);
      await quando.fill(dataParaTela(data));
      await page.getByRole('button', { name: 'Registrar desistência' }).click();
      await expect(page.getByText('Desistência registrada.')).toBeVisible();
      expect(api.pedidos.find((p) => p.caminho.endsWith('/encerrar'))?.corpo).toMatchObject({ situacao: 'DESISTIU', motivo: 'PRECO', chamarDeNovoEm: data });
      await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).first().click();

      await page.getByRole('button', { name: 'Reabrir e chamar: Fábio Desistente' }).click();
      await expect(page.getByLabel('Por que reabrir')).toHaveValue(`Combinado chamar de novo em ${dataParaTela(data)}`);
      // Nada reabre sem o toque.
      expect(api.pedidos.some((p) => p.caminho.endsWith('/reabrir'))).toBe(false);
      await captura(page, `reabrir-${largura}`);
      await page.getByRole('button', { name: 'Reabrir', exact: true }).click();
      await expect(bloco(page, 'Atendimento reaberto')).toBeVisible();
      await captura(page, `reaberto-${largura}`);
      await abrirWhatsApp(page, 'Abrir WhatsApp e chamar Fábio');
      await expect(bloco(page, 'Como foi?')).toBeVisible();
      await semErros(page, api);
    });
  });
}

test('quem só lê: a fila abre a conversa ou a inscrição, sem perguntar nem gravar', async ({ page }) => {
  const api = await abrir(page, 1280, { 'GET /inscricoes/para-fazer': { corpo: { itens: [FILA[1], FILA[5]], total: 2 } } },
    { permissoes: PERMISSOES_TREINADOR.filter((p) => p !== 'INSCRICAO_ALTERAR') });
  await expect(page.getByRole('button', { name: 'Abrir Edu Parado' })).toBeVisible();
  await abrirWhatsApp(page, 'Abrir WhatsApp: Bruno Atrasado');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(api.pedidos.filter((p) => p.metodo !== 'GET' && p.caminho.startsWith('/inscricoes'))).toEqual([]);
  await semErros(page, api);
});

// Conferência visual (só com E2E_CAPTURAS): tema escuro.
for (const largura of process.env.E2E_CAPTURAS ? LARGURAS : []) {
  test(`captura escuro ${largura}px`, async ({ page }) => {
    await abrir(page, largura, { 'GET /inscricoes/para-fazer': { corpo: { itens: FILA.slice(0, 5), total: 6 } } }, { tema: 'ESCURO' });
    await expect(page.getByText('Ana Pagou')).toBeVisible();
    await captura(page, `fila-escuro-${largura}`);
  });
}
