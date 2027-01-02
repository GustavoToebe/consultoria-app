import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, type Locator, type Page, test } from '@playwright/test';

import type { AgendaPessoal, Compromisso, CompromissoRequest, OcorrenciaDeEvento, SituacaoCompromisso } from '../src/api/agendaTipos';
import type { AtualizacaoDaLista } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { abrirLinha, campoDeHora, JANELA_CRIAR } from './criarNaAgenda';
import { erroApi, json, PERMISSOES_TREINADOR, type PedidoFalso, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Uso rápido da Agenda (`docs/planos/agenda-uso-rapido-22-12.md`): criar pelo horário vazio (clique e arraste), arrastar e esticar
 * um item com "Avisar o aluno da mudança?" e "Desfazer", as ações do balão, a Lista contínua, a busca, os atalhos e a janela Criar.
 * Com `CAPTURAS_PASTA`, cada passo também grava a PNG. Relógio em segunda, 19/10/2026, 12:00. Só dados fictícios.
 */
const LARGURAS = [[1280, 800], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440]] as const;
const HOJE = '2026-10-19';
const PASTA = process.env.CAPTURAS_PASTA;
const id = (prefixo: string, n: number) => `${prefixo}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const instante = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`).toISOString();
const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));

const NOMES = ['Ana Fictícia', 'Bruno Exemplo', 'Carla Teste', 'Diego Modelo'];
const ALUNOS = NOMES.map((nome, i) => ({ id: id('a', i), nome, situacao: 'ATIVO' }));

function compromisso(n: number, data: string, hora: string, horaFim: string, quem: number, extra: Partial<Compromisso> & { situacao?: SituacaoCompromisso } = {}): Compromisso {
  const { situacao = 'AGENDADO', ...resto } = extra;
  return {
    id: id('c', n), responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome, cancelado: situacao === 'CANCELADO',
    participantes: [{ id: id('a', quem), nome: NOMES[quem], situacao }], serieId: null, tipo: 'CONSULTA', ocorrenciaDaSerie: null, totalDaSerie: null,
    inicio: instante(data, hora), fim: instante(data, horaFim), data, hora, horaFim, duracaoMinutos: minutos(horaFim) - minutos(hora), local: null, observacao: null, versao: 0,
    lembretesMinutos: [], ...resto,
  };
}
const COMPROMISSOS = () => [
  compromisso(1, HOJE, '09:00', '10:00', 0, { local: 'Sala 2' }),
  compromisso(2, '2026-10-20', '14:00', '15:00', 1),
  compromisso(3, '2026-10-22', '10:00', '11:00', 2, { situacao: 'CANCELADO' }),
  compromisso(4, '2026-10-23', '16:00', '17:00', 3, { serieId: id('f', 1), ocorrenciaDaSerie: 2, totalDaSerie: 6, tipo: 'RETORNO' }),
  compromisso(5, '2026-11-18', '08:00', '09:00', 0),
];
const AGENDAS: AgendaPessoal[] = [{ id: id('b', 1), nome: 'Pessoal', cor: 'TURQUESA', versao: 0 }];
const EVENTOS: OcorrenciaDeEvento[] = [{
  eventoId: id('e', 1), agendaId: AGENDAS[0].id, dataOriginal: '2026-10-21', data: '2026-10-21', hora: '11:00', horaFim: '12:00', diaInteiro: false, titulo: 'Reunião fictícia',
  local: 'Online', descricao: null, recorrente: false, lembretesMinutos: [], inicio: instante('2026-10-21', '11:00'), fim: instante('2026-10-21', '12:00'),
}];
const ATUALIZACAO: AtualizacaoDaLista = {
  id: id('d', 1), pastaId: id('f', 9), alunoId: id('a', 1), nomeAluno: NOMES[1], dataAtualizacao: '2026-10-20', fase: 'ABERTA', diasParaData: 1, diasDeAtraso: 0, atrasoAte: null,
};

interface Opcoes { compromissos?: Compromisso[]; eventos?: OcorrenciaDeEvento[]; atualizacoes?: AtualizacaoDaLista[]; rotas?: RespostasApi }

/** O horário que o pedido grava, como a API devolve. */
function horarioDo(corpo: unknown): Partial<Compromisso> {
  const r = corpo as CompromissoRequest;
  const inicio = instante(r.data, r.hora.slice(0, 5));
  const fim = new Date(Date.parse(inicio) + r.duracaoMinutos * 60_000);
  return {
    data: r.data, hora: r.hora.slice(0, 5), horaFim: new Date(fim.getTime() - 3 * 3600_000).toISOString().slice(11, 16), inicio, fim: fim.toISOString(),
    duracaoMinutos: r.duracaoMinutos, ...(r.tipo ? { tipo: r.tipo } : {}),
  };
}

