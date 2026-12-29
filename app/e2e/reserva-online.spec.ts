import { expect, test, type Page } from '@playwright/test';

import type { PerfilPublico } from '../src/api/profissionais';
import type { ConfiguracaoDaReserva, MinhaReserva, PaginaDaReserva } from '../src/api/reserva';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Reserva online (E6b): a reserva sem conta (horário, contato, código), o gerenciar pelo link do e-mail e a configuração do
 * membro. Capturas em `E2E_CAPTURAS` (fora do repositório). Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAPTURAS = process.env.E2E_CAPTURAS;

async function capturar(page: Page, nome: string) {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/reserva-${nome}.png`, fullPage: true });
}

const CODIGO = 'reservaFicticia_0001';
const CREDENCIAL = 'credencialFicticia_00000000000001';
const marca = { id: 'c0000000-0000-4000-8000-000000000001', nome: 'Equipe Aurora', corPrimaria: '#1D4ED8', fonteTitulo: 'PADRAO', temaPadrao: 'CLARO', logoUrl: null } as const;
const HORARIOS = ['2027-03-01T12:00:00Z', '2027-03-01T13:00:00Z', '2027-03-02T12:00:00Z'];
const PAGINA: PaginaDaReserva = {
  marca, profissional: 'Profissional Fictício', tipo: 'Avaliação inicial', duracaoMinutos: 60, local: 'Sala 1',
  fuso: 'America/Sao_Paulo', horarios: HORARIOS,
  ciencia: 'Seu nome, WhatsApp e e-mail vão para Equipe Aurora, para esta reserva e para o contato sobre ela.',
};
const MINHA: MinhaReserva = {
  marca, profissional: PAGINA.profissional, tipo: PAGINA.tipo, local: 'Sala 1', fuso: PAGINA.fuso, inicio: HORARIOS[0],
  fim: HORARIOS[1], cancelada: false, podeCancelar: true, remarcacoesRestantes: 3, horarios: HORARIOS.slice(1),
  inscricao: 'inscricaoFicticia_0001',
};
const CONFIG: ConfiguracaoDaReserva = {
  envioDisponivel: true,
  disponibilidade: { fuso: 'America/Sao_Paulo', janelas: [{ dia: 1, inicio: '08:00:00', fim: '12:00:00' }], excecoes: [], versao: 1 },
  links: [{
    id: 'l0000000-0000-4000-8000-000000000001', codigo: CODIGO, nome: 'Avaliação inicial', duracaoMinutos: 60, intervaloMinutos: 0,
    antecedenciaHoras: 12, diasAFrente: 14, local: 'Sala 1', revogado: false, versao: 1,
  }],
};

const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function abrirPublico(page: Page, caminho: string, { largura = 1280, escuro = false, extra = {} }: { largura?: number; escuro?: boolean; extra?: RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  if (escuro) await page.emulateMedia({ colorScheme: 'dark' });
  const api = await simularApi(page, {
    'GET /publico/agenda/{codigo}': { corpo: PAGINA },
    'POST /publico/agenda/{codigo}': { status: 202, corpo: { reserva: 'r0000000-0000-4000-8000-000000000001', validadeMinutos: 10 } },
    'POST /publico/agenda/{codigo}/confirmar': { corpo: { credencial: CREDENCIAL } },
    'POST /publico/agenda/gerenciar': { corpo: MINHA },
    'POST /publico/agenda/gerenciar/remarcar': { corpo: { ...MINHA, inicio: HORARIOS[2], fim: '2027-03-02T13:00:00Z', remarcacoesRestantes: 2 } },
    'POST /publico/agenda/gerenciar/cancelar': { corpo: { ...MINHA, cancelada: true, podeCancelar: false, remarcacoesRestantes: 0, horarios: [] } },
    ...extra,
  });
  await page.goto(caminho);
  return api;
}

for (const largura of [390, 1280]) {
  for (const escuro of [false, true]) {
    const tema = escuro ? 'escuro' : 'claro';
    test(`reservar sem conta com código por e-mail (${largura}px, ${tema})`, async ({ page }) => {
      const { pedidos, naoTratadas, errosDaPagina } = await abrirPublico(page, `/reservar/${CODIGO}`, { largura, escuro });
      await expect(page.getByRole('heading', { level: 1, name: 'Agendar com Profissional Fictício' })).toBeVisible();
      await page.getByRole('radio', { name: '09:00' }).click();
      await expect(page.getByText(PAGINA.ciencia)).toBeVisible();
      await page.getByRole('button', { name: 'Receber código por e-mail' }).click();
      await expect(page.getByText('Informe seu nome.')).toBeVisible();
      await page.getByRole('textbox', { name: 'Seu nome' }).fill('Pessoa Fictícia');
      await page.getByRole('textbox', { name: 'Seu WhatsApp' }).fill('45977776666');
      await page.getByRole('textbox', { name: 'Seu e-mail' }).fill('pessoa@exemplo.test');
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `escolha-${tema}-${largura}`);
      await page.getByRole('button', { name: 'Receber código por e-mail' }).click();
      await page.getByRole('textbox', { name: 'Código de 6 dígitos' }).fill('123456');
      await capturar(page, `codigo-${tema}-${largura}`);
      await page.getByRole('button', { name: 'Confirmar reserva' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Sua reserva' })).toBeVisible();
      await expect(page.getByText(/^Reserva confirmada\./)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Fazer minha inscrição' })).toBeVisible();
      await capturar(page, `confirmada-${tema}-${largura}`);
      const enviados = pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith(`/publico/agenda/${CODIGO}`));
      expect(enviados.map((p) => p.corpo)).toEqual([
        { inicio: HORARIOS[0], nome: 'Pessoa Fictícia', whatsapp: '(45) 97777-6666', email: 'pessoa@exemplo.test' },
        { reserva: 'r0000000-0000-4000-8000-000000000001', codigo: '123456' },
      ]);
      // A credencial nunca vai ao endereço.
      expect(page.url()).not.toContain(CREDENCIAL);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('o pedido de outro código substitui a própria retenção', async ({ page }) => {
  const { pedidos } = await abrirPublico(page, `/reservar/${CODIGO}`);
  await page.getByRole('radio', { name: '09:00' }).click();
  await page.getByRole('textbox', { name: 'Seu nome' }).fill('Pessoa Fictícia');
  await page.getByRole('textbox', { name: 'Seu WhatsApp' }).fill('45977776666');
  await page.getByRole('textbox', { name: 'Seu e-mail' }).fill('pessoa@exemplo.test');
  await page.getByRole('button', { name: 'Receber código por e-mail' }).click();
  await page.getByRole('button', { name: 'Voltar e pedir outro código' }).click();
  await page.getByRole('button', { name: 'Receber código por e-mail' }).click();
  await expect(page.getByRole('textbox', { name: 'Código de 6 dígitos' })).toBeVisible();
  const enviados = pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/publico/agenda/${CODIGO}`)
    .map((p) => (p.corpo as { anterior?: string }).anterior);
  expect(enviados).toEqual([undefined, 'r0000000-0000-4000-8000-000000000001']);
});

