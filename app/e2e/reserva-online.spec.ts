import { expect, test, type Page } from '@playwright/test';

import type { PerfilPublico } from '../src/api/profissionais';
import type { ConfiguracaoDaReserva, Disponibilidade, LinkDeReserva, LinkDeReservaCorpo, MinhaReserva, PaginaDaReserva } from '../src/api/reserva';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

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
    registroProfissional: null, registroConferidoEm: null, temFoto: false, fotoAtualizadaEm: null, temCapa: false, capaAtualizadaEm: null, endereco: null,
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

// ---- Configuração do membro ----

const MEMBRO = [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR'];

/** A tela com um servidor de mentira que guarda o que recebeu: a versão sobe a cada gravação e a versão antiga dá 409. */
async function abrirConfiguracao(page: Page, inicial: ConfiguracaoDaReserva, { largura = 1280, altura = 900, tema = 'CLARO', permissoes = MEMBRO, extra = {} }: {
  largura?: number; altura?: number; tema?: 'CLARO' | 'ESCURO'; permissoes?: string[]; extra?: RespostasApi;
} = {}) {
  const servidor = { atual: inicial };
  await page.setViewportSize({ width: largura, height: altura });
  await page.clock.setFixedTime(new Date('2026-12-29T12:00:00-03:00'));
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /agenda/reservas': (_, route) => json(route, servidor.atual),
    'PUT /agenda/reservas/disponibilidade': (pedido, route) => {
      const corpo = pedido.corpo as Disponibilidade;
      if (corpo.versao !== servidor.atual.disponibilidade.versao) {
        const { status, corpo: erro } = erroApi(409, 'Estes horários foram alterados em outro lugar.', 'CONFLITO_EDICAO');
        return json(route, erro, status);
      }
      servidor.atual = { ...servidor.atual, disponibilidade: { ...corpo, versao: (corpo.versao ?? 0) + 1 } };
      return json(route, servidor.atual.disponibilidade);
    },
    'POST /agenda/reservas/links': (pedido, route) => {
      const link: LinkDeReserva = { ...(pedido.corpo as LinkDeReservaCorpo), id: `l0000000-0000-4000-8000-00000000000${servidor.atual.links.length + 1}`, codigo: 'reservaFicticia_0002', revogado: false, versao: 1 };
      servidor.atual = { ...servidor.atual, links: [...servidor.atual.links, link] };
      return json(route, link, 201);
    },
    ...extra,
  });
  await page.goto('/treinador/reserva-online');
  await expect(page.getByRole('heading', { level: 1, name: 'Reserva online' })).toBeVisible();
  const gravados = () => api.pedidos.filter((p) => p.metodo === 'PUT').map((p) => p.corpo as Disponibilidade);
  return { ...api, servidor, gravados };
}
const VAZIA: ConfiguracaoDaReserva = { envioDisponivel: true, disponibilidade: { fuso: 'America/Sao_Paulo', janelas: [], excecoes: [], versao: null }, links: [] };
const MANHA = { inicio: '08:00', fim: '12:00' };
const TARDE = { inicio: '14:00', fim: '18:00' };
/**
 * No celular a tela tem abas; no computador tudo está à vista. Decide pela largura: as abas só aparecem depois da carga, e
 * perguntar se já existem pulava o clique em silêncio. No celular o próprio clique espera a aba.
 */
