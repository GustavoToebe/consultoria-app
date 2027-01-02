import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

import type { ResultadoDoConvite } from '../../../src/api/convitesEmLote';
import type { MembroEquipe } from '../../../src/api/equipeTipos';
import type { ColunasDaImportacao, ConsultoriaResponse, DetalheDeImportacao, PreviaDeImportacao, ReconhecimentoDoArquivo } from '../../../src/api/tipos';
import { CATALOGO_DE_EXEMPLO } from '../../../src/dominio/catalogoDePermissoes.exemplo';
import { erroApi, json, type RespostasApi } from '../../api-falsa';
import { ALUNO_LUCAS, ALUNOS_AURORA, gerarLogoAuroraPng, HOJE_DATA, MARCA_AURORA, prepararAlunoAurora, prepararTreinadoraAurora } from '../seed-base-aurora';
import {
  ALUNOS_RESUMO_AURORA, COLUNAS_DA_PLANILHA, CONVIDADA_P18, COR_NOVA_P15, csvDaPlanilha, EXECUCOES_DE_HOJE, FICHA_LUCAS, LEMBRETES_LIGADOS,
  LINHAS_DA_PLANILHA, LOGO_NOVA_P15, type MarcaDoM01, MARCAS_M01, MEMBROS_AURORA, NOME_DA_PLANILHA, PAINEL_FINANCEIRO_AURORA,
  painelDoAluno, PERFIS_AURORA, PESOS_LUCAS, RESPONSAVEIS_AURORA, SESSAO_DE_HOJE, sessaoDoAluno, sessaoDoPainel, SESSOES_CONCLUIDAS,
} from './gestao-b-dados';
import { PLANO_DIETA_ID, rotasDieta } from '../fatia-01-treino-dieta';
import { estado } from './estado';
import { GravadorFluxo, prepararPaginaParaVideo, type Caixa } from './gravador-fluxo';
import { caixaParada } from '../../layoutEstavel';

/**
 * Capturas para vídeos, grupo gestao-b: P14 (convite em lote), P15 (aparência), P16 (importação de planilha),
 * P19 (telas gerais), P18 (equipe) e M01 (três marcas). Painel 1920×1080 @2, escuro; API simulada, nada sai da máquina.
 */
test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, colorScheme: 'dark', contextOptions: { reducedMotion: 'reduce' } });

async function conferirJanelaDoPainel(page: Page) {
  const j = await page.evaluate(() => ({ l: window.innerWidth, a: window.innerHeight, e: window.devicePixelRatio }));
  expect(j).toEqual({ l: 1920, a: 1080, e: 2 });
}

/** Área à direita do menu lateral (a tela não tem `main`): o foco dos quadros que mostram a tela inteira. */
async function areaDoConteudo(page: Page): Promise<Caixa> {
  const menu = await caixaParada(page.getByRole('menubar').first());
  const x = menu ? Math.round(menu.x + menu.width) : 0;
  return { x, y: 0, largura: 1920 - x, altura: 1080 };
}

/** Troca `window.open` por um registro: o link externo (wa.me) nunca abre; o teste confere o que teria aberto. */
async function prenderLinksExternos(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __linksAbertos: string[] };
    w.__linksAbertos = [];
    window.open = ((url?: string | URL) => {
      w.__linksAbertos.push(String(url));
      return null;
    }) as typeof window.open;
  });
}

