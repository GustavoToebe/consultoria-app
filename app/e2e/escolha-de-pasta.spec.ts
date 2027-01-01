import { expect, test } from '@playwright/test';

import type { AlunoResumo, PastaResumo, Receita } from '../src/api/tipos';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * "Onde a cópia entra" (hotfix de 30/12): a única pasta aberta sem o tipo enviado vem marcada, e "Criar nova pasta" nesse
 * caso avisa na própria folha, sem travar. API simulada, só dados fictícios.
 */
const DESTINO: AlunoResumo = {
  id: 'a0000000-0000-4000-8000-0000000000b1', nome: 'Aluna Destino', ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null,
};
const PASTA: PastaResumo = { id: 'f0000000-0000-4000-8000-000000000017', alunoId: DESTINO.id, titulo: 'Plano 17', inicio: '2026-10-06', fim: '2026-10-20', concluidaEm: null };
const MODELO: Receita = {
  id: 'r0000000-0000-4000-8000-000000000001', tipo: 'PLANO_TREINO', origem: 'CONSULTORIA', nome: 'Semana fictícia', descricao: null, conteudo: null, ordem: 1, pastaId: null, versao: 1,
};
const PERMISSOES = [...PERMISSOES_TREINADOR, 'PASTA_ALTERAR', 'TREINO_LER', 'TREINO_ALTERAR', 'MODELO_LER', 'MODELO_APLICAR'];
const AVISO = 'Este aluno já tem a pasta Plano 17. A pasta nova fica separada.';

for (const largura of [390, 1366]) {
  test(`${largura}: a pasta sem treino vem marcada; a nova avisa e o botão volta para ela`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /receitas': { corpo: [MODELO] },
      'GET /pastas-modelos': { corpo: [] },
      'GET /alunos': { corpo: { itens: [DESTINO], total: 1 } },
      [`GET /alunos/${DESTINO.id}/pastas`]: { corpo: [PASTA] },
      [`GET /alunos/${DESTINO.id}/planos-treino`]: { corpo: [] },
    });
    await page.goto('/treinador/planejamento');
    await page.getByRole('button', { name: 'Aplicar ao aluno', exact: true }).first().click();
    const folha = page.getByRole('dialog', { name: `Aplicar: ${MODELO.nome}` });
    await folha.getByRole('button', { name: 'Aluno: Escolher. Escolher.' }).click();
    await page.getByRole('dialog', { name: 'Escolher aluno' }).getByRole('radio', { name: DESTINO.nome }).click();

    const daPasta = folha.getByRole('radio', { name: /^Plano 17/ });
    await expect(daPasta).toBeChecked();
    await expect(folha.getByText(AVISO, { exact: true })).toHaveCount(0);

    await folha.getByRole('radio', { name: 'Criar nova pasta' }).click();
    await expect(folha.getByText(AVISO, { exact: true })).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Criar cópia para o aluno', exact: true })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const capturas = process.env.E2E_CAPTURAS ?? process.env.CAPTURAS;
    if (capturas) await page.screenshot({ path: `${capturas}/escolha-de-pasta-${largura}.png` });

    // No celular o botão é curto; o nome da pasta segue no nome acessível.
    await folha.getByRole('button', { name: largura < 768 ? 'Usar esta pasta: Plano 17' : 'Usar a pasta Plano 17', exact: true }).click();
    await expect(daPasta).toBeChecked();
    await expect(folha.getByText(AVISO, { exact: true })).toHaveCount(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
