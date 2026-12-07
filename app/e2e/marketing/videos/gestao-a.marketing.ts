import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';

import type { RegraDeAtencaoEnvio, RegrasDeAtencaoResposta, SalvarRegrasDeAtencao } from '../../../src/api/tipos';
import type { Lembretes, LembretesRequest } from '../../../src/api/financeiroTipos';
import type { ContratoDoAlunoResumo, ContratoResumo } from '../../../src/api/contratos';
import { erroApi, json, type RespostasApi } from '../../api-falsa';
import { CONTEUDO_TREINO } from '../fatia-01-treino-dieta';
import { ALUNO_CAMILA, ALUNO_LUCAS, HOJE_DATA, TREINADORA_AURORA, prepararAlunoAurora, prepararPublicoAurora, prepararTreinadoraAurora } from '../seed-base-aurora';
import {
  ACEITE_INTERESSADA, ASSINADO_EM, ATUALIZACAO_CAMILA_ID, CONTRATO_LUCAS_ID, MODELOS_CONTRATO, PREVIA_CONTRATO_LUCAS, PREVIA_MODELO,
  contratoDetalhe, contratoDoAluno, AVALIACOES_LUCAS, FICHA_LUCAS, PESOS_LUCAS, ATUALIZACOES_PARA_REVISAR, COBRANCAS, CODIGO_INSCRICAO, CONFIGURACAO_INSCRICAO,
  DETALHE_CAMILA, DETALHE_INTERESSADA, INTERESSADA, LEMBRETES_INICIAIS, LINKS_INSCRICAO, OPCOES_ANAMNESE, OUTROS_INTERESSADOS,
  PAGINA_PUBLICA, PAINEL_FINANCEIRO, PESOS_CAMILA, PLANOS_FINANCEIRO, PLANOS_FINANCEIRO_INSCRICAO, PLANOS_REFERENCIA, REGRAS_INICIAIS,
  RESUMO_INTERESSADA, RETORNOS_PENDENTES, contagensInteressados, totaisDasCobrancas,
} from './gestao-a-dados';
import { estado } from './estado';
import { GravadorFluxo, prepararPaginaParaVideo } from './gravador-fluxo';

test.use({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
  contextOptions: { reducedMotion: 'reduce' },
});

type ApiSimulada = { naoTratadas: string[]; errosDaPagina: string[] };

/** Junta as APIs de várias janelas: o gravador confere rotas não simuladas e exceções de todas. */
function juntarApis(...apis: ApiSimulada[]): ApiSimulada {
  return {
    get naoTratadas() { return apis.flatMap((a) => a.naoTratadas); },
    get errosDaPagina() { return apis.flatMap((a) => a.errosDaPagina); },
  };
}

