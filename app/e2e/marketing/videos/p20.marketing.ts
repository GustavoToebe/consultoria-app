import { expect, type Locator, type Page, test } from '@playwright/test';

import type { ConsultoriaResponse } from '../../../src/api/tipos';
import { json } from '../../api-falsa';
import { CONTEUDO_TREINO } from '../fatia-01-treino-dieta';
import { MARCA_AURORA, prepararTreinadoraAurora } from '../seed-base-aurora';
import { validarTextoMarketing } from '../verificador-marketing';
import { estado } from './estado';
import { GravadorFluxo, prepararPaginaParaVideo } from './gravador-fluxo';
import { abrirEditorDoLucas, ROTA_EDITOR } from './treino-apoio';
import { paginasDoPdfEmPng } from './treino-pdf';

/**
 * P20 · Documentos (PDF): Configurações › Consultoria › Documentos (PDF), Consultoria Aurora, painel 1920×1080 @2, escuro.
 * Quadros da tela (sem rolar): a galeria com o Clássico em uso; cada um dos outros cinco modelos escolhido (a 1920 o toque no
 * cartão abre o editor, então 02 a 06 são o editor com o "Modelo" aberto e a escolha feita nas miniaturas, só rascunho);
 * "Personalizar" aberto em "Cores"; um quadro por opção alterada (acumulando, sobre o Esportivo, sem salvar). Depois, a 1ª
 * página dos PDFs (A4 794×1123 @2): o "PDF de exemplo" de cada modelo, o de exemplo do Esportivo já personalizado e o treino do
 * Lucas em Clássico, Marcante e Elegante. API simulada com memória (o PUT muda o GET seguinte); nada sai da máquina.
 */
test.use({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
  contextOptions: { reducedMotion: 'reduce' },
});

const MODELOS = [
  { id: 'CLASSICO', nome: 'Clássico', slug: 'classico' },
  { id: 'MINIMALISTA', nome: 'Minimalista', slug: 'minimalista' },
  { id: 'MARCANTE', nome: 'Marcante', slug: 'marcante' },
  { id: 'COMPACTO', nome: 'Compacto', slug: 'compacto' },
  { id: 'ELEGANTE', nome: 'Elegante', slug: 'elegante' },
  { id: 'ESPORTIVO', nome: 'Esportivo', slug: 'esportivo' },
] as const;

/** Opções do Esportivo acumuladas nos quadros 08 em diante (a mesma configuração do PDF personalizado). */
const OPCOES_PERSONALIZADAS = {
  cores: { destaque: 'AZUL' },
  texto: { fonte: 'SERIFADA', tamanho: 'G' },
  cabecalho: { estilo: 'LINHA', logo: 'CENTRO', tamanhoLogo: 'P', mostrarNome: false },
  tabelas: { estilo: 'CARTOES', densidade: 'ESPACOSA' },
} as const;

function novaConsultoria() {
  return estado<ConsultoriaResponse>({
    marca: { ...MARCA_AURORA, temaPdf: 'CLASSICO', opcoesPdf: null },
    versao: 4,
    diasAtualizacaoPadrao: 14,
    metaDoPeso: 'REDUZIR',
    whatsapp: '(11) 90000-0000',
    emailRemetenteNome: 'Consultoria Aurora',
    emailResponderPara: 'contato@exemplo.com',
  });
}

type EstadoConsultoria = ReturnType<typeof novaConsultoria>;

/** `GET /consultoria` com memória e o `PUT /consultoria/documentos-pdf` que grava modelo e opções (o que a API faz). */
function rotasDaConsultoria(consultoria: EstadoConsultoria) {
  return {
    'GET /consultoria': (_p: unknown, route: Parameters<typeof json>[0]) => json(route, consultoria.valor),
    'PUT /consultoria/documentos-pdf': (p: { corpo: unknown }, route: Parameters<typeof json>[0]) => {
      const c = p.corpo as { modelo: string; opcoes: ConsultoriaResponse['marca']['opcoesPdf'] };
      consultoria.valor = { ...consultoria.valor, versao: consultoria.valor.versao + 1, marca: { ...consultoria.valor.marca, temaPdf: c.modelo, opcoesPdf: c.opcoes } };
      return json(route, consultoria.valor);
    },
  };
}

