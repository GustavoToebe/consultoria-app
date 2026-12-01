import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { AgendaPessoal, Compromisso, OcorrenciaDeEvento } from '../src/api/agendaTipos';
import type { AniversarianteDoAluno } from '../src/api/aniversariosTipos';
import type { PainelTreinador } from '../src/api/tipos';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Capturas do cartão Agenda do Início mostrando o mês (`docs/planos/agenda-mes-03-12.md`): o mês com vários dias, hoje vazio,
 * a virada para o mês seguinte nos 7 últimos dias e a lista rolada, em 390, 1280 e 1920 (só o mês cheio), claro e escuro.
 * Só roda com `CAPTURAS_PASTA` (a pasta das PNGs); sem ela, pula. Relógio ao meio-dia de Brasília do dia de cada cenário.
 * Só dados fictícios.
 */

const PASTA = process.env.CAPTURAS_PASTA;

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 12,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0,
  alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0, sessoesConcluidas7Dias: 0,
};

const instante = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`).toISOString();
const id = (prefixo: string, n: number) => `${prefixo}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function compromisso(n: number, data: string, hora: string, horaFim: string, nomes: string[]): Compromisso {
  return {
    id: id('c', n), responsavelId: TREINADOR.id, responsavelNome: null, inicio: instante(data, hora), fim: instante(data, horaFim), data, hora, horaFim,
    duracaoMinutos: 60, local: null, observacao: null, cancelado: false, versao: 0, serieId: null, ocorrenciaDaSerie: null, totalDaSerie: null,
    lembretesMinutos: [], participantes: nomes.map((nome, i) => ({ id: id('a', n * 10 + i), nome, situacao: 'AGENDADO' as const })),
  };
}

const AGENDAS: AgendaPessoal[] = [{ id: id('b', 1), nome: 'Pessoal', cor: 'TURQUESA', versao: 0 }];
function evento(n: number, data: string, titulo: string, hora: string | null = null, horaFim: string | null = null): OcorrenciaDeEvento {
  return {
    eventoId: id('e', n), agendaId: AGENDAS[0].id, dataOriginal: data, data, hora, horaFim, diaInteiro: hora === null, titulo, local: null, descricao: null,
    recorrente: false, lembretesMinutos: [], inicio: instante(data, hora ?? '00:00'), fim: hora ? instante(data, horaFim ?? hora) : instante(data, '23:59'),
  };
}

interface Cenario {
  hoje: string;
  compromissos: Compromisso[];
  eventos?: OcorrenciaDeEvento[];
  aniversariantes?: AniversarianteDoAluno[];
}

/** Terça, 01/12: o mês cheio, com evento de dia inteiro, aniversário, grupo e hoje com dois horários. */
const MES: Cenario = {
  hoje: '2026-12-01',
  compromissos: [
    compromisso(1, '2026-12-01', '14:30', '15:30', ['Ana Fictícia']),
    compromisso(2, '2026-12-01', '18:00', '19:00', ['Bruno Exemplo', 'Carla Teste', 'Davi Modelo']),
    compromisso(3, '2026-12-03', '07:00', '08:00', ['Eva Fictícia']),
    compromisso(4, '2026-12-09', '10:00', '11:00', ['Fábio Exemplo']),
    compromisso(5, '2026-12-16', '17:50', '18:50', ['Gina Teste']),
    compromisso(6, '2026-12-22', '09:00', '10:00', ['Hugo Fictício']),
  ],
  eventos: [evento(1, '2026-12-05', 'Congresso fictício'), evento(2, '2026-12-11', 'Dentista fictício', '08:00', '09:00')],
  aniversariantes: [{ alunoId: id('a', 900), nome: 'Iara Fictícia', dia: 7, mes: 12, diasAte: 6 }],
};
/** Quinta, 10/12, sem nada hoje. */
const HOJE_VAZIO: Cenario = {
  hoje: '2026-12-10',
  compromissos: [compromisso(11, '2026-12-12', '09:00', '10:00', ['Ana Fictícia']), compromisso(12, '2026-12-18', '16:00', '17:00', ['Bruno Exemplo'])],
};
/** Segunda, 28/12: os 7 últimos dias de dezembro, a lista segue em janeiro. */
const VIRADA: Cenario = {
  hoje: '2026-12-28',
  compromissos: [
    compromisso(21, '2026-12-28', '15:00', '16:00', ['Carla Teste']),
    compromisso(22, '2026-12-30', '08:00', '09:00', ['Davi Modelo']),
    compromisso(23, '2027-01-05', '10:00', '11:00', ['Eva Fictícia']),
    compromisso(24, '2027-01-19', '18:00', '19:00', ['Fábio Exemplo']),
  ],
  eventos: [evento(21, '2027-01-01', 'Feriado fictício')],
};
/** Muitos dias: a lista rola dentro do cartão. */
const ROLAGEM: Cenario = {
  hoje: '2026-12-01',
  compromissos: Array.from({ length: 18 }, (_, i) => compromisso(100 + i, `2026-12-${String(1 + i).padStart(2, '0')}`, '19:00', '20:00', [`Aluno Fictício ${i + 1}`])),
};

