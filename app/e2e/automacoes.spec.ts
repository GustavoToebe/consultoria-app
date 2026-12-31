import { expect, test, type Page } from '@playwright/test';

import type { EuResponse } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { ALUNO, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';
import { historicoAssentado } from './historico';
import { MENSAGENS, PARA_REVISAR, REGRAS, ROTAS_AUTOMACOES } from './sem-faixa-vazia/dados-b/automacoes';

/**
 * Automações (passo 3A, `docs/planos/registro-e-acompanhamento-21-12.md`): a caixa da equipe, as regras (nada ligado sem confirmar)
 * e as mensagens do aluno. API simulada, só dados fictícios. `E2E_CAPTURAS=<pasta>` grava as capturas.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PERMISSOES = [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'REGISTRO_REAGIR', 'MARCA_ALTERAR'];
const ADMIN = { id: 'p-adm', nome: 'Administrador', acessoTotal: true } as EuResponse['perfil'];
const LARGURAS = [390, 1280, 1366, 1920, 2560, 3440];

const foto = async (page: Page, nome: string) => {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png`, fullPage: true });
};
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const gravacoes = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.metodo !== 'GET' && p.caminho.startsWith('/automacoes'));

async function abrirEquipe(page: Page, largura: number, caminho = '/treinador/automacoes', outras: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, perfil: ADMIN })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...ROTAS_AUTOMACOES,
    'POST /automacoes/entregas/en1/enviar': { corpo: { ...PARA_REVISAR[1], situacao: 'ENVIADA' } },
    'POST /automacoes/regras/rg2/ativar': { corpo: { ...REGRAS[1], ativa: true } },
    'POST /automacoes/regras': { corpo: { ...REGRAS[1], id: 'rg9' } },
    'POST /automacoes/regras/rg9/ativar': { corpo: { ...REGRAS[1], id: 'rg9', ativa: true } },
    'GET /automacoes/regras/rg9/proximos': { corpo: { itens: [], total: 0, fora: [] } },
    'GET /alunos': { corpo: { itens: [{ id: 'a1', nome: 'Ana Fictícia' }, { id: 'a2', nome: 'Bruno Fictício' }], total: 2 } },
    'PUT /automacoes/regras/rg1': { corpo: { ...REGRAS[0], ativa: false, versao: 2 } },
    ...outras,
  });
  await page.goto(caminho);
  await expect(page.getByRole('heading', { level: 1, name: 'Automações' })).toBeVisible();
  return api;
}

for (const largura of LARGURAS) {
  test(`Automações em ${largura} px: caixa, regras e prévia sem rolagem lateral`, async ({ page }) => {
    const api = await abrirEquipe(page, largura);
    await expect(page.getByText('Consegui treinar três vezes.')).toBeVisible();
    await expect(page.getByText('Resposta nova')).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `automacoes-revisar-${largura}`);
    await page.goto('/treinador/automacoes?aba=regras');
    await expect(page.getByText('Pergunta da semana').first()).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `automacoes-regras-${largura}`);
    await page.getByRole('button', { name: 'Nova automação' }).click();
    const folha = page.getByRole('dialog', { name: 'Nova automação' });
    await expect(folha.getByRole('button')).toHaveCount(9);
    await foto(page, `automacoes-modelos-${largura}`);
    await folha.getByRole('button', { name: 'Boas-vindas' }).click();
    await expect(folha.getByText('Modelo: Boas-vindas')).toBeVisible();
    await expect(folha.getByText(/^Oi, Ana! Que bom ter você aqui na /)).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `automacoes-nova-${largura}`);
    expect(gravacoes(api.pedidos)).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const [largura, tema] of [[390, 'CLARO'], [390, 'ESCURO'], [1280, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`quem recebe o quê e quando em ${largura} px (${tema}): destinatários, dois avisos e motivo do não envio`, async ({ page }) => {
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
    const api = await abrirEquipe(page, largura, '/treinador/automacoes?aba=regras');
    await expect(page.getByText('Quem recebe', { exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Ver destinatários de Aluno sem treinar' }).click();
    await expect(page.getByText('Aluno Previsto 01 · 20/10/2026, se não treinar até lá')).toBeVisible();
    await expect(page.getByText('Não recebem: 2 sem acesso ao app.')).toBeVisible();
    await foto(page, `automacoes-destinatarios-${largura}-${tema}`);
    await page.getByRole('button', { name: 'Pausar Aluno sem treinar' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('button', { name: 'Ligar Boas-vindas' }).click();
    const dialogo = page.getByRole('alertdialog', { name: 'Ligar a automação?' });
    await expect(dialogo.getByText('Não recebem: 3 já entraram no app.')).toBeVisible();
    await foto(page, `automacoes-ligar-${largura}-${tema}`);
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('radio', { name: 'Histórico' }).or(page.getByRole('button', { name: 'Histórico', exact: true })).first().click();
    await expect(page.getByText(/a ausência foi encerrada/)).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `automacoes-historico-${largura}-${tema}`);
    expect(gravacoes(api.pedidos)).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('falha da regra aparece no painel e dois canais para a mesma ausência pedem escolha', async ({ page }) => {
  await page.addInitScript(() => { window.open = () => window; });
  const api = await abrirEquipe(page, 390, '/treinador/automacoes', {
    'GET /automacoes/regras': { corpo: [{ ...REGRAS[0], ativa: false }, { ...REGRAS[2], falhouEm: '2026-10-18T12:00:00Z' }] },
  });
  await expect(page.getByText('Uma automação falhou')).toBeVisible();
  await page.getByRole('button', { name: 'Abrir no WhatsApp' }).first().click();
  await page.getByRole('button', { name: 'Enviar no app' }).first().click();
  const doisCanais = page.getByRole('alertdialog', { name: 'Enviar também no app?' });
  await expect(doisCanais).toBeVisible();
  await doisCanais.getByRole('button', { name: 'Cancelar' }).click();
  // Trocar de aba desmonta o cartão: a lembrança de que o WhatsApp foi aberto fica.
  await page.getByRole('radio', { name: 'Histórico' }).or(page.getByRole('button', { name: 'Histórico', exact: true })).first().click();
  await expect(page.getByText(/a ausência foi encerrada/)).toBeVisible();
  await page.getByRole('radio', { name: 'Para revisar' }).or(page.getByRole('button', { name: 'Para revisar', exact: true })).first().click();
  await page.getByRole('button', { name: 'Enviar no app' }).first().click();
  await expect(doisCanais).toBeVisible();
  await doisCanais.getByRole('button', { name: 'Cancelar' }).click();
  await historicoAssentado(page);
  await page.goto('/treinador/automacoes?aba=regras');
  await page.getByRole('button', { name: 'Ligar Aluno sem treinar' }).click();
  const ligar = page.getByRole('alertdialog', { name: 'Ligar a automação?' });
  await expect(ligar.getByRole('button', { name: 'Ligar os dois' })).toBeVisible();
  await expect(ligar.getByText(/Aviso para quem sumiu também está ligado/)).toBeVisible();
  await foto(page, 'automacoes-ligar-dois-avisos-390');
  expect(gravacoes(api.pedidos)).toEqual([]);
});

test('sem conferir o aviso para quem sumiu, "Ligar" fica bloqueado até tentar de novo', async ({ page }) => {
  const api = await abrirEquipe(page, 390, '/treinador/automacoes?aba=regras', {
    'GET /automacoes/regras': { corpo: [{ ...REGRAS[0], ativa: false }] },
    'GET /reengajamento/configuracao': { status: 500, corpo: { mensagem: 'Falha fictícia.' } },
  });
  await page.getByRole('button', { name: 'Ligar Aluno sem treinar' }).click();
  const ligar = page.getByRole('alertdialog', { name: 'Ligar a automação?' });
  await expect(ligar.getByText(/Não foi possível conferir o Aviso para quem sumiu\./)).toBeVisible();
  // Desabilitado, o nome acessível do botão leva o motivo.
  await expect(ligar.getByRole('button', { name: /^Ligar\. Não foi possível conferir/ })).toBeDisabled();
  await foto(page, 'automacoes-ligar-sem-conferir-390');
  await page.route('**/api/reengajamento/configuracao', (rota) => rota.fulfill({ json: { ligado: false, dias: 7, texto: 'Oi.', versao: 1 } }));
  await ligar.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(ligar.getByRole('button', { name: 'Ligar', exact: true })).toBeEnabled();
  expect(gravacoes(api.pedidos)).toEqual([]);
});

