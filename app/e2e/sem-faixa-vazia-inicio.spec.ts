import { expect, test, type Page } from '@playwright/test';

import type { AniversarianteDoAluno } from '../src/api/aniversariosTipos';
import type { PaginaInadimplentes } from '../src/api/financeiroTipos';
import type { Compromisso } from '../src/api/agendaTipos';
import type { PainelTreinador, RecordesDaSemana } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { PAINEL_COM_DADOS } from './financeiro-falso';

/**
 * Guarda VERTICAL do "sem faixa vazia" no Início. Desde 08/12 o Início normal é igual à edição: linhas da grade (o tamanho
 * Pequeno/Médio/Grande vale) e a linha estica os blocos à altura do maior, então um bloco baixo (Aniversários com uma linha)
 * não deixa buraco embaixo: o cartão vai até a base da linha. Em cada resolução dos monitores 16:9 e 21:9, com o menu aberto
 * e recolhido, e nos três cenários de dados (poucos dados, muitos dados e blocos vazios), confere por geometria que (1) os
 * blocos de uma linha têm o mesmo topo e a mesma base (2 px de folga de arredondamento); (2) entre duas linhas o vão é o
 * espaçamento padrão (16 px); (3) nenhuma rolagem horizontal. Só dados fictícios; relógio em 19/10/2026.
 */

const GAP = 16;
const FOLGA = 2;
const idDe = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const PAINEL_POUCOS: PainelTreinador = {
  atualizacoesParaRevisar: 1, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 1, alunosAtivos: 3,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0,
  alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0, sessoesConcluidas7Dias: 2,
};
const PAINEL_MUITOS: PainelTreinador = {
  atualizacoesParaRevisar: 31, atualizacoesAtrasadas: 12, atualizacoesAvisaramAtraso: 4, atualizacoesProximas: 25, alunosAtivos: 240,
  alunosSemRegistro: Array.from({ length: 20 }, (_, i) => ({ id: idDe(100 + i), nome: `Aluno Fictício ${i + 1}`, ultimoRegistro: '2026-10-05' })),
  ultimasExecucoes: [], planosTerminando: [],
  pastasARenovar: 23, pastasParaRenovar: [], alunosSemPastaComPeriodo: 9, alunosSemRegistroTotal: 64, alunosSemAcesso: 17, alunosInativos: 33,
  sessoesConcluidas7Dias: 180,
};
const RECORDES: RecordesDaSemana = { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] };
const INADIMPLENTES: PaginaInadimplentes = { itens: [], total: 3, cobrancas: 4, valorTotalCentavos: 124_000, pagina: 0 };

