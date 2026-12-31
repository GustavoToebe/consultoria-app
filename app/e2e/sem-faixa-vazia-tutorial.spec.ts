import { expect, test } from '@playwright/test';

import { RESOLUCOES } from './sem-faixa-vazia/base';
import { medirColunasQueAcabamCedo } from './sem-faixa-vazia/colunas';
import { medirFaixasInternas } from './sem-faixa-vazia/faixas';
import { limiteDeSobra, medirSobra, vazaParaOLado } from './sem-faixa-vazia/medida';
import { abrirAjuda, EU_DO_TUTORIAL, noPasso, painel, PASSOS, rotaDoGuarda, usarDadosDaTela } from './tutorialDoPainel';

/**
 * Teste-guarda "sem faixa vazia" com o Tutorial passo a passo aberto (pedido de 11/12): o painel à direita tira 400 px da
 * área, e cada tela que o tutorial abre continua sem sobra nas bordas, sem faixa vazia por dentro, sem coluna que acaba
 * cedo e sem vazar para o lado, nas cinco resoluções, com o menu aberto e recolhido. As mesmas medidas, dados e exceções
 * de `sem-faixa-vazia/guarda.ts` (a entrada de cada tela em `sem-faixa-vazia/rotas*.ts`); cada tela é medida uma vez, no
 * primeiro passo que a abre, com os dados dela (`usarDadosDaTela`). Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });
test.describe.configure({ timeout: 300_000 });

for (const resolucao of RESOLUCOES) {
  test(`tutorial aberto · ${resolucao.nome}`, async ({ page }) => {
    const falhas: string[] = [];
    for (const menuRecolhido of [false, true]) {
      const pagina = menuRecolhido ? await page.context().newPage() : page;
      const menu = menuRecolhido ? 'recolhido' : 'aberto';
      const { errosDaPagina, base } = await abrirAjuda(pagina, { largura: resolucao.largura, altura: resolucao.altura, menuRecolhido, eu: EU_DO_TUTORIAL });
      const erros = [errosDaPagina];
      await pagina.getByRole('button', { name: 'Começar o tutorial' }).click();
      const medidas = new Set<string>();
      for (const [i, passo] of PASSOS.entries()) {
        const doPasso = rotaDoGuarda(passo.rota);
        if (i > 0) {
          // A tela do passo abre com os dados dela no guarda antes do Próximo (que navega).
          if (doPasso && !medidas.has(doPasso.caminho)) erros.push(await usarDadosDaTela(pagina, base, doPasso));
          await painel(pagina).getByRole('button', { name: 'Próximo' }).click();
        }
        await noPasso(pagina, i + 1, PASSOS.length, passo.titulo);
        // A rota que só redireciona (o hub de Configurações) é medida no destino, como no guarda: a tela que fica ao lado do painel.
        let rota = doPasso;
        if (doPasso?.excecao !== undefined && !doPasso.soASobra) {
          const origem = doPasso.caminho.split('?')[0];
          await expect.poll(() => new URL(pagina.url()).pathname, { message: `${doPasso.nome}: não redirecionou` }).not.toBe(origem);
          rota = rotaDoGuarda(new URL(pagina.url()).pathname);
          if (!rota) falhas.push(`${passo.titulo}: o destino ${new URL(pagina.url()).pathname} não tem entrada no guarda`);
        }
        if (!rota || medidas.has(rota.caminho)) continue;
        medidas.add(rota.caminho);
        if (rota.excecao !== undefined && !rota.soASobra) continue; // redirecionamento: medido no destino, como no guarda
        const prova = typeof rota.pronta === 'function' ? rota.pronta(pagina) : pagina.getByText(rota.pronta);
        await expect(prova.first(), `${rota.nome}: a tela não abriu com conteúdo`).toBeVisible();
        await pagina.waitForTimeout(500);
        const onde = `${passo.titulo} (${rota.nome}) · menu ${menu}`;
        const medida = await medirSobra(pagina);
        if (!medida) { falhas.push(`${onde}: a tela não desenhou nada`); continue; }
        const limite = limiteDeSobra(medida.area);
        if (rota.excecao === undefined && (medida.esquerda > limite || medida.direita > limite)) {
          falhas.push(`${onde}: sobra de ${medida.esquerda} px à esquerda e ${medida.direita} px à direita (limite ${limite}, área de ${medida.area}; mais à direita: ${medida.maisADireita})`);
        }
        const vaza = await vazaParaOLado(pagina);
        if (vaza) falhas.push(`${onde}: ${vaza}`);
        const aceita = rota.faixaAceita ?? rota.faixaAceitaEm?.[`${resolucao.nome} · ${menu}`];
        const internas = rota.excecao === undefined && aceita === undefined ? await medirFaixasInternas(pagina) : null;
        for (const f of internas?.faixas ?? []) falhas.push(`${onde}: faixa vazia de ${f.largura} × ${f.altura} px a ${f.esquerda} px da esquerda da área`);
        const colunas = rota.excecao === undefined ? await medirColunasQueAcabamCedo(pagina) : [];
        for (const c of colunas) falhas.push(`${onde}: coluna de ${c.largura} px acaba ${c.sobra} px antes da base de ${c.conteiner}`);
      }
      // "Concluir" esquece o progresso: a página seguinte (mesmo armazenamento) começa do primeiro passo.
      await painel(pagina).getByRole('button', { name: 'Concluir' }).click();
      await expect(painel(pagina)).toHaveCount(0);
      expect(erros.flat(), `exceção na página (menu ${menu})`).toEqual([]);
      if (menuRecolhido) await pagina.close();
    }
    expect(falhas, `tutorial aberto em ${resolucao.nome}`).toEqual([]);
  });
}