/** A API com estado: marcar, mudar e excluir valem na leitura seguinte. */
async function abrir(page: Page, caminho: string, largura: number, altura: number, o: Opcoes = {}) {
  const lista = o.compromissos ?? COMPROMISSOS();
  const eventos = o.eventos ?? EVENTOS;
  const entre = (p: PedidoFalso, data: string) => data >= (p.busca.get('de') ?? '') && data <= (p.busca.get('ate') ?? '');
  const acha = (p: PedidoFalso, ...textos: (string | null | undefined)[]) => {
    const busca = p.busca.get('busca')?.toLowerCase();
    return !busca || textos.some((t) => t?.toLowerCase().includes(busca));
  };
  const doCaminho = (p: PedidoFalso) => lista.findIndex((c) => c.id === p.caminho.split('/')[3]);
  await page.setViewportSize({ width: largura, height: altura });
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR', 'ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 1, alunosAtivos: 4, alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [] } },
    'GET /alunos': { corpo: { itens: ALUNOS, total: ALUNOS.length } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /atualizacoes': { corpo: o.atualizacoes ?? [ATUALIZACAO] },
    'GET /agenda/agendas': { corpo: AGENDAS },
    'GET /agenda/compromissos': (p, route) => json(route, lista.filter((c) => entre(p, c.data) && acha(p, c.local, ...c.participantes.map((x) => x.nome)))),
    'GET /agenda/eventos': (p, route) => json(route, eventos.filter((e) => entre(p, e.data) && acha(p, e.titulo, e.local))),
    'GET /agenda/resumo': { corpo: { dias: [] } },
    'GET /agenda/compromissos/alunos-ocupados': { corpo: [] },
    'GET /agenda/compromissos/{id}/historico': { corpo: { eventos: [] } },
    'POST /agenda/eventos/cruzamentos': { corpo: { quantidade: 0, datas: [], incompleto: false } },
    'POST /agenda/compromissos': (p, route) => {
      const quem = ALUNOS.findIndex((a) => a.id === (p.corpo as CompromissoRequest).alunoIds[0]);
      const novo = { ...compromisso(90 + lista.length, HOJE, '09:00', '10:00', quem), ...horarioDo(p.corpo) };
      lista.push(novo);
      return json(route, novo, 201);
    },
    'PUT /agenda/compromissos/{id}': (p, route) => {
      const i = doCaminho(p);
      lista[i] = { ...lista[i], ...horarioDo(p.corpo), versao: lista[i].versao + 1 };
      return json(route, lista[i]);
    },
    'DELETE /agenda/compromissos/{id}': (p, route) => {
      lista.splice(doCaminho(p), 1);
      return route.fulfill({ status: 204 });
    },
    ...o.rotas,
  });
  await page.goto(caminho);
  await expect(page.getByRole('radiogroup', { name: 'Visão do calendário' })).toBeVisible();
  return { ...api, enviados: (metodo: string) => api.pedidos.filter((p) => p.metodo === metodo && /^\/agenda\/(compromissos|eventos)/.test(p.caminho) && !p.caminho.endsWith('/cruzamentos')) };
}
const foto = async (page: Page, nome: string) => {
  if (!PASTA) return;
  mkdirSync(PASTA, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(PASTA, `${nome}.png`) });
};
const caixa = async (l: Locator) => (await caixaParada(l))!;
const semRolagemLateral = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
async function dentroDaJanela(page: Page, balao: Locator) {
  await expect(balao).toBeVisible();
  await expect.poll(async () => {
    const c = await caixa(balao);
    const { width, height } = page.viewportSize()!;
    return c.x >= 0 && c.y >= 0 && c.x + c.width <= width && c.y + c.height <= height;
  }).toBe(true);
}
/** O ponto de um dia e hora na grade (6h às 22h, 48 px por hora), com a hora no meio da janela dela. */
async function ponto(page: Page, data: string, hora: string) {
  const coluna = page.locator(`[data-coluna="${data}"]`);
  await expect(coluna).toBeVisible();
  const topo = (minutos(hora) / 60 - 6) * 48;
  await coluna.evaluate((e, y) => {
    let pai = e.parentElement!;
    while (!/auto|scroll/.test(getComputedStyle(pai).overflowY)) pai = pai.parentElement!;
    pai.scrollTop = y - pai.clientHeight / 2;
  }, topo);
  const c = await caixa(coluna);
  return { x: c.x + c.width / 2, y: c.y + topo };
}
/** Desce, anda e deixa o botão apertado: quem chama confere a marca e solta. */
async function arrastar(page: Page, de: { x: number; y: number }, para: { x: number; y: number }) {
  await page.mouse.move(de.x, de.y);
  await page.mouse.down();
  await page.mouse.move((de.x + para.x) / 2, (de.y + para.y) / 2, { steps: 4 });
  await page.mouse.move(para.x, para.y, { steps: 4 });
}
async function escolherAluno(page: Page, onde: Locator, nome: string) {
  await onde.getByRole('button', { name: /^Aluno: Adicionar/ }).click();
  const lista = page.getByRole('dialog', { name: 'Adicionar aluno', exact: true });
  await lista.getByRole('radio', { name: nome, exact: true }).click();
  await expect(lista).toBeHidden();
}
const noDia = (page: Page, data: string, nome: RegExp) => page.locator(`[data-coluna="${data}"]`).getByRole('button', { name: nome });
const DE_AVISAR = { name: 'Avisar o aluno da mudança?' };

