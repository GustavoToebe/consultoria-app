import { expect, test, type Page } from '@playwright/test';

import type { ConteudoTreino } from '../../../src/api/tipos';
import { GravadorFluxo, prepararPaginaParaVideo } from './gravador-fluxo';
import { paginasDoPdfEmPng } from './treino-pdf';
import { validarTextoMarketing } from '../verificador-marketing';
import { CONTEUDO_TREINO } from '../fatia-01-treino-dieta';
import { abrirEditorDoLucas, diferencasDoFinal, ESPERADO_P01, rolarAte, ROTA_EDITOR, rotasDeReceitas, treinoCom, treinoSemSeries } from './treino-apoio';

test.use({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
  contextOptions: { reducedMotion: 'reduce' },
});

/**
 * Posições fixas de rolagem (px da janela). A: a fileira das sessões inteira logo abaixo da barra fixa e o cartão da sessão
 * (esconder a fileira não dá: com a série fechada a página não rola até lá). B: o editor da série inteiro, com a lista de
 * exercícios começando no 3º.
 */
const Y_ROTULO_EXERCICIOS = 262;
const Y_TERCEIRO_EXERCICIO = 84;
const rolarParaA = (page: Page) => rolarAte(page.getByText(/^Exercícios · \d+$/).first(), Y_ROTULO_EXERCICIOS);

const dialogo = (page: Page) => page.getByRole('dialog').last();
const opcao = (page: Page, nome: string | RegExp) => dialogo(page).getByRole('option', { name: nome, exact: typeof nome === 'string' });

/** Clica no "Salvar rascunho" (depois dos quadros) e confere o conteúdo que a tela mandou. */
async function conferirEstadoFinal(page: Page, salvos: ConteudoTreino[], esperado: ConteudoTreino) {
  await page.getByRole('button', { name: /^Salvar rascunho/ }).first().click();
  await expect.poll(() => salvos.length).toBe(1);
  expect(diferencasDoFinal(salvos[0], esperado)).toEqual([]);
}

