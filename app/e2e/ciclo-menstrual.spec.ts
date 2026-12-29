import { expect, test, type Page, type Route } from '@playwright/test';

import type { AlunoDetalhe, AnamneseDetalhe, Atualizacao, CicloCompartilhado, CicloDaAluna, CicloDoTreinador, DiaDeCicloApi, EuResponse, MomentoDoCicloApi, PastaResumo, RegistroDeCicloApi, RegistroPeso } from '../src/api/tipos';
import type { ativarCiclo } from '../src/api/rotas';
import { ALUNO, erroApi, json, MARCA, sessao, simularApi, TREINADOR } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { paginaPublica } from './inscricoes-falsas';
import { caixaParada } from './layoutEstavel';

const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const ANAMNESE_ID = 'n0000000-0000-4000-8000-000000000001';

function hoje(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

function cicloInicial(): CicloDaAluna {
  return {
    disponivel: true, ativo: false, consentimentoVersaoAtual: 2,
    duracaoHabitual: null, mostrarFases: true, registros: [], dias: [], textosDasFases: null,
    momentos: [], compartilhamento: 'NADA', consentimentoVersao: null, revisaoPendente: false, mostrarConvite: true,
  };
}

async function rotasDaAluna(page: Page, sexo: 'FEMININO' | 'MASCULINO' | 'OUTRO' | null, ligado = true) {
  const rotas = await sessaoDeAluno(page);
  const eu = (rotas['GET /eu'] as { corpo: EuResponse }).corpo;
  rotas['GET /eu'] = { corpo: { ...eu, cicloHabilitado: ligado, aluno: { id: ALUNO_ID, nome: ALUNO.nome, sexo } } };
  return rotas;
}

/** Rotas do ciclo da aluna, com o estado guardado no teste. */
function rotasDoCiclo(ciclo: { atual: CicloDaAluna }) {
  const responder = (_pedido: unknown, route: Route) => json(route, ciclo.atual);
  return {
    'GET /aluno/ciclo': responder,
    'POST /aluno/ciclo/ativar': (p: { corpo: unknown }, route: Route) => {
      const { duracaoHabitual, compartilhamento, momento } = p.corpo as Parameters<typeof ativarCiclo>[0];
      ciclo.atual = {
        ...ciclo.atual, ativo: true, duracaoHabitual: duracaoHabitual ?? ciclo.atual.duracaoHabitual, compartilhamento, momentos: [momento],
        consentimentoVersao: 2, revisaoPendente: false,
      };
      return json(route, ciclo.atual);
    },
    'POST /aluno/ciclo/momentos': (p: { corpo: unknown }, route: Route) => {
      ciclo.atual = { ...ciclo.atual, momentos: [p.corpo as MomentoDoCicloApi, ...(ciclo.atual.momentos ?? [])] };
      return json(route, ciclo.atual);
    },
    'PUT /aluno/ciclo/compartilhamento': (p: { corpo: unknown }, route: Route) => {
      ciclo.atual = { ...ciclo.atual, ...(p.corpo as Pick<CicloDaAluna, 'compartilhamento'>) };
      return json(route, ciclo.atual);
    },
    'POST /aluno/ciclo/registros': (p: { corpo: unknown }, route: Route) => {
      const registro = p.corpo as RegistroDeCicloApi;
      ciclo.atual = { ...ciclo.atual, registros: [registro, ...(ciclo.atual.registros ?? [])] };
      return json(route, registro);
    },
    'PUT /aluno/ciclo/configuracao': (p: { corpo: unknown }, route: Route) => {
      const config = p.corpo as { duracaoHabitual: number | null; mostrarFases: boolean };
      ciclo.atual = { ...ciclo.atual, duracaoHabitual: config.duracaoHabitual, mostrarFases: config.mostrarFases };
      return json(route, ciclo.atual);
    },
    'PUT /aluno/ciclo/registros/{id}': (p: { corpo: unknown; caminho: string }, route: Route) => {
      const id = p.caminho.split('/').pop();
      const registro = p.corpo as RegistroDeCicloApi;
      ciclo.atual = { ...ciclo.atual, registros: (ciclo.atual.registros ?? []).map((r) => r.id === id ? { ...r, ...registro } : r) };
      return json(route, registro);
    },
    'PUT /aluno/ciclo/dias/{data}': (p: { corpo: unknown; caminho: string }, route: Route) => {
      const data = p.caminho.split('/').pop() ?? hoje();
      const dia: DiaDeCicloApi = { ...(p.corpo as DiaDeCicloApi), id: 'dia', data };
      ciclo.atual = { ...ciclo.atual, dias: [...(ciclo.atual.dias ?? []).filter((d) => d.data !== data), dia] };
      return json(route, dia);
    },
    'DELETE /aluno/ciclo/dias/{data}': (p: { caminho: string }, route: Route) => {
      const data = p.caminho.split('/').pop();
      ciclo.atual = { ...ciclo.atual, dias: (ciclo.atual.dias ?? []).filter((d) => d.data !== data) };
      return route.fulfill({ status: 204 });
    },
  };
}

/** Onde a Ajuda do aluno cita o ciclo: "Avisos no celular" e o passo "Meus dados" do tutorial. Devolve os dois textos. */
async function ajudaComCiclo(page: Page, vezes: number) {
  const frase = page.getByText(/acompanhamento do ciclo/);
  await page.goto('/aluno/ajuda?secao=conta&topico=avisos-no-celular');
  await expect(page.getByText(/20h de Brasília|Só no app do celular/).first()).toBeVisible();
  await expect(frase).toHaveCount(vezes);
  await page.goto('/aluno/ajuda');
  await page.getByRole('button', { name: 'Começar o tutorial' }).click();
  await page.getByRole('button', { name: /^Ir ao passo \d+: Meus dados$/ }).click();
  await page.getByRole('button', { name: /^Ver detalhes/ }).click();
  await expect(page.getByText(/a linha Meus dados abre o seu cadastro/)).toBeVisible();
  await expect(frase).toHaveCount(vezes);
}

test('a Ajuda cita o acompanhamento do ciclo para quem é do sexo feminino', async ({ page }) => {
  await simularApi(page, { ...(await rotasDaAluna(page, 'FEMININO')), ...rotasDoCiclo({ atual: cicloInicial() }) });
  await ajudaComCiclo(page, 1);
});

for (const largura of [390, 1280]) {
  test(`aluna liga o acompanhamento, registra a menstruação e um sintoma (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const ciclo = { atual: cicloInicial() };
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await rotasDaAluna(page, 'FEMININO')),
      ...rotasDoCiclo(ciclo),
    });
    await page.goto('/aluno/conta');
    await expect(page.getByText('Ciclo menstrual', { exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Ativar acompanhamento' }).click();
    // Momento e nível abrem sem nada marcado, e o botão diz o que falta.
    const folha = page.getByRole('dialog', { name: 'Acompanhar meu ciclo' });
    const ligar = folha.getByRole('button', { name: 'Aceitar e ligar' });
    await expect(folha.getByRole('radio', { checked: true })).toHaveCount(0);
    await expect(ligar).toBeDisabled();
    await expect(folha.getByText('Escolha o seu momento.')).toBeVisible();
    await expect(folha.getByLabel('Duração habitual do ciclo (opcional)')).toHaveCount(0);
    await folha.getByRole('radio', { name: 'Ciclo natural' }).click();
    await expect(folha.getByText('Escolha o que o seu treinador vê.')).toBeVisible();
    await expect(folha.getByText('O momento, as datas da menstruação, o dia, a fase e a previsão. Sem fluxo, sintomas e observações.')).toBeVisible();
    await folha.getByRole('radio', { name: 'Só o momento e a fase' }).click();
    await ligar.click();
    await expect(page.getByRole('button', { name: 'Abrir' })).toBeVisible();
    expect(pedidos.find((p) => p.caminho === '/aluno/ciclo/ativar')?.corpo).toMatchObject({
      consentimentoVersao: 2, compartilhamento: 'MOMENTO_E_FASE', momento: { tipo: 'CICLO_NATURAL', inicio: hoje() },
    });

    await page.getByRole('button', { name: 'Abrir' }).click();
    await expect(page.getByRole('heading', { name: 'Ciclo menstrual', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Minha menstruação começou hoje' }).click();
    await expect(page.getByText('Dia 1 do ciclo · Menstrual')).toBeVisible();
    await page.getByRole('button', { name: 'Minha menstruação terminou hoje' }).click();
    await expect(page.getByText('Dia 1 do ciclo · Menstrual')).toBeVisible();

    await page.getByRole('button', { name: 'Como estou hoje' }).click();
    await page.getByRole('button', { name: 'Inchaço', exact: true }).click();
    const recarregou = page.waitForResponse((r) => r.url().includes('/aluno/ciclo') && r.request().method() === 'GET');
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await recarregou;
    await page.getByRole('button', { name: 'Como estou hoje' }).click();
    await expect(page.getByRole('button', { name: 'Limpar dia' })).toBeVisible();
    await page.getByRole('button', { name: 'Limpar dia' }).click();
    const limpou = page.waitForResponse((r) => r.url().includes('/aluno/ciclo') && r.request().method() === 'GET');
    await page.getByRole('button', { name: 'Limpar', exact: true }).click();
    await limpou;
    await expect(page.getByText('Dia limpo.')).toBeVisible();
    await page.getByRole('button', { name: 'Como estou hoje' }).click();
    await expect(page.getByRole('button', { name: 'Limpar dia' })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  for (const sexo of ['MASCULINO', 'OUTRO', null] as const) {
    test(`sexo ${sexo ?? 'não informado'}: nada do ciclo na Conta nem na Ajuda, sem consulta (${largura})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      const { pedidos } = await simularApi(page, await rotasDaAluna(page, sexo));
      await page.goto('/aluno/conta');
      await expect(page.getByRole('button', { name: /^Meus dados,/ })).toBeVisible();
      await expect(page.getByText('Ciclo menstrual', { exact: true })).toHaveCount(0);
      await page.goto('/aluno/ciclo');
      await expect(page).toHaveURL(/\/aluno\/conta$/);
      await ajudaComCiclo(page, 0);
      expect(pedidos.filter((p) => p.caminho.includes('/ciclo'))).toEqual([]);
    });
  }
}