for (const [largura, altura] of LARGURAS) {
  test.describe(`${largura}px`, () => {
    test('clicar num horário vazio abre a criação rápida; "Salvar" diz o que falta e "Mais opções" leva tudo', async ({ page }) => {
      const { enviados } = await abrir(page, '/treinador/agenda', largura, altura);
      const p = await ponto(page, '2026-10-21', '14:00');
      await page.mouse.click(p.x, p.y + 10);
      const rapida = page.getByTestId('criacao-rapida');
      await dentroDaJanela(page, rapida);
      await expect(rapida.getByRole('heading', { name: 'Novo compromisso', exact: true })).toBeVisible();
      await abrirLinha(rapida, 'Horário');
      await expect(rapida.getByLabel('Data', { exact: true })).toHaveValue('21/10/2026');
      await expect(campoDeHora(rapida, 'Início')).toHaveValue('14:00');
      await expect(campoDeHora(rapida, 'Fim')).toHaveValue('15:00');
      await expect(rapida.getByRole('button', { name: 'Salvar', exact: true })).toBeDisabled();
      await expect(rapida.getByText('Falta escolher o aluno')).toBeVisible();
      // A marca fica na grade, ao lado do cartão (nunca embaixo dele).
      const marca = await caixa(page.getByTestId('horario-marcado'));
      const cartao = await caixa(rapida);
      expect(cartao.x >= marca.x + marca.width - 1 || cartao.x + cartao.width <= marca.x + 1 || cartao.y >= marca.y + marca.height - 1 || cartao.y + cartao.height <= marca.y + 1).toBe(true);
      await foto(page, `${largura}-criacao-rapida`);

      await escolherAluno(page, rapida, 'Carla Teste');
      await rapida.getByRole('radio', { name: 'Avaliação', exact: true }).click();
      await rapida.getByRole('button', { name: 'Mais opções' }).click();
      const criar = page.getByRole('dialog', { name: 'Compromisso com aluno', exact: true });
      await expect(criar.getByText('Carla Teste').first()).toBeVisible();
      await expect(criar.getByRole('radio', { name: 'Avaliação', exact: true })).toBeChecked();
      await expect(criar.getByLabel('Data', { exact: true })).toHaveValue('21/10/2026');
      await expect(campoDeHora(criar, 'Início')).toHaveValue('14:00');
      await dentroDaJanela(page, criar);
      await foto(page, `${largura}-mais-opcoes`);
      await criar.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(criar).toBeHidden();
      expect(enviados('POST').at(-1)?.corpo).toMatchObject({ alunoIds: [id('a', 2)], data: '2026-10-21', hora: '14:00', tipo: 'AVALIACAO', duracaoMinutos: 60 });
      await expect(noDia(page, '2026-10-21', /Carla Teste/)).toBeVisible();
      await semRolagemLateral(page);
    });

    test('arrastar na grade define início e fim, e salva ali mesmo', async ({ page }) => {
      const { enviados } = await abrir(page, '/treinador/agenda', largura, altura);
      const de = await ponto(page, '2026-10-21', '14:00');
      await arrastar(page, { x: de.x, y: de.y + 2 }, { x: de.x, y: de.y + 71 });
      await expect(page.getByTestId('horario-marcado')).toHaveText('14:00 – 15:30');
      await page.mouse.up();
      const rapida = page.getByTestId('criacao-rapida');
      await dentroDaJanela(page, rapida);
      await expect(rapida.getByRole('button', { name: /^Horário: Quarta, 21 de outubro · 14:00 – 15:30/ })).toBeVisible();
      await escolherAluno(page, rapida, 'Ana Fictícia');
      await rapida.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(rapida).toBeHidden();
      await expect(page.getByTestId('horario-marcado')).toHaveCount(0);
      expect(enviados('POST').at(-1)?.corpo).toMatchObject({ alunoIds: [id('a', 0)], hora: '14:00', duracaoMinutos: 90 });
    });

    test('arrastar um compromisso pergunta "Avisar o aluno da mudança?", grava e desfaz', async ({ page }) => {
      const { enviados } = await abrir(page, '/treinador/agenda', largura, altura);
      const de = await ponto(page, '2026-10-20', '14:00');
      const para = await ponto(page, '2026-10-22', '14:00');
      await arrastar(page, { x: de.x, y: de.y + 12 }, { x: para.x, y: para.y + 12 + 48 });
      await expect(page.getByTestId('horario-marcado')).toHaveText(/^15:00 – 16:00/);
      await foto(page, `${largura}-arrastando`);
      await page.mouse.up();
      const pergunta = page.getByRole('alertdialog', DE_AVISAR);
      await dentroDaJanela(page, pergunta);
      await expect(pergunta.getByText('Bruno Exemplo: de amanhã, 20/10, 14:00 – 15:00 para quinta-feira, 22/10, 15:00 – 16:00.')).toBeVisible();
      expect(enviados('PUT')).toHaveLength(0);
      await foto(page, `${largura}-avisar`);
      await pergunta.getByRole('button', { name: 'Avisar', exact: true }).click();
      await expect(pergunta).toBeHidden();
      expect(enviados('PUT')[0]?.corpo).toMatchObject({ avisarAluno: true, data: '2026-10-22', hora: '15:00', duracaoMinutos: 60 });
      await expect(noDia(page, '2026-10-22', /Bruno Exemplo/)).toBeVisible();
      await foto(page, `${largura}-desfazer`);
      await page.getByRole('button', { name: 'Desfazer' }).click();
      await expect(noDia(page, '2026-10-20', /Bruno Exemplo/)).toBeVisible();
      expect(enviados('PUT')).toHaveLength(2);
      expect(enviados('PUT')[1]?.corpo).toMatchObject({ avisarAluno: true, data: '2026-10-20', hora: '14:00', versao: 1 });
    });
  });
}

