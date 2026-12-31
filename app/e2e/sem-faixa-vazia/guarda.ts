import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';

import { abrirRota, RESOLUCOES, type Resolucao } from './base';
import { medirColunasQueAcabamCedo } from './colunas';
import { medirFaixasInternas } from './faixas';
import { limiteDeSobra, medirSobra, vazaParaOLado } from './medida';
import { invadeAMargem } from './margens';
import { cortaNaBorda } from './sem-rolagem-horizontal';
import { medirAteABase } from './base-da-janela';
import { dicasForaDaJanela } from './dicas-na-janela';
import { medirRolagemInterna } from './rolagem-interna';
import { maiorVazioNosCartoes, VAZIO_MAXIMO_NO_CARTAO } from './vazio-nos-cartoes';
import { ROTAS_DO_PAINEL } from './rotas';
import type { RotaDoPainel } from './tipos';

/**
 * Teste-guarda "sem faixa vazia" (07/12, `docs/planos/sem-faixa-vazia.md`): nenhuma tela do painel do treinador deixa faixa
 * vazia em monitor 16:9 (1920×1080, 1366×768 e 1280×720) ou 21:9 (2560×1080 e 3440×1440), com o menu lateral aberto e recolhido. Duas medidas:
 * 1. a distância do que a tela desenha às duas bordas da área de conteúdo (`medida.ts`): falha acima do respiro lateral padrão + 16 px;
 * 2. faixas vazias por DENTRO da área (`faixas.ts`, 08/12): retângulo sem nada com 96 px ou mais de largura e 60% da altura
 *    visível. A primeira medida sozinha deixava passar a coluna larga com o conteúdo estreito no meio e as colunas que acabam
 *    cedo ao lado de outras mais altas, porque o botão do cabeçalho na borda direita já "ocupava" a largura;
 * 3. colunas lado a lado que acabam antes da base da linha (`colunas.ts`, 09/12), na página inteira: a base da última peça de
 *    cada coluna fica a no máximo 24 px da base do contêiner. A segunda medida só via a parte visível e faixas de 60% da altura
 *    dela, e a faixa embaixo de uma coluna curta fica no fim da página e é mais baixa (a Marca passava). Sem pendência
 *    aceita desde 10/12: as 55 telas acusadas em 09/12 foram corrigidas, e a medida reprova em qualquer rota (exceto as de `excecao`).
 * 4. nas rotas com `ateABase` (`base-da-janela.ts`, 11/12: os editores com o plano novo), a área de trabalho vai até a base da
 *    janela, nenhuma caixa corta o conteúdo rolando por dentro havendo espaço e toda que rola tem a barra fina do app.
 * 5. nas abas da ficha do aluno (15/12, texto B): nenhum cartão com mais de 120 px vazios embaixo do último conteúdo (o
 *    cartão sozinho no contêiner fica de fora: decisão de 15/12, ele estica com o conteúdo no topo).
 * 6. (15/12) as dicas e os popovers da tela (`dicas-na-janela.ts`) abrem inteiros na janela, por cima e sem corte de
 *    `overflow`; os gatilhos perto da borda de um contêiner que corta vêm primeiro.
 *
 * - Toda rota do painel (`src/app/treinador/**`) precisa de entrada em `sem-faixa-vazia/rotas*.ts`; rota nova sem entrada falha.
 * - A regra 4 (telas públicas, modais, folhas, redirecionamentos) fica na própria entrada, em `excecao`, com o motivo; a faixa
 *   interna que a tela tem por decisão fica em `faixaAceita`, também com o motivo.
 * - São 4 arquivos (`e2e/sem-faixa-vazia-1..4.spec.ts`), cada um com uma rota a cada 4, para as partes da CI se equilibrarem.
 * - `SEM_FAIXA_FOTOS=<pasta>`: grava a captura de cada tela reprovada (ou de todas, com `SEM_FAIXA_FOTOS_TODAS=1`).
 * - Cada linha medida é acrescentada a um arquivo (`SEM_FAIXA_SAIDA`, padrão a pasta temporária; apague-o antes de uma rodada
 *   limpa) que `sem-faixa-vazia/tabela.mjs` lê, valendo a última linha de cada rota, resolução e menu.
 * - Cada rota abre uma vez por estado do menu; os tamanhos seguintes só redimensionam a janela, em ordem e no mesmo worker.
 *   Reabrem em cada tamanho as rotas com `depoisDeAbrir` ou `modal` (o clique calcula a rolagem na abertura) e as com
 *   `reabrirAoRedimensionar` (`tipos.ts`).
 * Só dados fictícios.
 */
