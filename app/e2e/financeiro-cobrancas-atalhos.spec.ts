import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { CobrancaResponse, LembretesDaCobranca } from '../src/api/financeiroTipos';
import { erroApi, json, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { fixarHoje } from './aluno';
import { acaoDoLote } from './barra-de-selecao';
import { TEXTO_SEM_INADIMPLENTES } from '../src/dominio/inadimplentesPorAluno';
import { COBRANCA_ATRASADA, estadoFinanceiro, filtrarCobrancasFalsas, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro } from './financeiro-falso';

/**
 * Cobranças: segmentos e situações (30/11; topo numa linha, 21/12, `docs/planos/cobrancas-topo-21-12.md`). Os segmentos
 * (A receber, o padrão; Inadimplentes, no mês em vigor, e em todos os meses com a lista por aluno no lugar da tabela;
 * Pagas; Todas), as quatro situações do painel que eles não cobrem, a Competência "Avulsa" no lugar do
 * traço e a fila "Enviar lembrete pelo WhatsApp" do lote, um por vez, na ordem da lista. Também o erro da API e o vazio.
 * A lista é simulada aqui como a API (ordem crescente só com A vencer e/ou Vencida; `totais.alunosInadimplentes` distintos
 * sobre o filtro inteiro). Relógio em 19/10/2026. Só dados fictícios, API simulada.
 * Capturas em 1920, escuro e claro, em `capturas/30-11-financeiro/` (a pasta irmã de `app/`).
 */

const HOJE = '2026-10-19';
const CAPTURAS = path.resolve('..', 'capturas', '30-11-financeiro');

let sequencia = 0;
const cobranca = (alunoId: string, alunoNome: string, parcial: Partial<CobrancaResponse>): CobrancaResponse => {
  sequencia += 1;
  return {
    ...COBRANCA_ATRASADA, id: `c3011000-0000-4000-8000-${String(sequencia).padStart(12, '0')}`, alunoId: `a3011000-0000-4000-8000-${alunoId.padStart(12, '0')}`,
    alunoNome, criadoEm: '2026-08-01T12:00:00Z', ...parcial,
  };
};
const vencida = (vencimento: string, dias: number) => ({ situacao: 'ABERTA' as const, vencimento, competencia: vencimento, vencida: true, diasDeAtraso: dias });

// Ana tem duas vencidas (conta um aluno só); Bruno não tem telefone; a de Dani ainda vence; Edu pagou; Fábio renegociou.
const ANA_AGOSTO = cobranca('1', 'Ana Teste', { ...vencida('2026-08-05', 75), valorCentavos: 10_000 });
const ANA_SETEMBRO = cobranca('1', 'Ana Teste', { ...vencida('2026-09-05', 44), valorCentavos: 10_000 });
const CARLA = cobranca('2', 'Carla Teste', { ...vencida('2026-09-10', 39), valorCentavos: 20_000 });
const BRUNO = cobranca('3', 'Bruno Teste', { ...vencida('2026-10-05', 14), valorCentavos: 15_000 });
const DANI = cobranca('4', 'Dani Teste', { situacao: 'ABERTA', vencimento: '2026-10-25', competencia: '2026-10-25', vencida: false, diasDeAtraso: null });
const EDU = cobranca('5', 'Edu Teste', {
  situacao: 'PAGA', vencimento: '2026-10-10', competencia: '2026-10-10', vencida: false, diasDeAtraso: null, pagoEm: '2026-10-12', forma: 'PIX_DIRETO', provedor: 'MANUAL', versao: 1,
});
const FABIO = cobranca('6', 'Fábio Teste', { situacao: 'RENEGOCIADA', vencimento: '2026-09-20', competencia: '2026-09-20', vencida: false, diasDeAtraso: null });
// Avulsa paga (como a da Manuela no pedido): sem competência, a coluna diz "Avulsa".
const GABI_AVULSA = cobranca('7', 'Gabi Teste', {
  situacao: 'PAGA', tipo: 'AVULSA', competencia: null, contratacaoId: null, planoNome: null, descricao: 'Avaliação presencial', vencimento: '2026-10-08',
  vencida: false, diasDeAtraso: null, pagoEm: '2026-10-08', forma: 'PIX_DIRETO', provedor: 'MANUAL', versao: 1,
});
const TODAS = () => [DANI, BRUNO, EDU, ANA_SETEMBRO, CARLA, FABIO, ANA_AGOSTO, GABI_AVULSA].map((c) => ({ ...c }));

const lembrete = (telefone: string | null, alunoNome: string): LembretesDaCobranca => ({
  itens: [], whatsapp: { telefone, mensagem: `Olá, ${alunoNome}. Sua mensalidade venceu e ainda está em aberto.` }, motivoSemWhatsapp: null,
  alunoDesligou: false, paraResponsavel: false,
});
const LEMBRETES: Record<string, LembretesDaCobranca> = {
  [ANA_AGOSTO.id]: lembrete('(45) 99999-0001', 'Ana'),
  [ANA_SETEMBRO.id]: lembrete('(45) 99999-0001', 'Ana'),
  [CARLA.id]: lembrete('(45) 99999-0002', 'Carla'),
  [BRUNO.id]: lembrete(null, 'Bruno'),
};

/** `GET /financeiro/cobrancas` como a API: situações em OU, vencimento, ordem e os totais do filtro inteiro com os alunos distintos. */
function listaComoAApi(estado: EstadoFinanceiro) {
  return (p: PedidoFalso, route: Parameters<typeof json>[0]) => {
    const situacoes = p.busca.getAll('situacao');
    const de = p.busca.get('de');
    const ate = p.busca.get('ate');
    const daSituacao = (c: CobrancaResponse) => !situacoes.length
      || situacoes.some((s) => (s === 'VENCIDA' ? c.situacao === 'ABERTA' && c.vencimento < HOJE
        : s === 'A_VENCER' ? c.situacao === 'ABERTA' && c.vencimento >= HOJE : c.situacao === s));
    const crescente = situacoes.length > 0 && situacoes.every((s) => s === 'ABERTA' || s === 'A_VENCER' || s === 'VENCIDA');
    const itens = estado.cobrancas.filter((c) => daSituacao(c) && (!de || c.vencimento >= de) && (!ate || c.vencimento <= ate))
      .sort((a, b) => (crescente ? 1 : -1) * (a.vencimento.localeCompare(b.vencimento) || a.id.localeCompare(b.id)));
    const validas = itens.filter((c) => !['CANCELADA', 'ESTORNADA', 'RENEGOCIADA'].includes(c.situacao));
    const soma = (l: CobrancaResponse[]) => l.reduce((s, c) => s + c.valorCentavos, 0);
    const vencidas = validas.filter((c) => c.situacao === 'ABERTA' && c.vencimento < HOJE);
    const totais = {
      totalCentavos: soma(validas), pagoCentavos: soma(validas.filter((c) => c.situacao === 'PAGA')),
      emAbertoCentavos: soma(validas.filter((c) => c.situacao === 'ABERTA')), vencidoCentavos: soma(vencidas),
      alunosInadimplentes: new Set(vencidas.map((c) => c.alunoId)).size,
    };
    return json(route, { itens, total: itens.length, pagina: 0, totais, contagens: filtrarCobrancasFalsas(estado, p).contagens });
  };
}

async function abrir(page: Page, largura: number, opcoes: { cobrancas?: CobrancaResponse[]; consulta?: string; tema?: 'CLARO' | 'ESCURO' } = {}) {
  await page.setViewportSize({ width: largura, height: largura >= 1280 ? 1080 : 900 });
  await fixarHoje(page);
  if (opcoes.tema) {
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, opcoes.tema] as const);
  }
  const estado = estadoFinanceiro({ cobrancas: opcoes.cobrancas ?? TODAS(), lembretesDasCobrancas: { ...LEMBRETES } });
  const api = await simularApi(page, {
    ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado), 'GET /financeiro/cobrancas': listaComoAApi(estado),
  });
  await page.goto(`/treinador/financeiro?aba=cobrancas${opcoes.consulta ?? ''}`);
  return { ...api, estado };
}