test('puxar a borda muda a duração; o clique sem arrastar abre o balão e o Esc desiste do arraste', async ({ page }) => {
  const { enviados } = await abrir(page, '/treinador/agenda', 1366, 768);
  const de = await ponto(page, '2026-10-20', '14:00');
  await arrastar(page, { x: de.x, y: de.y + 45 }, { x: de.x, y: de.y + 70 });
  await expect(page.getByTestId('horario-marcado')).toHaveText(/^14:00 – 15:30/);
  // Arrastar não seleciona texto: a seleção viraria arraste nativo no próximo toque e o `pointercancel` o perderia.
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('horario-marcado')).toHaveCount(0);
  await page.mouse.up();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await arrastar(page, { x: de.x, y: de.y + 45 }, { x: de.x, y: de.y + 70 });
  await page.mouse.up();
  await page.getByRole('alertdialog', DE_AVISAR).getByRole('button', { name: 'Não avisar' }).click();
  await expect.poll(() => enviados('PUT').length).toBe(1);
  expect(enviados('PUT')[0]?.corpo).toMatchObject({ avisarAluno: false, duracaoMinutos: 90 });
  await expect(page.getByRole('alertdialog')).toHaveCount(0);

  await page.mouse.click(de.x, de.y + 12);
  await expect(page.getByRole('dialog', { name: 'Resumo do compromisso' })).toBeVisible();
});