test('sem poder cancelar, a reserva manda falar com o profissional', async ({ page }) => {
  await abrirPublico(page, `/reservar/gerenciar#token=${CREDENCIAL}`, {
    largura: 390,
    extra: { 'POST /publico/agenda/gerenciar': { corpo: { ...MINHA, podeCancelar: false, remarcacoesRestantes: 0, horarios: [] } } },
  });
  await expect(page.getByText('Para mudar ou cancelar este horário, fale com o profissional.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar reserva' })).toHaveCount(0);
});

test('horário tomado volta à escolha com o aviso', async ({ page }) => {
  await abrirPublico(page, `/reservar/${CODIGO}`, {
    extra: { 'POST /publico/agenda/{codigo}': erroApi(409, 'Este horário acabou de ser ocupado. Escolha outro.', 'HORARIO_INDISPONIVEL') },
  });
  await page.getByRole('radio', { name: '09:00' }).click();
  await page.getByRole('textbox', { name: 'Seu nome' }).fill('Pessoa Fictícia');
  await page.getByRole('textbox', { name: 'Seu WhatsApp' }).fill('45977776666');
  await page.getByRole('textbox', { name: 'Seu e-mail' }).fill('pessoa@exemplo.test');
  await page.getByRole('button', { name: 'Receber código por e-mail' }).click();
  await expect(page.getByText('Este horário acabou de ser ocupado. Escolha outro.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Seu nome' })).toHaveCount(0);
});

