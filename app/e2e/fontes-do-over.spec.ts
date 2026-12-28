import { expect, test, type Page } from '@playwright/test';

import type { DetalheDaFonte, FonteDoAgente, PrevisaoDaFonte, TrechoDaFonte } from '../src/api/tipos';
import { abrir, campo, capturar, CONFIGURACAO, painel, PERMISSOES, type Opcoes } from './agente-treinador.dados';
import { erroApi, json, type RespostasApi } from './api-falsa';

/**
 * Configurações › Assistente de IA › Fontes: a lista, o detalhe, o envio (arquivos e texto colado), a conferência dos trechos e as
 * perguntas que abrem o chat. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const GRAVA = [...PERMISSOES, 'MARCA_ALTERAR'];
const trecho = (n: number, t: Partial<TrechoDaFonte> = {}): TrechoDaFonte => ({
  id: `7000000${n}-0000-4000-8000-000000000000`, versao: 0, ordem: n, titulo: `Parte ${n + 1}`, pagina: n + 1, bloqueado: false,
  texto: 'Comece pelos compostos e deixe os isolados para o fim. Suba a carga quando completar as repetições em todas as séries, sem perder a execução.', ...t,
});
const fonte = (n: number, f: Partial<FonteDoAgente> = {}): FonteDoAgente => ({
  id: `6000000${n}-0000-4000-8000-000000000000`, versao: 1, nome: `Material fictício ${n}`, tipo: 'PDF', situacao: 'PRONTA', motivo: null,
  resumo: 'Explica como dividir o volume da semana entre os grupos musculares e quando subir a carga.', resumoPendente: false,
  perguntas: ['Como divido o volume da semana?', 'Quando devo subir a carga?', 'Qual descanso o material sugere?'],
  usarEmTreinos: true, usarEmDietas: true, usarEmPosts: false, ligada: true, paginas: 12, caracteres: 18200, creditosGastos: 1, trechosBloqueados: 0, nomesAConferir: 0,
  enviadaEm: '2026-12-24T15:00:00Z', confirmadaPor: 'Treinador Fictício', confirmadaEm: '2026-12-24T15:00:00Z', ...f,
});
const METODO = fonte(1, { nome: 'Método de hipertrofia', nomesAConferir: 1, trechosBloqueados: 1 });
const LISTA = [
  METODO,
  fonte(2, { nome: 'Foto_do_quadro_da_academia_com_nome_muito_comprido_sem_espaco', tipo: 'IMAGEM', situacao: 'LENDO', resumo: null, perguntas: [], paginas: null, caracteres: 0 }),
  fonte(3, { nome: 'Apostila escaneada', tipo: 'PDF_ESCANEADO', situacao: 'FALHOU', motivo: 'Seus créditos de IA não bastam para ler este arquivo.', resumo: null, perguntas: [], caracteres: 0 }),
  fonte(4, { nome: 'Anotações de dieta', tipo: 'TEXTO', paginas: null, ligada: false, usarEmTreinos: false }),
];
const TRECHOS = [
  trecho(0), trecho(1, { titulo: 'Exemplo de caso', texto: 'Marina começou com três treinos por semana e passou a quatro depois de dois meses.' }),
  trecho(2, { titulo: 'Recursos ergogênicos', bloqueado: true, texto: 'Trecho fictício de um capítulo que o Over não usa.' }), trecho(3, { titulo: null }),
];

/** O servidor de mentira: guarda a lista e responde como a API, com a versão conferida nas alterações. */
function servidor(inicial: FonteDoAgente[] = LISTA, trechos: TrechoDaFonte[] = TRECHOS) {
  const s = {
    lista: structuredClone(inicial), trechos: structuredClone(trechos), nomes: ['Marina'],
    previsao: { tipo: 'PDF', precisaDoProvedor: false, paginas: 3, creditosPrevistos: 1, creditosDisponiveis: 130, envioPermitido: true } as PrevisaoDaFonte,
  };
  const conflito = erroApi(409, 'Esta fonte mudou. Recarregue para ver a versão atual.', 'CONFLITO_EDICAO').corpo;
  const doId = (caminho: string) => s.lista.find((f) => caminho.includes(f.id))!;
  const novaFonte = () => {
    const f = fonte(5 + s.lista.length, { nome: 'Planilha nova', resumo: null, perguntas: [], resumoPendente: true });
    s.lista = [f, ...s.lista];
    return f;
  };
  const rotas: RespostasApi = {
    'GET /agente/fontes': (_p, r) => json(r, s.lista),
    'GET /agente/fontes/{id}': (p, r) => json(r, { fonte: doId(p.caminho), ocultado: { CPF: 2, EMAIL: 1, NOME_DE_ALUNO: 3 }, nomesAConferir: s.nomes, trechos: s.trechos } satisfies DetalheDaFonte),
    'PUT /agente/fontes/{id}': (p, r) => {
      const f = doId(p.caminho);
      const corpo = p.corpo as Partial<FonteDoAgente>;
      if (corpo.versao !== f.versao) return json(r, conflito, 409);
      Object.assign(f, corpo, { versao: f.versao + 1 });
      return json(r, f);
    },
    'PUT /agente/fontes/{id}/trechos/{trechoId}': (p, r) => {
      const t = s.trechos.find((x) => p.caminho.endsWith(x.id))!;
      const corpo = p.corpo as Partial<TrechoDaFonte>;
      if (corpo.versao !== t.versao) return json(r, conflito, 409);
      Object.assign(t, corpo, { versao: t.versao + 1 });
      doId(p.caminho).versao += 1;
      if (!s.trechos.some((x) => x.texto.includes('Marina'))) { s.nomes = []; doId(p.caminho).nomesAConferir = 0; }
      return json(r, t);
    },
    'DELETE /agente/fontes/{id}': (p, r) => { s.lista = s.lista.filter((f) => !p.caminho.includes(f.id)); return r.fulfill({ status: 204 }); },
    'POST /agente/fontes/previsao': (_p, r) => json(r, s.previsao),
    'POST /agente/fontes': (_p, r) => json(r, novaFonte()),
    'POST /agente/fontes/texto': (p, r) => {
      const f = fonte(9, { nome: (p.corpo as { nome: string }).nome || 'Sem nome', tipo: 'TEXTO', paginas: null });
      s.lista = [f, ...s.lista];
      return json(r, f);
    },
  };
  return { s, rotas, novaFonte };
}

