import { expect, type Locator, test } from '@playwright/test';

import { PLANO_DIETA_DETALHE, PLANO_DIETA_ID, rotasDieta } from '../fatia-01-treino-dieta';
import { prepararAlunoAurora, prepararTreinadoraAurora } from '../seed-base-aurora';
import { validarTextoMarketing } from '../verificador-marketing';
import { novoEstadoDoLucas, rotasDoLucas } from './aluno-geral-dados';
import { type Caixa, GravadorFluxo, prepararPaginaParaVideo } from './gravador-fluxo';
import { paginasDoPdfEmPng } from './treino-pdf';
import { caixaParada } from '../../layoutEstavel';

/**
 * P06b · Lista de compras: editor da dieta do Lucas (painel 1920×1080 @2, escuro) com a folha "Lista de compras" aberta em
 * todos os quadros, trocando período (7, 14, 30 dias) e a opção do almoço (A, B, C); depois o PDF da lista, página a
 * página (A4 794×1123 @2), e a mesma lista no app do aluno (390×844 @3). A dieta é a da fatia 01 já salva (sem edição).
 */
test.use({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
  contextOptions: { reducedMotion: 'reduce' },
});

/** Caixa do bloco dos grupos da lista: o menor ancestral comum dos títulos dos grupos (sem testid no produto). */
async function caixaDaLista(folha: Locator): Promise<Caixa> {
  return folha.evaluate((raiz) => {
    const titulos = Array.from(raiz.querySelectorAll('[role="heading"][aria-level="3"]'));
    if (!titulos.length) throw new Error('Lista sem grupos');
    let comum: Element | null = titulos[0].parentElement;
    while (comum && !titulos.every((t) => comum!.contains(t))) comum = comum.parentElement;
    const r = (comum ?? raiz).getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), largura: Math.round(r.width), altura: Math.round(r.height) };
  });
}

/** União de caixas (locators e caixas já medidas), em pixels CSS da janela. */
async function uniao(...alvos: (Locator | Caixa)[]): Promise<Caixa> {
  const caixas: Caixa[] = [];
  for (const a of alvos) {
    if ('largura' in a) {
      caixas.push(a);
      continue;
    }
    const b = await caixaParada(a.first());
    if (!b) throw new Error(`Alvo sem caixa visível: ${String(a)}`);
    caixas.push({ x: b.x, y: b.y, largura: b.width, altura: b.height });
  }
  const x = Math.min(...caixas.map((c) => c.x));
  const y = Math.min(...caixas.map((c) => c.y));
  const r = (n: number) => Math.round(n * 10) / 10;
  return {
    x: r(x),
    y: r(y),
    largura: r(Math.max(...caixas.map((c) => c.x + c.largura)) - x),
    altura: r(Math.max(...caixas.map((c) => c.y + c.altura)) - y),
  };
}