const atalhos = (page: Page) => page.getByRole('radiogroup', { name: 'Situação das cobranças' });
const atalho = (page: Page, nome: string) => atalhos(page).getByRole('radio', { name: nome });
/** O painel de filtros entra deslizando da direita: a captura espera ele encostar na borda da janela. */
async function painelParado(page: Page) {
  const painel = page.getByRole('dialog', { name: 'Filtros de cobranças' });
  const largura = page.viewportSize()?.width ?? 0;
  await expect.poll(async () => { const b = await painel.boundingBox(); return b ? Math.round(b.x + b.width) : Infinity; }).toBeLessThanOrEqual(largura);
}
/** Escolhe um item da lista do mês de vencimento. */
async function escolherMes(page: Page, rotulo: string) {
  await page.getByRole('button', { name: /^Mês de vencimento: .*Escolher\.$/ }).click();
  await page.getByRole('listbox', { name: 'Mês de vencimento' }).getByRole('option', { name: rotulo, exact: true }).click();
  await page.waitForFunction(() => !(window.history.state as { folhaNivel?: number } | null)?.folhaNivel);
}
const ultimoPedido = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.caminho === '/financeiro/cobrancas').at(-1);
const nomesDaLista = (page: Page) => page.getByRole('button', { name: /^Abrir (cobrança|cobrança avulsa) de/ })
  .evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? '').replace(/^Abrir (cobrança avulsa|cobrança) de /, '')));