test('P01 — Série de trabalho', async ({ page }) => {
  // O plano do Lucas sem a série de trabalho com Rest-pause do supino: o fluxo a adiciona (ver ESPERADO_P01).
  const { api, salvos } = await abrirEditorDoLucas(page, treinoSemSeries('s-a1-6'));
  const g = new GravadorFluxo(page, { id: 'P01', nomeCurto: 'serie-de-trabalho', titulo: 'Série de trabalho', superficie: 'painel', api });

  await page.getByRole('button', { name: /^Fechar edição da série/ }).click();
  await expect(page.getByTestId('bloco-aberto')).toHaveCount(0);
  await rolarParaA(page);

  const blocos = page.getByRole('group', { name: 'Blocos do exercício' }).first();
  const novaSerie = page.getByTestId('nova-serie');
  const resumo = page.getByTestId('coluna-resumo-sessao');
  await g.quadro({
    passo: 'exercicio-aberto',
    descricao: 'Supino reto com barra aberto no treino do Lucas, antes de adicionar a série de trabalho (Resumo: 16 WS)',
    foco: blocos,
    toque: novaSerie,
  });

  await novaSerie.click();
  const aberto = page.getByTestId('bloco-aberto');
  await expect(aberto).toBeVisible();
  const maisAcoes = page.getByRole('button', { name: 'Mais ações da série 5' });
  await g.quadro({
    passo: 'serie-nova-adicionada',
    descricao: 'Série nova adicionada no fim e aberta, com os valores iniciais da metodologia (WS, 3 a 6 reps, RIR 0)',
    foco: aberto,
    toque: maisAcoes,
  });

  await maisAcoes.click();
  const moverParaCima = page.getByRole('button', { name: /Mover para cima/ });
  await expect(moverParaCima).toBeVisible();
  await g.quadro({ passo: 'menu-da-serie', descricao: 'Menu da série nova aberto, com "Mover para cima"', foco: dialogo(page), toque: moverParaCima });

  await moverParaCima.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('region', { name: /^Editando série 4/ })).toBeVisible();
  await g.quadro({ passo: 'serie-antes-do-back-off', descricao: 'A série nova passou para antes do Back off', foco: aberto });

  await rolarAte(page.getByText('Desenvolvimento com halteres', { exact: true }).first(), Y_TERCEIRO_EXERCICIO);
  const tipo = page.getByRole('button', { name: /^Tipo da série: / });
  await g.quadro({ passo: 'rolagem-ate-a-serie', descricao: 'Tela rolada até a série nova, com o formulário à vista', foco: aberto, toque: tipo });

  await tipo.click();
  await expect(opcao(page, 'WS')).toBeVisible();
  await g.quadro({
    passo: 'menu-de-tipo-aberto',
    descricao: 'Menu "Tipo da série" aberto: Aquecimento, FS, WS, Back off e Top set',
    foco: dialogo(page),
    toque: opcao(page, 'WS'),
  });

  await opcao(page, 'WS').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const repsMin = page.getByRole('textbox', { name: 'Reps mín.' });
  const repsMax = page.getByRole('textbox', { name: 'Reps máx.' });
  await g.quadro({ passo: 'tipo-trabalho-escolhido', descricao: 'Tipo WS (série de trabalho) escolhido', foco: tipo, toque: repsMin });

  await repsMin.fill('8');
  await repsMax.fill('10');
  await g.quadro({ passo: 'repeticoes-preenchidas', descricao: 'Repetições preenchidas: 8 a 10', foco: [repsMin, repsMax], digitado: '8 a 10' });

  const rir = page.getByRole('button', { name: /RIR: .* Escolher\./ });
  await rir.click();
  await expect(opcao(page, '1')).toBeVisible();
  await g.quadro({ passo: 'menu-do-rir-aberto', descricao: 'Menu do RIR aberto', foco: dialogo(page), toque: opcao(page, '1') });

  await opcao(page, '1').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const tecnica = page.getByRole('button', { name: /^Técnica da série: / });
  await g.quadro({ passo: 'repeticoes-e-rir-preenchidos', descricao: 'Repetições 8 a 10 e RIR 1 preenchidos', foco: [repsMin, repsMax, rir], toque: tecnica });

  await tecnica.click();
  await expect(opcao(page, /^Rest pause/)).toBeVisible();
  await g.quadro({ passo: 'menu-de-tecnica-aberto', descricao: 'Menu "Técnica da série" aberto', foco: dialogo(page), toque: opcao(page, /^Rest pause/) });

  await opcao(page, /^Rest pause/).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Pausas' })).toBeVisible();
  const descanso = page.getByRole('button', { name: /^Descanso: / });
  await g.quadro({
    passo: 'tecnica-escolhida',
    descricao: 'Técnica Rest pause escolhida: 1 pausa de 20 s, retomada até a falha',
    foco: [tecnica, page.getByRole('group', { name: 'Pausas' }), page.getByRole('group', { name: 'Retomadas' })],
    toque: descanso,
  });

  await descanso.click();
  // O menu do descanso não tem 2 min 30 s pronto: digita-se "2:30" na busca dele e o Enter escolhe.
  const buscaDoDescanso = dialogo(page).getByRole('textbox', { name: 'Digite ou escolha' });
  await expect(buscaDoDescanso).toBeVisible();
  await g.quadro({ passo: 'menu-de-descanso-aberto', descricao: 'Menu "Descanso depois da série" aberto (45 s a 3 min, ou digitar)', foco: dialogo(page), toque: buscaDoDescanso });

  await buscaDoDescanso.fill('2:30');
  await expect(opcao(page, '2 min 30 s')).toBeVisible();
  await g.quadro({ passo: 'descanso-digitado', descricao: 'Descanso digitado na busca do menu: 2:30 vira 2 min 30 s', foco: dialogo(page), digitado: '2:30' });

  await buscaDoDescanso.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const observacao = page.getByRole('textbox', { name: /^Observação desta série/ });
  await g.quadro({ passo: 'descanso-escolhido', descricao: 'Descanso de 2 min 30 s escolhido', foco: descanso, toque: observacao });

  const textoDaObservacao = ESPERADO_P01.sessoes[0].exercicios[0].series[5].alvoExtra!;
  await observacao.fill(textoDaObservacao);
  await g.quadro({ passo: 'observacao-preenchida', descricao: 'Observação da série preenchida', foco: observacao, digitado: textoDaObservacao });

  const fechar = page.getByRole('button', { name: /^Fechar edição da série/ });
  await fechar.click();
  await expect(page.getByTestId('bloco-aberto')).toHaveCount(0);
  await g.quadro({ passo: 'edicao-fechada', descricao: 'Edição da série fechada', foco: blocos });

  await rolarParaA(page);
  await g.quadro({
    passo: 'resumo-atualizado',
    descricao: 'Série de trabalho com Rest pause na tabela e Resumo da sessão atualizado (17 WS)',
    foco: [blocos, resumo],
  });
  await g.finalizar();
  await conferirEstadoFinal(page, salvos, ESPERADO_P01);
});

