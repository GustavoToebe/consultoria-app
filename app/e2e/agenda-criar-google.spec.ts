import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, type Locator, type Page, test } from '@playwright/test';

import type { AgendaPessoal, Compromisso, CompromissoRequest, EventoRequest, OcorrenciaDeEvento } from '../src/api/agendaTipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, type PedidoFalso, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { abrirCriar, abrirCriarComSeletor, abrirLinha, abrirLinhas, campoDeHora, escolherHora } from './criarNaAgenda';
import { caixaParada } from './layoutEstavel';

/**
 * Janela "Criar" da Agenda no jeito do Google (29/12; `docs/planos/agenda-criar-google-29-12.md`): a janela pequena no centro pelo botão e
 * ao lado do horário pelo clique na grade (02/01/2027), as linhas que abrem no lugar, "Mais opções" com o dia da pessoa ao lado, o celular numa folha só e a edição na mesma
 * janela grande. Relógio em segunda, 19/10/2026, 12:00. Com `CAPTURAS_PASTA`, grava as PNG. Só dados fictícios.
 */
const HOJE = '2026-10-19';
const PASTA = process.env.CAPTURAS_PASTA;
const id = (prefixo: string, n: number) => `${prefixo}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const instante = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`).toISOString();
const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));

const NOMES = ['Ana Fictícia', 'Bruno Exemplo', 'Carla Teste'];
const ALUNOS = NOMES.map((nome, i) => ({ id: id('a', i), nome, situacao: 'ATIVO' }));
const OUTRA = { id: id('9', 1), nome: 'Helena Colega' };
const AGENDAS: AgendaPessoal[] = [{ id: id('b', 1), nome: 'Pessoal', cor: 'TURQUESA', versao: 0 }];

function compromisso(n: number, data: string, hora: string, horaFim: string, quem: number, extra: Partial<Compromisso> = {}): Compromisso {
  return {
    id: id('c', n), responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome, cancelado: false, participantes: [{ id: id('a', quem), nome: NOMES[quem], situacao: 'AGENDADO' }],
    serieId: null, tipo: 'CONSULTA', ocorrenciaDaSerie: null, totalDaSerie: null, inicio: instante(data, hora), fim: instante(data, horaFim), data, hora, horaFim,
    duracaoMinutos: minutos(horaFim) - minutos(hora), local: null, observacao: null, versao: 0, lembretesMinutos: [], ...extra,
  };
}
const COMPROMISSOS = [
  compromisso(1, HOJE, '09:00', '10:00', 1),
  compromisso(2, HOJE, '15:00', '16:00', 2, { tipo: 'AVALIACAO' }),
  compromisso(3, '2026-10-21', '10:00', '11:00', 0, { serieId: id('f', 1), ocorrenciaDaSerie: 2, totalDaSerie: 6, tipo: 'RETORNO', versao: 3 }),
  compromisso(4, HOJE, '14:00', '15:00', 2, { responsavelId: OUTRA.id, responsavelNome: OUTRA.nome }),
];
const EVENTOS: OcorrenciaDeEvento[] = [{
  eventoId: id('e', 1), agendaId: AGENDAS[0].id, dataOriginal: HOJE, data: HOJE, hora: '17:00', horaFim: '18:00', diaInteiro: false, titulo: 'Leitura fictícia',
  local: null, descricao: null, recorrente: false, lembretesMinutos: [], inicio: instante(HOJE, '17:00'), fim: instante(HOJE, '18:00'),
}];