test('P14 - Convite em lote', async ({ page }) => {
  const semAcesso = new Map(ALUNOS_AURORA.filter((a) => !a.temAcesso).map((a) => [a.id, a]));
  const rotasExtras: RespostasApi = {
    'GET /alunos': (p, route) => {
      const filtrados = p.busca.getAll('acesso').includes('SEM') ? ALUNOS_RESUMO_AURORA.filter((a) => !a.temAcesso) : ALUNOS_RESUMO_AURORA;
      const tamanho = Math.min(100, Number(p.busca.get('tamanho') ?? 30));
      const pagina = Number(p.busca.get('pagina') ?? 0);
      return json(route, { itens: filtrados.slice(pagina * tamanho, (pagina + 1) * tamanho), total: filtrados.length });
    },
    'GET /responsaveis': { corpo: RESPONSAVEIS_AURORA },
    'GET /financeiro/alunos-em-atraso': { corpo: { alunoIds: [], truncado: false } },
    // Como a API: quem já tem acesso volta JA_TEM_ACESSO, sem link.
    'POST /alunos/lote/convites': (p, route) => {
      const { alunoIds } = p.corpo as { alunoIds: string[] };
      const resultados: ResultadoDoConvite[] = alunoIds.map((alunoId) => {
        const aluno = semAcesso.get(alunoId);
        const outro = ALUNOS_AURORA.find((a) => a.id === alunoId);
        // shortcut: a API manda nome nulo em NAO_ENCONTRADO e o tipo do app diz string; aqui só vão ids da Aurora.
        if (!aluno) return { alunoId, nome: outro?.nome ?? '', telefone: null, situacao: outro ? 'JA_TEM_ACESSO' : 'NAO_ENCONTRADO', link: null, validoAte: null };
        return {
          alunoId, nome: aluno.nome, telefone: aluno.telefone, situacao: 'GERADO',
          link: `https://overtraining.app/convite#codigo=aurora-${alunoId.slice(-3)}`, validoAte: '2026-12-08T02:59:59Z',
        };
      });
      return json(route, { resultados });
    },
  };
  await prepararPaginaParaVideo(page);
  await prenderLinksExternos(page);
  const api = await prepararTreinadoraAurora(page, { rotasExtras });
  const foraDaMaquina: string[] = [];
  page.on('request', (r) => { if (new URL(r.url()).hostname !== 'localhost') foraDaMaquina.push(r.url()); });

  await page.goto('/treinador/alunos');
  await conferirJanelaDoPainel(page);
  await expect(page.getByRole('link', { name: /^Abrir Lucas Almeida/ })).toBeVisible();
  const g = new GravadorFluxo(page, { id: 'P14', nomeCurto: 'convite-em-lote', titulo: 'Convite em lote', superficie: 'painel', api });

  const filtros = page.getByRole('button', { name: /^Filtros/ });
  await g.quadro({
    passo: 'lista-de-alunos', descricao: 'Lista de alunos da Consultoria Aurora, sem seleção',
    foco: await areaDoConteudo(page), toque: filtros,
  });
  await filtros.click();
  const painelDeFiltros = page.getByRole('dialog', { name: 'Filtros de alunos' });
  const semAcessoNoFiltro = painelDeFiltros.getByRole('group', { name: 'Acesso ao app' }).getByRole('button', { name: /^Sem acesso/ });
  await semAcessoNoFiltro.click();
  await painelDeFiltros.getByRole('button', { name: /^Mostrar d/ }).click();
  await expect(page.getByRole('link', { name: /^Abrir Lucas Almeida/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^Abrir Amanda Oliveira/ })).toBeVisible();

  const selecionar = page.getByRole('button', { name: 'Selecionar', exact: true });
  await g.quadro({
    passo: 'filtro-sem-acesso', descricao: 'Filtros › Acesso ao app › Sem acesso: os três alunos que ainda não entraram no app',
    foco: await areaDoConteudo(page), toque: selecionar,
  });
  await selecionar.click();

  const marcarVisiveis = page.getByRole('button', { name: 'Marcar visíveis', exact: true });
  await expect(marcarVisiveis).toBeVisible();
  await g.quadro({
    passo: 'modo-de-selecao', descricao: 'Modo de seleção aberto, nenhum aluno marcado',
    foco: await areaDoConteudo(page), toque: marcarVisiveis,
  });
  await marcarVisiveis.click();

  const manutencaoColetiva = page.getByRole('button', { name: 'Manutenção coletiva', exact: true });
  await expect(manutencaoColetiva).toBeEnabled();
  await g.quadro({
    passo: 'varios-selecionados', descricao: 'Três alunos selecionados',
    foco: await areaDoConteudo(page), toque: manutencaoColetiva,
  });
  await manutencaoColetiva.click();

  const folhaManutencao = page.getByRole('dialog', { name: 'Manutenção coletiva' });
  const oQueAlterar = folhaManutencao.getByRole('button', { name: /^O que alterar:/ });
  await expect(oQueAlterar).toBeVisible();
  await g.quadro({
    passo: 'manutencao-coletiva', descricao: 'Manutenção coletiva: escolher o que alterar nos 3 alunos selecionados',
    foco: folhaManutencao, toque: oQueAlterar,
  });
  await oQueAlterar.click();
  await page.getByRole('option', { name: /^Gerar links de convite/ }).click();
  const gerar = folhaManutencao.getByRole('button', { name: 'Gerar links de convite (3)' });
  await expect(gerar).toBeVisible();
  await g.quadro({
    passo: 'gerar-links', descricao: 'Ação "Gerar links de convite (3)"',
    foco: folhaManutencao, toque: gerar,
  });
  await gerar.click();

  const confirmacao = page.getByRole('alertdialog', { name: 'Gerar convites de acesso?' });
  const confirmar = confirmacao.getByRole('button', { name: 'Gerar convites', exact: true });
  await expect(confirmar).toBeVisible();
  await g.quadro({
    passo: 'confirmar', descricao: 'Confirmação antes de gerar os convites',
    foco: confirmacao, toque: confirmar,
  });
  await confirmar.click();

  const modal = page.getByRole('dialog', { name: 'Convites gerados' });
  await expect(modal.getByText('3 convites gerados', { exact: true })).toBeVisible();
  const whatsapp = modal.getByRole('button', { name: 'Enviar pelo WhatsApp para Amanda Oliveira' });
  await g.quadro({
    passo: 'convites-gerados', descricao: 'Convites gerados: um link por aluno, com WhatsApp, copiar mensagem e CSV',
    foco: modal, toque: whatsapp,
  });
  await whatsapp.click();

  // O WhatsApp não abre: o link fica registrado e nenhuma aba nova nem pedido externo existe.
  const abertos = await page.evaluate(() => (window as unknown as { __linksAbertos: string[] }).__linksAbertos);
  expect(abertos).toHaveLength(1);
  expect(abertos[0]).toMatch(/^https:\/\/wa\.me\/5511900000000\?text=/);
  expect(page.context().pages()).toHaveLength(1);
  expect(foraDaMaquina).toEqual([]);

  const enviado = modal.getByRole('checkbox', { name: 'Enviado para Amanda Oliveira' });
  const linhaAmanda = modal.getByRole('button', { name: 'Enviar pelo WhatsApp para Amanda Oliveira' });
  await g.quadro({
    passo: 'envio-pelo-whatsapp', descricao: 'Envio pelo WhatsApp de Amanda Oliveira: o link wa.me sai com a mensagem pronta (o WhatsApp não é aberto na captura)',
    foco: [linhaAmanda, enviado], toque: enviado,
  });
  await enviado.click();
  await expect(enviado).toBeChecked();
  await g.quadro({
    passo: 'marcado-como-enviado', descricao: 'Convite de Amanda Oliveira marcado como enviado',
    foco: enviado,
  });
  await g.finalizar();
});