/** Outra janela (contexto próprio): o `use` da config não vale aqui, então tudo vai explícito. */
async function novaJanela(browser: Browser, largura: number, altura: number, escala: number): Promise<{ contexto: BrowserContext; pagina: Page }> {
  const contexto = await browser.newContext({
    baseURL: `http://localhost:${process.env.E2E_PORTA ?? 8301}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    colorScheme: 'dark',
    reducedMotion: 'reduce',
    viewport: { width: largura, height: altura },
    deviceScaleFactor: escala,
    hasTouch: largura < 600,
    isMobile: false,
  });
  const pagina = await contexto.newPage();
  await prepararPaginaParaVideo(pagina);
  return { contexto, pagina };
}

/** Espera o aviso (toast) sumir, para não sobrar no quadro seguinte. */
async function semAviso(page: Page, texto: string) {
  await expect(page.getByText(texto, { exact: true })).toBeHidden({ timeout: 15_000 });
}

// =====================================================================================================================
// P09 · Regras de atenção
// =====================================================================================================================

/** O treino que a Camila via no envio (o mesmo conteúdo do plano da consultoria, só para o "O que está prescrito"). */
const PRESCRICAO_TREINO_CAMILA = {
  referencia: DETALHE_CAMILA.enviadaEm,
  versao: {
    id: 'vt100000-0000-4000-8000-000000000102', planoId: 'pt100000-0000-4000-8000-000000000102', numero: 3,
    titulo: 'Treino de Camila Rocha', inicio: '2026-11-16', fim: HOJE_DATA, publicadoEm: '2026-11-16T10:00:00-03:00',
    conteudo: CONTEUDO_TREINO,
  },
};

test('P09 Regras de atenção', async ({ page }) => {
  await prepararPaginaParaVideo(page);
  const regras = estado<RegrasDeAtencaoResposta>(structuredClone(REGRAS_INICIAIS));
  let proximoId = 10;
  const api = await prepararTreinadoraAurora(page, {
    rotasExtras: {
      'GET /regras-de-atencao': (_p, route) => json(route, regras.valor),
      'PUT /regras-de-atencao': (p, route) => {
        const corpo = p.corpo as SalvarRegrasDeAtencao;
        const gravadas = corpo.regras.map((r: RegraDeAtencaoEnvio) => ({
          id: r.id ?? `r1000000-0000-4000-8000-0000000000${proximoId++}`,
          tipo: r.tipo, perguntaId: r.perguntaId, limite: r.limite, ativa: r.ativa,
        }));
        regras.valor = { ...regras.valor, versao: regras.valor.versao + 1, regras: gravadas };
        return json(route, regras.valor);
      },
      'GET /responsaveis': { corpo: [{ id: TREINADORA_AURORA.id, nome: TREINADORA_AURORA.nome }] },
      'GET /atualizacoes/pagina': { corpo: { itens: ATUALIZACOES_PARA_REVISAR, total: ATUALIZACOES_PARA_REVISAR.length } },
      'GET /atualizacoes/contagens': { corpo: { PARA_REVISAR: 5, ATRASADAS: 1, AVISARAM_ATRASO: 0, PROXIMAS: 3 } },
      'GET /atualizacoes': { corpo: ATUALIZACOES_PARA_REVISAR },
      [`GET /atualizacoes/${ATUALIZACAO_CAMILA_ID}`]: { corpo: DETALHE_CAMILA },
      [`GET /atualizacoes/${ATUALIZACAO_CAMILA_ID}/prescricao/treino`]: { corpo: PRESCRICAO_TREINO_CAMILA },
      [`GET /atualizacoes/${ATUALIZACAO_CAMILA_ID}/prescricao/dieta`]: { corpo: { referencia: DETALHE_CAMILA.enviadaEm, versao: null } },
      [`GET /alunos/${ALUNO_CAMILA.id}/pesos`]: { corpo: PESOS_CAMILA },
    },
  });

  const g = new GravadorFluxo(page, { id: 'P09', nomeCurto: 'regras-de-atencao', titulo: 'Regras de atenção', superficie: 'painel', api });

  await page.goto('/treinador/configuracoes/regras-de-atencao');
  await expect(page.getByText('2 de 8 ligadas')).toBeVisible();
  const cartaoPeso = page.getByTestId('regra-PESO_MUDOU');
  const interruptorPeso = cartaoPeso.getByRole('switch', { name: 'Peso mudou' });
  await g.quadro({
    passo: 'regras-com-duas-ligadas',
    descricao: 'Configurações › Regras de atenção com duas regras ligadas (Nota até um número e Resposta Sim), "2 de 8 ligadas"',
    foco: page.getByText('Me avise quando').locator('xpath=../..'),
    toque: interruptorPeso,
  });

  await interruptorPeso.click();
  const campoPeso = cartaoPeso.getByRole('textbox', { name: 'Mudou pelo menos (kg)' });
  await expect(campoPeso).toBeVisible();
  await g.quadro({
    passo: 'criando-regra-peso',
    descricao: 'Interruptor "Peso mudou" ligado: o cartão abre a frase com o número vazio (o app não sugere número)',
    foco: cartaoPeso,
    toque: campoPeso,
  });

  await campoPeso.fill('1,5');
  await campoPeso.blur();
  const salvar = page.getByRole('button', { name: 'Salvar regras' });
  await expect(salvar).toBeVisible();
  await g.quadro({
    passo: 'numero-preenchido',
    descricao: 'Número da regra preenchido: "Avisar quando o peso mudar 1,5 kg ou mais"; o rodapé "Alterações não salvas" aparece',
    foco: campoPeso,
    digitado: '1,5',
    toque: salvar,
  });

  await salvar.click();
  await expect(page.getByText('3 de 8 ligadas')).toBeVisible();
  await expect(salvar).toBeHidden();
  await semAviso(page, 'Regras de atenção salvas.');
  const menuAtualizacoes = page.getByRole('link', { name: /^Atualizações/ }).first();
  await g.quadro({
    passo: 'regra-salva',
    descricao: 'Regra salva: "3 de 8 ligadas", o cartão "Peso mudou" pintado e sem o rodapé de alterações',
    foco: [page.getByText('3 de 8 ligadas'), cartaoPeso],
    toque: menuAtualizacoes,
  });

  await menuAtualizacoes.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Atualizações' })).toBeVisible();
  await expect(page.getByText('2 pontos de atenção', { exact: true })).toBeVisible();
  const linhaCamila = page.getByRole('link', { name: /^Abrir atualização de Camila Rocha/ });
  await g.quadro({
    passo: 'lista-com-aviso-de-atencao',
    descricao: 'Atualizações para revisar: selo "2 pontos de atenção" em Camila Rocha e "1 ponto de atenção" em Pedro Henrique Costa',
    foco: page.getByText('2 pontos de atenção', { exact: true }).locator('xpath=ancestor::*[@role="link" or @href][1]'),
    toque: linhaCamila,
  });

  await linhaCamila.click();
  await expect(page.getByText('Sua regra: Sono 5 ou menos', { exact: false }).first()).toBeVisible();
  await g.quadro({
    passo: 'atualizacao-com-pontos-de-atencao',
    descricao: 'Revisão da atualização de Camila Rocha: os pontos de atenção no topo do "O que mudou", com a regra que bateu',
    foco: page.getByText('2 pontos de atenção', { exact: true }).first().locator('xpath=../..'),
  });
  await g.paginaInteira();
  await g.finalizar();
});

// =====================================================================================================================
// P13 · Cobranças e lembretes
// =====================================================================================================================

test('P13 Cobranças e lembretes', async ({ page }) => {
  await prepararPaginaParaVideo(page);
  const lembretes = estado<Lembretes>(structuredClone(LEMBRETES_INICIAIS));
  const api = await prepararTreinadoraAurora(page, {
    rotasExtras: {
      'GET /financeiro/painel': { corpo: PAINEL_FINANCEIRO },
      'GET /financeiro/planos': (p, route) => json(route, p.busca.get('arquivados') === 'true' ? [] : PLANOS_FINANCEIRO),
      'GET /financeiro/conferencias': { corpo: { itens: [] } },
      'GET /financeiro/cobrancas': (_p, route) =>
        json(route, { itens: COBRANCAS, total: COBRANCAS.length, pagina: 0, totais: totaisDasCobrancas(COBRANCAS) }),
      'GET /responsaveis': { corpo: [{ id: TREINADORA_AURORA.id, nome: TREINADORA_AURORA.nome }] },
      'GET /financeiro/lembretes': (_p, route) => json(route, lembretes.valor),
      'PUT /financeiro/lembretes': (p, route) => {
        const corpo = p.corpo as LembretesRequest;
        lembretes.valor = { ...lembretes.valor, ...corpo, versao: (lembretes.valor.versao ?? 0) + 1 };
        return json(route, lembretes.valor);
      },
    },
  });

  const g = new GravadorFluxo(page, { id: 'P13', nomeCurto: 'cobrancas-e-lembretes', titulo: 'Cobranças e lembretes', superficie: 'painel', api });
  const previa: ['previa-email-ficticios'] = ['previa-email-ficticios'];

  await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
  await expect(page.getByRole('tab', { name: 'Cobranças', selected: true })).toBeVisible();
  await expect(page.getByText('Bruno Carvalho', { exact: true }).first()).toBeVisible();
  const abaLembretes = page.getByRole('tab', { name: 'Lembretes' });
  await g.quadro({
    passo: 'lista-de-cobrancas',
    descricao: 'Financeiro › Cobranças: 8 cobranças da Consultoria Aurora (pagas, a vencer e uma vencida) com os totais',
    foco: page.getByRole('table').first(),
    toque: abaLembretes,
  });

  await abaLembretes.click();
  const interruptorNoDia = page.getByRole('switch', { name: 'No dia do vencimento' });
  await expect(interruptorNoDia).not.toBeChecked();
  await expect(page.getByRole('heading', { name: 'Prévia do e-mail' })).toBeVisible();
  // Antes do quadro (não é passo): a prévia mostra o envio "No dia", desligado.
  await page.getByRole('radio', { name: 'No dia', exact: true }).click();
  await expect(page.getByText('Este envio está desligado', { exact: false })).toBeVisible();
  await g.quadro({
    passo: 'lembrete-no-dia-desligado',
    descricao: 'Lembretes de cobrança: "No dia do vencimento" desligado; a prévia do envio "No dia" diz que ele não sai',
    foco: interruptorNoDia.locator('xpath=ancestor::*[.//*[text()="No dia do vencimento"]][1]'),
    toque: interruptorNoDia,
    excecoesProduto: previa,
  });

  await interruptorNoDia.click();
  await expect(interruptorNoDia).toBeChecked();
  const salvar = page.getByRole('button', { name: 'Salvar', exact: true });
  await expect(salvar).toBeVisible();
  await expect(page.getByText('Este envio está desligado', { exact: false })).toBeHidden();
  await g.quadro({
    passo: 'lembrete-no-dia-ligado',
    descricao: 'O mesmo lembrete ligado: o ponto "No dia" acende na linha do tempo e a prévia passa a mostrar o e-mail',
    foco: interruptorNoDia.locator('xpath=ancestor::*[.//*[text()="No dia do vencimento"]][1]'),
    toque: salvar,
    excecoesProduto: previa,
  });

  await salvar.click();
  await expect(salvar).toBeHidden();
  await semAviso(page, 'Lembretes salvos.');
  // Salvar remonta o formulário (chave = versão) e a janela desce ~390 px; volta ao topo para manter a posição dos quadros.
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    for (const e of Array.from(document.querySelectorAll('*'))) if (e.scrollTop > 0) e.scrollTop = 0;
  });
  await expect(page.getByRole('heading', { name: 'Prévia do e-mail' })).toBeInViewport();
  await g.quadro({
    passo: 'previa-do-email-com-a-marca',
    descricao: 'Lembretes salvos: "3 dias antes, no dia e 3 dias depois"; a prévia do e-mail (reaberta em "Antes") com o logo e a cor da Consultoria Aurora',
    foco: page.getByTestId('previa-do-email'),
    excecoesProduto: previa,
  });
  await g.paginaInteira();
  await g.finalizar();
});

// =====================================================================================================================
// P11 · Do link de inscrição ao aluno
// =====================================================================================================================

test('P11 Do link de inscrição ao aluno', async ({ page, browser }) => {
  // Estado único das três janelas: a inscrição enviada pela página pública entra na lista; aceitar a tira das abertas.
  let enviada = false;
  let aceita = false;
  const rotaPublica = `/inscricao/${CODIGO_INSCRICAO}`;
  const rotasPublicas: RespostasApi = {
    [`GET /publico/inscricoes/${CODIGO_INSCRICAO}`]: { corpo: PAGINA_PUBLICA },
    [`POST /publico/inscricoes/${CODIGO_INSCRICAO}`]: (_p, route) => {
      enviada = true;
      return json(route, { mensagem: 'Recebemos sua inscrição.' }, 202);
    },
  };

  // Janela 1 (a do fluxo): página pública no computador.
  await prepararPaginaParaVideo(page);
  const apiPc = await prepararPublicoAurora(page, rotasPublicas);
  // Janela 2: a mesma página no celular (390 @3).
  const cel = await novaJanela(browser, 390, 844, 3);
  const apiCel = await prepararPublicoAurora(cel.pagina, rotasPublicas);
  // Janela 3: o painel da treinadora (1920 @2).
  const painel = await novaJanela(browser, 1920, 1080, 2);
  const interessados = () => {
    const itens = [...(enviada && !aceita ? [RESUMO_INTERESSADA] : []), ...OUTROS_INTERESSADOS];
    return { itens, total: itens.length };
  };
  const detalhe = () =>
    aceita
      ? { ...DETALHE_INTERESSADA, situacao: 'ACEITA' as const, alunoId: INTERESSADA.novoAlunoId, aceitaEm: '2026-11-30T14:31:00-03:00', versao: 2 }
      : DETALHE_INTERESSADA;
  const apiPainel = await prepararTreinadoraAurora(painel.pagina, {
    rotasExtras: {
      'GET /responsaveis': { corpo: [{ id: TREINADORA_AURORA.id, nome: TREINADORA_AURORA.nome }] },
      'GET /inscricoes/configuracao': { corpo: CONFIGURACAO_INSCRICAO },
      'GET /inscricoes/links': { corpo: LINKS_INSCRICAO },
      'GET /inscricoes/contagens': (_p, route) => json(route, contagensInteressados(enviada, aceita)),
      'GET /inscricoes/retornos': { corpo: RETORNOS_PENDENTES },
      'GET /inscricoes': (_p, route) => json(route, interessados()),
      'GET /inscricoes/planos-de-referencia': { corpo: PLANOS_REFERENCIA },
      'GET /questionarios/opcoes': { corpo: OPCOES_ANAMNESE },
      [`GET /inscricoes/${INTERESSADA.id}`]: (_p, route) => json(route, detalhe()),
      [`GET /inscricoes/${INTERESSADA.id}/semelhantes`]: { corpo: { inscricoes: [], aluno: null } },
      [`POST /inscricoes/${INTERESSADA.id}/aceitar`]: (_p, route) => {
        aceita = true;
        return json(route, ACEITE_INTERESSADA);
      },
      [`GET /alunos/${INTERESSADA.novoAlunoId}/contratacoes`]: { corpo: [] },
      'GET /financeiro/planos': { corpo: PLANOS_FINANCEIRO_INSCRICAO },
    },
  });

  const g = new GravadorFluxo(page, {
    id: 'P11', nomeCurto: 'link-de-inscricao-ao-aluno', titulo: 'Do link de inscrição ao aluno', superficie: 'painel',
    api: juntarApis(apiPc, apiCel, apiPainel),
  });

  try {
    await page.goto(rotaPublica);
    await expect(page.getByRole('heading', { name: 'Quero ser aluno', level: 1 })).toBeVisible();
    await g.quadro({
      passo: 'pagina-publica-no-computador',
      descricao: 'Link de inscrição da Consultoria Aurora aberto no computador: marca, planos com preço e o formulário de contato',
      foco: page.getByRole('heading', { name: 'Quero ser aluno', level: 1 }),
    });

    const pc = cel.pagina;
    await pc.goto(rotaPublica);
    await expect(pc.getByRole('heading', { name: 'Quero ser aluno', level: 1 })).toBeVisible();
    const campoNome = pc.getByLabel('Nome', { exact: true });
    await g.quadro({
      page: pc,
      passo: 'pagina-publica-no-celular',
      descricao: 'O mesmo link aberto no celular (390 px), como a pessoa recebe pelo Instagram',
      foco: pc.getByRole('heading', { name: 'Quero ser aluno', level: 1 }),
      toque: campoNome,
    });

    await campoNome.fill(INTERESSADA.nome);
    const campoWhats = pc.getByLabel('WhatsApp com DDD');
    await campoWhats.fill('');
    await campoWhats.pressSequentially(INTERESSADA.whatsappDigitos);
    const campoEmail = pc.getByLabel('E-mail (opcional)');
    await campoEmail.fill(INTERESSADA.email);
    const continuar = pc.getByRole('button', { name: 'Continuar' });
    await continuar.scrollIntoViewIfNeeded();
    await g.quadro({
      page: pc,
      passo: 'contato-preenchido',
      descricao: 'Parte 1 preenchida: nome, WhatsApp e e-mail da interessada',
      foco: [campoNome, campoWhats, campoEmail],
      digitado: INTERESSADA.nome,
      toque: continuar,
    });

    await continuar.click();
    await expect(pc.getByRole('heading', { name: 'Sobre você', level: 2 })).toBeVisible();
    await pc.getByLabel('Objetivo (opcional)').fill(INTERESSADA.objetivo);
    // As mesmas escolhas que a folha da inscrição mostra depois (DETALHE_INTERESSADA).
    for (const [grupo, opcao] of [
      [/^Sexo/, 'Feminino'], [/^O que você procura/, 'Treino e dieta'], [/^Como prefere o acompanhamento/, 'Online'],
      [/^Quando quer começar/, 'Agora'], [/^Como conheceu a consultoria/, 'Instagram'],
    ] as const) {
      await pc.getByRole('radiogroup', { name: grupo }).getByRole('radio', { name: opcao, exact: true }).click();
    }
    await pc.getByRole('radiogroup', { name: /^Já treina atualmente\?/ }).getByRole('radio', { name: 'Sim', exact: true }).click();
    await pc.getByRole('radiogroup', { name: /^Quantos dias por semana consegue treinar\?/ }).getByRole('radio', { name: '4 dias', exact: true }).click();
    await pc.getByLabel(/^Onde você treina\?/).fill(INTERESSADA.localTreino);
    await pc.getByRole('radiogroup', { name: /^Melhor horário para treinar/ }).getByRole('radio', { name: 'Manhã', exact: true }).click();
    const campoAlimentacao = pc.getByLabel(/^Como está a sua alimentação no dia a dia\?/);
    await campoAlimentacao.fill(INTERESSADA.rotinaAlimentar);
    const grupoPlanos = pc.getByRole('radiogroup', { name: 'Qual plano combinou? (opcional)' });
    await grupoPlanos.getByRole('radio', { name: /Acompanhamento Trimestral/ }).click();
    await expect(grupoPlanos.getByRole('radio', { name: /Acompanhamento Trimestral/ })).toHaveAttribute('aria-checked', 'true');
    const ciencia = pc.getByRole('checkbox', { name: 'Li e estou ciente' });
    await ciencia.click();
    await expect(ciencia).toBeChecked();
    const enviar = pc.getByRole('button', { name: 'Enviar inscrição' });
    await enviar.scrollIntoViewIfNeeded();
    await g.quadro({
      page: pc,
      passo: 'sobre-voce-preenchido',
      descricao: 'Parte 2 "Sobre você" respondida (perfil, plano Acompanhamento Trimestral, rotina e alimentação) e "Li e estou ciente" marcado, rolada até o botão de enviar',
      foco: [campoAlimentacao, ciencia],
      digitado: INTERESSADA.rotinaAlimentar,
      toque: enviar,
    });
    // Página inteira do formulário preenchido no celular, antes de enviar (a tela de confirmação não rola).
    await g.paginaInteira({ page: pc });
    await enviar.scrollIntoViewIfNeeded();

    await enviar.click();
    const confirmacao = pc.getByRole('heading', { name: 'Inscrição enviada', level: 1 });
    await expect(confirmacao).toBeVisible();
    await g.quadro({
      page: pc,
      passo: 'inscricao-enviada',
      descricao: 'Confirmação no celular: a inscrição foi recebida pela Consultoria Aurora',
      foco: confirmacao,
    });

    const pt = painel.pagina;
    await pt.goto('/treinador/interessados');
    await expect(pt.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();
    const abrirDaniela = pt.getByRole('button', { name: `Abrir inscrição de ${INTERESSADA.nome}` });
    await expect(abrirDaniela).toBeVisible();
    await g.quadro({
      page: pt,
      passo: 'lista-de-interessados',
      descricao: 'Painel › Interessados: Daniela Monteiro chega como Nova, origem Instagram, plano Acompanhamento Trimestral',
      foco: abrirDaniela,
      toque: abrirDaniela,
    });

    await abrirDaniela.click();
    const respostas = pt.getByText('Respostas às perguntas da página', { exact: true });
    await expect(respostas).toBeVisible();
    await respostas.scrollIntoViewIfNeeded();
    await expect(pt.getByText(INTERESSADA.localTreino, { exact: true })).toBeVisible();
    const aceitar = pt.getByRole('button', { name: 'Aceitar', exact: true });
    await expect(aceitar).toBeEnabled();
    await g.quadro({
      page: pt,
      passo: 'respostas-da-interessada',
      descricao: 'Folha da inscrição de Daniela Monteiro (pagamento já confirmado) com o perfil e as respostas às perguntas da página; botão "Aceitar" no rodapé',
      foco: respostas.locator('xpath=../..'),
      toque: aceitar,
    });

    await aceitar.click();
    const dialogo = pt.getByRole('alertdialog', { name: 'Aceitar inscrição?' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('checkbox', { name: 'Enviar convite de acesso ao app' })).toBeChecked();
    const aceitarECadastrar = dialogo.getByRole('button', { name: 'Aceitar e cadastrar', exact: true });
    await g.quadro({
      page: pt,
      passo: 'confirmar-aceite',
      descricao: 'Aceitar inscrição: convite de acesso ao app marcado e a anamnese inicial escolhida; botão "Aceitar e cadastrar"',
      foco: dialogo,
      toque: aceitarECadastrar,
    });

    await aceitarECadastrar.click();
    await expect(pt.getByText('Convite de acesso gerado', { exact: true })).toBeVisible();
    await expect(pt.getByText('Link do convite', { exact: true })).toBeVisible();
    await g.quadro({
      page: pt,
      passo: 'aluna-cadastrada-com-convite',
      descricao: 'Daniela Monteiro virou aluna: "Aluno cadastrado", convite de acesso gerado com o link e a anamnese enviada',
      foco: pt.getByText('Aluno cadastrado', { exact: true }).locator('xpath=../..'),
    });
    await g.finalizar();
  } finally {
    await cel.contexto.close();
    await painel.contexto.close();
  }
});

// =====================================================================================================================
// P10 · Evolução do aluno
// =====================================================================================================================

test('P10 Evolução do aluno', async ({ page }) => {
  await prepararPaginaParaVideo(page);
  const api = await prepararTreinadoraAurora(page, {
    rotasExtras: {
      [`GET /alunos/${ALUNO_LUCAS.id}`]: { corpo: FICHA_LUCAS },
      // Sem foto de perfil (nenhuma foto de pessoa): a ficha mostra as iniciais.
      [`GET /alunos/${ALUNO_LUCAS.id}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      [`GET /alunos/${ALUNO_LUCAS.id}/pastas`]: { corpo: [] },
      [`GET /alunos/${ALUNO_LUCAS.id}/pastas/vigente`]: { corpo: { pasta: null } },
      [`GET /alunos/${ALUNO_LUCAS.id}/pesos`]: { corpo: PESOS_LUCAS },
      [`GET /alunos/${ALUNO_LUCAS.id}/avaliacoes-fisicas`]: { corpo: AVALIACOES_LUCAS },
      [`GET /alunos/${ALUNO_LUCAS.id}/fotos`]: { corpo: [] },
      [`GET /alunos/${ALUNO_LUCAS.id}/execucoes`]: { corpo: [] },
      [`GET /alunos/${ALUNO_LUCAS.id}/notas-de-exercicio`]: { corpo: { notas: [] } },
      [`GET /alunos/${ALUNO_LUCAS.id}/sessoes-concluidas`]: { corpo: { sessoes: [] } },
    },
  });

  const g = new GravadorFluxo(page, { id: 'P10', nomeCurto: 'evolucao-do-aluno', titulo: 'Evolução do aluno', superficie: 'painel', api });

  await page.goto(`/treinador/alunos/${ALUNO_LUCAS.id}?aba=evolucao`);
  const tituloPeso = page.getByRole('heading', { name: 'Peso', exact: true });
  await expect(tituloPeso).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Avaliação física', exact: true })).toBeVisible();
  const abaGrafico = page.getByRole('tab', { name: 'Gráfico' });
  await g.quadro({
    passo: 'peso-em-lista',
    descricao: 'Ficha de Lucas Almeida › Evolução: o cartão Peso com os 8 registros semanais em lista (meta: ganhar peso)',
    foco: tituloPeso.locator('xpath=ancestor::*[.//*[@role="tab"]][1]'),
    toque: abaGrafico,
  });

  await abaGrafico.click();
  const graficoPeso = page.getByRole('img', { name: /^Gráfico de peso com 8 registros/ });
  await expect(graficoPeso).toBeVisible();
  await g.quadro({
    passo: 'peso-no-grafico',
    descricao: 'O mesmo peso no gráfico: de 79,4 kg para 82,6 kg em 8 semanas, na cor da meta',
    foco: graficoPeso,
  });

  // Passo de rolar: as medidas ficam abaixo do peso.
  const tituloAvaliacao = page.getByRole('heading', { name: 'Avaliação física', exact: true });
  await tituloAvaliacao.evaluate((el) => {
    el.scrollIntoView({ block: 'start', behavior: 'instant' });
    // Folga acima do título para a borda do cartão não sair cortada no topo.
    let pai = el.parentElement;
    while (pai && !(/(auto|scroll)/.test(getComputedStyle(pai).overflowY) && pai.scrollHeight > pai.clientHeight)) pai = pai.parentElement;
    if (pai) pai.scrollTop -= 48;
    else window.scrollBy(0, -48);
  });
  const comparar = page.getByRole('button', { name: 'Comparar', exact: true }).first();
  await comparar.scrollIntoViewIfNeeded();
  await g.quadro({
    passo: 'medidas',
    descricao: 'Avaliação física: evolução por medida (braço direito) nas 4 avaliações e o histórico com as circunferências',
    foco: page.getByRole('img', { name: /^Gráfico de Braço direito/ }),
    toque: comparar,
  });

  await comparar.click();
  const folha = page.getByRole('dialog', { name: 'Comparar avaliações' });
  await expect(folha).toBeVisible();
  await expect(folha.getByRole('list', { name: 'Diferença entre as datas' })).toBeVisible();
  await g.quadro({
    passo: 'comparacao',
    descricao: 'Comparar avaliações: as duas mais recentes (09/11 e 30/11), medida por medida, só a diferença',
    foco: folha,
  });
  // Página inteira da aba Evolução, depois dos quadros e com a folha fechada.
  // A folha tem o X e o botão "Fechar" do rodapé com o mesmo nome; usa o do rodapé.
  await folha.getByRole('button', { name: 'Fechar', exact: true }).last().click();
  await expect(folha).toBeHidden();
  await g.paginaInteira();
  await g.finalizar();
});