// Padrão de produção desde 27/10: módulo desligado na plataforma. Nada do ciclo aparece nem é consultado.
for (const largura of [390, 1280]) {
  test(`ciclo desligado na plataforma: sem cartão, sem consulta e o endereço volta para a Conta (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await simularApi(page, { ...(await rotasDaAluna(page, 'FEMININO', false)) });
    await page.goto('/aluno/conta');
    await expect(page.getByRole('button', { name: /^Meus dados,/ })).toBeVisible();
    await expect(page.getByText('Ativar acompanhamento')).toHaveCount(0);
    await page.goto('/aluno/ciclo');
    await expect(page.getByRole('button', { name: /^Meus dados,/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ciclo menstrual', level: 1 })).toHaveCount(0);
    expect(pedidos.filter((p) => p.caminho.includes('/ciclo'))).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

const MENSAGEM_DESLIGADO = 'O acompanhamento do ciclo não está disponível.';

/** Rotas da Conta do aluno que não são do ciclo, para `naoTratadas` ficar vazio. */
const ROTAS_DA_CONTA = {
  'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
  'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
};

for (const largura of [390, 1280]) {
  test(`aluno masculino com o ciclo desligado: a Conta não mostra o ciclo nem erro (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina, naoTratadas } = await simularApi(page, { ...ROTAS_DA_CONTA, ...(await rotasDaAluna(page, 'MASCULINO', false)) });
    await page.goto('/aluno/conta');
    await expect(page.getByRole('button', { name: /^Meus dados,/ })).toBeVisible();
    await expect(page.getByText('Ciclo menstrual', { exact: true })).toHaveCount(0);
    await expect(page.getByText(MENSAGEM_DESLIGADO)).toHaveCount(0);
    await expect(page.getByText('Tentar de novo')).toHaveCount(0);
    expect(pedidos.filter((p) => p.caminho.includes('/ciclo'))).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  // Causa de 28/10: o perfil dizia "ligado" (ligado em 26/10, desligado por chave em 27/10) e a rota respondia 503.
  test(`/eu diz ligado mas o ciclo responde 503 de módulo desligado: sem cartão vermelho e a tela volta para a Conta (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina, naoTratadas } = await simularApi(page, {
      ...ROTAS_DA_CONTA,
      // Feminino: com outro sexo o app já nem consulta.
      ...(await rotasDaAluna(page, 'FEMININO', true)),
      'GET /aluno/ciclo': erroApi(503, MENSAGEM_DESLIGADO, 'CICLO_INDISPONIVEL_NO_APP'),
    });
    await page.goto('/aluno/conta');
    await expect(page.getByRole('button', { name: /^Meus dados,/ })).toBeVisible();
    await expect.poll(() => pedidos.filter((p) => p.caminho === '/aluno/ciclo').length).toBeGreaterThan(0);
    // O 503 desligou a chave também no perfil salvo (o salvo não pode manter o ciclo ligado). Esperar isso garante que a
    // resposta já foi processada antes das conferências de "não aparece".
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('treinos:perfil') ?? '{}').cicloHabilitado)).toBe(false);
    await expect(page.getByText(MENSAGEM_DESLIGADO)).toHaveCount(0);
    await expect(page.getByText('Tentar de novo')).toHaveCount(0);
    await expect(page.getByText('Ciclo menstrual', { exact: true })).toHaveCount(0);

    // Endereço digitado: o 503 desliga a chave e a tela volta para a Conta, sem mostrar o erro.
    await page.goto('/aluno/ciclo');
    await expect(page).toHaveURL(/\/aluno\/conta$/);
    await expect(page.getByRole('button', { name: /^Meus dados,/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ciclo menstrual', level: 1 })).toHaveCount(0);
    await expect(page.getByText(MENSAGEM_DESLIGADO)).toHaveCount(0);
    await expect(page.getByText('Tentar de novo')).toHaveCount(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null,
  endereco: null, ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null,
  anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, sexo: 'FEMININO',
};

function deslocar(iso: string, dias: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

const HOJE = hoje();
const INICIO_ATUAL = deslocar(HOJE, -10);
const INICIO_ANTERIOR = deslocar(INICIO_ATUAL, -28);
const DIA_LUTEO = deslocar(INICIO_ATUAL, -6);
// O calendário abre no mês corrente: do dia 1 ao 8, hoje − 8 cairia no mês anterior, então vale o dia 1 (ainda no ciclo atual).
const PRIMEIRO_DO_MES = `${HOJE.slice(0, 7)}-01`;
const DIA_SINTOMA = deslocar(INICIO_ATUAL, 2) < PRIMEIRO_DO_MES ? PRIMEIRO_DO_MES : deslocar(INICIO_ATUAL, 2);

const PASTA: PastaResumo = {
  id: 'p0000000-0000-4000-8000-000000000001', alunoId: ALUNO_ID, titulo: 'Pasta de janeiro',
  inicio: INICIO_ANTERIOR, fim: HOJE, concluidaEm: null,
};

const PESOS: RegistroPeso[] = [
  { id: 'w1', data: deslocar(INICIO_ANTERIOR, 2), pesoKg: 70, variacao: null, observacao: null },
  { id: 'w2', data: DIA_LUTEO, pesoKg: 69.5, variacao: -0.5, observacao: null },
];

const CICLO_LIGADO: CicloCompartilhado = {
  situacao: 'COMPARTILHA', momento: null, momentos: [], duracaoHabitual: 28, mostrarFases: true,
  registros: [
    { inicio: INICIO_ANTERIOR, fim: deslocar(INICIO_ANTERIOR, 4) },
    { inicio: INICIO_ATUAL, fim: deslocar(INICIO_ATUAL, 4) },
  ],
  dias: [{ id: 'd1', data: DIA_SINTOMA, fluxo: 'LEVE', colica: null, sintomas: ['INCHACO'], observacao: 'Dia fictício' }],
};

for (const largura of [390, 1280]) {
  test(`treinador vê a faixa, o gráfico e o dia só para ler (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, { cicloHabilitado: true })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /consultoria': { corpo: { ...MARCA, textosFasesCiclo: { menstrual: 'Texto fictício da fase.', folicular: null, ovulatoria: null, lutea: null } } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
      [`GET /alunos/${ALUNO_ID}/ciclo`]: { corpo: CICLO_LIGADO },
      [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [PASTA] },
      [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: PESOS },
    });
    // A linha do ciclo fica nos Dados do aluno (aba Ficha), o peso na Evolução e a pasta em Planos.
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    await expect(page.getByText(/^Momento não informado\. /)).toBeVisible();
    await expect(page.getByLabel(/^Ciclo menstrual: /)).toBeVisible();
    await page.getByRole('button', { name: 'Ver ciclo' }).click();
    const [ano, mes] = DIA_SINTOMA.split('-');
    const nomeDoMes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][Number(mes) - 1];
    await page.getByRole('button', { name: `${DIA_SINTOMA.slice(8)} de ${nomeDoMes} de ${ano}` }).click();
    await expect(page.getByText('Dia fictício')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.getByRole('tab', { name: 'Evolução', exact: true }).click();
    await expect(page.getByText('Lútea · dia 23')).toBeVisible();
    // Em 1280 o gráfico já está ao lado da lista (23/12).
    if (largura < 1280) await page.getByRole('tab', { name: 'Gráfico' }).click();
    await expect(page.getByRole('img', { name: /^Gráfico de peso/ })).toBeVisible();
    await expect(page.getByText('Menstrual').first()).toBeVisible();

    await page.getByRole('tab', { name: 'Planos', exact: true }).click();
    await page.getByText('Pasta de janeiro').click();
    await expect(page.getByText('Ciclo no período da pasta')).toBeVisible();
  });

  test(`sem dados sensíveis o ciclo não aparece (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const rotas = await sessao(page, TREINADOR, { cicloHabilitado: true });
    const eu = (rotas['GET /eu'] as { corpo: EuResponse }).corpo;
    rotas['GET /eu'] = { corpo: { ...eu, permissoes: (eu.permissoes ?? []).filter((p) => p !== 'ALUNO_SENSIVEL_LER') } };
    await simularApi(page, {
      ...rotas,
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
      [`GET /alunos/${ALUNO_ID}/ciclo`]: { status: 403, corpo: { status: 403, message: 'Sem acesso.', codigo: 'PERMISSAO_NEGADA' } },
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}`);
    await expect(page.getByRole('heading', { name: ALUNO.nome, exact: true })).toBeVisible();
    await expect(page.getByLabel(/^Ciclo menstrual: /)).toHaveCount(0);
  });
}