test('P15 - Aparência', async ({ page }) => {
  const consultoria = estado<ConsultoriaResponse>({
    marca: { ...MARCA_AURORA }, versao: 4, diasAtualizacaoPadrao: 14, metaDoPeso: 'REDUZIR',
    whatsapp: '(11) 90000-0000', emailRemetenteNome: 'Consultoria Aurora', emailResponderPara: 'contato@exemplo.com',
  });
  await prepararPaginaParaVideo(page);
  const api = await prepararTreinadoraAurora(page, { rotasExtras: { 'GET /consultoria': (_p, route) => json(route, consultoria.valor) } });
  // Depois do seed: este vale mais que o logo fixo da Aurora. O PUT (envio) grava em memória; o GET serve o logo da vez.
  const logoAurora = gerarLogoAuroraPng();
  let logoTrocado = false;
  await page.route((url) => url.pathname.endsWith('/consultoria/marca/logo'), async (route) => {
    if (route.request().method() === 'PUT') {
      logoTrocado = true;
      consultoria.valor = { ...consultoria.valor, marca: { ...consultoria.valor.marca, logoUrl: '/consultoria/marca/logo?v=2' } };
      return json(route, consultoria.valor.marca);
    }
    return route.fulfill({ status: 200, contentType: 'image/png', body: logoTrocado ? LOGO_NOVA_P15 : logoAurora });
  });

  await page.goto('/treinador/marca');
  await conferirJanelaDoPainel(page);
  await expect(page.getByTestId('previa-da-paleta')).toBeVisible();
  const g = new GravadorFluxo(page, { id: 'P15', nomeCurto: 'aparencia', titulo: 'Aparência', superficie: 'painel', api });
  const previa = page.getByTestId('previa-da-paleta');

  const outraCor = page.getByRole('radio', { name: /^Cor personalizada/ });
  await g.quadro({ passo: 'estado-inicial', descricao: 'Marca da Consultoria Aurora: logo, cor turquesa e a prévia do app do aluno', foco: await areaDoConteudo(page), toque: outraCor });
  await outraCor.click();

  // "Personalizada" (09/12): o mesmo seletor da cor da tag, com o campo do código HEX.
  const seletor = page.getByRole('dialog', { name: 'Cor personalizada' });
  const campoCor = seletor.getByRole('textbox', { name: 'Código HEX' });
  await expect(campoCor).toBeVisible();
  await g.quadro({ passo: 'seletor-de-cor-aberto', descricao: '"Personalizada" escolhida: o seletor de cor abre ao lado das cores', foco: [outraCor, campoCor], toque: campoCor });
  await campoCor.fill(COR_NOVA_P15);
  await expect(campoCor).toHaveValue(COR_NOVA_P15);

  await g.quadro({ passo: 'cor-digitada', descricao: `Código ${COR_NOVA_P15} digitado`, foco: campoCor, digitado: COR_NOVA_P15 });
  await seletor.getByRole('button', { name: /^Usar a cor / }).click();
  await expect(seletor).toHaveCount(0);
  const trocarLogo = page.getByRole('button', { name: 'Trocar logo' });
  await g.quadro({ passo: 'previa-com-a-cor-nova', descricao: 'A prévia do app do aluno já mostra a cor nova', foco: previa, toque: trocarLogo });

  const escolha = page.waitForEvent('filechooser');
  await trocarLogo.click();
  await (await escolha).setFiles({ name: 'logo-aurora-azul.png', mimeType: 'image/png', buffer: LOGO_NOVA_P15 });
  await expect(page.getByText('Logo enviada.')).toBeVisible();
  await expect.poll(() => logoTrocado).toBe(true);
  await expect(page.getByText('Logo enviada.')).toBeHidden({ timeout: 15_000 });

  const temas = page.getByRole('radiogroup', { name: 'Tema padrão da consultoria' });
  const claro = temas.getByRole('radio', { name: 'Claro', exact: true });
  // Próximo passo é rolar: o tema padrão fica sob a barra "Alterações não salvas".
  await g.quadro({ passo: 'logo-trocado', descricao: 'Logo novo enviado: aparece no menu e na prévia', foco: [page.getByRole('button', { name: 'Trocar logo' }), previa] });
  const corDaMarca = page.getByText('Cor da marca', { exact: true });
  const yAntes = (await caixaParada(corDaMarca))!.y;
  await page.mouse.move(800, 600);
  await page.mouse.wheel(0, Math.round(yAntes - 23));
  await expect.poll(async () => Math.round((await corDaMarca.boundingBox())!.y)).toBeLessThan(40);
  await expect(claro).toBeInViewport();
  await g.quadro({ passo: 'rolar-ate-o-tema', descricao: 'Rolando até o tema padrão: escuras e claras', foco: temas, toque: claro });
  await claro.click();
  await expect(claro).toBeChecked();

  const escuro = temas.getByRole('radio', { name: 'Escuro', exact: true });
  await g.quadro({ passo: 'tema-claro', descricao: 'Tema padrão claro: a prévia do app do aluno fica clara', foco: [claro, previa], toque: escuro });
  await escuro.click();
  await expect(escuro).toBeChecked();
  await g.quadro({ passo: 'tema-escuro', descricao: 'De volta ao tema escuro, com a cor e o logo novos', foco: [escuro, previa] });
  await g.finalizar();
});

