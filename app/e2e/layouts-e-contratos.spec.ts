import { expect, test, type Page } from '@playwright/test';

import type { ContratoDaConsultoriaResumo, ContratoResumo, ModeloDeContrato } from '../src/api/contratos';
import type { LayoutDeEnvio, LayoutRequest } from '../src/api/layouts';
import type { AlunoDetalhe } from '../src/api/tipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import {
  arquivoPdf, capturar, COM_CAPTURAS, contrato, dentroDaColuna, detalheDoContrato, layout, paginaPng, TEMAS, usarTema,
} from './layouts-e-contratos-falsos';

/**
 * Telas novas do lote de 08/12 (Layouts e Contratos 2.0), lado do treinador, em 390 e 1280 px:
 * - Negócio › Layouts: lista, filtro "Tipo de envio", editar layout de WhatsApp (tag pelo painel, prévia do balão, salvar)
 *   e de e-mail (editor rico, assunto, prévia), conflito de edição que mantém o texto digitado e só leitura (`LAYOUT_LER`).
 * - Contratos: aba "Contratos enviados" (`GET /contratos`), editor de modelo (editor rico, painel de tags, "Importar" com Word,
 *   PDF e Colar texto) e o
 *   leitor do PDF (`VisualizadorPdf`, páginas em PNG) na ficha do aluno.
 * Capturas com `E2E_CAPTURAS` (fora do git). Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const LARGURAS = [390, 1280] as const;
const PERM_LAYOUTS = [...PERMISSOES_TREINADOR, 'LAYOUT_LER', 'LAYOUT_ALTERAR'];
const PERM_CONTRATOS = [...PERMISSOES_TREINADOR, 'CONTRATO_LER', 'CONTRATO_ALTERAR'];

// ================================================================ Layouts

const LAYOUT_WHATS = layout(1, { nome: 'Parabéns no WhatsApp', padrao: true, conteudo: 'Feliz aniversário, #PESSOA.PRIMEIRO_NOME#!' });
const LAYOUT_EMAIL = layout(2, {
  nome: 'Boas-vindas por e-mail', tipoLayout: 'BOAS_VINDAS_ACESSO', tipoEnvio: 'EMAIL', assunto: 'Bem-vindo à #CONSULTORIA.NOME#',
  conteudo: '<p>Olá, <strong>#PESSOA.PRIMEIRO_NOME#</strong>. Seu acesso está liberado.</p>',
});
const LAYOUT_INATIVO = layout(3, { nome: 'Cobrança antiga', tipoLayout: 'COBRANCA', ativo: false });

async function abrirLayouts(page: Page, largura: number, o: { permissoes?: string[]; rotas?: RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  const todos = [LAYOUT_WHATS, LAYOUT_EMAIL, LAYOUT_INATIVO];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? PERM_LAYOUTS })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    // O filtro é do servidor: a falsa aplica tipo de envio e situação como a API.
    'GET /layouts': (p, r) => {
      const envio = p.busca.get('tipoEnvio');
      const ativo = p.busca.get('ativo');
      return json(r, todos.filter((l) => (!envio || l.tipoEnvio === envio) && (ativo === null || String(l.ativo) === ativo)));
    },
    'PUT /layouts/{id}': (p, r) => {
      const c = p.corpo as LayoutRequest;
      const atual = todos.find((l) => p.caminho.endsWith(l.id))!;
      return json(r, { ...atual, ...c, versao: atual.versao + 1 } satisfies LayoutDeEnvio);
    },
    ...o.rotas,
  });
  await page.goto('/treinador/layouts');
  await expect(page.getByRole('heading', { level: 1, name: 'Layouts' })).toBeVisible();
  return api;
}

/**
 * O "Voltar" do editor. No celular o `Cabecalho` também traz a seta automática de voltar, com o mesmo nome acessível
 * "Voltar" (outro destino): o do editor é o que tem o texto.
 */
const voltarDoEditor = (page: Page) => page.getByRole('button', { name: 'Voltar', exact: true }).filter({ hasText: 'Voltar' }).click();

