import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import { HOJE_DATA, prepararAlunoAurora } from '../seed-base-aurora';
import { novoEstadoDoLucas, rotasDaAtualizacao, rotasDoLucas, SESSAO_DE_HOJE, VERSAO_MOBILIDADE, type EstadoDoLucas } from './aluno-geral-dados';
import { GravadorFluxo, pastaVideos, prepararPaginaParaVideo } from './gravador-fluxo';

/**
 * App do aluno (web 390×844 @3, escuro), aluno Lucas Almeida, com o plano que o painel monta na fatia-01.
 * Lote 0: A01 Início, A05 Dieta, A06 Mobilidade. Lote 2: A07, A08, A09, A11, A12, A13.
 */
test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  colorScheme: 'dark',
  contextOptions: { reducedMotion: 'reduce' },
});

async function abrirComoLucas(page: Page, e: EstadoDoLucas, rota: string) {
  await prepararPaginaParaVideo(page);
  const api = await prepararAlunoAurora(page, { aluno: 'lucas', rotasExtras: rotasDoLucas(e) });
  await page.goto(rota);
  return api;
}

/**
 * Rola o contêiner que rola até o elemento ficar a `margem` px do topo dele (no RN-web quase nunca é o `window`). Chega
 * de baixo para cima (passa 24 px e volta): a barra de abas do aluno sai ao rolar para baixo e volta ao subir, então
 * assim ela fica à vista em todos os quadros, em vez de sumir num e voltar no seguinte por causa de um foco.
 */