const irPara = async (page: Page, aba: string) => { if (page.viewportSize()!.width === 390) await page.getByRole('tab', { name: aba, exact: true }).click(); };

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`configuração: horários e links (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      const nome = `${tema.toLowerCase()}-${largura}`;
      const { pedidos, naoTratadas, errosDaPagina, gravados } = await abrirConfiguracao(page, CONFIG, { largura, tema });
      const celular = largura === 390;
      await expect(page.getByText('4 h por semana')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Salvar horários' })).toHaveCount(0);
      await capturar(page, `configuracao-${nome}`);

      // Ligar a terça traz o horário padrão; a segunda ganha mais um horário e vai para a quarta.
      await page.getByRole('switch', { name: 'Atender terça' }).click();
      await expect(page.getByText('12 h por semana')).toBeVisible();
      if (celular) {
        await page.getByRole('button', { name: /^Segunda: 08:00 às 12:00/ }).click();
        const dia = page.getByRole('dialog', { name: 'Segunda' });
        await dia.getByRole('button', { name: 'Outro horário' }).click();
        await expect(dia.getByRole('textbox', { name: 'Início, Segunda, horário 2' })).toHaveValue('14:00');
        await expect(dia.getByText('8 h', { exact: true })).toBeVisible();
        await capturar(page, `dia-${nome}`);
        await dia.getByRole('button', { name: 'Copiar para outros dias' }).click();
      } else {
        await expect(page.getByRole('combobox', { name: 'Início, Segunda' })).toHaveValue('08:00');
        await page.getByRole('button', { name: 'Adicionar horário, Segunda' }).click();
        await page.getByRole('button', { name: 'Copiar segunda para outros dias' }).click();
      }
      const copiar = page.getByRole('dialog', { name: 'Copiar a segunda para' });
      await expect(copiar.getByText('Agora: 08:00 às 12:00 · 14:00 às 18:00')).toBeVisible();
      await copiar.getByRole('radio', { name: 'Seg a sex' }).click();
      await expect(copiar.getByRole('button', { name: 'Copiar para 4 dias' })).toBeVisible();
      await capturar(page, `copiar-${nome}`);
      for (const fora of ['Terça', 'Quinta', 'Sexta']) await copiar.getByRole('checkbox', { name: fora }).click();
      await copiar.getByRole('button', { name: 'Copiar para 1 dia' }).click();
      if (celular) await page.getByRole('dialog', { name: 'Segunda' }).getByRole('button', { name: 'Pronto' }).click();
      await expect(page.getByText('24 h por semana')).toBeVisible();
      await expect(page.getByText('Alterações não salvas')).toBeVisible();
      expect(gravados()).toEqual([]);
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `alterada-${nome}`);
      await page.getByRole('button', { name: 'Salvar horários' }).click();
      await expect.poll(gravados).toEqual([{
        fuso: 'America/Sao_Paulo', excecoes: [], versao: 1,
        janelas: [1, 2, 3].flatMap((dia) => [{ dia, ...MANHA }, { dia, ...TARDE }]),
      }]);
      await expect(page.getByRole('button', { name: 'Salvar horários' })).toHaveCount(0);

      await irPara(page, 'Links');
      await expect(page.getByText(/O link também aparece no seu perfil profissional/)).toBeVisible();
      await expect(page.getByTestId('link-de-reserva')).toContainText(`/reservar/${CODIGO}`);
      await capturar(page, `links-${nome}`);
      await page.getByRole('button', { name: 'Novo link' }).click();
      const novo = page.getByRole('dialog', { name: 'Novo link' });
      await novo.getByRole('textbox', { name: 'Tipo de atendimento' }).fill('Retorno');
      await expect(novo.getByText('08:00 · 09:00 · 10:00 · 11:00 · 14:00 · 15:00 · 16:00 · 17:00')).toBeVisible();
      await novo.getByRole('radio', { name: '1 h 30 min' }).click();
      await novo.getByRole('radiogroup').nth(1).getByRole('radio', { name: 'Outra' }).click();
      await novo.getByRole('textbox', { name: 'Outra pausa, em minutos' }).fill('300');
      await novo.getByRole('button', { name: 'Criar link' }).click();
      await expect(novo.getByText('De 0 a 240.')).toBeVisible();
      await novo.getByRole('textbox', { name: 'Outra pausa, em minutos' }).fill('20');
      await expect(novo.getByText('08:00 · 09:50 · 14:00 · 15:50')).toBeVisible();
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `novo-link-${nome}`);
      await novo.getByRole('button', { name: 'Criar link' }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/agenda/reservas/links')?.corpo)
        .toEqual({ nome: 'Retorno', duracaoMinutos: 90, intervaloMinutos: 20, antecedenciaHoras: 12, diasAFrente: 14, local: null });
      await expect(page.getByRole('group', { name: 'Retorno' })).toBeVisible();
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test(`configuração: dias sem atendimento não mexem no rascunho (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      const nome = `${tema.toLowerCase()}-${largura}`;
      const { gravados } = await abrirConfiguracao(page, {
        ...CONFIG, disponibilidade: { ...CONFIG.disponibilidade, excecoes: [{ de: '2026-12-01', ate: '2026-12-05' }, { de: '2027-12-25', ate: '2027-12-25' }] },
      }, { largura, tema });
      await page.getByRole('switch', { name: 'Atender sexta' }).click();
      await irPara(page, 'Dias sem');
      await expect(page.getByText('25/12/2027')).toBeVisible();
      await expect(page.getByText(/12\/2026/)).toHaveCount(0);

      await page.getByRole('button', { name: 'Adicionar dias sem atendimento' }).click();
      const folha = page.getByRole('dialog', { name: 'Dias sem atendimento' });
      await expect(folha.getByRole('button', { name: 'Adicionar' })).toBeDisabled();
      await folha.getByRole('button', { name: 'Próximo mês' }).click();
      await folha.getByRole('button', { name: '22/01/2027' }).click();
      await folha.getByRole('button', { name: '18/01/2027' }).click();
      await expect(folha.getByText('18 a 22/01/2027')).toBeVisible();
      await capturar(page, `adicionar-dias-${nome}`);
      await folha.getByRole('button', { name: 'Adicionar' }).click();
      // Vai com os horários salvos (sem a sexta) e sem a data que já passou.
      await expect.poll(gravados).toEqual([{
        ...CONFIG.disponibilidade, excecoes: [{ de: '2027-12-25', ate: '2027-12-25' }, { de: '2027-01-18', ate: '2027-01-22' }],
      }]);
      await expect(folha).toHaveCount(0);
      await expect(page.getByText('5 dias', { exact: true })).toBeVisible();
      await expect(page.getByLabel('20/01/2027, sem atendimento')).toBeVisible();
      await capturar(page, `dias-${nome}`);
      await page.getByRole('button', { name: 'Remover 25/12/2027' }).click();
      await expect.poll(() => gravados().at(-1)).toEqual({ ...CONFIG.disponibilidade, versao: 2, excecoes: [{ de: '2027-01-18', ate: '2027-01-22' }] });

      // O rascunho da sexta continua e grava com a versão nova.
      await irPara(page, 'Horários');
      await expect(page.getByRole('switch', { name: 'Atender sexta' })).toBeChecked();
      await page.getByRole('button', { name: 'Salvar horários' }).click();
      await expect.poll(() => gravados().at(-1)).toMatchObject({ versao: 3, excecoes: [{ de: '2027-01-18', ate: '2027-01-22' }], janelas: [{ dia: 1, ...MANHA }, { dia: 5, ...MANHA }, { dia: 5, ...TARDE }] });
    });

    test(`configuração: primeira vez, erro no horário e erro da API (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      const nome = `${tema.toLowerCase()}-${largura}`;
      let falhar = true;
      const { gravados, servidor } = await abrirConfiguracao(page, VAZIA, { largura, tema, extra: {
        'PUT /agenda/reservas/disponibilidade': (pedido, route) => {
          if (falhar) { falhar = false; const { status, corpo } = erroApi(500, 'Erro fictício do servidor.'); return json(route, corpo, status); }
          servidor.atual = { ...servidor.atual, disponibilidade: { ...(pedido.corpo as Disponibilidade), versao: 1 } };
          return json(route, servidor.atual.disponibilidade);
        },
      } });
      const passos = page.getByRole('list', { name: 'Primeiros passos da reserva online' });
      await expect(passos).toBeVisible();
      await capturar(page, `primeira-vez-${nome}`);
      await page.getByRole('switch', { name: 'Atender segunda' }).click();
      if (largura === 390) await page.getByRole('button', { name: /^Segunda: / }).click();
      const fim = page.getByRole(largura === 390 ? 'textbox' : 'combobox', { name: 'Fim, Segunda, horário 1' });
      await fim.fill('0700');
      await fim.blur();
      await expect(page.getByText('O fim precisa ser depois do início.')).toBeVisible();
      await capturar(page, `erro-${nome}`);
      if (largura === 390) await page.getByRole('dialog', { name: 'Segunda' }).getByRole('button', { name: 'Fechar' }).click();
      await page.getByRole('button', { name: 'Salvar horários' }).click();
      expect(gravados()).toEqual([]);
      if (largura === 1280) await expect(fim).toBeFocused();
      await fim.fill('1130');
      if (largura === 390) await page.getByRole('dialog', { name: 'Segunda' }).getByRole('button', { name: 'Pronto' }).click();
      await page.getByRole('button', { name: 'Salvar horários' }).click();
      // A API recusou: o erro aparece e o digitado continua; a segunda tentativa grava.
      await expect(page.getByText('Alterações não salvas')).toBeVisible();
      await expect(page.getByText('7 h 30 min por semana')).toBeVisible();
      await page.getByRole('button', { name: 'Salvar horários' }).click();
      await expect.poll(() => gravados().at(-1)?.janelas).toEqual([{ dia: 1, inicio: '08:00', fim: '11:30' }, { dia: 1, ...TARDE }]);
      await expect(passos).toBeVisible();
      await irPara(page, 'Links');
      await expect(page.getByText('Nenhum link ainda')).toBeVisible();
      await page.getByRole('button', { name: 'Novo link' }).click();
      await page.getByRole('textbox', { name: 'Tipo de atendimento' }).fill('Avaliação inicial');
      await page.getByRole('button', { name: 'Criar link' }).click();
      await expect(page.getByRole('group', { name: 'Avaliação inicial' })).toBeVisible();
      await expect(passos).toHaveCount(0);
    });
  }

  test(`configuração: outra pessoa salvou antes e o digitado fica (${largura}px)`, async ({ page }) => {
    const { servidor, gravados } = await abrirConfiguracao(page, CONFIG, { largura });
    await page.getByRole('switch', { name: 'Atender sexta' }).click();
    servidor.atual = { ...CONFIG, disponibilidade: { ...CONFIG.disponibilidade, versao: 7, janelas: [{ dia: 6, inicio: '09:00:00', fim: '10:00:00' }] } };
    await page.getByRole('button', { name: 'Salvar horários' }).click();
    await expect(page.getByText('A reserva online mudou em outro lugar')).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Atender sexta' })).toBeChecked();
    await capturar(page, `conflito-${largura}`);
    await page.getByRole('button', { name: 'Salvar horários' }).click();
    await expect.poll(() => gravados().at(-1)).toMatchObject({ versao: 7, janelas: [{ dia: 1 }, { dia: 5 }, { dia: 5 }] });
    await expect(page.getByText('A reserva online mudou em outro lugar')).toHaveCount(0);
  });

  test(`configuração: sair com alteração pergunta antes (${largura}px)`, async ({ page }) => {
    await abrirConfiguracao(page, CONFIG, { largura });
    await page.getByRole('switch', { name: 'Atender segunda' }).click();
    // A entrada da guarda entra no histórico um instante depois do clique; voltar antes disso sai do app sem perguntar.
    await page.waitForFunction(() => (window.history.state as { folhaNivel?: number } | null)?.folhaNivel === 1);
    await page.goBack().catch(() => undefined);
    await expect(page.getByRole('alertdialog')).toContainText('horários de atendimento');
    await page.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(page.getByRole('switch', { name: 'Atender segunda' })).not.toBeChecked();
    // Religar devolve o que estava salvo e não sobra alteração.
    await page.getByRole('switch', { name: 'Atender segunda' }).click();
    await expect(page.getByRole('button', { name: 'Salvar horários' })).toHaveCount(0);
  });

  test(`configuração: editar e revogar no menu (${largura}px)`, async ({ page }) => {
    const { pedidos } = await abrirConfiguracao(page, CONFIG, { largura, extra: { 'POST /agenda/reservas/links/{id}/revogar': { corpo: { ...CONFIG.links[0], revogado: true } } } });
    await irPara(page, 'Links');
    await page.getByRole('button', { name: 'Ações do link Avaliação inicial' }).click();
    await page.getByRole('button', { name: 'Editar' }).click();
    const editar = page.getByRole('dialog', { name: 'Editar link' });
    await expect(editar.getByRole('radio', { name: '1 h', exact: true })).toBeChecked();
    await editar.getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('button', { name: 'Ações do link Avaliação inicial' }).click();
    await page.getByRole('button', { name: /^Revogar/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Revogar' }).click();
    await expect.poll(() => pedidos.some((p) => p.caminho === `/agenda/reservas/links/${CONFIG.links[0].id}/revogar`)).toBe(true);
  });

  test(`configuração: só leitura sem AGENDA_ALTERAR (${largura}px)`, async ({ page }) => {
    await abrirConfiguracao(page, CONFIG, { largura, permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER'] });
    await expect(page.getByText('08:00 às 12:00')).toBeVisible();
    await capturar(page, `leitura-${largura}`);
    await expect(page.getByRole('switch')).toHaveCount(0);
    await irPara(page, 'Links');
    await expect(page.getByRole('button', { name: 'Copiar link de Avaliação inicial' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Novo link|Ações do link/ })).toHaveCount(0);
    await irPara(page, 'Dias sem');
    await expect(page.getByRole('heading', { name: 'Dias sem atendimento' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Adicionar/ })).toHaveCount(0);
  });

  test(`atalho "Reserva online" na Agenda (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: MEMBRO })), 'GET /inscricoes': { corpo: { itens: [], total: 0 } }, 'GET /agenda/reservas': { corpo: CONFIG },
      'GET /agenda/compromissos': { corpo: [] }, 'GET /agenda/eventos': { corpo: [] }, 'GET /agenda/agendas': { corpo: [] }, 'GET /agenda/resumo': { corpo: { dias: [] } },
    });
    await page.goto('/treinador/agenda');
    const atalho = page.getByRole('link', { name: 'Reserva online' });
    if (largura === 390) await page.getByRole('button', { name: 'Agendas' }).click();
    await atalho.scrollIntoViewIfNeeded();
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/reserva-atalho-${largura}.png` });
    await atalho.click();
    await expect(page).toHaveURL(/\/treinador\/reserva-online$/);
    await expect(page.getByText('4 h por semana')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('radiogroup', { name: 'Visão do calendário' })).toBeVisible();
  });
}

/** As larguras e temas do pedido, com a semana cheia (1265 = janela de 1280 com a barra de rolagem do navegador). */
const CHEIA: ConfiguracaoDaReserva = {
  envioDisponivel: true,
  disponibilidade: {
    fuso: 'America/Sao_Paulo', versao: 3, excecoes: [{ de: '2027-01-18', ate: '2027-01-22' }, { de: '2027-12-25', ate: '2027-12-25' }],
    janelas: [...[1, 2, 3, 4, 5].flatMap((dia) => [{ dia, inicio: '08:00:00', fim: '12:00:00' }, { dia, inicio: '14:00:00', fim: '18:00:00' }]), { dia: 6, inicio: '08:00:00', fim: '11:00:00' }],
  },
  links: [CONFIG.links[0], { ...CONFIG.links[0], id: 'l0000000-0000-4000-8000-000000000002', codigo: 'reservaFicticia_0002', nome: 'Consulta on-line de acompanhamento', local: 'Chamada de vídeo', duracaoMinutos: 45, diasAFrente: 30 }],
};
for (const [largura, altura] of [[768, 1024], [1265, 900], [1280, 900], [1920, 1080], [2560, 1440]] as const) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`configuração: semana cheia sem campo esticado (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      await abrirConfiguracao(page, CHEIA, { largura, altura, tema });
      await expect(page.getByText('43 h por semana')).toBeVisible();
      expect(await semRolagemLateral(page)).toBe(true);
      const inicio = page.getByRole('combobox', { name: 'Início, Segunda, horário 1' });
      expect((await caixaParada(inicio))!.width).toBeLessThanOrEqual(64);
      // Dois horários, o "+", o total e o copiar numa linha só.
      expect((await caixaParada(page.getByRole('group', { name: 'Segunda', exact: true })))!.height).toBeLessThanOrEqual(64);
      await capturar(page, `cheia-${tema.toLowerCase()}-${largura}`);
    });
  }
}