/**
 * Quinta medida, só nas abas da ficha do aluno (texto B, 14/12): nenhum cartão com mais que isto de área vazia embaixo do
 * último conteúdo (o cartão esticado para acompanhar o vizinho). Só acrescenta: as outras medidas continuam as mesmas.
 */
const VAZIO_MAXIMO_NOS_CARTOES_DA_FICHA = 120;
// A quinta medida vale em todas as rotas da ficha desde 15/12 (a aba Contratos e a edição dos Dados saíram da pendência).
/**
 * A quinta medida também em Assinatura e faturas (15/12, pedido do Gustavo: "sem área vazia interna"), com o limite geral do
 * cartão (`VAZIO_MAXIMO_NO_CARTAO`): lá nenhum cartão estica (colunas independentes).
 */
const VAZIO_INTERNO_TAMBEM: Record<string, number> = { 'Assinatura e faturas': VAZIO_MAXIMO_NO_CARTAO, 'Config · Assinatura e faturas': VAZIO_MAXIMO_NO_CARTAO };

/**
 * Marca (`data-sozinho`) o cartão sozinho na coluna: subindo pelos ancestrais, o primeiro que tem outro cartão o tem ao lado
 * (linha), não em cima nem embaixo. É o que a decisão de 15/12 deixa esticar com o conteúdo no topo.
 */
async function marcarCartoesSozinhos(pagina: Page) {
  await pagina.evaluate(() => {
    const cartoes = [...document.querySelectorAll<HTMLElement>('[data-testid="cartao"]')].filter((c) => !c.parentElement?.closest('[data-testid="cartao"]'));
    for (const c of cartoes) {
      const r = c.getBoundingClientRect();
      let el = c.parentElement;
      while (el && !cartoes.some((o) => o !== c && el!.contains(o))) el = el.parentElement;
      const outros = el ? cartoes.filter((o) => o !== c && el!.contains(o)) : [];
      const emCimaOuEmbaixo = outros.some((o) => { const q = o.getBoundingClientRect(); return q.left < r.right - 1 && q.right > r.left + 1; });
      // `toggle`: a página sobrevive à troca de tamanho, e a marca do tamanho anterior não pode ficar.
      c.toggleAttribute('data-sozinho', !emCimaOuEmbaixo);
    }
  });
}

const SAIDA = process.env.SEM_FAIXA_SAIDA ?? path.join(os.tmpdir(), 'sem-faixa-vazia.jsonl');
const FOTOS = process.env.SEM_FAIXA_FOTOS;
const RAIZ_DAS_ROTAS = path.join(__dirname, '..', '..', 'src', 'app');
const PARTES = 4;

/** Arquivos de rota do painel, como o expo-router os enxerga (sem o layout), no mesmo formato de `RotaDoPainel.arquivo`. */
function arquivosDeRotasDoPainel(pasta = path.join(RAIZ_DAS_ROTAS, 'treinador')): string[] {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((entrada) => {
    const completo = path.join(pasta, entrada.name);
    if (entrada.isDirectory()) return arquivosDeRotasDoPainel(completo);
    if (!/\.tsx?$/.test(entrada.name) || /^_layout\./.test(entrada.name) || /\.test\./.test(entrada.name)) return [];
    return [path.relative(RAIZ_DAS_ROTAS, completo).replace(/\\/g, '/').replace(/\.tsx?$/, '')];
  });
}

interface Tela { pagina: Page; api: Awaited<ReturnType<typeof abrirRota>> }

const provaDe = (pagina: Page, rota: RotaDoPainel) => (typeof rota.pronta === 'function' ? rota.pronta(pagina) : pagina.getByText(rota.pronta)).first();

/** Abre a rota num contexto próprio (o `addInitScript` do menu e a API falsa são dele) e a leva até o estado medido. */
async function abrirTela(browser: Browser, rota: RotaDoPainel, resolucao: Resolucao, menuRecolhido: boolean): Promise<Tela> {
  const pagina = await (await browser.newContext()).newPage();
  const api = await abrirRota(pagina, rota, resolucao, menuRecolhido);
  await expect(provaDe(pagina, rota), `${rota.nome}: a tela não abriu com conteúdo`).toBeVisible();
  if (rota.depoisDeAbrir) await rota.depoisDeAbrir(pagina);
  await pagina.waitForLoadState('networkidle');
  await pagina.waitForTimeout(500);
  if (rota.modal) {
    await rota.modal.abrir(pagina);
    await pagina.waitForTimeout(500);
  }
  return { pagina, api };
}