test('P02 — Tipos de série e técnicas', async ({ page }) => {
  // Fora do vídeo D01: o rascunho é o plano do Lucas e nada é salvo.
  const { api } = await abrirEditorDoLucas(page, CONTEUDO_TREINO);
  const g = new GravadorFluxo(page, { id: 'P02', nomeCurto: 'tipos-de-serie-e-tecnicas', titulo: 'Tipos de série e técnicas', superficie: 'painel', api });

  const blocos = page.getByRole('group', { name: 'Blocos do exercício' }).first();
  const linha = (n: number) => blocos.getByRole('button', { name: new RegExp(`^Série ${n} · `) });
  const editando = (n: number) => page.getByRole('region', { name: new RegExp(`^Editando série ${n}`) });
  const aberto = page.getByTestId('bloco-aberto');
  const tipo = page.getByRole('button', { name: /^Tipo da série: / });
  const tecnica = page.getByRole('button', { name: /^Técnica da série: / });

  if (!(await editando(1).isVisible())) await linha(1).click();
  await expect(editando(1)).toBeVisible();
  // O cabeçalho "Séries" logo abaixo da barra fixa: a série aberta e as linhas das outras cabem na tela.
  await rolarAte(page.getByRole('button', { name: /^Usar receita de séries/ }), 100);
  await tipo.click();
  await expect(opcao(page, 'Back off')).toBeVisible();
  await g.quadro({
    passo: 'menu-de-tipos-aberto',
    descricao: 'Menu "Tipo da série" aberto na 1ª série do supino: Aquecimento, FS, WS, Back off e Top set',
    foco: dialogo(page),
    toque: opcao(page, 'Aquecimento'),
  });

  await opcao(page, 'Aquecimento').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await g.quadro({ passo: 'serie-de-aquecimento', descricao: 'Série de aquecimento: 12 a 15 reps, sem carga, 1 min de descanso', foco: aberto, toque: linha(2) });

  const passos: [number, string, string, number | null][] = [
    [2, 'serie-preparatoria', 'Série preparatória (FS): 2 séries de 3 a 5 reps, a 70% e a 85% a 90% da WS', 3],
    [3, 'serie-de-trabalho', 'Série de trabalho (WS): 2 séries de 6 a 8 reps na carga de trabalho, RIR 1', 5],
    [5, 'serie-back-off', 'Série back off: 8 a 10 reps a 85% da WS, depois das séries de trabalho', 3],
  ];
  for (const [n, passo, descricao, proxima] of passos) {
    await linha(n).click();
    await expect(editando(n)).toBeVisible();
    await g.quadro({ passo, descricao, foco: aberto, toque: proxima ? linha(proxima) : undefined });
  }

  await linha(3).click();
  await expect(editando(3)).toBeVisible();
  await g.quadro({ passo: 'serie-de-trabalho-aberta', descricao: 'De volta à série de trabalho para escolher a técnica', foco: aberto, toque: tecnica });

  await tecnica.click();
  await expect(opcao(page, /^Cluster/)).toBeVisible();
  await g.quadro({ passo: 'menu-de-tecnicas-aberto', descricao: 'Menu "Técnica da série" aberto', foco: dialogo(page), toque: opcao(page, /^Cluster/) });

  await opcao(page, /^Cluster/).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(tecnica).toHaveAccessibleName(/Cluster/);
  const repsDoBloco = aberto.getByRole('textbox', { name: 'Repetições em cada bloco' });
  await g.quadro({ passo: 'cluster-escolhido', descricao: 'Cluster escolhido: 2 blocos com pausa de 15 s, faltam as repetições', foco: aberto, toque: repsDoBloco });

  await repsDoBloco.fill('4');
  await expect(aberto.getByText(/^Cluster: de 2 a 10 blocos/)).toHaveCount(0);
  await g.quadro({ passo: 'serie-com-cluster', descricao: 'Série de trabalho com Cluster: 4 repetições × 2 blocos, pausa de 15 s', foco: repsDoBloco, digitado: '4' });

  // O Cluster aumenta o formulário e empurra a série 4 para fora da tela.
  await rolarAte(linha(4), 900);
  await g.quadro({ passo: 'rolagem-ate-o-rest-pause', descricao: 'Tela rolada até a série com Rest pause', foco: linha(4), toque: linha(4) });

  await linha(4).click();
  await expect(editando(4)).toBeVisible();
  await expect(page.getByRole('group', { name: 'Pausas' })).toBeVisible();
  await g.quadro({ passo: 'serie-com-rest-pause', descricao: 'Série de trabalho com Rest pause: 1 pausa de 20 s e retomada', foco: aberto });
  await g.finalizar();
});