test('inscrição envia o sexo quando a pessoa escolhe', async ({ page }) => {
  const codigo = 'codigo-de-teste-abcdefghijk';
  const { pedidos } = await simularApi(page, {
    [`GET /publico/inscricoes/${codigo}`]: { corpo: paginaPublica() },
    [`POST /publico/inscricoes/${codigo}`]: { status: 202, corpo: { mensagem: 'Recebemos sua inscrição. A equipe vai falar com você.' } },
  });
  await page.goto(`/inscricao/${codigo}`);
  await page.getByLabel('Nome').fill('Pessoa Fictícia');
  await page.getByLabel('WhatsApp com DDD').pressSequentially('11987654321');
  // O sexo fica na parte 2 da página (D6 do lote 1 da auditoria de UI/UX).
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('radiogroup', { name: 'Sexo (opcional)' }).getByRole('radio', { name: 'Feminino', exact: true }).click();
  await page.getByRole('button', { name: 'Enviar inscrição' }).click();
  await expect(page.getByRole('heading', { name: 'Inscrição enviada' })).toBeVisible();
  const envio = pedidos.find((p) => p.metodo === 'POST' && p.caminho.startsWith('/publico/inscricoes/'));
  expect(envio?.corpo).toMatchObject({ sexo: 'FEMININO' });
});