/** A tela já aberta em outro tamanho: redimensiona e volta ao topo. */
async function redimensionar(pagina: Page, rota: RotaDoPainel, resolucao: Resolucao) {
  // O ponteiro que a medida das dicas deixou sobre a tela não pode abrir nada no tamanho novo.
  await pagina.mouse.move(resolucao.largura / 2, 2);
  await pagina.setViewportSize({ width: resolucao.largura, height: resolucao.altura });
  await pagina.waitForTimeout(500);
  // A rolagem do tamanho anterior (das dicas, ou do próprio app) sobrevive ao redimensionamento e esconderia o topo da medida.
  // `scrollTop` direto: o `scrollTo` dos elementos do react-native-web é outro e anima.
  await pagina.evaluate(() => {
    for (const el of document.querySelectorAll('*')) {
      if (el.scrollTop) el.scrollTop = 0;
      if (el.scrollLeft) el.scrollLeft = 0;
    }
  });
  await expect(provaDe(pagina, rota), `${rota.nome}: a tela perdeu o conteúdo ao redimensionar`).toBeVisible();
}

/** Os testes do guarda para um dos arquivos `sem-faixa-vazia-<parte>.spec.ts`. O título `sem faixa N/4` é lido por `scripts/e2e-tempos.mjs`. */
export function guardarSemFaixaVazia(parte: number) {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  if (parte === 1) {
    test('toda rota do painel tem entrada na lista do teste-guarda', () => {
      const declaradas = new Set(ROTAS_DO_PAINEL.map((r) => r.arquivo));
      const existentes = arquivosDeRotasDoPainel();
      const semEntrada = existentes.filter((arquivo) => !declaradas.has(arquivo));
      const semArquivo = [...declaradas].filter((arquivo) => !existentes.includes(arquivo));
      expect(semEntrada, 'rotas do painel sem entrada em sem-faixa-vazia/rotas*.ts').toEqual([]);
      expect(semArquivo, 'entradas que não correspondem a um arquivo de rota').toEqual([]);
    });

    test('o guarda tem um arquivo por parte', () => {
      expect(fs.readdirSync(path.join(__dirname, '..')).filter((a) => /^sem-faixa-vazia-\d\.spec\.ts$/.test(a))).toHaveLength(PARTES);
    });

    test('toda exceção da regra 4 diz o motivo', () => {
      const curto = (motivo: string | undefined) => motivo !== undefined && motivo.trim().length < 15;
      const semMotivo = ROTAS_DO_PAINEL.filter((r) => curto(r.excecao) || curto(r.faixaAceita) || Object.values(r.faixaAceitaEm ?? {}).some(curto)).map((r) => r.nome);
      expect(semMotivo).toEqual([]);
    });
  }

  test.describe(`sem faixa ${parte}/${PARTES}`, () => {
    for (const rota of ROTAS_DO_PAINEL.filter((_, i) => i % PARTES === parte - 1)) {
      // Os tamanhos de uma rota vão em ordem para o mesmo worker (e para a mesma fatia), que mantém a tela aberta. Falha não pula
      // os seguintes: o worker novo abre de novo.
      test.describe(() => {
        test.describe.configure({ mode: 'default' });
        const abertas = new Map<boolean, Tela>();
        test.afterAll(async () => {
          for (const { pagina } of abertas.values()) await pagina.context().close();
          abertas.clear();
        });
        for (const resolucao of [...RESOLUCOES, ...(rota.resolucoesExtras ?? [])]) {
          test(`${rota.nome} · ${resolucao.nome}`, async ({ browser }) => {
            if (rota.excecao !== undefined && !rota.soASobra) {
              fs.appendFileSync(SAIDA, `${JSON.stringify({ rota: rota.nome, arquivo: rota.arquivo, resolucao: resolucao.nome, excecao: rota.excecao })}\n`);
              test.skip(true, `exceção da regra 4: ${rota.excecao}`);
              return;
            }
            const falhas: string[] = [];
            for (const menuRecolhido of [false, true]) {
              let tela = abertas.get(menuRecolhido);
              if (tela && (rota.depoisDeAbrir || rota.modal || rota.reabrirAoRedimensionar)) {
                await tela.pagina.context().close();
                tela = undefined;
              }
              if (tela) await redimensionar(tela.pagina, rota, resolucao);
              else abertas.set(menuRecolhido, (tela = await abrirTela(browser, rota, resolucao, menuRecolhido)));
              const { pagina, api } = tela;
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
              // Sexta e sétima medidas (15/12): nada cortado na borda da área, e o conteúdo com a margem padrão nas duas laterais.
              const corta = await cortaNaBorda(pagina);
              if (corta) falhas.push(`menu ${menu}: ${corta}`);
              const margem = rota.excecao === undefined ? await invadeAMargem(pagina) : null;
              if (margem) falhas.push(`menu ${menu}: ${margem}`);
              // Segunda medida: faixa vazia por dentro da área (coluna larga com conteúdo estreito, colunas que acabam cedo).
              const aceitaAqui = rota.faixaAceitaEm?.[`${resolucao.nome} · ${menu}`];
              const internas = rota.excecao === undefined && rota.faixaAceita === undefined && aceitaAqui === undefined ? await medirFaixasInternas(pagina, rota.modal?.seletor) : null;
              const faixas = internas?.faixas ?? [];
              fs.appendFileSync(SAIDA, `${JSON.stringify({ rota: rota.nome, arquivo: rota.arquivo, resolucao: resolucao.nome, menu, medida: 'faixas', faixas, faixaAceita: rota.faixaAceita ?? aceitaAqui })}\n`);
              // Terceira medida: colunas lado a lado que acabam antes da base da linha, na página inteira.
              const colunas = rota.excecao === undefined ? await medirColunasQueAcabamCedo(pagina, rota.modal?.seletor) : [];
              fs.appendFileSync(SAIDA, `${JSON.stringify({ rota: rota.nome, arquivo: rota.arquivo, resolucao: resolucao.nome, menu, medida: 'colunas', colunas })}\n`);
              for (const c of colunas) {
                const texto = `menu ${menu}: coluna de ${c.largura} px a ${c.esquerda} px da esquerda da área acaba ${c.sobra} px antes da base de ${c.conteiner}`;
                falhas.push(texto);
              }
              // Sexta medida (15/12): caixa que rola por dentro acabando antes da base da janela (`rolagem-interna.ts`).
              if (rota.excecao === undefined) for (const r of await medirRolagemInterna(pagina)) falhas.push(`menu ${menu}: ${r}`);
              const limiteDoVazio = rota.arquivo === 'treinador/alunos/[id]'
                ? VAZIO_MAXIMO_NOS_CARTOES_DA_FICHA : VAZIO_INTERNO_TAMBEM[rota.nome];
              if (limiteDoVazio !== undefined) {
                // O cartão sozinho no contêiner (uma coluna com um cartão só) estica com o conteúdo no topo (decisão de 15/12): fica de
                // fora e vai só para o registro, para o relatório dizer onde isso acontece.
                await marcarCartoesSozinhos(pagina);
                const vazio = await maiorVazioNosCartoes(pagina, '[data-testid="cartao"]:not([data-sozinho])');
                const sozinho = await maiorVazioNosCartoes(pagina, '[data-testid="cartao"][data-sozinho]');
                fs.appendFileSync(SAIDA, `${JSON.stringify({ rota: rota.nome, arquivo: rota.arquivo, resolucao: resolucao.nome, menu, medida: 'vazioNosCartoes', vazio, sozinho })}\n`);
                if (vazio.vazio > limiteDoVazio) falhas.push(`menu ${menu}: cartão com ${Math.round(vazio.vazio)} px vazios embaixo do conteúdo (${vazio.cartao})`);
              }
              // Quarta medida (só com `ateABase`), com a página no topo: até a base da janela, sem caixa que corta havendo espaço.
              if (rota.ateABase) {
                const base = await medirAteABase(pagina);
                fs.appendFileSync(SAIDA, `${JSON.stringify({ rota: rota.nome, arquivo: rota.arquivo, resolucao: resolucao.nome, menu, medida: 'base', base })}\n`);
                for (const b of base) falhas.push(`menu ${menu}: ${b}`);
              }
              for (const f of faixas) falhas.push(`menu ${menu}: faixa vazia de ${f.largura} × ${f.altura} px a ${f.esquerda} px da esquerda da área (área de ${internas?.area} × ${internas?.altura})`);
              if (FOTOS && (process.env.SEM_FAIXA_FOTOS_TODAS || !ok || faixas.length || vaza)) {
                fs.mkdirSync(FOTOS, { recursive: true });
                await pagina.screenshot({ path: path.join(FOTOS, `${rota.nome.replace(/[^\p{L}\p{N}]+/gu, '_')}-${resolucao.largura}-${menu}.png`) });
              }
              // Sexta medida (15/12): as dicas e os popovers da tela abrem inteiros na janela, sem corte (com o menu aberto).
              if (!menuRecolhido) for (const d of await dicasForaDaJanela(pagina)) falhas.push(`menu ${menu}: ${d}`);
              if (!ok && rota.excecao === undefined) falhas.push(`menu ${menu}: sobra de ${medida.esquerda} px à esquerda e ${medida.direita} px à direita (limite ${limite}, área de ${medida.area}; o que chega mais à direita: ${medida.maisADireita})`);
              expect(api.errosDaPagina, `${rota.nome}: exceção na página`).toEqual([]);
            }
            expect(falhas, `${rota.nome} em ${resolucao.nome}`).toEqual([]);
          });
        }
      });
    }
  });
}