test('P04 — Receita de séries', async ({ page }) => {
  // Fora do vídeo D01: a remada recebe outra receita e nada é salvo no rascunho.
  const criadas: unknown[] = [];
  const { api } = await abrirEditorDoLucas(page, CONTEUDO_TREINO, rotasDeReceitas(criadas));
  const g = new GravadorFluxo(page, { id: 'P04', nomeCurto: 'receita-de-series', titulo: 'Receita de séries', superficie: 'painel', api });

  await page.getByText('Remada curvada com barra', { exact: true }).first().click();
  await expect(page.getByText(/^Exercício 2 de 6/)).toBeVisible();
  const fecharSerie = page.getByRole('button', { name: /^Fechar edição da série/ });
  if (await fecharSerie.isVisible()) await fecharSerie.click();
  await expect(page.getByTestId('bloco-aberto')).toHaveCount(0);
  await rolarParaA(page);

  const blocos = page.getByRole('group', { name: 'Blocos do exercício' }).first();
  const usarReceita = page.getByRole('button', { name: /^Usar receita de séries/ });
  await g.quadro({ passo: 'botao', descricao: 'Remada curvada com barra no treino do Lucas: 4 séries (1 FS, 2 WS, 1 Back off)', foco: [blocos, usarReceita], toque: usarReceita });

  await usarReceita.click();
  const folha = page.getByRole('dialog', { name: 'Usar receita' });
  const receita = folha.getByRole('option', { name: /^2 FS \+ WS \+ 2 Back off 85%/ });
  await expect(receita).toBeVisible();
  await g.quadro({ passo: 'lista-de-receitas', descricao: 'Folha "Usar receita": receitas completas à esquerda e a prévia da escolhida à direita', foco: folha, toque: receita });

  await receita.click();
  await expect(receita).toHaveAttribute('aria-selected', 'true');
  const substituir = folha.getByRole('button', { name: /^Substituir as 4 séries/ });
  await g.quadro({ passo: 'receita-escolhida', descricao: 'Receita "2 FS + WS + 2 Back off 85%" escolhida, com a prévia das séries', foco: folha, toque: substituir });

  await substituir.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(blocos.getByRole('button', { name: /^Série 3 · Back off, 2 séries/ })).toBeVisible();
  const salvarComoReceita = page.getByRole('button', { name: 'Salvar como receita de séries' });
  await g.quadro({ passo: 'series-aplicadas', descricao: 'Séries da receita aplicadas na remada (2 FS, WS e 2 Back off), com "Desfazer" no aviso', foco: blocos, toque: salvarComoReceita });

  await salvarComoReceita.click();
  const salvar = page.getByRole('dialog', { name: 'Salvar como receita' });
  const nome = salvar.getByRole('textbox', { name: 'Nome do modelo' });
  await expect(nome).toBeVisible();
  await g.quadro({ passo: 'salvar-como-receita', descricao: '"Salvar como receita": nome e descrição para guardar a estrutura das séries', foco: salvar, toque: nome });

  const nomeDaReceita = 'Remada — 2 FS, WS e back off';
  await nome.fill(nomeDaReceita);
  const salvarModelo = salvar.getByRole('button', { name: 'Salvar modelo' });
  await g.quadro({ passo: 'nome-preenchido', descricao: 'Nome da receita preenchido', foco: nome, digitado: nomeDaReceita, toque: salvarModelo });

  await salvarModelo.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => criadas.length).toBe(1);
  await g.quadro({ passo: 'receita-salva', descricao: 'Receita salva na consultoria: aparece em "Da consultoria" nas próximas vezes', foco: blocos });
  await g.finalizar();
});

