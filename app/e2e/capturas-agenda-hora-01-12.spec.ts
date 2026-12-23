import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { AgendaPessoal, Compromisso, OcorrenciaDeEvento } from '../src/api/agendaTipos';
import type { PainelTreinador } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Capturas do formato da hora na Agenda (`docs/planos/agenda-hora-01-12.md`): a lista do Início, a agenda completa e o balão
 * do compromisso aberto, em 1366 e 390, claro e escuro. Só roda com `CAPTURAS_PASTA` (a pasta das PNGs); sem ela, pula.
 * Relógio em segunda, 19/10/2026, 12:00 de Brasília. Só dados fictícios.
 */

const PASTA = process.env.CAPTURAS_PASTA;
const HOJE = '2026-10-19';
const AMANHA = '2026-10-20';

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 3,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0,
  alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0, sessoesConcluidas7Dias: 0,
};

const instante = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`).toISOString();

function compromisso(n: number, data: string, hora: string, horaFim: string, nome: string, duracaoMinutos: number): Compromisso {
  return {
    id: `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome,
    inicio: instante(data, hora), fim: instante(data, horaFim), data, hora, horaFim, duracaoMinutos, local: 'Sala 2', observacao: null,
    cancelado: false, participantes: [{ id: `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, nome, situacao: 'AGENDADO' }], versao: 0,
    serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null, lembretesMinutos: [30],
  };
}

const AGENDAS: AgendaPessoal[] = [{ id: 'b0000000-0000-4000-8000-000000000001', nome: 'Pessoal', cor: 'TURQUESA', versao: 0 }];
const COMPROMISSOS: Compromisso[] = [
  compromisso(1, HOJE, '14:30', '15:00', 'Ana Fictícia', 30),
  compromisso(2, HOJE, '17:00', '18:30', 'Bruno Exemplo', 90),
  compromisso(3, AMANHA, '07:00', '08:00', 'Carla Teste', 60),
];
const EVENTOS: OcorrenciaDeEvento[] = [{
  eventoId: 'e0000000-0000-4000-8000-000000000001', agendaId: AGENDAS[0].id, dataOriginal: HOJE, data: HOJE, hora: '20:00', horaFim: '21:00',
  inicio: instante(HOJE, '20:00'), fim: instante(HOJE, '21:00'), diaInteiro: false, titulo: 'Leitura fictícia', local: null, descricao: null,
  recorrente: false, lembretesMinutos: [],
}];

async function abrir(page: Page, tema: 'CLARO' | 'ESCURO', destino: string) {
  await fixarHoje(page);
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p),
    [TREINADOR.id, JSON.stringify({ tema, painelDoInicio: { ordem: ['agenda'], escondidos: [], meus: {} } })] as const);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR', 'ALUNO_LER'], perfil: { id: 'p1', nome: 'Treinador', acessoTotal: false },
    })),
    'GET /painel': { corpo: PAINEL },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /inscricoes/contagens': { corpo: { porSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0 }, abertas: 0, todas: 0, retornosAtrasados: 0, retornosHoje: 0 } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /atualizacoes': { corpo: [] },
    'GET /agenda/agendas': { corpo: AGENDAS },
    'GET /agenda/compromissos': (p, route) => json(route, COMPROMISSOS.filter((c) => c.data >= (p.busca.get('de') ?? '') && c.data <= (p.busca.get('ate') ?? '9999'))),
    'GET /agenda/compromissos/{id}/historico': { corpo: { eventos: [] } },
    'GET /agenda/eventos': { corpo: EVENTOS },
    'GET /agenda/resumo': { corpo: { dias: [] } },
    'GET /alunos/aniversariantes': { corpo: [] },
  });
  await page.goto(destino);
}

const salvar = async (page: Page, nome: string) => {
  mkdirSync(PASTA!, { recursive: true });
  await page.screenshot({ path: path.join(PASTA!, `${nome}.png`), fullPage: true });
};

test.describe('capturas: formato da hora na Agenda', () => {
  test.skip(!PASTA, 'Só com CAPTURAS_PASTA.');

  for (const [largura, altura] of [[1366, 900], [390, 844]] as const) {
    for (const tema of ['CLARO', 'ESCURO'] as const) {
      const sufixo = `${largura}-${tema.toLowerCase()}`;

      test(`Início e balão (${sufixo})`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: altura });
        await abrir(page, tema, '/treinador');
        const ana = page.getByRole('button', { name: /^Abrir compromisso de Ana Fictícia/ });
        await expect(ana).toBeVisible();
        await salvar(page, `inicio-lista-${sufixo}`);
        await ana.click();
        await expect(page.getByRole('dialog').getByRole('button', { name: 'Abrir detalhes', exact: true }).first()).toBeVisible();
        await salvar(page, `inicio-balao-${sufixo}`);
      });

      test(`agenda completa e balão (${sufixo})`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: altura });
        await abrir(page, tema, `/treinador/agenda?visao=semana&data=${HOJE}`);
        await expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeVisible();
        const bruno = page.getByRole('button', { name: /^Abrir compromisso de Bruno Exemplo/ }).first();
        await expect(bruno).toBeVisible();
        await salvar(page, `agenda-semana-${sufixo}`);
        await page.goto(`/treinador/agenda?visao=dia&data=${HOJE}`);
        await expect(bruno).toBeVisible();
        // Largura do intervalo escrito no bloco largo do Dia (calibra `LARGURA_PARA_INTERVALO`).
        const larguraDoIntervalo = await bruno.evaluate((el) => {
          const alvo = [...el.querySelectorAll('div')].find((d) => /^\d\d:\d\d\s?–\s?\d\d:\d\d$/.test(d.textContent ?? '') && !d.querySelector('div'));
          return alvo ? alvo.getBoundingClientRect().width : null;
        });
        console.log(`largura do intervalo no bloco (${sufixo}): ${larguraDoIntervalo}`);
        await salvar(page, `agenda-dia-${sufixo}`);
        await bruno.click();
        await expect(page.getByRole('dialog').getByRole('button', { name: 'Abrir detalhes', exact: true }).first()).toBeVisible();
        await salvar(page, `agenda-balao-${sufixo}`);
      });
    }
  }
});
