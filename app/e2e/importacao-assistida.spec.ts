import { expect, test, type Page } from '@playwright/test';

import type { ConfirmacaoResultado, GrupoImportavel, SessaoDetalhe, SessaoListaItem } from '../src/servicos/importacaoAssistida';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { RESOLUCOES } from './sem-faixa-vazia/base';
import { medirFaixasInternas } from './sem-faixa-vazia/faixas';
import { limiteDeSobra, medirSobra, vazaParaOLado } from './sem-faixa-vazia/medida';
import { caixaParada } from './layoutEstavel';

/**
 * Importação assistida (texto colado → ler → conferir → escolher → gravar rascunhos), com a API simulada e só dados fictícios.
 * Confere o destino numa escolha só (aluno parecido, criar novo, modelo, ignorar), o aluno parecido que precisa de
 * resposta, a seleção explícita ("Incluir na gravação") com a prévia (`hashPrevia`) e a chave de idempotência no corpo,
 * o resultado com erro e o "tentar de novo" só dos grupos com erro, as linhas resumidas (importado, ignorado, erro),
 * o "—" sem permissão de ler, a opção desabilitada com motivo sem permissão de alterar, e os 409/403 do gravar.
 */
const BASE = '/importacoes/assistidas/sessoes';
/** O rádio do destino é a camada do cartão inteiro e o "Abrir a ficha" fica por cima dela: o clique vai no círculo. */
const NO_CIRCULO = { x: 20, y: 20 };
const TODAS = [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR', 'PASTA_ALTERAR', 'MODELO_ALTERAR'];

const grupo = (id: string, nome: string, estado: GrupoImportavel['estado'], extra: Partial<GrupoImportavel> = {}): GrupoImportavel => ({
  id, identificadorOrigem: id, nomeDetectado: nome, destino: 'CRIAR_ALUNO', arquivosOrigem: ['Mensagens de teste'],
  cadastro: { nome, email: `${id}@exemplo.test` }, pesos: [], treino: null, dieta: null, pendenciasIds: [], estado, candidatos: [],
  erroCodigo: null, ...extra,
});
/** Esqueleto que a API devolve do grupo já gravado ou descartado: sem nome nem dados. */
const esqueleto = (id: string, estado: 'IMPORTADO' | 'IGNORADO', destino: GrupoImportavel['destino']): GrupoImportavel => ({
  id, identificadorOrigem: '', nomeDetectado: 'Importado', destino, arquivosOrigem: [], cadastro: null, pesos: [], treino: null,
  dieta: null, pendenciasIds: [], estado, erroCodigo: null, candidatos: [],
});

const recebendo: SessaoDetalhe = {
  id: 's1', estado: 'RECEBENDO', revisao: 1,
  arquivos: [{ id: 'f1', nomeOriginal: 'Mensagens de teste', formato: 'TEXTO', tamanhoBytes: 40, estado: 'RECEBIDO', criadoEm: '2026-10-19T12:00:00Z' }],
  grupos: [], duvidas: [], criadoEm: '2026-10-19T12:00:00Z', expiraEm: '2026-10-20T12:00:00Z',
  modoProcessamento: { modoEfetivo: 'REGRAS', fallbackParaRegras: false },
};
const revisando: SessaoDetalhe = {
  ...recebendo, estado: 'REVISANDO', revisao: 2, hashPrevia: 'h2',
  // Lido: nenhum arquivo pendente (com um RECEBIDO a revisão ofereceria "Ler os arquivos" de novo, 2.1).
  arquivos: recebendo.arquivos.map((a) => ({ ...a, estado: 'PROCESSADO', modo: 'REGRAS', motivoFallback: 'ENVIO_DESLIGADO' })),
  grupos: [
    grupo('g1', 'Aluna Fictícia', 'PRONTO', { treino: { sessoes: [{}, {}] }, pesos: [{ data: '2026-10-01', kg: 70 }, { data: '', kg: 71 }] }),
    grupo('g2', 'Aluno Fictício', 'COM_DUVIDAS', { candidatos: [{ alunoId: 'a1', nome: 'Aluno Fictício', motivo: 'NOME' }] }),
    grupo('g3', 'Modelo de Teste', 'PRONTO', { destino: 'IGNORAR' }),
    // O aluno vinculado foi anonimizado com a sessão aberta: a API o devolve ignorado, só o esqueleto.
    esqueleto('g4', 'IGNORADO', 'IGNORAR'),
  ],
  duvidas: [{
    id: 'd1', tipo: 'EXERCICIO_NAO_RECONHECIDO', termoOriginal: 'sup inc', trechoOriginal: 'sup inc 4x10', arquivoOrigem: 'Mensagens de teste',
    ocorrencias: 1, sugestoes: [{ termo: 'Supino inclinado', origem: 'CATALOGO', nota: 0.9 }], resolvida: false,
  }],
};
/** Termo em branco ou só pontuação (escapou do filtro da API) e um termo de verdade com o trecho em branco. */
const comTermosVazios: SessaoDetalhe = {
  ...revisando,
  duvidas: [
    ...revisando.duvidas,
    { ...revisando.duvidas[0], id: 'd2', termoOriginal: '', trechoOriginal: '' },
    { ...revisando.duvidas[0], id: 'd3', termoOriginal: '  ', trechoOriginal: '  ' },
    { ...revisando.duvidas[0], id: 'd4', termoOriginal: '"" .', trechoOriginal: '""' },
    { ...revisando.duvidas[0], id: 'd5', tipo: 'ALIMENTO_NAO_RECONHECIDO', termoOriginal: 'whey iso', trechoOriginal: ' ', sugestoes: [], ocorrencias: 3 },
  ],
};

const resultado = (extra: Partial<ConfirmacaoResultado>): ConfirmacaoResultado => ({
  id: 's1', situacao: 'CONCLUIDA', gruposImportados: 0, alunosCriados: 0, alunosVinculados: 0, treinosCriados: 0, dietasCriadas: 0,
  modelosCriados: 0, gruposComErro: 0, pesosGravados: 0, pesosIgnorados: 0, ...extra,
});

const CAPTURAS = process.env.CAPTURAS_DIR;
/** A rolagem da tela é interna (o `fullPage` só pega a janela): estica a altura para a captura e volta ao tamanho do teste. */
async function capturar(page: Page, nome: string) {
  if (!CAPTURAS) return;
  const janela = page.viewportSize();
  if (janela) await page.setViewportSize({ width: janela.width, height: 2600 });
  await page.screenshot({ path: `${CAPTURAS}/${nome}.png`, fullPage: true });
  if (janela) await page.setViewportSize(janela);
}

/**
 * Sessão simulada que muda como a API: ler → revisando; PUT do grupo troca destino e aluno e sobe a revisão; o primeiro
 * gravar deixa g1 importado e g2 com erro; o segundo (só g2) conclui a sessão. `confirmar` troca a resposta do gravar.
 */
async function abrir(page: Page, { tema = 'CLARO', contraste = 'PADRAO', permissoes = TODAS, confirmar, lida = revisando, inicial = recebendo, atrasoDoGet = 0, abertas = [], arquivo, getFalhaDepoisDe }: {
  tema?: string; contraste?: string; permissoes?: string[]; confirmar?: RespostasApi[string]; lida?: SessaoDetalhe;
  /** Importações em aberto que o `GET` da lista devolve (as descartadas saem dela). */
  abertas?: SessaoListaItem[];
  /** Resposta do envio de cada arquivo (padrão: aceito). */
  arquivo?: RespostasApi[string];
  /** Sessão que o GET devolve antes de ler (a retomada pelo endereço, `?sessaoId=s1`). */
  inicial?: SessaoDetalhe;
  /** Espera (ms) no GET da sessão, para teclar antes de ela chegar. */
  atrasoDoGet?: number;
  /** Depois de tantos GET da sessão bem-sucedidos, os seguintes dão 500 (a espera da leitura, 2.6). */
  getFalhaDepoisDe?: number;
} = {}) {
  await page.addInitScript(([id, tm, c]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: tm, contraste: c })), [TREINADOR.id, tema, contraste]);
  let atual = inicial;
  let lista = abertas;
  let gravacoes = 0;
  let leituras = 0;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    [`POST ${BASE}`]: { corpo: { ...recebendo, arquivos: [] } },
    [`POST ${BASE}/{id}/textos`]: { corpo: recebendo.arquivos[0] },
    [`GET ${BASE}`]: (_p, route) => json(route, lista),
    [`POST ${BASE}/{id}/arquivos`]: arquivo ?? { corpo: recebendo.arquivos[0] },
    [`GET ${BASE}/{id}`]: async (_p, route) => {
      if (atrasoDoGet) await new Promise((r) => setTimeout(r, atrasoDoGet));
      leituras++;
      if (getFalhaDepoisDe !== undefined && leituras > getFalhaDepoisDe) return json(route, erroApi(500, 'Falha.', 'ERRO_INTERNO').corpo, 500);
      return json(route, atual);
    },
    [`POST ${BASE}/{id}/cancelar`]: (p, route) => {
      const id = p.caminho.split('/')[4];
      lista = lista.filter((l) => l.id !== id);
      return json(route, { ...atual, estado: 'CANCELADA' });
    },
    [`POST ${BASE}/{id}/processar`]: (_p, route) => { atual = lida; return json(route, atual); },
    // 3A: a tela guarda onde a revisão parou.
    [`PUT ${BASE}/{id}/revisao`]: { status: 200 },
    [`POST ${BASE}/{id}/respostas`]: (p, route) => {
      const { duvidaId, respostaEscolhida } = p.corpo as { duvidaId: string; respostaEscolhida: string };
      atual = { ...atual, revisao: atual.revisao + 1, duvidas: atual.duvidas.map((d) => (d.id === duvidaId ? { ...d, resolvida: true, respostaEscolhida: respostaEscolhida } : d)) };
      return json(route, atual);
    },
    [`PUT ${BASE}/{id}/grupos/{g}`]: (p, route) => {
      const { destino, alunoExistenteId, nome, email, telefone } = p.corpo as { destino?: GrupoImportavel['destino']; alunoExistenteId?: string; nome?: string; email?: string; telefone?: string };
      const id = p.caminho.split('/').pop();
      const revisao = atual.revisao + 1;
      // Só troca o que veio no corpo: o destino ou o cadastro (2.2).
      atual = { ...atual, revisao, hashPrevia: `h${revisao}`, grupos: atual.grupos.map((g) => (g.id !== id ? g : {
        ...g,
        ...(destino ? { destino, alunoExistenteId: alunoExistenteId ?? null } : {}),
        // Como a API: nome digitado num grupo sem nome lido vira DIGITADO (destrava o "Gravar").
        ...(nome && g.origemDoNome !== 'CONTEUDO' ? { origemDoNome: 'DIGITADO' as const, nomeDetectado: nome } : {}),
        cadastro: { nome: nome ?? g.cadastro?.nome ?? g.nomeDetectado, email: email ?? g.cadastro?.email, telefone: telefone ?? g.cadastro?.telefone },
      })) };
      return json(route, atual);
    },
    [`POST ${BASE}/{id}/grupos/{g}/juntar`]: (p, route) => {
      const { comGrupoId, comGruposIds } = p.corpo as { comGrupoId?: string; comGruposIds?: string[] };
      const saem = comGruposIds ?? [comGrupoId];
      atual = { ...atual, revisao: atual.revisao + 1, grupos: atual.grupos.filter((g) => !saem.includes(g.id)).map((g) => ({ ...g, possivelMesmoAluno: false, possiveisParceiros: [] })) };
      return json(route, atual);
    },
    [`POST ${BASE}/{id}/confirmar`]: confirmar ?? ((_p, route) => {
      gravacoes++;
      if (gravacoes === 1) {
        atual = { ...atual, revisao: atual.revisao + 1, hashPrevia: `h${atual.revisao + 1}`, grupos: [
          esqueleto('g1', 'IMPORTADO', 'CRIAR_ALUNO'),
          { ...atual.grupos[1], estado: 'ERRO', erroCodigo: 'ALUNO_INATIVO' },
          atual.grupos[2],
          atual.grupos[3],
        ] };
        return json(route, resultado({ situacao: 'CONCLUIDA_COM_ERROS', gruposImportados: 1, alunosCriados: 1, treinosCriados: 1, gruposComErro: 1, pesosGravados: 1, pesosIgnorados: 1 }));
      }
      atual = { ...atual, estado: 'CONCLUIDA', duvidas: [], grupos: [
        esqueleto('g1', 'IMPORTADO', 'CRIAR_ALUNO'), esqueleto('g2', 'IMPORTADO', 'VINCULAR_EXISTENTE'), esqueleto('g3', 'IGNORADO', 'IGNORAR'),
      ] };
      return json(route, resultado({ gruposImportados: 1, alunosVinculados: 1, alunos: [{ alunoId: 'a1', nome: 'Aluno Fictício', criado: false, pastaId: 'p1', treinoId: 't9', dietaId: null }] }));
    }),
  });
  return api;
}

/** Seção de cada etapa: o título "N · nome" (10/12). */
const ETAPA1 = '1 · Arquivos';
const ETAPA3 = '3 · Conferir termos e dúvidas';
const ETAPA4 = '4 · Escolher o que gravar';
const ETAPA5 = '5 · Confirmar';
/** O resumo da etapa 1 em chips (15/12): sem o nome do arquivo, que fica no cartão. */
const ENVIADO = 'Resumo dos arquivos: 1 arquivo · Enviado';
/** Linha da etapa 2 recolhida: lida sem IA (o modo vem dos arquivos de teste). */
const LIDO = /^Lido sem IA · \d+ alunos?/;