const UM: AniversarianteDoAluno[] = [{ alunoId: idDe(101), nome: 'Aluna Fictícia Um', dia: 19, mes: 10, diasAte: 0, telefone: null }];
const DOZE: AniversarianteDoAluno[] = Array.from({ length: 12 }, (_, i) => ({ alunoId: idDe(200 + i), nome: `Pessoa Fictícia ${String.fromCharCode(65 + i)}`, dia: 19 + i, mes: 10, diasAte: i, telefone: null }));
const COMPROMISSOS: Compromisso[] = Array.from({ length: 6 }, (_, i) => ({
  id: `c0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, responsavelId: TREINADOR.id, responsavelNome: null,
  inicio: `2026-10-19T${String(12 + i).padStart(2, '0')}:00:00Z`, fim: `2026-10-19T${String(13 + i).padStart(2, '0')}:00:00Z`,
  data: '2026-10-19', hora: `${String(9 + i).padStart(2, '0')}:00`, horaFim: `${String(10 + i).padStart(2, '0')}:00`, duracaoMinutos: 60,
  local: null, observacao: null, cancelado: false, participantes: [{ id: idDe(900 + i), nome: `Aluna Fictícia ${i + 1}`, situacao: 'AGENDADO' }],
  versao: 0, serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null, lembretesMinutos: [],
}));

const CENARIOS = {
  'poucos dados': { painel: PAINEL_POUCOS, aniversarios: UM, compromissos: [] as Compromisso[] },
  'muitos dados': { painel: PAINEL_MUITOS, aniversarios: DOZE, compromissos: COMPROMISSOS },
  'blocos vazios': { painel: PAINEL_POUCOS, aniversarios: [] as AniversarianteDoAluno[], compromissos: [] as Compromisso[] },
} as const;

const RESOLUCOES = [
  { nome: '1280×720', largura: 1280, altura: 720 },
  { nome: '1366×768', largura: 1366, altura: 768 },
  { nome: '1920×1080', largura: 1920, altura: 1080 },
  { nome: '2560×1080', largura: 2560, altura: 1080 },
  { nome: '3440×1440', largura: 3440, altura: 1440 },
] as const;

const TODAS = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'REGISTRO_LER', 'TREINO_LER', 'AGENDA_LER', 'FINANCEIRO_LER', 'ALUNO_LER'];

async function abrir(page: Page, largura: number, altura: number, cenario: (typeof CENARIOS)[keyof typeof CENARIOS], menuRecolhido: boolean) {
  await page.setViewportSize({ width: largura, height: altura });
  await fixarHoje(page);
  await page.addInitScript(([uid, recolhido]) => {
    try {
      if (recolhido) localStorage.setItem('menu-lateral-recolhido', '1'); else localStorage.removeItem('menu-lateral-recolhido');
      localStorage.setItem(`treinos:${uid}:preferencias`, JSON.stringify({ tema: 'ESCURO', larguraConteudo: 'AUTOMATICA' }));
    } catch { /* quadro sem armazenamento */ }
  }, [TREINADOR.id, menuRecolhido] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: TODAS, pagamentosHabilitados: true, retornoHabilitado: true })),
    'GET /painel': { corpo: cenario.painel },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /recordes/semana': { corpo: RECORDES },
    'GET /agenda/agendas': { corpo: [] },
    'GET /agenda/compromissos': { corpo: cenario.compromissos },
    'GET /alunos/aniversariantes': { corpo: cenario.aniversarios },
    'GET /financeiro/painel': { corpo: PAINEL_COM_DADOS },
    'GET /financeiro/inadimplentes/por-aluno': { corpo: INADIMPLENTES },
    'GET /inscricoes/configuracao': { corpo: { aberta: false, codigo: null, link: null, responsavelId: null, texto: null, versao: null } },
  });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
  return api;
}

interface Caixa { topo: number; base: number }
interface Medida { linhas: Caixa[][]; rolagemHorizontal: boolean }

/** Mede o Início no navegador: os blocos agrupados em linhas pelo topo, de cima para baixo. */
const medir = (page: Page): Promise<Medida> => page.evaluate(() => {
  const caixas = [...document.querySelectorAll<HTMLElement>('[data-testid^="bloco-do-inicio-"]')].map((b) => b.getBoundingClientRect())
    .map((r) => ({ topo: Math.round(r.top * 10) / 10, base: Math.round(r.bottom * 10) / 10, x: r.left })).sort((a, b) => a.topo - b.topo || a.x - b.x);
  const linhas: { topo: number; base: number }[][] = [];
  for (const c of caixas) {
    const ultima = linhas.at(-1);
    const caixa = { topo: c.topo, base: c.base };
    if (ultima && Math.abs(ultima[0].topo - c.topo) < 4) ultima.push(caixa); else linhas.push([caixa]);
  }
  return { linhas, rolagemHorizontal: document.documentElement.scrollWidth > document.documentElement.clientWidth };
});

for (const [nome, cenario] of Object.entries(CENARIOS)) {
  for (const { nome: resolucao, largura, altura } of RESOLUCOES) {
    for (const menuRecolhido of [false, true]) {
      test(`Início sem buraco vertical: ${nome}, ${resolucao}, menu ${menuRecolhido ? 'recolhido' : 'aberto'}`, async ({ page }) => {
        const { errosDaPagina } = await abrir(page, largura, altura, cenario, menuRecolhido);
        // Os blocos crescem ao carregar: repete a leitura até duas seguidas saírem iguais.
        let m = await medir(page);
        for (let i = 0; i < 20; i++) {
          await page.waitForTimeout(400);
          const nova = await medir(page);
          const igual = JSON.stringify(nova) === JSON.stringify(m);
          m = nova;
          if (igual && i > 2) break;
        }
        // Sem isto a conferência passaria vazia: tem de haver linha com mais de um bloco e mais de uma linha.
        expect(m.linhas.some((l) => l.length >= 2)).toBe(true);
        expect(m.linhas.length).toBeGreaterThanOrEqual(2);
        if (process.env.SEM_FAIXA_DEPURAR) console.log(`[inicio] ${nome} ${resolucao} ${menuRecolhido ? 'rec' : 'ab'} linhas=${m.linhas.map((l) => l.length).join(',')}`);
        m.linhas.forEach((linha, n) => {
          // (1) A linha toda com o mesmo topo e a mesma base: nenhum buraco embaixo do bloco baixo.
          const bases = linha.map((c) => c.base);
          expect(Math.max(...bases) - Math.min(...bases), `bases da linha ${n + 1}`).toBeLessThanOrEqual(FOLGA);
          // (2) O vão até a linha de cima é o espaçamento padrão.
          if (n > 0) expect(Math.abs(linha[0].topo - Math.max(...m.linhas[n - 1].map((c) => c.base)) - GAP), `vão acima da linha ${n + 1}`).toBeLessThanOrEqual(FOLGA);
        });
        expect(m.rolagemHorizontal).toBe(false);
        expect(errosDaPagina).toEqual([]);
      });
    }
  }
}