async function rolarAte(alvo: Locator, margem = 16): Promise<void> {
  await alvo.first().evaluate(async (el, m) => {
    const quadro = () => new Promise((r) => setTimeout(r, 300));
    let pai = el.parentElement;
    while (pai && pai !== document.body) {
      const estilo = getComputedStyle(pai);
      if (/(auto|scroll)/.test(estilo.overflowY) && pai.scrollHeight > pai.clientHeight) {
        const destino = Math.max(0, pai.scrollTop + (el.getBoundingClientRect().top - pai.getBoundingClientRect().top) - m);
        pai.scrollTop = destino + 24;
        await quadro();
        pai.scrollTop = destino;
        await quadro();
        return;
      }
      pai = pai.parentElement;
    }
    el.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, margem);
}

/** A fila do aparelho manda a marca 2 s depois; o quadro espera o selo "aguardando envio" sumir do rodapé. */
async function esperarEnvio(page: Page) {
  await expect(page.getByText(/aguardando envio|Enviando…/)).toHaveCount(0, { timeout: 20_000 });
}

/** Segunda página inteira do mesmo fluxo: o gravador só grava `pagina-inteira.png`; renomeia a anterior antes. */
async function paginaInteiraComNome(g: GravadorFluxo, pasta: string, nome: string, page: Page) {
  const dir = path.join(pastaVideos(), pasta);
  const atual = path.join(dir, 'pagina-inteira.png');
  const guardada = fs.existsSync(atual) ? fs.readFileSync(atual) : null;
  await g.paginaInteira({ page });
  fs.renameSync(atual, path.join(dir, nome));
  if (guardada) fs.writeFileSync(atual, guardada);
}

/** Ponto no meio da tela onde o dedo começa a rolar (passo de rolar: não há botão a tocar). */
const DEDO_ROLANDO = { x: 195, y: 560, largura: 1, altura: 1 };

test('A01 — Início', async ({ page }) => {
  const e = novoEstadoDoLucas();
  const api = await abrirComoLucas(page, e, '/aluno');
  await expect(page.getByRole('heading', { name: 'Olá, Lucas.' })).toBeVisible();
  await expect(page.getByText(SESSAO_DE_HOJE.nome).first()).toBeVisible();
  const verTreino = page.getByRole('button', { name: /^Ver meu treino/ });
  await expect(verTreino).toBeVisible();

  const g = new GravadorFluxo(page, { id: 'A01', nomeCurto: 'inicio', titulo: 'Início', superficie: 'aluno', api });
  await g.quadro({
    passo: 'inicio',
    descricao: `Início do Lucas: Hoje com "${SESSAO_DE_HOJE.nome}", dieta e água do dia, semana e nível`,
    foco: [page.getByText('Hoje', { exact: true }), verTreino, page.getByText('Consulte a lista antes de começar.')],
    toque: verTreino,
  });
  await verTreino.click();
  await expect(page).toHaveURL(new RegExp(`/aluno/sessao/${SESSAO_DE_HOJE.uid}`));
  const titulo = page.getByRole('heading', { level: 1, name: new RegExp(SESSAO_DE_HOJE.nome) });
  await expect(titulo).toBeVisible();
  await expect(page.getByRole('link', { name: /^Abrir / }).first()).toBeAttached();
  await g.quadro({
    passo: 'treino-do-dia-aberto',
    descricao: `Treino do dia aberto: "${SESSAO_DE_HOJE.nome}", resumo, Começar treino e a lista dos ${SESSAO_DE_HOJE.exercicios.length} exercícios abaixo`,
    foco: [titulo, page.getByRole('region', { name: 'Resumo do treino' })],
  });
  await g.finalizar();
  await paginaInteiraComNome(g, 'A01-inicio', 'pagina-inteira-treino-do-dia.png', page);
  await page.goto('/aluno');
  await expect(page.getByRole('heading', { name: 'Olá, Lucas.' })).toBeVisible();
  await expect(verTreino).toBeVisible();
  await page.waitForTimeout(500);
  await g.paginaInteira();
});

test('A05 — Dieta do aluno', async ({ page }) => {
  const e = novoEstadoDoLucas();
  const api = await abrirComoLucas(page, e, '/aluno/dieta');
  const total = page.getByText('Total do dia', { exact: true });
  await expect(total).toBeVisible();
  await expect(page.getByText('Café da manhã', { exact: true })).toBeVisible();
  await rolarAte(total, 16);

  const g = new GravadorFluxo(page, { id: 'A05', nomeCurto: 'dieta-do-aluno', titulo: 'Dieta do aluno', superficie: 'aluno', api });
  const cafe = page.getByText('Café da manhã', { exact: true });
  await g.quadro({
    passo: 'dia',
    descricao: 'Dieta do dia: total do dia (kcal e macros) e o café da manhã logo abaixo',
    foco: [total, cafe],
    toque: DEDO_ROLANDO,
  });

  const almoco = page.getByText('Almoço', { exact: true });
  await rolarAte(almoco, 24);
  const opcoes = page.getByRole('tablist', { name: 'Opções de Almoço' });
  const opcaoB = opcoes.getByRole('tab').nth(1);
  await expect(opcaoB).toBeVisible();
  await g.quadro({
    passo: 'refeicao-aberta',
    descricao: 'Rolou até o almoço: três opções (A, B e C) com a opção A aberta e os alimentos dela',
    foco: [almoco, opcoes],
    toque: opcaoB,
  });

  await opcaoB.click();
  await expect(opcaoB).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Patinho bovino grelhado').first()).toBeVisible();
  await g.quadro({
    passo: 'substituicao-escolhida',
    descricao: 'Opção B escolhida no almoço: batata, patinho, brócolis e azeite no lugar da opção A',
    foco: [opcoes, page.getByText('Patinho bovino grelhado').first()],
  });
  await g.finalizar();
  await g.paginaInteira();
});

test('A06 — Mobilidade', async ({ page }) => {
  const [secao] = VERSAO_MOBILIDADE.conteudo.secoes;
  if (!secao.titulo) throw new Error('A seção 1 da mobilidade da fatia-01 precisa de título');
  const [jaFeito, marcarAgora, ultimo] = secao.itens;
  const e = novoEstadoDoLucas({ mobilidadeFeita: [jaFeito.uid] });
  const api = await abrirComoLucas(page, e, '/aluno/treino');
  const marca = (item: { nome: string }) => page.getByRole('checkbox', { name: new RegExp(`^${item.nome}: `) });
  await expect(marca(jaFeito)).toHaveAttribute('aria-checked', 'true');
  await expect(marca(marcarAgora)).toHaveAttribute('aria-checked', 'false');
  await rolarAte(page.getByText('Mobilidade e alongamentos do seu treinador, com vídeo quando houver.'), 72);
  // A seção 1 inteira precisa caber acima da barra de abas (~60 px); se não couber, sobe até o título dela.
  const fundo = await marca(ultimo).evaluate((el) => el.getBoundingClientRect().bottom);
  if (fundo > 844 - 72) await rolarAte(page.getByText(secao.titulo, { exact: true }), 16);
  const titulo = page.getByText(secao.titulo, { exact: true });

  const g = new GravadorFluxo(page, { id: 'A06', nomeCurto: 'mobilidade', titulo: 'Mobilidade', superficie: 'aluno', api });
  await g.quadro({
    passo: 'rotina',
    descricao: `Rotina de mobilidade na aba Treino: "${secao.titulo}" com ${secao.itens.length} itens, o primeiro já feito hoje`,
    foco: [titulo, marca(ultimo)],
    toque: marca(marcarAgora),
  });

  await marca(marcarAgora).click();
  await expect(marca(marcarAgora)).toHaveAttribute('aria-checked', 'true');
  await esperarEnvio(page);
  // Um quadro só para os dois ✓: o recém-marcado (verde) ao lado do que já estava feito (neutro), sem toque falso entre eles.
  await g.quadro({
    passo: 'item-marcado-agora-e-ja-feito',
    descricao: `${marcarAgora.nome} marcado agora (✓ verde, linha verde-suave) ao lado de ${jaFeito.nome}, já feito antes de abrir a tela (✓ neutro)`,
    foco: [page.getByTestId(`mobilidade-item-${jaFeito.uid}`), page.getByTestId(`mobilidade-item-${marcarAgora.uid}`)],
    toque: marca(ultimo),
  });

  await marca(ultimo).click();
  await expect(marca(ultimo)).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('Concluído', { exact: true }).first()).toBeVisible();
  await esperarEnvio(page);
  await g.quadro({
    passo: 'bloco-concluido',
    descricao: `Último item marcado: o bloco "${secao.titulo}" fica concluído, com a borda verde, o selo "Concluído" e "3 de 3 feitos"`,
    foco: [titulo, marca(ultimo)],
  });
  await g.finalizar();
});