test('a atualização não se arrasta; o evento avulso muda direto e a falha devolve o horário de antes', async ({ page }) => {
  const { enviados } = await abrir(page, '/treinador/agenda', 1366, 768, { rotas: {
    'GET /agenda/eventos/{id}': { corpo: {
      id: EVENTOS[0].eventoId, agendaId: AGENDAS[0].id, titulo: 'Reunião fictícia', local: 'Online', descricao: null, data: '2026-10-21', diaInteiro: false, hora: '11:00',
      duracaoMinutos: 60, repeticao: null, versao: 2, ocorrencia: EVENTOS[0], lembretesMinutos: [],
    } },
    'PUT /agenda/eventos/{id}': erroApi(500, 'Falha fictícia'),
  } });
  const alvo = await ponto(page, '2026-10-21', '15:00');
  const atualizacao = await caixa(page.getByRole('button', { name: /^Abrir atualização de Bruno Exemplo/ }));
  await arrastar(page, { x: atualizacao.x + 20, y: atualizacao.y + 10 }, alvo);
  await expect(page.getByTestId('horario-marcado')).toHaveCount(0);
  await page.mouse.up();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);

  const de = await ponto(page, '2026-10-21', '11:00');
  await arrastar(page, { x: de.x, y: de.y + 12 }, { x: de.x, y: de.y + 60 });
  await page.mouse.up();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect.poll(() => enviados('PUT').length).toBe(1);
  expect(enviados('PUT')[0]?.corpo).toMatchObject({ hora: '12:00', duracaoMinutos: 60 });
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(noDia(page, '2026-10-21', /Reunião fictícia.*11:00/)).toBeVisible();
  await foto(page, '1366-arraste-falhou');
});

test('série: só a hora oferece "Este e os próximos"; mudar o dia vale só para este', async ({ page }) => {
  const { enviados } = await abrir(page, '/treinador/agenda', 1366, 768);
  const de = await ponto(page, '2026-10-23', '16:00');
  await arrastar(page, { x: de.x, y: de.y + 12 }, { x: de.x, y: de.y + 60 });
  await page.mouse.up();
  const pergunta = page.getByRole('alertdialog', DE_AVISAR);
  const mudar = pergunta.getByRole('radiogroup', { name: 'Mudar' });
  await expect(mudar.getByRole('radio')).toHaveText(['Só este', 'Este e os próximos', 'Todos']);
  await mudar.getByRole('radio', { name: 'Este e os próximos' }).click();
  await foto(page, '1366-serie');
  await pergunta.getByRole('button', { name: 'Avisar', exact: true }).click();
  await expect.poll(() => enviados('PUT').at(-1)?.busca.get('escopo')).toBe('SEGUINTES');
  await expect(pergunta).toBeHidden();

  const agora = await ponto(page, '2026-10-23', '17:00');
  const outro = await ponto(page, '2026-10-22', '17:00');
  await arrastar(page, { x: agora.x, y: agora.y + 12 }, { x: outro.x, y: agora.y + 12 });
  await page.mouse.up();
  await expect(pergunta.getByText('Só este muda de dia; os outros da série ficam como estão.')).toBeVisible();
  await expect(mudar).toHaveCount(0);
  await pergunta.getByRole('button', { name: 'Cancelar' }).click();
  await expect(noDia(page, '2026-10-23', /Diego Modelo/)).toBeVisible();
});

test('conflito: o aviso aparece antes, e o que só a API vê deixa salvar mesmo assim', async ({ page }) => {
  let recusas = 0;
  const { enviados } = await abrir(page, '/treinador/agenda', 1366, 768, { rotas: {
    'POST /agenda/compromissos': (p, route) => {
      if (!(p.corpo as CompromissoRequest).aceitarConflito) {
        recusas += 1;
        return json(route, { status: 409, message: 'Ocupado.', codigo: 'HORARIO_OCUPADO', fieldErrors: [{ field: 'datasEmConflito', message: '2026-10-21' }] }, 409);
      }
      return json(route, compromisso(80, '2026-10-21', '14:00', '15:00', 0), 201);
    },
  } });
  // Uma hora a partir das 13:30 passa por cima do Bruno (terça, 14:00): com o aluno escolhido o aviso aparece, e o salvar vai de uma vez.
  const vazio = await ponto(page, '2026-10-20', '13:00');
  await page.mouse.click(vazio.x, vazio.y + 30);
  const rapida = page.getByTestId('criacao-rapida');
  await escolherAluno(page, rapida, 'Ana Fictícia');
  await expect(rapida.getByText(/já tem um compromisso/)).toBeVisible();
  await dentroDaJanela(page, rapida);
  await foto(page, '1366-conflito');
  await rapida.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(rapida).toBeHidden();
  expect(recusas).toBe(0);

  const livre = await ponto(page, '2026-10-21', '15:00');
  await page.mouse.click(livre.x, livre.y + 10);
  await escolherAluno(page, rapida, 'Ana Fictícia');
  await rapida.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(rapida.getByRole('button', { name: 'Salvar mesmo assim' })).toBeVisible();
  await foto(page, '1366-salvar-mesmo-assim');
  await rapida.getByRole('button', { name: 'Salvar mesmo assim' }).click();
  await expect(rapida).toBeHidden();
  expect(recusas).toBe(1);
  expect(enviados('POST').at(-1)?.corpo).toMatchObject({ aceitarConflito: true });
});