async function abrir(page: Page, largura: number, altura: number, o: { caminho?: string; tema?: 'CLARO' | 'ESCURO'; rotas?: RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  await fixarHoje(page);
  await page.addInitScript(([quem, tema]) => localStorage.setItem(`treinos:${quem}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, o.tema ?? 'CLARO']);
  const entre = (p: PedidoFalso, data: string) => data >= (p.busca.get('de') ?? '') && data <= (p.busca.get('ate') ?? '');
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR', 'ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER', 'ALUNO_SENSIVEL_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 3, alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [] } },
    'GET /alunos': { corpo: { itens: ALUNOS, total: ALUNOS.length } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }, OUTRA] },
    'GET /atualizacoes': { corpo: [] },
    'GET /agenda/agendas': { corpo: AGENDAS },
    'GET /agenda/compromissos': (p, route) => json(route, COMPROMISSOS.filter((c) => entre(p, c.data) && (!p.busca.get('responsavel') || c.responsavelId === p.busca.get('responsavel')))),
    'GET /agenda/eventos': (p, route) => json(route, EVENTOS.filter((e) => entre(p, e.data))),
    'GET /agenda/resumo': { corpo: { dias: [] } },
    'GET /agenda/compromissos/alunos-ocupados': { corpo: [] },
    'GET /agenda/compromissos/{id}/historico': { corpo: { eventos: [] } },
    'POST /agenda/eventos/cruzamentos': { corpo: { quantidade: 0, datas: [], incompleto: false } },
    'POST /agenda/compromissos': (p, route) => json(route, { id: 'novo', ...(p.corpo as object) }, 201),
    'POST /agenda/eventos': (p, route) => json(route, { id: 'ev-novo', versao: 0, ocorrencia: null, ...(p.corpo as object) }, 201),
    'PUT /agenda/compromissos/{id}': (p, route) => json(route, { ...COMPROMISSOS[2], ...(p.corpo as object), versao: 4 }),
    ...o.rotas,
  });
  await page.goto(o.caminho ?? '/treinador/agenda');
  await expect(page.getByRole('radiogroup', { name: 'Visão do calendário' })).toBeVisible();
  const corpos = <T,>(metodo: string, caminho: string) => api.pedidos.filter((p) => p.metodo === metodo && p.caminho === caminho).map((p) => p.corpo as T);
  return { ...api, corpos };
}
const foto = async (page: Page, nome: string) => {
  if (!PASTA) return;
  mkdirSync(PASTA, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(PASTA, `${nome}.png`) });
};
const caixa = async (l: Locator) => (await caixaParada(l))!;
const linha = (janela: Locator, nome: RegExp) => janela.locator('[data-linha]').and(janela.page().getByRole('button', { name: nome }));
async function escolherAluno(page: Page, janela: Locator, nome: string) {
  await janela.getByRole('button', { name: /^Alunos?: Adicionar|^Adicionar (outro )?aluno/ }).first().click();
  const lista = page.getByRole('dialog', { name: 'Adicionar aluno', exact: true });
  await lista.getByRole('radio', { name: nome, exact: true }).click();
  await expect(lista).toBeHidden();
}
async function noCentro(page: Page, janela: Locator) {
  const [c, v] = [await caixa(janela), page.viewportSize()!];
  expect(Math.abs(c.x + c.width / 2 - v.width / 2)).toBeLessThanOrEqual(1);
  expect(Math.abs(c.y + c.height / 2 - v.height / 2)).toBeLessThanOrEqual(1);
}
/** A rolagem da grade de horários (não a da página). */
const rolagemDaGrade = (page: Page) => page.locator('[data-coluna]').first().evaluateHandle((e) => {
  let no = e.parentElement!;
  while (!/auto|scroll/.test(getComputedStyle(no).overflowY)) no = no.parentElement!;
  return no;
});
/** Nada encosta fora da janela nem rola de lado. */
async function inteira(page: Page, janela: Locator) {
  await expect.poll(async () => {
    const c = await caixa(janela);
    const v = page.viewportSize()!;
    return c.x >= 0 && c.y >= 0 && c.x + c.width <= v.width && c.y + c.height <= v.height;
  }).toBe(true);
  expect(await janela.evaluate((e) => [...e.querySelectorAll('*')].filter((x) => x.scrollWidth > x.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(x).overflowX)).length)).toBe(0);
}

for (const [largura, altura, tema] of [[390, 844, 'CLARO'], [390, 844, 'ESCURO'], [1280, 800, 'CLARO'], [1280, 800, 'ESCURO'], [1440, 900, 'ESCURO'], [1920, 1080, 'CLARO']] as const) {
  const celular = largura < 768;
  const nome = `${largura}-${tema.toLowerCase()}`;
  test.describe(`${largura} px, ${tema.toLowerCase()}`, () => {
    test('compromisso: a janela pequena com o horário sugerido, as linhas e o Salvar', async ({ page }) => {
      const { corpos, errosDaPagina, naoTratadas } = await abrir(page, largura, altura, { tema });
      const janela = await abrirCriar(page, 'Compromisso com aluno');
      await inteira(page, janela);
      await foto(page, `criar-compromisso-${nome}`);
      // Fechadas, as linhas dizem o que está preenchido ou o que dá para adicionar.
      await expect(linha(janela, /^Horário: .+ · 12:00 – 13:00/)).toBeVisible();
      await expect(linha(janela, /^Local: Adicionar local/)).toBeVisible();
      await expect(linha(janela, /^Notificações: 30 minutos antes/)).toBeVisible();
      await expect(janela.locator('[data-campos]')).toHaveCount(0);
      const salvar = janela.getByRole('button', { name: 'Salvar', exact: true });
      await expect(salvar).toBeInViewport();
      await expect(salvar).toBeDisabled();
      await expect(janela.getByText('Falta escolher o aluno')).toBeVisible();
      await expect(janela.getByRole('button', { name: 'Mais opções', exact: true })).toHaveCount(celular ? 0 : 1);
      for (const l of await janela.locator('[data-linha]').all()) expect((await caixa(l)).height).toBeGreaterThanOrEqual(44);
      if (!celular) {
        // No centro da tela, com o horário sugerido marcado na grade.
        await noCentro(page, janela);
        await expect(page.getByTestId('horario-marcado')).toContainText('12:00 – 13:00');
      }

      // A linha abre no lugar, com o foco no primeiro campo; fechar não perde nada.
      await abrirLinha(janela, 'Local');
      const local = janela.getByLabel('Local (opcional)');
      await expect(local).toBeFocused();
      await local.fill('Sala 2');
      await janela.getByRole('button', { name: 'Fechar local', exact: true }).click();
      await expect(linha(janela, /^Local: Sala 2$/)).toBeFocused();
      await abrirLinha(janela, 'Horário');
      await escolherHora(page, janela, 'Fim', '12:45, 45 min');
      await foto(page, `criar-horario-aberto-${nome}`);
      await inteira(page, janela);
      await escolherAluno(page, janela, NOMES[0]);
      await janela.getByRole('radio', { name: 'Retorno', exact: true }).click();
      await abrirLinhas(janela);
      await inteira(page, janela);
      await expect(salvar).toBeInViewport();
      await foto(page, `criar-linhas-abertas-${nome}`);
      await salvar.click();
      await expect(janela).toBeHidden();
      expect(corpos<CompromissoRequest>('POST', '/agenda/compromissos')).toEqual([expect.objectContaining({
        alunoIds: [ALUNOS[0].id], data: HOJE, hora: '12:00', duracaoMinutos: 45, local: 'Sala 2', tipo: 'RETORNO', lembretesMinutos: [30],
      })]);
      expect(errosDaPagina).toEqual([]);
      expect(naoTratadas).toEqual([]);
    });

    test('evento: título, troca de tipo e a linha com erro que abre sozinha', async ({ page }) => {
      let vez = 0;
      const { corpos } = await abrir(page, largura, altura, { tema, rotas: {
        'POST /agenda/eventos': (p, route) => {
          vez += 1;
          if (vez > 1) return json(route, { id: 'ev', ...(p.corpo as object) }, 201);
          const e = erroApi(422, 'Confira.', 'EVENTO_INVALIDO', [{ field: 'local', message: 'Local recusado pela API.' }]);
          return route.fulfill({ status: e.status, contentType: 'application/json', body: JSON.stringify(e.corpo) });
        },
      } });
      const janela = await abrirCriarComSeletor(page, 'Compromisso com aluno');
      await abrirLinha(janela, 'Local');
      await janela.getByLabel('Local (opcional)').fill('Biblioteca');
      await janela.getByRole('button', { name: 'Fechar local', exact: true }).click();
      await janela.getByRole('radio', { name: 'Evento pessoal', exact: true }).click();
      await expect(linha(janela, /^Local: Biblioteca$/)).toBeVisible();
      await janela.getByLabel('Título', { exact: true }).fill('Reunião fictícia');
      await foto(page, `criar-evento-${nome}`);
      await janela.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(janela.getByText('Local recusado pela API.')).toBeVisible();
      await expect(janela.getByLabel('Local (opcional)')).toBeFocused();
      await foto(page, `criar-erro-${nome}`);
      // Fechada de novo, a linha continua dizendo o erro.
      await janela.getByRole('button', { name: 'Fechar local', exact: true }).click();
      await expect(linha(janela, /^Local: Biblioteca\. Erro: Local recusado/)).toBeVisible();
      await abrirLinha(janela, 'Local');
      await janela.getByLabel('Local (opcional)').fill('Sala de estudos');
      await janela.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(janela).toBeHidden();
      expect(corpos<EventoRequest>('POST', '/agenda/eventos').at(-1)).toEqual(expect.objectContaining({ titulo: 'Reunião fictícia', local: 'Sala de estudos', hora: '12:00' }));
    });

    if (!celular) test('"Mais opções" leva tudo e mostra o dia: arrastar, clicar e trocar de dia mudam o horário', async ({ page }) => {
      const { corpos, errosDaPagina } = await abrir(page, largura, altura, { tema });
      const pequena = await abrirCriar(page, 'Compromisso com aluno');
      await escolherAluno(page, pequena, NOMES[0]);
      await abrirLinha(pequena, 'Observação');
      await pequena.getByLabel('Observação (opcional)').fill('Trazer a ficha');
      await pequena.getByRole('button', { name: 'Mais opções', exact: true }).click();
      const grande = page.getByRole('dialog', { name: 'Compromisso com aluno', exact: true });
      await expect(grande.getByLabel('Observação (opcional)')).toHaveValue('Trazer a ficha');
      await expect(grande.getByText(NOMES[0], { exact: true }).first()).toBeVisible();
      await expect(grande.locator('[data-linha]')).toHaveCount(0);
      await inteira(page, grande);

      const dia = grande.getByTestId('dia-da-pessoa');
      await expect(dia.getByRole('heading', { name: 'Segunda, 19 de outubro' })).toBeVisible();
      await expect(dia.getByText('Horário livre. Arraste para mudar.', { exact: true })).toBeVisible();
      const novo = dia.locator('[data-item="novo"]');
      await expect(novo).toBeInViewport();
      // Os outros itens do dia estão lá, só para olhar; o do outro responsável, não.
      await expect(dia.getByRole('img', { name: /Bruno Exemplo/ })).toHaveCount(1);
      await expect(dia.getByRole('img', { name: /Leitura fictícia/ })).toHaveCount(1);
      await expect(dia.locator('[data-item]')).toHaveCount(4);
      await expect(dia.locator('[data-item] [role="button"]')).toHaveCount(0);
      await foto(page, `mais-opcoes-${nome}`);

      // Arrastar uma hora para baixo.
      const c = await caixa(novo);
      const x = c.x + c.width / 2;
      await page.mouse.move(x, c.y + 12);
      await page.mouse.down();
      await page.mouse.move(x, c.y + 40, { steps: 4 });
      await page.mouse.move(x, c.y + 12 + 48, { steps: 4 });
      await page.mouse.up();
      await expect(campoDeHora(grande, 'Início')).toHaveValue('13:00');
      await expect(campoDeHora(grande, 'Fim')).toHaveValue('14:00');
      // Digitar em cima de outro avisa e deixa salvar; o clique num horário vazio leva o item, com a mesma duração.
      await campoDeHora(grande, 'Início').fill('14:30');
      await expect(dia.getByText('Cruza com Carla Teste. Arraste para mudar.', { exact: true })).toBeVisible();
      await foto(page, `mais-opcoes-cruza-${nome}`);
      const d = await caixa(novo);
      await page.mouse.click(d.x + d.width / 2, d.y - 48);
      await expect(campoDeHora(grande, 'Início')).toHaveValue('13:30');
      await expect(campoDeHora(grande, 'Fim')).toHaveValue('14:30');

      await dia.getByRole('button', { name: 'Próximo dia', exact: true }).click();
      await expect(grande.getByLabel('Data', { exact: true })).toHaveValue('20/10/2026');
      await expect(dia.getByRole('heading', { name: 'Terça, 20 de outubro' })).toBeVisible();
      await expect(dia.locator('[data-item]')).toHaveCount(1);
      await grande.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(grande).toBeHidden();
      expect(corpos<CompromissoRequest>('POST', '/agenda/compromissos')).toEqual([expect.objectContaining({
        alunoIds: [ALUNOS[0].id], data: '2026-10-20', hora: '13:30', duracaoMinutos: 60, observacao: 'Trazer a ficha',
      })]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

// 02/01/2027: pelo botão, no centro; por clique na grade, ao lado do horário, sem cobrir a marca nem sair da tela.
for (const [largura, altura, tema] of [[1280, 720, 'CLARO'], [1366, 768, 'CLARO'], [1366, 768, 'ESCURO'], [1920, 1080, 'CLARO'], [1920, 1080, 'ESCURO'], [2560, 1440, 'CLARO'], [2560, 1440, 'ESCURO']] as const) {
  const nome = `${largura}-${tema.toLowerCase()}`;
  test.describe(`onde a janela abre, ${largura} px, ${tema.toLowerCase()}`, () => {
    test('pelo botão: no centro, com o tipo do menu no título, sem seletor e sem rolar a grade', async ({ page }) => {
      await abrir(page, largura, altura, { tema });
      await expect(page.locator(`[data-coluna="${HOJE}"]`).getByRole('button', { name: /Bruno Exemplo/ })).toBeVisible();
      const rolagem = await rolagemDaGrade(page);
      // Como a grade abre e, depois, longe do horário sugerido (12:00), quando ela tem o que rolar.
      for (const [tipo, titulo, rolar] of [['Compromisso com aluno', 'Novo compromisso', false], ['Evento pessoal', 'Novo evento pessoal', true]] as const) {
        const antes = await rolagem.evaluate((e, noFim) => { if (noFim) e.scrollTop = e.scrollHeight; return e.scrollTop; }, rolar);
        const janela = await abrirCriar(page, tipo);
        await expect(janela.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
        await noCentro(page, janela);
        await expect(page.getByTestId('horario-marcado')).toHaveCount(1);
        await expect(page.getByTestId('horario-marcado')).toContainText('12:00 – 13:00');
        expect(await rolagem.evaluate((e) => e.scrollTop)).toBe(antes);
        await foto(page, `botao-${tipo === 'Evento pessoal' ? 'evento' : 'compromisso'}-${nome}`);
        await page.keyboard.press('Escape');
        await expect(janela).toBeHidden();
        await expect(page.getByTestId('horario-marcado')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Criar', exact: true })).toBeFocused();
      }
    });

    for (const [onde, caminho, data, hora] of [['segunda-manha', '', HOJE, 7], ['domingo-21h', '', '2026-10-25', 21], ['dia-21h', '?visao=dia', HOJE, 21]] as const) {
      test(`clique em ${onde}: ao lado, sem cobrir a marca nem sair da tela, também com as linhas abertas`, async ({ page }) => {
        await abrir(page, largura, altura, { tema, caminho: `/treinador/agenda${caminho}` });
        await expect(page.locator(`[data-coluna="${HOJE}"]`).getByRole('button', { name: /Bruno Exemplo/ })).toBeVisible();
        const rolagem = await rolagemDaGrade(page);
        await rolagem.evaluate((e, noFim) => { e.scrollTop = noFim ? e.scrollHeight : 0; }, hora > 12);
        // 6h é a primeira hora à vista (horário de trabalho); cada hora tem 48 px.
        const c = await page.locator(`[data-coluna="${data}"]`).evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, l: r.width }; });
        await page.mouse.click(c.x + Math.min(c.l / 2, 200), c.y + (hora - 6) * 48 + 10);
        const janela = page.getByTestId('criacao-rapida');
        const marca = page.getByTestId('horario-marcado');
        const conferir = async () => {
          await inteira(page, janela);
          const [m, j] = [await caixa(marca), await caixa(janela)];
          expect(m.x + m.width <= j.x + 1 || m.x >= j.x + j.width - 1 || m.y + m.height <= j.y + 1 || m.y >= j.y + j.height - 1, `${onde}: a janela cobre a marca`).toBe(true);
        };
        await expect(marca).toContainText(`${String(hora).padStart(2, '0')}:00 – ${hora + 1}:00`.replace('– 8:', '– 08:'));
        await expect(janela.getByRole('heading', { name: 'Novo compromisso', exact: true })).toBeVisible();
        await conferir();
        await foto(page, `clique-${onde}-${nome}`);
        await janela.getByRole('radio', { name: 'Evento pessoal', exact: true }).click();
        await expect(page.getByRole('dialog', { name: 'Novo evento pessoal', exact: true })).toBeVisible();
        await janela.getByRole('radio', { name: 'Compromisso', exact: true }).click();
        await abrirLinhas(janela);
        await conferir();
        await foto(page, `clique-${onde}-linhas-abertas-${nome}`);
      });
    }
  });
}

test('no Mês a janela pequena abre no centro, sem marcar a grade; em tela média, a grande vem sem o dia', async ({ page }) => {
  await abrir(page, 1000, 800, { caminho: '/treinador/agenda?visao=mes' });
  const janela = await abrirCriar(page, 'Evento pessoal');
  const c = await caixa(janela);
  expect(Math.abs(c.x + c.width / 2 - 500)).toBeLessThanOrEqual(1);
  await expect(page.getByTestId('horario-marcado')).toHaveCount(0);
  await expect(janela.getByLabel('Título', { exact: true })).toBeFocused();
  await janela.getByRole('button', { name: 'Mais opções', exact: true }).click();
  const grande = page.getByRole('dialog', { name: 'Evento pessoal', exact: true });
  await expect(grande.getByLabel('Descrição (opcional)')).toBeVisible();
  await expect(grande.getByTestId('dia-da-pessoa')).toHaveCount(0);
  await inteira(page, grande);
  await foto(page, 'mais-opcoes-media-1000');
});

test('dia do responsável: só os compromissos dele, sem prometer horário livre; se falhar, diz e tenta de novo', async ({ page }) => {
  let falhar = false;
  const { pedidos } = await abrir(page, 1440, 900, { rotas: {
    'GET /agenda/compromissos': (p, route) => {
      const dela = p.busca.get('responsavel') === OUTRA.id;
      if (dela && falhar) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify(erroApi(503, 'Serviço indisponível.').corpo) });
      return json(route, COMPROMISSOS.filter((c) => c.data >= p.busca.get('de')! && c.data <= p.busca.get('ate')! && (!dela || c.responsavelId === OUTRA.id)));
    },
  } });
  const pequena = await abrirCriar(page, 'Compromisso com aluno');
  await pequena.getByRole('button', { name: 'Mais opções', exact: true }).click();
  const grande = page.getByRole('dialog', { name: 'Compromisso com aluno', exact: true });
  const dia = grande.getByTestId('dia-da-pessoa');
  await expect(dia.getByText('Horário livre. Arraste para mudar.', { exact: true })).toBeVisible();
  falhar = true;
  const antes = pedidos.filter((p) => p.caminho === '/agenda/eventos').length;
  await grande.getByRole('button', { name: /^Responsável/ }).click();
  const lista = page.getByRole('dialog', { name: /[Rr]esponsável/ });
  await lista.getByRole('radio', { name: OUTRA.nome }).click();
  await expect(dia.getByText(/^O dia não carregou\./)).toBeVisible();
  await expect(dia.getByText(/livre|Nenhum compromisso/)).toHaveCount(0);
  await foto(page, 'dia-da-pessoa-erro-1440');
  falhar = false;
  await dia.getByRole('button', { name: /tentar de novo/i }).click();
  await expect(dia.getByText('Nenhum compromisso neste horário. Arraste para mudar.', { exact: true })).toBeVisible();
  await expect(dia.getByText(`Agenda de ${OUTRA.nome}`)).toBeVisible();
  await expect(dia.getByRole('img', { name: /Carla Teste/ })).toHaveCount(1);
  await expect(dia.locator('[data-item]')).toHaveCount(2);
  // Os eventos pessoais de outra pessoa nem são pedidos.
  expect(pedidos.filter((p) => p.caminho === '/agenda/eventos')).toHaveLength(antes);
});

for (const [rotulo, escopo] of [['Só este', 'ESTA'], ['Este e os próximos', 'SEGUINTES'], ['Todos', 'TODAS']] as const) {
  test(`editar a série na janela grande, "${rotulo}": o escopo vale também no dia da pessoa e vai no pedido`, async ({ page }) => {
    const { pedidos } = await abrir(page, 1280, 800);
    await page.locator('[data-coluna="2026-10-21"]').getByRole('button', { name: /Ana Fictícia/ }).click();
    await page.getByRole('dialog', { name: 'Resumo do compromisso' }).getByRole('button', { name: 'Editar', exact: true }).click();
    const grande = page.getByRole('dialog', { name: 'Editar compromisso', exact: true });
    const dia = grande.getByTestId('dia-da-pessoa');
    // O gravado sai do dia: quem aparece é o do formulário.
    await expect(dia.locator('[data-item]')).toHaveCount(1);
    await inteira(page, grande);
    await grande.getByRole('radio', { name: rotulo, exact: true }).click();
    await foto(page, `editar-serie-1280-${escopo.toLowerCase()}`);
    const c = await caixa(dia.locator('[data-item="novo"]'));
    await page.mouse.move(c.x + 40, c.y + 12);
    await page.mouse.down();
    await page.mouse.move(c.x + 40, c.y + 12 + 48, { steps: 6 });
    await page.mouse.up();
    await expect(campoDeHora(grande, 'Início')).toHaveValue('11:00');
    // A data só muda em "Só este".
    const proximo = dia.getByRole('button', { name: 'Próximo dia', exact: true });
    if (escopo === 'ESTA') await proximo.click(); else await expect(proximo).toBeDisabled();
    await grande.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(grande).toBeHidden();
    const put = pedidos.filter((p) => p.metodo === 'PUT');
    // "Só este" é o padrão da API: vai sem `?escopo=` (`comEscopo` em `api/rotas.ts`).
    expect(put.map((p) => [p.busca.get('escopo') ?? 'ESTA', (p.corpo as CompromissoRequest).data, (p.corpo as CompromissoRequest).hora]))
      .toEqual([[escopo, escopo === 'ESTA' ? '2026-10-22' : '2026-10-21', '11:00']]);
  });
}

for (const [visao, caminho] of [['Semana', '/treinador/agenda?data=2026-10-12'], ['Dia', '/treinador/agenda?visao=dia&data=2026-10-15']] as const) {
  test(`${visao} já passado: "Criar" leva a grade até o dia sugerido, marca o horário e abre no centro`, async ({ page }) => {
    await abrir(page, 1280, 800, { caminho });
    await expect(page.locator(`[data-coluna="${HOJE}"]`)).toHaveCount(0);
    const janela = await abrirCriar(page, 'Compromisso com aluno');
    await expect(page.locator(`[data-coluna="${HOJE}"]`).getByTestId('horario-marcado')).toContainText('12:00 – 13:00');
    await expect(linha(janela, /^Horário: Segunda, 19 de outubro · 12:00 – 13:00/)).toBeVisible();
    await noCentro(page, janela);
  });
}

test('só com o teclado: criar, abrir a linha, escolher o fim na lista, "Mais opções" e fechar com o foco de volta no Criar', async ({ page }) => {
  await abrir(page, 1280, 800);
  const criar = page.getByRole('button', { name: 'Criar', exact: true });
  await criar.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Compromisso com aluno', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const janela = page.getByRole('dialog', { name: 'Novo evento pessoal', exact: true });
  await expect(janela.getByLabel('Título', { exact: true })).toBeFocused();
  await page.keyboard.type('Estudo fictício');
  await linha(janela, /^Horário: /).focus();
  await page.keyboard.press('Enter');
  await expect(janela.getByLabel('Data', { exact: true })).toBeFocused();
  const fim = campoDeHora(janela, 'Fim');
  await fim.focus();
  const lista = page.getByRole('listbox', { name: 'Fim (Brasília)', exact: true });
  await expect(lista).toBeVisible();
  await expect(fim).toHaveAttribute('aria-expanded', 'true');
  // Esc fecha só a lista.
  await page.keyboard.press('Escape');
  await expect(lista).toBeHidden();
  await expect(janela).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(fim).not.toHaveValue('13:00');
  const escolhido = await fim.inputValue();
  await janela.getByRole('button', { name: 'Mais opções', exact: true }).focus();
  await page.keyboard.press('Enter');
  const grande = page.getByRole('dialog', { name: 'Evento pessoal', exact: true });
  await expect(grande.getByLabel('Título', { exact: true })).toBeFocused();
  await expect(campoDeHora(grande, 'Fim')).toHaveValue(escolhido);
  await page.keyboard.press('Escape');
  await page.getByRole('alertdialog', { name: 'Sair sem salvar?' }).getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
  await expect(grande).toBeHidden();
  await expect(criar).toBeFocused();
});
