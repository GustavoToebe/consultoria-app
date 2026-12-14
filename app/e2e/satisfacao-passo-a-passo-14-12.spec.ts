import { expect, test, type Page } from '@playwright/test';

import type { ConfiguracaoDaSatisfacao, PainelDaSatisfacao } from '../src/api/satisfacao';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';

/**
 * Satisfação explicada (14/12, `docs/planos/satisfacao-passo-a-passo-14-12.md`): o passo a passo enquanto a pesquisa não
 * está configurada (estados dos passos, "Pedir avaliação" só depois de salvar as áreas e a pesquisa ligada, a prévia do aluno
 * com as áreas do rascunho), o painel configurado sem respostas, com respostas e o "Configurar pesquisa", a faixa âmbar da
 * pesquisa desligada com respostas antigas, o diálogo dizendo quem recebe e a barra de salvar que diz o que falta.
 * API simulada, só dados fictícios; relógio em 19/10/2026. `E2E_CAPTURAS=<pasta>` grava as imagens (claro, escuro e areia).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const LER = [...PERMISSOES_TREINADOR, 'SATISFACAO_LER'];
const ALTERAR = [...LER, 'SATISFACAO_ALTERAR'];
const ADMINISTRADOR = { id: 'p1', nome: 'Administrador', acessoTotal: true };

const AREAS = [
  { codigo: 'MONTAGEM_TREINOS', nome: 'Montagem dos treinos', ativa: true },
  { codigo: 'DIETA', nome: 'Dieta e alimentação', ativa: true },
  { codigo: 'ATENDIMENTO', nome: 'Atendimento e suporte', ativa: true },
  { codigo: 'PRAZO_ATUALIZACOES', nome: 'Prazo das atualizações', ativa: true },
  { codigo: 'APLICATIVO', nome: 'Uso do aplicativo', ativa: true },
] as const;
const NUNCA_SALVA: ConfiguracaoDaSatisfacao = { ligada: false, areas: AREAS.map((a) => ({ ...a })), versao: null };
const LIGADA: ConfiguracaoDaSatisfacao = { ...NUNCA_SALVA, ligada: true, versao: 3 };
const DESLIGADA_SALVA: ConfiguracaoDaSatisfacao = { ...NUNCA_SALVA, versao: 2 };

const VAZIO: PainelDaSatisfacao = {
  totalRespostas: 0, nps: null, promotores: 0, neutros: 0, detratores: 0, convidados: 0, respondidos: 0, taxaDeResposta: null,
  comAtencao: 0, poucasRespostas: true, areas: [],
};
const CONVIDADOS_SEM_RESPOSTA: PainelDaSatisfacao = { ...VAZIO, convidados: 8, taxaDeResposta: 0 };
const COM_RESPOSTAS: PainelDaSatisfacao = {
  totalRespostas: 6, nps: 33, promotores: 3, neutros: 2, detratores: 1, convidados: 10, respondidos: 6, taxaDeResposta: 0.6,
  comAtencao: 1, poucasRespostas: false,
  areas: [{ codigo: 'MONTAGEM_TREINOS', nome: 'Montagem dos treinos', media: 8.5, avaliacoes: 6, naoSeAplica: 0 }],
};

/** O que `GET /satisfacao/pedir/previa` conta antes de enviar (dados de exemplo). */
const PREVIA = { receberao: 7, foraPorConviteRecente: 2, foraSemApp: 1 };