test('P06b — Lista de compras', async ({ page, browser }) => {
  // O PDF é gerado no aparelho: na web o app monta um bloco de impressão e chama window.print(), mudo aqui (padrão do P17).
  await page.addInitScript(() => {
    window.print = () => undefined;
  });
  await prepararPaginaParaVideo(page);
  const api = await prepararTreinadoraAurora(page, {
    menuRecolhido: false,
    larguraConteudo: 'AUTOMATICA',
    rotasExtras: { ...rotasDieta(), [`GET /planos-dieta/${PLANO_DIETA_ID}`]: { corpo: structuredClone(PLANO_DIETA_DETALHE) } },
  });
  await page.goto(`/treinador/dietas/${PLANO_DIETA_ID}/editar`);
  await expect(page.getByRole('heading', { name: /^Refeições \(5\)/ })).toBeVisible();
  await page.getByRole('button', { name: 'Lista de compras', exact: true }).click();

  const folha = page.getByRole('dialog').last();
  const baixarPdf = folha.getByRole('button', { name: 'Baixar PDF da lista', exact: true });
  await expect(baixarPdf).toBeVisible();
  await expect(folha.getByText('Carnes e ovos', { exact: true }).first()).toBeVisible();
  const periodo = folha.getByRole('radiogroup', { name: 'Período da lista' });
  const almoco = folha.getByRole('radiogroup', { name: '12:30 · Almoço' });
  const contagem = folha.getByText(/^\d+ ite(m|ns) · \d+ dias$/);
  const dia = (n: number) => periodo.getByRole('radio', { name: `${n} dias`, exact: true });
  const opcao = (l: string) => almoco.getByRole('radio', { name: `Opção ${l}`, exact: true });
  const marcado = async (r: Locator) => expect(r).toHaveAttribute('aria-checked', 'true');
  await marcado(dia(7));
  await marcado(opcao('A'));

  const g = new GravadorFluxo(page, { id: 'P06b', nomeCurto: 'lista-de-compras', titulo: 'Lista de compras', superficie: 'painel', api });
  await g.quadro({
    passo: '7-dias-opcao-a',
    descricao: 'Lista de compras da dieta do Lucas para 7 dias, almoço na Opção A',
    foco: folha,
    toque: dia(14),
  });

  await dia(14).click();
  await marcado(dia(14));
  await expect(contagem).toHaveText(/· 14 dias$/);
  await g.quadro({
    passo: '14-dias',
    descricao: 'Período de 14 dias, almoço ainda na Opção A: as quantidades dobram',
    foco: await uniao(contagem, periodo, await caixaDaLista(folha)),
    toque: dia(30),
  });

  await dia(30).click();
  await marcado(dia(30));
  await expect(contagem).toHaveText(/· 30 dias$/);
  await g.quadro({
    passo: '30-dias',
    descricao: 'Período de 30 dias, almoço ainda na Opção A',
    foco: await uniao(contagem, periodo, await caixaDaLista(folha)),
    toque: dia(7),
  });

  // Dois toques até o próximo quadro: "7 dias" (o registrado no quadro anterior) e "Opção B".
  await dia(7).click();
  await marcado(dia(7));
  await opcao('B').click();
  await marcado(opcao('B'));
  await g.quadro({
    passo: '7-dias-opcao-b',
    descricao: 'De volta a 7 dias, com o almoço na Opção B: entram os alimentos da Opção B no lugar dos da A',
    foco: await uniao(periodo, almoco, await caixaDaLista(folha)),
    toque: opcao('C'),
  });

  await opcao('C').click();
  await marcado(opcao('C'));
  await g.quadro({
    passo: '7-dias-opcao-c',
    descricao: '7 dias, almoço na Opção C',
    foco: await uniao(almoco, await caixaDaLista(folha)),
    toque: baixarPdf,
  });

  await baixarPdf.click();
  const impressao = page.locator('#treinos-impressao .doc');
  await impressao.waitFor({ state: 'attached', timeout: 15_000 });
  await page.waitForFunction(() => Array.from(document.querySelectorAll<HTMLImageElement>('#treinos-impressao img')).every((i) => i.complete && i.naturalWidth > 0));
  validarTextoMarketing(await impressao.evaluate((el) => (el as HTMLElement).textContent ?? ''), {
    arquivo: 'P06b/pdf',
    ordem: '-',
    tela: 'PDF da lista de compras',
    rota: page.url(),
    estado: 'Texto do documento de impressão',
  });
  const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
  const paginas = paginasDoPdfEmPng(pdf, 1588, 2246);

  const contextoPdf = await browser.newContext({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2, colorScheme: 'dark', reducedMotion: 'reduce' });
  try {
    const folhaPdf = await contextoPdf.newPage();
    await prepararPaginaParaVideo(folhaPdf);
    for (const [i, png] of paginas.entries()) {
      await folhaPdf.setContent(
        `<!doctype html><html><body style="margin:0;background:#fff;overflow:hidden"><img alt="Página ${i + 1}" src="data:image/png;base64,${png.toString('base64')}" style="display:block;width:794px;height:1123px"></body></html>`,
      );
      await g.quadro({
        page: folhaPdf,
        passo: `pdf-pagina-${i + 1}`,
        descricao: `PDF da lista de compras (7 dias, almoço na Opção C), página ${i + 1} de ${paginas.length} (A4)`,
        foco: folhaPdf.locator('img'),
      });
    }
  } finally {
    await contextoPdf.close();
  }

  // O aluno vê a lista no celular: Dieta › Lista de compras (/aluno/lista-de-compras), com a versão publicada.
  const contextoAluno = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme: 'dark', reducedMotion: 'reduce', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', baseURL: page.url().replace(/\/treinador.*$/, '') });
  try {
    const celular = await contextoAluno.newPage();
    await prepararPaginaParaVideo(celular);
    const apiAluno = await prepararAlunoAurora(celular, { aluno: 'lucas', rotasExtras: rotasDoLucas(novoEstadoDoLucas()) });
    await celular.goto('/aluno/lista-de-compras');
    await expect(celular.getByRole('button', { name: 'Baixar PDF da lista', exact: true })).toBeAttached();
    await expect(celular.getByText('Carnes e ovos', { exact: true }).first()).toBeVisible();
    // A lista em si (os grupos) fica abaixo de período e opções: rola até o 1º grupo, chegando de baixo para a barra de
    // abas ficar à vista (mesmo jeito do A05).
    const primeiroGrupo = celular.getByText('Carnes e ovos', { exact: true }).first();
    await primeiroGrupo.evaluate(async (el) => {
      const espera = () => new Promise((r) => setTimeout(r, 300));
      let cartao: HTMLElement = el as HTMLElement;
      while (cartao.parentElement && cartao.getBoundingClientRect().width < 340) cartao = cartao.parentElement;
      let pai = cartao.parentElement;
      while (pai && !(/(auto|scroll)/.test(getComputedStyle(pai).overflowY) && pai.scrollHeight > pai.clientHeight)) pai = pai.parentElement;
      if (!pai) throw new Error('Sem contêiner que rola');
      const destino = Math.max(0, pai.scrollTop + cartao.getBoundingClientRect().top - pai.getBoundingClientRect().top - 16);
      pai.scrollTop = destino + 24;
      await espera();
      pai.scrollTop = destino;
      await espera();
    });
    expect(apiAluno.naoTratadas).toEqual([]);
    expect(apiAluno.errosDaPagina).toEqual([]);
    const grupos = (['Carnes e ovos', 'Cereais e leguminosas', 'Frutas'] as const).map((t) => celular.getByText(t, { exact: true }).first());
    await g.quadro({
      page: celular,
      passo: 'aluno-lista-de-compras',
      descricao: 'A mesma lista no app do Lucas (Dieta › Lista de compras), 7 dias, almoço na Opção A, rolada até os grupos de alimentos',
      foco: grupos,
    });
    await g.paginaInteira({ page: celular });
  } finally {
    await contextoAluno.close();
  }
  await g.finalizar();
});