test('sair da criação rápida com algo preenchido pergunta "Sair sem salvar?"', async ({ page }) => {
  await abrir(page, '/treinador/agenda', 1366, 768);
  const p = await ponto(page, '2026-10-21', '14:00');
  await page.mouse.click(p.x, p.y + 10);
  const rapida = page.getByTestId('criacao-rapida');
  await rapida.getByRole('radio', { name: 'Evento pessoal' }).click();
  await expect(rapida.getByText(/^Falta .*título/)).toBeVisible();
  await rapida.getByRole('textbox', { name: 'Título' }).fill('Curso fictício');
  await page.keyboard.press('Escape');
  const sair = page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
  await expect(sair).toBeVisible();
  await foto(page, '1366-sair-sem-salvar');
  await sair.getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(rapida).toBeHidden();
});

test('balão: a atualização abre ali, com a ficha; duplicar abre o Criar preenchido; excluir só no cancelado', async ({ page }) => {
  const { enviados } = await abrir(page, '/treinador/agenda', 1366, 768);
  const balao = page.getByTestId('balao-do-item');
  await page.getByRole('button', { name: /^Abrir atualização de Bruno Exemplo/ }).click();
  await dentroDaJanela(page, balao);
  await expect(balao.getByRole('button', { name: 'Abrir ficha' })).toBeVisible();
  await expect(balao.getByText(/A data é o prazo do aluno/)).toBeVisible();
  await expect(balao.getByRole('button', { name: 'Abrir atualização' })).toBeVisible();
  await foto(page, '1366-balao-atualizacao');
  await page.keyboard.press('Escape');

  await noDia(page, HOJE, /Ana Fictícia/).click();
  await dentroDaJanela(page, balao);
  await expect(balao.getByRole('button', { name: 'Cancelar compromisso' })).toBeVisible();
  await expect(balao.getByRole('button', { name: 'Excluir compromisso' })).toHaveCount(0);
  await expect(balao.getByRole('radio', { name: 'Realizado' })).toBeVisible();
  await foto(page, '1366-balao-compromisso');
  await balao.getByRole('button', { name: 'Duplicar' }).click();
  // Duplicar abre direto a janela grande, com tudo à vista.
  const criar = page.getByRole('dialog', { name: 'Compromisso com aluno', exact: true });
  await expect(criar.getByText('Ana Fictícia').first()).toBeVisible();
  await expect(criar.getByLabel('Local (opcional)')).toHaveValue('Sala 2');
  await foto(page, '1366-duplicar');
  await criar.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(criar).toBeHidden();

  await noDia(page, '2026-10-22', /Carla Teste/).click();
  await balao.getByRole('button', { name: 'Excluir compromisso' }).click();
  await foto(page, '1366-excluir');
  await balao.getByRole('button', { name: /^Excluir/ }).last().click();
  await expect.poll(() => enviados('DELETE').at(-1)?.busca.get('escopo')).toBe('ESTA');
  await expect(noDia(page, '2026-10-22', /Carla Teste/)).toHaveCount(0);
});

test('excluir recusado (409): o balão diz o motivo que a API mandou', async ({ page }) => {
  const motivo = 'O aluno ainda não viu o aviso do cancelamento (mensagem fictícia).';
  await abrir(page, '/treinador/agenda', 1366, 768, { rotas: {
    'DELETE /agenda/compromissos/{id}': (_p, route) => json(route, erroApi(409, motivo).corpo, 409),
  } });
  const balao = page.getByTestId('balao-do-item');
  await noDia(page, '2026-10-22', /Carla Teste/).click();
  await balao.getByRole('button', { name: 'Excluir compromisso' }).click();
  await balao.getByRole('button', { name: /^Excluir/ }).last().click();
  await expect(balao.getByText(motivo)).toBeVisible();
  await foto(page, '1366-excluir-recusado');
});