test('A07 — Água', async ({ page }) => {
  const e = novoEstadoDoLucas();
  const api = await abrirComoLucas(page, e, '/aluno/dieta');
  const titulo = page.getByText('Água de hoje', { exact: true });
  await expect(titulo).toBeVisible();
  const mais = page.getByRole('button', { name: 'Somar Copo, 250 ml' });
  await expect(mais).toBeEnabled();
  await rolarAte(titulo, 16);

  const g = new GravadorFluxo(page, { id: 'A07', nomeCurto: 'agua', titulo: 'Água', superficie: 'aluno', api });
  await g.quadro({
    passo: 'tela',
    descricao: 'Água de hoje no topo da Dieta: 1,50 L de 3,20 L, a barra, os registros do dia e os dias anteriores com registro',
    foco: [titulo, mais],
    toque: mais,
  });
  await mais.click();
  await expect(page.getByText('1,75 L de 3,20 L')).toBeVisible();
  await esperarEnvio(page);
  await expect(mais).toBeEnabled();
  await g.quadro({
    passo: 'depois-de-registrar',
    descricao: 'Mais um copo de 250 ml: 1,75 L e a barra avança',
    foco: [titulo, mais],
  });
  await g.finalizar();
});

test('A08 — Peso', async ({ page }) => {
  const e = novoEstadoDoLucas();
  const api = await abrirComoLucas(page, e, '/aluno/historico');
  const titulo = page.getByRole('heading', { name: 'Peso', exact: true });
  await expect(titulo).toBeVisible();
  const maisRecente = page.getByText('Mais recente', { exact: true });
  await expect(maisRecente).toBeVisible();
  const abaGrafico = page.getByRole('tab', { name: 'Gráfico', exact: true });
  await rolarAte(titulo, 16);

  const g = new GravadorFluxo(page, { id: 'A08', nomeCurto: 'peso', titulo: 'Peso', superficie: 'aluno', api });
  await g.quadro({
    passo: 'resumo-e-tabela',
    descricao: 'Peso no Histórico: 82,1 kg, +0,4 kg desde 16/11 na cor da meta, "No caminho da meta" e a tabela Data, Peso e vs. anterior',
    foco: [titulo, maisRecente],
    toque: abaGrafico,
  });
  await abaGrafico.click();
  await expect(abaGrafico).toHaveAttribute('aria-selected', 'true');
  const grafico = page.getByLabel(/^Gráfico de peso com/);
  await expect(grafico).toBeVisible();
  await page.waitForTimeout(300);
  await g.quadro({
    passo: 'grafico',
    descricao: 'Aba Gráfico: a linha do peso de 12/10 a 23/11, de 79,4 kg a 82,1 kg',
    foco: [abaGrafico, grafico],
  });
  await g.finalizar();
});

