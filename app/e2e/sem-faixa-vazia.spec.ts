import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';

import { abrirRota, RESOLUCOES } from './sem-faixa-vazia/base';
import { limiteDeSobra, medirSobra, vazaParaOLado } from './sem-faixa-vazia/medida';
import { ROTAS_DO_PAINEL } from './sem-faixa-vazia/rotas';

/**
 * Teste-guarda "sem faixa vazia" (07/12, `docs/planos/sem-faixa-vazia.md`): nenhuma tela do painel do treinador deixa faixa
 * vazia em monitor 16:9 (1920×1080, 1366×768 e 1280×720) ou 21:9 (2560×1080 e 3440×1440), com o menu lateral aberto e recolhido. Mede a distância
 * do que a tela desenha às duas bordas da área de conteúdo e falha se passar do respiro lateral padrão + 16 px.
 *
 * - Toda rota do painel (`src/app/treinador/**`) precisa de entrada em `sem-faixa-vazia/rotas*.ts`; rota nova sem entrada falha.
 * - A regra 4 (telas públicas, modais, folhas, redirecionamentos) fica na própria entrada, em `excecao`, com o motivo.
 * - Cada linha medida é acrescentada a um arquivo (`SEM_FAIXA_SAIDA`, padrão a pasta temporária; apague-o antes de uma rodada
 *   limpa) que `sem-faixa-vazia/tabela.mjs` lê, valendo a última linha de cada rota, resolução e menu.
 * Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const SAIDA = process.env.SEM_FAIXA_SAIDA ?? path.join(os.tmpdir(), 'sem-faixa-vazia.jsonl');
const RAIZ_DAS_ROTAS = path.join(__dirname, '..', 'src', 'app');

/** Arquivos de rota do painel, como o expo-router os enxerga (sem o layout), no mesmo formato de `RotaDoPainel.arquivo`. */
function arquivosDeRotasDoPainel(pasta = path.join(RAIZ_DAS_ROTAS, 'treinador')): string[] {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((entrada) => {
    const completo = path.join(pasta, entrada.name);
    if (entrada.isDirectory()) return arquivosDeRotasDoPainel(completo);
    if (!/\.tsx?$/.test(entrada.name) || /^_layout\./.test(entrada.name) || /\.test\./.test(entrada.name)) return [];
    return [path.relative(RAIZ_DAS_ROTAS, completo).replace(/\\/g, '/').replace(/\.tsx?$/, '')];
  });
}

test('toda rota do painel tem entrada na lista do teste-guarda', () => {
  const declaradas = new Set(ROTAS_DO_PAINEL.map((r) => r.arquivo));
  const existentes = arquivosDeRotasDoPainel();
  const semEntrada = existentes.filter((arquivo) => !declaradas.has(arquivo));
  const semArquivo = [...declaradas].filter((arquivo) => !existentes.includes(arquivo));
  expect(semEntrada, 'rotas do painel sem entrada em sem-faixa-vazia/rotas*.ts').toEqual([]);
  expect(semArquivo, 'entradas que não correspondem a um arquivo de rota').toEqual([]);
});

test('toda exceção da regra 4 diz o motivo', () => {
  const semMotivo = ROTAS_DO_PAINEL.filter((r) => r.excecao !== undefined && r.excecao.trim().length < 15).map((r) => r.nome);
  expect(semMotivo).toEqual([]);
});

for (const rota of ROTAS_DO_PAINEL) {
  for (const resolucao of RESOLUCOES) {
    test(`${rota.nome} · ${resolucao.nome}`, async ({ page }) => {
      if (rota.excecao !== undefined && !rota.soASobra) {
        fs.appendFileSync(SAIDA, `${JSON.stringify({ rota: rota.nome, arquivo: rota.arquivo, resolucao: resolucao.nome, excecao: rota.excecao })}\n`);
        test.skip(true, `exceção da regra 4: ${rota.excecao}`);
        return;
      }
      const falhas: string[] = [];
      for (const menuRecolhido of [false, true]) {
        // Uma página nova por estado do menu: o `addInitScript` e a API falsa são da página.
        const pagina = menuRecolhido ? await page.context().newPage() : page;
        const api = await abrirRota(pagina, rota, resolucao, menuRecolhido);
        const prova = typeof rota.pronta === 'function' ? rota.pronta(pagina) : pagina.getByText(rota.pronta);
        await expect(prova.first(), `${rota.nome}: a tela não abriu com conteúdo`).toBeVisible();
        await pagina.waitForLoadState('networkidle');
        await pagina.waitForTimeout(500);
        // `SEM_FAIXA_DEPURAR=1`: lista o que a tela pediu e a API falsa não respondeu (cada um vira 404 e a tela mostra erro).
        if (process.env.SEM_FAIXA_DEPURAR) console.log(`NAO TRATADAS ${rota.nome} (${menuRecolhido ? 'recolhido' : 'aberto'}):`, [...new Set(api.naoTratadas)]);
        const medida = await medirSobra(pagina);
        const menu = menuRecolhido ? 'recolhido' : 'aberto';
        if (!medida) { falhas.push(`menu ${menu}: a tela não desenhou nada`); continue; }
        const limite = limiteDeSobra(medida.area);
        const ok = medida.esquerda <= limite && medida.direita <= limite;
        fs.appendFileSync(SAIDA, `${JSON.stringify({ rota: rota.nome, arquivo: rota.arquivo, resolucao: resolucao.nome, menu, esquerda: medida.esquerda, direita: medida.direita, area: medida.area, limite, ok, excecao: rota.excecao })}\n`);
        // Em qualquer resolução, com ou sem exceção da sobra (que não reprova; o motivo está na entrada da rota): nada vaza para o lado.
        const vaza = await vazaParaOLado(pagina);
        if (vaza) falhas.push(`menu ${menu}: ${vaza}`);
        if (!ok && rota.excecao === undefined) falhas.push(`menu ${menu}: sobra de ${medida.esquerda} px à esquerda e ${medida.direita} px à direita (limite ${limite}, área de ${medida.area}; o que chega mais à direita: ${medida.maisADireita})`);
        expect(api.errosDaPagina, `${rota.nome}: exceção na página`).toEqual([]);
        if (menuRecolhido) await pagina.close();
      }
      expect(falhas, `${rota.nome} em ${resolucao.nome}`).toEqual([]);
    });
  }
}