test('enviar o aviso revisado e ligar uma regra só com confirmação', async ({ page }) => {
  const api = await abrirEquipe(page, 1280);
  await page.getByRole('button', { name: 'Enviar no app' }).first().click();
  await expect.poll(() => gravacoes(api.pedidos).map((p) => p.caminho)).toEqual(['/automacoes/entregas/en1/enviar']);
  await page.goto('/treinador/automacoes?aba=regras');
  await page.getByRole('button', { name: 'Ligar Boas-vindas' }).click();
  const dialogo = page.getByRole('alertdialog', { name: 'Ligar a automação?' });
  await expect(dialogo).toBeVisible();
  expect(gravacoes(api.pedidos)).toHaveLength(1);
  await dialogo.getByRole('button', { name: 'Ligar' }).click();
  await expect.poll(() => gravacoes(api.pedidos).at(-1)?.caminho).toBe('/automacoes/regras/rg2/ativar');
});

for (const largura of [390, 1280]) {
  test(`editar uma regra ligada em ${largura} px avisa que ela desliga`, async ({ page }) => {
    const api = await abrirEquipe(page, largura, '/treinador/automacoes?aba=regras');
    await page.getByRole('button', { name: 'Editar Aluno sem treinar' }).click();
    const aviso = page.getByText(/^Salvar desliga esta automação/);
    await expect(page.getByRole('textbox', { name: 'Mensagem' })).toBeVisible();
    await expect(aviso).toHaveCount(0);
    await page.getByRole('textbox', { name: 'Mensagem' }).fill('Oi, {primeiro_nome}! Outro texto.');
    await expect(aviso).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `automacoes-editar-ligada-${largura}`);
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Automação salva e desligada. Ligue de novo para voltar a valer.')).toBeVisible();
    expect(gravacoes(api.pedidos).map((p) => p.caminho)).toEqual(['/automacoes/regras/rg1']);
    expect(api.errosDaPagina).toEqual([]);
  });
}

