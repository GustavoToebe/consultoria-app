import { expect, test, type Page } from '@playwright/test';

import type { AgendaPessoal, Compromisso, EventoDetalhe, OcorrenciaDeEvento } from '../src/api/agendaTipos';
import type { AlunoResumo } from '../src/api/tipos';
import type { EventoDoHistorico } from '../src/dominio/agendaItem';
import { json, PERMISSOES_TREINADOR, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { caixaParada } from './layoutEstavel';

/**
 * Bloco, balão e detalhes da Agenda (30/11, plano `docs/planos/agenda-lista-e-editor-unificado-30-11.md`, G2): evento e
 * compromisso com o mesmo bloco (faixa e fundo tonal na cor da agenda) e o mesmo balão ao lado do bloco, com os ícones no
 * topo, as linhas sem campo vazio, "Realizado"/"Falta" no compromisso que já começou e o cancelar/excluir com confirmação;
 * "Abrir detalhes" na lateral (painel ao lado do calendário) ou no centro, pela preferência, com o histórico. Relógio em
 * segunda, 19/10/2026, 12:00 de Brasília. Só dados fictícios. Capturas em `E2E_CAPTURAS` (sem ela, na pasta do teste).
 */

const HOJE = '2026-10-19';
const captura = (nome: string) => (process.env.E2E_CAPTURAS ? `${process.env.E2E_CAPTURAS}/${nome}` : test.info().outputPath(nome));

const ANA: AlunoResumo = {
  id: 'a0000000-0000-4000-8000-000000000001', nome: 'Ana Fictícia', ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null, atualizacao: null,
};
const BRUNO: AlunoResumo = { ...ANA, id: 'a0000000-0000-4000-8000-000000000002', nome: 'Bruno Exemplo' };
const AGENDAS: AgendaPessoal[] = [{ id: 'g1', nome: 'Pessoal', cor: 'AZUL', versao: 0 }];

const instante = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`);
const horaDe = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString().slice(11, 16);

function compromisso(id: string, alunos: AlunoResumo[], hora: string, extra: Partial<Compromisso> = {}): Compromisso {
  const inicio = instante(HOJE, hora);
  const fim = new Date(inicio.getTime() + 60 * 60_000);
  return {
    id, responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome,
    participantes: alunos.map((a) => ({ id: a.id, nome: a.nome, situacao: 'AGENDADO' })), cancelado: false,
    serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null,
    inicio: inicio.toISOString(), fim: fim.toISOString(), data: HOJE, hora, horaFim: horaDe(fim), duracaoMinutos: 60, local: null,
    observacao: null, versao: 0, lembretesMinutos: [30], ...extra,
  };
}

/** Evento avulso das 14h às 15h, sem local nem descrição (os campos vazios não podem aparecer). */
const OCORRENCIA: OcorrenciaDeEvento = {
  eventoId: 'ev1', agendaId: 'g1', dataOriginal: HOJE, data: HOJE, hora: '14:00', horaFim: '15:00',
  inicio: instante(HOJE, '14:00').toISOString(), fim: instante(HOJE, '15:00').toISOString(), diaInteiro: false,
  titulo: 'Reunião de teste', local: null, descricao: null, recorrente: false, lembretesMinutos: [30],
};
const DETALHE_DO_EVENTO: EventoDetalhe = {
  id: 'ev1', agendaId: 'g1', titulo: 'Reunião de teste', local: null, descricao: null, data: HOJE, diaInteiro: false, hora: '14:00',
  duracaoMinutos: 60, repeticao: null, versao: 3, ocorrencia: OCORRENCIA, lembretesMinutos: [30],
};
const HISTORICO: EventoDoHistorico[] = [
  { tipo: 'CRIADO', porNome: TREINADOR.nome, em: instante('2026-10-10', '08:00').toISOString(), de: null, alunoNome: null },
  { tipo: 'REMARCADO', porNome: TREINADOR.nome, em: instante('2026-10-12', '08:00').toISOString(), de: instante('2026-10-18', '09:00').toISOString(), alunoNome: null },
];

interface Opcoes { compromissos?: Compromisso[]; permissoes?: string[]; extra?: RespostasApi; escuro?: boolean; centro?: boolean }

async function abrir(page: Page, o: Opcoes = {}) {
  await fixarHoje(page);
  const preferencias = { ...(o.escuro ? { tema: 'ESCURO' } : {}), ...(o.centro ? { detalhesAbrem: 'CENTRO' } : {}) };
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, JSON.stringify(preferencias)] as const);
  const lista = o.compromissos ?? [compromisso('k1', [ANA], '09:00')];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, ...(o.permissoes ?? ['AGENDA_LER', 'AGENDA_ALTERAR', 'ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER', 'ALUNO_LER'])],
    })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 2, alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [] } },
    'GET /alunos': { corpo: { itens: [ANA, BRUNO], total: 2 } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /atualizacoes': { corpo: [] },
    'GET /agenda/compromissos': (p, route) => json(route, lista.filter((c) => c.data >= (p.busca.get('de') ?? '') && c.data <= (p.busca.get('ate') ?? ''))),
    'GET /agenda/compromissos/{id}/historico': { corpo: { eventos: HISTORICO } },
    'GET /agenda/agendas': { corpo: AGENDAS },
    'GET /agenda/eventos': { corpo: [OCORRENCIA] },
    'GET /agenda/eventos/{id}': { corpo: DETALHE_DO_EVENTO },
    'GET /agenda/resumo': { corpo: { dias: [] } },
    ...o.extra,
  });
  await page.goto(`/treinador/agenda?visao=dia&data=${HOJE}`);
  await expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeVisible();
  return { ...api, lista };
}

const BLOCO_ANA = /^Abrir compromisso de Ana Fictícia, das 9h às 10h/;
const BLOCO_EVENTO = 'Abrir evento Reunião de teste, 14:00';

for (const [largura, altura, escuro] of [[1280, 900, false], [1280, 900, true], [1920, 1080, false], [1920, 1080, true]] as const) {
  const tema = escuro ? 'escuro' : 'claro';
  test.describe(`${largura} px, tema ${tema}`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    test('evento e compromisso: o mesmo bloco e o mesmo balão ao lado, com os ícones no topo e sem campo vazio', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, { escuro });
      const evento = page.getByRole('button', { name: BLOCO_EVENTO, exact: true });
      const comp = page.getByRole('button', { name: BLOCO_ANA });
      // O mesmo bloco: faixa de 8 px e fundo tonal (nunca o cinza neutro) nos dois.
      for (const bloco of [evento, comp]) {
        await expect(bloco).toHaveCSS('border-left-width', '8px');
        const fundo = await bloco.evaluate((el) => getComputedStyle(el).backgroundColor);
        const faixa = await bloco.evaluate((el) => getComputedStyle(el).borderLeftColor);
        expect(fundo).not.toBe(faixa);
      }
      await evento.click();
      const balao = page.getByRole('dialog', { name: 'Resumo do evento', exact: true });
      await expect(balao).toBeVisible();
      for (const nome of ['Editar', 'Abrir detalhes', 'Excluir evento', 'Fechar']) await expect(balao.getByRole('button', { name: nome, exact: true })).toBeVisible();
      await expect(balao.getByRole('heading', { name: 'Reunião de teste' })).toBeVisible();
      await expect(balao.getByText('Hoje, 19/10 · 14:00 – 15:00', { exact: true })).toBeVisible();
      await expect(balao.getByText('Pessoal', { exact: true })).toBeVisible();
      await expect(balao.getByText('30 min antes', { exact: true })).toBeVisible();
      // Campo vazio não aparece: nada de "—", "Local" ou "Não se repete".
      await expect(balao.getByText('—', { exact: true })).toHaveCount(0);
      await expect(balao.getByText(/^Local|Não se repete|Descrição/)).toHaveCount(0);
      // Ao lado do bloco, sem cobri-lo; nada de botão vermelho de largura toda.
      const b = (await caixaParada(evento))!;
      const r = (await caixaParada(balao))!;
      expect(r.x >= b.x + b.width - 1 || r.x + r.width <= b.x + 1).toBe(true);
      await page.screenshot({ path: captura(`balao-evento-${largura}-${tema}.png`) });
      await page.keyboard.press('Escape');
      await expect(balao).toBeHidden();
      await expect(evento).toBeFocused();

      await comp.click();
      const doComp = page.getByRole('dialog', { name: 'Resumo do compromisso', exact: true });
      for (const nome of ['Editar', 'Abrir detalhes', 'Cancelar compromisso', 'Fechar']) await expect(doComp.getByRole('button', { name: nome, exact: true })).toBeVisible();
      await expect(doComp.getByText('Compromissos com alunos', { exact: true })).toBeVisible();
      await expect(doComp.getByText(TREINADOR.nome, { exact: true }).first()).toBeVisible();
      await expect(doComp.getByText('Agendado', { exact: true }).first()).toBeVisible();
      // O aluno aparece uma vez só (o título) e o responsável leva o rótulo pequeno.
      await expect(doComp.getByText(ANA.nome, { exact: true })).toHaveCount(1);
      await expect(doComp.getByText('Responsável · ', { exact: true })).toBeVisible();
      await page.screenshot({ path: captura(`balao-compromisso-${largura}-${tema}.png`) });
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test.describe('1280 px: ações do balão', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('compromisso que já começou: "Realizado" na base do balão manda a situação do aluno', async ({ page }) => {
    const { pedidos, lista, errosDaPagina } = await abrir(page, {
      extra: {
        'POST /agenda/compromissos/{id}/alunos/{alunoId}/situacao': (_p, route) => {
          lista[0] = { ...lista[0], participantes: [{ ...lista[0].participantes[0], situacao: 'REALIZADO' }], versao: 1 };
          return json(route, lista[0]);
        },
      },
    });
    await page.getByRole('button', { name: BLOCO_ANA }).click();
    const balao = page.getByRole('dialog', { name: 'Resumo do compromisso', exact: true });
    const presenca = balao.getByRole('radiogroup', { name: 'Presença' });
    await expect(presenca).toBeVisible();
    // Dois botões de 44 px, nenhum marcado antes de tocar; o escolhido fica marcado para o leitor de tela e o outro não.
    for (const nome of ['Realizado', 'Falta']) {
      await expect(presenca.getByRole('radio', { name: nome })).not.toBeChecked();
      expect((await caixaParada(presenca.getByRole('radio', { name: nome })))!.height).toBeGreaterThanOrEqual(44);
    }
    await presenca.getByRole('radio', { name: 'Realizado' }).click();
    await expect(presenca.getByRole('radio', { name: 'Realizado' })).toBeChecked();
    await expect(presenca.getByRole('radio', { name: 'Falta' })).not.toBeChecked();
    await expect(balao.getByText('Realizado', { exact: true }).first()).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/agenda/compromissos/k1/alunos/${ANA.id}/situacao`).map((p) => p.corpo)).toEqual([{ situacao: 'REALIZADO', versao: 0 }]);
    await page.screenshot({ path: captura('balao-realizado-1280.png') });
    expect(errosDaPagina).toEqual([]);
  });

  test('cancelar compromisso pede confirmação no próprio balão; Voltar desiste', async ({ page }) => {
    const { pedidos, lista } = await abrir(page, {
      extra: {
        'POST /agenda/compromissos/{id}/situacao': (_p, route) => {
          lista[0] = { ...lista[0], cancelado: true, participantes: lista[0].participantes.map((a) => ({ ...a, situacao: 'CANCELADO' as const })), versao: 1 };
          return json(route, lista[0]);
        },
      },
    });
    await page.getByRole('button', { name: BLOCO_ANA }).click();
    const balao = page.getByRole('dialog', { name: 'Resumo do compromisso', exact: true });
    await balao.getByRole('button', { name: 'Cancelar compromisso', exact: true }).click();
    const painel = page.getByRole('alertdialog', { name: 'Cancelar este compromisso?' });
    await expect(painel).toBeVisible();
    await page.screenshot({ path: captura('balao-cancelar-1280.png') });
    await painel.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(painel).toBeHidden();
    const cancelou = () => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/agenda/compromissos/k1/situacao').map((p) => p.corpo);
    expect(cancelou()).toEqual([]);
    await balao.getByRole('button', { name: 'Cancelar compromisso', exact: true }).click();
    await painel.getByRole('button', { name: 'Cancelar compromisso', exact: true }).click();
    await expect(balao).toBeHidden();
    expect(cancelou()).toEqual([{ cancelado: true, versao: 0 }]);
  });

  test('excluir evento confirma e manda a versão relida', async ({ page }) => {
    const { pedidos } = await abrir(page, { extra: { 'DELETE /agenda/eventos/{id}': { status: 204 } } });
    await page.getByRole('button', { name: BLOCO_EVENTO, exact: true }).click();
    const balao = page.getByRole('dialog', { name: 'Resumo do evento', exact: true });
    await balao.getByRole('button', { name: 'Excluir evento', exact: true }).click();
    const painel = page.getByRole('alertdialog', { name: 'Excluir o evento?' });
    await painel.getByRole('button', { name: 'Excluir', exact: true }).click();
    await expect(balao).toBeHidden();
    await expect.poll(() => pedidos.filter((p) => p.metodo === 'DELETE' && p.caminho === '/agenda/eventos/ev1').map((p) => p.busca.toString())).toEqual(['versao=3']);
  });

  test('409 de versão: relê a agenda e avisa no balão', async ({ page }) => {
    const { pedidos } = await abrir(page, {
      extra: { 'POST /agenda/compromissos/{id}/alunos/{alunoId}/situacao': { status: 409, corpo: { codigo: 'CONFLITO_EDICAO', mensagem: 'Mudou.' } } },
    });
    await page.getByRole('button', { name: BLOCO_ANA }).click();
    const balao = page.getByRole('dialog', { name: 'Resumo do compromisso', exact: true });
    const leituras = () => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/agenda/compromissos').length;
    const antes = leituras();
    await balao.getByRole('radiogroup', { name: 'Presença' }).getByRole('radio', { name: 'Falta' }).click();
    await expect(balao.getByText('Isto mudou em outra aba ou aparelho. Esta é a versão atual: confira e tente de novo.', { exact: true })).toBeVisible();
    await expect.poll(leituras).toBeGreaterThan(antes);
  });

  test('sem AGENDA_ALTERAR: sem Editar, sem Excluir e sem presença', async ({ page }) => {
    await abrir(page, { permissoes: ['AGENDA_LER', 'ATUALIZACAO_LER'] });
    await page.getByRole('button', { name: BLOCO_ANA }).click();
    const balao = page.getByRole('dialog', { name: 'Resumo do compromisso', exact: true });
    await expect(balao.getByRole('button', { name: 'Abrir detalhes', exact: true })).toBeVisible();
    await expect(balao.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
    await expect(balao.getByRole('button', { name: /^Cancelar compromisso/ })).toHaveCount(0);
    await expect(balao.getByRole('radiogroup', { name: 'Presença' })).toHaveCount(0);
  });
});

