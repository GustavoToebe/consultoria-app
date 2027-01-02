import { expect, test, type Page } from '@playwright/test';

import type { AgendaPessoal, Compromisso, OcorrenciaDeEvento } from '../src/api/agendaTipos';
import type { ConexaoGoogleAgenda, ItensGoogleAgenda, MudancaGoogleAgenda, SituacaoGoogleAgenda } from '../src/api/tipos';
import { abrirCriarComSeletor, abrirLinha } from './criarNaAgenda';
import { fixarHoje } from './aluno';
import { json, PERMISSOES_TREINADOR, simularApi, sessao, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Google Agenda, ida e volta (`docs/planos/google-agenda.md`): a tela `/treinador/google-agenda` (conectar, retorno do Google,
 * recusa com código, a opção do título, sincronizar, o que mudou no Google e desconectar), o cartão em Configurações, a chave
 * desligada e o que aparece na Agenda (aviso, ícone, evento que só se edita lá e o aviso nos campos). O Google nunca é
 * chamado: o endereço de consentimento é só conferido. Relógio em segunda, 19/10/2026, 12:00 de Brasília. Só dados
 * fictícios. Capturas em `E2E_CAPTURAS`, se definida.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const HOJE = '2026-10-19';
const TODAS = ['AGENDA_LER', 'AGENDA_ALTERAR', 'ALUNO_LER', 'ALUNO_SENSIVEL_LER', 'ALUNO_SENSIVEL_ALTERAR', 'INSCRICAO_LER', 'INSCRICAO_ALTERAR'];
const CONSENTIMENTO = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=ficticio&state=estado-ficticio';

function captura(nome: string): string {
  const arquivo = `google-agenda-${nome}.png`;
  return process.env.E2E_CAPTURAS ? `${process.env.E2E_CAPTURAS}/${arquivo}` : test.info().outputPath(arquivo);
}

const conexao = (situacao: SituacaoGoogleAgenda, extra: Partial<ConexaoGoogleAgenda> = {}): ConexaoGoogleAgenda => {
  const comConta = situacao !== 'DESCONECTADA' && situacao !== 'NAO_TERMINOU';
  return {
    situacao, conectadoEm: comConta ? '2026-10-05T12:00:00Z' : null, sincronizadoEm: comConta ? '2026-10-19T14:57:00Z' : null, mostrarTitulo: true,
    sincronizaDeVolta: comConta, mudancas: 0, falha: null, ...extra,
  };
};

const COMPROMISSO: Compromisso = {
  id: 'k1', responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome,
  participantes: [{ id: 'a0000000-0000-4000-8000-000000000001', nome: 'Ana Fictícia', situacao: 'AGENDADO' }], cancelado: false,
  serieId: null, tipo: 'CONSULTA', ocorrenciaDaSerie: null, totalDaSerie: null, inicio: '2026-10-20T12:00:00Z', fim: '2026-10-20T13:00:00Z',
  data: '2026-10-20', hora: '09:00', horaFim: '10:00', duracaoMinutos: 60, local: 'Sala 2', observacao: null, versao: 4, lembretesMinutos: [30],
};
const ANTES = { data: '2026-10-20', hora: '09:00', duracaoMinutos: 60, local: 'Sala 2' };
const MUDOU: MudancaGoogleAgenda = { id: 'k1', origem: 'COMPROMISSO', tipo: 'CONSULTA', apagado: false, antes: ANTES, depois: { ...ANTES, data: '2026-10-21', hora: '10:30' } };
const APAGADO: MudancaGoogleAgenda = { ...MUDOU, apagado: true, depois: null };
const RETORNO: MudancaGoogleAgenda = {
  id: 'r1', origem: 'RETORNO', tipo: 'RETORNO', apagado: false,
  antes: { data: '2026-10-22', hora: null, duracaoMinutos: null, local: null }, depois: { data: '2026-10-23', hora: null, duracaoMinutos: null, local: null },
};
const INTERESSADO = {
  id: 'r1', descricao: 'Ligar para tirar dúvidas', data: '2026-10-22', responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome, versao: 2, concluidoEm: null,
  inscricaoId: 'i1', inscricaoNome: 'Bruno Exemplo', situacao: 'EM_ATENDIMENTO', atrasado: false,
};

interface Opcoes {
  largura?: number; caminho?: string; permissoes?: string[]; ligada?: boolean; escuro?: boolean; mudancas?: MudancaGoogleAgenda[]; itens?: ItensGoogleAgenda; rotas?: RespostasApi;
}

/** Abre com uma conta falsa que muda de situação como a API; a mudança resolvida sai da lista e da contagem. */
async function abrir(page: Page, inicial: ConexaoGoogleAgenda, o: Opcoes = {}) {
  let conta = inicial;
  let mudancas = o.mudancas ?? [];
  const atual = () => ({ ...conta, mudancas: mudancas.length });
  const resolver = (id: string) => { mudancas = mudancas.filter((m) => m.id !== id); };
  await fixarHoje(page);
  if (o.escuro) await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, JSON.stringify({ tema: 'ESCURO' })] as const);
  await page.setViewportSize({ width: o.largura ?? 390, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, ...(o.permissoes ?? TODAS)], ...(o.ligada === false ? {} : { googleAgendaHabilitado: true }) })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /inscricoes/retornos': { corpo: [INTERESSADO] },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /agenda/compromissos/{id}': { corpo: COMPROMISSO },
    'GET /agenda/google': (_p, route) => json(route, atual()),
    'GET /agenda/google/mudancas': (_p, route) => json(route, mudancas),
    'GET /agenda/google/itens': { corpo: o.itens ?? { sincronizados: [], somenteNoGoogle: [] } },
    'POST /agenda/google/autorizacao': { corpo: { url: CONSENTIMENTO } },
    'POST /agenda/google/conexao': (_p, route) => { conta = conexao('CONECTADA'); return json(route, atual()); },
    'DELETE /agenda/google/conexao': (_p, route) => { conta = conexao('DESCONECTADA'); return route.fulfill({ status: 204 }); },
    'PUT /agenda/google/preferencias': (p, route) => { conta = { ...conta, mostrarTitulo: (p.corpo as { mostrarTitulo: boolean }).mostrarTitulo }; return json(route, atual()); },
    'POST /agenda/google/sincronizar': (_p, route) => { conta = { ...conta, sincronizadoEm: '2026-10-19T15:00:00Z' }; return json(route, atual()); },
    'POST /agenda/google/mudancas/{id}/manter': (p, route) => { resolver(p.caminho.split('/')[4]); return route.fulfill({ status: 204 }); },
    'PUT /agenda/compromissos/{id}': (_p, route) => { resolver('k1'); return json(route, { ...COMPROMISSO, versao: 5 }); },
    'POST /agenda/compromissos/{id}/situacao': (_p, route) => { resolver('k1'); return json(route, { ...COMPROMISSO, cancelado: true, versao: 5 }); },
    'PUT /inscricoes/retornos/{id}': (_p, route) => { resolver('r1'); return json(route, {}); },
    'POST /inscricoes/retornos/{id}/concluir': (_p, route) => { resolver('r1'); return json(route, {}); },
    ...o.rotas,
  });
  await page.goto(o.caminho ?? '/treinador/google-agenda');
  return api;
}