function gravar(consultoria: EstadoConsultoria, modelo: string, opcoes: ConsultoriaResponse['marca']['opcoesPdf'] = null) {
  consultoria.valor = { ...consultoria.valor, marca: { ...consultoria.valor.marca, temaPdf: modelo, opcoesPdf: opcoes } };
}

/** Texto do documento de impressão pronto: espera o bloco e as imagens (a logo), confere o texto e imprime pelo Chromium. */
async function pdfDaImpressao(page: Page, tela: string): Promise<Buffer> {
  const impressao = page.locator('#treinos-impressao .doc');
  await impressao.waitFor({ state: 'attached', timeout: 15_000 });
  await page.waitForFunction(() => Array.from(document.querySelectorAll<HTMLImageElement>('#treinos-impressao img')).every((i) => i.complete && i.naturalWidth > 0));
  validarTextoMarketing(await impressao.evaluate((el) => (el as HTMLElement).textContent ?? ''), {
    arquivo: `P20/${tela}`,
    ordem: '-',
    tela,
    rota: page.url(),
    estado: 'Texto do documento de impressão',
  });
  return page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
}

/** Galeria no modelo gravado: espera a logo nas miniaturas (o PDF a leva só depois que ela carregou) e baixa o PDF de exemplo. */
async function pdfDeExemplo(page: Page, nome: string): Promise<Buffer> {
  await page.goto('/treinador/documentos');
  await expect(page.getByText(nome, { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId('previa-pdf').first().locator('img')).toBeVisible();
  await page.waitForFunction(() => Array.from(document.querySelectorAll<HTMLImageElement>('[data-testid="previa-pdf"] img')).every((i) => i.complete && i.naturalWidth > 0));
  await page.getByRole('button', { name: 'Baixar PDF de exemplo', exact: true }).click();
  return pdfDaImpressao(page, `PDF de exemplo ${nome}`);
}

async function pdfDoTreinoDoLucas(page: Page): Promise<Buffer> {
  await page.goto(ROTA_EDITOR);
  const botaoPdf = page.getByRole('button', { name: /^PDF/ });
  await expect(botaoPdf).toBeVisible();
  await botaoPdf.click();
  return pdfDaImpressao(page, 'PDF do treino do Lucas');
}

const primeiraPagina = (pdf: Buffer) => paginasDoPdfEmPng(pdf, 1588, 2246)[0];

test('P20 — Documentos (PDF)', async ({ page, browser }) => {
  test.setTimeout(600_000);
  const consultoria = novaConsultoria();
  await prepararPaginaParaVideo(page);
  const api = await prepararTreinadoraAurora(page, { menuRecolhido: false, larguraConteudo: 'AUTOMATICA', rotasExtras: rotasDaConsultoria(consultoria) });

  // Configurações › Consultoria › Documentos (PDF)
  await page.goto('/treinador/configuracoes/documentos-pdf');
  expect(await page.evaluate(() => ({ l: window.innerWidth, a: window.innerHeight, e: window.devicePixelRatio }))).toEqual({ l: 1920, a: 1080, e: 2 });
  const cartao = (nome: string) => page.getByRole('button', { name: new RegExp(`^Usar o modelo ${nome}[,.]`) });
  const lista = page.getByRole('list', { name: 'Modelos dos PDFs' });
  await expect(page.getByRole('heading', { level: 1, name: 'Documentos (PDF)' })).toBeVisible();
  await expect(cartao('Clássico')).toHaveAccessibleName(/em uso/);
  await expect(page.getByTestId('previa-pdf')).toHaveCount(6);
  await page.waitForFunction(() => Array.from(document.querySelectorAll<HTMLImageElement>('[data-testid="previa-pdf"] img')).every((i) => i.complete && i.naturalWidth > 0));

  const g = new GravadorFluxo(page, { id: 'P20', nomeCurto: 'documentos-pdf', titulo: 'Documentos (PDF)', superficie: 'painel', api });
  await g.quadro({
    passo: 'galeria-classico-em-uso',
    descricao: 'Configurações › Consultoria › Documentos (PDF): os seis modelos, com o Clássico "Em uso" (miniaturas com a marca da Consultoria Aurora)',
    foco: lista,
    toque: cartao('Minimalista'),
  });

  // A 1920 escolher abre o editor (`?modelo=`), com o modelo só como rascunho: nada grava antes do "Salvar".
  await cartao('Minimalista').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Personalizar documentos' })).toBeVisible();
  const modelos = page.getByRole('radiogroup', { name: 'Modelo', exact: true });
  const modelo = (nome: string) => modelos.getByRole('radio', { name: new RegExp(`^${nome}\\.`) });
  const previaDoTreino = page.getByRole('region', { name: 'Prévia do treino' });
  const papel = page.getByTestId('previa-pdf');
  const prontas = async () => {
    await expect(papel.first()).toContainText('Aluno de Exemplo');
    await page.waitForFunction(() => Array.from(document.querySelectorAll<HTMLImageElement>('[data-testid="previa-pdf"] img')).every((i) => i.complete && i.naturalWidth > 0));
  };
  await prontas();
  await expect(modelo('Minimalista')).toHaveAttribute('aria-checked', 'true');

  const outros = ['Marcante', 'Compacto', 'Elegante', 'Esportivo'] as const;
  const descricoes: Record<string, string> = {
    Minimalista: 'Fundo limpo, divisórias finas e cabeçalhos de tabela leves',
    Marcante: 'Topo destacado na cor da marca e blocos em cartões',
    Compacto: 'Texto e logo menores e tabelas apertadas',
    Elegante: 'Letra serifada, logo centralizada e tabelas espaçosas',
    Esportivo: 'Letra condensada, topo em cartão, logo grande e tabelas listradas',
  };
  const grupo = (nome: string) => page.getByRole('button', { name: new RegExp(`^${nome}, (aberto|recolhido)$`) });
  await g.quadro({
    passo: 'modelo-minimalista',
    descricao: `Minimalista escolhido (a 1920 o toque no cartão abre o editor com o modelo em rascunho): ${descricoes.Minimalista}. A prévia do treino já sai no modelo`,
    foco: [modelos, previaDoTreino],
    toque: modelo('Marcante'),
  });
  for (const [i, nome] of outros.entries()) {
    await modelo(nome).click();
    await expect(modelo(nome)).toHaveAttribute('aria-checked', 'true');
    await prontas();
    await g.quadro({
      passo: `modelo-${nome.toLowerCase()}`,
      descricao: `${nome} escolhido nas miniaturas do "Modelo": ${descricoes[nome]}. O aviso "Modelo trocado para ${nome}." traz o "Desfazer"; a prévia muda na hora`,
      foco: [modelos, previaDoTreino],
      toque: i < outros.length - 1 ? modelo(outros[i + 1]) : grupo('Cores'),
    });
  }

  // "Personalizar este modelo": o painel de opções (Cores, Texto, Cabeçalho, Tabelas) sobre o Esportivo.
  await expect(page.getByText(/^Modelo trocado para/)).toBeHidden({ timeout: 20_000 });
  await grupo('Cores').click();
  const destaque = page.getByRole('radio', { name: /^Azul/ });
  await expect(destaque).toBeVisible();
  const painel = page.getByTestId('painel-de-opcoes');
  await g.quadro({
    passo: 'personalizar-cores-aberto',
    descricao: 'Personalizar este modelo aberto sobre o Esportivo: o grupo "Cores" com a cor principal (a da marca, só leitura) e a paleta "Cor de destaque"',
    foco: [painel],
    toque: destaque,
  });

  const radio = (grupoNome: string, rotulo: string) => page.getByRole('radiogroup', { name: grupoNome, exact: true }).getByRole('radio', { name: rotulo, exact: true });
  const escolha = async (alvo: Locator) => {
    await alvo.click();
    await expect(alvo).toHaveAttribute('aria-checked', 'true');
    await prontas();
  };
  const linha = (grupoNome: string) => page.getByRole('radiogroup', { name: grupoNome, exact: true });

  await escolha(destaque);
  await g.quadro({
    passo: 'cor-de-destaque-azul',
    descricao: 'Cor de destaque "Azul": faixas, linhas e cabeçalhos de tabela da prévia passam do turquesa da marca para o azul',
    foco: [destaque, previaDoTreino],
    toque: grupo('Cores'),
  });

  // A paleta ocupa a coluna toda (uma opção por linha): os outros grupos só ficam à vista com "Cores" recolhido.
  await grupo('Cores').click();
  await expect(grupo('Cores')).toHaveAccessibleName('Cores, recolhido');
  await g.quadro({
    passo: 'grupos-recolhidos',
    descricao: 'Grupo "Cores" recolhido: os cinco grupos do painel (Modelo, Cores, Texto, Cabeçalho, Tabelas) com o resumo de cada um; o de Cores já diz "Destaque: Azul"',
    foco: [painel],
    toque: grupo('Texto'),
  });

  await grupo('Texto').click();
  await expect(radio('Fonte', 'Serifada')).toBeVisible();
  await g.quadro({
    passo: 'personalizar-texto-aberto',
    descricao: 'Grupo "Texto" aberto: "Fonte" (Sem serifa, Serifada, Condensada) e "Tamanho do texto"; o Esportivo usa a fonte Condensada',
    foco: [painel],
    toque: radio('Fonte', 'Serifada'),
  });

  await escolha(radio('Fonte', 'Serifada'));
  await g.quadro({
    passo: 'fonte-serifada',
    descricao: 'Fonte "Serifada": o texto da prévia troca a letra condensada pela serifada',
    foco: [linha('Fonte'), previaDoTreino],
    toque: radio('Tamanho do texto', 'Grande'),
  });

  await escolha(radio('Tamanho do texto', 'Grande'));
  await g.quadro({
    passo: 'tamanho-do-texto-grande',
    descricao: 'Tamanho do texto "Grande": a letra da prévia cresce',
    foco: [linha('Tamanho do texto'), previaDoTreino],
    toque: grupo('Cabeçalho'),
  });

  await grupo('Cabeçalho').click();
  await expect(radio('Estilo do cabeçalho', 'Linha fina')).toBeVisible();
  await g.quadro({
    passo: 'personalizar-cabecalho-aberto',
    descricao: 'Grupo "Cabeçalho" aberto: "Estilo do cabeçalho", "Posição da logo", "Tamanho da logo" e o interruptor "Nome da consultoria"',
    foco: [painel],
    toque: radio('Estilo do cabeçalho', 'Linha fina'),
  });

  await escolha(radio('Estilo do cabeçalho', 'Linha fina'));
  await g.quadro({
    passo: 'estilo-do-cabecalho-linha-fina',
    descricao: 'Estilo do cabeçalho "Linha fina": o topo em cartão cheio vira logo e nome com um fio embaixo',
    foco: [linha('Estilo do cabeçalho'), previaDoTreino],
    toque: radio('Posição da logo', 'Centralizada'),
  });

  await escolha(radio('Posição da logo', 'Centralizada'));
  await g.quadro({
    passo: 'posicao-da-logo-centralizada',
    descricao: 'Posição da logo "Centralizada": a logo e o nome vão para o centro do topo',
    foco: [linha('Posição da logo'), previaDoTreino],
    toque: radio('Tamanho da logo', 'Pequena'),
  });

  await escolha(radio('Tamanho da logo', 'Pequena'));
  const nomeDaConsultoria = page.getByRole('switch', { name: 'Nome da consultoria' });
  await g.quadro({
    passo: 'tamanho-da-logo-pequena',
    descricao: 'Tamanho da logo "Pequena" (o Esportivo usa Grande): a logo encolhe na prévia',
    foco: [linha('Tamanho da logo'), previaDoTreino],
    toque: nomeDaConsultoria,
  });

  await expect(nomeDaConsultoria).toHaveAttribute('aria-checked', 'true');
  await nomeDaConsultoria.click();
  await expect(nomeDaConsultoria).toHaveAttribute('aria-checked', 'false');
  await prontas();
  await g.quadro({
    passo: 'nome-da-consultoria-desligado',
    descricao: 'Interruptor "Nome da consultoria" desligado: com a logo no topo, o nome some ao lado dela na prévia',
    foco: [nomeDaConsultoria, previaDoTreino],
    toque: grupo('Tabelas'),
  });

  await grupo('Tabelas').click();
  await expect(radio('Estilo das tabelas', 'Cartões')).toBeVisible();
  await g.quadro({
    passo: 'personalizar-tabelas-aberto',
    descricao: 'Grupo "Tabelas" aberto: "Estilo das tabelas" (Linhas, Listrada, Cartões) e "Densidade"; o Esportivo usa tabelas listradas',
    foco: [painel],
    toque: radio('Estilo das tabelas', 'Cartões'),
  });

  await escolha(radio('Estilo das tabelas', 'Cartões'));
  await g.quadro({
    passo: 'estilo-das-tabelas-cartoes',
    descricao: 'Estilo das tabelas "Cartões": cada tabela da prévia vira um cartão de borda suave no lugar das listras',
    foco: [linha('Estilo das tabelas'), previaDoTreino],
    toque: radio('Densidade', 'Espaçosa'),
  });

  await escolha(radio('Densidade', 'Espaçosa'));
  await g.quadro({
    passo: 'densidade-espacosa',
    descricao: 'Densidade "Espaçosa": o espaço entre as linhas das tabelas da prévia aumenta. Fim das opções; o "Salvar" gravaria tudo (não tocado aqui)',
    foco: [linha('Densidade'), previaDoTreino],
  });

  // Os PDFs: outra janela, outra sessão, com o modelo gravado trocado direto na API simulada (o que o "Salvar" faria).
  const contexto = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
    colorScheme: 'dark',
    reducedMotion: 'reduce',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    baseURL: page.url().replace(/\/treinador.*$/, ''),
  });
  const exemplos: { nome: string; slug: string; png: Buffer }[] = [];
  const treinos: { nome: string; slug: string; png: Buffer }[] = [];
  try {
    const sessao = await contexto.newPage();
    await sessao.addInitScript(() => {
      window.print = () => undefined;
    });
    const { api: apiDaSessao } = await abrirEditorDoLucas(sessao, CONTEUDO_TREINO, rotasDaConsultoria(consultoria));
    for (const m of MODELOS) {
      gravar(consultoria, m.id);
      exemplos.push({ nome: m.nome, slug: m.slug, png: primeiraPagina(await pdfDeExemplo(sessao, m.nome)) });
    }
    gravar(consultoria, 'ESPORTIVO', OPCOES_PERSONALIZADAS as unknown as ConsultoriaResponse['marca']['opcoesPdf']);
    exemplos.push({ nome: 'Esportivo personalizado', slug: 'esportivo-personalizado', png: primeiraPagina(await pdfDeExemplo(sessao, 'Esportivo')) });
    for (const m of [MODELOS[0], MODELOS[2], MODELOS[4]]) {
      gravar(consultoria, m.id);
      treinos.push({ nome: m.nome, slug: m.slug, png: primeiraPagina(await pdfDoTreinoDoLucas(sessao)) });
    }
    expect(apiDaSessao.naoTratadas).toEqual([]);
    expect(apiDaSessao.errosDaPagina).toEqual([]);
  } finally {
    await contexto.close();
  }

  const contextoPdf = await browser.newContext({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2, colorScheme: 'dark', reducedMotion: 'reduce' });
  try {
    const folha = await contextoPdf.newPage();
    await prepararPaginaParaVideo(folha);
    const mostrar = async (png: Buffer, passo: string, descricao: string) => {
      await folha.setContent(
        `<!doctype html><html><body style="margin:0;background:#fff;overflow:hidden"><img alt="${descricao}" src="data:image/png;base64,${png.toString('base64')}" style="display:block;width:794px;height:1123px"></body></html>`,
      );
      await g.quadro({ page: folha, passo, descricao, foco: folha.locator('img') });
    };
    for (const e of exemplos) {
      const personalizado = e.slug.endsWith('personalizado');
      await mostrar(
        e.png,
        `pdf-exemplo-${e.slug}`,
        personalizado
          ? 'PDF de exemplo, 1ª página, no Esportivo com as personalizações dos quadros anteriores (Azul, Serifada, Grande, Linha fina, Centralizada, logo Pequena, sem o nome, Cartões, Espaçosa)'
          : `PDF de exemplo do modelo ${e.nome} (botão "Baixar PDF de exemplo"), 1ª página (A4)`,
      );
    }
    for (const t of treinos) {
      await mostrar(t.png, `pdf-treino-lucas-${t.slug}`, `PDF do treino do Lucas Almeida no modelo ${t.nome}, 1ª página (A4)`);
    }
  } finally {
    await contextoPdf.close();
  }
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
  await g.finalizar();
});