test('anamnese mostra o sexo trazido para o cadastro', async ({ page }) => {
  const detalhe: AnamneseDetalhe = {
    id: ANAMNESE_ID, alunoId: ALUNO_ID, nomeAluno: ALUNO.nome, situacao: 'ENVIADA',
    questionarioVersaoId: 'v1', questionarioVersaoNumero: 1, questionarioNome: 'Anamnese inicial',
    modelo: { formato: 2, instrucoes: [], secoes: [{ uid: 's', titulo: 'Cadastro', perguntas: [
      { id: 'sexo', tipo: 'ESCOLHA_UNICA', rotulo: 'Sexo', obrigatoria: false, destino: 'SEXO', opcoes: [
        { id: 'f', rotulo: 'Feminino', valorNoCadastro: 'FEMININO' },
      ] },
    ] }] },
    respostas: { sexo: 'f' }, atribuidaEm: '2026-01-02T12:00:00Z', atribuidaPorNome: null,
    enviadaEm: '2026-01-03T12:00:00Z', revisadaEm: null, revisadaPorNome: null, dispensadaEm: null,
    dispensadaPorNome: null, dispensaMotivo: null, versao: 1,
    alteracoes: [{
      id: 'c1', destino: 'SEXO', perguntaId: 'sexo', valor: { texto: 'FEMININO' }, valorAtual: { texto: 'MASCULINO' },
      situacao: 'PENDENTE', automatica: false, criadaEm: '2026-01-03T12:00:00Z', resolvidaEm: null, resolvidaPorNome: null,
    }],
  };
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { cicloHabilitado: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/anamneses`]: { corpo: [{ id: ANAMNESE_ID, situacao: 'ENVIADA', atribuidaEm: detalhe.atribuidaEm, enviadaEm: detalhe.enviadaEm, revisadaEm: null, dispensadaEm: null, dispensaMotivo: null, versao: 1, questionarioNome: 'Anamnese inicial', questionarioVersaoNumero: 1, alteracoesParaRevisar: 1 }] },
    [`GET /anamneses/${ANAMNESE_ID}`]: { corpo: detalhe },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await page.getByText('Anamnese inicial').click();
  await expect(page.getByText('Cadastro do aluno')).toBeVisible();
  await expect(page.getByText('Na anamnese: Feminino')).toBeVisible();
  await expect(page.getByText('No cadastro: Masculino')).toBeVisible();
});

// ---- Correções de 26/10: limite da menstruação em andamento, faixa, dia futuro, aviso e interruptor ----

const NOMES_DOS_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Nome acessível da célula do calendário: "05 de outubro de 2026" (com `^`, para não casar "15 de…"). */
function celulaDoDia(page: Page, iso: string) {
  const [ano, mes, dia] = iso.split('-');
  return page.getByRole('button', { name: new RegExp(`^${dia} de ${NOMES_DOS_MESES[Number(mes) - 1]} de ${ano}`) });
}

function cicloAberto(inicio: string): { atual: CicloDaAluna } {
  return {
    atual: {
      disponivel: true, ativo: true, consentimentoVersaoAtual: 2, duracaoHabitual: 28, mostrarFases: true,
      registros: [{ id: 'r1', inicio, fim: null }], dias: [], textosDasFases: null,
    },
  };
}

for (const [dias, aindaPodeTerminar] of [[15, true], [16, false]] as const) {
  test(`menstruação em andamento há ${dias} dias: ${aindaPodeTerminar ? 'ainda oferece "terminou hoje"' : 'pede o fim pela edição do período'}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    const ciclo = cicloAberto(deslocar(hoje(), -dias));
    const { errosDaPagina, pedidos } = await simularApi(page, { ...(await rotasDaAluna(page, 'FEMININO')), ...rotasDoCiclo(ciclo) });
    await page.goto('/aluno/ciclo');
    await expect(page.getByRole('heading', { name: 'Ciclo menstrual', level: 1 })).toBeVisible();
    const alteracoes = () => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.startsWith('/aluno/ciclo/registros/'));
    if (aindaPodeTerminar) {
      await expect(page.getByText(`Dia ${dias + 1} do ciclo · Menstrual`)).toBeVisible();
      await page.getByRole('button', { name: 'Minha menstruação terminou hoje' }).click();
      await expect.poll(() => alteracoes().length).toBe(1);
      return;
    }
    // Passou do limite da API: a menstruação não segue pintada nem o botão manda um fim que seria recusado (422).
    await expect(page.getByText(`Dia ${dias + 1} do ciclo`).first()).toBeVisible();
    await expect(page.getByText(`Dia ${dias + 1} do ciclo · Menstrual`)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Minha menstruação terminou hoje' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Informar quando terminou' }).click();
    await expect(page.getByText('Editar ciclo', { exact: true })).toBeVisible();
    await page.getByLabel('Fim (opcional)').fill(deslocar(hoje(), -dias + 4).split('-').reverse().join(''));
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect.poll(() => alteracoes().length).toBe(1);
    expect(alteracoes()[0].corpo).toMatchObject({ inicio: deslocar(hoje(), -dias), fim: deslocar(hoje(), -dias + 4) });
    expect(errosDaPagina).toEqual([]);
  });
}