const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });
const interruptor = (page: Page) => page.getByRole('switch', { name: 'Mostrar o título dos meus eventos' });
/** Nada na horizontal, em nenhuma caixa que rola: um texto comprido não pode empurrar a tela. */
const semRolagemLateral = async (page: Page) => expect(await page.evaluate(() => Math.max(...[document.documentElement, ...document.querySelectorAll('div')]
  .filter((e) => e === document.documentElement || /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => e.scrollWidth - e.clientWidth)))).toBeLessThanOrEqual(1);

for (const largura of [390, 1280]) {
  test.describe(`Google Agenda (${largura})`, () => {
    test('não conectada: os textos do que vai e do que nunca vai, a opção espera a conta e o botão leva ao Google', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, conexao('DESCONECTADA'), { largura });
      await expect(page.getByText('Não conectada', { exact: true })).toBeVisible();
      await expect(page.getByText('A plataforma não envia: nome de aluno, observação e dados de saúde.', { exact: false })).toBeVisible();
      await expect(page.getByText('Reserva online não muda pelo Google.', { exact: false })).toBeVisible();
      await expect(page.getByText('Ao criar lá, escolha essa agenda', { exact: false })).toBeVisible();
      await expect(page.getByText('compromissos em que você é o responsável', { exact: false })).toBeVisible();
      await expect(page.getByText('os compromissos delas não aparecem no Overtraining.', { exact: false })).toBeVisible();
      await expect(page.getByText('criamos no seu Google uma agenda separada', { exact: false })).toBeVisible();
      await expect(page.getByText('Não apareceu no celular?', { exact: false })).toHaveCount(0);
      await expect(interruptor(page)).toBeDisabled();
      await expect(page.getByText('Dá para mudar depois de conectar.', { exact: true })).toBeVisible();
      await semRolagemLateral(page);
      await page.screenshot({ path: captura(`desconectada-${largura}`), fullPage: true });

      const google = page.waitForRequest((r) => r.url().startsWith('https://accounts.google.com/'));
      await botao(page, 'Conectar ao Google').click();
      expect((await google).url()).toBe(CONSENTIMENTO);
      expect(pedidos.filter((p) => p.caminho === '/agenda/google/autorizacao')).toHaveLength(1);
      expect(pedidos.filter((p) => p.caminho === '/agenda/google/mudancas')).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('o retorno do Google conclui uma vez, limpa o endereço e permite desconectar', async ({ page }) => {
      const { pedidos, errosDaPagina, naoTratadas } = await abrir(page, conexao('DESCONECTADA'), { largura, caminho: '/treinador/google-agenda?state=estado-ficticio&code=codigo-ficticio&scope=calendar' });
      await expect(page.getByText('Google Agenda conectado.', { exact: true })).toBeVisible();
      await expect(page.getByText('Conectada', { exact: true })).toBeVisible();
      await expect(page.getByText('Conectado desde 05/10', { exact: true })).toBeVisible();
      await expect(page.getByText('Não apareceu no celular? No app Google Agenda, abra o menu e marque Overtraining.', { exact: true })).toBeVisible();
      await expect(page).toHaveURL(/\/treinador\/google-agenda$/);
      const conexoes = pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/agenda/google/conexao');
      expect(conexoes.map((p) => p.corpo)).toEqual([{ codigo: 'codigo-ficticio', estado: 'estado-ficticio' }]);
      await page.screenshot({ path: captura(`conectada-${largura}`), fullPage: true });

      await botao(page, 'Desconectar').click();
      const dialogo = page.getByRole('alertdialog', { name: 'Desconectar o Google Agenda?' });
      await dialogo.getByRole('button', { name: 'Desconectar', exact: true }).click();
      await expect(page.getByText('Não conectada', { exact: true })).toBeVisible();
      expect(pedidos.filter((p) => p.metodo === 'DELETE' && p.caminho === '/agenda/google/conexao')).toHaveLength(1);
      expect(naoTratadas.filter((c) => c.includes('/agenda/google'))).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('a conexão não terminou: diz isso e “Conectar de novo” volta ao Google', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, conexao('NAO_TERMINOU'), { largura });
      await expect(page.getByText('A conexão não terminou', { exact: true })).toBeVisible();
      await expect(interruptor(page)).toBeDisabled();
      await semRolagemLateral(page);
      await page.screenshot({ path: captura(`nao-terminou-${largura}`), fullPage: true });
      const google = page.waitForRequest((r) => r.url().startsWith('https://accounts.google.com/'));
      await botao(page, 'Conectar de novo').click();
      expect((await google).url()).toBe(CONSENTIMENTO);
      expect(errosDaPagina).toEqual([]);
    });

    test('mudou no Google: o antes e o depois, Aplicar usa a rota do compromisso e Manter fica com o do app', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, conexao('CONECTADA'), { largura, mudancas: [MUDOU, RETORNO] });
      await expect(page.getByRole('heading', { name: 'Consulta de Ana Fictícia mudou no Google' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Retorno de Bruno Exemplo mudou no Google' })).toBeVisible();
      await expect(page.getByText('Ao aplicar, o aluno recebe o aviso da remarcação.', { exact: true })).toBeVisible();
      await semRolagemLateral(page);
      await page.screenshot({ path: captura(`mudancas-${largura}`) });
      if (largura === 390) {
        // A tela rola por dentro: o interruptor e os dois cartões, até a última ação.
        await interruptor(page).scrollIntoViewIfNeeded();
        await page.screenshot({ path: captura('mudancas-390-opcao') });
        await page.getByRole('button', { name: 'Manter como está no app: Consulta de Ana Fictícia', exact: true }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: captura('mudancas-390-primeira') });
        await page.getByRole('button', { name: 'Manter como está no app: Retorno de Bruno Exemplo', exact: true }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: captura('mudancas-390-fim') });
      }

      await page.getByRole('button', { name: 'Aplicar no app: Consulta de Ana Fictícia', exact: true }).click();
      await expect(page.getByText('Mudança aplicada no app.', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Consulta de Ana Fictícia mudou no Google' })).toHaveCount(0);
      const [aplicado] = pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/agenda/compromissos/k1');
      expect(aplicado.corpo).toMatchObject({ data: '2026-10-21', hora: '10:30', duracaoMinutos: 60, local: 'Sala 2', versao: 4, alunoIds: [COMPROMISSO.participantes[0].id] });

      await page.getByRole('button', { name: 'Manter como está no app: Retorno de Bruno Exemplo', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Retorno de Bruno Exemplo mudou no Google' })).toHaveCount(0);
      expect(pedidos.filter((p) => p.caminho === '/agenda/google/mudancas/r1/manter')).toHaveLength(1);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('tema escuro com falha: a mensagem, o que fazer e "Copiar código"', async ({ page }) => {
  await abrir(page, conexao('CONECTADA', { falha: { codigo: 'GA-K7M4QP', tipo: 'GOOGLE_FORA', mensagem: 'O Google não respondeu.', oQueFazer: 'Tentamos de novo sozinhos. Se continuar, mande o código ao suporte.' } }),
    { largura: 1280, escuro: true, mudancas: [APAGADO] });
  await expect(page.getByText('O Google não respondeu.', { exact: true })).toBeVisible();
  await expect(page.getByText('Código: GA-K7M4QP', { exact: true })).toBeVisible();
  await expect(botao(page, 'Copiar código')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Consulta de Ana Fictícia não está mais no Google' })).toBeVisible();
  await page.screenshot({ path: captura('falha-escuro-1280'), fullPage: true });
});

test('horário ocupado ao aplicar: o app avisa e "Aplicar mesmo assim" manda o aceite', async ({ page }) => {
  const enviados: unknown[] = [];
  await abrir(page, conexao('CONECTADA'), { escuro: true, mudancas: [MUDOU], rotas: {
    'PUT /agenda/compromissos/{id}': (p, route) => {
      enviados.push(p.corpo);
      return enviados.length === 1 ? json(route, { codigo: 'HORARIO_OCUPADO', mensagem: 'O responsável já tem compromisso nesse horário.' }, 409) : json(route, COMPROMISSO);
    },
  } });
  await page.getByRole('button', { name: 'Aplicar no app: Consulta de Ana Fictícia', exact: true }).click();
  await expect(page.getByText('O responsável já tem outro compromisso nesse horário.', { exact: false })).toBeVisible();
  await page.screenshot({ path: captura('ocupado-escuro-390'), fullPage: true });
  await page.getByRole('button', { name: 'Aplicar mesmo assim: Consulta de Ana Fictícia', exact: true }).click();
  await expect(page.getByText('Mudança aplicada no app.', { exact: true })).toBeVisible();
  expect(enviados[0]).not.toHaveProperty('aceitarConflito', true);
  expect(enviados[1]).toMatchObject({ aceitarConflito: true, versao: 4 });
});

test('apagado no Google: cancelar pede confirmação e usa a situação do compromisso', async ({ page }) => {
  const { pedidos } = await abrir(page, conexao('CONECTADA'), { mudancas: [APAGADO] });
  await page.getByRole('button', { name: 'Cancelar no app: Consulta de Ana Fictícia', exact: true }).click();
  const dialogo = page.getByRole('alertdialog', { name: 'Cancelar este compromisso?' });
  expect(pedidos.filter((p) => p.caminho === '/agenda/compromissos/k1/situacao')).toEqual([]);
  await dialogo.getByRole('button', { name: 'Cancelar compromisso', exact: true }).click();
  await expect(page.getByText('Compromisso cancelado no app.', { exact: true })).toBeVisible();
  expect(pedidos.find((p) => p.caminho === '/agenda/compromissos/k1/situacao')?.corpo).toEqual({ cancelado: true, versao: 4 });
});

test('retorno mudado e apagado no Google: aplicar muda o dia e concluir fecha o retorno', async ({ page }) => {
  const { pedidos } = await abrir(page, conexao('CONECTADA'), { mudancas: [RETORNO] });
  await page.getByRole('button', { name: 'Aplicar no app: Retorno de Bruno Exemplo', exact: true }).click();
  await expect(page.getByText('Retorno mudado no app.', { exact: true })).toBeVisible();
  expect(pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/inscricoes/retornos/r1')?.corpo)
    .toEqual({ descricao: INTERESSADO.descricao, data: '2026-10-23', responsavelId: TREINADOR.id, versao: 2 });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  const { pedidos: depois } = await abrir(page, conexao('CONECTADA'), { mudancas: [{ ...RETORNO, apagado: true, depois: null }] });
  await page.getByRole('button', { name: 'Concluir retorno: Retorno de Bruno Exemplo', exact: true }).click();
  await expect(page.getByText('Retorno concluído.', { exact: true })).toBeVisible();
  expect(depois.find((p) => p.metodo === 'POST' && p.caminho === '/inscricoes/retornos/r1/concluir')?.corpo).toEqual({ versao: 2 });
});

test('a opção do título grava na hora; falhou, volta ao que estava e avisa', async ({ page }) => {
  let falhar = false;
  const conta = conexao('CONECTADA');
  await abrir(page, conta, { rotas: {
    'PUT /agenda/google/preferencias': (p, route) => (falhar ? json(route, { codigo: 'ERRO_INTERNO', mensagem: 'Falhou.' }, 500) : json(route, { ...conta, ...(p.corpo as object) })),
  } });
  await expect(interruptor(page)).toBeChecked();
  await interruptor(page).click();
  await expect(interruptor(page)).not.toBeChecked();
  await expect(page.getByText('como “Compromisso”', { exact: false })).toBeVisible();
  falhar = true;
  await interruptor(page).click();
  await expect(page.getByText('A opção não mudou.', { exact: false })).toBeVisible();
  await expect(interruptor(page)).not.toBeChecked();
});

test('sincronizar agora diz o resultado; sem mudança, nenhum cartão', async ({ page }) => {
  const { pedidos } = await abrir(page, conexao('CONECTADA'));
  await botao(page, 'Sincronizar agora').click();
  await expect(page.getByText('Agenda sincronizada.', { exact: true })).toBeVisible();
  await expect(botao(page, 'Abrir no Google Agenda')).toBeVisible();
  await expect(page.getByText('mudou no Google', { exact: false })).toHaveCount(0);
  expect(pedidos.filter((p) => p.caminho === '/agenda/google/sincronizar')).toHaveLength(1);
});

test('perfil que só lê a agenda: a tela diz que nada volta', async ({ page }) => {
  await abrir(page, conexao('CONECTADA', { sincronizaDeVolta: false, sincronizadoEm: null }), { permissoes: ['AGENDA_LER'] });
  await expect(page.getByText('O seu perfil não altera a agenda, então o que mudar no Google não entra no app.', { exact: false })).toBeVisible();
  await expect(page.getByText('Última sincronização', { exact: false })).toHaveCount(0);
});

test('recusa no Google: registra o motivo, mostra o código e não conclui a conexão', async ({ page }) => {
  let situacao: SituacaoGoogleAgenda = 'DESCONECTADA';
  const { pedidos } = await abrir(page, conexao('DESCONECTADA'), { caminho: '/treinador/google-agenda?error=access_denied&state=estado-ficticio', rotas: {
    'GET /agenda/google': (_p, route) => json(route, conexao(situacao)),
    'POST /agenda/google/recusa': (_p, route) => {
      situacao = 'NAO_TERMINOU';
      return json(route, { codigo: 'GA-ABC234', mensagem: 'Você não autorizou no Google.', oQueFazer: 'Toque em Conectar de novo e autorize o acesso.' });
    },
  } });
  await expect(page.getByText('Você não autorizou no Google.', { exact: true })).toBeVisible();
  await expect(page.getByText('Código: GA-ABC234', { exact: true })).toBeVisible();
  await expect(page.getByText('A conexão não terminou', { exact: true })).toBeVisible();
  await expect(botao(page, 'Conectar de novo')).toBeVisible();
  await expect(page).toHaveURL(/\/treinador\/google-agenda$/);
  expect(pedidos.filter((p) => p.caminho === '/agenda/google/recusa').map((p) => p.corpo)).toEqual([{ motivo: 'access_denied' }]);
  expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/agenda/google/conexao')).toEqual([]);
  await page.screenshot({ path: captura('recusa-390'), fullPage: true });
});

test('acesso retirado e agenda apagada no Google: a tela diz que parou e oferece a saída', async ({ page }) => {
  await abrir(page, conexao('REVOGADO'));
  await expect(page.getByText('Parou de sincronizar', { exact: true })).toBeVisible();
  await expect(botao(page, 'Conectar ao Google')).toBeVisible();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await abrir(page, conexao('AGENDA_APAGADA'));
  await expect(botao(page, 'Criar de novo')).toBeVisible();
});

test('desconexão ainda em andamento: mostra “Desconectando”, sem botão de conectar', async ({ page }) => {
  await abrir(page, conexao('DESCONECTANDO'));
  await expect(page.getByText('Desconectando', { exact: true })).toBeVisible();
  await expect(botao(page, 'Conectar ao Google')).toHaveCount(0);
  await expect(botao(page, 'Desconectar')).toHaveCount(0);
});

test('a API falhou: a mensagem e o "Tentar de novo"', async ({ page }) => {
  await abrir(page, conexao('CONECTADA'), { rotas: { 'GET /agenda/google': { status: 500, corpo: { codigo: 'ERRO_INTERNO', mensagem: 'Falhou.' } } } });
  await expect(page.getByRole('heading', { name: 'Google Agenda', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /Tentar de novo/ })).toBeVisible();
});

test('em Configurações o cartão abre ao lado', async ({ page }) => {
  await abrir(page, conexao('DESCONECTADA'), { largura: 1280, caminho: '/treinador/configuracoes/google-agenda' });
  await expect(page.getByRole('link', { name: /Google Agenda/ }).first()).toBeVisible();
  await expect(botao(page, 'Conectar ao Google')).toBeVisible();
});

test('chave desligada: nem cartão nem tela, e nada é pedido', async ({ page }) => {
  const { pedidos } = await abrir(page, conexao('DESCONECTADA'), { largura: 1280, ligada: false });
  await expect(page).not.toHaveURL(/google-agenda/);
  await page.goto('/treinador/configuracoes');
  await expect(page.getByRole('link', { name: /Meus dados/ }).first()).toBeVisible();
  await expect(page.getByText('Google Agenda')).toHaveCount(0);
  expect(pedidos.filter((p) => p.caminho.startsWith('/agenda/google'))).toEqual([]);
});

// ---- Na Agenda ----

const AGENDAS: AgendaPessoal[] = [{ id: 'g1', nome: 'Pessoal', cor: 'AZUL', versao: 0 }];
const ocorrencia = (id: string, titulo: string, hora: string, horaFim: string): OcorrenciaDeEvento => ({
  eventoId: id, agendaId: 'g1', dataOriginal: HOJE, data: HOJE, hora, horaFim, inicio: `${HOJE}T${hora}:00-03:00`, fim: `${HOJE}T${horaFim}:00-03:00`,
  diaInteiro: false, titulo, local: null, descricao: null, recorrente: false, lembretesMinutos: [],
});
const DO_APP = ocorrencia('ev1', 'Reunião de teste', '14:00', '15:00');
const SO_LA = ocorrencia('ev2', 'Curso de teste', '16:00', '17:00');
const NA_AGENDA: RespostasApi = {
  'GET /agenda/agendas': { corpo: AGENDAS },
  'GET /agenda/eventos': { corpo: [DO_APP, SO_LA] },
  'GET /agenda/eventos/{id}': (p, route) => {
    const o = p.caminho.endsWith('ev2') ? SO_LA : DO_APP;
    return json(route, { id: o.eventoId, agendaId: 'g1', titulo: o.titulo, local: null, descricao: null, data: HOJE, diaInteiro: false, hora: o.hora, duracaoMinutos: 60, repeticao: null, versao: 1, ocorrencia: o, lembretesMinutos: [] });
  },
  'GET /agenda/compromissos': { corpo: [{ ...COMPROMISSO, data: HOJE, inicio: `${HOJE}T12:00:00Z`, fim: `${HOJE}T13:00:00Z` }] },
  'GET /agenda/resumo': { corpo: { dias: [] } },
  'GET /atualizacoes': { corpo: [] },
  'GET /inscricoes/retornos': { corpo: [] },
  'GET /alunos': { corpo: { itens: [], total: 0 } },
};
const ITENS: ItensGoogleAgenda = { sincronizados: ['k1', 'ev1'], somenteNoGoogle: ['ev2'] };

for (const largura of [390, 1280]) {
  test(`na Agenda (${largura}): sincroniza ao abrir, avisa o que espera decisão e o evento do Google não se edita aqui`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, conexao('CONECTADA'), { largura, caminho: `/treinador/agenda?visao=dia&data=${HOJE}`, itens: ITENS, mudancas: [MUDOU], rotas: NA_AGENDA });
    await expect(page.getByText('1 mudança feita no Google espera a sua decisão.', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver o que mudou' })).toHaveAttribute('href', /\/treinador\/google-agenda$/);
    await expect.poll(() => pedidos.filter((p) => p.caminho === '/agenda/google/sincronizar').length).toBe(1);
    const doApp = page.getByRole('button', { name: /^Abrir evento Reunião de teste.*no Google Agenda/ });
    const soLa = page.getByRole('button', { name: /^Abrir evento Curso de teste.*no Google Agenda/ });
    await expect(doApp).toBeVisible();
    await page.screenshot({ path: captura(`agenda-${largura}`) });

    await soLa.click();
    await expect(page.getByText('Vem do Google Agenda. Edite no Google.', { exact: true })).toBeVisible();
    await expect(botao(page, 'Abrir no Google Agenda')).toBeVisible();
    const balao = page.getByRole('dialog', { name: 'Resumo do evento', exact: true });
    await expect(balao.getByRole('button', { name: /Editar|Excluir|Duplicar/ })).toHaveCount(0);
    await page.screenshot({ path: captura(`agenda-so-no-google-${largura}`) });
    await page.keyboard.press('Escape');
    await doApp.click();
    await expect(page.getByText('Está no Google Agenda', { exact: true })).toBeVisible();
    await expect(balao.getByRole('button', { name: /Editar/ })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`na janela Criar (${largura}): o aviso no título do evento e no local e link do compromisso`, async ({ page }) => {
    await abrir(page, conexao('CONECTADA'), { largura, caminho: `/treinador/agenda?visao=dia&data=${HOJE}`, itens: ITENS, rotas: NA_AGENDA });
    const janela = await abrirCriarComSeletor(page, 'Evento pessoal');
    await expect(janela.getByText('Vai para o Google Agenda como está.', { exact: false })).toHaveCount(1);
    await page.screenshot({ path: captura(`criar-evento-${largura}`) });
    await janela.getByRole('radio', { name: 'Compromisso', exact: true }).click();
    await abrirLinha(janela, 'Local');
    await expect(janela.getByText('Pode ir para o Google Agenda do responsável como está.', { exact: false })).toHaveCount(2);
    await page.screenshot({ path: captura(`criar-compromisso-${largura}`) });
  });
}

const linha = (page: Page, situacao: string) => page.getByRole('link', { name: `Google Agenda: ${situacao}`, exact: true });
/** Na largura do celular as agendas moram na folha "Agendas"; no PC, na lateral. */
async function abrirAsAgendas(page: Page, largura: number) {
  if (largura === 390) await botao(page, 'Agendas').click();
  return largura === 390 ? page.getByRole('dialog', { name: 'Agendas' }) : page.getByTestId('lateral-da-agenda');
}

for (const largura of [390, 1280]) {
  test(`linha na Agenda (${largura}): abre a tela do Google, o voltar retorna à mesma visão e a situação acompanha`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, conexao('DESCONECTADA'), { largura, rotas: NA_AGENDA, caminho: `/treinador/agenda?visao=mes&data=${HOJE.slice(0, 8)}01` });
    const agendas = await abrirAsAgendas(page, largura);
    await expect(linha(page, 'Conectar')).toBeVisible();
    await expect(agendas.getByRole('link', { name: 'Google Agenda: Conectar' })).toBeVisible();
    await page.screenshot({ path: captura(`linha-conectar-${largura}`) });

    await linha(page, 'Conectar').click();
    await expect(page).toHaveURL(/\/treinador\/google-agenda$/);
    await expect(page.getByText('Não conectada', { exact: true })).toBeVisible();
    // No celular há a seta na tela; no PC, o voltar é o do navegador.
    if (largura === 390) await botao(page, 'Voltar').click(); else await page.goBack();
    await expect(page).toHaveURL(/\/treinador\/agenda\?visao=mes&data=2026-10-01$/);
    await expect(page.getByRole('dialog', { name: 'Agendas' })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`linha na Agenda (${largura}): conectada diz Conectado e, depois de desconectar, Conectar`, async ({ page }) => {
    await abrir(page, conexao('CONECTADA'), { largura, rotas: NA_AGENDA, caminho: '/treinador/agenda' });
    await abrirAsAgendas(page, largura);
    await linha(page, 'Conectado').click();
    await botao(page, 'Desconectar').click();
    await page.getByRole('alertdialog', { name: 'Desconectar o Google Agenda?' }).getByRole('button', { name: 'Desconectar', exact: true }).click();
    await expect(page.getByText('Não conectada', { exact: true })).toBeVisible();
    if (largura === 390) await botao(page, 'Voltar').click(); else await page.goBack();
    await abrirAsAgendas(page, largura);
    await expect(linha(page, 'Conectar')).toBeVisible();
  });

  test(`linha na Agenda (${largura}): com erro de conexão, "Precisa reconectar"`, async ({ page }) => {
    await abrir(page, conexao('REVOGADO'), { largura, escuro: true, rotas: NA_AGENDA, caminho: '/treinador/agenda' });
    await abrirAsAgendas(page, largura);
    await expect(linha(page, 'Precisa reconectar')).toBeVisible();
    // Só a linha: a lateral da Agenda já sobra 4 px na horizontal sem ela (a margem da lista de agendas).
    expect(await linha(page, 'Precisa reconectar').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: captura(`linha-reconectar-${largura}`) });
  });

  test(`linha na Agenda (${largura}): autorização que não terminou é dita`, async ({ page }) => {
    await abrir(page, conexao('NAO_TERMINOU'), { largura, rotas: NA_AGENDA, caminho: '/treinador/agenda' });
    await abrirAsAgendas(page, largura);
    await expect(linha(page, 'A conexão não terminou')).toBeVisible();
    expect(await linha(page, 'A conexão não terminou').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: captura(`linha-nao-terminou-${largura}`) });
  });

  test(`linha na Agenda (${largura}): com o recurso desligado ela não existe`, async ({ page }) => {
    const { pedidos } = await abrir(page, conexao('CONECTADA'), { largura, ligada: false, caminho: '/treinador/agenda' });
    await abrirAsAgendas(page, largura);
    await expect(page.getByRole('checkbox', { name: /Compromissos com alunos/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Google Agenda/ })).toHaveCount(0);
    expect(pedidos.filter((p) => p.caminho.startsWith('/agenda/google'))).toEqual([]);
  });

  test(`linha na Agenda (${largura}): quem não vê a Agenda (só as atualizações) não a tem`, async ({ page }) => {
    const { pedidos } = await abrir(page, conexao('CONECTADA'), { largura, permissoes: ['ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER'], caminho: '/treinador/agenda' });
    await expect(page.getByRole('radiogroup', { name: /Vis/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Google Agenda/ })).toHaveCount(0);
    expect(pedidos.filter((p) => p.caminho.startsWith('/agenda/google'))).toEqual([]);
  });
}

test('tela do Google no celular aberta direto (ou no retorno da autorização): a seta leva à Agenda', async ({ page }) => {
  await abrir(page, conexao('CONECTADA'), { largura: 390, rotas: NA_AGENDA });
  await botao(page, 'Voltar').click();
  await expect(page).toHaveURL(/\/treinador\/agenda$/);
});