async function colarELer(page: Page) {
  await page.goto('/treinador/importacao/assistida');
  await expect(page.getByRole('heading', { name: ETAPA1 })).toBeVisible();
  await page.getByRole('button', { name: 'Colar texto' }).click();
  const adicionar = page.getByRole('button', { name: 'Adicionar o texto' });
  await expect(adicionar).toBeDisabled();
  await expect(page.getByText('Cole o texto antes de adicionar.')).toBeVisible();
  // 2.2: o título virou o nome do aluno, sem valor padrão.
  await expect(page.getByRole('textbox', { name: 'Nome do aluno (se o texto é de um aluno só)' })).toHaveValue('');
  await page.getByRole('textbox', { name: /^Texto colado/ }).fill('Aluno de teste\nTreino A\nsup inc 4x10');
  await adicionar.click();
  // Enviou: a etapa 1 recolhe numa linha, com "Ver"; a área de soltar some.
  await expect(page.getByLabel(ENVIADO, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: `Ver a etapa ${ETAPA1}` })).toBeVisible();
  await expect(page.getByTestId('area-de-soltar')).toHaveCount(0);
  // 2.6: a sessão fica no endereço.
  await expect(page).toHaveURL(/sessaoId=s1/);
}

async function lerEConferir(page: Page) {
  await colarELer(page);
  await page.getByRole('button', { name: 'Ler os arquivos' }).click();
  // 2.8: o modo da leitura numa frase, sem falar de servidor (a linha da etapa 2 recolhida).
  await expect(page.getByText(LIDO)).toBeVisible();
}

const corpoDoGravar = (api: Awaited<ReturnType<typeof abrir>>) =>
  api.pedidos.filter((p) => p.caminho === `${BASE}/s1/confirmar`).map((p) => p.corpo as { gruposIds: string[]; revisaoEsperada: number; hashPrevia: string; chaveIdempotencia: string });

/** Deixa marcado "Incluir na gravação" dos alunos pendentes que têm a caixa (o ignorado não tem); os prontos já vêm marcados. */
async function incluirNaGravacao(page: Page, quantos: number) {
  const caixas = page.getByRole('checkbox', { name: 'Incluir na gravação' });
  await expect(caixas).toHaveCount(quantos);
  for (let i = 0; i < quantos; i++) {
    if (!(await caixas.nth(i).isChecked())) await caixas.nth(i).click();
    await expect(caixas.nth(i)).toBeChecked();
  }
}
const gravar = (page: Page) => page.getByRole('button', { name: /^Gravar selecionados/ });