test('calendário: o dia de amanhã fica desabilitado e o de hoje abre', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const ciclo = cicloAberto(deslocar(hoje(), -3));
  await simularApi(page, { ...(await rotasDaAluna(page, 'FEMININO')), ...rotasDoCiclo(ciclo) });
  await page.goto('/aluno/ciclo');
  await expect(celulaDoDia(page, hoje())).toBeEnabled();
  const amanha = deslocar(hoje(), 1);
  const virouOMes = amanha.slice(0, 7) !== hoje().slice(0, 7);
  if (virouOMes) await page.getByRole('button', { name: 'Próximo mês' }).click();
  const futuro = celulaDoDia(page, amanha);
  await expect(futuro).toBeDisabled();
  await expect(futuro).toHaveAttribute('aria-label', /ainda não chegou/);
  await futuro.click({ force: true });
  await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toHaveCount(0);
  if (virouOMes) await page.getByRole('button', { name: 'Mês anterior' }).click();
  await celulaDoDia(page, hoje()).click();
  await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeVisible();
});

test('interruptor "Mostrar fases estimadas" grava a duração já salva, não a que está só no campo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const ciclo = cicloAberto(deslocar(hoje(), -3));
  const { pedidos } = await simularApi(page, { ...(await rotasDaAluna(page, 'FEMININO')), ...rotasDoCiclo(ciclo) });
  await page.goto('/aluno/ciclo');
  await page.getByText('Configurações', { exact: true }).click();
  const gravacoes = () => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/aluno/ciclo/configuracao');
  await page.getByLabel('Duração habitual do ciclo (opcional)').fill('35');
  await page.getByRole('switch', { name: 'Mostrar fases estimadas' }).click();
  await expect.poll(() => gravacoes().length).toBe(1);
  expect(gravacoes()[0].corpo).toEqual({ duracaoHabitual: 28, mostrarFases: false });
  // "Salvar duração" continua gravando o que foi digitado.
  await page.getByLabel('Duração habitual do ciclo (opcional)').fill('35');
  await page.getByRole('button', { name: 'Salvar duração' }).click();
  await expect.poll(() => gravacoes().length).toBe(2);
  expect(gravacoes()[1].corpo).toEqual({ duracaoHabitual: 35, mostrarFases: false });
});