const abrirFontes = (page: Page, o: Partial<Opcoes> & { largura: number }) => abrir(page, { permissoes: GRAVA, caminho: CONFIGURACAO, ...o });
const cartao = (page: Page, nome: string) => page.getByRole('button', { name: new RegExp(`^${nome}.*, `) });
const folha = (page: Page) => page.getByRole('dialog', { name: 'Adicionar fontes' });
/** O detalhe: ao lado da lista no PC, numa folha no celular. */
const detalheDe = (page: Page, largura: number, nome: string) => (largura >= 1280 ? page.getByTestId('detalhe-da-fonte') : page.getByRole('dialog', { name: new RegExp(`^${nome}`) }));
async function abrirDetalhe(page: Page, largura: number, nome: string) {
  await cartao(page, nome).click();
  return detalheDe(page, largura, nome);
}
const arquivo = (name: string, bytes = 32) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.alloc(bytes, 'a') });
async function escolher(page: Page, arquivos: ReturnType<typeof arquivo>[]) {
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha(page).getByRole('button', { name: 'Escolher arquivos' }).click()]);
  expect(seletor.isMultiple()).toBe(true);
  await seletor.setFiles(arquivos);
}
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const largura of [390, 1280]) {
  test.describe(`Fontes do Over em ${largura} px`, () => {
    test('vazio: explica, adiciona um texto colado e a fonte aparece', async ({ page }) => {
      const api = await abrirFontes(page, { largura, rotas: servidor([]).rotas });
      await expect(page.getByRole('heading', { level: 1, name: 'Assistente de IA' })).toBeVisible();
      await expect(page.getByText('Nenhuma fonte ainda')).toBeVisible();
      await capturar(page, `fontes-vazia-${largura}`);
      await page.getByRole('button', { name: 'Adicionar fontes' }).click();
      const f = folha(page);
      await expect(f.getByRole('button', { name: 'Enviar arquivo' })).toBeDisabled();
      await f.getByRole('radio', { name: 'Colar texto' }).click();
      await expect(f.getByText('Cole o texto.')).toBeVisible();
      await f.getByRole('textbox', { name: /^Nome/ }).fill('Meu método');
      await f.getByRole('textbox', { name: 'Texto', exact: true }).fill('Três séries nos isolados.');
      // Só onde o Over consulta: o Posts vai desmarcado no pedido (28/12).
      await expect(f.getByRole('group', { name: 'Usar em' }).getByRole('button')).toHaveText(['Treinos', 'Dietas']);
      // Sem a confirmação de uso nada sai, e o botão diz o porquê.
      await expect(f.getByText('Marque “Posso usar este material”.')).toBeVisible();
      await capturar(page, `fontes-colar-${largura}`);
      await f.getByRole('checkbox', { name: 'Posso usar este material' }).click();
      await f.getByRole('button', { name: 'Enviar texto' }).click();
      await expect(f).toHaveCount(0);
      await expect(page.getByText('Fonte adicionada.')).toBeVisible();
      await expect(cartao(page, 'Meu método')).toBeVisible();
      const corpo = api.pedidos.find((p) => p.caminho === '/agente/fontes/texto')?.corpo;
      expect(corpo).toMatchObject({ nome: 'Meu método', texto: 'Três séries nos isolados.', possoUsar: true, usarEmTreinos: true, usarEmDietas: true, usarEmPosts: false });
      expect((corpo as { pedidoId: string }).pedidoId).toMatch(/^[0-9a-f-]{36}$/);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('vários arquivos: aviso e créditos da imagem, recusas, e a nova tentativa repete o mesmo pedido', async ({ page }) => {
      const { s, rotas, novaFonte } = servidor([]);
      const pedidos: string[] = [];
      const corpos: string[] = [];
      let previsoes = 0;
      const api = await abrirFontes(page, {
        largura,
        rotas: {
          ...rotas,
          'POST /agente/fontes/previsao': (_p, r) => {
            previsoes += 1;
            if (previsoes === 3) return json(r, erroApi(422, 'Não achamos texto neste arquivo.', 'FONTE_ILEGIVEL', [{ field: 'arquivo', message: 'Não achamos texto neste arquivo.' }]).corpo, 422);
            return json(r, previsoes === 1 ? { ...s.previsao, tipo: 'DOCX', paginas: null } : { ...s.previsao, tipo: 'IMAGEM', precisaDoProvedor: true, paginas: null, creditosPrevistos: 3 });
          },
          'POST /agente/fontes': (_p, r) => {
            const corpo = r.request().postDataBuffer()?.toString('latin1') ?? '';
            corpos.push(corpo);
            pedidos.push(/name="pedidoId"\r\n\r\n([0-9a-f-]{36})/.exec(corpo)?.[1] ?? '');
            // A segunda falha uma vez: a pessoa tenta de novo.
            if (pedidos.length === 2) return json(r, erroApi(409, 'Já há 20 fontes sendo lidas. Espere terminarem.', 'FONTES_EM_ANDAMENTO').corpo, 409);
            return json(r, novaFonte());
          },
        },
      });
      await page.getByRole('button', { name: 'Adicionar fontes' }).click();
      const f = folha(page);
      await escolher(page, [arquivo('metodo.docx'), arquivo('quadro.png'), arquivo('em-branco.pdf'), arquivo('antigo.doc'), arquivo('grande.csv', 901 * 1024)]);
      await expect(f.getByText('Formato não aceito. Envie PDF, Word, Excel, CSV, JPG ou PNG.')).toBeVisible();
      await expect(f.getByText('A planilha pode ter no máximo 900 KB.')).toBeVisible();
      await expect(f.getByText('Não achamos texto neste arquivo.')).toBeVisible();
      await expect(f.getByText('1 arquivo vai inteiro ao provedor de IA')).toBeVisible();
      await expect(f.getByText(/nome, CPF, contato\. Previsto: 4 créditos de 130 disponíveis/)).toBeVisible();
      await f.getByRole('checkbox', { name: 'Posso usar este material' }).click();
      await capturar(page, `fontes-adicionar-${largura}`, true);
      await f.getByRole('button', { name: 'Enviar 2 arquivos' }).click();
      await expect(f.getByText('Já há 20 fontes sendo lidas. Espere terminarem.')).toBeVisible();
      await f.getByRole('button', { name: 'Enviar arquivo' }).click();
      await expect(page.getByText('2 fontes adicionadas.')).toBeVisible();
      expect(pedidos).toHaveLength(3);
      expect(pedidos[2]).toBe(pedidos[1]);
      expect(pedidos[0]).not.toBe(pedidos[1]);
      for (const c of corpos) expect(c).toMatch(/name="possoUsar"\r\n\r\ntrue/);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('leitura de imagem desligada e créditos que não bastam: o arquivo não vai, com o motivo', async ({ page }) => {
      const { s, rotas } = servidor([]);
      const api = await abrirFontes(page, { largura, rotas });
      await page.getByRole('button', { name: 'Adicionar fontes' }).click();
      const f = folha(page);
      Object.assign(s.previsao, { tipo: 'IMAGEM', precisaDoProvedor: true, paginas: null, creditosPrevistos: 3, envioPermitido: false });
      await escolher(page, [arquivo('quadro.png')]);
      await expect(f.getByText(/A leitura de imagem e de PDF escaneado está desligada/)).toBeVisible();
      await expect(f.getByText('Nenhum destes arquivos pode ser enviado.')).toBeVisible();
      await capturar(page, `fontes-envio-desligado-${largura}`);
      Object.assign(s.previsao, { envioPermitido: true, creditosDisponiveis: 1 });
      await escolher(page, [arquivo('outro.png')]);
      await expect(f.getByText('Seus créditos de IA não bastam: a leitura pede 2 e há 1.')).toBeVisible();
      // Um cabe, os dois juntos não.
      Object.assign(s.previsao, { creditosDisponiveis: 3 });
      await escolher(page, [arquivo('a.png'), arquivo('b.png')]);
      await expect(f.getByText('Seus créditos não bastam para ler todos. Tire algum arquivo.')).toBeVisible();
      await f.getByRole('button', { name: 'Tirar b.png' }).click();
      await expect(f.getByText('Marque “Posso usar este material”.')).toBeVisible();
      // Sair com arquivo escolhido pergunta antes.
      await f.getByRole('button', { name: 'Cancelar' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Sair sem enviar' }).click();
      await expect(f).toHaveCount(0);
      expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/agente/fontes')).toEqual([]);
    });

    for (const tema of ['CLARO', 'ESCURO'] as const) {
      test(`lista e detalhe: conferir, corrigir o trecho, renomear, usos e excluir (${tema.toLowerCase()})`, async ({ page }) => {
        const { s, rotas } = servidor();
        const api = await abrirFontes(page, { largura, tema, rotas });
        await expect(cartao(page, 'Método de hipertrofia')).toBeVisible();
        await expect(page.getByText('4 de 100 fontes · 36.400 de 3.000.000 caracteres')).toBeVisible();
        await capturar(page, `fontes-lista-${largura}-${tema}`, true);
        const d = await abrirDetalhe(page, largura, 'Método de hipertrofia');
        await expect(d.getByText('Tirado antes de guardar: 2 CPFs, 1 e-mail e 3 nomes de alunos.')).toBeVisible();
        await expect(d.getByText(/^Nomes a conferir: Marina\./)).toBeVisible();
        await expect(d.getByText('Não usado pelo Over', { exact: true })).toHaveCount(1);
        await expect(d.getByText('Conferir: Marina', { exact: true })).toHaveCount(1);
        await capturar(page, `fontes-detalhe-${largura}-${tema}`, true);

        await d.getByRole('button', { name: 'Editar Exemplo de caso' }).click();
        const edicao = page.getByRole('dialog', { name: /^Editar trecho/ });
        const texto = edicao.getByRole('textbox', { name: 'Texto', exact: true });
        await texto.fill('A pessoa começou com três treinos por semana.');
        await capturar(page, `fontes-trecho-${largura}-${tema}`);
        // Outra pessoa mudou antes: o que foi digitado fica, e salvar de novo leva a versão nova.
        s.trechos[1].versao = 5;
        await edicao.getByRole('button', { name: 'Salvar trecho' }).click();
        await expect(edicao.getByText(/mudou em outro lugar/)).toBeVisible();
        await expect(texto).toHaveValue('A pessoa começou com três treinos por semana.');
        await edicao.getByRole('button', { name: 'Salvar trecho' }).click();
        await expect(edicao).toHaveCount(0);
        await expect(d.getByText('A pessoa começou com três treinos por semana.')).toBeVisible();
        await expect(d.getByText(/^Nomes a conferir/)).toHaveCount(0);

        await d.getByRole('button', { name: /^Mais ações de/ }).click();
        await page.getByRole('button', { name: 'Renomear' }).click();
        const renomear = page.getByRole('dialog', { name: 'Renomear fonte' });
        await renomear.getByRole('textbox', { name: 'Nome' }).fill('');
        await renomear.getByRole('button', { name: 'Salvar nome' }).click();
        await expect(renomear.getByText('Escreva o nome.')).toBeVisible();
        await renomear.getByRole('textbox', { name: 'Nome' }).fill('Método revisado');
        await renomear.getByRole('button', { name: 'Salvar nome' }).click();
        await expect(renomear).toHaveCount(0);

        const novo = detalheDe(page, largura, 'Método revisado');
        // Dois toques seguidos: o segundo leva a versão que o primeiro devolveu.
        await novo.getByRole('button', { name: 'Dietas' }).click();
        await novo.getByRole('switch', { name: 'Ligada' }).click();
        await expect.poll(() => s.lista[0]).toMatchObject({ nome: 'Método revisado', usarEmTreinos: true, usarEmDietas: false, usarEmPosts: false, ligada: false, versao: 5 });

        await novo.getByRole('button', { name: /^Mais ações de/ }).click();
        await page.getByRole('button', { name: /^Excluir/ }).click();
        await capturar(page, `fontes-excluir-${largura}-${tema}`);
        await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir fonte' }).click();
        await expect(page.getByText('Fonte excluída.')).toBeVisible();
        await expect(cartao(page, 'Método revisado')).toHaveCount(0);
        expect(await semRolagemLateral(page)).toBe(true);
        expect(api.errosDaPagina).toEqual([]);
      });
    }

    test('lendo e falhou: diz o que houve, e a lista se atualiza sozinha quando a leitura termina', async ({ page }) => {
      const { s, rotas } = servidor();
      await abrirFontes(page, { largura, rotas });
      const d = await abrirDetalhe(page, largura, 'Foto_do_quadro');
      await expect(d.getByText('Lendo o arquivo')).toBeVisible();
      await capturar(page, `fontes-lendo-${largura}`);
      Object.assign(s.lista[1], { situacao: 'PRONTA', resumo: 'Resumo que chegou depois.', versao: 2 });
      await expect(d.getByText('Resumo que chegou depois.')).toBeVisible({ timeout: 15_000 });
      await expect(d.getByRole('heading', { name: 'Texto lido · 4 trechos' })).toBeVisible();
      if (largura < 1280) await d.getByRole('button', { name: 'Fechar' }).click();
      const falhou = await abrirDetalhe(page, largura, 'Apostila escaneada');
      await expect(falhou.getByText('Não deu para ler')).toBeVisible();
      await capturar(page, `fontes-falhou-${largura}`);
    });

    test('pergunta pronta abre o chat já escrita, e quem envia é a pessoa', async ({ page }) => {
      const api = await abrirFontes(page, { largura, rotas: servidor().rotas });
      const d = await abrirDetalhe(page, largura, 'Método de hipertrofia');
      await d.getByRole('button', { name: 'Perguntar: Quando devo subir a carga?' }).click();
      await expect(painel(page, largura)).toBeVisible();
      await expect(campo(page)).toHaveValue('Quando devo subir a carga?');
      await capturar(page, `fontes-pergunta-${largura}`);
      expect(api.pedidos.filter((p) => p.caminho.startsWith('/agente/conversas'))).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('quem só vê não adiciona nem muda nada', async ({ page }) => {
      await abrirFontes(page, { largura, permissoes: PERMISSOES, rotas: servidor().rotas });
      const d = await abrirDetalhe(page, largura, 'Método de hipertrofia');
      await expect(d.getByRole('heading', { name: 'Texto lido · 4 trechos' })).toBeVisible();
      await expect(page.getByRole('switch')).toHaveCount(0);
      await expect(d.getByText('Nomes a conferir: Marina.', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Adicionar|^Editar|^Mais ações de/ })).toHaveCount(0);
      await capturar(page, `fontes-leitura-${largura}`);
    });

    test('erro ao carregar oferece tentar de novo', async ({ page }) => {
      let falhar = true;
      await abrirFontes(page, { largura, rotas: { 'GET /agente/fontes': (_p, r) => (falhar ? json(r, erroApi(500, 'Erro interno.').corpo, 500) : json(r, LISTA)) } });
      await expect(page.getByText(/Não foi possível carregar as fontes/)).toBeVisible();
      await capturar(page, `fontes-erro-${largura}`);
      falhar = false;
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(cartao(page, 'Método de hipertrofia')).toBeVisible();
    });

    test('Aparência do Over guarda o jeito de responder, e o voltar traz as fontes', async ({ page }) => {
      await abrirFontes(page, { largura, rotas: servidor().rotas });
      await page.getByRole('button', { name: 'Aparência do Over' }).click();
      await expect(page).toHaveURL(/ver=aparencia/);
      await expect(page.getByRole('radio', { name: 'Direto' })).toBeChecked();
      await capturar(page, `fontes-aparencia-${largura}`);
      // Com alteração não salva, o voltar pergunta antes.
      await page.getByRole('radio', { name: 'Parceiro' }).click();
      await page.getByTestId('configuracao-do-agente').getByRole('button', { name: 'Voltar', exact: true }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Sair sem salvar' }).click();
      await expect(cartao(page, 'Método de hipertrofia')).toBeVisible();
      await page.getByRole('button', { name: 'Aparência do Over' }).click();
      await expect(page.getByRole('radio', { name: 'Direto' })).toBeChecked();
      await page.goBack();
      await expect(cartao(page, 'Método de hipertrofia')).toBeVisible();
    });
  });
}

test('desligado no meio do uso: avisa e a conversa não abre', async ({ page }) => {
  await abrirFontes(page, { largura: 1280, rotas: { 'GET /agente/fontes': erroApi(503, 'O assistente está desligado no momento.', 'AGENTE_INDISPONIVEL') } });
  await expect(page.getByText('O assistente está desligado no momento.').first()).toBeVisible();
});

test('suspensa no envio: um aviso só, os outros arquivos não vão, e o que foi escolhido fica', async ({ page }) => {
  const api = await abrirFontes(page, { largura: 1280, rotas: { ...servidor([]).rotas, 'POST /agente/fontes': erroApi(409, 'O assistente está suspenso no momento. Você continua podendo fazer tudo pelas telas.', 'AGENTE_SUSPENSO') } });
  await page.getByRole('button', { name: 'Adicionar fontes' }).click();
  const f = folha(page);
  await escolher(page, [arquivo('a.pdf'), arquivo('b.pdf')]);
  await f.getByRole('checkbox', { name: 'Posso usar este material' }).click();
  await f.getByRole('button', { name: 'Enviar 2 arquivos' }).click();
  await expect(f.getByText(/O assistente está suspenso no momento/)).toHaveCount(1);
  await expect(f.getByRole('button', { name: 'Enviar 2 arquivos' })).toBeEnabled();
  await capturar(page, 'fontes-suspensa-1280');
  expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/agente/fontes')).toHaveLength(1);
});

test('mudança recusada por outra versão recarrega e avisa', async ({ page }) => {
  const { s, rotas } = servidor();
  await abrirFontes(page, { largura: 1280, rotas });
  const chave = page.getByRole('switch', { name: 'Ligada: Método de hipertrofia' });
  await expect(chave).toBeChecked();
  s.lista[0].versao = 9;
  await chave.click();
  await expect(page.getByText('Esta fonte mudou em outro lugar. Recarregamos para você conferir.')).toBeVisible();
  await expect(chave).toBeChecked();
});

test('no limite de 100 o botão diz o motivo, e a busca acha pelo nome', async ({ page }) => {
  const { rotas } = servidor([METODO, ...Array.from({ length: 99 }, (_, i) => fonte(0, { id: `50000000-0000-4000-8000-0000000000${String(i).padStart(2, '0')}`, nome: `Apostila ${i + 1}` }))]);
  await abrirFontes(page, { largura: 1280, rotas });
  await expect(page.getByRole('button', { name: 'Adicionar fontes' })).toBeDisabled();
  await expect(page.getByText('O limite é de 100 fontes. Exclua uma para adicionar outra.')).toBeVisible();
  await capturar(page, 'fontes-limite-1280');
  await page.getByRole('textbox', { name: 'Buscar fonte' }).fill('metodo');
  await expect(page.getByRole('list', { name: 'Fontes' }).getByRole('listitem')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Buscar fonte' }).fill('nada disso');
  await expect(page.getByText('Nenhuma fonte encontrada')).toBeVisible();
});

for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`sem rolagem lateral nem faixa vazia em ${largura} px (${tema.toLowerCase()})`, async ({ page }) => {
      await abrirFontes(page, { largura, tema, rotas: servidor().rotas });
      await expect(cartao(page, 'Método de hipertrofia')).toBeVisible();
      if (largura >= 1280) {
        await expect(page.getByTestId('detalhe-da-fonte').getByRole('heading', { name: 'Texto lido · 4 trechos' })).toBeVisible();
        // A lista e o detalhe enchem a área e terminam juntos.
        const tela = page.getByTestId('configuracao-do-agente');
        const [area, lista, detalhe] = await Promise.all([tela, tela.getByTestId('cartao').filter({ has: page.getByRole('list', { name: 'Fontes' }) }), page.getByTestId('detalhe-da-fonte')].map(async (l) => (await l.boundingBox())!));
        expect(Math.abs(detalhe.x + detalhe.width - (area.x + area.width))).toBeLessThanOrEqual(1);
        expect(Math.abs(lista.x - area.x)).toBeLessThanOrEqual(1);
        expect(lista.y + lista.height).toBeGreaterThanOrEqual(detalhe.y + detalhe.height - 1);
      }
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `fontes-larguras-${largura}-${tema}`);
    });
  }
}