const NOVA = (page: Page) => page.getByRole('dialog', { name: 'Nova automação' });
async function abrirModelo(page: Page, modelo: string) {
  await page.getByRole('button', { name: 'Nova automação' }).click();
  await NOVA(page).getByRole('button', { name: new RegExp(`^${modelo},`) }).click();
  await expect(NOVA(page).getByText(`Modelo: ${modelo}`)).toBeVisible();
}

const COMUM = { dias: null, diaDaSemana: null, hora: 9, modo: 'AUTOMATICO', publico: 'TODOS', tagId: null, alunos: [], versao: null };
const CORPOS = {
  'Aluno sumido': { ...COMUM, nome: 'Aluno sem treinar', evento: 'SEM_TREINO', dias: 7, modo: 'REVISAR',
    texto: 'Oi, {primeiro_nome}! Não vi treino seu nos últimos {dias} dias. Está tudo bem? Me conta se posso ajustar alguma coisa.' },
  'Chamar de volta': { ...COMUM, nome: 'Chamar de volta', evento: 'SEM_TREINO', dias: 14,
    texto: 'Oi, {primeiro_nome}! Sentimos sua falta. Quando quiser voltar, é só abrir o app.' },
  'Boas-vindas': { ...COMUM, nome: 'Boas-vindas', evento: 'BOAS_VINDAS',
    texto: 'Oi, {primeiro_nome}! Que bom ter você aqui na {consultoria}. Qualquer dúvida, é só responder por aqui.' },
  'Elogio por treino': { ...COMUM, nome: 'Treino concluído', evento: 'TREINO_CONCLUIDO', texto: 'Boa, {primeiro_nome}! Treino concluído. Continue assim.' },
  'Pergunta da semana': { ...COMUM, nome: 'Pergunta da semana', evento: 'PERGUNTA_SEMANAL', diaDaSemana: 5, hora: 18,
    texto: '{primeiro_nome}, como foi sua semana de treino? Responda por aqui: só a equipe vê.' },
  'Aniversário': { ...COMUM, nome: 'Aniversário', evento: 'ANIVERSARIO', texto: 'Feliz aniversário, {primeiro_nome}! Um abraço da equipe {consultoria}.' },
};

