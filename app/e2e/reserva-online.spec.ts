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

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`configuração: horários e links (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
      const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR'] })),
        'GET /inscricoes': { corpo: { itens: [], total: 0 } },
        'GET /agenda/reservas': { corpo: CONFIG },
        'PUT /agenda/reservas/disponibilidade': { corpo: { ...CONFIG.disponibilidade, versao: 2 } },
        'POST /agenda/reservas/links': { status: 201, corpo: CONFIG.links[0] },
      });
      await page.goto('/treinador/reserva-online');
      await expect(page.getByRole('heading', { level: 1, name: 'Reserva online' })).toBeVisible();
      await expect(page.getByText(/O link também aparece no seu perfil profissional/)).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Segunda' })).toHaveValue('08:00-12:00');
      await page.getByRole('textbox', { name: 'Terça' }).fill('14:00-18:00');
      await page.getByRole('button', { name: 'Salvar horários' }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'PUT')?.corpo).toEqual({
        fuso: 'America/Sao_Paulo', excecoes: [], versao: 1,
        janelas: [{ dia: 1, inicio: '08:00', fim: '12:00' }, { dia: 2, inicio: '14:00', fim: '18:00' }],
      });
      await page.getByRole('button', { name: 'Novo link' }).click();
      await page.getByRole('textbox', { name: 'Tipo de atendimento' }).fill('Retorno');
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `configuracao-${tema.toLowerCase()}-${largura}`);
      await page.getByRole('button', { name: 'Criar link' }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/agenda/reservas/links')?.corpo)
        .toMatchObject({ nome: 'Retorno', duracaoMinutos: 60 });
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}
