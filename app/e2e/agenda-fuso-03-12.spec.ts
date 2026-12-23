import { expect, test, type Page } from '@playwright/test';

import type { AgendaPessoal, AvisoDeCompromisso, Compromisso, CompromissoDoAluno } from '../src/api/agendaTipos';
import type { PainelTreinador } from '../src/api/tipos';
import { fixarHoje, sessaoDeAlunoComTreino, SESSOES_COM_DIAS } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * A hora da Agenda é a de Brasília com o navegador em UTC (lote-03-12, D6; `docs/planos/agenda-mes-03-12.md`, "Fuso (T-001)"):
 * um compromisso marcado às 05:00 de Brasília (08:00 UTC) aparece às 05:00 no cartão "Agenda" do Início do treinador, na
 * agenda completa e no Início do aluno (aviso e "Seus compromissos"); 08:00 não aparece em lugar nenhum. O cartão do Início
 * só é conferido pelo nome acessível do compromisso, para valer com o desenho do mês (T-002). Relógio em segunda, 19/10/2026,
 * 12:00 de Brasília. Só dados fictícios.
 */

test.use({ timezoneId: 'UTC' });

const AMANHA = '2026-10-20';
const INICIO = '2026-10-20T08:00:00.000Z';
const FIM = '2026-10-20T09:00:00.000Z';
const FALADO = /^Abrir compromisso de Ana Fictícia, das 5h às 6h/;

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 1,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0,
  alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0, sessoesConcluidas7Dias: 0,
};
const AGENDAS: AgendaPessoal[] = [{ id: 'b0000000-0000-4000-8000-000000000001', nome: 'Pessoal', cor: 'TURQUESA', versao: 0 }];
// Como a API devolve: `inicio`/`fim` em UTC, `data`/`hora`/`horaFim` de Brasília.
const COMPROMISSO: Compromisso = {
  id: 'c0000000-0000-4000-8000-000000000001', responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome, inicio: INICIO, fim: FIM,
  data: AMANHA, hora: '05:00', horaFim: '06:00', duracaoMinutos: 60, local: 'Sala 2', observacao: null, cancelado: false,
  participantes: [{ id: 'a0000000-0000-4000-8000-000000000001', nome: 'Ana Fictícia', situacao: 'AGENDADO' }], versao: 0,
  serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null, lembretesMinutos: [30],
};
const DO_ALUNO: CompromissoDoAluno = {
  id: COMPROMISSO.id, inicio: INICIO, fim: FIM, data: AMANHA, hora: '05:00', horaFim: '06:00', duracaoMinutos: 60, local: 'Sala 2',
  situacao: 'AGENDADO', responsavelNome: 'Treinadora Teste', lembretesMinutos: [30],
};
const AVISO: AvisoDeCompromisso = { id: 'av000000-0000-4000-8000-000000000001', tipo: 'NOVO', inicio: INICIO, responsavelNome: 'Treinadora Teste' };

async function navegadorEmUtc(page: Page) {
  expect(await page.evaluate(() => new Date().getTimezoneOffset())).toBe(0);
}

async function abrirTreinador(page: Page, destino: string) {
  await fixarHoje(page);
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p),
    [TREINADOR.id, JSON.stringify({ painelDoInicio: { ordem: ['agenda'], escondidos: [], meus: {} } })] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR', 'ALUNO_LER'], perfil: { id: 'p1', nome: 'Treinador', acessoTotal: false },
    })),
    'GET /painel': { corpo: PAINEL },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /inscricoes/contagens': { corpo: { porSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0 }, abertas: 0, todas: 0, retornosAtrasados: 0, retornosHoje: 0 } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /atualizacoes': { corpo: [] },
    'GET /agenda/agendas': { corpo: AGENDAS },
    'GET /agenda/compromissos': (p, route) => json(route, [COMPROMISSO].filter((c) => c.data >= (p.busca.get('de') ?? '') && c.data <= (p.busca.get('ate') ?? '9999'))),
    'GET /agenda/compromissos/{id}/historico': { corpo: { eventos: [] } },
    'GET /agenda/eventos': { corpo: [] },
    'GET /agenda/resumo': { corpo: { dias: [] } },
    'GET /alunos/aniversariantes': { corpo: [] },
  });
  await page.goto(destino);
  await navegadorEmUtc(page);
  return api;
}

for (const [largura, altura] of [[1280, 900], [390, 844]] as const) {
  test.describe(`${largura} px, navegador em UTC`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    test('Início do treinador: o compromisso das 05:00 de Brasília aparece às 5h', async ({ page }) => {
      const { errosDaPagina } = await abrirTreinador(page, '/treinador');
      await expect(page.getByRole('button', { name: FALADO }).first()).toBeVisible();
      await expect(page.getByRole('button', { name: /^Abrir compromisso de Ana Fictícia, das 8h/ })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('agenda completa (dia): às 05:00, no dia 20/10', async ({ page }) => {
      const { errosDaPagina } = await abrirTreinador(page, `/treinador/agenda?visao=dia&data=${AMANHA}`);
      await expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeVisible();
      await expect(page.getByRole('button', { name: FALADO }).first()).toBeVisible();
      // No PC o bloco da grade escreve a hora; no celular, a linha da lista do dia ("05:00 – 06:00 · Ana Fictícia"). A régua
      // lateral da grade tem "08:00" sozinho: por isso o texto proibido é o do intervalo.
      await expect(page.getByText(/05:00( – 06:00)?/).first()).toBeVisible();
      await expect(page.getByText(/08:00 – /)).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('Início do aluno: aviso e "Seus compromissos" às 05:00', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixarHoje(page);
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS)),
    'GET /aluno/dieta': { corpo: { dieta: null } },
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/compromissos': { corpo: [DO_ALUNO] },
    'GET /aluno/avisos-de-compromisso': { corpo: [AVISO] },
  });
  await page.goto('/aluno');
  await navegadorEmUtc(page);
  await expect(page.getByText('Novo compromisso: 20/10 às 05:00 com Treinadora Teste', { exact: true })).toBeVisible();
  await expect(page.getByText(/20\/10 · 05:00 – 06:00$/)).toBeVisible();
  await expect(page.getByText(/08:00/)).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});