test('P16 - Importação de planilha', async ({ page }) => {
  const reconhecimento: ReconhecimentoDoArquivo = {
    trilha: 'UMA_ABA', abas: [{ indice: 0, nome: 'Pesos', destino: 'pesos', tipoNaPlanilhaCompleta: null, linhaDoCabecalho: 1, linhas: LINHAS_DA_PLANILHA.length }],
    aba: 0, destino: 'pesos',
  };
  const colunas: ColunasDaImportacao = {
    abas: ['Pesos'], aba: 0, colunas: COLUNAS_DA_PLANILHA, linhas: LINHAS_DA_PLANILHA.length, amostra: LINHAS_DA_PLANILHA, linhaDoCabecalho: 1,
    sugestoes: [
      { campo: 'aluno', coluna: 0, confianca: 'SINONIMO' }, { campo: 'data', coluna: 1, confianca: 'EXATA' },
      { campo: 'peso', coluna: 2, confianca: 'SINONIMO' }, { campo: 'observacao', coluna: 3, confianca: 'EXATA' },
    ],
    numerosDasLinhas: LINHAS_DA_PLANILHA.map((_, i) => i + 2), amostraCortada: false, celulasCortadas: [],
  };
  const n = LINHAS_DA_PLANILHA.length;
  const previa: PreviaDeImportacao = { hash: 'pesos-aurora-2026-11-30', linhas: n, novos: n, atualizados: 0, ignorados: 0, comErro: 0, erros: [], errosAlem: 0, amostra: [] };
  const resultado: DetalheDeImportacao = {
    id: 'i1000000-0000-4000-8000-000000000001', destino: 'pesos', nomeArquivo: NOME_DA_PLANILHA, criadoEm: '2026-11-30T17:31:00Z',
    linhas: n, novos: n, atualizados: 0, ignorados: 0, comErro: 0, situacao: 'CONCLUIDA', configuracao: {}, erros: [], avisos: [],
  };
  const enviados: string[] = [];
  const registrar = (corpo: unknown, r: object) => (pedido: { caminho: string; corpo: unknown }, route: import('@playwright/test').Route) => {
    enviados.push(pedido.caminho);
    void corpo;
    return json(route, r);
  };
  const rotasExtras: RespostasApi = {
    'POST /importacoes/reconhecer': registrar(null, reconhecimento),
    'POST /importacoes/pesos/colunas': registrar(null, colunas),
    'POST /importacoes/pesos/previa': registrar(null, previa),
    'POST /importacoes/pesos': registrar(null, resultado),
  };
  await prepararPaginaParaVideo(page);
  const api = await prepararTreinadoraAurora(page, { rotasExtras });
  await page.goto('/treinador/importacao/nova');
  await conferirJanelaDoPainel(page);
  const zona = page.getByRole('button', { name: 'Escolher arquivo' });
  await expect(zona).toBeVisible();
  const g = new GravadorFluxo(page, { id: 'P16', nomeCurto: 'importacao-de-planilha', titulo: 'Importação de planilha (sem IA)', superficie: 'painel', api });

  await g.quadro({ passo: 'tela-de-envio', descricao: 'Nova importação: área para soltar ou escolher a planilha (XLSX ou CSV)', foco: await areaDoConteudo(page), toque: zona });
  const escolha = page.waitForEvent('filechooser');
  await zona.click();
  await (await escolha).setFiles({ name: NOME_DA_PLANILHA, mimeType: 'text/csv', buffer: csvDaPlanilha() });
  await expect(page.getByText(/^Reconhecido: Pesos/)).toBeVisible();

  const continuar = page.getByRole('button', { name: 'Continuar', exact: true });
  await expect(continuar).toBeEnabled();
  await g.quadro({ passo: 'arquivo-escolhido', descricao: `Arquivo ${NOME_DA_PLANILHA} escolhido e reconhecido como pesos dos alunos`, foco: await areaDoConteudo(page), toque: continuar });
  await continuar.click();

  await expect(page.getByText('Quem já está cadastrado', { exact: true })).toBeVisible();
  await expect(continuar).toBeEnabled();
  await g.quadro({ passo: 'etapa-configuracao', descricao: 'Etapa 2 de 5: linha do cabeçalho e como reconhecer quem já está cadastrado', foco: await areaDoConteudo(page), toque: continuar });
  await continuar.click();

  const validar = page.getByRole('button', { name: 'Validar', exact: true });
  await expect(validar).toBeEnabled();
  await expect(page.getByRole('textbox', { name: 'Linha 2, coluna “E-mail do aluno”' })).toHaveValue('lucas.almeida@exemplo.com');
  await g.quadro({ passo: 'conferencia-do-que-foi-lido', descricao: 'Etapa 3 de 5: as linhas lidas da planilha, cada coluna ligada a um campo', foco: await areaDoConteudo(page), toque: validar });
  await validar.click();

  const confirmar = page.getByRole('button', { name: 'Confirmar importação', exact: true });
  await expect(confirmar).toBeEnabled();
  await g.quadro({ passo: 'validacao', descricao: `Etapa 4 de 5: ${n} registros novos, nenhum erro; nada gravado ainda`, foco: await areaDoConteudo(page), toque: confirmar });
  await confirmar.click();

  await expect(page.getByText('Concluída', { exact: true })).toBeVisible();
  await g.quadro({ passo: 'confirmado', descricao: `Importação concluída: ${n} pesos registrados`, foco: await areaDoConteudo(page) });
  await g.finalizar();
  expect(enviados).toEqual(['/importacoes/reconhecer', '/importacoes/pesos/colunas', '/importacoes/pesos/previa', '/importacoes/pesos']);
});