test('P05 — Resumo da sessão', async ({ page }) => {
  // A puxada começa com 2 séries de trabalho e ganha a 3ª: a "Nova série" repete a anterior e o treino fica igual ao CONTEUDO_TREINO.
  const { api, salvos } = await abrirEditorDoLucas(page, treinoSemSeries('s-a4-3'));
  const g = new GravadorFluxo(page, { id: 'P05', nomeCurto: 'resumo-da-sessao', titulo: 'Resumo da sessão', superficie: 'painel', api });

  await page.getByText('Puxada frontal aberta', { exact: true }).first().click();
  await expect(page.getByText(/^Exercício 4 de 6/)).toBeVisible();
  const fecharSerie = page.getByRole('button', { name: /^Fechar edição da série/ });
  if (await fecharSerie.isVisible()) await fecharSerie.click();
  await expect(page.getByTestId('bloco-aberto')).toHaveCount(0);
  await rolarParaA(page);

  const resumo = page.getByTestId('coluna-resumo-sessao');
  const novaSerie = page.getByTestId('nova-serie');
  await expect(resumo.getByText(/16 de trabalho/)).toBeVisible();
  await g.quadro({
    passo: 'resumo-antes',
    descricao: 'Resumo da sessão antes de adicionar a série: 23 séries, 16 de trabalho, Costas 4',
    foco: resumo,
    toque: novaSerie,
  });

  await novaSerie.click();
  await expect(page.getByTestId('bloco-aberto')).toBeVisible();
  await expect(resumo.getByText(/17 de trabalho/)).toBeVisible();
  await g.quadro({
    passo: 'resumo-depois',
    descricao: 'Série de trabalho nova na puxada: o Resumo passa a 24 séries, 17 de trabalho, Costas 5',
    foco: [resumo, page.getByTestId('bloco-aberto')],
  });
  await g.finalizar();
  await conferirEstadoFinal(page, salvos, CONTEUDO_TREINO);
});