test('cada modelo abre preenchido e salva o corpo de sempre; "Deixar desligada" não liga', async ({ page }) => {
  const api = await abrirEquipe(page, 1280, '/treinador/automacoes?aba=regras');
  for (const [modelo, corpo] of Object.entries(CORPOS)) {
    await abrirModelo(page, modelo);
    await expect(NOVA(page).getByText('Nasce desligada. Você liga em seguida.')).toBeVisible();
    await NOVA(page).getByRole('button', { name: 'Salvar' }).click();
    const pergunta = page.getByRole('alertdialog', { name: 'Ligar a automação?' });
    await pergunta.getByRole('button', { name: 'Deixar desligada' }).click();
    await expect(pergunta).toHaveCount(0);
    expect(gravacoes(api.pedidos).at(-1)).toMatchObject({ metodo: 'POST', caminho: '/automacoes/regras', corpo });
  }
  expect(gravacoes(api.pedidos).map((p) => p.caminho)).toEqual(Object.keys(CORPOS).map(() => '/automacoes/regras'));
});

for (const largura of [390, 1280]) {
  test(`criar pela aba Para revisar em ${largura} px e "Ligar agora" chama a rota de ligar`, async ({ page }) => {
    const api = await abrirEquipe(page, largura);
    await abrirModelo(page, 'Boas-vindas');
    await NOVA(page).getByRole('button', { name: 'Salvar' }).click();
    const pergunta = page.getByRole('alertdialog', { name: 'Ligar a automação?' });
    await expect(pergunta.getByText(/^A partir de agora os alunos do público recebem a mensagem/)).toBeVisible();
    await expect(page).toHaveURL(/aba=regras/);
    expect(gravacoes(api.pedidos).map((p) => p.caminho)).toEqual(['/automacoes/regras']);
    await foto(page, `automacoes-ligar-${largura}`);
    await pergunta.getByRole('button', { name: 'Ligar agora' }).click();
    await expect.poll(() => gravacoes(api.pedidos).at(-1)?.caminho).toBe('/automacoes/regras/rg9/ativar');
    await expect(page.getByText('Automação ligada.')).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`trocar de modelo e Esc em ${largura} px perguntam antes de apagar o que foi escrito`, async ({ page }) => {
    const api = await abrirEquipe(page, largura, '/treinador/automacoes?aba=regras');
    await abrirModelo(page, 'Boas-vindas');
    // Sem mudança, troca direto.
    await NOVA(page).getByRole('button', { name: 'Trocar modelo' }).click();
    await NOVA(page).getByRole('button', { name: /^Aniversário,/ }).click();
    const mensagem = NOVA(page).getByRole('textbox', { name: 'Mensagem' });
    await mensagem.fill('Parabéns!');
    await NOVA(page).getByRole('button', { name: 'Trocar modelo' }).click();
    const troca = page.getByRole('alertdialog', { name: 'Trocar de modelo?' });
    await troca.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(mensagem).toHaveValue('Parabéns!');
    await page.keyboard.press('Escape');
    const saida = page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
    await saida.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(mensagem).toHaveValue('Parabéns!');
    await NOVA(page).getByRole('button', { name: 'Trocar modelo' }).click();
    await troca.getByRole('button', { name: 'Trocar e apagar' }).click();
    await expect(NOVA(page).getByText('O que você quer automatizar?')).toBeVisible();
    await NOVA(page).getByRole('button', { name: /^Do zero,/ }).click();
    await expect(mensagem).toHaveValue('');
    await expect(NOVA(page).getByRole('textbox', { name: 'Nome (só a equipe vê)' })).toHaveValue('Sem treinar');
    expect(gravacoes(api.pedidos)).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`"Primeiro nome" entra no cursor em ${largura} px, e a prévia e o resumo acompanham`, async ({ page }) => {
    const api = await abrirEquipe(page, largura, '/treinador/automacoes?aba=regras');
    await abrirModelo(page, 'Do zero');
    const mensagem = NOVA(page).getByRole('textbox', { name: 'Mensagem' });
    await mensagem.fill('Oi, ! Tudo bem?');
    await mensagem.press('Home');
    for (let i = 0; i < 4; i++) await mensagem.press('ArrowRight');
    await NOVA(page).getByRole('button', { name: 'Primeiro nome' }).click();
    await expect(mensagem).toHaveValue('Oi, {primeiro_nome}! Tudo bem?');
    await expect(NOVA(page).getByText('Oi, Ana! Tudo bem?', { exact: true })).toBeVisible();
    await expect(NOVA(page).getByText('30 de 500')).toBeVisible();
    // O foco volta ao campo, depois do código.
    await page.keyboard.type('!');
    await expect(mensagem).toHaveValue('Oi, {primeiro_nome}!! Tudo bem?');
    await expect(NOVA(page).getByText('Quando: 7 dias sem treinar, a partir das 9h')).toBeVisible();
    await NOVA(page).getByRole('textbox', { name: 'Dias sem treinar' }).fill('10');
    await expect(NOVA(page).getByText('Quando: 10 dias sem treinar, a partir das 9h')).toBeVisible();
    await expect(NOVA(page).getByText('Como sai: você revisa antes')).toBeVisible();
    await NOVA(page).getByRole('radio', { name: 'Envia sozinho' }).click();
    await expect(NOVA(page).getByText('Como sai: envia sozinho')).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`salvar com falta leva o foco ao primeiro campo com erro em ${largura} px`, async ({ page }) => {
    const api = await abrirEquipe(page, largura, '/treinador/automacoes?aba=regras');
    await abrirModelo(page, 'Do zero');
    const dias = NOVA(page).getByRole('textbox', { name: 'Dias sem treinar' });
    const salvar = NOVA(page).getByRole('button', { name: 'Salvar' });
    await dias.fill('0');
    await NOVA(page).getByRole('radio', { name: 'Uma turma' }).click();
    await NOVA(page).getByRole('textbox', { name: 'Nome (só a equipe vê)' }).focus();
    await salvar.click();
    await expect(dias).toBeFocused();
    await expect(dias).toBeInViewport();
    await dias.fill('5');
    await expect(NOVA(page).getByText('Informe de 1 a 365 dias.')).toHaveCount(0);
    await salvar.click();
    const turma = NOVA(page).getByRole('button', { name: /^Turma \(tag\)/ });
    await expect(turma).toBeFocused();
    await expect(turma).toBeInViewport();
    await foto(page, `automacoes-erro-${largura}`);
    await NOVA(page).getByRole('radio', { name: 'Todos' }).click();
    await salvar.click();
    await expect(NOVA(page).getByRole('textbox', { name: 'Mensagem' })).toBeFocused();
    expect(gravacoes(api.pedidos)).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`a janela não muda de tamanho em ${largura} px, com o rodapé à vista e as colunas alinhadas`, async ({ page }) => {
    await abrirEquipe(page, largura, '/treinador/automacoes?aba=regras');
    await abrirModelo(page, 'Do zero');
    const folha = NOVA(page);
    const medidas = async () => {
      await expect(folha.getByRole('button', { name: 'Salvar' })).toBeInViewport({ ratio: 1 });
      expect(await semRolagemLateral(page)).toBe(true);
      return folha.boundingBox();
    };
    const antes = await medidas();
    const escolherEvento = async (de: string, para: string) => {
      await folha.getByRole('button', { name: `Evento: ${de}. Escolher.` }).click();
      await page.getByRole('option', { name: para }).click();
      expect(await medidas()).toEqual(antes);
    };
    await escolherEvento('Sem treinar', 'Pergunta semanal');
    await expect(folha.getByRole('button', { name: 'Dia da semana: Sexta. Escolher.' })).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Dias sem treinar' })).toHaveCount(0);
    await escolherEvento('Pergunta semanal', 'Aniversário');
    await expect(folha.getByRole('textbox', { name: 'Nome (só a equipe vê)' })).toHaveValue('Aniversário');
    for (const opcao of ['Uma turma', 'Alunos escolhidos', 'Todos', 'Envia sozinho']) {
      await folha.getByRole('radio', { name: opcao }).click();
      expect(await medidas()).toEqual(antes);
    }
    if (largura < 768) return;
    const formulario = await folha.getByText('Modelo: Do zero').boundingBox();
    const previa = await folha.getByRole('group', { name: 'Como o aluno recebe' }).boundingBox();
    expect(previa!.x).toBeGreaterThan(formulario!.x);
    // À vista também com o formulário rolado até o fim.
    await folha.getByRole('textbox', { name: 'Nome (só a equipe vê)' }).focus();
    await expect(folha.getByRole('group', { name: 'Como o aluno recebe' })).toBeInViewport({ ratio: 1 });
    await expect(folha.getByRole('group', { name: 'Resumo' })).toBeInViewport({ ratio: 1 });
  });

  test(`lista em ${largura} px: a mensagem com o exemplo e, vazia, os cartões de modelo`, async ({ page }) => {
    const api = await abrirEquipe(page, largura, '/treinador/automacoes?aba=regras');
    await expect(page.getByText(/^Oi, Ana! Não vi treino seu nos últimos 7 dias/)).toBeVisible();
    await expect(page.getByText('{primeiro_nome}')).toHaveCount(0);
    await page.route('**/api/automacoes/regras', (rota) => rota.fulfill({ json: [] }));
    await page.goto('/treinador/automacoes?aba=regras');
    const modelos = page.getByRole('group', { name: 'O que você quer automatizar?' });
    await expect(modelos.getByRole('button')).toHaveCount(7);
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `automacoes-vazia-${largura}`);
    await modelos.getByRole('button', { name: /^Boas-vindas,/ }).click();
    await expect(NOVA(page).getByText('Modelo: Boas-vindas')).toBeVisible();
    expect(gravacoes(api.pedidos)).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`Mensagens do aluno em ${largura} px: abre como lida e responde`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await fixarHoje(page);
    const api = await simularApi(page, {
      ...(await sessao(page, ALUNO)),
      'GET /aluno/mensagens': { corpo: MENSAGENS },
      'POST /aluno/mensagens/en3/lida': { status: 204 },
      'POST /aluno/mensagens/en3/respostas': { corpo: MENSAGENS[0] },
    });
    await page.goto('/aluno/mensagens');
    await expect(page.getByRole('heading', { level: 1, name: 'Mensagens' })).toBeVisible();
    await expect(page.getByText('Como foi sua semana de treino?')).toBeVisible();
    await foto(page, `mensagens-do-aluno-${largura}`);
    await page.getByRole('textbox', { name: 'Sua resposta' }).first().fill('Volto amanhã.');
    await page.getByRole('button', { name: 'Responder' }).first().click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/aluno/mensagens')).map((p) => p.caminho))
      .toEqual(['/aluno/mensagens/en3/lida', '/aluno/mensagens/en3/respostas']);
    expect(api.errosDaPagina).toEqual([]);
  });
}