type Tema = 'CLARO' | 'ESCURO' | 'AREIA';

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${pasta}/${nome}.png`, fullPage: true });
}

async function abrir(page: Page, o: { largura: number; config: ConfiguracaoDaSatisfacao; permissoes?: string[]; tema?: Tema; rotas?: RespostasApi; painel?: PainelDaSatisfacao }) {
  await page.setViewportSize({ width: o.largura, height: 900 });
  await fixarHoje(page);
  if (o.tema) await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, o.tema] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? ALTERAR, perfil: ADMINISTRADOR })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /satisfacao/configuracao': { corpo: o.config },
    'GET /satisfacao/painel': { corpo: o.painel ?? VAZIO },
    'GET /satisfacao/respostas': { corpo: { itens: [], total: 0 } },
    'GET /satisfacao/pedir/previa': { corpo: PREVIA },
    ...o.rotas,
  });
  await page.goto('/treinador/satisfacao');
  await expect(page.getByRole('heading', { level: 1, name: 'Satisfação' })).toBeVisible();
  return api;
}

const passo = (page: Page, n: number) => page.getByTestId(`passo-${n}`);
const pedirNoPasso = (page: Page) => passo(page, 3).getByRole('button', { name: 'Pedir avaliação' });
const dialogo = (page: Page) => page.getByRole('alertdialog', { name: 'Pedir avaliação aos alunos?' });
const previa = (page: Page) => page.getByTestId('previa-da-satisfacao');
const configurar = (page: Page) => page.getByRole('button', { name: 'Configurar pesquisa' });
const doCaminho = (pedidos: PedidoFalso[], metodo: string, caminho: string) => pedidos.filter((p) => p.metodo === metodo && p.caminho === caminho);

for (const largura of [390, 1280]) {
  test.describe(`Satisfação, passo a passo, em ${largura} px`, () => {
    test('não configurada: passo a passo, prévia com as áreas, pedir só depois de salvar e o diálogo de quem recebe', async ({ page }) => {
      let config = NUNCA_SALVA;
      const api = await abrir(page, {
        largura, config: NUNCA_SALVA,
        rotas: {
          'GET /satisfacao/configuracao': (_p, r) => json(r, config),
          'PUT /satisfacao/configuracao': (p, r) => {
            const corpo = p.corpo as ConfiguracaoDaSatisfacao;
            config = { ligada: corpo.ligada, areas: AREAS.map((a) => ({ ...a, ativa: corpo.areas.find((x) => x.codigo === a.codigo)?.ativa ?? true })), versao: 1 };
            return json(r, config);
          },
          'POST /satisfacao/pedir': { corpo: { convidados: 7, ignorados: 0 } },
        },
      });
      await expect(page.getByRole('heading', { name: 'Pesquisa de satisfação' })).toBeVisible();
      await expect(page.getByText('Descubra o que os alunos acham do acompanhamento, área por área.')).toBeVisible();
      await expect(page.getByText('Ligar a pesquisa não envia nada. O aluno só recebe o convite quando você toca em “Pedir avaliação”.')).toBeVisible();
      // O painel pequeno da direita (configuração) e as ações do cabeçalho não aparecem aqui.
      await expect(page.getByTestId('apoio-da-satisfacao')).toHaveCount(0);
      await expect(configurar(page)).toHaveCount(0);

      // Estados dos passos e a barra que diz o que falta (nunca "Tudo salvo").
      await expect(passo(page, 1)).toContainText('Agora');
      await expect(passo(page, 2)).toContainText('Depois');
      await expect(passo(page, 3)).toContainText('Depois');
      await expect(page.getByText('Ainda não salva: ligue a pesquisa e toque em “Salvar pesquisa”.')).toBeVisible();
      await expect(page.getByText('Tudo salvo')).toHaveCount(0);
      await expect(pedirNoPasso(page)).toBeDisabled();
      await expect(page.getByText('Ligue a pesquisa e salve antes de pedir.')).toBeVisible();
      await capturar(page, `passo-a-passo-${largura}-claro-inicio`);

      // A prévia mostra o convite e a avaliação com as áreas ligadas no rascunho, sem enviar nada.
      await expect(previa(page).getByText('Como está sendo sua experiência?')).toBeVisible();
      await page.getByRole('switch', { name: 'Avaliar Dieta e alimentação' }).click();
      // Qualquer alteração, com a pesquisa ainda desligada: "● Alterações não salvas" e o "Salvar pesquisa".
      await expect(page.getByText('Alterações não salvas')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Salvar pesquisa' })).toBeVisible();
      await previa(page).getByRole('button', { name: 'Avançar para a próxima parte' }).click();
      await expect(previa(page).getByTestId('area-MONTAGEM_TREINOS')).toBeVisible();
      await expect(previa(page).getByTestId('area-DIETA')).toHaveCount(0);
      await previa(page).getByRole('button', { name: 'Avançar para a próxima parte' }).click();
      await expect(previa(page).getByRole('button', { name: 'Enviar avaliação' })).toBeDisabled();
      await expect(previa(page).getByText('Prévia: nada é enviado.').first()).toBeVisible();

      // Ligar sem salvar não libera o pedido.
      await page.getByRole('switch', { name: 'Pesquisa de satisfação' }).click();
      await expect(page.getByText('Alterações não salvas')).toBeVisible();
      await expect(pedirNoPasso(page)).toBeDisabled();
      await expect(page.getByText('Salve a pesquisa antes de pedir.')).toBeVisible();
      await page.getByRole('button', { name: 'Salvar pesquisa' }).click();
      await expect(page.getByText('Pesquisa salva e ligada.').first()).toBeVisible();
      expect(doCaminho(api.pedidos, 'PUT', '/satisfacao/configuracao')[0].corpo).toEqual({
        ligada: true, versao: null, areas: AREAS.map((a) => ({ codigo: a.codigo, ativa: a.codigo !== 'DIETA' })),
      });

      // Salva e ligada: o passo a passo continua, com 1 e 2 feitos e o pedido liberado.
      await expect(passo(page, 1)).toContainText('Feito');
      await expect(passo(page, 2)).toContainText('Feito');
      await expect(passo(page, 3)).toContainText('Agora');
      await expect(page.getByText('Tudo salvo', { exact: true })).toBeVisible();
      await expect(pedirNoPasso(page)).toBeEnabled();
      await capturar(page, `passo-a-passo-${largura}-claro-salva`);

      // O diálogo traz os números da prévia (iguais aos de exemplo) e por onde vai; "Cancelar" não envia.
      await pedirNoPasso(page).click();
      const numeros = dialogo(page).getByTestId('previa-do-pedido');
      await expect(numeros).toContainText('7 alunos vão receber');
      await expect(numeros).toContainText('2 ficam de fora: já convidados nos últimos 30 dias');
      await expect(numeros).toContainText('1 fica de fora: não têm o app');
      for (const t of ['Cartão no Início do app + aviso no celular (sem e-mail)', 'O convite vale 14 dias', 'Você verá o nome de quem responder; o telefone, só se o aluno autorizou contato']) {
        await expect(dialogo(page).getByText(t, { exact: true })).toBeVisible();
      }
      expect(doCaminho(api.pedidos, 'GET', '/satisfacao/pedir/previa')).toHaveLength(1);
      await capturar(page, `passo-a-passo-${largura}-claro-dialogo`);
      await dialogo(page).getByRole('button', { name: 'Cancelar' }).click();
      await expect(dialogo(page)).toHaveCount(0);
      expect(doCaminho(api.pedidos, 'POST', '/satisfacao/pedir')).toHaveLength(0);

      // "Enviar": um pedido, o resultado na tela e o painel de resultados no lugar do passo a passo.
      await pedirNoPasso(page).click();
      await dialogo(page).getByRole('button', { name: 'Enviar' }).click();
      await expect(page.getByText('7 alunos convidados.')).toBeVisible();
      expect(doCaminho(api.pedidos, 'POST', '/satisfacao/pedir')).toHaveLength(1);
      await expect(page.getByTestId('passo-a-passo-da-satisfacao')).toHaveCount(0);
      await expect(configurar(page)).toBeVisible();
    });

    test('não configurada, só leitura: os controles à vista, desabilitados, e o pedido com o motivo', async ({ page }) => {
      await abrir(page, { largura, config: NUNCA_SALVA, permissoes: LER });
      await expect(page.getByRole('switch', { name: 'Pesquisa de satisfação' })).toBeDisabled();
      await expect(pedirNoPasso(page)).toBeDisabled();
      await expect(page.getByText('Só quem administra a consultoria muda a pesquisa e pede avaliações.').first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Salvar pesquisa' })).toHaveCount(0);
    });

    test('configurada sem respostas: o vazio com os números e o próximo passo; a configuração abre no painel', async ({ page }) => {
      await abrir(page, { largura, config: LIGADA, painel: CONVIDADOS_SEM_RESPOSTA });
      await expect(page.getByText('Sem respostas no período')).toBeVisible();
      await expect(page.getByText('0 de 8 convites respondidos. O convite vale 14 dias: as respostas aparecem aqui assim que chegam.')).toBeVisible();
      await expect(page.getByTestId('passo-a-passo-da-satisfacao')).toHaveCount(0);
      await expect(page.getByText('Pesquisa ligada', { exact: true }).first()).toBeVisible();
      await expect(page.getByTestId('apoio-da-satisfacao')).toHaveCount(0);
      await capturar(page, `configurada-sem-respostas-${largura}-claro`);
      await configurar(page).click();
      const apoio = page.getByRole('complementary', { name: 'Configuração da pesquisa' });
      await expect(apoio.getByRole('switch', { name: 'Pesquisa de satisfação' })).toBeChecked();
      await expect(apoio.getByText('Tudo salvo', { exact: true })).toBeVisible();
    });

    test('com respostas: os números e "Configurar pesquisa" não fecha com alteração por salvar', async ({ page }) => {
      await abrir(page, { largura, config: LIGADA, painel: COM_RESPOSTAS });
      await expect(page.getByLabel('NPS: +33. 6 respostas')).toBeVisible();
      await configurar(page).click();
      const apoio = page.getByRole('complementary', { name: 'Configuração da pesquisa' });
      await apoio.getByRole('switch', { name: 'Avaliar Uso do aplicativo' }).click();
      const fechar = page.getByRole('button', { name: 'Fechar configuração' });
      await expect(fechar).toBeDisabled();
      await expect(page.getByText('Salve ou descarte as alterações antes de fechar.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Pedir avaliação' })).toBeDisabled();
      await capturar(page, `com-respostas-${largura}-claro-configurar`);
      await apoio.getByRole('button', { name: 'Descartar' }).click();
      await expect(fechar).toBeEnabled();
      await fechar.click();
      await expect(page.getByTestId('apoio-da-satisfacao')).toHaveCount(0);
    });

    test('desligada com respostas antigas: faixa âmbar (o período vazio não volta ao passo a passo) e "Ligar pesquisa"', async ({ page }) => {
      let config = DESLIGADA_SALVA;
      const api = await abrir(page, {
        largura, config: DESLIGADA_SALVA,
        rotas: {
          'GET /satisfacao/configuracao': (_p, r) => json(r, config),
          // Sem respostas nos 90 dias, com respostas em todo o período (o painel sem datas).
          'GET /satisfacao/painel': (p, r) => json(r, p.busca.get('de') ? VAZIO : COM_RESPOSTAS),
          'PUT /satisfacao/configuracao': (p, r) => { config = { ...(p.corpo as ConfiguracaoDaSatisfacao), areas: AREAS.map((a) => ({ ...a })), versao: 3 }; return json(r, config); },
        },
      });
      const faixa = page.getByText('Pesquisa desligada: o aluno não vê convite. As respostas já recebidas continuam aqui.');
      await expect(faixa).toBeVisible();
      await expect(page.getByTestId('passo-a-passo-da-satisfacao')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Pedir avaliação' })).toBeDisabled();
      await expect(page.getByText('Ligue a pesquisa e salve para pedir avaliações.').first()).toBeVisible();
      // A barra da configuração diz que está salva, mas desligada.
      await configurar(page).click();
      await expect(page.getByText('Tudo salvo. A pesquisa está desligada.')).toBeVisible();
      // Alteração com a pesquisa desligada: "Alterações não salvas" e o pedido continua bloqueado.
      await page.getByRole('switch', { name: 'Avaliar Uso do aplicativo' }).click();
      await expect(page.getByText('Alterações não salvas')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Salvar pesquisa' })).toBeVisible();
      await page.getByRole('button', { name: 'Descartar' }).click();
      await capturar(page, `desligada-com-respostas-${largura}-claro`);
      await page.getByRole('button', { name: 'Ligar pesquisa' }).click();
      await expect(faixa).toHaveCount(0);
      const puts = doCaminho(api.pedidos, 'PUT', '/satisfacao/configuracao');
      expect(puts).toHaveLength(1);
      expect(puts[0].corpo).toEqual({ ligada: true, versao: 2, areas: AREAS.map((a) => ({ codigo: a.codigo, ativa: true })) });
      await expect(page.getByRole('button', { name: 'Pedir avaliação' })).toBeEnabled();
    });

    test('ninguém para receber: "Enviar" desabilitado com o motivo e nada é enviado', async ({ page }) => {
      const api = await abrir(page, { largura, config: LIGADA, painel: COM_RESPOSTAS, rotas: { 'GET /satisfacao/pedir/previa': { corpo: { receberao: 0, foraPorConviteRecente: 5, foraSemApp: 3 } } } });
      await page.getByRole('button', { name: 'Pedir avaliação' }).click();
      await expect(dialogo(page).getByTestId('previa-do-pedido')).toContainText('0 alunos vão receber');
      await expect(dialogo(page).getByRole('button', { name: /^Enviar/ })).toBeDisabled();
      await expect(dialogo(page).getByText(/Ninguém para receber agora/).first()).toBeVisible();
      await capturar(page, `dialogo-sem-ninguem-${largura}-claro`);
      expect(doCaminho(api.pedidos, 'POST', '/satisfacao/pedir')).toHaveLength(0);
    });

    test('diálogo do pedido: carregando com "Enviar" desabilitado, erro com "Tentar de novo" e os números depois', async ({ page }) => {
      let soltar: () => void = () => {};
      const espera = new Promise<void>((r) => { soltar = r; });
      let chamadas = 0;
      const api = await abrir(page, {
        largura, config: LIGADA, painel: COM_RESPOSTAS,
        rotas: {
          'GET /satisfacao/pedir/previa': async (_p, r) => {
            chamadas += 1;
            if (chamadas === 1) { await espera; return json(r, erroApi(500, 'Falha fictícia.').corpo, 500); }
            return json(r, PREVIA);
          },
        },
      });
      await page.getByRole('button', { name: 'Pedir avaliação' }).click();
      await expect(dialogo(page).getByText('Confira quantos alunos recebem antes de enviar.')).toBeVisible();
      // Carregando: o esqueleto e "Enviar" desabilitado com o motivo.
      await expect(dialogo(page).getByRole('button', { name: /^Enviar/ })).toBeDisabled();
      await expect(dialogo(page).getByText('Contando quem recebe…').first()).toBeVisible();
      await expect(dialogo(page).getByTestId('previa-do-pedido')).toHaveCount(0);
      soltar();
      // Erro: a mensagem com "Tentar de novo"; "Enviar" continua desabilitado.
      await expect(dialogo(page).getByText(/^Não foi possível contar quem recebe\./).first()).toBeVisible();
      await expect(dialogo(page).getByRole('button', { name: /^Enviar/ })).toBeDisabled();
      await expect(dialogo(page).getByRole('button', { name: 'Ver a pesquisa' })).toHaveCount(0);
      await dialogo(page).getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(dialogo(page).getByTestId('previa-do-pedido')).toContainText('7 alunos vão receber');
      await expect(dialogo(page).getByRole('button', { name: 'Enviar', exact: true })).toBeEnabled();
      expect(doCaminho(api.pedidos, 'GET', '/satisfacao/pedir/previa')).toHaveLength(2);
      expect(doCaminho(api.pedidos, 'POST', '/satisfacao/pedir')).toHaveLength(0);
    });

    test('diálogo do pedido: 409 SATISFACAO_DESLIGADA mostra "Ver a pesquisa", que fecha e relê a configuração', async ({ page }) => {
      const api = await abrir(page, {
        largura, config: LIGADA, painel: COM_RESPOSTAS,
        rotas: { 'GET /satisfacao/pedir/previa': erroApi(409, 'A pesquisa está desligada.', 'SATISFACAO_DESLIGADA') },
      });
      await page.getByRole('button', { name: 'Pedir avaliação' }).click();
      await expect(dialogo(page).getByText('A pesquisa foi desligada. Ligue-a de novo para pedir.')).toBeVisible();
      await expect(dialogo(page).getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
      await expect(dialogo(page).getByRole('button', { name: /^Enviar/ })).toBeDisabled();
      const antes = doCaminho(api.pedidos, 'GET', '/satisfacao/configuracao').length;
      await capturar(page, `dialogo-desligada-${largura}-claro`);
      await dialogo(page).getByRole('button', { name: 'Ver a pesquisa' }).click();
      await expect(dialogo(page)).toHaveCount(0);
      await expect.poll(() => doCaminho(api.pedidos, 'GET', '/satisfacao/configuracao').length).toBeGreaterThan(antes);
      expect(doCaminho(api.pedidos, 'POST', '/satisfacao/pedir')).toHaveLength(0);
    });

    test('temas escuro e areia (capturas)', async ({ page }) => {
      test.skip(!process.env.E2E_CAPTURAS, 'só gera as imagens');
      for (const tema of ['ESCURO', 'AREIA'] as const) {
        await abrir(page, { largura, config: NUNCA_SALVA, tema });
        await expect(passo(page, 1)).toBeVisible();
        await capturar(page, `passo-a-passo-${largura}-${tema.toLowerCase()}`);
      }
    });
  });
}

// A guarda de saída com "Salvar e sair" (o menu lateral só está à vista no PC; o desenho da janela em 390 já tem e2e próprio).
test.describe('Satisfação, sair com alteração por salvar (1280)', () => {
  const sairPeloMenu = (page: Page) => page.getByRole('link', { name: 'Alunos', exact: true }).first().click();
  const janela = (page: Page) => page.getByRole('alertdialog', { name: 'Sair sem salvar?' });

  async function alterar(page: Page, put: RespostasApi[string]) {
    const api = await abrir(page, { largura: 1280, config: LIGADA, painel: COM_RESPOSTAS, rotas: { 'PUT /satisfacao/configuracao': put, 'GET /alunos': { corpo: { itens: [], total: 0 } } } });
    await configurar(page).click();
    await page.getByRole('complementary', { name: 'Configuração da pesquisa' }).getByRole('switch', { name: 'Avaliar Uso do aplicativo' }).click();
    await expect(page.getByText('Alterações não salvas')).toBeVisible();
    return api;
  }

  test('"Salvar e sair" salva a pesquisa e vai para onde a pessoa ia', async ({ page }) => {
    const api = await alterar(page, (p, r) => json(r, { ...(p.corpo as ConfiguracaoDaSatisfacao), areas: AREAS.map((a) => ({ ...a, ativa: a.codigo !== 'APLICATIVO' })), versao: 4 }));
    await sairPeloMenu(page);
    await expect(janela(page)).toBeVisible();
    await janela(page).getByRole('button', { name: 'Salvar e sair', exact: true }).click();
    await expect(page).toHaveURL(/\/treinador\/alunos$/);
    const puts = doCaminho(api.pedidos, 'PUT', '/satisfacao/configuracao');
    expect(puts).toHaveLength(1);
    expect(puts[0].corpo).toEqual({ ligada: true, versao: 3, areas: AREAS.map((a) => ({ codigo: a.codigo, ativa: a.codigo !== 'APLICATIVO' })) });
  });

  test('o salvar devolve 409: a janela fica aberta com o erro e ninguém sai', async ({ page }) => {
    const api = await alterar(page, erroApi(409, 'A pesquisa mudou.', 'CONFLITO_EDICAO'));
    const url = page.url();
    await sairPeloMenu(page);
    await janela(page).getByRole('button', { name: 'Salvar e sair', exact: true }).click();
    await expect(janela(page).getByText(/^Não deu para salvar\./)).toBeVisible();
    await expect(janela(page)).toBeVisible();
    expect(page.url()).toBe(url);
    expect(doCaminho(api.pedidos, 'PUT', '/satisfacao/configuracao')).toHaveLength(1);
  });
});