test('busca: acha por nome, título e local; sem resultado e com falha, diz', async ({ page }) => {
  let falha = false;
  const { pedidos } = await abrir(page, '/treinador/agenda', 1366, 768, { rotas: {
    'GET /agenda/eventos': (p, route) => {
      const busca = p.busca.get('busca')?.toLowerCase();
      return falha ? json(route, erroApi(500, 'Falha fictícia').corpo, 500) : json(route, busca && !'reunião fictícia online'.includes(busca) ? [] : EVENTOS);
    },
  } });
  const campo = page.getByRole('textbox', { name: 'Buscar na agenda' });
  await campo.fill('ana');
  const achados = page.getByTestId('resultado-da-busca');
  await expect(achados.getByText(/^2 itens com “ana”/)).toBeVisible();
  await expect(achados.getByRole('button', { name: /Ana Fictícia/ })).toHaveCount(2);
  await foto(page, '1366-busca');
  expect(page.url()).not.toContain('ana');
  await achados.getByRole('button', { name: /Ana Fictícia/ }).first().click();
  await dentroDaJanela(page, page.getByTestId('balao-do-item'));
  await page.keyboard.press('Escape');
  await campo.fill('zzz');
  await expect(achados.getByText(/^Nada com “zzz”/)).toBeVisible();
  await foto(page, '1366-busca-vazia');
  falha = true;
  await campo.fill('qualquer');
  await expect(page.getByText(/Não deu para buscar/)).toBeVisible();
  falha = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(achados.getByText(/^Nada com “qualquer”/)).toBeVisible();
  await page.getByRole('button', { name: 'Limpar a busca' }).click();
  await expect(page.locator(`[data-coluna="${HOJE}"]`)).toBeVisible();
  expect(pedidos.some((p) => p.busca.get('busca') === 'ana')).toBe(true);
});

test('atalhos: D, S, M, A, L, T, setas, C e "?"; nada enquanto se digita', async ({ page }) => {
  await abrir(page, '/treinador/agenda', 1366, 768);
  const visao = (nome: string) => page.getByRole('radio', { name: nome, exact: true });
  const tecla = (t: string) => page.keyboard.press(t);
  await expect(page.locator(`[data-coluna="${HOJE}"]`)).toBeVisible();
  for (const [t, nome] of [['d', 'Dia'], ['m', 'Mês'], ['a', 'Ano'], ['l', 'Lista'], ['S', 'Semana']] as const) {
    await tecla(t);
    await expect(visao(nome)).toBeChecked();
  }
  await tecla('ArrowRight');
  await expect(page).toHaveURL(/data=2026-10-26/);
  await tecla('ArrowLeft');
  await expect(page).not.toHaveURL(/data=/);
  await tecla('ArrowLeft');
  await expect(page).toHaveURL(/data=2026-10-12/);
  await tecla('t');
  await expect(page).not.toHaveURL(/data=/);
  await tecla('?');
  const lista = page.getByRole('dialog', { name: 'Atalhos da Agenda' });
  await expect(lista.getByRole('listitem')).toHaveCount(9);
  await foto(page, '1366-atalhos');
  await tecla('d');
  await expect(visao('Semana')).toBeChecked();
  await tecla('Escape');
  await expect(lista).toBeHidden();
  await page.getByRole('textbox', { name: 'Buscar na agenda' }).focus();
  await page.keyboard.type('dma?');
  await expect(visao('Semana')).toBeChecked();
  await expect(lista).toBeHidden();
  await page.getByRole('button', { name: 'Limpar a busca' }).click();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await tecla('c');
  await expect(page.getByRole('dialog', { name: 'Novo compromisso', exact: true })).toBeVisible();
});

test('janela Criar às 22:57: o próximo horário livre do expediente; passando da meia-noite, diz', async ({ page }) => {
  await abrir(page, '/treinador/agenda', 1366, 768, { compromissos: [compromisso(1, '2026-10-20', '06:00', '07:00', 0)] });
  await expect(noDia(page, '2026-10-20', /Ana Fictícia/)).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-10-19T22:57:00-03:00'));
  await page.keyboard.press('c');
  const criar = page.getByRole('dialog', { name: JANELA_CRIAR });
  await abrirLinha(criar, 'Horário');
  await expect(criar.getByLabel('Data', { exact: true })).toHaveValue('20/10/2026');
  await expect(campoDeHora(criar, 'Início')).toHaveValue('07:00');
  await expect(criar.getByText('Falta escolher o aluno')).toBeVisible();
  // O compromisso com aluno não passa da meia-noite (regra da API): o erro diz. O evento passa, e a tela avisa.
  await campoDeHora(criar, 'Início').fill('23:30');
  await page.keyboard.press('Tab');
  await expect(criar.getByText('Fim: O compromisso precisa terminar no mesmo dia')).toBeVisible();
  await criar.getByRole('radio', { name: 'Evento pessoal' }).click();
  await campoDeHora(criar, 'Início').fill('23:30');
  await page.keyboard.press('Tab');
  await expect(criar.getByText(/termina no dia seguinte/)).toBeVisible();
  await foto(page, '1366-criar-meia-noite');
});