test('P17 — PDF do treino', async ({ page, browser }) => {
  // O PDF é gerado no aparelho: na web o app monta o documento num bloco de impressão e chama window.print(), que fica mudo
  // aqui. O PDF vem da impressão do próprio Chromium (page.pdf, mesmas regras de @page e quebras) e cada página vira PNG
  // pelo leitor de PDF do Windows (treino-pdf.ts).
  await page.addInitScript(() => {
    window.print = () => undefined;
  });
  const { api } = await abrirEditorDoLucas(page, CONTEUDO_TREINO);
  const g = new GravadorFluxo(page, { id: 'P17', nomeCurto: 'pdf-do-treino', titulo: 'PDF do treino', superficie: 'painel', api });

  const botaoPdf = page.getByRole('button', { name: /^PDF/ });
  await g.quadro({ passo: 'botao-pdf', descricao: 'Editor do treino do Lucas com o botão "PDF v2" na barra de cima', foco: botaoPdf, toque: botaoPdf });

  await botaoPdf.click();
  const impressao = page.locator('#treinos-impressao .doc');
  await impressao.waitFor({ state: 'attached', timeout: 15_000 });
  await page.waitForFunction(() => Array.from(document.querySelectorAll<HTMLImageElement>('#treinos-impressao img')).every((i) => i.complete && i.naturalWidth > 0));
  validarTextoMarketing(await impressao.evaluate((el) => (el as HTMLElement).textContent ?? ''), {
    arquivo: 'P17/pdf',
    ordem: '-',
    tela: 'PDF do treino',
    rota: ROTA_EDITOR,
    estado: 'Texto do documento de impressão',
  });
  const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
  // A4 a 96 dpi (794×1123) com escala 2, como os outros quadros.
  const paginas = paginasDoPdfEmPng(pdf, 1588, 2246);

  const contexto = await browser.newContext({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2, colorScheme: 'dark', reducedMotion: 'reduce' });
  try {
    const folha = await contexto.newPage();
    await prepararPaginaParaVideo(folha);
    for (const [i, png] of paginas.entries()) {
      await folha.setContent(
        `<!doctype html><html><body style="margin:0;background:#fff;overflow:hidden"><img alt="Página ${i + 1}" src="data:image/png;base64,${png.toString('base64')}" style="display:block;width:794px;height:1123px"></body></html>`,
      );
      await g.quadro({
        page: folha,
        passo: `pagina-${i + 1}`,
        descricao: `PDF do treino do Lucas, página ${i + 1} de ${paginas.length} (A4)`,
        foco: folha.locator('img'),
      });
    }
  } finally {
    await contexto.close();
  }
  await g.finalizar();
});

/**
 * "Ver como o aluno" até o Supino, com a carga de trabalho do dia digitada (sem ela a prévia não mostra a carga sugerida
 * das séries em % da WS) e a folha rolada até o Back off. Grava um quadro por passo; `sufixo` separa a 1ª da 2ª abertura.
 */
async function previaAteOBackOff(page: Page, g: GravadorFluxo, sufixo: string, cargaDoBackOff: string) {
  const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
  await expect(folha.getByText('Divisões da semana', { exact: true })).toBeVisible();
  const dia = folha.getByRole('button', { name: /^Divisão A, Membros Superiores/ });
  await g.quadro({ passo: `previa-aberta${sufixo}`, descricao: 'Prévia do aluno aberta: as divisões da semana do Lucas', foco: folha, toque: dia });

  await dia.click();
  const supino = folha.getByRole('link', { name: /^Abrir Supino reto com barra/ });
  await expect(supino).toBeVisible();
  await g.quadro({ passo: `dia-na-previa${sufixo}`, descricao: 'Treino de segunda na prévia, como o Lucas vê', foco: folha, toque: supino });

  await supino.click();
  const base = folha.getByRole('textbox', { name: 'Carga de trabalho de hoje, em quilos' });
  await expect(base).toBeVisible();
  await g.quadro({ passo: `exercicio-na-previa${sufixo}`, descricao: 'Supino reto com barra na prévia, sem carga de trabalho do dia', foco: folha, toque: base });

  await base.fill('100');
  await g.quadro({
    passo: `carga-de-trabalho-digitada${sufixo}`,
    descricao: 'Carga de trabalho do dia digitada na prévia (100 kg): as séries em % da WS passam a sugerir a carga',
    foco: base,
    digitado: '100',
  });

  const titulo = folha.getByRole('heading', { name: 'Série 7' });
  const carga = folha.getByRole('textbox', { name: 'Carga da série 7, em quilos' });
  // O cartão da série 6 (Rest pause) começa logo abaixo do aviso da folha: nenhuma série cortada no topo e o Back off inteiro.
  await rolarAte(folha.getByRole('heading', { name: 'Série 6' }), 226);
  await expect(folha.getByText(`${cargaDoBackOff}`, { exact: true }).first()).toBeVisible();
  return { folha, titulo, carga };
}