for (const largura of [390, 1280]) {
  test(`atalhos (${largura}px): abre em A receber; Inadimplentes no mês é a tabela, em todos os meses mostra os alunos; Pagas e Todas; o endereço guarda`, async ({ page }) => {
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura);
    await expect(atalhos(page).getByRole('radio')).toHaveText(['A receber2', 'Inadimplentes1', 'Pagas2', 'Todas4']);
    await expect(atalho(page, 'A receber')).toHaveAttribute('aria-checked', 'true');
    // A receber: A vencer + Vencida do mês atual; a paga, a renegociada e as de meses anteriores ficam fora.
    expect(ultimoPedido(pedidos)?.busca.getAll('situacao')).toEqual(['A_VENCER', 'VENCIDA']);
    await expect(page.getByText('Bruno Teste', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Edu Teste', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel(/^Inadimplentes:/)).toHaveCount(0);

    // Inadimplentes: só Vencida, no mesmo mês (o número do segmento é o do mês): a tabela com a vencida de outubro.
    await atalho(page, 'Inadimplentes').click();
    await expect(atalho(page, 'Inadimplentes')).toHaveAttribute('aria-checked', 'true');
    await expect(page).toHaveURL(/situacao=VENCIDA/);
    await expect(page).toHaveURL(/mesVencimento=2026-10/);
    await expect.poll(() => nomesDaLista(page)).toEqual(['Bruno Teste']);
    expect(pedidos.some((p) => p.caminho === '/financeiro/inadimplentes/por-aluno')).toBe(false);

    // Em todos os meses, sem outro filtro: a lista por aluno no lugar da tabela.
    await escolherMes(page, 'Todos os meses');
    await expect(page).not.toHaveURL(/mesVencimento/);
    await expect.poll(() => pedidos.some((p) => p.caminho === '/financeiro/inadimplentes/por-aluno')).toBe(true);
    await expect(page.getByRole('heading', { name: 'Alunos com cobrança vencida' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Abrir (cobrança|cobrança avulsa) de/ })).toHaveCount(0);
    await expect(atalho(page, 'Inadimplentes')).toHaveAccessibleName('Inadimplentes, 4');
    await page.reload();
    await expect(atalho(page, 'Inadimplentes')).toHaveAttribute('aria-checked', 'true');

    // Pagas: a avulsa paga diz "Avulsa" na Competência (na tabela) e as pagas vêm das mais novas.
    await atalho(page, 'Pagas').click();
    await expect.poll(() => ultimoPedido(pedidos)?.busca.getAll('situacao')).toEqual(['PAGA']);
    await expect.poll(() => nomesDaLista(page)).toEqual(['Edu Teste', 'Gabi Teste']);
    if (largura >= 1280) await expect(page.getByRole('cell', { name: 'Avulsa', exact: true }).first()).toBeVisible();
    await expect(page.getByLabel(/^Inadimplentes:/)).toHaveCount(0);

    // Todas: nenhuma situação vai à API; a renegociada aparece.
    await atalho(page, 'Todas').click();
    await expect.poll(() => ultimoPedido(pedidos)?.busca.getAll('situacao')).toEqual([]);
    await expect(page.getByText('Fábio Teste', { exact: true }).first()).toBeVisible();
    expect(naoTratadas.filter((r) => r.includes('/financeiro'))).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`situações no painel (${largura}px): só as quatro que o segmentado não cobre; Renegociada vai à API, vira chip e nenhum segmento fica marcado`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, largura, { consulta: '&filtro=nenhum' });
    await expect(atalho(page, 'Todas')).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: /^Filtros,/ }).click();
    const painel = page.getByRole('dialog', { name: 'Filtros de cobranças' });
    const grupo = painel.getByRole('group', { name: 'Situação' });
    await expect(grupo.getByRole('button')).toHaveText(['Canceladas', 'Estornadas', 'Renegociadas', 'Contestadas']);
    await expect(painel.getByText('Ativas', { exact: true })).toHaveCount(0);
    await expect(painel.getByText('Marque para ver só estas, no lugar de A receber, Inadimplentes, Pagas ou Todas.')).toBeVisible();
    const renegociada = grupo.getByRole('button', { name: 'Renegociadas' });
    await expect(renegociada).toHaveAttribute('aria-pressed', 'false');
    await renegociada.click();
    await expect(renegociada).toHaveAttribute('aria-pressed', 'true');
    await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
    await expect(page.getByRole('button', { name: 'Tirar filtro: Situação: Renegociadas' })).toBeVisible();
    await expect.poll(() => ultimoPedido(pedidos)?.busca.getAll('situacao')).toEqual(['RENEGOCIADA']);
    await expect(atalhos(page).locator('[aria-checked="true"]')).toHaveCount(0);
    await expect(page.getByText('Fábio Teste', { exact: true }).first()).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`lembrete pelo WhatsApp em lote (${largura}px): confirma no painel e abre um por vez, na ordem da lista; sem telefone é pulado`, async ({ page, context }) => {
    await context.route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>WhatsApp</title>' }));
    // A tabela das abertas sem o mês (Inadimplentes mostra a lista por aluno, com o WhatsApp de cada um): as vencidas vêm antes.
    const { pedidos, errosDaPagina } = await abrir(page, largura, { consulta: '&situacao=A_VENCER,VENCIDA' });
    // Marcadas fora da ordem: a fila segue a lista, não o clique.
    await page.getByRole('checkbox', { name: /^Selecionar cobrança de Bruno Teste/ }).click();
    await page.getByRole('checkbox', { name: /^Selecionar cobrança de Carla Teste/ }).click();
    for (const caixa of await page.getByRole('checkbox', { name: /^Selecionar cobrança de Ana Teste/ }).all()) await caixa.click();
    // D18: "Lembrar no WhatsApp" está na barra de seleção (ou no "Mais" dela, sem espaço); o painel de confirmação é o mesmo.
    await (await acaoDoLote(page, /^Lembrar no WhatsApp/)).click();
    const confirmar = page.getByRole('alertdialog', { name: 'Enviar lembrete pelo WhatsApp de 4 cobranças?' });
    await expect(confirmar).toBeVisible();
    // Nada é buscado antes de confirmar.
    expect(pedidos.filter((p) => p.caminho.endsWith('/lembretes'))).toEqual([]);
    await confirmar.getByRole('button', { name: 'Começar' }).click();

    const folha = page.getByRole('dialog', { name: 'Lembretes pelo WhatsApp' });
    await expect(folha.getByText('Abertos: 0 de 4')).toBeVisible();
    const abrirDe = (nome: string) => folha.getByRole('button', { name: `Abrir WhatsApp de ${nome} com o lembrete pronto` });
    const abertos: string[] = [];
    for (const nome of ['Ana Teste', 'Ana Teste', 'Carla Teste']) {
      await expect(abrirDe(nome)).toBeEnabled();
      const [popup] = await Promise.all([page.waitForEvent('popup'), abrirDe(nome).click()]);
      await popup.waitForLoadState();
      abertos.push(new URL(popup.url()).pathname);
      await popup.close();
    }
    // Um WhatsApp por toque, com o número de cada um; a mensagem é a da API.
    expect(abertos).toEqual(['/5545999990001', '/5545999990001', '/5545999990002']);
    // Bruno, sem telefone: pulado com o motivo, e a fila termina.
    await expect(folha.getByText('O aluno não tem telefone no cadastro.')).toBeVisible();
    await expect(folha.getByText('Abertos: 3 de 4 · Pulados: 1')).toBeVisible();
    await expect(folha.getByText('Fila concluída. Confira no WhatsApp se cada mensagem saiu.')).toBeVisible();
    // Uma busca por cobrança, na ordem da lista.
    expect(pedidos.filter((p) => p.caminho.endsWith('/lembretes')).map((p) => p.caminho.split('/')[2]))
      .toEqual([ANA_AGOSTO.id, ANA_SETEMBRO.id, CARLA.id, BRUNO.id]);
    await folha.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(folha).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`erro da API e vazio (${largura}px): a mensagem com "Tentar de novo" e os atalhos à vista; Inadimplentes sem vencida diz o porquê`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, { cobrancas: [{ ...DANI }, { ...EDU }], consulta: '&situacao=VENCIDA' });
    // A lista por aluno vazia diz que ninguém deve.
    await expect(page.getByText(TEXTO_SEM_INADIMPLENTES, { exact: true })).toBeVisible();
    await expect(atalho(page, 'Inadimplentes')).toHaveAttribute('aria-checked', 'true');
    await page.screenshot({ path: testInfoPath(`vazio-inadimplentes-${largura}.png`), fullPage: true });

    await page.route((url) => url.pathname.endsWith('/financeiro/cobrancas'), (route) => route.fulfill({ status: 500, contentType: 'application/json',
      body: JSON.stringify(erroApi(500, 'Falha fictícia.', 'ERRO_INTERNO').corpo) }));
    await atalho(page, 'Pagas').click();
    await expect(page.getByRole('button', { name: /Tentar de novo/ }).first()).toBeVisible();
    await expect(atalhos(page)).toBeVisible();
    await expect(page.getByText('Totais', { exact: true })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

/** As capturas do erro e do vazio ficam junto das outras do dia. */
const testInfoPath = (nome: string) => path.join(CAPTURAS, nome);

for (const tema of ['ESCURO', 'CLARO'] as const) {
  test(`capturas em 1920 (${tema.toLowerCase()}): A receber, Inadimplentes com o cartão de alunos, painel das situações e fila do WhatsApp`, async ({ page, context }) => {
    await context.route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>WhatsApp</title>' }));
    const { errosDaPagina } = await abrir(page, 1920, { tema });
    const t = tema.toLowerCase();
    await expect(atalho(page, 'A receber')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('columnheader', { name: 'Competência' })).toBeVisible();
    await page.screenshot({ path: path.join(CAPTURAS, `a-receber-1920-${t}.png`), fullPage: true });

    // Chips de seleção múltipla: o segmento não marca nenhum; marca duas (sem aplicar).
    await page.getByRole('button', { name: /^Filtros,/ }).click();
    const grupoDoPainel = page.getByRole('dialog', { name: 'Filtros de cobranças' }).getByRole('group', { name: 'Situação' });
    await expect(grupoDoPainel.getByRole('button', { pressed: true })).toHaveCount(0);
    for (const s of ['Canceladas', 'Contestadas']) await grupoDoPainel.getByRole('button', { name: s }).click();
    await expect(grupoDoPainel.getByRole('button', { name: 'Contestadas' })).toHaveAttribute('aria-pressed', 'true');
    await painelParado(page);
    await page.screenshot({ path: path.join(CAPTURAS, `chips-situacao-multipla-1920-${t}.png`) });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Filtros de cobranças' })).toHaveCount(0);

    await atalho(page, 'Inadimplentes').click();
    await escolherMes(page, 'Todos os meses');
    await expect(page.getByRole('heading', { name: 'Alunos com cobrança vencida' })).toBeVisible();
    await page.screenshot({ path: path.join(CAPTURAS, `inadimplentes-1920-${t}.png`), fullPage: true });

    await atalho(page, 'Pagas').click();
    await expect.poll(() => nomesDaLista(page)).toEqual(['Edu Teste', 'Gabi Teste']);
    await page.screenshot({ path: path.join(CAPTURAS, `pagas-1920-${t}.png`), fullPage: true });

    await atalho(page, 'Todas').click();
    await expect(page.getByRole('cell', { name: 'Avulsa', exact: true }).first()).toBeVisible();
    await page.screenshot({ path: path.join(CAPTURAS, `todas-com-avulsa-1920-${t}.png`), fullPage: true });

    await page.getByRole('button', { name: /^Filtros,/ }).click();
    await expect(page.getByRole('dialog', { name: 'Filtros de cobranças' }).getByRole('group', { name: 'Situação' })).toBeVisible();
    await painelParado(page);
    await page.screenshot({ path: path.join(CAPTURAS, `painel-situacoes-1920-${t}.png`) });
    await page.keyboard.press('Escape');
    // Fechar o painel volta o histórico (assíncrono): espera ele sair antes de trocar o atalho, senão a volta desfaz a troca.
    await expect(page.getByRole('dialog', { name: 'Filtros de cobranças' })).toHaveCount(0);

    // A fila do WhatsApp sai do lote da tabela: A receber sem o mês (Inadimplentes é a lista por aluno); só as quatro vencidas.
    await atalho(page, 'A receber').click();
    await expect.poll(() => nomesDaLista(page)).toEqual(['Ana Teste', 'Ana Teste', 'Carla Teste', 'Bruno Teste', 'Dani Teste']);
    for (const caixa of await page.getByRole('checkbox', { name: /^Selecionar cobrança de (Ana|Carla|Bruno) Teste/ }).all()) await caixa.click();
    // D18: "Lembrar no WhatsApp" está na barra de seleção (ou no "Mais" dela, sem espaço); o painel de confirmação é o mesmo.
    await (await acaoDoLote(page, /^Lembrar no WhatsApp/)).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.screenshot({ path: path.join(CAPTURAS, `whatsapp-confirmar-1920-${t}.png`) });
    await page.getByRole('alertdialog').getByRole('button', { name: 'Começar' }).click();
    const folha = page.getByRole('dialog', { name: 'Lembretes pelo WhatsApp' });
    await expect(folha.getByRole('button', { name: 'Abrir WhatsApp de Ana Teste com o lembrete pronto' })).toBeEnabled();
    await page.screenshot({ path: path.join(CAPTURAS, `whatsapp-fila-1920-${t}.png`) });
    expect(errosDaPagina).toEqual([]);
  });
}