for (const largura of [390, 1280]) {
  test.describe(`${largura} px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('escolher o aluno parecido, gravar com erro e tentar de novo só o que deu erro', async ({ page }) => {
      const api = await abrir(page);
      await colarELer(page);
      await capturar(page, `importacao-recebendo-${largura}`);
      await page.getByRole('button', { name: 'Ler os arquivos' }).click();

      await expect(page.getByText('Exercício não reconhecido')).toBeVisible();
      await expect(page.getByText('Treino · 2 divisões')).toBeVisible();
      await expect(page.getByText('Peso · 2 pesagens')).toBeVisible();
      // Com a permissão, o que não veio é "nenhum".
      await expect(page.getByText('Dieta · nenhum').first()).toBeVisible();
      await expect(page.getByRole('radio', { name: 'Criar aluno novo' }).first()).toBeChecked();
      // Grupo que a API devolveu ignorado: linha resumida, selo neutro e nenhuma escolha de destino.
      await expect(page.getByText('Não gravado', { exact: true })).toBeVisible();
      await expect(page.getByText('Ignorado', { exact: true })).toBeVisible();
      await expect(page.getByRole('radio', { name: 'Ignorar' })).toHaveCount(3);
      // Aluno parecido: nada marcado. Sem seleção o gravar pede escolher; com o grupo incluído, espera a resposta.
      await expect(page.getByText(/Já existe aluno cadastrado parecido/)).toBeVisible();
      await expect(page.getByRole('radio', { name: 'É o aluno Aluno Fictício (já cadastrado)' })).not.toBeChecked();
      // O estado no cabeçalho do cartão: "Pronto" ou o que falta, nunca um genérico.
      await expect(page.getByText('Pronto', { exact: true })).toHaveCount(1);
      await expect(page.getByText('Falta: escolher destino', { exact: true })).toBeVisible();
      // 2.7: a seleção nasce com os prontos (g1) e a frase diz o que a gravação vai fazer; o parecido (g2) não vem marcado.
      const caixas = page.getByRole('checkbox', { name: 'Incluir na gravação' });
      await expect(caixas.nth(0)).toBeChecked();
      await expect(caixas.nth(1)).not.toBeChecked();
      await expect(page.getByText('Vai criar 1 aluno novo.')).toBeVisible();
      await expect(gravar(page)).toBeEnabled();
      // Os alunos com destino Ignorar não têm a caixa: só g1 e g2.
      await incluirNaGravacao(page, 2);
      await expect(gravar(page)).toBeDisabled();
      await expect(page.getByText('Escolha o destino de Aluno Fictício.')).toBeVisible();
      await capturar(page, `importacao-revisando-${largura}`);

      await page.getByRole('radio', { name: 'É o aluno Aluno Fictício (já cadastrado)' }).click({ position: NO_CIRCULO });
      await expect(page.getByRole('radio', { name: 'É o aluno Aluno Fictício (já cadastrado)' })).toBeChecked();
      // Respondido: "Pronto", e o termo aberto do arquivo aparece ao lado (não segura a gravação).
      await expect(page.getByText('Falta: escolher destino', { exact: true })).toHaveCount(0);
      await expect(page.getByText('Termos a conferir', { exact: true })).toBeVisible();
      const put = api.pedidos.find((p) => p.metodo === 'PUT' && p.caminho === `${BASE}/s1/grupos/g2`);
      expect(put?.corpo).toEqual({ destino: 'VINCULAR_EXISTENTE', alunoExistenteId: 'a1' });
      await expect(page.getByText(/Já existe aluno cadastrado parecido/)).toHaveCount(0);

      await expect(gravar(page)).toBeEnabled();
      await gravar(page).click();
      // O resultado aparece na etapa 5, que a tela traz à vista.
      await expect(page.getByRole('heading', { name: ETAPA5 })).toBeVisible();
      await expect(page.getByText('Importação gravada em parte')).toBeInViewport();
      await expect(page.getByText('1 aluno não foi gravado. O motivo aparece em cada um, na lista acima.')).toBeVisible();
      await expect(page.getByText('1 peso não gravado: sem data legível, fora da faixa ou já registrado nessa data')).toBeVisible();
      await expect(page.getByText('Aluno novo criado')).toBeVisible();
      await expect(page.getByText('Importado', { exact: true })).toBeVisible();
      await expect(page.getByText('Com erro', { exact: true })).toBeVisible();
      // 2.3: o aluno com erro continua um cartão editável, com o motivo no topo e o destino.
      await expect(page.getByText('Não foi gravado: O aluno escolhido está inativo. Reative-o na ficha antes de tentar de novo.')).toBeVisible();
      await expect(page.getByRole('radio', { name: 'Ignorar' })).toHaveCount(2);
      // Gravou só os incluídos, com a revisão e a prévia que a tela tinha e uma chave de idempotência.
      expect(corpoDoGravar(api)[0]).toEqual({ gruposIds: ['g1', 'g2'], revisaoEsperada: 3, hashPrevia: 'h3', chaveIdempotencia: expect.any(String) });
      // Sobraram só o erro e o ignorado: a ação da vez é tentar de novo, sem "Gravar" desabilitado ao lado.
      await expect(gravar(page)).toHaveCount(0);
      await capturar(page, `importacao-com-erro-${largura}`);

      await page.getByRole('button', { name: 'Tentar de novo os que deram erro' }).click();
      await expect(page.getByText('Importação concluída')).toBeVisible();
      await expect(page.getByRole('heading', { name: ETAPA5 })).toBeVisible();
      await expect(page.getByText('1 aluno já cadastrado recebeu os dados')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Fazer outra importação' })).toBeVisible();
      // 2.5: atalhos por aluno gravado; sem rascunho de dieta, sem o atalho dela.
      const gravados = page.getByRole('list', { name: 'Alunos gravados' });
      await expect(gravados.getByRole('link', { name: 'Abrir ficha' })).toHaveAttribute('href', '/treinador/alunos/a1');
      // O editor mora em `…/editar` desde a Frente 4 (D5); a visualização ficou no `/:id`.
      await expect(gravados.getByRole('link', { name: 'Abrir rascunho do treino' })).toHaveAttribute('href', '/treinador/treinos/t9/editar');
      await expect(gravados.getByRole('link', { name: 'Abrir rascunho da dieta' })).toHaveCount(0);
      // Sessão concluída: o endereço volta ao começo.
      await expect(page).not.toHaveURL(/sessaoId=/);
      expect(corpoDoGravar(api)[1]).toMatchObject({ gruposIds: ['g2'], revisaoEsperada: 4, hashPrevia: 'h4' });
      await capturar(page, `importacao-concluida-${largura}`);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('foco ao entrar: no título sem sessão; em "Ler os arquivos" na sessão retomada; não volta a cada etapa', async ({ page }) => {
      const api = await abrir(page);
      await page.goto('/treinador/importacao/assistida');
      const titulo = page.getByRole('heading', { level: 1, name: 'Importação assistida' });
      await expect(titulo).toBeFocused();
      // O título não rola nada: toda caixa rolável continua no começo.
      expect(await page.evaluate(() => [...document.querySelectorAll('*')].every((e) => e.scrollTop === 0))).toBe(true);
      await capturar(page, `importacao-foco-titulo-${largura}`);

      await page.goto('/treinador/importacao/assistida?sessaoId=s1');
      const ler = page.getByRole('button', { name: 'Ler os arquivos' });
      await expect(ler).toBeFocused();
      await expect(titulo).not.toBeFocused();
      // Passar de etapa não traz o foco de volta ao título nem leva ao termo novo.
      await ler.click();
      await expect(page.getByText(LIDO)).toBeVisible();
      await page.waitForTimeout(600);
      await expect(titulo).not.toBeFocused();
      await expect(page.getByRole('button', { name: 'Corrigir o termo sup inc' })).not.toBeFocused();
      expect(api.errosDaPagina).toEqual([]);
    });

    test('foco ao entrar: sessão retomada com termo para conferir vai ao "Corrigir o termo"; sem termo, ao aluno parecido', async ({ page }) => {
      let api = await abrir(page, { inicial: revisando });
      await page.goto('/treinador/importacao/assistida?sessaoId=s1');
      const corrigir = page.getByRole('button', { name: 'Corrigir o termo sup inc' });
      await expect(corrigir).toBeFocused();
      // Fica à vista (a tabela vira cartões no celular e o botão remonta: o foco segue o novo).
      await page.waitForTimeout(600);
      await expect(corrigir).toBeFocused();
      await expect(corrigir).toBeInViewport();
      await capturar(page, `importacao-foco-termo-${largura}`);
      expect(api.errosDaPagina).toEqual([]);

      await page.unrouteAll({ behavior: 'ignoreErrors' });
      api = await abrir(page, { inicial: { ...revisando, duvidas: revisando.duvidas.map((d) => ({ ...d, resolvida: true, respostaEscolhida: 'Supino inclinado' })) } });
      await page.goto('/treinador/importacao/assistida?sessaoId=s1');
      await expect(page.getByText(/Já existe aluno cadastrado parecido/)).toBeVisible();
      await expect(page.locator(':focus')).toHaveAttribute('role', 'radio');
      expect(api.errosDaPagina).toEqual([]);
    });

    test('foco ao entrar não rouba: quem teclou antes de a sessão chegar fica onde está', async ({ page }) => {
      const api = await abrir(page, { inicial: revisando, atrasoDoGet: 1500 });
      await page.goto('/treinador/importacao/assistida?sessaoId=s1');
      await expect(page.getByRole('heading', { level: 1, name: 'Importação assistida' })).toBeVisible();
      await page.keyboard.press('Tab');
      const corrigir = page.getByRole('button', { name: 'Corrigir o termo sup inc' });
      await expect(corrigir).toBeVisible();
      await page.waitForTimeout(600);
      await expect(corrigir).not.toBeFocused();
      expect(api.errosDaPagina).toEqual([]);
    });

    test('todos ignorados: não sobra nada para gravar e o botão de gravar some', async ({ page }) => {
      const api = await abrir(page);
      await lerEConferir(page);
      await page.getByRole('radio', { name: 'Ignorar' }).nth(0).click();
      await expect(page.getByRole('radio', { name: 'Ignorar' }).nth(0)).toBeChecked();
      await page.getByRole('radio', { name: 'Ignorar' }).nth(1).click();
      await expect(page.getByRole('radio', { name: 'Ignorar' }).nth(1)).toBeChecked();
      // Sem grupo pendente (todos Ignorar) a tela não oferece gravar, nem selecionar: só cancelar a importação.
      await expect(gravar(page)).toHaveCount(0);
      await expect(page.getByRole('checkbox', { name: 'Incluir na gravação' })).toHaveCount(0);
      expect(api.pedidos.some((p) => p.caminho === `${BASE}/s1/confirmar`)).toBe(false);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('sem permissão: "—" no que não pode ver e opção desabilitada com o motivo no que não pode gravar', async ({ page }) => {
      // Lê o treino, mas não altera treino, pasta nem modelo; não vê a dieta.
      const api = await abrir(page, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER'] });
      await lerEConferir(page);
      await expect(page.getByText('Dieta · —').first()).toBeVisible();
      await expect(page.getByText('Seu perfil não permite gravar treino e pasta.').first()).toBeVisible();
      await expect(page.getByText('Seu perfil não permite gravar modelos.').first()).toBeVisible();
      await incluirNaGravacao(page, 2);
      await page.getByRole('radio', { name: 'Criar aluno novo' }).nth(1).click();
      await expect(page.getByText('Seu perfil não permite gravar treino e pasta. Escolha outro destino para Aluna Fictícia.')).toBeVisible();
      await expect(gravar(page)).toBeDisabled();
      await capturar(page, `importacao-sem-permissao-${largura}`);
      expect(api.pedidos.some((p) => p.caminho === `${BASE}/s1/confirmar`)).toBe(false);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('gravar: 409 recarrega a sessão e avisa; 403 diz que nada foi gravado', async ({ page }) => {
      let chamadas = 0;
      const api = await abrir(page, {
        confirmar: (_p, route) => {
          chamadas++;
          return chamadas === 1
            ? json(route, erroApi(409, 'A importação mudou.', 'CONFLITO_EDICAO').corpo, 409)
            : json(route, erroApi(403, 'Acesso negado.', 'PERMISSAO_NEGADA').corpo, 403);
        },
      });
      await lerEConferir(page);
      await incluirNaGravacao(page, 2);
      await page.getByRole('radio', { name: 'Criar aluno novo' }).nth(1).click();
      const leiturasAntes = api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho === `${BASE}/s1`).length;
      await gravar(page).click();
      await expect(page.getByText('A importação mudou desde que você abriu. A lista foi atualizada: confira e grave de novo.')).toBeVisible();
      expect(api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho === `${BASE}/s1`).length).toBeGreaterThan(leiturasAntes);

      await gravar(page).click();
      await expect(page.getByRole('alert').filter({ hasText: /Nada foi gravado\. Escolha Ignorar nesses alunos/ })).toBeVisible();
      await capturar(page, `importacao-403-${largura}`);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('sem coluna lateral; termo em branco não aparece e trecho em branco vira "—"', async ({ page }) => {
      const api = await abrir(page, { lida: comTermosVazios });
      await lerEConferir(page);
      await expect(page.getByRole('complementary', { name: 'Etapas da importação' })).toHaveCount(0);
      // O botão da próxima etapa continua no cartão, um só.
      await expect(gravar(page)).toHaveCount(1);
      // Só os dois termos de verdade: nada de aspas vazias.
      await expect(page.getByRole('button', { name: /^Corrigir o termo/ })).toHaveCount(2);
      await expect(page.getByText('“”')).toHaveCount(0);
      await expect(page.getByText(/^Termo: /)).toHaveCount(0);
      await expect(page.getByText('whey iso', { exact: true })).toBeVisible();
      await expect(page.getByText('—', { exact: true }).first()).toBeVisible();
      await capturar(page, `importacao-termos-${largura}`);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('cancelar pede confirmação num painel e volta ao começo', async ({ page }) => {
      const api = await abrir(page);
      await colarELer(page);
      // No cabeçalho da página, acima da trilha das etapas.
      const cancelar = page.getByRole('button', { name: 'Cancelar importação' });
      expect((await caixaParada(cancelar))!.y).toBeLessThan((await caixaParada(page.getByRole('list', { name: 'Etapas da importação' })))!.y);
      await cancelar.click();
      const painel = page.getByRole('alertdialog', { name: 'Cancelar a importação?' });
      await expect(painel).toBeVisible();
      await capturar(page, `importacao-descartar-${largura}`);
      // "Voltar" no painel não cancela nada.
      expect(api.pedidos.some((p) => p.caminho === `${BASE}/s1/cancelar`)).toBe(false);
      await painel.getByRole('button', { name: 'Cancelar importação' }).click();
      await expect(page.getByTestId('area-de-soltar')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Cancelar importação' })).toHaveCount(0);
      expect(api.pedidos.some((p) => p.metodo === 'POST' && p.caminho === `${BASE}/s1/cancelar`)).toBe(true);
    });

    for (const [nome, t, contraste] of [['escuro', 'ESCURO', 'PADRAO'], ['areia', 'AREIA', 'PADRAO'], ['contraste', 'CLARO', 'ALTO']] as const) {
      test(`revisão e resultado com erro no tema ${nome}`, async ({ page }) => {
        const api = await abrir(page, { tema: t, contraste });
        await lerEConferir(page);
        await expect(page.getByText('Falta: escolher destino')).toBeVisible();
        await capturar(page, `importacao-tema-${nome}-revisando-${largura}`);
        await page.getByRole('radio', { name: 'É o aluno Aluno Fictício (já cadastrado)' }).click({ position: NO_CIRCULO });
        await expect(page.getByRole('radio', { name: 'É o aluno Aluno Fictício (já cadastrado)' })).toBeChecked();
        await incluirNaGravacao(page, 2);
        await gravar(page).click();
        await expect(page.getByText('Importação gravada em parte')).toBeVisible();
        await capturar(page, `importacao-tema-${nome}-com-erro-${largura}`);
        expect(api.errosDaPagina).toEqual([]);
      });
    }
  });
}

const trilha = (page: Page) => page.getByRole('list', { name: 'Etapas da importação' });
/** O botão da etapa na trilha; o nome diz número, título, estado e pendências. */
const naTrilha = (page: Page, nome: string | RegExp) => trilha(page).getByRole('button', { name: nome });
const SESSAO_COM_REFERENCIA: SessaoDetalhe = {
  ...comTermosVazios,
  // sup inc: uma sugestão ligada à biblioteca (entra no "Aceitar sugestões seguras"); whey iso: sem sugestão (fica para a linha).
  duvidas: comTermosVazios.duvidas.map((d) => (d.id === 'd1' ? { ...d, sugestoes: [{ termo: 'Supino inclinado', origem: 'BIBLIOTECA', referenciaId: 'e1', nota: 0.9 }] } : d)),
};

/**
 * Tela larga (10/12, monitor de 1920): sem a coluna lateral; a trilha das etapas no topo, as seções numeradas na largura
 * toda e a tabela dos termos em colunas proporcionais.
 */
test.describe('1920 px', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('trilha no topo, sem coluna lateral; termos em colunas Termo · Onde aparece · Sugestão · Ação; um botão de gravar', async ({ page }) => {
    const api = await abrir(page, { lida: comTermosVazios });
    await page.goto('/treinador/importacao/assistida');
    await expect(page.getByRole('complementary', { name: 'Etapas da importação' })).toHaveCount(0);
    await expect(naTrilha(page, 'Etapa 1 de 5: Arquivos, etapa atual')).toBeVisible();
    await colarELer(page);
    await expect(page.getByRole('button', { name: 'Ler os arquivos' })).toHaveCount(1);
    await capturar(page, 'importacao-1920-recebendo');
    await page.getByRole('button', { name: 'Ler os arquivos' }).click();
    await expect(page.getByText(LIDO)).toBeVisible();

    const tabela = page.getByRole('table', { name: 'Termos para conferir' });
    for (const t of ['Termo', 'Onde aparece', 'Sugestão', 'Ação']) await expect(tabela.getByRole('columnheader', { name: t })).toBeVisible();
    await expect(tabela.getByRole('row')).toHaveCount(3);
    await expect(page.getByText('“”')).toHaveCount(0);
    // As ocorrências viram o selo "×N" ao lado do termo.
    await expect(tabela.getByLabel('3 ocorrências')).toBeVisible();
    await expect(naTrilha(page, 'Etapa 3 de 5: Conferir termos e dúvidas, etapa atual, 2 pendências')).toBeVisible();

    await expect(gravar(page)).toHaveCount(1);
    await expect(page.getByText('Vai criar 1 aluno novo.')).toBeVisible();
    await expect(page.getByText('1 aluno selecionado · 1 treino · 0 dietas')).toBeVisible();
    // O arquivo só aparece com termos de mais de um arquivo (28/11): com um só, o nome já está na etapa 1.
    await expect(tabela.getByText(/^Arquivo: /)).toHaveCount(0);
    await capturar(page, 'importacao-1920-revisando');
    await page.getByRole('radio', { name: 'É o aluno Aluno Fictício (já cadastrado)' }).click({ position: NO_CIRCULO });
    await expect(page.getByRole('radio', { name: 'É o aluno Aluno Fictício (já cadastrado)' })).toBeChecked();
    await incluirNaGravacao(page, 2);
    await gravar(page).click();
    await expect(page.getByText('Importação gravada em parte')).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Tentar de novo os que deram erro' })).toBeVisible();
    await capturar(page, 'importacao-1920-com-erro');
    expect(api.errosDaPagina).toEqual([]);
  });

  test('foco ao entrar: título sem sessão; "Ler os arquivos" recebe o foco na sessão retomada', async ({ page }) => {
    const api = await abrir(page);
    await page.goto('/treinador/importacao/assistida');
    await expect(page.getByRole('heading', { level: 1, name: 'Importação assistida' })).toBeFocused();
    await page.goto('/treinador/importacao/assistida?sessaoId=s1');
    await expect(page.getByRole('button', { name: 'Ler os arquivos' })).toBeFocused();
    expect(api.errosDaPagina).toEqual([]);
  });

  test('corrigir abre as sugestões embaixo da linha; o último termo resolvido recolhe a etapa e "Editar" reabre', async ({ page }) => {
    const api = await abrir(page);
    await lerEConferir(page);
    const corrigir = page.getByRole('button', { name: 'Corrigir o termo sup inc' });
    await corrigir.click();
    await expect(corrigir).toHaveAttribute('aria-pressed', 'true');
    // 2.4: sem a porcentagem nas sugestões.
    await expect(page.getByRole('button', { name: /%\)/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Supino inclinado', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Nome correto do exercício ou alimento' })).toHaveValue('Supino inclinado');
    await capturar(page, 'importacao-1920-corrigindo');
    await page.getByRole('button', { name: 'Salvar resposta' }).click();
    // Tudo resolvido: a etapa recolhe sozinha e a trilha passa à 4.
    await expect(page.getByText('1 termo conferido')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Termos para conferir' })).toHaveCount(0);
    await expect(naTrilha(page, 'Etapa 3 de 5: Conferir termos e dúvidas, concluída')).toBeVisible();
    await expect(naTrilha(page, /^Etapa 4 de 5: Escolher o que gravar, etapa atual/)).toBeVisible();
    await page.getByRole('button', { name: `Editar a etapa ${ETAPA3}` }).click();
    await expect(page.getByText('Ficou como: Supino inclinado')).toBeVisible();
    await expect(page.getByText('Resolvido', { exact: true })).toBeVisible();
    const resposta = api.pedidos.find((p) => p.caminho === `${BASE}/s1/respostas`);
    expect(resposta?.corpo).toMatchObject({ duvidaId: 'd1', respostaEscolhida: 'Supino inclinado' });
    expect(api.errosDaPagina).toEqual([]);
  });
});

/** Importações em aberto da lista (26/11): datas fixas no fuso do teste e prazo relativo ao relógio de verdade. */
const DIA = 86_400_000;
/** Meio-dia de Brasília daqui a `n` dias: a tela conta datas, e "agora + n dias + 1 h" virava n+1 entre 23h e 0h. */
const meioDiaDaquiA = (n: number) => new Date(Date.parse(new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10)) + n * DIA + 15 * 3_600_000).toISOString();
const emAberto = (id: string, extra: Partial<SessaoListaItem> = {}): SessaoListaItem => ({
  id, estado: 'REVISANDO', revisao: 1, totalArquivos: 2, totalGrupos: 16, duvidasAbertas: 26,
  criadoEm: '2026-11-24T17:30:00Z', expiraEm: meioDiaDaquiA(3), ...extra,
});
const ABERTAS = [
  emAberto('s1'),
  emAberto('s2', { estado: 'RECEBENDO', totalArquivos: 1, totalGrupos: 0, duvidasAbertas: 0, criadoEm: '2026-11-25T12:05:00Z', expiraEm: meioDiaDaquiA(1) }),
];

/** Arquivos de mentira num `DataTransfer` criado na página. */
const arquivosArrastados = (page: Page, nomes: string[]) => page.evaluateHandle((lista) => {
  const d = new DataTransfer();
  for (const n of lista) d.items.add(new File(['conteudo de teste'], n, { type: 'application/pdf' }));
  return d;
}, nomes);

/** Arrasta até a área de soltar (os eventos vão no elemento) e, com `soltar`, solta. */
async function arrastar(page: Page, nomes: string[], soltar = true) {
  const area = page.getByTestId('area-de-soltar');
  const dt = await arquivosArrastados(page, nomes);
  await area.dispatchEvent('dragenter', { dataTransfer: dt });
  await area.dispatchEvent('dragover', { dataTransfer: dt });
  if (soltar) await area.dispatchEvent('drop', { dataTransfer: dt });
  return area;
}

for (const largura of [390, 1280]) {
  test.describe(`envio e importações em aberto, ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('ordem: enviar primeiro, em aberto logo abaixo; sem "O que importar" e a sessão nasce sem corpo', async ({ page }) => {
      const api = await abrir(page, { abertas: [...ABERTAS, emAberto('s3', { estado: 'RASCUNHO', totalArquivos: 0, totalGrupos: 0, duvidasAbertas: 0 })] });
      await page.goto('/treinador/importacao/assistida');
      const enviar = page.getByRole('heading', { name: ETAPA1 });
      const abertas = page.getByRole('heading', { name: 'Importações em aberto' });
      await expect(abertas).toBeVisible();
      expect((await caixaParada(enviar))!.y).toBeLessThan((await caixaParada(abertas))!.y);
      // 2.1: a sessão sem nenhum arquivo não aparece na lista.
      await expect(page.getByRole('list', { name: 'Importações em aberto' }).getByRole('listitem')).toHaveCount(2);
      await expect(page.getByRole('radiogroup', { name: 'O que importar' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Colar texto' }).click();
      await page.getByRole('textbox', { name: /^Texto colado/ }).fill('Aluno de teste');
      await page.getByRole('button', { name: 'Adicionar o texto' }).click();
      await expect(page.getByLabel(ENVIADO, { exact: true })).toBeVisible();
      expect(api.pedidos.find((p) => p.metodo === 'POST' && p.caminho === BASE)?.corpo).toBeNull();
      expect(api.errosDaPagina).toEqual([]);
    });

    test('linha da importação em aberto: data, selo, contagens e prazo; ⋯ com Enter descarta pelo painel; Retomar abre', async ({ page }) => {
      const api = await abrir(page, { abertas: ABERTAS });
      await page.goto('/treinador/importacao/assistida');
      const lista = page.getByRole('list', { name: 'Importações em aberto' });
      await expect(lista.getByRole('listitem')).toHaveCount(2);
      const primeira = lista.getByRole('listitem').first();
      await expect(primeira.getByText('24/11/2026 14:30')).toBeVisible();
      await expect(primeira.getByText('Em revisão')).toBeVisible();
      await expect(primeira.getByText('2 arquivos · 16 alunos · 26 dúvidas')).toBeVisible();
      await expect(primeira.getByText('expira em 3 dias')).toBeVisible();
      // Antes de ler não há grupos nem dúvidas para contar: só os arquivos.
      const segunda = lista.getByRole('listitem').nth(1);
      await expect(segunda.getByText('1 arquivo', { exact: true })).toBeVisible();
      await expect(segunda.getByText('expira em 1 dia')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Retomar a importação de 24/11/2026 14:30' })).toBeVisible();
      await capturar(page, `importacao-em-aberto-${largura}`);

      const mais = page.getByRole('button', { name: 'Mais ações da importação de 24/11/2026 14:30' });
      await mais.focus();
      await page.keyboard.press('Enter');
      await page.getByRole('button', { name: /^Descartar/ }).click();
      const painel = page.getByRole('alertdialog', { name: 'Descartar a importação de 24/11/2026 14:30?' });
      await expect(painel).toBeVisible();
      await capturar(page, `importacao-descartar-da-lista-${largura}`);
      await painel.getByRole('button', { name: 'Descartar importação' }).click();
      await expect(lista.getByRole('listitem')).toHaveCount(1);
      expect(api.pedidos.some((p) => p.metodo === 'POST' && p.caminho === `${BASE}/s1/cancelar`)).toBe(true);

      await page.getByRole('button', { name: 'Retomar a importação de 25/11/2026 09:05' }).click();
      await expect(page.getByLabel(ENVIADO, { exact: true })).toBeVisible();
      expect(api.pedidos.some((p) => p.metodo === 'GET' && p.caminho === `${BASE}/s2`)).toBe(true);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('envio por arquivo: o app recusa o formato sem subir, a API recusa o limite e o resto sobe', async ({ page }) => {
      let envios = 0;
      const api = await abrir(page, {
        inicial: { ...recebendo, arquivos: [] },
        arquivo: (_p, route) => {
          envios++;
          return envios === 1
            ? json(route, erroApi(409, 'Arquivos demais.', 'LIMITE_DE_ARQUIVOS').corpo, 409)
            : json(route, recebendo.arquivos[0]);
        },
      });
      await page.goto('/treinador/importacao/assistida');
      await expect(page.getByTestId('area-de-soltar')).toBeVisible();
      await arrastar(page, ['foto.png', 'a.pdf', 'b.pdf']);
      const lista = page.getByRole('list', { name: 'Arquivos do último envio' });
      await expect(lista.getByRole('listitem')).toHaveCount(3);
      await expect(lista.getByRole('listitem').nth(0)).toContainText('Recusado');
      await expect(lista.getByText('Formato não aceito. Envie PDF, DOCX, XLSX ou CSV.')).toBeVisible();
      await expect(lista.getByText(/Esta importação já tem arquivos demais/)).toBeVisible();
      await expect(lista.getByRole('listitem').nth(2)).toContainText('Enviado');
      await capturar(page, `importacao-arquivo-recusado-${largura}`);
      // O PNG não subiu; os dois PDFs subiram um a um, e o recusado não parou o seguinte.
      expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `${BASE}/s1/arquivos`)).toHaveLength(2);
      expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === BASE)).toHaveLength(1);
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

test.describe('área de soltar, etapas, termos, destino e seleção, 1280 px', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('arrastar destaca na cor de ação e soltar envia todos os arquivos; botões e limites dentro da área', async ({ page }) => {
    const api = await abrir(page);
    await page.goto('/treinador/importacao/assistida');
    const area = page.getByTestId('area-de-soltar');
    await expect(area.getByText('Arraste os arquivos aqui')).toBeVisible();
    await expect(area.getByRole('button', { name: 'Escolher arquivos' })).toBeVisible();
    await expect(area.getByRole('button', { name: 'Colar texto' })).toBeVisible();
    await expect(area.getByText('PDF, DOCX, XLSX ou CSV · até 20 arquivos, 900 KB cada e 8 MB no total')).toBeVisible();
    const repouso = await area.evaluate((e) => getComputedStyle(e).borderTopColor);
    await arrastar(page, ['treino.pdf', 'dieta.pdf'], false);
    await expect(area.getByText('Solte aqui')).toBeVisible();
    expect(await area.evaluate((e) => getComputedStyle(e).borderTopColor)).not.toBe(repouso);
    await capturar(page, 'importacao-arrastando-1280');
    await area.dispatchEvent('drop', { dataTransfer: await arquivosArrastados(page, ['treino.pdf', 'dieta.pdf']) });
    await expect(page.getByLabel(ENVIADO, { exact: true })).toBeVisible();
    expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `${BASE}/s1/arquivos`)).toHaveLength(2);
    expect(api.errosDaPagina).toEqual([]);
  });

  test('trilha das etapas: cinco, a atual com aria-current="step"; tocar numa etapa rola até a seção; futuras apagadas', async ({ page }) => {
    const api = await abrir(page);
    await page.goto('/treinador/importacao/assistida');
    await expect(trilha(page).getByRole('listitem')).toHaveCount(5);
    await expect(trilha(page).locator('[aria-current="step"]')).toHaveCount(1);
    await expect(trilha(page).locator('[aria-current="step"]')).toContainText('Arquivos');
    await expect(naTrilha(page, 'Etapa 1 de 5: Arquivos, etapa atual')).toBeVisible();
    // Acima da primeira seção.
    expect((await caixaParada(trilha(page)))!.y).toBeLessThan((await caixaParada(page.getByRole('heading', { name: ETAPA1 })))!.y);
    // As futuras ficam à vista, apagadas, com o que liberam.
    await expect(page.getByText('Libera escolher o destino de cada aluno e quem entra na gravação.')).toBeVisible();
    await lerEConferir(page);
    await expect(trilha(page).locator('[aria-current="step"]')).toContainText('Conferir termos e dúvidas');
    await expect(naTrilha(page, 'Etapa 1 de 5: Arquivos, concluída')).toBeVisible();
    await expect(naTrilha(page, 'Etapa 2 de 5: Leitura, concluída')).toBeVisible();
    await expect(naTrilha(page, 'Etapa 3 de 5: Conferir termos e dúvidas, etapa atual, 1 pendência')).toBeVisible();
    // A 4 tem o aluno parecido sem resposta: a pendência aparece na trilha e no cabeçalho da seção.
    await expect(naTrilha(page, 'Etapa 4 de 5: Escolher o que gravar, pendente, 1 pendência')).toBeVisible();
    await expect(page.getByText('1 aluno com pendência', { exact: true })).toBeVisible();
    await expect(page.getByText('1 pendente', { exact: true })).toBeVisible();
    await capturar(page, 'importacao-etapas-1280');
    await naTrilha(page, /^Etapa 5 de 5/).click();
    await expect(page.getByRole('heading', { name: ETAPA5 })).toBeInViewport();
    await naTrilha(page, /^Etapa 4 de 5/).click();
    await expect(page.getByRole('heading', { name: ETAPA4 })).toBeInViewport();
    expect(api.errosDaPagina).toEqual([]);
  });

  test('termos: estado e contagem; "Aceitar N sugestões seguras" conta só as de sugestão única e segura e diz isso no ⓘ', async ({ page }) => {
    let aceitou = false;
    const api = await abrir(page, { lida: SESSAO_COM_REFERENCIA });
    await page.route(`**${BASE}/s1/respostas/sugestoes`, (route) => {
      aceitou = true;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        ...SESSAO_COM_REFERENCIA, revisao: 3,
        duvidas: SESSAO_COM_REFERENCIA.duvidas.map((d) => (d.id === 'd1' ? { ...d, resolvida: true, respostaEscolhida: 'Supino inclinado' } : d)),
      }) });
    });
    await lerEConferir(page);
    await expect(page.getByText('2 pendentes', { exact: true })).toBeVisible();
    // Tabela na largura toda, lista de cartões no estreito: o rótulo é o mesmo.
    const termos = page.getByLabel('Termos para conferir', { exact: true });
    await expect(termos.getByText('Pendente', { exact: true })).toHaveCount(2);
    // whey iso não tem sugestão: o aceitar conta 1, e a linha dele diz "Sem sugestão segura", com "Usar sugestão" desabilitado (15/12).
    const aceitar = page.getByRole('button', { name: 'Aceitar 1 sugestão segura' });
    await expect(aceitar).toBeVisible();
    await expect(page.getByRole('button', { name: 'O que o Aceitar sugestões seguras conta' })).toHaveAccessibleDescription(/única sugestão segura/);
    await expect(termos.getByText('Sem sugestão segura').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Usar sugestão para whey iso' })).toBeDisabled();
    // A ação segmentada cabe na tabela (ou nos cartões): nada passa da borda direita.
    const caixaDosTermos = (await caixaParada(termos))!;
    const manter = (await caixaParada(page.getByRole('button', { name: 'Manter whey iso como está no documento' })))!;
    expect(manter.x + manter.width).toBeLessThanOrEqual(caixaDosTermos.x + caixaDosTermos.width + 1);
    await aceitar.click();
    await expect.poll(() => aceitou).toBe(true);
    await expect(page.getByText('1 pendente', { exact: true })).toBeVisible();
    await expect(termos.getByText('Resolvido', { exact: true })).toHaveCount(1);
    await expect(termos.getByText('Pendente', { exact: true })).toHaveCount(1);
    // Resolvido pela sugestão: o resumo "Usou a sugestão" no lugar do seletor (15/12).
    await expect(termos.getByText('Usou a sugestão', { exact: true })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Ação para sup inc' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Aceitar 1 sugestão segura' })).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });

  test('destino em cartões: cada opção grava pela API; o aluno parecido tem o link da ficha', async ({ page }) => {
    const api = await abrir(page);
    await lerEConferir(page);
    const ficha = page.getByRole('link', { name: 'Abrir a ficha' });
    await expect(ficha).toHaveCount(1);
    await expect(ficha).toHaveAttribute('href', '/treinador/alunos/a1');
    await expect(page.getByText('Parecido pelo mesmo nome', { exact: true })).toBeVisible();
    // O porquê é a descrição do rádio (o leitor de tela o ouve junto do nome).
    await expect(page.getByRole('radio', { name: 'É o aluno Aluno Fictício (já cadastrado)' })).toHaveAccessibleDescription(/mesmo nome/);
    const corpoDoG1 = () => api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === `${BASE}/s1/grupos/g1`).map((p) => p.corpo);
    await page.getByRole('radio', { name: 'Salvar como modelo' }).first().click();
    await expect(page.getByRole('radio', { name: 'Salvar como modelo' }).first()).toBeChecked();
    await page.getByRole('radio', { name: 'Ignorar' }).first().click();
    await expect(page.getByRole('radio', { name: 'Ignorar' }).first()).toBeChecked();
    await expect(page.getByText('Vai ser ignorado', { exact: true }).first()).toBeVisible();
    await page.getByRole('radio', { name: 'Criar aluno novo' }).first().click();
    await expect(page.getByRole('radio', { name: 'Criar aluno novo' }).first()).toBeChecked();
    await expect.poll(corpoDoG1).toEqual([{ destino: 'MODELO_BIBLIOTECA' }, { destino: 'IGNORAR' }, { destino: 'CRIAR_ALUNO' }]);
    // Teclado: as setas só movem o foco (cada escolha grava); Espaço escolhe.
    const novo = page.getByRole('radio', { name: 'Criar aluno novo' }).first();
    await novo.focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: 'Salvar como modelo' }).first()).toBeFocused();
    await expect(novo).toBeChecked();
    await page.keyboard.press('Space');
    await expect(page.getByRole('radio', { name: 'Salvar como modelo' }).first()).toBeChecked();
    expect(api.errosDaPagina).toEqual([]);
  });

  test('seleção: "Limpar seleção" e "Selecionar prontos (N)" com as contagens; desabilitado diz o motivo', async ({ page }) => {
    const api = await abrir(page);
    await lerEConferir(page);
    const caixas = page.getByRole('checkbox', { name: 'Incluir na gravação' });
    await expect(caixas.nth(0)).toBeChecked();
    await page.getByRole('button', { name: 'Limpar seleção (1)' }).click();
    await expect(caixas.nth(0)).not.toBeChecked();
    // Nada marcado: o "Limpar" fica desabilitado com o motivo na dica (a partir de 768 px) e o gravar diz por quê.
    const limpar = page.getByRole('button', { name: 'Limpar seleção (0)' });
    await expect(limpar).toHaveAttribute('aria-disabled', 'true');
    await expect(limpar).toHaveAccessibleDescription('Nenhum aluno selecionado.');
    await expect(gravar(page)).toBeDisabled();
    await expect(page.getByText('0 alunos selecionados · 0 treinos · 0 dietas')).toBeVisible();
    await page.getByRole('button', { name: 'Selecionar prontos (1)' }).click();
    await expect(caixas.nth(0)).toBeChecked();
    await expect(caixas.nth(1)).not.toBeChecked();
    await expect(gravar(page)).toBeEnabled();
    expect(api.errosDaPagina).toEqual([]);
  });
});

