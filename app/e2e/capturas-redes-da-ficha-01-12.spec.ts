import { mkdirSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, Atualizacao } from '../src/api/tipos';
import { ALUNO, erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Capturas do cartão "Redes sociais" da ficha do aluno (lote aluno-telas-01-12, item 12): com três redes (uma de nome longo),
 * com uma e com nenhuma, em 1366 e 390 px, claro e escuro, junto do "Contato e endereço" logo acima. Só roda com
 * `CAPTURAS_PASTA` apontando uma pasta fora do git (antes/depois). Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: '(45) 99999-8888', objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const CENAS: Record<string, AlunoDetalhe> = {
  tres: { ...FICHA, instagram: 'parker.d_', tiktok: 'aluno.tt', youtube: 'https://www.youtube.com/@canal.com.um.nome.bem.comprido.e.ficticio.demais' },
  uma: { ...FICHA, instagram: 'parker.d_' },
  nenhuma: FICHA,
};
const SEM_ATUALIZACAO: Atualizacao = {
  id: null, pastaId: null, alunoId: ALUNO_ID, nomeAluno: null, dataAtualizacao: null, fase: 'NENHUMA', diasParaData: 0, diasDeAtraso: 0,
  atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 0, questionarioVersaoId: null, questionarioNome: null, modelo: null,
  respostas: null, enviadaEm: null, feedback: null, versao: null, resumo: null,
};

async function abrir(page: Page, largura: number, tema: 'CLARO' | 'ESCURO', ficha: AlunoDetalhe) {
  await page.setViewportSize({ width: largura, height: 1400 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'ATUALIZACAO_LER', 'TREINO_LER', 'DIETA_LER'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /questionarios/opcoes': { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: ficha },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/cuidados`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/atividade-recente`]: { corpo: { itens: [] } },
    [`GET /alunos/${ALUNO_ID}/atualizacao`]: { corpo: SEM_ATUALIZACAO },
    [`GET /alunos/${ALUNO_ID}/execucoes`]: { corpo: [] },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
}

for (const largura of [1366, 390]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    for (const [cena, ficha] of Object.entries(CENAS)) {
      test(`capturas das redes da ficha (${cena}, ${largura}, ${tema})`, async ({ page }) => {
        test.skip(!PASTA, 'Só com CAPTURAS_PASTA.');
        mkdirSync(PASTA!, { recursive: true });
        await abrir(page, largura, tema, ficha);
        const contato = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Contato e endereço', exact: true }) });
        await expect(contato).toBeVisible();
        const redes = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Redes sociais', exact: true }) });
        await contato.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        // O "Contato e endereço" e, quando existe, o "Redes sociais" logo abaixo, numa imagem só.
        const a = (await caixaParada(contato))!;
        const b = (await redes.count()) ? (await caixaParada(redes))! : a;
        const x = Math.max(0, Math.min(a.x, b.x) - 16);
        const y = Math.max(0, Math.min(a.y, b.y) - 16);
        const direita = Math.min(largura, Math.max(a.x + a.width, b.x + b.width) + 16);
        const baixo = Math.max(a.y + a.height, b.y + b.height) + 16;
        await page.screenshot({ path: `${PASTA}/redes-${cena}-${largura}-${tema === 'ESCURO' ? 'escuro' : 'claro'}.png`, clip: { x, y, width: direita - x, height: baixo - y } });
      });
    }
  }
}
