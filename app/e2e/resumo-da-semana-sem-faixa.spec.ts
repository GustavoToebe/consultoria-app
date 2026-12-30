import { expect, test } from '@playwright/test';

import { TREINADOR } from './api-falsa';
import { abrirRota, RESOLUCOES } from './sem-faixa-vazia/base';
import { medirColunasQueAcabamCedo } from './sem-faixa-vazia/colunas';
import { medirFaixasInternas } from './sem-faixa-vazia/faixas';
import { limiteDeSobra, medirSobra, vazaParaOLado } from './sem-faixa-vazia/medida';
import { ROTAS_DO_PAINEL } from './sem-faixa-vazia/rotas';

/**
 * Teste-guarda "sem faixa vazia" com o "Resumo da semana" RECOLHIDO (11/12): o expandido é o padrão e já passa pelo
 * `sem-faixa-vazia/guarda.ts` nas rotas do treino do aluno e do modelo de semana; aqui as mesmas rotas, as mesmas cinco
 * resoluções e as mesmas três medidas, com o corpo do cartão recolhido (a preferência do aparelho).
 * Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ROTAS = ROTAS_DO_PAINEL.filter((r) => r.nome === 'Plano · Treino' || r.nome === 'Modelo · Semana de treino');

test('as duas rotas existem na lista do teste-guarda', () => {
  expect(ROTAS.map((r) => r.nome)).toEqual(['Modelo · Semana de treino', 'Plano · Treino']);
});

for (const rota of ROTAS) {
  for (const resolucao of RESOLUCOES) {
    test(`${rota.nome} · resumo da semana recolhido · ${resolucao.nome}`, async ({ page }) => {
      const falhas: string[] = [];
      for (const menuRecolhido of [false, true]) {
        const pagina = menuRecolhido ? await page.context().newPage() : page;
        await pagina.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ paineisRecolhidos: ['editor:resumo-da-semana'] })), TREINADOR.id);
        const api = await abrirRota(pagina, rota, resolucao, menuRecolhido);
        await expect(pagina.getByText(rota.pronta as string).first()).toBeVisible();
        await expect(pagina.getByRole('button', { name: 'Resumo da semana, recolhido', exact: true })).toBeVisible();
        await pagina.waitForLoadState('networkidle');
        await pagina.waitForTimeout(500);
        const menu = menuRecolhido ? 'recolhido' : 'aberto';
        const medida = await medirSobra(pagina);
        if (!medida) { falhas.push(`menu ${menu}: a tela não desenhou nada`); continue; }
        const limite = limiteDeSobra(medida.area);
        if (medida.esquerda > limite || medida.direita > limite) falhas.push(`menu ${menu}: sobra de ${medida.esquerda}/${medida.direita} px (limite ${limite})`);
        const vaza = await vazaParaOLado(pagina);
        if (vaza) falhas.push(`menu ${menu}: ${vaza}`);
        const internas = await medirFaixasInternas(pagina);
        for (const f of internas?.faixas ?? []) falhas.push(`menu ${menu}: faixa vazia de ${f.largura} × ${f.altura} px a ${f.esquerda} px da esquerda`);
        for (const c of await medirColunasQueAcabamCedo(pagina)) falhas.push(`menu ${menu}: coluna de ${c.largura} px acaba ${c.sobra} px antes da base de ${c.conteiner}`);
        expect(api.errosDaPagina).toEqual([]);
        if (menuRecolhido) await pagina.close();
      }
      expect(falhas, `${rota.nome} em ${resolucao.nome}`).toEqual([]);
    });
  }
}