// ---- Previsão em intervalo: ciclos de 28, 30 e 28 dias; a próxima cai daqui a 20 a 22 dias ----

const CICLOS_28_30_28: RegistroDeCicloApi[] = [-94, -66, -36, -8]
  .map((d, i) => ({ id: `c${i}`, inicio: deslocar(HOJE, d), fim: deslocar(HOJE, d + 4) }));
const PREVISTA_DE = deslocar(HOJE, 20);
const PREVISTA_ATE = deslocar(HOJE, 22);
const diaEMes = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const ENTRE = `entre ${PREVISTA_DE.slice(0, 7) === PREVISTA_ATE.slice(0, 7) ? PREVISTA_DE.slice(8) : diaEMes(PREVISTA_DE)} e ${diaEMes(PREVISTA_ATE)}`;

for (const largura of [390, 1280]) {
  test(`aluna vê a previsão em intervalo e a janela no calendário (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const ciclo = cicloAberto(HOJE);
    ciclo.atual = { ...ciclo.atual, registros: CICLOS_28_30_28 };
    const { errosDaPagina } = await simularApi(page, { ...(await rotasDaAluna(page, 'FEMININO')), ...rotasDoCiclo(ciclo) });
    await page.goto('/aluno/ciclo');
    await expect(page.getByText(`Próxima menstruação ${ENTRE}`, { exact: true })).toBeVisible();
    await expect(page.getByText('Estimativa pelos seus registros. Não serve para evitar nem para planejar gravidez.')).toBeVisible();
    await expect(page.getByText('Dia 9 do ciclo · Folicular (estimativa)')).toBeVisible();
    if (PREVISTA_DE.slice(0, 7) !== HOJE.slice(0, 7)) await page.getByRole('button', { name: 'Próximo mês' }).click();
    await expect(celulaDoDia(page, PREVISTA_DE)).toHaveAttribute('aria-label', /previsão da menstruação/);
    expect(errosDaPagina).toEqual([]);
  });

  test(`treinador vê a janela da previsão na faixa da pasta (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    // A pasta passa da terceira janela (daqui a 76 a 82 dias): depois dela a faixa diz que não há estimativa.
    const pasta: PastaResumo = { ...PASTA, inicio: deslocar(HOJE, -10), fim: deslocar(HOJE, 90) };
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { cicloHabilitado: true })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /consultoria': { corpo: MARCA },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
      [`GET /alunos/${ALUNO_ID}/ciclo`]: { corpo: { ...CICLO_LIGADO, registros: CICLOS_28_30_28 } },
      [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [pasta] },
      [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: PESOS },
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=planos`);
    await page.getByText('Pasta de janeiro').click();
    await page.getByRole('button', { name: 'Ciclo no período da pasta, recolhido' }).click();
    await expect(page.getByText(`Menstruação prevista ${ENTRE} (estimativa). Sem estimativa depois de ${diaEMes(deslocar(HOJE, 82))}.`, { exact: true })).toBeVisible();
    await expect(page.getByText('Previsão da menstruação', { exact: true })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

function atualizacaoDoCiclo(fase: 'ABERTA' | 'ENVIADA'): Atualizacao {
  return {
    id: 'z0000000-0000-4000-8000-000000000001', pastaId: 'p0000000-0000-4000-8000-000000000001', alunoId: ALUNO_ID, nomeAluno: null,
    dataAtualizacao: hoje(), fase, diasParaData: 0, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null,
    questionarioVersaoNumero: 1, questionarioVersaoId: 'v0000000-0000-4000-8000-000000000001', questionarioNome: null,
    modelo: { formato: 2, instrucoes: [], secoes: [] }, respostas: fase === 'ENVIADA' ? {} : null,
    enviadaEm: fase === 'ENVIADA' ? `${hoje()}T12:00:00Z` : null, feedback: null, versao: 1, resumo: null,
  };
}

for (const [fase, aparece] of [['ABERTA', true], ['ENVIADA', false]] as const) {
  test(`aviso da última menstruação na atualização ${fase === 'ABERTA' ? 'em aberto' : 'já enviada'}: ${aparece ? 'aparece' : 'não aparece'}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    const ciclo = cicloAberto(deslocar(hoje(), -50));
    ciclo.atual = { ...ciclo.atual, registros: [{ id: 'r1', inicio: deslocar(hoje(), -50), fim: deslocar(hoje(), -46) }] };
    const { errosDaPagina } = await simularApi(page, {
      ...(await rotasDaAluna(page, 'FEMININO')), ...rotasDoCiclo(ciclo),
      'GET /aluno/atualizacao': { corpo: atualizacaoDoCiclo(fase) },
    });
    await page.goto('/aluno/atualizacao');
    await expect(page.getByText('Instruções', { exact: true })).toBeVisible();
    await expect(page.getByText('Confira se sua última menstruação está registrada')).toHaveCount(aparece ? 1 : 0);
    expect(errosDaPagina).toEqual([]);
  });
}