test('A09 — Avaliação física', async ({ page }) => {
  const e = novoEstadoDoLucas();
  const api = await abrirComoLucas(page, e, '/aluno/historico');
  const titulo = page.getByRole('heading', { name: 'Avaliação física', exact: true });
  await expect(titulo).toBeAttached();
  const comparar = page.getByRole('button', { name: 'Comparar', exact: true });
  await expect(comparar).toBeAttached();
  await rolarAte(titulo, 16);
  await expect(comparar).toBeVisible();

  const g = new GravadorFluxo(page, { id: 'A09', nomeCurto: 'avaliacao-fisica', titulo: 'Avaliação física', superficie: 'aluno', api });
  await g.quadro({
    passo: 'resumo-em-tabela',
    descricao: 'Avaliação física no Histórico: Braço direito e esquerdo juntos, resumo em tabela (Última, Desde a anterior, Desde a primeira)',
    foco: [titulo, page.getByText('Desde a primeira', { exact: true }), page.getByText('Esquerdo', { exact: true }).first()],
    toque: DEDO_ROLANDO,
  });

  await rolarAte(comparar, 16);
  const grafico = page.getByLabel(/^Gráfico de Braço direito/);
  const legenda = page.getByText('Braço esquerdo', { exact: true }).last();
  await expect(grafico).toBeVisible();
  await g.quadro({
    passo: 'grafico-com-legenda',
    descricao: 'Rolou até o gráfico: a legenda no topo (direito contínuo, esquerdo com marcador quadrado), as duas linhas e as datas embaixo',
    foco: [legenda, grafico],
    toque: comparar,
  });

  await comparar.click();
  const folha = page.getByRole('dialog', { name: /Comparar avaliações/ });
  await expect(folha).toBeVisible();
  await page.waitForTimeout(400);
  await g.quadro({
    passo: 'comparar-aberto',
    descricao: 'Comparar avaliações aberto: duas datas lado a lado, medida por medida, com a diferença',
    foco: folha,
  });
  await g.finalizar();
});

