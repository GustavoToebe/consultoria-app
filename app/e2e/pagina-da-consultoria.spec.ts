import { expect, test, type Page } from '@playwright/test';

import type {
  AlunoAutorizado, AvaliacaoDoAluno, AvaliacoesDaEquipe, CartaoDaConsultoria, ConsultoriasResposta, PaginaDaConsultoria, PaginaDaEquipe, ResultadoDaEquipe,
} from '../src/api/paginaDaConsultoria';
import type { CartaoDoProfissional } from '../src/api/profissionais';
import type { FotoDaLinha } from '../src/api/tipos';
import { sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { pngDeCor } from './imagens-falsas';
import { turnstileQueAprova } from './otp-falso';

/**
 * Vitrines públicas (`docs/planos/pagina-da-consultoria.md`): a aba Consultorias e a página, a avaliação e as fotos do aluno, e a edição
 * pela equipe. Capturas em `E2E_CAPTURAS` (fora do repositório). Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAPTURAS = process.env.E2E_CAPTURAS;
async function capturar(page: Page, nome: string) {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/vit-${nome}.png`, fullPage: true });
}
/** As telas rolam por dentro: só uma janela alta mostra tudo numa imagem. */
async function capturarInteira(page: Page, nome: string, altura: number) {
  const antes = page.viewportSize()!;
  if (!CAPTURAS) return;
  await page.setViewportSize({ width: antes.width, height: altura });
  await capturar(page, nome);
  await page.setViewportSize(antes);
}
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const imagem = (cor: [number, number, number]): RespostasApi[string] =>
  (_, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(400, cor) });

const CODIGO = 'consultoriaFicticia_01';
const MARCA = { nome: 'Equipe Aurora', corPrimaria: '#1D4ED8', fonteTitulo: 'PADRAO', temaPadrao: 'CLARO', logoUrl: null } as const;
const CARTAO: CartaoDaConsultoria = {
  codigo: CODIGO, marca: MARCA, atendeOnline: true, atendePresencial: true, cidade: 'São Fictício', uf: 'PR', especialidades: 'Musculação, Corrida',
  nota: { media: 4.85, total: 23 }, alunos: 120, temCapa: true, capaAtualizadaEm: '2026-12-20T12:00:00Z',
};
const lista = (consultorias: CartaoDaConsultoria[]): ConsultoriasResposta => ({ consultorias, total: consultorias.length, pagina: 0, tamanho: 24 });
const texto = (n: number) => ({ nota: n % 2 ? 5 : 4, texto: `Texto fictício ${n} sobre o acompanhamento.`, nome: n === 1 ? 'Ana F.' : 'Aluno', iniciais: n === 1 ? 'A. F.' : '', mesesDeAluno: n === 1 ? 14 : null });
const PAGINA: PaginaDaConsultoria = {
  codigo: CODIGO, marca: MARCA, apresentacao: 'Consultoria fictícia de treino e dieta, com acompanhamento de perto.', especialidades: 'Musculação, Corrida',
  atendeOnline: true, atendePresencial: true, cidade: 'São Fictício', uf: 'PR', atendeDesde: 2019, alunos: 120, precoMensalCentavos: 20000,
  instagram: 'https://www.instagram.com/perfil.ficticio', temWhatsapp: true, temCapa: true, capaAtualizadaEm: '2026-12-20T12:00:00Z',
  secoes: ['AVALIACOES', 'RESULTADOS', 'EQUIPE'], notas: { media: 4.85, total: 23, porNota: [20, 2, 1, 0, 0] },
  avaliacoes: [1, 2, 3, 4, 5, 6].map(texto), totalDeTextos: 7,
  resultados: [{ id: 'e0000000-0000-4000-8000-000000000001', intervaloDias: 92 }, { id: 'e0000000-0000-4000-8000-000000000002', intervaloDias: 45 }],
  equipe: [
    { codigo: 'perfilFicticio_0001', nome: 'Profissional Fictício Aurora', especialidades: 'Musculação', registroConferidoEm: '2026-12-01', temFoto: true, fotoAtualizadaEm: null,
      atendimentos: [{ codigo: 'reservaFicticia_0001', nome: 'Avaliação', duracaoMinutos: 60 }] },
    { codigo: 'perfilFicticio_0002', nome: 'Profissional Fictícia Boreal', especialidades: null, registroConferidoEm: null, temFoto: false, fotoAtualizadaEm: null, atendimentos: [] },
  ],
  textoConsentimento: 'Autorizo enviar meu nome e WhatsApp à consultoria Equipe Aurora para ela entrar em contato comigo.',
};

const PROFISSIONAL: CartaoDoProfissional = {
  codigo: 'perfilFicticio_0001', nome: 'Profissional Fictício Aurora', especialidades: 'Musculação', atendeOnline: true, atendePresencial: false, cidade: null, uf: null,
  precoMensalCentavos: null, registroConferidoEm: null, temFoto: false, fotoAtualizadaEm: null, consultoria: 'Equipe Aurora',
};