// =====================================================================================================================
// P12 · Contrato digital
// =====================================================================================================================

function resumoDoContrato(assinado: boolean): ContratoResumo {
  const d = contratoDetalhe(assinado);
  return {
    id: d.id, alunoId: d.alunoId, titulo: d.titulo, origem: d.origem, signatario: d.signatario, situacao: d.situacao, prazoAte: d.prazoAte,
    vencido: false, contratacaoId: null, geradoEm: d.geradoEm, assinadoEm: assinado ? ASSINADO_EM : null, canceladoEm: null, versao: d.versao,
    grupoId: null, linkExpiraEm: null,
  };
}

function resumoDoContratoDoAluno(assinado: boolean): ContratoDoAlunoResumo {
  const d = contratoDoAluno(assinado);
  return {
    id: d.id, titulo: d.titulo, origem: d.origem, signatario: d.signatario, situacao: d.situacao, prazoAte: d.prazoAte, vencido: false,
    geradoEm: d.geradoEm, assinadoEm: assinado ? ASSINADO_EM : null,
  };
}

/** Rola o contêiner da página até o cartão (com folga acima, para a borda não sair cortada no topo). */
async function rolarAte(alvo: Locator, folga = 32) {
  await alvo.evaluate((el, f) => {
    el.scrollIntoView({ block: 'start', behavior: 'instant' });
    let pai = el.parentElement;
    while (pai && !(/(auto|scroll)/.test(getComputedStyle(pai).overflowY) && pai.scrollHeight > pai.clientHeight)) pai = pai.parentElement;
    if (pai) pai.scrollTop -= f;
    else window.scrollBy(0, -f);
  }, folga);
}