test('P18 - Equipe', async ({ page }) => {
  const membros = estado<MembroEquipe[]>(MEMBROS_AURORA.map((m) => ({ ...m })));
  const rotasExtras: RespostasApi = {
    'GET /usuarios': (_p, route) => json(route, membros.valor),
    'GET /perfis': { corpo: PERFIS_AURORA },
    'GET /permissoes/catalogo': { corpo: CATALOGO_DE_EXEMPLO },
    'POST /usuarios/convites': (p, route) => {
      const c = p.corpo as { nome: string; email: string; perfilId: string };
      const perfil = PERFIS_AURORA.find((x) => x.id === c.perfilId)!;
      membros.valor = [...membros.valor, {
        id: 'm1000000-0000-4000-8000-000000000024', nome: c.nome, email: c.email, perfilId: perfil.id, perfilNome: perfil.nome,
        ativo: true, convitePendente: true, conviteExpiraEm: '2026-12-07T17:30:00Z', ultimoAcesso: null, limiteDeAlunos: null,
      }];
      return json(route, { codigo: 'EQ7K2M', link: 'https://overtraining.app/convite-equipe#EQ7K2M', expiraEm: '2026-12-07T17:30:00Z', emailEnviado: true }, 201);
    },
  };
  await prepararPaginaParaVideo(page);
  const api = await prepararTreinadoraAurora(page, { rotasExtras });
  await page.goto('/treinador/equipe');
  await conferirJanelaDoPainel(page);
  const tabela = page.getByRole('table', { name: 'Membros da equipe' });
  await expect(tabela.getByText('Thiago Barros', { exact: true })).toBeVisible();
  const g = new GravadorFluxo(page, { id: 'P18', nomeCurto: 'equipe', titulo: 'Equipe', superficie: 'painel', api });

  const convidar = page.getByRole('button', { name: 'Convidar membro' });
  await g.quadro({ passo: 'lista', descricao: 'Equipe da Consultoria Aurora: quatro membros, cada um com o seu perfil', foco: await areaDoConteudo(page), toque: convidar });
  await convidar.click();

  const folha = page.getByRole('dialog', { name: 'Convidar membro' });
  const perfilTreinador = folha.getByRole('radio', { name: 'Treinador', exact: true });
  await expect(perfilTreinador).toBeVisible();
  await g.quadro({ passo: 'convidar-membro', descricao: 'Folha "Convidar membro": nome, e-mail e perfil', foco: folha, toque: perfilTreinador });
  await perfilTreinador.click();

  const nome = folha.getByRole('textbox', { name: 'Nome do membro' });
  await g.quadro({ passo: 'perfil-treinador', descricao: 'Perfil Treinador escolhido', foco: perfilTreinador, toque: nome });
  await nome.fill(CONVIDADA_P18.nome);
  await g.quadro({ passo: 'nome-digitado', descricao: 'Nome da treinadora convidada', foco: nome, digitado: CONVIDADA_P18.nome });
  const email = folha.getByRole('textbox', { name: 'E-mail do membro' });
  await email.fill(CONVIDADA_P18.email);
  await g.quadro({ passo: 'email-digitado', descricao: 'E-mail da treinadora convidada', foco: email, digitado: CONVIDADA_P18.email });

  const enviar = folha.getByRole('button', { name: 'Enviar convite' });
  await expect(enviar).toBeEnabled();
  await g.quadro({ passo: 'pronto-para-enviar', descricao: 'Convite preenchido, pronto para enviar', foco: folha, toque: enviar });
  await enviar.click();

  const criado = page.getByRole('dialog', { name: 'Convite criado' });
  await expect(criado.getByText(/O e-mail do convite já foi enviado/)).toBeVisible();
  const concluir = criado.getByRole('button', { name: 'Concluir' });
  await g.quadro({ passo: 'convite-criado', descricao: 'Convite criado: e-mail enviado, com o link para mandar por outro meio', foco: criado, toque: concluir });
  await concluir.click();
  await expect(criado).toBeHidden();
  await expect(page.getByText(CONVIDADA_P18.email).first()).toBeVisible();
  await g.quadro({ passo: 'lista-com-convite', descricao: 'A convidada aparece em "Convites pendentes", com Renovar e Cancelar', foco: [page.getByText('Convites pendentes', { exact: true }), page.getByRole('button', { name: 'Cancelar' })] });
  await g.finalizar();
});