test('Lista no PC: contínua, por dia, e o vazio diz até onde olhou', async ({ page }) => {
  await abrir(page, '/treinador/agenda?visao=lista', 1920, 1080);
  const lista = page.getByTestId('lista-continua');
  await expect(lista.getByText('Hoje, 19/10')).toBeVisible();
  await foto(page, '1920-lista');
  // Rolar até o fim traz o mês seguinte sozinho; o que vem vazio para a rolagem e oferece o botão.
  await lista.getByRole('button', { name: 'Carregar mais' }).scrollIntoViewIfNeeded();
  await expect(lista.getByRole('button', { name: /Ana Fictícia/ })).toHaveCount(2);
  await lista.getByRole('button', { name: 'Carregar mais' }).scrollIntoViewIfNeeded();
  await lista.getByRole('button', { name: 'Ver mais adiante' }).click();
  await expect(lista.getByRole('button', { name: 'Ver mais adiante' })).toBeVisible();
});

test('celular: abre na Lista, busca, balão em folha com alvos de 44 px e o Criar inteiro', async ({ page }) => {
  await abrir(page, '/treinador/agenda', 390, 844);
  await expect(page.getByRole('radio', { name: 'Lista', exact: true })).toBeChecked();
  const lista = page.getByTestId('lista-continua');
  await expect(lista.getByText('Hoje, 19/10')).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, '390-lista');
  await lista.getByRole('button', { name: /^Abrir compromisso de Ana Fictícia/ }).first().click();
  const folha = page.getByRole('dialog', { name: 'Resumo do compromisso' });
  await expect(folha.getByRole('button', { name: 'Duplicar' })).toBeVisible();
  for (const b of await folha.getByRole('button').or(folha.getByRole('link')).all()) expect((await caixa(b)).height).toBeGreaterThanOrEqual(44);
  await foto(page, '390-balao');
  await folha.getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('textbox', { name: 'Buscar na agenda' }).fill('online');
  await expect(page.getByTestId('resultado-da-busca').getByRole('button', { name: /Reunião fictícia/ })).toBeVisible();
  await foto(page, '390-busca');
  await page.getByRole('button', { name: 'Limpar a busca' }).click();
  await page.getByRole('button', { name: 'Criar', exact: true }).click();
  await page.getByRole('menuitem', { name: /Compromisso com aluno/ }).click();
  const criar = page.getByRole('dialog', { name: 'Criar', exact: true });
  await expect(criar.getByText('Falta escolher o aluno')).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, '390-criar');
});

test('celular sem nada marcado: hoje aparece como vazio e dá para olhar adiante', async ({ page }) => {
  await abrir(page, '/treinador/agenda', 390, 844, { compromissos: [], eventos: [], atualizacoes: [] });
  await expect(page.getByTestId('lista-continua').getByText('Nada marcado', { exact: true })).toBeVisible();
  await foto(page, '390-lista-vazia');
});

test('capturas no tema escuro', async ({ page }) => {
  test.skip(!PASTA, 'só com CAPTURAS_PASTA');
  await page.addInitScript((quem) => localStorage.setItem(`treinos:${quem}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), TREINADOR.id);
  await abrir(page, '/treinador/agenda', 1366, 768);
  const p = await ponto(page, '2026-10-21', '14:00');
  await page.mouse.click(p.x, p.y + 10);
  await expect(page.getByTestId('criacao-rapida')).toBeVisible();
  await foto(page, '1366-criacao-rapida-escuro');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Abrir atualização de Bruno Exemplo/ }).click();
  await foto(page, '1366-balao-escuro');
  await page.keyboard.press('Escape');
  await page.keyboard.press('l');
  await foto(page, '1366-lista-escuro');
  await page.setViewportSize({ width: 390, height: 844 });
  await foto(page, '390-lista-escuro');
});