test('A11 — Atualização', async ({ page }) => {
  const e = novoEstadoDoLucas();
  await prepararPaginaParaVideo(page);
  const api = await prepararAlunoAurora(page, { aluno: 'lucas', rotasExtras: rotasDoLucas(e, rotasDaAtualizacao(e)) });
  await page.goto('/aluno/atualizacao');
  const peso = page.getByRole('textbox', { name: /^Peso em jejum/ });
  await expect(peso).toBeVisible();
  const instrucoes = page.getByText('Instruções', { exact: true });

  const g = new GravadorFluxo(page, { id: 'A11', nomeCurto: 'atualizacao', titulo: 'Atualização', superficie: 'aluno', api });
  await g.quadro({
    passo: 'questionario',
    descricao: 'Atualização de 30/11 aberta: instruções do treinador e as perguntas, começando pelo peso em jejum',
    foco: [instrucoes, peso],
    toque: peso,
  });

  await peso.fill('82,4');
  await g.quadro({
    passo: 'digitando-o-peso',
    descricao: 'Lucas digita o peso em jejum: 82,4 kg',
    foco: peso,
    digitado: '82,4',
  });

  await page.getByRole('radiogroup', { name: /^Qualidade do sono/ }).getByRole('radio', { name: /^8 de 10/ }).click();
  await page.getByRole('radiogroup', { name: /^Energia nos treinos/ }).getByRole('radio', { name: /^9 de 10/ }).click();
  await page.getByRole('radio', { name: 'Quase toda', exact: true }).click();
  const relato = page.getByRole('textbox', { name: /^Algo que o treinador precisa saber/ });
  await relato.fill('Semana boa. A carga do supino subiu e o sono melhorou depois que adiantei o jantar.');
  const enviar = page.getByRole('button', { name: 'Enviar atualização', exact: true });
  // O rótulo do sono no alto (nada cortado no topo) e o Enviar inteiro dentro da área que rola (ela acaba acima da barra de
  // abas, que o toBeInViewport não enxerga). Cabe com poucos px de folga: margem pequena no topo.
  const sono = page.getByText(/^Qualidade do sono/);
  await rolarAte(sono, 4);
  const sobra = await enviar.evaluate((el) => {
    let pai = el.parentElement;
    while (pai && !(/(auto|scroll)/.test(getComputedStyle(pai).overflowY) && pai.scrollHeight > pai.clientHeight)) pai = pai.parentElement;
    return (pai ?? document.body).getBoundingClientRect().bottom - el.getBoundingClientRect().bottom;
  });
  expect(sobra).toBeGreaterThanOrEqual(0);
  await g.quadro({
    passo: 'respondendo',
    descricao: 'Respostas preenchidas: sono 8, energia 9, dieta "Quase toda" e o recado ao treinador, pronto para enviar',
    foco: [sono, relato, enviar],
    toque: enviar,
  });

  await enviar.click();
  const enviada = page.getByText('Atualização enviada', { exact: true });
  await expect(enviada).toBeVisible();
  await expect(page.getByText('Aguardando o treinador.')).toBeVisible();
  await page.waitForTimeout(300);
  await g.quadro({
    passo: 'enviado',
    descricao: 'Atualização enviada: aguardando o treinador',
    foco: [enviada, page.getByRole('button', { name: 'Voltar ao início' })],
  });
  await g.finalizar();
  expect(e.pesos.valor.at(-1)).toMatchObject({ data: HOJE_DATA, pesoKg: 82.4 });
});

test('A13 — Perfil e conta', async ({ page }) => {
  const e = novoEstadoDoLucas();
  const api = await abrirComoLucas(page, e, '/aluno/conta');
  const meusDados = page.getByRole('button', { name: /^Meus dados/ });
  await expect(meusDados).toBeVisible();
  const foto = page.getByRole('button', { name: 'Trocar foto' });
  const naComunidade = page.getByRole('button', { name: /^Perfil na comunidade/ });

  const g = new GravadorFluxo(page, { id: 'A13', nomeCurto: 'perfil-e-conta', titulo: 'Perfil e conta', superficie: 'aluno', api });
  await g.quadro({
    passo: 'perfil',
    descricao: 'Conta do Lucas: o perfil com a inicial no lugar da foto, nome, e-mail e as linhas "Meus dados" e "Perfil na comunidade"',
    foco: [foto, meusDados, naComunidade],
    toque: DEDO_ROLANDO,
  });

  const trocarSenha = page.getByRole('button', { name: /^Trocar senha/ });
  await rolarAte(trocarSenha, 96);
  const excluir = page.getByText('Excluir minha conta').first();
  await expect(excluir).toBeInViewport();
  await g.quadro({
    passo: 'conta',
    descricao: 'Rolou até o fim: o cartão Conta (Trocar senha e Sair) e, sozinho embaixo, "Excluir minha conta"',
    foco: [trocarSenha, excluir],
  });
  await g.finalizar();
});