/** Abre o layout pela linha da tabela (no celular a linha vira cartão, com o mesmo nome acessível). */
async function abrirLayout(page: Page, nome: string) {
  await page.getByRole('button', { name: `Abrir layout ${nome}` }).click();
}

for (const largura of LARGURAS) {
  test.describe(`Layouts em ${largura} px`, () => {
    test('filtro "Tipo de envio" vai ao servidor; layout de e-mail abre no editor rico com assunto e prévia', async ({ page }) => {
      const api = await abrirLayouts(page, largura);
      await expect(page.getByText('Parabéns no WhatsApp')).toBeVisible();
      await expect(page.getByText('Cobrança antiga')).toHaveCount(0);

      await page.getByRole('button', { name: 'Tipo de envio: Todos. Escolher.' }).click();
      await page.getByRole('dialog').getByRole('radio', { name: 'E-mail', exact: true }).click();
      await expect(page.getByText('Parabéns no WhatsApp')).toHaveCount(0);
      await expect(page.getByText('Boas-vindas por e-mail')).toBeVisible();
      await expect(page.getByRole('button', { name: /Remover filtro Envio: E-mail/ })).toBeVisible();
      expect(api.pedidos.some((p) => p.caminho === '/layouts' && p.busca.get('tipoEnvio') === 'EMAIL')).toBe(true);

      await abrirLayout(page, 'Boas-vindas por e-mail');
      await expect(page.getByRole('heading', { level: 1, name: 'Editar layout' })).toBeVisible();
      await expect(page.getByLabel('Assunto sugerido')).toHaveValue('Bem-vindo à #CONSULTORIA.NOME#');
      await expect(page.getByRole('textbox', { name: 'Conteúdo do e-mail' })).toContainText('Seu acesso está liberado.');
      await expect(page.getByText('Prévia do e-mail')).toBeVisible();
      await expect(page.getByLabel('Mensagem do WhatsApp')).toHaveCount(0);
      // Voltar sem mexer não pergunta nada.
      await voltarDoEditor(page);
      await expect(page.getByRole('heading', { level: 1, name: 'Layouts' })).toBeVisible();
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('editar WhatsApp: tag pelo painel na posição do cursor, balão de prévia com o exemplo e salvar com a versão', async ({ page }) => {
      const api = await abrirLayouts(page, largura);
      await abrirLayout(page, 'Parabéns no WhatsApp');
      await expect(page.getByRole('heading', { level: 1, name: 'Editar layout' })).toBeVisible();
      const mensagem = page.getByLabel('Mensagem do WhatsApp');
      await expect(mensagem).toHaveValue('Feliz aniversário, #PESSOA.PRIMEIRO_NOME#!');
      await expect(page.getByText('Prévia no WhatsApp')).toBeVisible();
      await expect(page.getByText('Feliz aniversário, Mariana!')).toBeVisible();

      // Cursor no meio do texto (antes do "!"): a tag entra ali, não no fim.
      await mensagem.fill('Parabéns, !');
      await mensagem.press('End');
      await mensagem.press('ArrowLeft');
      // 11/12: no celular a coluna de tags vira o "Inserir tag" da barra, que abre a mesma lista numa folha.
      if (largura < 1000) await page.getByRole('button', { name: 'Inserir tag', exact: true }).click();
      await page.getByRole('button', { name: 'Inserir tag #PESSOA.PRIMEIRO_NOME#: Primeiro nome da pessoa' }).click();
      await expect(mensagem).toHaveValue('Parabéns, #PESSOA.PRIMEIRO_NOME#!');
      await expect(page.getByText('Parabéns, Mariana!', { exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'Salvar layout' }).click();
      await expect(page.getByText('Layout salvo.')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: 'Layouts' })).toBeVisible();
      const put = api.pedidos.find((p) => p.metodo === 'PUT');
      expect(put?.caminho).toBe(`/layouts/${LAYOUT_WHATS.id}`);
      expect(put?.corpo).toMatchObject({ conteudo: 'Parabéns, #PESSOA.PRIMEIRO_NOME#!', tipoEnvio: 'WHATSAPP', versao: 1, padrao: true });
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('conflito de edição (409): o texto digitado fica; "Recarregar versão atual" traz a do servidor', async ({ page }) => {
      const doServidor: LayoutDeEnvio = { ...LAYOUT_WHATS, conteudo: 'Texto que outra pessoa salvou.', versao: 2 };
      const api = await abrirLayouts(page, largura, {
        rotas: {
          'PUT /layouts/{id}': erroApi(409, 'O layout foi alterado por outra pessoa.', 'CONFLITO_EDICAO'),
          'GET /layouts/{id}': { corpo: doServidor },
        },
      });
      await abrirLayout(page, 'Parabéns no WhatsApp');
      const mensagem = page.getByLabel('Mensagem do WhatsApp');
      await mensagem.fill('Meu texto novo, que não pode sumir.');
      await page.getByRole('button', { name: 'Salvar layout' }).click();
      await expect(page.getByText('Outra pessoa alterou este layout enquanto você editava.', { exact: false })).toBeVisible();
      await expect(mensagem).toHaveValue('Meu texto novo, que não pode sumir.');
      // Continua no editor, sem tentar de novo sozinho.
      await expect(page.getByRole('heading', { level: 1, name: 'Editar layout' })).toBeVisible();
      expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(1);
      expect(api.pedidos.find((p) => p.metodo === 'PUT')?.corpo).toMatchObject({ versao: 1 });

      await page.getByRole('button', { name: 'Recarregar versão atual' }).click();
      await expect(mensagem).toHaveValue('Texto que outra pessoa salvou.');
      await expect(page.getByText('Outra pessoa alterou este layout enquanto você editava.', { exact: false })).toHaveCount(0);
      expect(api.pedidos.some((p) => p.metodo === 'GET' && p.caminho === `/layouts/${LAYOUT_WHATS.id}`)).toBe(true);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('só LAYOUT_LER: sem criar, tornar padrão nem excluir; o editor abre só para ler e nada é gravado', async ({ page }) => {
      const api = await abrirLayouts(page, largura, { permissoes: [...PERMISSOES_TREINADOR, 'LAYOUT_LER'] });
      await expect(page.getByText('Parabéns no WhatsApp')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Novo layout' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Tornar padrão/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Excluir/ })).toHaveCount(0);

      await abrirLayout(page, 'Parabéns no WhatsApp');
      await expect(page.getByRole('button', { name: 'Salvar layout' })).toHaveCount(0);
      await expect(page.getByLabel('Mensagem do WhatsApp')).not.toBeEditable();
      await expect(page.getByText('Ativo · padrão')).toBeVisible();
      // 11/12: no celular a lista de tags fica atrás do "Inserir tag" da barra, desabilitado como ela.
      await expect(largura < 1000
        ? page.getByRole('button', { name: 'Inserir tag', exact: true })
        : page.getByRole('button', { name: 'Inserir tag #PESSOA.PRIMEIRO_NOME#: Primeiro nome da pessoa' })).toBeDisabled();
      await voltarDoEditor(page);
      await expect(page.getByRole('heading', { level: 1, name: 'Layouts' })).toBeVisible();
      expect(api.pedidos.filter((p) => p.metodo !== 'GET' && p.caminho !== '/auth/refresh')).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

// ================================================================ Contratos: tela da consultoria

const ID_ALUNO = 'a0000000-0000-4000-8000-000000000002';

const enviado = (n: number, p: Partial<ContratoDaConsultoriaResumo>): ContratoDaConsultoriaResumo => ({
  id: `k0000000-0000-4000-8000-00000000020${n}`, alunoId: ID_ALUNO, alunoNome: 'Aluno Teste', titulo: 'Prestação de serviço',
  origem: 'MODELO', signatario: 'ALUNO', situacao: 'PENDENTE', geradoEm: '2026-12-01T15:00:00Z', prazoAte: '2026-12-15T02:59:59Z',
  assinadoEm: null, ...p,
});
const ENVIADOS = [
  enviado(1, {}),
  enviado(2, { alunoNome: 'Bruna Exemplo', titulo: 'Contrato anual', situacao: 'ASSINADO', prazoAte: null, assinadoEm: '2026-12-03T17:00:00Z' }),
  enviado(3, { alunoNome: 'Carlos Fictício', titulo: 'Contrato do responsável', signatario: 'RESPONSAVEL', situacao: 'CANCELADO', prazoAte: null }),
];

const MODELO: ModeloDeContrato = {
  id: 'm0000000-0000-4000-8000-000000000101', nome: 'Prestação de serviço', modalidadeSugerida: null, arquivadoEm: null, versao: 0,
  atualizadoEm: '2026-12-01T15:00:00Z', texto: '<p>Contratante: <strong>#ALUNO.NOME#</strong>, CPF #ALUNO.CPF#.</p>',
};

async function abrirContratos(page: Page, largura: number, o: { modelos?: ModeloDeContrato[]; rotas?: RespostasApi; permissoes?: string[] } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? PERM_CONTRATOS, contratosHabilitados: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria/contratos': { corpo: { prazoDias: null } },
    'GET /contratos/modelos': { corpo: o.modelos ?? [MODELO] },
    'GET /contratos': (p, r) => {
      const situacao = p.busca.get('situacao');
      const termo = (p.busca.get('busca') ?? '').toLowerCase();
      return json(r, ENVIADOS.filter((c) => (!situacao || c.situacao === situacao)
        && (!termo || `${c.alunoNome} ${c.titulo}`.toLowerCase().includes(termo))));
    },
    'POST /contratos/modelos': (p, r) => json(r, { ...MODELO, id: 'm0000000-0000-4000-8000-000000000109', ...(p.corpo as object) }, 201),
    ...o.rotas,
  });
  await page.goto('/treinador/contratos');
  await expect(page.getByRole('heading', { level: 1, name: 'Contratos' })).toBeVisible();
  return api;
}

for (const largura of LARGURAS) {
  test.describe(`Contratos (tela da consultoria) em ${largura} px`, () => {
    test('aba "Contratos enviados": lista da consultoria, filtro de situação e busca no servidor, vazio por filtro', async ({ page }) => {
      const api = await abrirContratos(page, largura);
      await expect(page.getByRole('tab', { name: 'Contratos enviados', selected: true })).toBeVisible();
      await expect(page.getByText('Bruna Exemplo')).toBeVisible();
      await expect(page.getByText('Carlos Fictício')).toBeVisible();
      // 15/12 (3dedcac6b, `docs/planos/contratos-telas-14-12.md`): a ação da linha é o ícone "Abrir na ficha: <título> de <aluno>".
      await expect(page.getByRole('button', { name: 'Abrir na ficha: Prestação de serviço de Aluno Teste' })).toBeVisible();

      await page.getByRole('radio', { name: 'Assinados' }).click();
      await expect(page.getByText('Carlos Fictício')).toHaveCount(0);
      await expect(page.getByText('Bruna Exemplo')).toBeVisible();
      expect(api.pedidos.some((p) => p.caminho === '/contratos' && p.busca.get('situacao') === 'ASSINADO')).toBe(true);

      await page.getByLabel('Buscar por aluno ou título').fill('ninguém');
      await expect(page.getByText('Nenhum contrato encontrado com estes filtros.')).toBeVisible();
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('aba "Contratos enviados": erro da API com "Tentar de novo"', async ({ page }) => {
      let falhar = true;
      await abrirContratos(page, largura, {
        rotas: { 'GET /contratos': (_p, r) => (falhar ? json(r, erroApi(500, 'Erro interno no servidor.').corpo, 500) : json(r, ENVIADOS)) },
      });
      await expect(page.getByText('Erro interno no servidor.')).toBeVisible();
      falhar = false;
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(page.getByText('Bruna Exemplo')).toBeVisible();
    });

    test('editor de modelo: tag pelo painel, prévia, importar Word (422 e sucesso) e salvar', async ({ page }) => {
      let docx = 0;
      const api = await abrirContratos(page, largura, {
        modelos: [],
        rotas: {
          'POST /contratos/modelos/importar-docx': (_p, r) => (docx++ === 0
            ? json(r, erroApi(422, 'O arquivo não é um documento Word válido.', 'DOCX_INVALIDO').corpo, 422)
            : json(r, { nomeSugerido: 'Contrato importado', html: '<p>Cláusula importada do Word para #ALUNO.NOME#.</p>' })),
        },
      });
      await page.getByRole('tab', { name: 'Modelos e regras' }).click();
      await page.getByRole('button', { name: 'Novo modelo em branco' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Novo modelo de contrato' })).toBeVisible();

      // Importar › Word: o 422 vira erro na folha, sem trocar o texto; o segundo arquivo preenche o texto e o nome sugerido.
      const escolherDocx = async () => {
        const seletor = page.waitForEvent('filechooser');
        await page.getByRole('button', { name: 'Word (.docx)', exact: true }).click();
        await (await seletor).setFiles({
          name: 'contrato.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('PK fictício'),
        });
      };
      await page.getByRole('button', { name: 'Importar', exact: true }).click();
      await escolherDocx();
      await expect(page.getByText('O arquivo não é um documento Word válido.')).toBeVisible();
      await escolherDocx();
      // Prévia do que foi lido antes de trocar o texto do editor.
      await expect(page.getByText('Confira o texto lido do documento Word antes de trazer.')).toBeVisible();
      await expect(page.getByText('Cláusula importada do Word para #ALUNO.NOME#.')).toBeVisible();
      await page.getByRole('button', { name: 'Trazer para o editor' }).click();
      await expect(page.getByText('Documento Word importado.')).toBeVisible();
      await expect(page.getByLabel('Nome do modelo')).toHaveValue('Contrato importado');
      await expect(page.getByRole('textbox', { name: 'Texto do contrato' })).toContainText('Cláusula importada do Word');
      expect(api.pedidos.filter((p) => p.caminho === '/contratos/modelos/importar-docx')).toHaveLength(2);

      // Tag pelo painel no modo código (no visual, o cursor do contentEditable não é confiável no teste).
      await page.getByRole('button', { name: 'Alternar para código HTML' }).click();
      const codigo = page.getByLabel('Texto do contrato');
      // Cursor antes do `</p>`: a tag entra dentro do parágrafo, na posição do cursor.
      await codigo.fill('<p>Valor total: </p>');
      await codigo.press('End');
      for (let i = 0; i < 4; i += 1) await codigo.press('ArrowLeft');
      // No estreito (14/12, pedido B) as tags vêm pelo "Inserir tag" da barra do editor; no largo, pela coluna de tags.
      const inserirTag = page.getByRole('button', { name: 'Inserir tag', exact: true });
      if (await inserirTag.count()) await inserirTag.click();
      await page.getByRole('button', { name: 'Inserir tag #CONTRATACAO.VALOR_TOTAL#: Valor total do contrato' }).click();
      await expect(codigo).toHaveValue('<p>Valor total: #CONTRATACAO.VALOR_TOTAL#</p>');

      // Prévia com dados de exemplo (na tela estreita, aba "Prévia").
      const abaPrevia = page.getByRole('tab', { name: 'Prévia' });
      if (await abaPrevia.count()) await abaPrevia.click();
      await expect(page.getByText('Prévia com dados de exemplo')).toBeVisible();
      // A tag não aparece crua na prévia (a coluna de tags, que agora fica à vista, mostra o código de propósito).
      await expect(page.getByTestId('visualizador-do-contrato').getByText('#CONTRATACAO.VALOR_TOTAL#')).toHaveCount(0);

      await page.getByRole('button', { name: 'Salvar modelo' }).click();
      await expect(page.getByText('Modelo salvo.')).toBeVisible();
      const post = api.pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/contratos/modelos');
      expect(post?.corpo).toMatchObject({ nome: 'Contrato importado' });
      expect((post?.corpo as { texto: string }).texto).toBe('<p>Valor total: #CONTRATACAO.VALOR_TOTAL#</p>');
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('"Importar": menu com Word, PDF e Colar texto; PDF escaneado avisa, PDF com texto mostra a prévia e troca; colar com título, lista e tag', async ({ page }) => {
      let pdf = 0;
      const api = await abrirContratos(page, largura, {
        modelos: [],
        rotas: {
          'POST /contratos/modelos/importar-pdf': (_p, r) => (pdf++ === 0
            ? json(r, erroApi(422, 'Este PDF é uma imagem (foi digitalizado ou escaneado) e não tem texto para trazer. Use o arquivo Word original ou copie e cole o texto.', 'PDF_SEM_TEXTO').corpo, 422)
            : json(r, { nomeSugerido: 'Contrato do PDF', html: '<h2>CONTRATO DO PDF</h2><p>Texto lido do PDF para #ALUNO.NOME#.</p>' })),
        },
      });
      await page.getByRole('tab', { name: 'Modelos e regras' }).click();
      await page.getByRole('button', { name: 'Novo modelo em branco' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Novo modelo de contrato' })).toBeVisible();

      await page.getByRole('button', { name: 'Importar', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Importar texto do contrato' })).toBeVisible();
      for (const opcao of ['Word (.docx)', 'PDF', 'Colar texto']) await expect(page.getByRole('button', { name: opcao, exact: true })).toBeVisible();

      const escolherPdf = async () => {
        const seletor = page.waitForEvent('filechooser');
        await page.getByRole('button', { name: 'PDF', exact: true }).click();
        await (await seletor).setFiles({ name: 'contrato.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 fictício') });
      };
      await escolherPdf();
      await expect(page.getByText('Este PDF é uma imagem (foi digitalizado ou escaneado)', { exact: false })).toBeVisible();
      await escolherPdf();
      await expect(page.getByText('Confira o texto lido do PDF antes de trazer.')).toBeVisible();
      await expect(page.getByText('Texto lido do PDF para #ALUNO.NOME#.')).toBeVisible();
      await page.getByRole('button', { name: 'Trazer para o editor' }).click();
      await expect(page.getByText('Texto do PDF importado.')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Importar texto do contrato' })).toHaveCount(0);
      await expect(page.getByLabel('Nome do modelo')).toHaveValue('Contrato do PDF');
      await expect(page.getByRole('textbox', { name: 'Texto do contrato', exact: true })).toContainText('Texto lido do PDF');
      expect(api.pedidos.filter((p) => p.caminho === '/contratos/modelos/importar-pdf')).toHaveLength(2);

      // Colar texto: prévia ao vivo; o texto já mudou, então "Trazer para o editor" pergunta antes de substituir.
      await page.getByRole('button', { name: 'Importar', exact: true }).click();
      await page.getByRole('button', { name: 'Colar texto', exact: true }).click();
      await page.getByLabel('Texto do contrato colado').fill('CLÁUSULAS\n- Pagamento mensal\n- Treino para #ALUNO.NOME#');
      await expect(page.getByText('Pagamento mensal', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Trazer para o editor' }).click();
      await expect(page.getByText('Substituir o texto do contrato?')).toBeVisible();
      await page.getByRole('button', { name: 'Substituir texto' }).click();
      await expect(page.getByText('Texto colado no editor.')).toBeVisible();
      await page.getByRole('button', { name: 'Alternar para código HTML' }).click();
      await expect(page.getByLabel('Texto do contrato', { exact: true })).toHaveValue(
        '<h2>CLÁUSULAS</h2><ul><li>Pagamento mensal</li><li>Treino para #ALUNO.NOME#</li></ul>',
      );
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('só leitura (sem CONTRATO_ALTERAR): o modelo abre sem o botão "Importar"', async ({ page }) => {
      await abrirContratos(page, largura, { permissoes: [...PERMISSOES_TREINADOR, 'CONTRATO_LER'] });
      await page.getByRole('tab', { name: 'Modelos e regras' }).click();
      await page.getByRole('button', { name: 'Ver modelo Prestação de serviço' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Modelo de contrato' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Importar', exact: true })).toHaveCount(0);
    });
  });
}

// Guarda do defeito visto na captura de 390 px (corrigido): a barra de ações do editor de modelo precisa quebrar linha e o
// "Salvar modelo" ficar inteiro na tela (`EditorModeloDeContrato.tsx`, `acoesBarra`).
test('390: "Salvar modelo" do editor de modelo inteiro na tela', async ({ page }) => {
  await abrirContratos(page, 390, { modelos: [] });
  await page.getByRole('tab', { name: 'Modelos e regras' }).click();
  await page.getByRole('button', { name: 'Novo modelo em branco' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Novo modelo de contrato' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salvar modelo' })).toBeInViewport({ ratio: 1, timeout: 3000 });
});

// ================================================================ Contratos: leitor do PDF na ficha

const FICHA: AlunoDetalhe = {
  id: ID_ALUNO, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const CONTRATO_PDF: ContratoResumo = contrato(1, ID_ALUNO, { titulo: 'Contrato em PDF', origem: 'PDF' });

async function abrirFichaComPdf(page: Page, largura: number, rotas: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 1000 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERM_CONTRATOS, pagamentosHabilitados: false, contratosHabilitados: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ID_ALUNO}`]: { corpo: FICHA },
    'GET /responsaveis': { corpo: [] },
    'GET /questionarios/opcoes': { corpo: [] },
    [`GET /alunos/${ID_ALUNO}/anamneses`]: { corpo: [] },
    [`GET /alunos/${ID_ALUNO}/lesoes`]: { corpo: [] },
    [`GET /alunos/${ID_ALUNO}/contratos`]: { corpo: [CONTRATO_PDF] },
    'GET /contratos/modelos': { corpo: [MODELO] },
    'GET /contratos/{id}': { corpo: detalheDoContrato(CONTRATO_PDF, 2) },
    'GET /contratos/{id}/paginas/{n}': paginaPng,
    'GET /contratos/{id}/arquivo': arquivoPdf,
    ...rotas,
  });
  await page.goto(`/treinador/alunos/${ID_ALUNO}?aba=contratos`);
  // Na ficha estreita o contrato abre numa folha; na larga, em linha (mestre-detalhe).
  const ver = page.getByRole('button', { name: 'Ver contrato Contrato em PDF' });
  await expect(ver.or(page.getByText('2 páginas'))).toBeVisible();
  if (await ver.isVisible()) await ver.click();
  return api;
}

const paginaCarregada = (page: Page, n: number) => page.getByRole('img', { name: `Página ${n} de 2 do documento` });

for (const largura of LARGURAS) {
  test.describe(`Leitor do PDF na ficha em ${largura} px`, () => {
    test('páginas em PNG, zoom de 75 a 150 com o "Baixar PDF" sempre à vista e página com erro que tenta de novo', async ({ page }) => {
      let falharPagina2 = true;
      const api = await abrirFichaComPdf(page, largura, {
        'GET /contratos/{id}/paginas/{n}': (p, r) => (p.caminho.endsWith('/2') && falharPagina2
          ? json(r, erroApi(500, 'Erro interno no servidor.').corpo, 500)
          : paginaPng(p, r)),
      });
      await expect(paginaCarregada(page, 1)).toBeVisible();
      const baixar = page.getByRole('button', { name: 'Baixar PDF' });
      await expect(baixar).toBeInViewport({ ratio: 1 });
      await expect(page.getByText('100%')).toBeVisible();
      await dentroDaColuna(page, largura);

      await page.getByRole('button', { name: 'Diminuir zoom' }).click();
      await expect(page.getByText('75%')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Diminuir zoom' })).toBeDisabled();
      await page.getByRole('button', { name: 'Aumentar zoom' }).click();
      await page.getByRole('button', { name: 'Aumentar zoom' }).click();
      await page.getByRole('button', { name: 'Aumentar zoom' }).click();
      await expect(page.getByText('150%')).toBeVisible();
      await expect(baixar).toBeInViewport({ ratio: 1 });
      // O zoom rola dentro do leitor; a área das páginas e a barra não passam da coluna.
      await dentroDaColuna(page, largura);

      // A página só é pedida quando chega perto da tela (IntersectionObserver): rola até o rodapé dela.
      await page.getByText('Página 2 de 2', { exact: true }).scrollIntoViewIfNeeded();
      const tentar = page.getByRole('button', { name: 'Tentar de novo carregar a página 2' });
      await tentar.scrollIntoViewIfNeeded();
      await expect(tentar).toBeVisible();
      falharPagina2 = false;
      await tentar.click();
      await expect(paginaCarregada(page, 2)).toBeVisible();
      expect(api.pedidos.filter((p) => p.caminho.endsWith('/paginas/2')).length).toBeGreaterThanOrEqual(2);
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

// ================================================================ capturas (só com E2E_CAPTURAS)

async function esperarPaginas(page: Page) {
  await expect(page.getByText(/Carregando página \d de \d/)).toHaveCount(0);
}

for (const largura of LARGURAS) for (const tema of TEMAS) {
  test.describe(`capturas ${largura} px ${tema}`, () => {
    test.skip(!COM_CAPTURAS, 'só com E2E_CAPTURAS');
    test.beforeEach(async ({ page }) => usarTema(page, TREINADOR.id, tema));

    test('layouts: lista e editores', async ({ page }) => {
      await abrirLayouts(page, largura);
      await expect(page.getByText('Parabéns no WhatsApp')).toBeVisible();
      await capturar(page, `layouts-lista-${largura}-${tema}`);
      await abrirLayout(page, 'Parabéns no WhatsApp');
      await expect(page.getByText('Feliz aniversário, Mariana!')).toBeVisible();
      await capturar(page, `layouts-editor-whatsapp-${largura}-${tema}`);
      await voltarDoEditor(page);
      await abrirLayout(page, 'Boas-vindas por e-mail');
      await expect(page.getByText('Prévia do e-mail')).toBeVisible();
      await capturar(page, `layouts-editor-email-${largura}-${tema}`);
    });

    test('layouts: conflito de edição', async ({ page }) => {
      await abrirLayouts(page, largura, { rotas: { 'PUT /layouts/{id}': erroApi(409, 'Conflito.', 'CONFLITO_EDICAO') } });
      await abrirLayout(page, 'Parabéns no WhatsApp');
      await page.getByLabel('Mensagem do WhatsApp').fill('Meu texto novo, que não pode sumir.');
      await page.getByRole('button', { name: 'Salvar layout' }).click();
      await expect(page.getByRole('button', { name: 'Recarregar versão atual' })).toBeVisible();
      await capturar(page, `layouts-conflito-${largura}-${tema}`);
    });

    test('contratos: enviados e editor de modelo', async ({ page }) => {
      await abrirContratos(page, largura);
      await expect(page.getByText('Bruna Exemplo')).toBeVisible();
      await capturar(page, `contratos-enviados-${largura}-${tema}`);
      await page.getByRole('tab', { name: 'Modelos e regras' }).click();
      await page.getByRole('button', { name: 'Editar modelo Prestação de serviço' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Editar modelo de contrato' })).toBeVisible();
      await capturar(page, `contratos-editor-modelo-${largura}-${tema}`);
    });

    test('contratos: leitor do PDF na ficha', async ({ page }) => {
      await abrirFichaComPdf(page, largura);
      await expect(paginaCarregada(page, 1)).toBeVisible();
      await esperarPaginas(page);
      await capturar(page, `contratos-ficha-pdf-${largura}-${tema}`);
    });
  });
}