test('o link do e-mail remarca e cancela, e sai do endereço', async ({ page }) => {
  const { pedidos, naoTratadas, errosDaPagina } = await abrirPublico(page, `/reservar/gerenciar#token=${CREDENCIAL}`, { largura: 390 });
  await expect(page.getByRole('heading', { level: 1, name: 'Sua reserva' })).toBeVisible();
  await expect.poll(() => page.url()).not.toContain('token');
  await page.getByRole('button', { name: 'Remarcar' }).click();
  await page.getByRole('radio', { name: /02\/03/ }).click();
  await page.getByRole('radio', { name: '09:00' }).click();
  await capturar(page, 'remarcar-claro-390');
  await page.getByRole('button', { name: 'Confirmar novo horário' }).click();
  await expect(page.getByText('Reserva remarcada.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar reserva' }).click();
  expect(pedidos.filter((p) => p.caminho.endsWith('/cancelar'))).toEqual([]);
  await page.getByRole('button', { name: 'Cancelar reserva' }).last().click();
  await expect(page.getByText('Reserva cancelada.')).toBeVisible();
  expect(pedidos.find((p) => p.caminho.endsWith('/remarcar'))?.corpo).toEqual({ credencial: CREDENCIAL, inicio: HORARIOS[2] });
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('do perfil profissional se chega à reserva', async ({ page }) => {
  const perfil: PerfilPublico = {
    codigo: 'perfilFicticio_0001', nome: PAGINA.profissional, apresentacao: null, formacao: null, especialidades: 'Musculação',
    atendeOnline: true, atendePresencial: false, cidade: null, uf: null, precoMensalCentavos: null, avaliacaoInicial: null,
    registroProfissional: null, registroConferidoEm: null, temFoto: false, fotoAtualizadaEm: null, temCapa: false, capaAtualizadaEm: null,
    temWhatsapp: false, planos: [], oferta: [],
    marca, codigoDaLoja: null, textoConsentimento: 'Autorizo o contato.',
    atendimentos: [{ codigo: CODIGO, nome: PAGINA.tipo, duracaoMinutos: 60 }],
  };
  const { naoTratadas, errosDaPagina } = await abrirPublico(page, `/profissionais/${perfil.codigo}`, {
    largura: 390, extra: { 'GET /publico/profissionais/{codigo}': { corpo: perfil } },
  });
  const link = page.getByRole('link', { name: `Agendar ${PAGINA.tipo}` });
  await expect(link).toBeVisible();
  await capturar(page, 'no-perfil-claro-390');
  await link.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Agendar com Profissional Fictício' })).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('link revogado dá página não encontrada', async ({ page }) => {
  await abrirPublico(page, `/reservar/${CODIGO}`, {
    extra: { 'GET /publico/agenda/{codigo}': erroApi(404, 'Link de agendamento inválido ou encerrado.', 'NAO_ENCONTRADO') },
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada.' })).toBeVisible();
});

/** Hoje fixo: o calendário e os dias que já passaram não dependem do dia em que o teste roda. */
const HOJE = '2027-01-04T12:00:00-03:00';

async function abrirConfiguracao(page: Page, { largura, tema = 'ESCURO', config = CONFIG, permissoes = ['AGENDA_LER', 'AGENDA_ALTERAR'], extra = {} }: {
  largura: number; tema?: 'CLARO' | 'ESCURO'; config?: ConfiguracaoDaReserva; permissoes?: string[]; extra?: RespostasApi;
}) {
  await page.clock.setFixedTime(new Date(HOJE));
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR.filter((p) => !p.startsWith('AGENDA_')), ...permissoes] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /agenda/reservas': { corpo: config },
    ...extra,
  });
  await page.goto('/treinador/reserva-online');
  await expect(page.getByRole('heading', { level: 1, name: 'Reserva online' })).toBeVisible();
  return api;
}

const hora = (page: Page, dia: string, qual: 'início' | 'fim', n = 1) => page.getByRole('textbox', { name: `${dia}, ${qual} do horário ${n}` });

for (const largura of [390, 1280, 1920, 2560]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`configuração: horários e link novo (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      const celular = largura === 390;
      const { pedidos, naoTratadas, errosDaPagina } = await abrirConfiguracao(page, {
        largura, tema, extra: {
          'PUT /agenda/reservas/disponibilidade': { corpo: { ...CONFIG.disponibilidade, janelas: [{ dia: 1, inicio: '08:00:00', fim: '12:00:00' }, { dia: 2, inicio: '14:00:00', fim: '18:00:00' }], versao: 2 } },
          'POST /agenda/reservas/links': { status: 201, corpo: CONFIG.links[0] },
        },
      });
      await expect(page.getByRole('button', { name: 'Salvar horários' })).toHaveCount(0);
      await page.getByRole('switch', { name: 'Atende: Terça' }).click();
      if (celular) await page.getByRole('button', { name: /^Ajustar Terça/ }).click();
      // O dia novo vem com os horários sugeridos: tira o da manhã e fica com o da tarde.
      await expect(hora(page, 'Terça', 'início')).toHaveValue('08:00');
      await page.getByRole('button', { name: 'Tirar Terça, horário 1' }).click();
      await hora(page, 'Terça', 'fim').fill('1800');
      await expect(hora(page, 'Terça', 'fim')).toHaveValue('18:00');
      if (celular) await page.getByRole('button', { name: 'Pronto' }).click();
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `horarios-${tema.toLowerCase()}-${largura}`);
      await page.getByRole('button', { name: 'Salvar horários' }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'PUT')?.corpo).toEqual({
        fuso: 'America/Sao_Paulo', excecoes: [], versao: 1,
        janelas: [{ dia: 1, inicio: '08:00', fim: '12:00' }, { dia: 2, inicio: '14:00', fim: '18:00' }],
      });
      await expect(page.getByRole('button', { name: 'Salvar horários' })).toHaveCount(0);

      if (celular) await page.getByRole('tab', { name: 'Links' }).click();
      await page.getByRole('button', { name: 'Novo link' }).click();
      const folha = page.getByRole('dialog', { name: 'Novo link' });
      await folha.getByRole('textbox', { name: 'Tipo de atendimento' }).fill('Retorno');
      await folha.getByRole('radio', { name: '45 min' }).click();
      await expect(folha.getByText('08:00 · 08:45 · 09:30 · 10:15 · 11:00')).toBeVisible();
      await capturar(page, `link-${tema.toLowerCase()}-${largura}`);
      await folha.getByRole('button', { name: 'Criar link' }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/agenda/reservas/links')?.corpo)
        .toEqual({ nome: 'Retorno', duracaoMinutos: 45, intervaloMinutos: 0, antecedenciaHoras: 12, diasAFrente: 14, local: null });
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('copiar a segunda para os outros dias e descartar volta ao que estava salvo', async ({ page }) => {
  await abrirConfiguracao(page, { largura: 1280 });
  await page.getByRole('button', { name: 'Copiar Segunda para outros dias' }).click();
  const folha = page.getByRole('dialog', { name: /^Copiar segunda para/ });
  await expect(folha.getByRole('checkbox', { name: 'Sábado' })).not.toBeChecked();
  await folha.getByRole('button', { name: 'Copiar para 4 dias' }).click();
  await expect(hora(page, 'Sexta', 'fim')).toHaveValue('12:00');
  await expect(page.getByText('20 h por semana')).toBeVisible();
  await page.getByRole('button', { name: 'Descartar as alterações dos horários' }).click();
  await expect(hora(page, 'Sexta', 'fim')).toHaveCount(0);
  await expect(page.getByText('4 h por semana')).toBeVisible();
});

test('horário errado não é enviado, e sair com alteração pergunta antes', async ({ page }) => {
  const { pedidos } = await abrirConfiguracao(page, { largura: 1280 });
  await hora(page, 'Segunda', 'fim').fill('0700');
  await expect(page.getByText('O fim precisa ser depois do início.')).toBeVisible();
  await page.getByRole('button', { name: 'Salvar horários' }).click();
  await expect(page.getByText('Confira os horários marcados.')).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
  await page.getByRole('link', { name: 'Alunos', exact: true }).first().click();
  await expect(page.getByText('Sair sem salvar?')).toBeVisible();
});

test('dias sem atendimento gravam na hora, com os horários salvos, e o rascunho dos horários continua', async ({ page }) => {
  const { pedidos } = await abrirConfiguracao(page, {
    largura: 1920, config: { ...CONFIG, disponibilidade: { ...CONFIG.disponibilidade, excecoes: [{ de: '2026-12-24', ate: '2027-01-02' }] } },
    extra: { 'PUT /agenda/reservas/disponibilidade': { corpo: { ...CONFIG.disponibilidade, excecoes: [{ de: '2027-01-18', ate: '2027-01-22' }], versao: 2 } } },
  });
  // O recesso que já passou não aparece mais.
  await expect(page.getByText('Férias, feriados e folgas aparecem aqui.')).toBeVisible();
  await hora(page, 'Segunda', 'fim').fill('1100');
  await page.getByRole('button', { name: 'Adicionar dias sem atendimento' }).click();
  const folha = page.getByRole('dialog', { name: 'Dias sem atendimento' });
  await folha.getByRole('button', { name: /^Segunda, 18\/01\/2027/ }).click();
  await folha.getByRole('button', { name: /^Sexta, 22\/01\/2027/ }).click();
  await expect(folha.getByText('18/01/2027 a 22/01/2027 · 5 dias sem horários no link')).toBeVisible();
  await capturar(page, 'dias-sem-1920');
  await folha.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await expect.poll(() => pedidos.find((p) => p.metodo === 'PUT')?.corpo).toEqual({
    fuso: 'America/Sao_Paulo', versao: 1, janelas: [{ dia: 1, inicio: '08:00:00', fim: '12:00:00' }], excecoes: [{ de: '2027-01-18', ate: '2027-01-22' }],
  });
  await expect(page.getByRole('button', { name: 'Remover 18/01/2027 a 22/01/2027' })).toBeVisible();
  await expect(hora(page, 'Segunda', 'fim')).toHaveValue('11:00');
  await page.getByRole('button', { name: 'Salvar horários' }).click();
  await expect.poll(() => pedidos.filter((p) => p.metodo === 'PUT')[1]?.corpo).toMatchObject({ versao: 2, excecoes: [{ de: '2027-01-18', ate: '2027-01-22' }] });
});

test('conflito com outra aba: avisa e mantém o que foi digitado', async ({ page }) => {
  await abrirConfiguracao(page, {
    largura: 1280, extra: { 'PUT /agenda/reservas/disponibilidade': erroApi(409, 'Outra aba alterou estes dados.', 'CONFLITO_EDICAO') },
  });
  await hora(page, 'Segunda', 'fim').fill('1100');
  await page.getByRole('button', { name: 'Salvar horários' }).click();
  await expect(page.getByText(/O que você digitou continua aqui/)).toBeVisible();
  await expect(hora(page, 'Segunda', 'fim')).toHaveValue('11:00');
});

test('primeira vez: os passos e o link esperando os horários; sem permissão, só leitura', async ({ page }) => {
  const vazia: ConfiguracaoDaReserva = { envioDisponivel: true, disponibilidade: { fuso: 'America/Sao_Paulo', janelas: [], excecoes: [], versao: null }, links: [] };
  await abrirConfiguracao(page, { largura: 1280, config: vazia });
  await expect(page.getByText('Ligue os dias em que atende')).toBeVisible();
  await expect(page.getByText('Salve seus horários e crie o primeiro.')).toBeVisible();
  await capturar(page, 'primeira-vez-1280');
});

test('sem AGENDA_ALTERAR: só leitura', async ({ page }) => {
  await abrirConfiguracao(page, { largura: 1280, permissoes: ['AGENDA_LER'] });
  await expect(page.getByText('08:00 às 12:00')).toBeVisible();
  await expect(page.getByRole('switch')).toHaveCount(0);
  for (const nome of ['Novo link', 'Adicionar dias sem atendimento', 'Mais ações de Avaliação inicial']) await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Copiar link de Avaliação inicial' })).toBeVisible();
});
