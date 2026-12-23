import { expect, type Locator, type Page, test } from '@playwright/test';

import type { AgendaPessoal, Compromisso, EventoDetalhe, OcorrenciaDeEvento } from '../src/api/agendaTipos';
import type { AlunoResumo } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, type PedidoFalso, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';

/**
 * agenda: editor unificado (30/11; `docs/planos/agenda-lista-e-editor-unificado-30-11.md`, G3): o `EditorDaAgenda` para o
 * compromisso com aluno e o evento pessoal. Criar com o segmento do tipo; hora digitável (HH:MM) com a lista de apoio;
 * atalhos de duração; fim antes do início com erro no campo; repetição com término ("Nunca" desabilitado no compromisso);
 * dia inteiro só no evento; notificações até 5; editar os dois tipos pelo balão com "Só este / Este e os próximos / Todos"
 * (a data só muda em "Só este"; no evento a agenda só em "Todos" e as notificações fora de "Só este"); 422 no campo e 409 no
 * rodapé; Enter salva; Esc com algo digitado pergunta. A exclusão é do balão (G2, `agenda-balao-e-detalhes.spec.ts`). Relógio:
 * segunda, 19/10/2026, 12:00 de Brasília. Só dados fictícios. Capturas em `E2E_CAPTURAS` (sem ela, na pasta do teste).
 */