for (const escuro of [false, true]) {
const tema = escuro ? 'escuro' : 'claro';
test.describe(`Abrir detalhes, tema ${tema}`, () => {
  test('1920 px, "Na lateral": painel ao lado do calendário, com os alunos e o histórico', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    const { errosDaPagina } = await abrir(page, { escuro, compromissos: [compromisso('k1', [ANA, BRUNO], '09:00', { local: 'Sala 2' })] });
    await page.getByRole('button', { name: /^Abrir compromisso de / }).first().click();
    await page.getByRole('dialog', { name: 'Resumo do compromisso' }).getByRole('button', { name: 'Abrir detalhes', exact: true }).click();
    const painel = page.getByTestId('painel-do-item');
    await expect(painel).toBeVisible();
    // Não é diálogo: a grade continua usável ao lado.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: BLOCO_EVENTO, exact: true })).toBeVisible();
    await expect(painel.getByText('Sala 2', { exact: true })).toBeVisible();
    await expect(painel.getByText('Bruno Exemplo', { exact: true })).toBeVisible();
    await expect(painel.getByText(`Criado por ${TREINADOR.nome}`, { exact: true })).toBeVisible();
    await expect(painel.getByText(`Remarcado de 18/10 · 09:00 por ${TREINADOR.nome}`, { exact: true })).toBeVisible();
    for (const nome of ['Editar', 'Cancelar compromisso inteiro']) await expect(painel.getByRole('button', { name: nome, exact: true })).toBeVisible();
    await page.screenshot({ path: captura(`detalhes-lateral-1920-${tema}.png`) });
    await painel.getByRole('button', { name: 'Fechar os detalhes', exact: true }).click();
    await expect(painel).toBeHidden();
    expect(errosDaPagina).toEqual([]);
  });

  test('1920 px, "No centro": folha central; histórico vazio diz que não há', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await abrir(page, { escuro, centro: true, extra: { 'GET /agenda/compromissos/{id}/historico': { corpo: { eventos: [] } } } });
    await page.getByRole('button', { name: BLOCO_ANA }).click();
    await page.getByRole('dialog', { name: 'Resumo do compromisso' }).getByRole('button', { name: 'Abrir detalhes', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Compromisso', exact: true });
    await expect(folha).toBeVisible();
    await expect(page.getByTestId('painel-do-item')).toHaveCount(0);
    await expect(folha.getByText('Sem histórico para este compromisso.', { exact: true })).toBeVisible();
    const caixa = (await caixaParada(folha))!;
    expect(Math.abs(caixa.x + caixa.width / 2 - 960)).toBeLessThan(200);
    await page.screenshot({ path: captura(`detalhes-centro-1920-${tema}.png`) });
  });

  test('390 px: os detalhes ocupam a tela, com os alunos e o histórico', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { errosDaPagina } = await abrir(page, { escuro, compromissos: [compromisso('k1', [ANA, BRUNO], '09:00', { local: 'Sala 2' })] });
    await page.getByRole('button', { name: /^Abrir compromisso de / }).first().click();
    await page.getByRole('dialog', { name: 'Resumo do compromisso' }).getByRole('button', { name: 'Abrir detalhes', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Compromisso', exact: true });
    await expect(folha).toBeVisible();
    await expect(folha.getByText('Bruno Exemplo', { exact: true })).toBeVisible();
    await expect(folha.getByText(`Criado por ${TREINADOR.nome}`, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: captura(`detalhes-390-${tema}.png`) });
    await folha.getByText(`Criado por ${TREINADOR.nome}`, { exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: captura(`detalhes-historico-390-${tema}.png`) });
    expect(errosDaPagina).toEqual([]);
  });

  test('histórico com erro mostra "Tentar de novo"', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await abrir(page, { centro: true, extra: { 'GET /agenda/compromissos/{id}/historico': { status: 500, corpo: { codigo: 'ERRO', mensagem: 'Falhou.' } } } });
    await page.getByRole('button', { name: BLOCO_ANA }).click();
    await page.getByRole('dialog', { name: 'Resumo do compromisso' }).getByRole('button', { name: 'Abrir detalhes', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Compromisso', exact: true });
    await expect(folha.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  });
});
}

for (const escuro of [false, true]) {
  test(`390 px, tema ${escuro ? 'escuro' : 'claro'}: o balão vira folha, sem rolagem horizontal`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { errosDaPagina } = await abrir(page, { escuro });
    await page.getByRole('button', { name: BLOCO_EVENTO }).first().click();
    const balao = page.getByRole('dialog', { name: 'Resumo do evento', exact: true });
    await expect(balao.getByText('Hoje, 19/10 · 14:00 – 15:00', { exact: true })).toBeVisible();
    await expect(balao.getByRole('button', { name: 'Excluir evento', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: captura(`balao-evento-390-${escuro ? 'escuro' : 'claro'}.png`) });
    await page.keyboard.press('Escape');
    await expect(balao).toBeHidden();
    expect(errosDaPagina).toEqual([]);
  });
}