test('faixa do ciclo na pasta: a menstruação fica na data certa, depois dos dias sem fase', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const pasta: PastaResumo = { ...PASTA, inicio: deslocar(INICIO_ANTERIOR, -10), fim: HOJE };
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { cicloHabilitado: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /consultoria': { corpo: MARCA },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/ciclo`]: { corpo: CICLO_LIGADO },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [pasta] },
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: PESOS },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=planos`);
  await page.getByText('Pasta de janeiro').click();
  // A seção do ciclo nasce fechada (docs/design-e-front.md §4.8): abre antes de procurar a faixa.
  await page.getByRole('button', { name: 'Ciclo no período da pasta, recolhido' }).click();
  await expect(page.getByText('Ciclo no período da pasta')).toBeVisible();
  const menstrual = page.getByRole('button', { name: 'Menstrual', exact: true }).first();
  await expect(menstrual).toBeVisible();
  const trilho = menstrual.locator('xpath=..');
  const [caixa, moldura] = [await caixaParada(menstrual), await caixaParada(trilho)];
  // O período tem 49 dias e a menstruação começa no 11º: cerca de 20% da largura, não colada à esquerda.
  const deslocamento = ((caixa?.x ?? 0) - (moldura?.x ?? 0)) / (moldura?.width ?? 1);
  expect(deslocamento).toBeGreaterThan(0.18);
  expect(deslocamento).toBeLessThan(0.23);
});

// ---- E2: momento, o que o treinador vê e revisão do consentimento ----

test('Meus dados: sem o sexo informado, diz que o ciclo depende do campo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await simularApi(page, {
    ...(await rotasDaAluna(page, null)),
    'GET /aluno/meus-dados': { corpo: { nome: ALUNO.nome, email: ALUNO.email, telefone: null, endereco: null, sexo: null, cpf: null, dataNascimento: null, profissao: null, versao: 1 } },
  });
  const frase = page.getByText('Alguns recursos, como o ciclo menstrual, dependem deste campo.');
  await page.goto('/aluno/conta?secao=meus-dados');
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  await expect(frase).toBeVisible();
  await page.getByRole('radiogroup', { name: 'Sexo' }).getByRole('radio', { name: 'Feminino', exact: true }).click();
  await expect(frase).toHaveCount(0);
});

/** Ligada com o texto antigo: a API responde o nível Tudo e pede a revisão. */
function cicloDoTextoAntigo(): { atual: CicloDaAluna } {
  return {
    atual: {
      ...cicloInicial(), ativo: true, duracaoHabitual: 28, registros: CICLOS_28_30_28, compartilhamento: 'TUDO', consentimentoVersao: 1,
      revisaoPendente: true, mostrarConvite: false,
    },
  };
}

for (const largura of [390, 1280]) {
  test(`quem já usava vê o aviso, nada muda, e revisar guarda os registros (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const ciclo = cicloDoTextoAntigo();
    const { pedidos, errosDaPagina } = await simularApi(page, { ...(await rotasDaAluna(page, 'FEMININO')), ...rotasDoCiclo(ciclo) });
    await page.goto('/aluno/ciclo');
    await expect(page.getByText('Agora você escolhe o que o seu treinador vê.')).toBeVisible();
    await expect(page.getByText('Hoje: Tudo', { exact: true })).toBeVisible();
    await expect(page.getByText('Dia 9 do ciclo · Folicular (estimativa)')).toBeVisible();
    expect(pedidos.filter((p) => p.metodo !== 'GET' && p.caminho.includes('/ciclo'))).toEqual([]);

    // Antes de revisar: o momento não aparece nas configurações, e reduzir o nível já vale.
    await page.getByRole('button', { name: 'Configurações', exact: true }).click();
    const configuracoes = page.getByRole('dialog', { name: 'Configurações do ciclo' });
    await expect(configuracoes.getByRole('button', { name: 'Baixar meus registros' })).toBeVisible();
    await expect(configuracoes.getByRole('button', { name: 'Mudar momento' })).toHaveCount(0);
    await configuracoes.getByRole('radio', { name: 'Nada' }).click();
    expect(pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
    await configuracoes.getByRole('button', { name: 'Salvar o que ele vê' }).click();
    await expect.poll(() => ciclo.atual.compartilhamento).toBe('NADA');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Revisar', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Revisar o acompanhamento' });
    await expect(folha.getByRole('radio', { checked: true })).toHaveCount(0);
    await folha.getByRole('radio', { name: 'Ciclo natural' }).click();
    await expect(folha.getByLabel('Duração habitual do ciclo (opcional)')).toHaveValue('28');
    await folha.getByRole('radio', { name: 'Tudo' }).click();
    await folha.getByRole('button', { name: 'Aceitar e salvar' }).click();
    await expect(page.getByText('Agora você escolhe o que o seu treinador vê.')).toHaveCount(0);
    // O momento informado hoje não apaga a previsão que ela já tinha.
    await expect(page.getByText(`Próxima menstruação ${ENTRE}`, { exact: true })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

test('mudar para Gestante com a menstruação aberta pede o fim, e a tela fica sem dia, fase nem previsão', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const ciclo = cicloAberto(deslocar(hoje(), -3));
  ciclo.atual = { ...ciclo.atual, compartilhamento: 'NADA', momentos: [{ id: 'm1', tipo: 'CICLO_NATURAL', inicio: deslocar(hoje(), -60) }] };
  const { pedidos, errosDaPagina } = await simularApi(page, { ...(await rotasDaAluna(page, 'FEMININO')), ...rotasDoCiclo(ciclo) });
  await page.goto('/aluno/ciclo');
  await page.getByRole('button', { name: 'Configurações', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Configurações do ciclo' });
  await folha.getByRole('button', { name: 'Mudar momento' }).click();
  await folha.getByRole('radio', { name: 'Gestante' }).click();
  await expect(folha.getByRole('button', { name: 'Salvar momento' })).toBeDisabled();
  await folha.getByLabel('Quando terminou').fill(deslocar(hoje(), -1).split('-').reverse().join(''));
  await folha.getByRole('button', { name: 'Salvar momento' }).click();
  await expect.poll(() => pedidos.filter((p) => p.metodo !== 'GET' && p.caminho.includes('/ciclo')).map((p) => `${p.metodo} ${p.caminho}`))
    .toEqual(['PUT /aluno/ciclo/registros/r1', 'POST /aluno/ciclo/momentos']);
  await page.keyboard.press('Escape');
  await expect(page.getByText(`Gestante · desde ${hoje().split('-').reverse().join('/')}`).first()).toBeVisible();
  await expect(page.getByText(/Dia \d+ do ciclo|Próxima menstruação|Previsão da menstruação/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Minha menstruação começou hoje' })).toHaveCount(0);
  // Os registros continuam à vista.
  await expect(page.getByRole('heading', { name: 'Histórico', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar', exact: true })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

async function fichaCom(page: Page, corpo: CicloDoTreinador, sexo: AlunoDetalhe['sexo'] = 'FEMININO') {
  await page.setViewportSize({ width: 1280, height: 900 });
  const simulada = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { cicloHabilitado: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, sexo } },
    [`GET /alunos/${ALUNO_ID}/ciclo`]: { corpo },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await expect(page.getByText('Nova atualização a cada').first()).toBeVisible();
  return simulada;
}

test('ficha: quem não compartilha tem um texto só, sem "Ver ciclo"', async ({ page }) => {
  await fichaCom(page, { situacao: 'NAO_COMPARTILHA' });
  await expect(page.getByText('A aluna não compartilha o ciclo')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ver ciclo' })).toHaveCount(0);
});

test('ficha: outro sexo não mostra nada do ciclo', async ({ page }) => {
  await fichaCom(page, { situacao: 'INDISPONIVEL' }, 'MASCULINO');
  await expect(page.getByLabel(/^Ciclo menstrual: /)).toHaveCount(0);
  await expect(page.getByText('A aluna não compartilha o ciclo')).toHaveCount(0);
});

test('ficha, só o momento e a fase: calendário sem dias, sem sintomas e sem dizer que faltam', async ({ page }) => {
  await fichaCom(page, {
    situacao: 'COMPARTILHA', momento: { tipo: 'CICLO_NATURAL', inicio: INICIO_ANTERIOR }, duracaoHabitual: 28, mostrarFases: true,
    registros: CICLO_LIGADO.registros.map(({ inicio, fim }) => ({ inicio, fim })),
  });
  await expect(page.getByText(/^Momento informado: Ciclo natural\. Menstruação prevista /)).toBeVisible();
  await page.getByRole('button', { name: 'Ver ciclo' }).click();
  const folha = page.getByRole('dialog', { name: 'Ciclo menstrual' });
  await expect(folha.getByText('Menstruação registrada')).toBeVisible();
  await expect(folha.getByText(/sintoma|Fluxo|Observação|Momentos/i)).toHaveCount(0);
  await expect(folha.getByRole('button', { name: /^\d{2} de / })).toHaveCount(0);
});

test('ficha, em outro momento: só o momento informado', async ({ page }) => {
  await fichaCom(page, {
    situacao: 'COMPARTILHA', momento: { tipo: 'GESTANTE', inicio: INICIO_ATUAL }, duracaoHabitual: 28, mostrarFases: true, registros: [],
  });
  await expect(page.getByLabel(/^Ciclo menstrual: Momento informado: Gestante/)).toBeVisible();
  await expect(page.getByText(/Dia \d+ do ciclo|Menstruação prevista/)).toHaveCount(0);
});