test('P12 Contrato digital', async ({ page, browser }) => {
  // Estado único do painel e do app do aluno: gerar cria o contrato pendente; assinar no app o marca como assinado.
  let gerado = false;
  let assinado = false;

  await prepararPaginaParaVideo(page);
  const apiPainel = await prepararTreinadoraAurora(page, {
    rotasExtras: {
      'GET /consultoria/contratos': { corpo: { prazoDias: 15 } },
      'GET /contratos/modelos': { corpo: MODELOS_CONTRATO },
      'POST /contratos/modelos/{id}/previa': { corpo: PREVIA_MODELO },
      [`GET /alunos/${ALUNO_LUCAS.id}`]: { corpo: FICHA_LUCAS },
      [`GET /alunos/${ALUNO_LUCAS.id}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      [`GET /alunos/${ALUNO_LUCAS.id}/contratacoes`]: { corpo: [] },
      [`GET /alunos/${ALUNO_LUCAS.id}/pastas`]: { corpo: [] },
      [`GET /alunos/${ALUNO_LUCAS.id}/lesoes`]: { corpo: [] },
      [`GET /alunos/${ALUNO_LUCAS.id}/responsavel-financeiro`]: { status: 204 },
      [`GET /alunos/${ALUNO_LUCAS.id}/cobrancas`]: { corpo: [] },
      [`GET /alunos/${ALUNO_LUCAS.id}/regras-de-atencao`]: { corpo: { regras: [] } },
      [`GET /alunos/${ALUNO_LUCAS.id}/anamneses`]: { corpo: [] },
      [`GET /alunos/${ALUNO_LUCAS.id}/execucoes`]: { corpo: [] },
      'GET /responsaveis': { corpo: [{ id: TREINADORA_AURORA.id, nome: TREINADORA_AURORA.nome }] },
      'GET /questionarios/opcoes': { corpo: [] },
      [`GET /alunos/${ALUNO_LUCAS.id}/contratos`]: (_p, route) => json(route, gerado ? [resumoDoContrato(assinado)] : []),
      [`POST /alunos/${ALUNO_LUCAS.id}/contratos/previa`]: { corpo: PREVIA_CONTRATO_LUCAS },
      [`POST /alunos/${ALUNO_LUCAS.id}/contratos`]: (_p, route) => {
        gerado = true;
        return json(route, contratoDetalhe(false), 201);
      },
      [`GET /contratos/${CONTRATO_LUCAS_ID}`]: (_p, route) => json(route, contratoDetalhe(assinado)),
    },
  });
  const cel = await novaJanela(browser, 390, 844, 3);
  const apiAluno = await prepararAlunoAurora(cel.pagina, {
    aluno: 'lucas',
    rotasExtras: {
      'GET /aluno/ciclo': { corpo: { disponivel: false } },
      'GET /aluno/contratos': (_p, route) => json(route, gerado ? [resumoDoContratoDoAluno(assinado)] : []),
      [`GET /aluno/contratos/${CONTRATO_LUCAS_ID}`]: (_p, route) => json(route, contratoDoAluno(assinado)),
      [`POST /aluno/contratos/${CONTRATO_LUCAS_ID}/assinar`]: (_p, route) => {
        assinado = true;
        return json(route, contratoDoAluno(true));
      },
    },
  });

  const g = new GravadorFluxo(page, {
    id: 'P12', nomeCurto: 'contrato-digital', titulo: 'Contrato digital', superficie: 'painel', api: juntarApis(apiPainel, apiAluno),
  });

  try {
    // 1. O modelo da consultoria.
    await page.goto('/treinador/contratos');
    await expect(page.getByText('Contrato de Consultoria Trimestral', { exact: true })).toBeVisible();
    const editarModelo = page.getByRole('button', { name: 'Editar modelo Contrato de Consultoria Trimestral' });
    await g.quadro({
      passo: 'modelos-de-contrato',
      descricao: 'Configurações › Contratos: os dois modelos da Consultoria Aurora e o prazo de 15 dias para assinar',
      foco: page.getByText('Contrato de Consultoria Trimestral', { exact: true }),
      toque: editarModelo,
    });

    await editarModelo.click();
    const folhaModelo = page.getByRole('dialog', { name: 'Editar modelo de contrato' });
    await expect(folhaModelo).toBeVisible();
    await g.quadro({
      passo: 'modelo-aberto',
      descricao: 'O modelo "Contrato de Consultoria Trimestral" com os campos que o app preenche para cada aluno ({aluno_nome}, {plano}, {vigencia}...)',
      foco: folhaModelo,
    });

    // 2. Enviado ao aluno: ficha do Lucas › Contratos › Gerar contrato.
    await page.goto(`/treinador/alunos/${ALUNO_LUCAS.id}?aba=ficha`);
    const cartao = page.getByRole('heading', { name: 'Contratos', exact: true });
    await expect(cartao).toBeVisible();
    await expect(page.getByText('Nenhum contrato gerado.', { exact: true })).toBeVisible();
    // O fim da página não deixa o cartão subir mais: rola até o cartão de cima, com a borda dele inteira.
    await rolarAte(page.getByRole('heading', { name: 'Contato e endereço', exact: true }));
    const gerar = page.getByRole('button', { name: 'Gerar contrato' });
    await g.quadro({
      passo: 'ficha-sem-contrato',
      descricao: 'Ficha de Lucas Almeida › Ficha do aluno: o cartão Contratos ainda vazio, com "Gerar contrato"',
      foco: cartao.locator('xpath=ancestor::*[.//button][1]'),
      toque: gerar,
    });

    await gerar.click();
    const folhaGerar = page.getByRole('dialog', { name: 'Gerar contrato' });
    await expect(folhaGerar).toBeVisible();
    const radioTrimestral = folhaGerar.getByRole('radio', { name: 'Contrato de Consultoria Trimestral', exact: true });
    await expect(radioTrimestral).toBeVisible();
    await g.quadro({
      passo: 'escolher-o-modelo',
      descricao: 'Gerar contrato: origem "Modelo da consultoria"; falta escolher qual modelo',
      foco: folhaGerar,
      toque: radioTrimestral,
    });

    await radioTrimestral.click();
    await expect(folhaGerar.getByText('Rua das Acácias', { exact: false })).toBeVisible();
    const botaoGerar = folhaGerar.getByRole('button', { name: 'Gerar contrato' });
    await expect(botaoGerar).toBeEnabled();
    await g.quadro({
      passo: 'previa-preenchida',
      descricao: 'A prévia já preenchida com os dados de Lucas Almeida, o plano, a vigência e o valor; nada falta para gerar',
      foco: folhaGerar.getByText('Prévia', { exact: true }).locator('xpath=..'),
      toque: botaoGerar,
    });

    await botaoGerar.click();
    await expect(folhaGerar).toBeHidden();
    await semAviso(page, 'Contrato gerado. O aluno já pode assinar no app.');
    await expect(page.getByText('Pendente', { exact: false }).first()).toBeVisible();
    await g.quadro({
      passo: 'contrato-enviado',
      descricao: 'Contrato gerado e enviado: o cartão mostra "Pendente" com o prazo de assinatura (15 dias)',
      foco: cartao.locator('xpath=ancestor::*[.//button][1]'),
    });

    // 3. O aluno aceita no celular.
    const al = cel.pagina;
    await al.goto('/aluno');
    const itemContrato = al.getByRole('link', { name: /Contrato de Consultoria Trimestral/ }).first();
    await expect(itemContrato).toBeVisible();
    await itemContrato.scrollIntoViewIfNeeded();
    await g.quadro({
      page: al,
      passo: 'aluno-ve-o-contrato',
      descricao: 'App do Lucas (celular): o contrato aparece em "Suas pendências" no início',
      foco: itemContrato,
      toque: itemContrato,
    });

    await itemContrato.click();
    const campoNome = al.getByLabel('Seu nome completo');
    await expect(campoNome).toBeVisible();
    await campoNome.fill(ALUNO_LUCAS.nome);
    const aceite = al.getByRole('checkbox', { name: 'Li o contrato e concordo com os termos.' });
    await aceite.click();
    await expect(aceite).toBeChecked();
    const assinar = al.getByRole('button', { name: 'Assinar contrato' });
    await assinar.scrollIntoViewIfNeeded();
    await g.quadro({
      page: al,
      passo: 'aluno-assina',
      descricao: 'Tela do contrato no app, rolada até a assinatura: nome completo digitado e o aceite marcado',
      foco: [campoNome, aceite],
      digitado: ALUNO_LUCAS.nome,
      toque: assinar,
    });

    await assinar.click();
    await semAviso(al, 'Contrato assinado.');
    await expect(al.getByText('Assinado', { exact: false }).first()).toBeVisible();
    await rolarAte(al.getByRole('heading', { level: 1 }).first());
    await g.quadro({
      page: al,
      passo: 'aluno-assinou',
      descricao: 'Contrato assinado no app: data e hora da assinatura e o comprovante para baixar',
      foco: al.getByText('Assinado', { exact: false }).first(),
    });

    // 4. Situação no painel (o app chama de "Assinado").
    await page.reload();
    await expect(cartao).toBeVisible();
    await expect(page.getByText('Assinado em 30/11/2026', { exact: false })).toBeVisible();
    // O fim da página não deixa o cartão subir mais: rola até o cartão de cima, com a borda dele inteira.
    await rolarAte(page.getByRole('heading', { name: 'Contato e endereço', exact: true }));
    await g.quadro({
      passo: 'painel-mostra-assinado',
      descricao: 'De volta à ficha: o contrato de Lucas Almeida aparece como "Assinado" com a data',
      foco: cartao.locator('xpath=ancestor::*[.//button][1]'),
    });
    await g.paginaInteira();
    await g.finalizar();
  } finally {
    await cel.contexto.close();
  }
});