test('P03 — Prévia do aluno ao lado', async ({ page }) => {
  // O plano do Lucas com o Back off do supino em 80% da WS; o fluxo o leva aos 85% do CONTEUDO_TREINO.
  const inicial = treinoCom((c) => {
    c.sessoes[0].exercicios[0].series.find((x) => x.uid === 's-a1-7')!.carga!.percentualMin = 80;
  });
  const { api, salvos } = await abrirEditorDoLucas(page, inicial);
  const g = new GravadorFluxo(page, { id: 'P03', nomeCurto: 'previa-do-aluno', titulo: 'Prévia do aluno ao lado', superficie: 'painel', api });

  const blocos = page.getByRole('group', { name: 'Blocos do exercício' }).first();
  await blocos.getByRole('button', { name: /^Série 5 · Back off/ }).click();
  await expect(page.getByRole('region', { name: /^Editando série 5/ })).toBeVisible();
  await rolarAte(page.getByText('Desenvolvimento com halteres', { exact: true }).first(), Y_TERCEIRO_EXERCICIO);
  const aberto = page.getByTestId('bloco-aberto');
  const minimo = aberto.getByRole('textbox', { name: /Mínimo/ });
  const verComoOAluno = page.getByRole('button', { name: 'Ver como o aluno' });
  await expect(minimo).toHaveValue('80');
  await g.quadro({
    passo: 'editor-sem-a-previa',
    descricao: 'Editor do treino do Lucas sem a prévia, com o Back off do supino aberto em 80% da WS',
    foco: aberto,
    toque: verComoOAluno,
  });

  await verComoOAluno.click();
  const antes = await previaAteOBackOff(page, g, '', '80');
  const fechar = antes.folha.getByRole('button', { name: 'Fechar' });
  await g.quadro({
    passo: 'serie-com-a-carga-antiga',
    descricao: 'Na prévia, o Back off com a carga antiga: 80 kg sugeridos (80% de 100 kg)',
    foco: [antes.titulo, antes.carga],
    toque: fechar,
  });

  await fechar.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await g.quadro({ passo: 'previa-fechada', descricao: 'De volta ao editor, no Back off em 80% da WS', foco: minimo, toque: minimo });

  await minimo.fill('85');
  await g.quadro({ passo: 'carga-nova', descricao: 'Carga do Back off trocada para 85% da WS', foco: minimo, digitado: '85' });

  await verComoOAluno.click();
  const depois = await previaAteOBackOff(page, g, '-de-novo', '85');
  await g.quadro({
    passo: 'serie-com-a-carga-nova',
    descricao: 'A mesma série na prévia, já com a carga nova: 85 kg sugeridos (85% de 100 kg)',
    foco: [depois.titulo, depois.carga],
  });
  await g.finalizar();
  await depois.folha.getByRole('button', { name: 'Fechar' }).click();
  await conferirEstadoFinal(page, salvos, CONTEUDO_TREINO);
});