const HOJE = '2026-10-19';
const ANA: AlunoResumo = { id: 'a0000000-0000-4000-8000-000000000001', nome: 'Ana Fictícia', ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null, atualizacao: null };
const AGENDAS: AgendaPessoal[] = [{ id: 'g1', nome: 'Pessoal', cor: 'AZUL', versao: 0 }, { id: 'g2', nome: 'Estudos', cor: 'VIOLETA', versao: 0 }];
const captura = (nome: string) => (process.env.E2E_CAPTURAS ? `${process.env.E2E_CAPTURAS}/${nome}` : test.info().outputPath(nome));
const instante = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`).toISOString();

const SERIE: Compromisso = {
  id: 'k1', responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome, participantes: [{ id: ANA.id, nome: ANA.nome, situacao: 'AGENDADO' }],
  cancelado: false, tipo: 'OUTRO', serieId: 's1', ocorrenciaDaSerie: 2, totalDaSerie: 6, inicio: instante(HOJE, '09:00'), fim: instante(HOJE, '10:00'), data: HOJE,
  hora: '09:00', horaFim: '10:00', duracaoMinutos: 60, local: null, observacao: null, versao: 4, lembretesMinutos: [30],
};
const OCORRENCIA: OcorrenciaDeEvento & { lembretesMinutos: number[] } = {
  eventoId: 'ev1', agendaId: 'g1', dataOriginal: HOJE, data: HOJE, hora: '14:00', horaFim: '15:00', inicio: instante(HOJE, '14:00'),
  fim: instante(HOJE, '15:00'), diaInteiro: false, titulo: 'Corrida de teste', local: null, descricao: null, recorrente: true, lembretesMinutos: [30],
};
const DETALHE: EventoDetalhe & { lembretesMinutos: number[] } = {
  id: 'ev1', agendaId: 'g1', titulo: 'Corrida de teste', local: null, descricao: null, data: '2026-10-12', diaInteiro: false, hora: '14:00',
  duracaoMinutos: 60, repeticao: { tipo: 'SEMANAL', diasDaSemana: ['MONDAY'], vezes: 10 }, versao: 2, ocorrencia: OCORRENCIA, lembretesMinutos: [30],
};

/** Compromisso avulso gravado antes da regra do mesmo dia (23:30 + 1 h, termina 00:30 do dia seguinte). */
const CAIO: AlunoResumo = { ...ANA, id: 'a0000000-0000-4000-8000-000000000003', nome: 'Caio Noturno' };
const NOITE: Compromisso = {
  ...SERIE, id: 'k2', participantes: [{ id: CAIO.id, nome: CAIO.nome, situacao: 'AGENDADO' }], serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null,
  inicio: instante(HOJE, '23:30'), fim: instante('2026-10-20', '00:30'), hora: '23:30', horaFim: '00:30', versao: 7,
};

async function abrir(page: Page, o: { escuro?: boolean; extra?: RespostasApi; compromissos?: Compromisso[] } = {}) {
  await fixarHoje(page);
  if (o.escuro) await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), TREINADOR.id);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR', 'ATUALIZACAO_LER', 'ALUNO_LER', 'ALUNO_SENSIVEL_LER', 'ALUNO_SENSIVEL_ALTERAR'],
    })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 1, alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [] } },
    'GET /alunos': { corpo: { itens: [ANA], total: 1 } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /atualizacoes': { corpo: [] },
    'GET /agenda/compromissos': (p, route) => json(route, (o.compromissos ?? [SERIE]).filter((c) => c.data >= (p.busca.get('de') ?? '') && c.data <= (p.busca.get('ate') ?? ''))),
    'GET /agenda/compromissos/alunos-ocupados': { corpo: [] },
    'GET /agenda/compromissos/{id}/historico': { corpo: { eventos: [] } },
    'GET /agenda/agendas': { corpo: AGENDAS },
    'GET /agenda/eventos': { corpo: [OCORRENCIA] },
    'GET /agenda/eventos/{id}': { corpo: DETALHE },
    'GET /agenda/resumo': { corpo: { dias: [] } },
    'POST /agenda/eventos/cruzamentos': { corpo: { quantidade: 0, datas: [], incompleto: false } },
    'POST /agenda/eventos': (p, route) => json(route, { ...DETALHE, id: 'ev-novo', ...(p.corpo as object) }),
    'PUT /agenda/eventos/{id}': (p, route) => json(route, { ...DETALHE, ...(p.corpo as object), versao: 3 }),
    'POST /agenda/compromissos': (p, route) => json(route, { ...SERIE, id: 'k-novo', ...(p.corpo as object) }),
    'PUT /agenda/compromissos/{id}': (_p, route) => json(route, { ...SERIE, versao: 5 }),
    ...o.extra,
  });
  await page.goto(`/treinador/agenda?visao=dia&data=${HOJE}`);
  await expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeVisible();
  return api;
}

const pedidosDe = (pedidos: PedidoFalso[], metodo: string, caminho: string) => pedidos.filter((p) => p.metodo === metodo && p.caminho === caminho);

async function criar(page: Page, tipo: 'Compromisso com aluno' | 'Evento pessoal'): Promise<Locator> {
  await page.getByRole('button', { name: 'Criar', exact: true }).click();
  await page.getByRole('menu', { name: 'Criar' }).getByRole('menuitem', { name: new RegExp(`^${tipo}\\.`) }).click();
  const folha = page.getByRole('dialog', { name: 'Criar', exact: true });
  await expect(folha.getByRole('radio', { name: tipo, exact: true, checked: true })).toBeVisible();
  return folha;
}

async function editar(page: Page, bloco: RegExp, resumo: string, titulo: string): Promise<Locator> {
  await page.getByRole('button', { name: bloco }).first().click();
  await page.getByRole('dialog', { name: resumo }).getByRole('button', { name: 'Editar', exact: true }).click();
  const folha = page.getByRole('dialog', { name: titulo, exact: true });
  await expect(folha).toBeVisible();
  return folha;
}

const hora = (folha: Locator, nome: 'Início' | 'Fim') => folha.getByRole('textbox', { name: nome, exact: true });

for (const [largura, altura, escuro] of [[1920, 1080, false], [1920, 1080, true], [390, 844, false], [390, 844, true]] as const) {
  const tema = escuro ? 'escuro' : 'claro';
  test.describe(`${largura} px, tema ${tema}`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    test('criar compromisso: hora digitável, atalhos, fim antes do início, repetição com término e notificações', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, { escuro });
      const folha = await criar(page, 'Compromisso com aluno');
      // Sem título nem dia inteiro no compromisso (A2).
      await expect(folha.getByRole('textbox', { name: 'Título', exact: true })).toHaveCount(0);
      await expect(folha.getByRole('switch', { name: 'Dia inteiro' })).toHaveCount(0);
      await expect(folha.getByText('Alunos · 0 de 20')).toBeVisible();

      // Hora digitável com máscara: "0930" vira 09:30; o fim acompanha (1 h).
      await hora(folha, 'Início').fill('0930');
      await expect(hora(folha, 'Início')).toHaveValue('09:30');
      await expect(hora(folha, 'Fim')).toHaveValue('10:30');
      // A lista continua de apoio.
      await folha.getByRole('button', { name: 'Escolher início na lista', exact: true }).click();
      await page.getByRole('dialog', { name: 'Início (Brasília)', exact: true }).getByRole('radio', { name: '09:00', exact: true }).click();
      await expect(hora(folha, 'Início')).toHaveValue('09:00');
      // Atalhos de duração.
      await folha.getByRole('radio', { name: '1h30', exact: true }).click();
      await expect(hora(folha, 'Fim')).toHaveValue('10:30');
      // Fim antes do início: erro curto no próprio campo.
      await hora(folha, 'Fim').fill('08:00');
      await expect(folha.getByText('Fim: O fim precisa ser depois do início.', { exact: true })).toBeVisible();
      await hora(folha, 'Fim').fill('09:45');
      await expect(folha.getByText('Fim: O fim precisa ser depois do início.', { exact: true })).toHaveCount(0);
      await expect(folha.getByText('45 min', { exact: true }).first()).toBeVisible();

      // Repetição: Toda semana com a segunda marcada; "Nunca" desabilitado no compromisso; após 4 vezes.
      await folha.getByRole('button', { name: /^Repetição: Não se repete/ }).click();
      await page.getByRole('dialog', { name: 'Repetição', exact: true }).getByRole('radio', { name: 'Toda semana', exact: true }).click();
      await expect(folha.getByRole('checkbox', { name: 'Segunda-feira' })).toHaveAttribute('aria-checked', 'true');
      await expect(folha.getByRole('radio', { name: 'Nunca', exact: true })).toBeDisabled();
      await folha.getByRole('radio', { name: 'Depois de algumas vezes', exact: true }).click();
      await folha.getByRole('textbox', { name: 'Quantas vezes' }).fill('4');
      await expect(folha.getByText('Repete toda segunda, 4 vezes', { exact: true })).toBeVisible();
      await expect(folha.getByText('4 compromissos, de 19/10 a 09/11', { exact: true })).toBeVisible();

      // Aluno e notificações (até 5, com as sugestões livres; a sexta fica desabilitada com o motivo).
      await folha.getByRole('button', { name: /^Aluno: Adicionar/ }).click();
      await page.getByRole('dialog', { name: 'Adicionar aluno' }).getByRole('radio', { name: ANA.nome }).click();
      for (let i = 0; i < 4; i += 1) await folha.getByRole('button', { name: 'Adicionar notificação', exact: true }).click();
      await expect(folha.getByText('Notificações · 5 de 5')).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Adicionar notificação', exact: true })).toBeDisabled();
      await page.screenshot({ path: captura(`editor-compromisso-${largura}-${tema}.png`), fullPage: true });

      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha).toBeHidden();
      expect(pedidosDe(pedidos, 'POST', '/agenda/compromissos').map((p) => p.corpo)).toEqual([expect.objectContaining({
        alunoIds: [ANA.id], data: HOJE, hora: '09:00', duracaoMinutos: 45, lembretesMinutos: [30, 10, 60, 120, 1440],
        repeticao: { tipo: 'SEMANAL', diasDaSemana: ['MONDAY'], vezes: 4 },
      })]);
      expect(errosDaPagina).toEqual([]);
    });

    test('criar evento: dia inteiro, repetição sem fim e notificação sugerida de 30 min', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, { escuro });
      const folha = await criar(page, 'Evento pessoal');
      await folha.getByRole('textbox', { name: 'Título', exact: true }).fill('Estudo de teste');
      await expect(folha.getByText('Notificações · 1 de 5')).toBeVisible();
      await folha.getByRole('switch', { name: 'Dia inteiro' }).click();
      await expect(hora(folha, 'Início')).toHaveCount(0);
      await folha.getByRole('button', { name: /^Repetição: / }).click();
      await page.getByRole('dialog', { name: 'Repetição', exact: true }).getByRole('radio', { name: 'Todo dia', exact: true }).click();
      await expect(folha.getByText('Repete todo dia, sem fim', { exact: true })).toBeVisible();
      await page.screenshot({ path: captura(`editor-evento-${largura}-${tema}.png`), fullPage: true });
      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha).toBeHidden();
      expect(pedidosDe(pedidos, 'POST', '/agenda/eventos').map((p) => p.corpo)).toEqual([expect.objectContaining({
        titulo: 'Estudo de teste', diaInteiro: true, hora: null, duracaoMinutos: null, repeticao: { tipo: 'DIARIA' }, lembretesMinutos: [30],
      })]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

for (const [largura, altura] of [[1920, 1080], [390, 844]] as const) {
  test.describe(`${largura} px: edição e erros`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    for (const escuro of [false, true]) {
    const tema = escuro ? 'escuro' : 'claro';
    test(`editar compromisso de série: Só este, Este e os próximos, Todos; a data só muda em Só este (${tema})`, async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, { escuro });
      const folha = await editar(page, /^Abrir compromisso de Ana Fictícia/, 'Resumo do compromisso', 'Editar compromisso');
      await expect(folha.getByRole('radio', { name: 'Compromisso com aluno' })).toHaveCount(0);
      await expect(folha.getByRole('radio', { name: 'Só este', exact: true, checked: true })).toBeVisible();
      await expect(folha.getByRole('button', { name: /^Repetição:/ })).toHaveCount(0);
      const data = folha.getByRole('textbox', { name: 'Data', exact: true });
      await expect(data).toBeEditable();
      await folha.getByRole('radio', { name: 'Este e os próximos', exact: true }).click();
      await expect(data).not.toBeEditable();
      await expect(folha.getByText('A data só muda em "Só este".', { exact: true })).toBeVisible();
      await folha.getByRole('radio', { name: 'Todos', exact: true }).click();
      await hora(folha, 'Início').fill('10:00');
      await page.screenshot({ path: captura(`editor-escopo-${largura}-${tema}.png`), fullPage: true });
      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha).toBeHidden();
      const put = pedidosDe(pedidos, 'PUT', '/agenda/compromissos/k1');
      expect(put).toHaveLength(1);
      expect(put[0].busca.get('escopo')).toBe('TODAS');
      expect(put[0].corpo).toEqual(expect.objectContaining({ data: HOJE, hora: '10:00', versao: 4 }));
      expect(errosDaPagina).toEqual([]);
    });

    test(`compromisso não passa da meia-noite: erro no campo, também no gravado; o fim 00:00 é o fim do dia (${tema})`, async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, {
        escuro, compromissos: [SERIE, NOITE], extra: { 'GET /alunos': { corpo: { itens: [ANA, CAIO], total: 2 } }, 'PUT /agenda/compromissos/{id}': (_p, route) => json(route, { ...NOITE, versao: 8 }) },
      });
      // Gustavo, 30/11: o compromisso termina no mesmo dia, com este texto no campo do fim.
      const erroDoFim = (folha: Locator) => folha.getByText('Fim: O compromisso precisa terminar no mesmo dia', { exact: true });
      const folha = await editar(page, /^Abrir compromisso de Caio Noturno/, 'Resumo do compromisso', 'Editar compromisso');
      await expect(hora(folha, 'Início')).toHaveValue('23:30');
      await expect(hora(folha, 'Fim')).toHaveValue('00:30');
      // O gravado que passa já abre com o erro, antes de salvar; salvar não chama a API.
      await expect(erroDoFim(folha)).toBeVisible();
      await page.screenshot({ path: captura(`editor-meia-noite-erro-${largura}-${tema}.png`), fullPage: true });
      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha).toBeVisible();
      expect(pedidosDe(pedidos, 'PUT', '/agenda/compromissos/k2')).toHaveLength(0);
      // Fim 00:00 é a meia-noite do fim do dia: vale (30 min).
      await hora(folha, 'Fim').fill('00:00');
      await expect(erroDoFim(folha)).toHaveCount(0);
      await expect(folha.getByText('30 min', { exact: true }).first()).toBeVisible();
      await page.screenshot({ path: captura(`editor-meia-noite-${largura}-${tema}.png`), fullPage: true });
      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha).toBeHidden();
      expect(pedidosDe(pedidos, 'PUT', '/agenda/compromissos/k2').map((p) => p.corpo)).toEqual([expect.objectContaining({ hora: '23:30', duracaoMinutos: 30, versao: 7 })]);
      expect(errosDaPagina).toEqual([]);
    });
    }

    test('editar evento de série: agenda só em Todos, notificações fora de Só este', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page);
      const folha = await editar(page, /^Abrir evento Corrida de teste/, 'Resumo do evento', 'Editar evento');
      await expect(folha.getByRole('radio', { name: 'Só este', exact: true, checked: true })).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Adicionar notificação', exact: true })).toBeDisabled();
      await expect(folha.getByText('As notificações valem para a série inteira: escolha "Este e os próximos" ou "Todos".').first()).toBeVisible();
      await expect(folha.getByRole('button', { name: /^Agenda: Pessoal/ })).toBeDisabled();
      await folha.getByRole('button', { name: 'Adicionar notificação', exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: captura(`editor-escopo-evento-travas-${largura}.png`), fullPage: true });
      await folha.getByRole('radio', { name: 'Todos', exact: true }).click();
      await expect(folha.getByRole('button', { name: /^Agenda: Pessoal/ })).toBeEnabled();
      await folha.getByRole('button', { name: 'Adicionar notificação', exact: true }).click();
      await folha.getByRole('textbox', { name: 'Notificação 2: quantidade' }).fill('2');
      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha).toBeHidden();
      const put = pedidosDe(pedidos, 'PUT', '/agenda/eventos/ev1');
      expect(put).toHaveLength(1);
      expect(put[0].busca.get('escopo')).toBe('TODAS');
      expect(put[0].corpo).toEqual(expect.objectContaining({ versao: 2, lembretesMinutos: [30, 2] }));
      expect(errosDaPagina).toEqual([]);
    });

    test('422 no campo, 409 no rodapé com o rascunho; Enter salva; Esc com algo digitado pergunta', async ({ page }) => {
      let vez = 0;
      const { pedidos } = await abrir(page, {
        extra: {
          'POST /agenda/eventos': (_p, route) => {
            vez += 1;
            const e = vez === 1 ? erroApi(422, 'Confira.', 'EVENTO_INVALIDO', [{ field: 'titulo', message: 'Título recusado pela API.' }])
              : erroApi(409, 'Conflito.', 'CONFLITO_EDICAO');
            return route.fulfill({ status: e.status, contentType: 'application/json', body: JSON.stringify(e.corpo) });
          },
        },
      });
      const folha = await criar(page, 'Evento pessoal');
      const titulo = folha.getByRole('textbox', { name: 'Título', exact: true });
      await titulo.fill('Rascunho de teste');
      await titulo.press('Enter');
      await expect(folha.getByText('Título recusado pela API.')).toBeVisible();
      await expect(titulo).toHaveValue('Rascunho de teste');
      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha.getByText(/Outra pessoa ou aba alterou este evento/)).toBeVisible();
      await expect(titulo).toHaveValue('Rascunho de teste');
      expect(pedidosDe(pedidos, 'POST', '/agenda/eventos')).toHaveLength(2);
      await page.screenshot({ path: captura(`editor-erro-${largura}.png`), fullPage: true });
      await page.keyboard.press('Escape');
      await expect(page.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeVisible();
    });
  });
}