// ---- P19: telas gerais, uma pasta por tela (cada uma com a sua pagina-inteira.png) ----

const ROTAS_DO_INICIO: RespostasApi = {
  'GET /notas-de-exercicio/avisos': { corpo: { avisos: [], totalParaVer: 0 } },
  'GET /recordes/semana': { corpo: { de: '2026-11-24', ate: '2026-11-30', total: 0, series: [] } },
  'GET /financeiro/inadimplentes/por-aluno': { corpo: { itens: [], total: 1, cobrancas: 1, valorTotalCentavos: 35000, pagina: 0 } },
  'GET /financeiro/painel': { corpo: PAINEL_FINANCEIRO_AURORA },
  'GET /agenda/agendas': { corpo: [] },
  'GET /agenda/compromissos': { corpo: [] },
};

test('P19 - Início do treinador', async ({ page }) => {
  await prepararPaginaParaVideo(page);
  const api = await prepararTreinadoraAurora(page, { rotasExtras: ROTAS_DO_INICIO });
  await page.goto('/treinador');
  await conferirJanelaDoPainel(page);
  await expect(page.getByText('Olá, Marina', { exact: false }).first()).toBeVisible();
  const g = new GravadorFluxo(page, { id: 'P19', nomeCurto: 'inicio-do-treinador', titulo: 'Telas gerais: Início do treinador', superficie: 'painel', api });
  await g.quadro({ passo: 'inicio', descricao: 'Início da treinadora: próximos passos, atualizações e números do dia', foco: await areaDoConteudo(page) });
  await g.paginaInteira();
  await g.finalizar();
});

test('P19 - Lista de alunos', async ({ page }) => {
  await prepararPaginaParaVideo(page);
  const api = await prepararTreinadoraAurora(page, { rotasExtras: { 'GET /responsaveis': { corpo: RESPONSAVEIS_AURORA } } });
  await page.goto('/treinador/alunos');
  await conferirJanelaDoPainel(page);
  await expect(page.getByText(ALUNO_LUCAS.nome, { exact: true }).first()).toBeVisible();
  const g = new GravadorFluxo(page, { id: 'P19', nomeCurto: 'lista-de-alunos', titulo: 'Telas gerais: lista de alunos', superficie: 'painel', api });
  await g.quadro({ passo: 'lista-de-alunos', descricao: 'Alunos da Consultoria Aurora com situação, acesso ao app e responsável', foco: await areaDoConteudo(page) });
  await g.paginaInteira();
  await g.finalizar();
});