async function abrir(page: Page, tema: 'CLARO' | 'ESCURO', c: Cenario) {
  await page.clock.setFixedTime(new Date(`${c.hoje}T12:00:00-03:00`));
  await page.addInitScript(([usuario, p]) => localStorage.setItem(`treinos:${usuario}:preferencias`, p),
    [TREINADOR.id, JSON.stringify({ tema, painelDoInicio: { ordem: ['agenda'], escondidos: [], meus: {} } })] as const);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR', 'ALUNO_LER'], perfil: { id: 'p1', nome: 'Treinador', acessoTotal: false },
    })),
    'GET /painel': { corpo: PAINEL },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /inscricoes/contagens': { corpo: { porSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0 }, abertas: 0, todas: 0, retornosAtrasados: 0, retornosHoje: 0 } },
    'GET /agenda/agendas': { corpo: AGENDAS },
    'GET /agenda/compromissos': { corpo: c.compromissos },
    'GET /agenda/eventos': { corpo: c.eventos ?? [] },
    'GET /alunos/aniversariantes': { corpo: c.aniversariantes ?? [] },
  });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
}

const regiao = (page: Page) => page.getByRole('region', { name: /^Agenda de hoje a / });

async function salvar(page: Page, nome: string) {
  mkdirSync(PASTA!, { recursive: true });
  await page.screenshot({ path: path.join(PASTA!, `${nome}.png`) });
}

test.describe('capturas: Agenda do Início mostrando o mês', () => {
  test.skip(!PASTA, 'Só com CAPTURAS_PASTA.');

  for (const [largura, altura] of [[390, 844], [1280, 900], [1920, 1080]] as const) {
    for (const tema of ['CLARO', 'ESCURO'] as const) {
      const sufixo = `${largura}-${tema.toLowerCase()}`;

      test(`mês com vários dias (${sufixo})`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: altura });
        await abrir(page, tema, MES);
        await expect(page.getByRole('heading', { name: 'Dezembro', level: 3 })).toBeVisible();
        await expect(page.getByRole('button', { name: /^Abrir compromisso de Ana Fictícia/ }).getByText('Agendado', { exact: true })).toBeVisible();
        await regiao(page).scrollIntoViewIfNeeded();
        await salvar(page, `mes-${sufixo}`);
      });

      if (largura === 1920) continue;

      test(`hoje vazio (${sufixo})`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: altura });
        await abrir(page, tema, HOJE_VAZIO);
        await expect(page.getByText('Nada agendado', { exact: true })).toBeVisible();
        await regiao(page).scrollIntoViewIfNeeded();
        await salvar(page, `hoje-vazio-${sufixo}`);
      });

      test(`virada para o mês seguinte (${sufixo})`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: altura });
        await abrir(page, tema, VIRADA);
        await expect(page.getByRole('heading', { name: 'Janeiro de 2027', level: 3 })).toBeVisible();
        await regiao(page).scrollIntoViewIfNeeded();
        await salvar(page, `virada-${sufixo}`);
      });

      test(`lista rolada (${sufixo})`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: altura });
        await abrir(page, tema, ROLAGEM);
        const lista = regiao(page);
        await lista.scrollIntoViewIfNeeded();
        await lista.evaluate((el) => { el.scrollTop = 260; });
        await expect.poll(() => lista.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
        await salvar(page, `rolagem-${sufixo}`);
      });
    }
  }
});