async function abrirPublico(page: Page, caminho: string, { largura = 1280, escuro = false, extra = {} }: { largura?: number; escuro?: boolean; extra?: RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  if (escuro) await page.emulateMedia({ colorScheme: 'dark' });
  const api = await simularApi(page, {
    'GET /publico/profissionais': { corpo: { profissionais: [PROFISSIONAL], total: 1, pagina: 0, tamanho: 24 } },
    'GET /publico/lojas': { corpo: { lojas: [], total: 0, pagina: 0, tamanho: 30 } },
    'GET /publico/consultorias': { corpo: lista([CARTAO, { ...CARTAO, codigo: 'consultoriaFicticia_02', marca: { ...MARCA, nome: 'Consultoria Fictícia de Nome Muito Comprido e Sem Nada' }, nota: null, alunos: null, especialidades: null, temCapa: false, atendePresencial: false, cidade: null, uf: null }]) },
    'GET /publico/consultorias/{codigo}': { corpo: PAGINA },
    'GET /publico/consultorias/{codigo}/capa': imagem([120, 140, 170]),
    'GET /publico/consultorias/{codigo}/resultados/{id}': imagem([150, 130, 120]),
    'GET /publico/consultorias/{codigo}/avaliacoes': { corpo: { avaliacoes: [1, 2, 3, 4, 5, 6, 7].map(texto), total: 7, pagina: 0, tamanho: 20 } },
    'GET /publico/profissionais/{codigo}/foto': imagem([90, 110, 140]),
    'POST /publico/consultorias/{codigo}/interesse': { status: 202, corpo: { mensagem: 'Recebemos seu contato. A equipe vai falar com você pelo WhatsApp.', whatsapp: '(45) 98888-7777' } },
    ...extra,
  });
  await page.goto(caminho);
  return api;
}

for (const largura of [390, 1280]) {
  for (const escuro of [false, true]) {
    const tema = escuro ? 'escuro' : 'claro';
    test(`pública: aba Consultorias, página e contato só depois do consentimento (${largura}px, ${tema})`, async ({ page }) => {
      const { pedidos, naoTratadas, errosDaPagina } = await abrirPublico(page, '/profissionais', { largura, escuro });
      await page.getByRole('tab', { name: 'Consultorias' }).click();
      await expect(page).toHaveURL(/aba=consultorias/);
      const cartao = page.getByRole('link', { name: /^Ver página de Equipe Aurora\. Nota 4,[89] de 5, 23 avaliações/ });
      await expect(cartao).toBeVisible();
      await expect(page.getByText('120+ alunos')).toBeVisible();
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `publica-lista-${tema}-${largura}`);
      await cartao.click();
      await expect(page).toHaveURL(new RegExp(`/consultorias/${CODIGO}$`));
      await expect(page.getByRole('heading', { level: 1, name: 'Equipe Aurora' })).toBeVisible();
      await expect.poll(() => page.title()).toBe('Consultoria · Equipe Aurora');
      // A ordem é a da consultoria.
      await expect(page.getByRole('heading', { level: 2 }).filter({ hasText: /^(Avaliações|Antes e depois|Equipe)$/ })).toHaveText(['Avaliações', 'Antes e depois', 'Equipe']);
      await expect(page.getByRole('img', { name: 'Antes e depois, 3 meses entre as fotos' })).toBeVisible();
      await expect(page.getByText('Aluno há 1 ano e 2 meses')).toBeVisible();
      await capturarInteira(page, `publica-pagina-${tema}-${largura}`, largura < 1024 ? 3400 : 1900);
      await page.getByRole('button', { name: 'Ver mais avaliações' }).click();
      await expect(page.getByText('Texto fictício 7 sobre o acompanhamento.')).toBeVisible();
      await expect(page.getByText('98888')).toHaveCount(0);
      expect(JSON.stringify(PAGINA)).not.toContain('98888');

      await page.getByRole('button', { name: 'Quero conversar' }).click();
      const folha = page.getByRole('dialog');
      await folha.getByRole('textbox', { name: 'Seu nome' }).fill('Pessoa Fictícia');
      await folha.getByRole('textbox', { name: 'Seu WhatsApp' }).fill('45977776666');
      await folha.getByRole('button', { name: 'Enviar meu contato' }).click();
      await expect(page.getByText('Marque a autorização para enviar.')).toBeVisible();
      expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/publico/'))).toEqual([]);
      await folha.getByRole('checkbox', { name: PAGINA.textoConsentimento }).click();
      await folha.getByRole('button', { name: 'Enviar meu contato' }).click();
      await expect(page.getByRole('link', { name: 'Abrir WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/5545988887777/);
      expect(pedidos.filter((p) => p.caminho === `/publico/consultorias/${CODIGO}/interesse`)).toHaveLength(1);
      expect(await semRolagemLateral(page)).toBe(true);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('pública: ninguém na busca, erro com nova tentativa e página fora do ar', async ({ page }) => {
  let falhar = true;
  await abrirPublico(page, '/profissionais?aba=consultorias', {
    largura: 390, extra: {
      'GET /publico/profissionais': { corpo: { profissionais: [], total: 0, pagina: 0, tamanho: 24 } },
      'GET /publico/consultorias': (_, route) => (falhar ? json(route, erroApi(500, 'Falha fictícia.', 'ERRO_INTERNO').corpo, 500) : json(route, lista([]))),
      'GET /publico/consultorias/{codigo}': erroApi(404, 'Página não encontrada.', 'NAO_ENCONTRADO'),
    },
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Encontre uma consultoria' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  falhar = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Nenhuma consultoria por aqui ainda' })).toBeVisible();
  await capturar(page, 'publica-vazia-claro-390');
  await page.goto(`/consultorias/${CODIGO}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ver outras consultorias' })).toBeVisible();
});

for (const largura of [390, 1280]) {
  test(`pública: página só com o mínimo, nada inventado (${largura}px)`, async ({ page }) => {
    await abrirPublico(page, `/consultorias/${CODIGO}`, {
      largura, extra: { 'GET /publico/consultorias/{codigo}': { corpo: {
        ...PAGINA, apresentacao: null, especialidades: null, atendePresencial: false, cidade: null, uf: null, atendeDesde: null, alunos: null, precoMensalCentavos: null,
        instagram: null, temWhatsapp: false, temCapa: false, notas: null, avaliacoes: [], totalDeTextos: 0, resultados: [], equipe: [],
      } } },
    });
    await expect(page.getByRole('heading', { level: 1, name: 'Equipe Aurora' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^(Avaliações|Antes e depois|Equipe)$/ })).toHaveCount(0);
    // A única menção é a ação de retirar, que fica mesmo sem avaliação na página (pode haver só fotos, ou já ter saído).
    await expect(page.getByText(/alunos|avaliaç/i)).toHaveText('Retirar minha avaliação ou fotos');
    await capturar(page, `publica-minima-claro-${largura}`);
  });
}

// ---- Aluno ----

const DO_ALUNO: AvaliacaoDoAluno = {
  paginaPublicada: true, nomeCurto: 'Ana F.', iniciais: 'A. F.', avaliacao: null, podeAvaliar: true, podeAutorizarFotos: true, fotosNaPagina: false, rostoNaPagina: false, resultados: [],
};
const AUTORIZO = /^Autorizo a minha consultoria a mostrar na página pública/;

async function abrirAluno(page: Page, { largura = 390, tema = 'CLARO', dados = DO_ALUNO, extra = {} }: {
  largura?: number; tema?: string; dados?: AvaliacaoDoAluno; extra?: RespostasApi;
} = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema]);
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/avaliacao': { corpo: dados },
    'GET /aluno/avaliacao/resultados/{id}': imagem([150, 130, 120]),
    ...extra,
  });
  await page.goto('/aluno/avaliacao');
  return api;
}

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`aluno: avalia, escolhe como aparece e autoriza as fotos (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      const AVALIADA: AvaliacaoDoAluno = { ...DO_ALUNO, avaliacao: { nota: 5, texto: 'Gostei muito.', publicar: true, exibicao: 'INICIAIS' } };
      const { pedidos, naoTratadas, errosDaPagina } = await abrirAluno(page, {
        largura, tema, extra: {
          'PUT /aluno/avaliacao': { corpo: AVALIADA },
          'PUT /aluno/avaliacao/fotos': { corpo: { ...AVALIADA, fotosNaPagina: true, resultados: [{ id: 'e0000000-0000-4000-8000-000000000001', intervaloDias: 92 }] } },
          'DELETE /aluno/avaliacao': { status: 204 },
        },
      });
      await expect(page.getByRole('heading', { level: 1, name: 'Página da consultoria' })).toBeVisible();
      await expect(page.getByText('Você ainda não pode avaliar.', { exact: false })).toHaveCount(0);
      // Nada vem ligado.
      await expect(page.getByRole('switch', { name: 'Mostrar na página pública' })).not.toBeChecked();
      await expect(page.getByRole('checkbox', { name: AUTORIZO })).not.toBeChecked();
      await expect(page.getByRole('checkbox', { name: 'Meu rosto pode aparecer.' })).toBeDisabled();
      await capturarInteira(page, `aluno-novo-${tema.toLowerCase()}-${largura}`, 1300);

      await page.getByRole('button', { name: 'Salvar avaliação' }).click();
      await expect(page.getByText('Escolha de 1 a 5 estrelas.')).toBeVisible();
      await page.getByRole('radio', { name: '4 estrelas' }).click();
      await page.keyboard.press('ArrowRight');
      await expect(page.getByRole('radio', { name: '5 estrelas' })).toBeFocused();
      await page.getByRole('textbox', { name: 'Comentário (opcional)' }).fill('Gostei muito.');
      await page.getByRole('switch', { name: 'Mostrar na página pública' }).click();
      await expect(page.getByRole('radio', { name: 'Anônimo' })).toBeChecked();
      await page.getByRole('radio', { name: 'A. F.' }).click();
      await page.getByRole('button', { name: 'Salvar avaliação' }).click();
      await expect(page.getByText('Avaliação salva.')).toBeVisible();
      expect(pedidos.filter((p) => p.metodo === 'PUT').map((p) => p.corpo)).toEqual([{ nota: 5, texto: 'Gostei muito.', publicar: true, exibicao: 'INICIAIS' }]);

      await page.getByRole('checkbox', { name: AUTORIZO }).click();
      await page.getByRole('button', { name: 'Autorizar fotos' }).click();
      await expect(page.getByRole('img', { name: 'Antes e depois, 3 meses entre as fotos' })).toBeVisible();
      expect(pedidos.filter((p) => p.caminho === '/aluno/avaliacao/fotos').map((p) => p.corpo)).toEqual([{ autorizadas: true, comRosto: false }]);
      expect(await semRolagemLateral(page)).toBe(true);
      await capturarInteira(page, `aluno-autorizado-${tema.toLowerCase()}-${largura}`, 1500);

      await page.getByRole('button', { name: 'Retirar avaliação' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Retirar avaliação' }).click();
      await expect(page.getByText('Avaliação retirada.')).toBeVisible();
      await expect(page.getByRole('radio', { name: '5 estrelas' })).not.toBeChecked();
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('aluno: recusa do servidor fica na tela com o que foi escrito', async ({ page }) => {
  let resposta = erroApi(409, 'Para avaliar, é preciso ter 14 dias de acompanhamento.', 'AVALIACAO_AINDA_NAO');
  await abrirAluno(page, { extra: { 'PUT /aluno/avaliacao': (_, route) => json(route, resposta.corpo, resposta.status) } });
  await page.getByRole('radio', { name: '4 estrelas' }).click();
  const comentario = page.getByRole('textbox', { name: 'Comentário (opcional)' });
  await comentario.fill('Chame no 45 97777-6666');
  await page.getByRole('button', { name: 'Salvar avaliação' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Para avaliar, é preciso ter 14 dias de acompanhamento.' })).toBeVisible();
  await expect(comentario).toHaveValue('Chame no 45 97777-6666');
  await capturarInteira(page, 'aluno-recusada-claro-390', 1300);
  resposta = erroApi(422, 'Confira os campos.', 'VALIDACAO', [{ field: 'texto', message: 'Tire telefone, e-mail e documento do texto.' }]);
  await page.getByRole('button', { name: 'Salvar avaliação' }).click();
  await expect(page.getByText('Tire telefone, e-mail e documento do texto.')).toBeVisible();
  await expect(comentario).toHaveValue('Chame no 45 97777-6666');
});

test('aluno: quem ainda não pode avaliar é avisado, sem perder o que digitou', async ({ page }) => {
  const { pedidos } = await abrirAluno(page, { dados: { ...DO_ALUNO, podeAvaliar: false } });
  await expect(page.getByText('Você ainda não pode avaliar. Para avaliar, você precisa ter pelo menos um plano publicado e 14 dias de acompanhamento.')).toBeVisible();
  await page.getByRole('radio', { name: '4 estrelas' }).click();
  const comentario = page.getByRole('textbox', { name: 'Comentário (opcional)' });
  await comentario.fill('Rascunho fictício.');
  await expect(page.getByRole('button', { name: 'Salvar avaliação' })).toBeDisabled();
  await expect(comentario).toHaveValue('Rascunho fictício.');
  await capturarInteira(page, 'aluno-ainda-nao-claro-390', 1300);
  expect(pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
});

const CONSULTA = 'POST /publico/retirada-de-avaliacao/consulta';
const confirmacoes = (pedidos: { caminho: string; corpo?: unknown }[]) => pedidos.filter((p) => p.caminho === '/publico/retirada-de-avaliacao').map((p) => p.corpo);

for (const [largura, escuro] of [[390, false], [1280, true]] as const) {
  const tema = `${escuro ? 'escuro' : 'claro'}-${largura}`;
  test(`retirar pelo link: abrir não apaga, escolhe uma das duas e confirma (${largura}px)`, async ({ page }) => {
    const { pedidos, naoTratadas, errosDaPagina } = await abrirPublico(page, '/retirar-avaliacao#codigo=codigo-ficticio', {
      largura, escuro, extra: { [CONSULTA]: { corpo: { avaliacao: true, fotos: true } }, 'POST /publico/retirada-de-avaliacao': { status: 204 } },
    });
    const botao = page.getByRole('button', { name: 'Retirar o que marquei' });
    await expect(botao).toBeDisabled();
    await expect(page).toHaveURL(/\/retirar-avaliacao$/);
    const avaliacao = page.getByRole('checkbox', { name: 'A minha avaliação (nota e texto)' });
    const fotos = page.getByRole('checkbox', { name: 'As minhas fotos de antes e depois (a autorização e as imagens)' });
    await expect(avaliacao).not.toBeChecked();
    await expect(fotos).not.toBeChecked();
    await expect(page.getByText('Este link vale para uma confirmação.', { exact: false })).toBeVisible();
    expect(confirmacoes(pedidos)).toEqual([]);
    await capturar(page, `retirar-link-${tema}`);
    await fotos.click();
    await botao.click();
    await expect(page.getByText('Fotos retiradas. Elas saíram da página e as imagens foram apagadas.')).toBeVisible();
    expect(confirmacoes(pedidos)).toEqual([{ codigo: 'codigo-ficticio', avaliacao: false, fotos: true }]);
    expect(await semRolagemLateral(page)).toBe(true);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('retirar pelo link: quem só tem avaliação não vê escolha nem fala de fotos', async ({ page }) => {
  const { pedidos } = await abrirPublico(page, '/retirar-avaliacao#codigo=codigo-ficticio', {
    largura: 390, extra: { [CONSULTA]: { corpo: { avaliacao: true, fotos: false } }, 'POST /publico/retirada-de-avaliacao': { status: 204 } },
  });
  const botao = page.getByRole('button', { name: 'Retirar a minha avaliação' });
  await expect(botao).toBeEnabled();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByText('imagem', { exact: false })).toHaveCount(0);
  await botao.click();
  await expect(page.getByText('Avaliação retirada. Ela saiu da página e foi apagada.')).toBeVisible();
  expect(confirmacoes(pedidos)).toEqual([{ codigo: 'codigo-ficticio', avaliacao: true, fotos: false }]);
});

test('retirar: link vencido pede outro, com a verificação humana, e a resposta não diz se o e-mail existe', async ({ page }) => {
  const resposta = 'Se houver avaliação ou fotos com este e-mail numa conta sem acesso ao app, enviamos o link para retirar.';
  const { pedidos } = await abrirPublico(page, '/retirar-avaliacao#codigo=vencido', {
    largura: 390, extra: {
      'GET /publico/configuracao': { corpo: { verificacaoHumana: true, siteKey: 'chave-ficticia-0000', cadastroAberto: false } },
      [CONSULTA]: erroApi(404, 'Este link não vale mais. Peça outro nesta página.', 'NAO_ENCONTRADO'),
      'POST /publico/retirada-de-avaliacao/link': { status: 202, corpo: { mensagem: resposta } },
    },
  });
  await turnstileQueAprova(page);
  await expect(page.getByRole('alert').filter({ hasText: 'Este link não vale mais.' })).toBeVisible();
  await page.getByRole('button', { name: 'Pedir outro link' }).click();
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await expect(page.getByText('Informe o e-mail.')).toBeVisible();
  await page.getByRole('textbox', { name: 'E-mail de acesso' }).fill('aluno.ficticio@exemplo.com');
  await expect(page.getByText('Informe o e-mail.')).toHaveCount(0);
  await capturar(page, 'retirar-pedir-claro-390');
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await expect(page.getByText(resposta)).toBeVisible();
  expect(pedidos.filter((p) => p.caminho === '/publico/retirada-de-avaliacao/link').map((p) => p.corpo))
    .toEqual([{ email: 'aluno.ficticio@exemplo.com', turnstileToken: 'token-ficticio-1' }]);
});

test('pública: a retirada sem login aparece mesmo só com fotos', async ({ page }) => {
  await abrirPublico(page, `/consultorias/${CODIGO}`, {
    largura: 390, extra: { 'GET /publico/consultorias/{codigo}': { corpo: { ...PAGINA, secoes: ['RESULTADOS'], notas: null, avaliacoes: [], totalDeTextos: 0 } } },
  });
  await page.getByRole('link', { name: 'Retirar minha avaliação ou fotos' }).click();
  await expect(page.getByRole('textbox', { name: 'E-mail de acesso' })).toBeVisible();
});

test('aluno: menor de idade só aparece anônimo e não autoriza fotos', async ({ page }) => {
  const { pedidos } = await abrirAluno(page, {
    dados: { ...DO_ALUNO, podeAutorizarFotos: false, avaliacao: { nota: 4, texto: null, publicar: true, exibicao: 'NOME' } },
    extra: { 'PUT /aluno/avaliacao': { corpo: { ...DO_ALUNO, podeAutorizarFotos: false, avaliacao: { nota: 4, texto: null, publicar: true, exibicao: 'ANONIMO' } } } },
  });
  await expect(page.getByText('Como você aparece: anônimo')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Ana F.' })).toHaveCount(0);
  await expect(page.getByText('Disponível apenas para maiores de 18 anos.', { exact: false })).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await capturarInteira(page, 'aluno-menor-claro-390', 1300);
  await page.getByRole('button', { name: 'Salvar avaliação' }).click();
  await expect(page.getByText('Avaliação salva.')).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'PUT').map((p) => p.corpo)).toEqual([{ nota: 4, texto: '', publicar: true, exibicao: 'ANONIMO' }]);
});

test('aluno: a leitura falha e mesmo assim dá para retirar; tirar só o rosto avisa que apaga', async ({ page }) => {
  let falhar = true;
  const { pedidos } = await abrirAluno(page, {
    extra: {
      'GET /aluno/avaliacao': (_, route) => (falhar ? json(route, erroApi(503, 'A lista de lojas não está disponível no momento.', 'MARKETPLACE_INDISPONIVEL').corpo, 503)
        : json(route, { ...DO_ALUNO, fotosNaPagina: true, rostoNaPagina: true })),
      'PUT /aluno/avaliacao/fotos': { corpo: { ...DO_ALUNO, fotosNaPagina: true, rostoNaPagina: false } },
      'DELETE /aluno/avaliacao': { status: 204 },
    },
  });
  await expect(page.getByText('Este recurso não está ativo no momento.')).toBeVisible();
  await page.getByRole('button', { name: 'Retirar avaliação' }).click();
  await capturar(page, 'aluno-retirar-sem-ler-claro-390');
  falhar = false;
  await page.getByRole('alertdialog').getByRole('button', { name: 'Retirar avaliação' }).click();
  await expect.poll(() => pedidos.filter((p) => p.metodo === 'DELETE').length).toBe(1);
  await page.getByRole('switch', { name: 'Meu rosto pode aparecer.' }).click();
  await expect(page.getByRole('alertdialog').getByText('As imagens que mostram o seu rosto são apagadas na hora.', { exact: false })).toBeVisible();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Tirar o rosto' }).click();
  await expect(page.getByRole('switch', { name: 'Meu rosto pode aparecer.' })).not.toBeChecked();
  expect(pedidos.filter((p) => p.metodo === 'PUT').map((p) => p.corpo)).toEqual([{ autorizadas: true, comRosto: false }]);
});

test('aluno com o acesso encerrado ainda retira a autorização', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { pedidos } = await simularApi(page, {
    ...(await sessao(page, ALUNO, { aluno: { id: 'a0000000-0000-4000-8000-000000000002', nome: ALUNO.nome, acessoAte: '2026-01-01', acessoOrigem: 'TESTE' } })),
    'GET /aluno/avaliacao': { corpo: { ...DO_ALUNO, fotosNaPagina: true } },
    'PUT /aluno/avaliacao/fotos': { corpo: DO_ALUNO },
  });
  await page.goto('/aluno');
  await page.getByRole('button', { name: 'Retirar autorização' }).click();
  await capturar(page, 'aluno-encerrado-claro-390');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Retirar autorização' }).click();
  await expect.poll(() => pedidos.filter((p) => p.metodo === 'PUT').map((p) => p.corpo)).toEqual([{ autorizadas: false, comRosto: false }]);
});

// ---- Equipe ----

const DA_EQUIPE: PaginaDaEquipe = {
  publicada: false, codigo: CODIGO, apresentacao: PAGINA.apresentacao, especialidades: PAGINA.especialidades, atendeOnline: true, atendePresencial: false, cidade: null, uf: null,
  atendeDesde: 2019, mostrarAlunos: true, mostrarPreco: false, secoes: ['RESULTADOS', 'AVALIACOES'], temCapa: true, capaAtualizadaEm: '2026-12-20T12:00:00Z', versao: 3,
};
const AVALIACOES: AvaliacoesDaEquipe = {
  notas: PAGINA.notas,
  avaliacoes: [1, 2, 3].map((n) => ({ id: `b0000000-0000-4000-8000-00000000000${n}`, nota: 5, texto: `Texto fictício ${n}.`, nome: n === 1 ? 'Ana F.' : `Aluno ${n}`, escolhida: n < 3, atualizadaEm: `2026-12-2${n}T12:00:00.123456Z` })),
};
const RESULTADOS: ResultadoDaEquipe[] = [1, 2].map((n) => ({ id: `e0000000-0000-4000-8000-00000000000${n}`, alunoId: ALUNO.id, nome: `Aluno Fictício ${n}`, intervaloDias: 92, comRosto: n === 1 }));
const AUTORIZADOS: AlunoAutorizado[] = [{ alunoId: ALUNO.id, nome: 'Aluno Fictício 1', comRosto: false }, { alunoId: 'a0000000-0000-4000-8000-000000000009', nome: 'Aluno Fictício 2', comRosto: true }];
const FOTOS: FotoDaLinha[] = ['2026-09-01', '2026-10-01', '2026-12-01'].map((data, i) => ({
  fotoId: `d0000000-0000-4000-8000-00000000000${i}`, origem: 'ATUALIZACAO', origemId: 'd1000000-0000-4000-8000-000000000001', data, perguntaId: 'frente', posicao: 'Frente', ordem: 0, pesoKg: null,
}));

async function abrirEquipe(page: Page, { largura = 1280, tema = 'CLARO', permissoes = ['VITRINE_LER', 'VITRINE_ALTERAR', 'FINANCEIRO_LER', 'ATUALIZACAO_LER'], extra = {} }: {
  largura?: number; tema?: string; permissoes?: string[]; extra?: RespostasApi;
} = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, ...permissoes], vitrineHabilitada: true, marketplaceHabilitado: true })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /vitrine/consultoria': { corpo: DA_EQUIPE },
    'GET /vitrine/consultoria/capa': imagem([120, 140, 170]),
    'GET /vitrine/consultoria/avaliacoes': { corpo: AVALIACOES },
    'GET /vitrine/consultoria/resultados': { corpo: RESULTADOS },
    'GET /vitrine/consultoria/autorizados': { corpo: AUTORIZADOS },
    'GET /alunos/{id}/vitrine-resultados/{id}/imagem': imagem([150, 130, 120]),
    ...extra,
  });
  await page.goto('/treinador/vitrine/pagina-da-consultoria');
  return api;
}
const doCaminho = (pedidos: Awaited<ReturnType<typeof abrirEquipe>>['pedidos'], metodo: string, caminho: string) =>
  pedidos.filter((p) => p.metodo === metodo && p.caminho === caminho).map((p) => p.corpo);

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`equipe: salva, muda a ordem, publica e escolhe os textos (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      const { pedidos, naoTratadas, errosDaPagina } = await abrirEquipe(page, {
        largura, tema, extra: {
          'PUT /vitrine/consultoria': (p, route) => json(route, { ...DA_EQUIPE, ...(p.corpo as object), versao: 4 }),
          'PUT /vitrine/consultoria/publicacao': { corpo: { ...DA_EQUIPE, especialidades: 'Corrida', secoes: ['AVALIACOES', 'RESULTADOS', 'EQUIPE'], publicada: true, versao: 5 } },
          'PUT /vitrine/consultoria/avaliacoes': { status: 204 },
          'PUT /vitrine/consultoria/resultados/ordem': { status: 204 },
        },
      });
      await expect(page.getByRole('heading', { level: 1, name: 'Página da consultoria' })).toBeVisible();
      await expect(page.getByRole('img', { name: 'Antes e depois, 3 meses entre as fotos' })).toHaveCount(2);
      expect(await semRolagemLateral(page)).toBe(true);
      await capturarInteira(page, `equipe-${tema.toLowerCase()}-${largura}`, largura < 1024 ? 4200 : 2300);

      await page.getByRole('textbox', { name: 'Especialidades' }).fill('Corrida');
      await expect(page.getByText('Salve as alterações antes de publicar.')).toBeVisible();
      await page.getByRole('button', { name: /^Subir Avaliações, posição 2 de 2/ }).click();
      await page.getByRole('switch', { name: 'Equipe' }).click();
      await page.getByRole('button', { name: 'Salvar página' }).click();
      await expect(page.getByText('Página salva.')).toBeVisible();
      expect(doCaminho(pedidos, 'PUT', '/vitrine/consultoria')).toMatchObject([{ especialidades: 'Corrida', atendeDesde: 2019, secoes: ['AVALIACOES', 'RESULTADOS', 'EQUIPE'], mostrarPreco: false, versao: 3 }]);
      await page.getByRole('button', { name: 'Publicar página' }).click();
      await expect(page.getByText('Publicada', { exact: true })).toBeVisible();

      const id = (n: number) => AVALIACOES.avaliacoes[n - 1].id;
      await page.getByRole('button', { name: 'Mostrar na página a avaliação de Aluno 3' }).click();
      // A versão do texto volta igual à que veio: `Date` cortaria os microssegundos.
      await expect.poll(() => doCaminho(pedidos, 'PUT', '/vitrine/consultoria/avaliacoes')).toEqual([
        { avaliacoes: AVALIACOES.avaliacoes.map(({ id: i, atualizadaEm }) => ({ id: i, atualizadaEm })) },
      ]);
      expect(id(3)).toBeTruthy();
      await page.getByRole('button', { name: /^Descer imagem de Aluno Fictício 1/ }).click();
      await expect.poll(() => doCaminho(pedidos, 'PUT', '/vitrine/consultoria/resultados/ordem')).toEqual([{ ids: [RESULTADOS[1].id, RESULTADOS[0].id] }]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test(`equipe: novo antes e depois, enquadrado, só com a conferência do rosto (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      const { pedidos, naoTratadas, errosDaPagina } = await abrirEquipe(page, {
        largura, tema, extra: {
          'GET /alunos/{id}/fotos': { corpo: FOTOS },
          'GET /atualizacoes/{id}/fotos/{id}': (p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(600, p.caminho.endsWith('0') ? [150, 120, 110] : [110, 130, 150]) }),
          'POST /alunos/{id}/vitrine-resultados': { status: 201, corpo: RESULTADOS[0] },
        },
      });
      await page.getByRole('button', { name: 'Adicionar antes e depois' }).click();
      const folha = page.getByRole('dialog', { name: 'Adicionar antes e depois' });
      await folha.getByRole('button', { name: /^Aluno/ }).click();
      await page.getByRole('radio', { name: 'Aluno Fictício 1' }).click();
      const adicionar = folha.getByRole('button', { name: 'Adicionar à página' });
      await expect(folha.getByText('Confira que o rosto não aparece.')).toBeVisible();
      const conferi = folha.getByRole('checkbox', { name: /^Conferi: o rosto não aparece/ });
      await conferi.click();
      await expect(adicionar).toBeEnabled();
      // Mudar o enquadramento pede conferir de novo.
      await folha.getByRole('button', { name: 'Aproximar' }).click();
      await expect(conferi).not.toBeChecked();
      await expect(adicionar).toBeDisabled();
      await folha.getByRole('button', { name: 'Mover para baixo' }).click();
      await conferi.click();
      await capturar(page, `equipe-novo-${tema.toLowerCase()}-${largura}`);
      expect(await semRolagemLateral(page)).toBe(true);
      await adicionar.click();
      await expect(folha).toHaveCount(0);
      const [corpo] = doCaminho(pedidos, 'POST', `/alunos/${ALUNO.id}/vitrine-resultados`) as { fotoIds: string[]; semRosto: boolean; ajustes: { fotoId: string; zoom: number }[] }[];
      expect(corpo).toMatchObject({ fotoIds: [FOTOS[0].fotoId, FOTOS[2].fotoId], semRosto: true, ajustes: [{ fotoId: FOTOS[0].fotoId, zoom: 1.25 }] });
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('equipe: o aluno mexeu na avaliação, a lista é lida de novo', async ({ page }) => {
  let leituras = 0;
  await abrirEquipe(page, {
    extra: {
      'GET /vitrine/consultoria/avaliacoes': (_, route) => { leituras += 1; return json(route, leituras === 1 ? AVALIACOES : { ...AVALIACOES, avaliacoes: AVALIACOES.avaliacoes.slice(0, 2) }); },
      'PUT /vitrine/consultoria/avaliacoes': erroApi(409, 'Uma avaliação mudou.', 'AVALIACAO_MUDOU'),
    },
  });
  await page.getByRole('button', { name: 'Mostrar na página a avaliação de Aluno 3' }).click();
  await expect(page.getByText('Um aluno mudou ou retirou a avaliação. Recarregamos para você ler de novo.')).toBeVisible();
  await expect(page.getByText('Texto fictício 3.')).toHaveCount(0);
});

test('equipe: página nova e vazia, erro de um bloco e perfil só de leitura', async ({ page }) => {
  await abrirEquipe(page, {
    largura: 390, extra: {
      'GET /vitrine/consultoria': { corpo: { ...DA_EQUIPE, codigo: null, apresentacao: null, especialidades: null, atendeOnline: false, atendeDesde: null, temCapa: false, versao: null } },
      'GET /vitrine/consultoria/avaliacoes': { corpo: { notas: null, avaliacoes: [] } },
      'GET /vitrine/consultoria/resultados': erroApi(500, 'Falha fictícia.', 'ERRO_INTERNO'),
    },
  });
  await expect(page.getByText('Salve a página antes de publicar.')).toBeVisible();
  await expect(page.getByText('Nenhum aluno escreveu uma avaliação para a página ainda.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  await capturarInteira(page, 'equipe-vazia-claro-390', 3200);
});

test('equipe: só com "Vitrine: ver" nada se altera', async ({ page }) => {
  const { naoTratadas } = await abrirEquipe(page, { permissoes: ['VITRINE_LER'] });
  await expect(page.getByText('Texto fictício 1.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Salvar|Publicar|Mostrar na|Tirar da|Remover|Adicionar|Subir|Descer)/ })).toHaveCount(0);
  await capturar(page, 'equipe-leitura-claro-1280');
  expect(naoTratadas).toEqual([]);
});