// Pasta vigente do Lucas: o nome da lista de alunos do seed, as datas dos planos da fatia 01.
const PASTA_CICLO_04 = { id: 'f1000000-0000-4000-8000-000000000004', alunoId: ALUNO_LUCAS.id, titulo: 'Ciclo Novembro', inicio: '2026-11-02', fim: '2026-12-27', concluidaEm: null };
test('P19 - Ficha do aluno', async ({ page }) => {
  const id = ALUNO_LUCAS.id;
  await prepararPaginaParaVideo(page);
  const api = await prepararTreinadoraAurora(page, {
    rotasExtras: {
      [`GET /alunos/${id}`]: { corpo: FICHA_LUCAS },
      [`GET /alunos/${id}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      [`GET /alunos/${id}/pastas`]: { corpo: [PASTA_CICLO_04] },
      [`GET /alunos/${id}/pastas/vigente`]: { corpo: { pasta: PASTA_CICLO_04 } },
      [`GET /alunos/${id}/pesos`]: { corpo: PESOS_LUCAS },
      [`GET /alunos/${id}/avaliacoes-fisicas`]: { corpo: [] },
      [`GET /alunos/${id}/fotos`]: { corpo: [] },
      [`GET /alunos/${id}/execucoes`]: { corpo: EXECUCOES_DE_HOJE },
      [`GET /alunos/${id}/notas-de-exercicio`]: { corpo: { notas: [] } },
      [`GET /alunos/${id}/sessoes-concluidas`]: { corpo: { sessoes: [] } },
      [`GET /alunos/${id}/cuidados`]: { corpo: [] },
      [`GET /alunos/${id}/liberacoes-medicas`]: { corpo: { arquivoHabilitado: true, liberacoes: [] } },
      [`GET /alunos/${id}/atualizacao`]: { corpo: {
        id: null, pastaId: null, alunoId: id, nomeAluno: null, dataAtualizacao: null, fase: 'NENHUMA', diasParaData: 0, diasDeAtraso: 0,
        atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 0, questionarioVersaoId: null, questionarioNome: null, modelo: null,
        respostas: null, enviadaEm: null, feedback: null, versao: null, resumo: null,
      } },
      [`GET /alunos/${id}/atividade-recente`]: { corpo: { itens: [
        { tipo: 'TREINO_CONCLUIDO', titulo: 'Treino concluído', quando: '2026-11-30T21:24:00Z', destino: null },
        { tipo: 'PESO_REGISTRADO', titulo: 'Peso registrado', quando: '2026-11-30T10:05:00Z', destino: null },
        { tipo: 'TREINO_CONCLUIDO', titulo: 'Treino concluído', quando: '2026-11-28T21:10:00Z', destino: null },
      ] } },
      'GET /responsaveis': { corpo: RESPONSAVEIS_AURORA },
    },
  });
  await page.goto(`/treinador/alunos/${id}`);
  await conferirJanelaDoPainel(page);
  await expect(page.getByRole('heading', { name: ALUNO_LUCAS.nome }).first()).toBeVisible();
  const g = new GravadorFluxo(page, { id: 'P19', nomeCurto: 'ficha-do-aluno', titulo: 'Telas gerais: ficha do aluno', superficie: 'painel', api });
  await g.quadro({ passo: 'ficha-do-aluno', descricao: `Ficha de ${ALUNO_LUCAS.nome}: dados, planos e acompanhamento`, foco: await areaDoConteudo(page) });
  await g.paginaInteira();
  await g.finalizar();
});

// ---- M01: a mesma tela em três consultorias (marca carregada depois do login) ----

type Api = { naoTratadas: string[]; errosDaPagina: string[] };

/** Contexto novo não herda o `test.use`: repete aqui o que vale para as janelas do vídeo. */
async function novaJanela(browser: Browser, janela: 'aluno' | 'painel'): Promise<{ contexto: BrowserContext; pagina: Page }> {
  const aluno = janela === 'aluno';
  const contexto = await browser.newContext({
    baseURL: test.info().project.use.baseURL, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', colorScheme: 'dark', reducedMotion: 'reduce',
    viewport: aluno ? { width: 390, height: 844 } : { width: 1920, height: 1080 }, deviceScaleFactor: aluno ? 3 : 2,
    isMobile: aluno, hasTouch: aluno,
  });
  const pagina = await contexto.newPage();
  await prepararPaginaParaVideo(pagina);
  return { contexto, pagina };
}

/** Depois do seed: o logo desta consultoria vale mais que o da Aurora que o seed serve em toda `/marca/logo`. */
const servirLogo = (pagina: Page, m: MarcaDoM01) =>
  pagina.route((url) => url.pathname.includes('/marca/logo'), (route) => route.fulfill({ status: 200, contentType: 'image/png', body: m.logo }));

// shortcut: a fatia 01 não exporta a versão publicada da dieta; lida da rota do painel. Trocar pelo export quando existir.
const DIETA_DO_LUCAS = (rotasDieta()[`GET /planos-dieta/${PLANO_DIETA_ID}/versoes/2`] as { corpo: unknown }).corpo;

test('M01 - Três marcas', async ({ page, browser }) => {
  const apis: Api[] = [];
  const api: Api = {
    get naoTratadas() { return apis.flatMap((a) => a.naoTratadas); },
    get errosDaPagina() { return apis.flatMap((a) => a.errosDaPagina); },
  };
  const contextos: BrowserContext[] = [];
  const g = new GravadorFluxo(page, { id: 'M01', nomeCurto: 'tres-marcas', titulo: 'Três marcas', superficie: 'misto', api });

  try {
    // 1) App do aluno: a mesma conta do Lucas em cada consultoria.
    const alunos: Page[] = [];
    for (const m of MARCAS_M01) {
      const { contexto, pagina } = await novaJanela(browser, 'aluno');
      contextos.push(contexto);
      const sessao = sessaoDoAluno(m.marca);
      apis.push(await prepararAlunoAurora(pagina, {
        aluno: 'lucas',
        rotasExtras: {
          'POST /auth/refresh': { corpo: sessao.login },
          'GET /eu': { corpo: sessao.eu },
          'GET /aluno/painel': { corpo: painelDoAluno(m.marca) },
          'GET /aluno/execucoes': { corpo: EXECUCOES_DE_HOJE },
          'GET /aluno/sessoes-concluidas': { corpo: SESSOES_CONCLUIDAS },
          'GET /aluno/dieta': { corpo: { dieta: DIETA_DO_LUCAS } },
          'GET /aluno/agua': { corpo: [{ data: HOJE_DATA, aguaMl: 2500 }] },
          'GET /aluno/ciclo': { corpo: { ativo: false, duracaoHabitual: null, mostrarFases: false, registros: [] } },
          'GET /aluno/atualizacoes': { corpo: [] },
          'GET /aluno/anamnese': erroApi(404, 'Sem anamnese.', 'NAO_ENCONTRADO'),
          'GET /aluno/pesos': { corpo: PESOS_LUCAS },
          'GET /aluno/progresso': { corpo: [] },
          'GET /aluno/exercicios/demonstracoes': { corpo: [] },
          'POST /aluno/execucoes/lote': (p, route) => json(route, { resultados: (p.corpo as { registros: { id: string }[] }).registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) }),
          'POST /aluno/sessoes-concluidas': (p, route) => json(route, { resultados: (p.corpo as { registros: { id: string }[] }).registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) }),
        },
      }));
      await servirLogo(pagina, m);
      await pagina.goto('/aluno');
      await expect(pagina.getByRole('heading', { name: 'Olá, Lucas.' })).toBeVisible();
      await expect(pagina.getByRole('img', { name: m.marca.nome }).first()).toBeVisible();
      alunos.push(pagina);
    }
    for (const [i, m] of MARCAS_M01.entries()) {
      await g.quadro({ page: alunos[i], passo: `inicio-${m.slug}`, descricao: `${m.marca.nome}: Início do aluno com o logo e a cor da consultoria`, foco: [alunos[i].getByRole('img', { name: m.marca.nome }).first(), alunos[i].getByRole('button', { name: /Ver resumo/ })] });
    }

    // 2) Cartão de compartilhar do fim do treino.
    for (const [i, m] of MARCAS_M01.entries()) {
      const pagina = alunos[i];
      await pagina.goto(`/aluno/sessao/${SESSAO_DE_HOJE.uid}/concluido?data=${HOJE_DATA}`);
      await expect(pagina.getByRole('heading', { name: 'Mandou bem!' })).toBeVisible();
      const cartao = pagina.locator('#cartao-do-treino');
      await expect(cartao).toHaveAttribute('aria-label', new RegExp(m.marca.nome));
      await cartao.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    }
    for (const [i, m] of MARCAS_M01.entries()) {
      await g.quadro({ page: alunos[i], passo: `cartao-${m.slug}`, descricao: `${m.marca.nome}: cartão do treino concluído, com a marca`, foco: alunos[i].locator('#cartao-do-treino') });
    }

    // 3) Prévia do e-mail de lembrete de cobrança, no painel de cada consultoria.
    const paineis: Page[] = [];
    for (const m of MARCAS_M01) {
      const { contexto, pagina } = await novaJanela(browser, 'painel');
      contextos.push(contexto);
      const sessao = sessaoDoPainel(m);
      apis.push(await prepararTreinadoraAurora(pagina, {
        rotasExtras: {
          'POST /auth/refresh': { corpo: sessao.login },
          'GET /eu': { corpo: sessao.eu },
          'GET /consultoria': { corpo: sessao.consultoria },
          'GET /financeiro/painel': { corpo: PAINEL_FINANCEIRO_AURORA },
          'GET /financeiro/lembretes': { corpo: LEMBRETES_LIGADOS },
        },
      }));
      await servirLogo(pagina, m);
      await pagina.goto('/treinador/financeiro?aba=lembretes');
      await expect(pagina.getByRole('tab', { name: 'Lembretes', selected: true })).toBeVisible();
      await expect(pagina.getByTestId('previa-do-email-ANTES')).toBeVisible();
      await expect(pagina.getByTestId('previa-do-email-ANTES').getByText(m.marca.nome).first()).toBeVisible();
      paineis.push(pagina);
    }
    for (const [i, m] of MARCAS_M01.entries()) {
      await g.quadro({
        page: paineis[i], passo: `email-${m.slug}`, descricao: `${m.marca.nome}: prévia do e-mail de lembrete de cobrança`,
        foco: paineis[i].getByTestId('previa-do-email-ANTES'), excecoesProduto: ['previa-email-ficticios'],
      });
    }
    await g.finalizar();
  } finally {
    for (const c of contextos) await c.close();
  }
});