test.describe('trilha das etapas, 1920 px', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('não gruda ao rolar: a trilha sai da janela com a página', async ({ page }) => {
    const api = await abrir(page);
    await lerEConferir(page);
    const antes = (await caixaParada(trilha(page)))!;
    await page.mouse.move(900, 700);
    await page.mouse.wheel(0, 1500);
    await expect.poll(async () => (await trilha(page).boundingBox())?.y ?? 0).toBeLessThan(antes.y - 200);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/importacao-1920-rolada.png` });
    expect(api.errosDaPagina).toEqual([]);
  });
});

/**
 * Revisão de 28/11 (lote 0 e lote 2), em 390 e 1280: leitura que não terminou, acrescentar com a sessão aberta, cadastro
 * editável e "Juntar com…", "O que foi lido", termos de um toque, espera longa e a retomada pela tela Importação.
 */
const comParceiro: SessaoDetalhe = {
  ...revisando,
  grupos: [
    grupo('g1', 'Aluna Fictícia', 'PRONTO', { possivelMesmoAluno: true, possiveisParceiros: [{ grupoId: 'g5', nome: 'Aluna Fictícia (outro arquivo)' }] }),
    grupo('g5', 'Aluna Fictícia (outro arquivo)', 'PRONTO', { possivelMesmoAluno: true, possiveisParceiros: [{ grupoId: 'g1', nome: 'Aluna Fictícia' }] }),
  ],
  duvidas: [],
};

/** PDF grande sem nome lido em três partes ("Aluno 1" a "Aluno 3") e um aluno com o nome do arquivo (28/11). */
const semNome: SessaoDetalhe = {
  ...revisando,
  arquivos: [
    { ...revisando.arquivos[0], id: 'f1', nomeOriginal: 'plano.pdf', formato: 'PDF' },
    { ...revisando.arquivos[0], id: 'f2', nomeOriginal: 'Joana Ficticia.pdf', formato: 'PDF' },
  ],
  grupos: [
    grupo('g1', 'Aluno 1', 'PRONTO', { arquivosOrigem: ['plano.pdf'], origemDoNome: 'AUSENTE', cadastro: { nome: 'Aluno 1' } }),
    grupo('g2', 'Aluno 2', 'PRONTO', { arquivosOrigem: ['plano.pdf'], origemDoNome: 'AUSENTE', cadastro: { nome: 'Aluno 2' } }),
    grupo('g3', 'Aluno 3', 'PRONTO', { arquivosOrigem: ['plano.pdf'], origemDoNome: 'AUSENTE', cadastro: { nome: 'Aluno 3' } }),
    grupo('g4', 'Joana Ficticia', 'PRONTO', { arquivosOrigem: ['Joana Ficticia.pdf'], origemDoNome: 'NOME_DO_ARQUIVO', cadastro: { nome: 'Joana Ficticia' } }),
  ],
  duvidas: [],
};

/** Como `lerEConferir`, com os dois arquivos da `semNome`. */
async function lerDoisArquivos(page: Page) {
  await colarELer(page);
  await page.getByRole('button', { name: 'Ler os arquivos' }).click();
  await expect(page.getByLabel(/^Resumo dos arquivos: 2 arquivos · Lido/)).toBeVisible();
}

for (const largura of [390, 1280]) {
  test.describe(`nome não encontrado no documento, ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('sem nome o aluno fica fora da gravação com o motivo; digitar o nome destrava', async ({ page }) => {
      const api = await abrir(page, { lida: semNome });
      await lerDoisArquivos(page);
      await expect(page.getByText(/^Nome não encontrado no documento\. Digite o nome/)).toHaveCount(3);
      await expect(page.getByText(/^Nome não encontrado no documento\. O app usou o nome do arquivo/)).toBeVisible();
      const caixas = page.getByRole('checkbox', { name: 'Incluir na gravação' });
      await expect(caixas).toHaveCount(4);
      for (let i = 0; i < 4; i++) await expect(caixas.nth(i)).toBeDisabled();
      await expect(page.getByText(/^4 alunos novos sem nome não entram na gravação/)).toBeVisible();
      await expect(gravar(page)).toBeDisabled();
      await capturar(page, `importacao-sem-nome-${largura}`);

      // O campo do "Aluno N" vem vazio; o do nome do arquivo vem preenchido e "Usar este nome" confirma.
      await expect(page.getByRole('textbox', { name: 'Nome de Aluno 1' })).toHaveValue('');
      await page.getByRole('button', { name: 'Usar Joana Ficticia como nome do aluno' }).click();
      await expect.poll(() => api.pedidos.find((p) => p.metodo === 'PUT' && p.caminho === `${BASE}/s1/grupos/g4`)?.corpo).toEqual({ nome: 'Joana Ficticia' });
      await expect(page.getByText(/O app usou o nome do arquivo/)).toHaveCount(0);
      await expect(caixas.nth(3)).toBeEnabled();
      // Sem a seleção mexida, quem fica pronto já entra marcado (a seleção nasce com os prontos).
      await expect(caixas.nth(3)).toBeChecked();
      await expect(gravar(page)).toBeEnabled();
      expect(api.errosDaPagina).toEqual([]);
    });

    test('"Juntar as 3 partes" junta num toque, pela API, e o aluno continua sem nome até digitar', async ({ page }) => {
      const api = await abrir(page, { lida: semNome });
      await lerDoisArquivos(page);
      // Só oferece: nada foi juntado sozinho.
      expect(api.pedidos.some((p) => p.caminho.endsWith('/juntar'))).toBe(false);
      await expect(page.getByRole('button', { name: 'Juntar as 3 partes' })).toHaveCount(1);
      await page.getByRole('button', { name: 'Juntar as 3 partes' }).click();
      await expect(page.getByRole('button', { name: 'Juntar as 3 partes' })).toHaveCount(0);
      const juntar = api.pedidos.find((p) => p.caminho === `${BASE}/s1/grupos/g1/juntar`);
      expect(juntar?.corpo).toEqual({ comGruposIds: ['g2', 'g3'] });
      await expect(page.getByText(/^Nome não encontrado no documento\. Digite o nome/)).toHaveCount(1);

      await page.getByRole('textbox', { name: 'Nome de Aluno 1' }).fill('Carla Ficticia');
      await page.getByRole('button', { name: 'Salvar o cadastro de Aluno 1' }).click();
      await expect(page.getByText(/^Nome não encontrado no documento\. Digite o nome/)).toHaveCount(0);
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

for (const largura of [390, 1280]) {
  test.describe(`revisão de 28/11, ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('0.3: leitura que não terminou mostra o aviso e "Tentar ler de novo" lê de novo', async ({ page }) => {
      const api = await abrir(page, { inicial: { ...recebendo, estado: 'ERRO' } });
      await page.goto('/treinador/importacao/assistida?sessaoId=s1');
      await expect(page.getByText('A leitura não terminou. Seus arquivos continuam aqui.')).toBeVisible();
      const tentar = page.getByRole('button', { name: 'Tentar ler de novo' });
      await expect(tentar).toBeFocused();
      await capturar(page, `importacao-leitura-com-erro-${largura}`);
      await tentar.click();
      await expect(page.getByText(LIDO)).toBeVisible();
      expect(api.pedidos.some((p) => p.metodo === 'POST' && p.caminho === `${BASE}/s1/processar`)).toBe(true);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('2.1: com a sessão em revisão ainda dá para acrescentar arquivos e texto', async ({ page }) => {
      const api = await abrir(page);
      await lerEConferir(page);
      // Lida, a etapa 1 é uma linha: "Adicionar arquivos" abre a área de novo.
      await expect(page.getByTestId('area-de-soltar')).toHaveCount(0);
      await page.getByRole('button', { name: 'Adicionar arquivos' }).click();
      await expect(page.getByTestId('area-de-soltar')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Colar texto' })).toBeVisible();
      await arrastar(page, ['mais.pdf']);
      await expect(page.getByRole('list', { name: 'Arquivos do último envio' }).getByText('Enviado')).toBeVisible();
      expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `${BASE}/s1/arquivos`)).toHaveLength(1);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('2.2: corrigir e-mail e WhatsApp antes de gravar, com erro no campo; "O que foi lido" abre o treino', async ({ page }) => {
      const api = await abrir(page);
      await lerEConferir(page);
      const email = page.getByRole('textbox', { name: 'E-mail de Aluna Fictícia' });
      await email.fill('sem-arroba');
      await page.getByRole('button', { name: 'Salvar o cadastro de Aluna Fictícia' }).click();
      await expect(page.getByText('Informe um e-mail válido, como nome@exemplo.com.')).toBeVisible();
      expect(api.pedidos.some((p) => p.metodo === 'PUT' && p.caminho === `${BASE}/s1/grupos/g1`)).toBe(false);
      await email.fill('aluna.nova@exemplo.test');
      await page.getByRole('textbox', { name: 'WhatsApp de Aluna Fictícia' }).fill('11987654321');
      await page.getByRole('button', { name: 'Salvar o cadastro de Aluna Fictícia' }).click();
      await expect(page.getByRole('button', { name: 'Salvar o cadastro de Aluna Fictícia' })).toHaveCount(0);
      const put = api.pedidos.find((p) => p.metodo === 'PUT' && p.caminho === `${BASE}/s1/grupos/g1`);
      expect(put?.corpo).toEqual({ email: 'aluna.nova@exemplo.test', telefone: '(11) 98765-4321' });
      await expect(email).toHaveValue('aluna.nova@exemplo.test');

      await page.getByRole('button', { name: /O que foi lido/ }).first().click();
      await expect(page.getByRole('button', { name: 'Ver o treino de Aluna Fictícia como o aluno' })).toBeVisible();
      await capturar(page, `importacao-o-que-foi-lido-${largura}`);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('2.2: possível mesmo aluno oferece "Juntar com…" e junta pela API', async ({ page }) => {
      const api = await abrir(page, { lida: comParceiro });
      await lerEConferir(page);
      await expect(page.getByText(/Pode ser o mesmo aluno de outro arquivo/).first()).toBeVisible();
      await capturar(page, `importacao-juntar-${largura}`);
      await page.getByRole('button', { name: 'Juntar Aluna Fictícia com Aluna Fictícia (outro arquivo)' }).click();
      await expect(page.getByText(/Pode ser o mesmo aluno de outro arquivo/)).toHaveCount(0);
      const juntar = api.pedidos.find((p) => p.caminho === `${BASE}/s1/grupos/g1/juntar`);
      expect(juntar?.corpo).toEqual({ comGrupoId: 'g5' });
      expect(api.errosDaPagina).toEqual([]);
    });

    test('2.4: "Usar…" aceita a melhor sugestão num toque; "Manter como está" fica o termo, sem dicionário', async ({ page }) => {
      const api = await abrir(page, { lida: comTermosVazios });
      await lerEConferir(page);
      await expect(page.getByText('Termo não conferido entra com o nome do documento, sem vínculo com a biblioteca.', { exact: false })).toBeVisible();
      await page.getByRole('button', { name: 'Usar Supino inclinado para sup inc' }).click();
      await expect(page.getByText('Ficou como: Supino inclinado')).toBeVisible();
      await expect(page.getByText('1 pendente', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Manter whey iso como está no documento' }).click();
      // O último resolvido recolhe a etapa; "Editar" mostra o que ficou, com o resumo da escolha (15/12).
      await expect(page.getByText('2 termos conferidos')).toBeVisible();
      await page.getByRole('button', { name: `Editar a etapa ${ETAPA3}` }).click();
      await expect(page.getByText('Ficou como: whey iso')).toBeVisible();
      await expect(page.getByText('Manteve como está', { exact: true })).toBeVisible();
      const respostas = api.pedidos.filter((p) => p.caminho === `${BASE}/s1/respostas`).map((p) => p.corpo);
      // Sugestão sem vínculo com a biblioteca não vai ao dicionário; a que tem vínculo vai (09/12).
      expect(respostas[0]).toMatchObject({ duvidaId: 'd1', respostaEscolhida: 'Supino inclinado', salvarNoDicionario: false });
      expect(respostas[1]).toMatchObject({ duvidaId: 'd5', respostaEscolhida: 'whey iso', salvarNoDicionario: false });
      await capturar(page, `importacao-termos-um-toque-${largura}`);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('2.6: lendo, a tela diz que dá para sair; 5 falhas seguidas do acompanhamento perguntam se continua', async ({ page }) => {
      test.setTimeout(60_000);
      const api = await abrir(page, { inicial: { ...recebendo, estado: 'PROCESSANDO', leitura: { lidos: 0, total: 1 } }, getFalhaDepoisDe: 1 });
      await page.goto('/treinador/importacao/assistida?sessaoId=s1');
      await expect(page.getByText('Pode sair desta tela: a leitura continua.')).toBeVisible();
      await expect(page.getByText('Lendo 0 de 1 arquivo')).toBeVisible();
      const aviso = page.getByText(/A leitura está demorando mais que o normal/);
      await expect(aviso).toBeVisible({ timeout: 20_000 });
      await capturar(page, `importacao-espera-longa-${largura}`);
      await page.getByRole('button', { name: 'Continuar esperando' }).click();
      await expect(aviso).toHaveCount(0);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('2.6: na fila da consultoria a tela diz que espera outra leitura, sem contagem falsa', async ({ page }) => {
      const api = await abrir(page, { inicial: { ...recebendo, estado: 'PROCESSANDO', leitura: { lidos: 0, total: 1, aguardando: true } } });
      await page.goto('/treinador/importacao/assistida?sessaoId=s1');
      await expect(page.getByText('Na fila: aguardando outra leitura terminar')).toBeVisible();
      await expect(page.getByText(/^Lendo \d+ de/)).toHaveCount(0);
      await expect(page.getByText('Pode sair desta tela: a leitura continua.')).toBeVisible();
      await capturar(page, `importacao-na-fila-${largura}`);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('2.8: tempo da IA esgotado mostra o aviso fixo de atenção', async ({ page }) => {
      const tempo = 'O tempo de leitura com IA acabou: parte do documento foi lida pelas regras fixas. Confira com atenção.';
      const api = await abrir(page, { lida: {
        ...revisando,
        modoProcessamento: { modoEfetivo: 'REGRAS', fallbackParaRegras: true, motivoFallback: 'TEMPO_ESGOTADO' },
        arquivos: revisando.arquivos.map((a) => ({ ...a, motivoFallback: 'TEMPO_ESGOTADO' })),
        // Como a API: o mesmo aviso fixo em cada aluno do arquivo.
        grupos: revisando.grupos.map((g) => (g.estado === 'IGNORADO' ? g : { ...g, avisos: [tempo] })),
      } });
      await lerEConferir(page);
      await expect(page.getByText(tempo).first()).toBeVisible();
      await expect(page.getByText(/Confira com atenção\. Confira/)).toHaveCount(0);
      await capturar(page, `importacao-tempo-esgotado-${largura}`);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('2.6: a tela Importação lista as importações assistidas em aberto e "Retomar" abre a sessão', async ({ page }) => {
      const api = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { permissoes: TODAS, migracaoAssistidaHabilitada: true })),
        'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
        'GET /inscricoes': { corpo: { itens: [], total: 0 } },
        'GET /importacoes': { corpo: { itens: [], total: 0, pagina: 0 } },
        [`GET ${BASE}`]: { corpo: ABERTAS },
        [`GET ${BASE}/{id}`]: { corpo: revisando },
      });
      await page.goto('/treinador/importacao');
      await expect(page.getByRole('heading', { name: 'Importações em aberto' })).toBeVisible();
      await capturar(page, `importacao-tela-em-aberto-${largura}`);
      await page.getByRole('button', { name: 'Retomar a importação de 24/11/2026 14:30' }).click();
      await expect(page).toHaveURL(/\/treinador\/importacao\/assistida\?sessaoId=s1/);
      await expect(page.getByText(LIDO)).toBeVisible();
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('2.8: dicionário da importação lista os termos, remove com confirmação e mostra o vazio', async ({ page }) => {
      let apelidos = [
        { id: 'ap1', tipo: 'EXERCICIO_NAO_RECONHECIDO', termoOriginal: 'sup inc', valorMapeado: 'Supino inclinado', referenciaId: 'e1', criadoEm: '2026-11-20T12:00:00Z' },
        { id: 'ap2', tipo: 'ALIMENTO_NAO_RECONHECIDO', termoOriginal: 'whey iso', valorMapeado: 'Whey Protein', referenciaId: null, criadoEm: '2026-11-21T12:00:00Z' },
      ];
      const api = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { permissoes: TODAS })),
        'GET /importacoes/assistidas/apelidos': (_p, route) => json(route, apelidos),
        'DELETE /importacoes/assistidas/apelidos/{id}': (p, route) => {
          const id = p.caminho.split('/').pop();
          apelidos = apelidos.filter((a) => a.id !== id);
          return route.fulfill({ status: 204 });
        },
      });
      // 10/12: o dicionário é uma aba da Importação; o endereço antigo leva a ela.
      await page.goto('/treinador/importacao/dicionario');
      await expect(page.getByRole('heading', { level: 1, name: 'Importação' })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Dicionário', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByText('Supino inclinado')).toBeVisible();
      await capturar(page, `importacao-dicionario-${largura}`);
      await page.getByRole('button', { name: 'Remover “sup inc” do dicionário' }).click();
      const painel = page.getByRole('alertdialog', { name: 'Remover “sup inc” do dicionário?' });
      await painel.getByRole('button', { name: 'Remover do dicionário' }).click();
      await expect(page.getByText('Supino inclinado')).toHaveCount(0);
      expect(api.pedidos.some((p) => p.metodo === 'DELETE' && p.caminho === '/importacoes/assistidas/apelidos/ap1')).toBe(true);
      await page.getByRole('button', { name: 'Remover “whey iso” do dicionário' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Remover do dicionário' }).click();
      await page.reload();
      await expect(page.getByText('Nenhum termo no dicionário')).toBeVisible();
      await capturar(page, `importacao-dicionario-vazio-${largura}`);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('2.8: dicionário com a importação assistida desligada diz isso em português', async ({ page }) => {
      const api = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { permissoes: TODAS })),
        'GET /importacoes/assistidas/apelidos': erroApi(503, 'Desligada.', 'MIGRACAO_INDISPONIVEL'),
      });
      await page.goto('/treinador/importacao/dicionario');
      await expect(page.getByText('A importação assistida está desligada no momento.')).toBeVisible();
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

/**
 * Cartões de destino em três linhas iguais (15/12): um aluno só com treino e outro com treino, dieta e peso. A linha "O
 * que vai ser gravado" de cada destino sai da mesma regra da barra da gravação; os cartões de uma linha têm a mesma
 * altura, com a última linha no pé (sem área vazia embaixo), e a tela passa pela guarda "sem faixa vazia".
 */
const DESTINOS: SessaoDetalhe = {
  ...revisando,
  grupos: [
    grupo('g1', 'Aluna Só Treino', 'PRONTO', { treino: { sessoes: [{}, {}, {}, {}] } }),
    grupo('g2', 'Aluno Completo', 'PRONTO', {
      destino: 'VINCULAR_EXISTENTE', alunoExistenteId: 'a1', candidatos: [{ alunoId: 'a1', nome: 'Aluno Completo', motivo: 'NOME' }],
      treino: { sessoes: [{}, {}] }, dieta: { refeicoes: [{}] }, pesos: [{ data: '2026-10-01', kg: 70 }, { data: '', kg: 71 }],
    }),
  ],
  duvidas: [],
};

test.describe('cartões de destino (15/12)', () => {
  test('a linha "O que vai ser gravado" de cada destino; "Abrir a ficha" na descrição; contagem da etapa 5 igual', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const api = await abrir(page, { lida: DESTINOS });
    await lerEConferir(page);
    const soTreino = page.getByTestId('destino-NOVO').first();
    await expect(soTreino).toContainText('Aluno novo com: treino (4 divisões)');
    await expect(page.getByTestId('destino-MODELO_BIBLIOTECA').first()).toContainText('Vai para o Planejamento: 1 semana de treino');
    await expect(page.getByTestId('destino-IGNORAR').first()).toContainText('Nada será gravado deste aluno.');
    const ficha = page.getByTestId('destino-aluno:a1');
    // O peso sem data não é gravado: só 1 pesagem.
    await expect(ficha).toContainText('A ficha dele recebe: treino (2 divisões), dieta e peso (1 pesagem)');
    await expect(page.getByTestId('destino-NOVO').nth(1)).toContainText('Aluno novo com: treino (2 divisões), dieta e peso (1 pesagem)');
    await expect(page.getByTestId('destino-MODELO_BIBLIOTECA').nth(1)).toContainText('Vai para o Planejamento: 1 semana de treino e 1 modelo de dieta');
    // "Abrir a ficha" na linha da descrição, em outra aba.
    const link = ficha.getByRole('link', { name: /Abrir a ficha/ });
    await expect(link).toHaveAttribute('target', '_blank');
    const caixaDaDescricao = (await caixaParada(ficha.getByText('Parecido pelo mesmo nome', { exact: true })))!;
    const caixaDoLink = (await caixaParada(link))!;
    expect(Math.abs((caixaDoLink.y + caixaDoLink.height / 2) - (caixaDaDescricao.y + caixaDaDescricao.height / 2))).toBeLessThan(6);
    // A descrição do rádio leva o que vai ser gravado.
    await expect(page.getByRole('radio', { name: 'Criar aluno novo' }).first()).toHaveAccessibleDescription(/Aluno novo com: treino \(4 divisões\)/);
    // Etapa 5: a barra conta pela mesma regra (2 treinos, 1 dieta).
    await expect(page.getByText('2 alunos selecionados · 2 treinos · 1 dieta')).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  for (const r of RESOLUCOES) {
    test(`mesma altura, sem área vazia embaixo e sem faixa vazia · ${r.nome}`, async ({ page }) => {
      await page.setViewportSize({ width: r.largura, height: r.altura });
      const api = await abrir(page, { lida: DESTINOS });
      await lerEConferir(page);
      await page.getByTestId('destino-IGNORAR').first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      const medidas = await page.evaluate(() => Array.from(document.querySelectorAll('[data-testid^="destino-"]')).map((c) => {
        const cartao = c.getBoundingClientRect();
        const pe = c.querySelectorAll('[id]');
        const ultimo = pe[pe.length - 1]?.getBoundingClientRect();
        return { topo: Math.round(cartao.top), altura: Math.round(cartao.height), sobraEmbaixo: ultimo ? Math.round(cartao.bottom - ultimo.bottom) : -1 };
      }));
      // g1: criar, modelo, ignorar; g2: o aluno parecido, criar, modelo, ignorar.
      expect(medidas.length).toBe(7);
      // Cartões na mesma linha (mesmo topo) com a mesma altura; a última linha do texto no pé do cartão.
      const porLinha = new Map<number, number[]>();
      for (const m of medidas) porLinha.set(m.topo, [...(porLinha.get(m.topo) ?? []), m.altura]);
      for (const alturas of porLinha.values()) expect(Math.max(...alturas) - Math.min(...alturas)).toBeLessThanOrEqual(1);
      for (const m of medidas) expect(m.sobraEmbaixo).toBeLessThanOrEqual(16);
      const sobra = await medirSobra(page);
      expect(sobra).not.toBeNull();
      const limite = limiteDeSobra(sobra!.area);
      expect(sobra!.esquerda, `esquerda ${r.nome}`).toBeLessThanOrEqual(limite);
      expect(sobra!.direita, `direita ${r.nome} (${sobra!.maisADireita})`).toBeLessThanOrEqual(limite);
      expect(await vazaParaOLado(page)).toBeFalsy();
      const internas = await medirFaixasInternas(page);
      expect(internas?.faixas ?? []).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
});

/**
 * Cartões de arquivo da etapa 1 (15/12): ícone colorido do tipo no lugar do "PDF" solto, nome numa linha com reticências
 * e o nome inteiro na dica, chips das páginas (âmbar na leitura parcial) e de como foi lido, grade sem buraco e o resumo
 * do cabeçalho sem nome de arquivo. Guarda "sem faixa vazia" com 1, 3 e 7 arquivos nas cinco resoluções.
 */
const NOME_LONGO = 'Plano de treino e dieta completo da aluna fictícia com nome de arquivo bem comprido demais.pdf';
const ARQUIVOS: SessaoDetalhe['arquivos'] = [
  { ...revisando.arquivos[0], id: 'a1', nomeOriginal: NOME_LONGO, formato: 'PDF', modo: 'IA', motivoFallback: null, cobertura: { status: 'COMPLETA', paginasTotal: 6, paginasLidas: 6 } },
  { ...revisando.arquivos[0], id: 'a2', nomeOriginal: 'escaneado.pdf', formato: 'PDF', modo: 'REGRAS', cobertura: { status: 'PARCIAL', paginasTotal: 6, paginasLidas: 4, paginasSemTexto: 2 } },
  { ...revisando.arquivos[0], id: 'a3', nomeOriginal: 'dieta.docx', formato: 'DOCX', modo: 'IA', motivoFallback: null, cobertura: { status: 'COMPLETA', blocos: 12 } },
  { ...revisando.arquivos[0], id: 'a4', nomeOriginal: 'cargas.xlsx', formato: 'XLSX', modo: 'REGRAS' },
  { ...revisando.arquivos[0], id: 'a5', nomeOriginal: 'pesos.csv', formato: 'CSV', modo: 'REGRAS' },
  { ...revisando.arquivos[0], id: 'a6', nomeOriginal: 'print.png', formato: 'PNG', modo: 'IA', motivoFallback: null, enviadoComoArquivo: true },
  { ...revisando.arquivos[0], id: 'a7', nomeOriginal: 'quebrado.pdf', formato: 'PDF', erroCodigo: 'ARQUIVO_ILEGIVEL' },
];
const comArquivos = (n: number): SessaoDetalhe => ({ ...revisando, arquivos: ARQUIVOS.slice(0, n) });

async function abrirArquivos(page: Page, n: number) {
  const api = await abrir(page, { inicial: comArquivos(n), lida: comArquivos(n) });
  await page.goto('/treinador/importacao/assistida?sessaoId=s1');
  await page.getByRole('button', { name: 'Ver a etapa 1 · Arquivos' }).click();
  const lista = page.getByRole('list', { name: 'Arquivos da importação' });
  await expect(lista.getByRole('listitem')).toHaveCount(n);
  return { api, lista };
}

test.describe('cartões de arquivo (15/12)', () => {
  test('ícone do tipo, chips, nome longo com reticências e dica; parcial em âmbar; resumo sem o nome', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const { api, lista } = await abrirArquivos(page, 7);
    const item = (id: string) => page.getByTestId(`arquivo-${id}`);
    await expect(item('a1').getByRole('img', { name: 'PDF (PDF)' })).toBeVisible();
    await expect(item('a3').getByRole('img', { name: 'Documento do Word (DOCX)' })).toBeVisible();
    await expect(item('a4').getByRole('img', { name: 'Planilha do Excel (XLSX)' })).toBeVisible();
    await expect(item('a5').getByRole('img', { name: 'Planilha CSV (CSV)' })).toBeVisible();
    await expect(item('a6').getByRole('img', { name: 'Imagem (PNG)' })).toBeVisible();
    // O "PDF" solto saiu.
    await expect(lista.getByText('PDF', { exact: true })).toHaveCount(0);
    await expect(item('a1').getByText('6/6 páginas', { exact: true })).toBeVisible();
    await expect(item('a1').getByText('Lido com IA', { exact: true })).toBeVisible();
    await expect(item('a2').getByText('Lido sem IA', { exact: true })).toBeVisible();
    await expect(item('a2').getByRole('button', { name: 'Por que "4/6 páginas"' })).toHaveAccessibleDescription('4 de 6 páginas lidas · 2 sem texto');
    await expect(item('a7').getByText('Não lido', { exact: true })).toBeVisible();
    // Nome longo: uma linha, com reticências, e o nome inteiro na dica.
    const nome = item('a1').getByText(NOME_LONGO);
    await expect(item('a1').locator(`[title="${NOME_LONGO}"]`)).toHaveCount(1);
    const corte = await nome.evaluate((el) => ({ cabe: el.scrollWidth <= el.clientWidth, linhas: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)) }));
    expect(corte.cabe).toBe(false);
    expect(corte.linhas).toBe(1);
    // Chip âmbar na leitura parcial: mesma cor do "Pendente" (atenção), diferente do verde do "6/6 páginas".
    const cor = (t: string, id: string) => item(id).getByText(t, { exact: true }).evaluate((el) => getComputedStyle(el).color);
    expect(await cor('4/6 páginas', 'a2')).not.toBe(await cor('6/6 páginas', 'a1'));
    // Resumo do cabeçalho em chips, sem o nome de nenhum arquivo.
    const resumo = page.getByLabel(/^Resumo dos arquivos: /);
    await expect(resumo).toHaveAccessibleName('Resumo dos arquivos: 7 arquivos · 10/12 páginas · Lido com e sem IA · 1 não lido');
    await expect(resumo).not.toContainText('escaneado');
    expect(api.errosDaPagina).toEqual([]);
  });

  for (const r of RESOLUCOES) {
    for (const n of [1, 3, 7]) {
      test(`grade sem buraco e sem faixa vazia · ${n} ${n === 1 ? 'arquivo' : 'arquivos'} · ${r.nome}`, async ({ page }) => {
        await page.setViewportSize({ width: r.largura, height: r.altura });
        const { api } = await abrirArquivos(page, n);
        await page.waitForTimeout(300);
        const caixas = await page.evaluate(() => Array.from(document.querySelectorAll('[data-testid^="arquivo-"]')).map((c) => {
          const b = c.getBoundingClientRect();
          const lista = c.closest('[role="list"]')!.getBoundingClientRect();
          return { topo: Math.round(b.top), esquerda: Math.round(b.left), direita: Math.round(b.right), fimDaLista: Math.round(lista.right), inicioDaLista: Math.round(lista.left) };
        }));
        // Cada linha começa na borda esquerda da lista e termina na direita: nenhum buraco, nem na última linha.
        const porLinha = new Map<number, typeof caixas>();
        for (const c of caixas) porLinha.set(c.topo, [...(porLinha.get(c.topo) ?? []), c]);
        for (const linha of porLinha.values()) {
          expect(Math.min(...linha.map((c) => c.esquerda)) - linha[0].inicioDaLista).toBeLessThanOrEqual(1);
          expect(linha[0].fimDaLista - Math.max(...linha.map((c) => c.direita))).toBeLessThanOrEqual(1);
          expect(linha.length).toBeLessThanOrEqual(4);
        }
        const sobra = await medirSobra(page);
        expect(sobra).not.toBeNull();
        const limite = limiteDeSobra(sobra!.area);
        expect(sobra!.esquerda, `esquerda ${r.nome}`).toBeLessThanOrEqual(limite);
        expect(sobra!.direita, `direita ${r.nome} (${sobra!.maisADireita})`).toBeLessThanOrEqual(limite);
        expect(await vazaParaOLado(page)).toBeFalsy();
        expect((await medirFaixasInternas(page))?.faixas ?? []).toEqual([]);
        expect(api.errosDaPagina).toEqual([]);
      });
    }
  }
});

/**
 * Termos alinhados (15/12, 1B): todas as linhas com a mesma estrutura e altura mínima; o seletor com moldura nas pendentes,
 * "Usar sugestão" desabilitado sem sugestão segura; o resolvido com o resumo e o "Desfazer" na mesma linha; pendentes
 * antes dos resolvidos; "Corrigir" abre a escolha da biblioteca com a busca preenchida e o grupo inferido.
 */
const TERMOS: SessaoDetalhe = {
  ...revisando,
  duvidas: [
    { id: 'd6', tipo: 'EXERCICIO_NAO_RECONHECIDO', termoOriginal: 'leg prss', trechoOriginal: 'leg prss 3x12', arquivoOrigem: 'Mensagens de teste',
      ocorrencias: 1, sugestoes: [], resolvida: true, respostaEscolhida: 'Leg press 45' },
    { id: 'd1', tipo: 'EXERCICIO_NAO_RECONHECIDO', termoOriginal: 'remada baixa na polia', trechoOriginal: 'remada baixa na polia 4x10', arquivoOrigem: 'Mensagens de teste',
      ocorrencias: 2, sugestoes: [{ termo: 'Remada baixa', origem: 'BIBLIOTECA', referenciaId: 'e2', nota: 0.9 }], resolvida: false },
    { id: 'd5', tipo: 'ALIMENTO_NAO_RECONHECIDO', termoOriginal: 'whey iso', trechoOriginal: '30g whey iso', arquivoOrigem: 'Mensagens de teste',
      ocorrencias: 1, sugestoes: [], resolvida: false },
  ],
  decisoes: [{ decisaoId: 'x6', duvidaId: 'd6', ocorrenciaIds: [], tipo: 'EXERCICIO_NAO_RECONHECIDO', valorExtraido: 'leg prss', valorAplicado: 'Leg press 45', ativa: true }],
};
const BIBLIOTECA_DE_EXERCICIOS = [
  { id: 'e1', nome: 'Supino inclinado', grupoMuscular: 'Peito', modalidade: 'PESO_LIVRE', videoUrl: null, ativo: true },
  { id: 'e2', nome: 'Remada baixa', grupoMuscular: 'Costas', modalidade: 'MAQUINA', videoUrl: null, ativo: true },
  { id: 'e3', nome: 'Remada curvada', grupoMuscular: 'Costas', modalidade: 'PESO_LIVRE', videoUrl: null, ativo: true },
];

// A tabela (colunas) a partir de 960 px de largura da seção; abaixo, cartões.
for (const largura of [1920, 2560]) {
  test.describe(`termos alinhados (15/12), ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('mesma altura mínima, moldura nas pendentes, resolvido com "Desfazer" na linha, pendentes primeiro', async ({ page }) => {
      const api = await abrir(page, { lida: TERMOS, permissoes: [...TODAS, 'BIBLIOTECA_LER'] });
      await page.route(`**${BASE}/s1/respostas/x6/revogar`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        ...TERMOS, revisao: 5, decisoes: [], duvidas: TERMOS.duvidas.map((d) => (d.id === 'd6' ? { ...d, resolvida: false, respostaEscolhida: null } : d)),
      }) }));
      await lerEConferir(page);
      const tabela = page.getByRole('table', { name: 'Termos para conferir' });
      const linhas = tabela.getByRole('row').filter({ has: page.getByRole('cell') });
      await expect(linhas).toHaveCount(3);
      // Ordem: pendentes (na ordem do documento), depois o resolvido.
      await expect(linhas.nth(0)).toContainText('remada baixa na polia');
      await expect(linhas.nth(1)).toContainText('whey iso');
      await expect(linhas.nth(2)).toContainText('leg prss');
      // Mesma altura mínima (a da coluna Ação), centradas.
      const alturas = await linhas.evaluateAll((ls) => ls.map((l) => Math.round(l.getBoundingClientRect().height)));
      expect(Math.max(...alturas) - Math.min(...alturas)).toBeLessThanOrEqual(2);
      // Pendente: três botões soltos com contorno (21/12, sem a trilha colada), nada escolhido; sem sugestão segura, "Usar
      // sugestão" desabilitado com o motivo.
      const grupo = page.getByRole('group', { name: 'Ação para whey iso' });
      const contornos = await grupo.getByRole('button').evaluateAll((bs) => bs.map((b) => parseFloat(getComputedStyle(b).borderTopWidth)));
      expect(contornos).toHaveLength(3);
      for (const c of contornos) expect(c).toBeGreaterThanOrEqual(1);
      await expect(grupo.getByRole('button', { pressed: true })).toHaveCount(0);
      const usar = grupo.getByRole('button', { name: 'Usar sugestão para whey iso' });
      await expect(usar).toBeDisabled();
      await expect(linhas.nth(1)).toContainText('Sem sugestão segura');
      // Resolvido: o resumo e o "Desfazer" na mesma linha; nada de seletor inteiro.
      await expect(page.getByRole('group', { name: 'Ação para leg prss' })).toHaveCount(0);
      const resumo = linhas.nth(2).getByText('Corrigiu', { exact: true });
      const desfazer = linhas.nth(2).getByRole('button', { name: 'Desfazer a resposta de leg prss' });
      const a = (await caixaParada(resumo))!;
      const b = (await caixaParada(desfazer))!;
      expect(Math.abs((a.y + a.height / 2) - (b.y + b.height / 2))).toBeLessThan(6);
      expect(b.x).toBeGreaterThan(a.x + a.width);
      await expect(linhas.nth(2)).toContainText('Ficou como: Leg press 45');
      // Desfazer volta o termo para pendente (agora com o seletor).
      await desfazer.click();
      await expect(page.getByRole('group', { name: 'Ação para leg prss' })).toBeVisible();
      expect(api.errosDaPagina).toEqual([]);
    });

    test('"Corrigir" abre a escolha da biblioteca com a busca preenchida e o grupo inferido; escolher responde', async ({ page }) => {
      const api = await abrir(page, { lida: TERMOS, permissoes: [...TODAS, 'BIBLIOTECA_LER'] });
      await page.route(/\/exercicios(\?.*)?$/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(BIBLIOTECA_DE_EXERCICIOS) }));
      await lerEConferir(page);
      await page.getByRole('button', { name: 'Corrigir o termo remada baixa na polia' }).click();
      const folha = page.getByRole('dialog');
      const busca = folha.getByRole('combobox').or(folha.getByRole('searchbox')).or(folha.getByRole('textbox')).first();
      await expect(busca).toHaveValue('remada baixa na polia');
      // O grupo inferido ("remada" → Costas) vem como filtro.
      await expect(folha.getByText('Costas').first()).toBeVisible();
      await busca.fill('remada');
      await folha.getByRole('option', { name: /Remada curvada/ }).click();
      await expect.poll(() => api.pedidos.filter((p) => p.caminho === `${BASE}/s1/respostas`).map((p) => p.corpo))
        .toEqual([expect.objectContaining({ duvidaId: 'd1', respostaEscolhida: 'Remada curvada' })]);
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

test.describe('termos alinhados (15/12): guarda "sem faixa vazia"', () => {
  for (const r of RESOLUCOES) {
    test(`etapa 3 sem faixa vazia · ${r.nome}`, async ({ page }) => {
      await page.setViewportSize({ width: r.largura, height: r.altura });
      const api = await abrir(page, { lida: TERMOS, permissoes: [...TODAS, 'BIBLIOTECA_LER'] });
      await lerEConferir(page);
      await page.getByLabel('Termos para conferir', { exact: true }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      const sobra = await medirSobra(page);
      expect(sobra).not.toBeNull();
      const limite = limiteDeSobra(sobra!.area);
      expect(sobra!.esquerda, `esquerda ${r.nome}`).toBeLessThanOrEqual(limite);
      expect(sobra!.direita, `direita ${r.nome} (${sobra!.maisADireita})`).toBeLessThanOrEqual(limite);
      expect(await vazaParaOLado(page)).toBeFalsy();
      expect((await medirFaixasInternas(page))?.faixas ?? []).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
});

/** Situação do aluno lida do documento (15/12): "Pausado" não é Ativo nem Inativo, então vira dúvida por palavra. */
const comSituacao: SessaoDetalhe = {
  ...revisando,
  grupos: [
    grupo('g1', 'Aluna Fictícia', 'PRONTO'),
    grupo('g5', 'Aluno Pausado', 'COM_DUVIDAS', { cadastro: { nome: 'Aluno Pausado', email: 'g5@exemplo.test', ativo: null, situacao: 'Pausado' } }),
  ],
  duvidas: [{
    id: 'situacao-1', tipo: 'SITUACAO_DO_ALUNO', termoOriginal: 'Pausado', trechoOriginal: '', arquivoOrigem: 'Mensagens de teste',
    ocorrencias: 1, ocorrenciaIds: ['g5'], sugestoes: [], resolvida: false,
  }],
};

for (const largura of [390, 1280]) {
  test.describe(`situação do aluno em dúvida, ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('sem escolha o aluno fica "Falta: definir situação" e fora dos prontos; Inativo destrava e "Desfazer" volta', async ({ page }) => {
      const api = await abrir(page, { lida: comSituacao });
      // A escolha também troca o "ativo" do aluno e cria a decisão, como a API.
      const respostas: unknown[] = [];
      await page.route(`**${BASE}/s1/respostas`, async (route) => {
        respostas.push(route.request().postDataJSON());
        const { respostaEscolhida } = route.request().postDataJSON() as { respostaEscolhida: string };
        const atual = comSituacao;
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
          ...atual, revisao: 5, hashPrevia: 'h5',
          duvidas: atual.duvidas.map((d) => ({ ...d, resolvida: true, respostaEscolhida })),
          decisoes: [{ decisaoId: 'x1', duvidaId: 'situacao-1', ocorrenciaIds: ['g5'], tipo: 'SITUACAO_DO_ALUNO', valorExtraido: 'Pausado', valorAplicado: respostaEscolhida, ativa: true }],
          grupos: atual.grupos.map((g) => (g.id === 'g5' ? { ...g, estado: 'PRONTO', cadastro: { ...g.cadastro!, ativo: respostaEscolhida === 'ATIVO' } } : g)),
        }) });
      });
      await page.route(`**${BASE}/s1/respostas/x1/revogar`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...comSituacao, revisao: 6, hashPrevia: 'h6' }) }));
      await lerEConferir(page);

      await expect(page.getByText('Falta: definir situação')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Selecionar prontos (1)' })).toBeVisible();
      const escolha = page.getByRole('radiogroup', { name: 'Situação de “Pausado”' });
      await expect(escolha.getByRole('radio', { name: 'Ativo', exact: true })).not.toBeChecked();
      await expect(escolha.getByRole('radio', { name: 'Inativo' })).not.toBeChecked();
      await expect(page.getByText('1 aluno', { exact: true })).toBeVisible();

      await escolha.getByRole('radio', { name: 'Inativo' }).click();
      await expect.poll(() => respostas[0])
        .toMatchObject({ duvidaId: 'situacao-1', respostaEscolhida: 'INATIVO' });
      // O último termo resolvido recolhe a etapa 3; "Editar" reabre com o resumo e o "Desfazer".
      await expect(page.getByText('Falta: definir situação')).toHaveCount(0);
      await page.getByRole('button', { name: `Editar a etapa ${ETAPA3}` }).click();
      await expect(page.getByText('Entra como Inativo')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Selecionar prontos (2)' })).toBeVisible();
      await capturar(page, `importacao-situacao-${largura}`);

      await page.getByRole('button', { name: 'Desfazer a situação de Pausado' }).click();
      await expect(page.getByText('Falta: definir situação')).toBeVisible();
      await expect(page.getByRole('radiogroup', { name: 'Situação de “Pausado”' })).toBeVisible();
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

/** 3A: migração de fichas, página por página, sem refazer o que já está certo. */
const duasPaginas: SessaoDetalhe = {
  ...revisando,
  arquivos: [
    { ...revisando.arquivos[0], id: 'f1', nomeOriginal: 'Mensagens de teste', formato: 'TEXTO_LIVRE' },
    { ...revisando.arquivos[0], id: 'f2', nomeOriginal: 'pagina-de-teste.jpg', formato: 'JPG' },
  ],
  grupos: [
    grupo('g1', 'Aluna Fictícia', 'PRONTO', {
      treino: { sessoes: [{ uid: 's', nome: 'A', exercicios: [{ uid: 'e1', nome: 'sup inc', series: [{ uid: 'r1' }] }] }] },
      paginas: [{ arquivoId: 'f1' }, { arquivoId: 'f2' }],
      avaliacoes: [{ data: '2026-03-02', medidas: { cintura: 80 } }],
      anamnese: [{ pergunta: 'Você fuma?', resposta: 'Não' }],
    }),
    grupo('g2', 'Ficha sem nome', 'PRONTO', { arquivosOrigem: ['pagina-de-teste.jpg'] }),
  ],
  duvidas: [{ ...revisando.duvidas[0], ocorrenciaIds: ['e1'] }],
};
const COM_ANAMNESE = [...TODAS, 'ANAMNESE_LER', 'ANAMNESE_ALTERAR'];

async function abrirMigracao(page: Page, tema = 'CLARO') {
  await page.addInitScript(([id, tm]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: tm, contraste: 'PADRAO' })), [TREINADOR.id, tema]);
  let atual = duasPaginas;
  const responder = (_p: unknown, route: Parameters<typeof json>[0]) => json(route, atual);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: COM_ANAMNESE, migracaoAssistidaHabilitada: true })),
    'GET /importacoes': { corpo: { itens: [], total: 0, pagina: 0, tamanho: 30 } },
    'GET /questionarios/opcoes': { corpo: [{ id: 'q1', nome: 'Anamnese de teste', padrao: true }] },
    'GET /importacoes/assistidas/anamneses/{q}/perguntas': { corpo: [{ id: 'p1', rotulo: 'Você fuma?', tipo: 'SIM_NAO' }] },
    [`POST ${BASE}`]: { corpo: { ...recebendo, arquivos: [] } },
    [`POST ${BASE}/{id}/arquivos`]: { corpo: recebendo.arquivos[0] },
    [`GET ${BASE}`]: { corpo: [] },
    [`GET ${BASE}/{id}`]: responder,
    [`PUT ${BASE}/{id}/revisao`]: { status: 200 },
    [`GET ${BASE}/{id}/arquivos/{a}/conteudo`]: (_p, route) => route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: 'Aluna Fictícia\nTreino A\nsup inc 4x10\nremada 3x12' }),
    [`DELETE ${BASE}/{id}/arquivos/{a}`]: (p, route) => {
      const id = p.caminho.split('/').pop();
      atual = { ...atual, revisao: atual.revisao + 1, arquivos: atual.arquivos.filter((a) => a.id !== id) };
      return json(route, atual);
    },
    [`POST ${BASE}/{id}/grupos/{g}/separar`]: responder,
    [`POST ${BASE}/{id}/grupos/{g}/juntar`]: responder,
    [`POST ${BASE}/{id}/confirmar`]: { corpo: resultado({ gruposImportados: 2, alunosCriados: 2, avaliacoesGravadas: 1, anamnesesCriadas: 1 }) },
  });
}

for (const [largura, tema] of [[390, 'CLARO'], [390, 'ESCURO'], [1280, 'CLARO'], [1280, 'ESCURO']] as const) {
  test.describe(`migração de fichas (3A), ${largura} px, ${tema}`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('origem da dúvida, página excluída com confirmação, reunir e separar, partes e anamnese na gravação', async ({ page }) => {
      const api = await abrirMigracao(page, tema);
      await page.goto('/treinador/importacao/assistida?sessaoId=s1');
      await expect(page.getByText('Sem correspondência na biblioteca: sup inc.')).toBeVisible();
      await expect(page.getByText('Série sem repetições no documento: sup inc.')).toBeVisible();
      await capturar(page, `migracao-revisao-${largura}-${tema}`);

      await page.getByRole('button', { name: 'Ver a origem de sup inc' }).click();
      await expect(page.getByText('sup inc 4x10', { exact: true }).last()).toBeVisible();
      await expect(page.getByText('remada 3x12')).toBeVisible();
      await capturar(page, `migracao-origem-${largura}-${tema}`);
      await page.keyboard.press('Escape');
      await expect(page.getByText('remada 3x12')).toHaveCount(0);

      await page.getByRole('button', { name: 'Separar as 2 páginas de Aluna Fictícia' }).click();
      await page.getByRole('button', { name: 'Reunir Aluna Fictícia com outra ficha' }).click();
      await page.getByText('Ficha sem nome · pagina-de-teste.jpg').last().click();
      await expect(page.getByText(/Só reúna se for a mesma pessoa/)).toBeVisible();
      await page.getByRole('button', { name: 'Reunir', exact: true }).click();
      await expect.poll(() => api.pedidos.find((p) => p.caminho === `${BASE}/s1/grupos/g1/juntar`)?.corpo).toEqual({ comGrupoId: 'g2', mesmaFicha: true });

      await page.getByRole('button', { name: 'Dietas', exact: true }).click();
      await page.getByRole('button', { name: /Questionário de anamnese/ }).click();
      await page.getByText('Anamnese de teste', { exact: true }).last().click();
      await page.getByRole('button', { name: 'Confirmar perguntas' }).click();
      await expect(page.getByText('1 pergunta conferida: as respostas vão junto na gravação.')).toBeVisible();
      await capturar(page, `migracao-anamnese-${largura}-${tema}`);
      await expect.poll(() => (api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === `${BASE}/s1/revisao`).pop()?.corpo as { partes?: string[] } | undefined)?.partes)
        .toEqual(['TREINO', 'AVALIACOES']);

      await page.getByRole('button', { name: /^Gravar selecionados/ }).click();
      await expect.poll(() => api.pedidos.find((p) => p.caminho === `${BASE}/s1/confirmar`)?.corpo).toMatchObject({
        partes: ['TREINO', 'AVALIACOES'], anamnese: { questionarioId: 'q1', perguntas: { 'Você fuma?': 'p1' } },
      });

      await page.getByRole('button', { name: 'Ver a etapa 1 · Arquivos' }).click();
      await page.getByRole('button', { name: 'Excluir pagina-de-teste.jpg' }).click();
      await capturar(page, `migracao-arquivos-${largura}-${tema}`);
      await page.getByRole('button', { name: 'Excluir', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Excluir pagina-de-teste.jpg' })).toHaveCount(0);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  });

  test.describe(`entrada da migração (3A), ${largura} px, ${tema}`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('na lista de importações: o que trazer e colar texto levam à conferência com o campo aberto', async ({ page }) => {
      await abrirMigracao(page, tema);
      await page.goto('/treinador/importacao');
      await expect(page.getByText('Trazer alunos, treinos e avaliações')).toBeVisible();
      await expect(page.getByText('até 20 arquivos, 900 KB cada e 8 MB no total')).toBeVisible();
      await capturar(page, `migracao-entrada-${largura}-${tema}`);
      await page.getByRole('radio', { name: 'Só treinos' }).click();
      await page.getByRole('button', { name: 'Colar texto' }).click();
      await expect(page).toHaveURL(/trazer=treinos/);
      await expect(page.getByRole('textbox', { name: /^Texto colado/ })).toBeVisible();
    });

    test('na lista de importações: soltar arquivo na área leva à conferência e ele sobe', async ({ page }) => {
      const api = await abrirMigracao(page, tema);
      await page.goto('/treinador/importacao');
      const area = page.getByTestId('area-da-entrada');
      await expect(area.getByRole('button', { name: 'Escolher arquivos' })).toBeVisible();
      await area.dispatchEvent('drop', { dataTransfer: await arquivosArrastados(page, ['treino.pdf']) });
      await expect(page).toHaveURL(/importacao\/assistida/);
      await expect.poll(() => api.pedidos.some((p) => p.metodo === 'POST' && /\/arquivos$/.test(p.caminho))).toBe(true);
    });
  });
}
