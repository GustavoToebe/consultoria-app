import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, AnamneseDetalhe, AnamneseResumo, Atualizacao, ConteudoQuestionario, PastaResumo } from '../src/api/tipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { caixaParada } from './layoutEstavel';

/**
 * CPF, endereço e telefone no cadastro do aluno: ficha (leitura, edição, CPF repetido) e anamnese (pergunta de
 * endereço respondida pelo aluno e alteração proposta para a equipe). Só dados fictícios; 529.982.247-25 é um CPF de
 * teste válido, sem dono.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const ANAMNESE_ID = 'n0000000-0000-4000-8000-000000000001';
const CPF = '529.982.247-25';

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: '(45) 99999-8888', objetivo: 'Objetivo fictício', cpf: CPF,
  endereco: { cep: '01310-100', logradouro: 'Rua Exemplo', numero: '100', complemento: 'Sala 2', bairro: 'Centro', cidade: 'Cidade Exemplo', uf: 'SP' },
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

const ROTAS_DA_FICHA = { 'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } } };

/** Busca de CEP que não acha nada: nos testes que só digitam o CEP, o resto do endereço fica como foi digitado. */
const CEP_SEM_RESULTADO = { 'POST /enderecos/cep/consultar': erroApi(404, 'CEP não encontrado.', 'CEP_NAO_ENCONTRADO') };

test('ficha: telefone, CPF e endereço na leitura; edição valida, envia e mostra o CPF repetido no campo', async ({ page }) => {
  let tentativas = 0;
  const { pedidos, errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    ...CEP_SEM_RESULTADO,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`PUT /alunos/${ALUNO_ID}`]: (p, route) => {
      tentativas++;
      if (tentativas === 1) return json(route, erroApi(409, 'Este CPF já está no cadastro de outro aluno.', 'ALUNO_CPF_EM_USO').corpo, 409);
      return json(route, { ...FICHA, ...(p.corpo as object), versao: 2 });
    },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await expect(page.getByText('(45) 99999-8888')).toBeVisible();
  await expect(page.getByText(CPF)).toBeVisible();
  await expect(page.getByText('Rua Exemplo, 100 - Sala 2 - Centro', { exact: false })).toBeVisible();

  await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
  // CPF com dígito verificador errado: o campo marca e o salvar não sai.
  const cpf = page.getByLabel('CPF (opcional)');
  await cpf.fill('52998224726');
  await expect(cpf).toHaveValue('529.982.247-26');
  await expect(page.getByText('CPF inválido.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeDisabled();

  await cpf.fill('52998224725');
  await expect(page.getByText('CPF inválido.')).toHaveCount(0);
  await page.getByLabel('Cidade').fill('Outra Cidade');
  await page.getByLabel('CEP').fill('13010111');
  await expect(page.getByLabel('CEP')).toHaveValue('13010-111');

  // 409 de CPF repetido: a mensagem fica no campo, sem repetir o CPF, e o formulário continua aberto.
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Este CPF já está no cadastro de outro aluno.')).toBeVisible();
  await expect(page.getByLabel('CPF (opcional)')).toBeVisible();

  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Dados salvos.')).toBeVisible();
  const envios = pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === `/alunos/${ALUNO_ID}`);
  expect(envios).toHaveLength(2);
  expect(envios[1].corpo).toMatchObject({
    telefone: '(45) 99999-8888', cpf: CPF,
    endereco: { cep: '13010-111', logradouro: 'Rua Exemplo', numero: '100', complemento: 'Sala 2', bairro: 'Centro', cidade: 'Outra Cidade', uf: 'SP' },
    versao: 1,
  });
  expect(errosDaPagina).toEqual([]);
});

// Data de nascimento (V070): opcional, só na ficha; vai como AAAA-MM-DD e o 422 da API fica no próprio campo.
for (const largura of [390, 1280]) {
  test(`ficha (${largura}px): data de nascimento digitada vai como AAAA-MM-DD; o 422 da API aparece no campo`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let tentativas = 0;
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...ROTAS_DA_FICHA,
      ...CEP_SEM_RESULTADO,
      [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
      [`PUT /alunos/${ALUNO_ID}`]: (p, route) => {
        tentativas++;
        if (tentativas === 1) {
          const e = erroApi(422, 'Confira os dados.', 'ALUNO_INVALIDO', [{ field: 'dataNascimento', message: 'Data de nascimento fora do intervalo permitido.' }]);
          return json(route, e.corpo, 422);
        }
        return json(route, { ...FICHA, ...(p.corpo as object), versao: 2 });
      },
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
    const campo = page.getByLabel('Data de nascimento (opcional)');
    await campo.pressSequentially('09032001');
    await expect(campo).toHaveValue('09/03/2001');
    // A linha curta embaixo do campo diz só o que é verdade para os colegas (21/12); o resto está no ⓘ do rótulo.
    await expect(page.getByText('Não aparece para outros alunos.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sobre Data de nascimento' })).toBeVisible();

    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Data de nascimento fora do intervalo permitido.')).toBeVisible();
    await campo.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath(`ficha-data-nascimento-422-${largura}.png`) });
    if (process.env.CAPTURAS_DIR) await page.screenshot({ path: `${process.env.CAPTURAS_DIR}/ficha-data-nascimento-422-${largura}.png` });

    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Dados salvos.')).toBeVisible();
    const envios = pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === `/alunos/${ALUNO_ID}`);
    expect(envios.map((e) => (e.corpo as { dataNascimento?: unknown }).dataNascimento)).toEqual(['2001-03-09', '2001-03-09']);
    expect(errosDaPagina).toEqual([]);
  });
}

test('ficha: o CEP completo preenche rua, bairro, cidade e UF sem tocar no número e no complemento; CEP que não existe só avisa', async ({ page }) => {
  const { pedidos, errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, endereco: null } },
    'POST /enderecos/cep/consultar': (p, route) => (p.corpo as { cep: string }).cep === '01310100'
      ? json(route, { logradouro: 'Avenida Exemplo', bairro: 'Bela Vista', cidade: 'Cidade Exemplo', uf: 'SP' })
      : json(route, erroApi(404, 'CEP não encontrado.', 'CEP_NAO_ENCONTRADO').corpo, 404),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
  await page.getByRole('textbox', { name: /^Número/ }).fill('s/n');
  await page.getByLabel('Complemento').fill('Sala 2');

  await page.getByLabel('CEP').fill('01310100');
  await expect(page.getByLabel('Rua, avenida…')).toHaveValue('Avenida Exemplo');
  await expect(page.getByLabel('Bairro')).toHaveValue('Bela Vista');
  await expect(page.getByLabel('Cidade')).toHaveValue('Cidade Exemplo');
  await expect(page.getByRole('button', { name: /^UF/ })).toContainText('SP');
  await expect(page.getByRole('textbox', { name: /^Número/ })).toHaveValue('s/n');
  await expect(page.getByLabel('Complemento')).toHaveValue('Sala 2');
  // Só os dígitos saem do aparelho, numa busca só.
  const buscas = pedidos.filter((p) => p.caminho === '/enderecos/cep/consultar');
  expect(buscas).toHaveLength(1);
  expect(buscas[0].metodo).toBe('POST');
  expect(buscas[0].corpo).toEqual({ cep: '01310100' });

  // CEP que não existe: aviso no campo e o que estava na tela continua.
  await page.getByLabel('CEP').fill('99999999');
  await expect(page.getByText('CEP não encontrado.')).toBeVisible();
  await expect(page.getByLabel('Rua, avenida…')).toHaveValue('Avenida Exemplo');
  expect(errosDaPagina).toEqual([]);
});

test('ficha: endereço parcial é recusado (só a cidade), "s/n" vale e tudo em branco apaga o endereço', async ({ page }) => {
  const { pedidos, errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    ...CEP_SEM_RESULTADO,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, endereco: null } },
    [`PUT /alunos/${ALUNO_ID}`]: (p, route) => json(route, { ...FICHA, ...(p.corpo as object), versao: 2 }),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
  const salvar = page.getByRole('button', { name: 'Salvar', exact: true });
  // Sem alteração não há o que salvar (21/12).
  await expect(salvar).toBeDisabled();

  // Só a cidade: cada campo obrigatório que falta é marcado embaixo dele e o salvar não sai.
  await page.getByLabel('Cidade').fill('Cidade Exemplo');
  for (const falta of ['Informe o CEP.', 'Informe a rua ou avenida.', 'Informe o número (ou s/n).', 'Escolha a UF.']) {
    await expect(page.getByText(falta)).toBeVisible();
  }
  await expect(salvar).toBeDisabled();

  // Completo, com "s/n" e sem complemento nem bairro (opcionais).
  await page.getByLabel('CEP').fill('01310100');
  await page.getByLabel('Rua, avenida…').fill('Rua Exemplo');
  await page.getByRole('textbox', { name: /^Número/ }).fill('s/n');
  await page.getByRole('button', { name: /^UF/ }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'SP', exact: true }).click();
  await expect(page.getByText('Informe o CEP.')).toHaveCount(0);
  await expect(salvar).toBeEnabled();
  await salvar.click();
  await expect(page.getByText('Dados salvos.')).toBeVisible();
  const envio = pedidos.find((p) => p.metodo === 'PUT')?.corpo as { endereco: unknown };
  expect(envio.endereco).toEqual({
    cep: '01310-100', logradouro: 'Rua Exemplo', numero: 's/n', complemento: null, bairro: null, cidade: 'Cidade Exemplo', uf: 'SP',
  });

  // Tudo em branco: o endereço é opcional e o envio leva null.
  await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
  for (const rotulo of ['CEP', 'Rua, avenida…', 'Número', 'Cidade']) await page.getByRole('textbox', { name: new RegExp('^' + rotulo) }).fill('');
  await page.getByRole('button', { name: /^UF/ }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'Não informar' }).click();
  await expect(salvar).toBeEnabled();
  await salvar.click();
  // O PUT sai depois do clique: espera o segundo envio chegar antes de ler o último.
  await expect.poll(() => pedidos.filter((p) => p.metodo === 'PUT').length).toBe(2);
  const ultimo = pedidos.filter((p) => p.metodo === 'PUT').at(-1)?.corpo as { endereco: unknown };
  expect(ultimo.endereco).toBeNull();
  expect(errosDaPagina).toEqual([]);
});

test('ficha sem permissão de dados sensíveis: CPF e endereço não aparecem e o corpo não os leva', async ({ page }) => {
  const semSensivel = await sessao(page, TREINADOR);
  const { permissoes } = (semSensivel['GET /eu'] as { corpo: { permissoes: string[] } }).corpo;
  const { pedidos, errosDaPagina } = await simularApi(page, {
    ...semSensivel,
    'GET /eu': { corpo: { ...(semSensivel['GET /eu'] as { corpo: object }).corpo, permissoes: permissoes.filter((c) => !c.startsWith('ALUNO_SENSIVEL')) } },
    ...ROTAS_DA_FICHA,
    // A API omite o que é sensível sem a permissão.
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, objetivo: undefined, cpf: undefined, endereco: undefined } },
    [`PUT /alunos/${ALUNO_ID}`]: (p, route) => json(route, { ...FICHA, ...(p.corpo as object), versao: 2 }),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await expect(page.getByText('(45) 99999-8888')).toBeVisible();
  await expect(page.getByText(CPF)).toHaveCount(0);
  await expect(page.getByText('Rua Exemplo', { exact: false })).toHaveCount(0);

  await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
  await expect(page.getByLabel('CPF (opcional)')).toHaveCount(0);
  await expect(page.getByLabel('CEP')).toHaveCount(0);
  await page.getByLabel('Telefone (opcional)').fill('4533334444');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Dados salvos.')).toBeVisible();
  const corpo = pedidos.find((p) => p.metodo === 'PUT')?.corpo as Record<string, unknown>;
  expect(corpo.telefone).toBe('(45) 3333-4444');
  expect(corpo).not.toHaveProperty('cpf');
  expect(corpo).not.toHaveProperty('endereco');
  expect(errosDaPagina).toEqual([]);
});

test('ficha de aluno sem acesso: telefone com a nota e campo de telefone na edição', async ({ page }) => {
  await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, telefone: undefined, temAcesso: false } },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await expect(page.getByText('O aluno ainda não tem acesso: o telefone passa para o acesso quando ele entrar no app.')).toBeVisible();
  await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
  await expect(page.getByLabel('Telefone (opcional)')).toBeVisible();
  await expect(page.getByLabel('CPF (opcional)')).toBeVisible();
});

const MODELO: ConteudoQuestionario = {
  formato: 2,
  instrucoes: [],
  secoes: [{
    uid: 's1', titulo: 'Contato',
    perguntas: [{ id: 'end', tipo: 'ENDERECO', rotulo: 'Onde você mora?', obrigatoria: false, destino: 'ENDERECO' }],
  }],
};

const PENDENTE: AnamneseDetalhe = {
  id: ANAMNESE_ID, alunoId: ALUNO_ID, nomeAluno: null, situacao: 'PENDENTE', questionarioVersaoId: 'v0000000-0000-4000-8000-000000000001',
  questionarioVersaoNumero: 1, questionarioNome: null, modelo: MODELO, respostas: {}, atribuidaEm: '2026-10-18T12:00:00Z', atribuidaPorNome: null,
  enviadaEm: null, revisadaEm: null, revisadaPorNome: null, dispensadaEm: null, dispensadaPorNome: null, alteracoes: [], dispensaMotivo: null, versao: 1,
};

test('aluno responde o endereço na anamnese: só a cidade é recusada; completo, com CEP em máscara e "s/n", é enviado', async ({ page }) => {
  const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...CEP_SEM_RESULTADO,
    'GET /aluno/anamnese': { corpo: PENDENTE },
    [`POST /aluno/anamnese/${ANAMNESE_ID}/enviar`]: (p, route) => {
      const corpo = p.corpo as { respostas: AnamneseDetalhe['respostas'] };
      return json(route, { ...PENDENTE, situacao: 'ENVIADA', respostas: corpo.respostas, enviadaEm: '2026-10-19T12:00:00Z', versao: 2 });
    },
  });
  await page.goto('/aluno/anamnese');
  await expect(page.getByText('Esta resposta vai para o endereço do seu cadastro.')).toBeVisible();

  // Só a cidade: a anamnese não sai e cada campo que falta é marcado.
  await page.getByLabel('Cidade').fill('Cidade Exemplo');
  await page.getByRole('button', { name: 'Enviar anamnese' }).click();
  await expect(page.getByText('Informe o CEP.')).toBeVisible();
  await expect(page.getByText('Informe a rua ou avenida.')).toBeVisible();
  await expect(page.getByText('Informe o número (ou s/n).')).toBeVisible();
  await expect(page.getByText('Escolha a UF.')).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/enviar'))).toHaveLength(0);

  await page.getByLabel('CEP').fill('01310100');
  await expect(page.getByLabel('CEP')).toHaveValue('01310-100');
  await page.getByLabel('Rua, avenida…').fill('Rua Exemplo');
  await page.getByRole('textbox', { name: /^Número/ }).fill('s/n');
  await page.getByRole('button', { name: /^UF/ }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'SP', exact: true }).click();
  await page.getByRole('button', { name: 'Enviar anamnese' }).click();
  await expect(page.getByText('Anamnese enviada. Seu treinador vai ver as respostas.')).toBeVisible();
  const envio = pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/enviar'));
  expect(envio?.corpo).toEqual({
    questionarioVersaoId: PENDENTE.questionarioVersaoId,
    respostas: { end: { cep: '01310-100', logradouro: 'Rua Exemplo', numero: 's/n', cidade: 'Cidade Exemplo', uf: 'SP' } },
  });
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('folha da anamnese: endereço diferente do cadastro fica para revisar e aplicar pede confirmação', async ({ page }) => {
  const proposto = { cep: '13010-111', logradouro: 'Rua Nova', numero: '5', complemento: null, bairro: null, cidade: 'Outra Cidade', uf: 'SP' };
  const enviada: AnamneseDetalhe = {
    ...PENDENTE, nomeAluno: ALUNO.nome, situacao: 'ENVIADA', questionarioNome: 'Anamnese inicial', atribuidaPorNome: TREINADOR.nome,
    respostas: { end: { cep: '13010-111', logradouro: 'Rua Nova', numero: '5', cidade: 'Outra Cidade', uf: 'SP' } }, enviadaEm: '2026-10-19T12:00:00Z', versao: 2,
    alteracoes: [{
      id: 'l0000000-0000-4000-8000-000000000001', destino: 'ENDERECO', perguntaId: 'end', valor: { endereco: proposto },
      valorAtual: { endereco: FICHA.endereco ?? undefined }, situacao: 'PENDENTE', automatica: false, criadaEm: '2026-10-19T12:00:00Z',
      resolvidaEm: null, resolvidaPorNome: null,
    }],
  };
  const resumo: AnamneseResumo = {
    id: ANAMNESE_ID, situacao: 'ENVIADA', questionarioNome: 'Anamnese inicial', questionarioVersaoNumero: 1, atribuidaEm: enviada.atribuidaEm,
    enviadaEm: enviada.enviadaEm, revisadaEm: null, dispensadaEm: null, dispensaMotivo: null, alteracoesParaRevisar: 1, versao: 2,
  };
  const { pedidos, errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/anamneses`]: { corpo: [resumo] },
    [`GET /anamneses/${ANAMNESE_ID}`]: { corpo: enviada },
    [`POST /anamneses/${ANAMNESE_ID}/alteracoes/l0000000-0000-4000-8000-000000000001/aplicar`]: (_p, route) =>
      json(route, { ...enviada, alteracoes: [{ ...enviada.alteracoes![0], situacao: 'APLICADA', resolvidaEm: '2026-10-19T13:00:00Z' }] }),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await page.getByText('Anamnese inicial').first().click();
  const folha = page.getByRole('dialog');
  await expect(folha.getByText('Cadastro do aluno')).toBeVisible();
  await expect(folha.getByText('Endereço', { exact: true })).toBeVisible();
  await expect(folha.getByText('No cadastro: Rua Exemplo, 100', { exact: false })).toBeVisible();
  await expect(folha.getByText('Na anamnese: Rua Nova, 5', { exact: false })).toBeVisible();
  await folha.getByRole('button', { name: 'Aplicar ao cadastro' }).click();
  await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
  await expect(page.getByText('Cadastro atualizado.')).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/aplicar'))).toHaveLength(1);
  expect(errosDaPagina).toEqual([]);
});

test('aplicar o peso da anamnese num dia que o aluno já informou: mostra a mensagem e a alteração continua pendente', async ({ page }) => {
  const alteracao = {
    id: 'l0000000-0000-4000-8000-000000000002', destino: 'PESO' as const, perguntaId: 'peso', valor: { pesoKg: 81, data: '2026-10-19' },
    valorAtual: { pesoKg: 82.4, data: '2026-10-19' }, situacao: 'PENDENTE' as const, automatica: false, criadaEm: '2026-10-19T12:00:00Z', resolvidaEm: null, resolvidaPorNome: null,
  };
  const enviada: AnamneseDetalhe = {
    ...PENDENTE, nomeAluno: ALUNO.nome, situacao: 'ENVIADA', questionarioNome: 'Anamnese inicial', atribuidaPorNome: TREINADOR.nome,
    respostas: {}, enviadaEm: '2026-10-19T12:00:00Z', versao: 2, alteracoes: [alteracao],
  };
  const resumo: AnamneseResumo = {
    id: ANAMNESE_ID, situacao: 'ENVIADA', questionarioNome: 'Anamnese inicial', questionarioVersaoNumero: 1, atribuidaEm: enviada.atribuidaEm,
    enviadaEm: enviada.enviadaEm, revisadaEm: null, dispensadaEm: null, dispensaMotivo: null, alteracoesParaRevisar: 1, versao: 2,
  };
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...ROTAS_DA_FICHA,
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/anamneses`]: { corpo: [resumo] },
    [`GET /anamneses/${ANAMNESE_ID}`]: { corpo: enviada },
    [`POST /anamneses/${ANAMNESE_ID}/alteracoes/${alteracao.id}/aplicar`]: erroApi(409, 'O aluno informou o peso deste dia.', 'PESO_DO_ALUNO'),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await page.getByText('Anamnese inicial').first().click();
  const aplicar = page.getByRole('dialog').getByRole('button', { name: 'Aplicar ao cadastro' });
  await aplicar.click();
  await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
  await expect(page.getByText('O aluno informou o peso deste dia.')).toBeVisible();
  await expect(aplicar).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

// Dados no cartão de cima (com o resumo), antes das pastas; "Editar dados" abre o formulário ali mesmo.
const SECOES_DO_ALUNO = ['Identificação', 'Contato e endereço', 'Configuração do acompanhamento', 'Objetivo e observações'];
for (const { largura, altura } of [{ largura: 1280, altura: 900 }, { largura: 390, altura: 844 }]) {
  test(`ficha em ${largura} px: dados do aluno no cartão de cima, nas quatro seções, e "Editar dados" abre o formulário ali`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: altura });
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...ROTAS_DA_FICHA,
      ...CEP_SEM_RESULTADO,
      [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    const topo = async (alvo: ReturnType<typeof page.getByText>) => (await caixaParada(alvo))!.y;
    // Na aba Ficha do aluno, os Dados do aluno são o cartão de cima, logo abaixo das abas.
    const abas = page.getByRole('tab', { name: 'Ficha do aluno', exact: true });
    const dados = page.getByRole('heading', { name: 'Dados do aluno' });
    const acesso = page.getByLabel('Acesso ao app', { exact: true });
    await expect(dados).toBeVisible();
    await expect(abas).toHaveAttribute('aria-selected', 'true');
    await expect(acesso).toBeVisible();
    expect(await topo(abas)).toBeLessThan(await topo(dados));
    expect(await topo(dados)).toBeLessThan(await topo(acesso));
    await expect(page.getByText(CPF)).toBeVisible();
    await expect(page.getByLabel('Situação: Acesso liberado')).toBeVisible();

    // As quatro seções na ordem do pedido de 12/11, iguais na leitura e na edição: no PC 1 e 2 à esquerda e 3 e 4 à
    // direita (1 e 3 no mesmo topo); no celular uma embaixo da outra, 1, 2, 3, 4.
    const conferirSecoes = async () => {
      const c = await Promise.all(SECOES_DO_ALUNO.map(async (s) => (await caixaParada(page.getByRole('heading', { name: s, exact: true })))!));
      if (largura >= 1100) {
        expect(Math.abs(c[0].y - c[2].y)).toBeLessThan(2);
        expect(c[1].y).toBeGreaterThan(c[0].y);
        expect(c[3].y).toBeGreaterThan(c[2].y);
        expect(c[2].x).toBeGreaterThan(c[0].x + c[0].width - 1);
      } else for (let i = 1; i < c.length; i++) expect(c[i].y).toBeGreaterThan(c[i - 1].y);
    };
    await conferirSecoes();
    // Ausência e valor herdado com texto, nunca vazio nem inventado.
    await expect(page.getByLabel('Sexo: Não informado', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Observações: Não informado', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Nova atualização a cada: Padrão da consultoria', { exact: true })).toBeVisible();
    // O acesso tem bloco próprio, com título.
    await expect(page.getByRole('heading', { name: 'Acesso ao app', exact: true })).toBeVisible();
    // Nada passa da largura da tela.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);

    await page.screenshot({ path: testInfo.outputPath(`ficha-${largura}.png`), fullPage: true });

    await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
    const cpf = page.getByLabel('CPF (opcional)');
    await expect(cpf).toBeVisible();
    await conferirSecoes();
    await expect(page.getByRole('button', { name: 'Editar dados', exact: true })).toHaveCount(0);
    expect(await topo(dados)).toBeLessThan(await topo(cpf));
    expect(await topo(cpf)).toBeLessThan(await topo(acesso));
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(cpf).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Auditoria de UI/UX de 03/11, lote 1: guarda de saída no formulário do aluno (C7), um h1 só com a trilha (C1) e os
// botões de ícone com 44×44 de alvo e a moldura de 40 por dentro (C2).
// ---------------------------------------------------------------------------------------------------------------------

const NOVO_ID = 'a0000000-0000-4000-8000-000000000009';
const ATUALIZACAO_ID = 'e0000000-0000-4000-8000-000000000005';
const PASTA: PastaResumo = {
  id: 'f0000000-0000-4000-8000-000000000017', alunoId: ALUNO_ID, titulo: 'Plano 17', inicio: '2026-10-06', fim: '2026-10-20', concluidaEm: null,
};
const ATUALIZACAO_ENVIADA: Atualizacao = {
  id: ATUALIZACAO_ID, pastaId: 'f0000000-0000-4000-8000-000000000017', alunoId: ALUNO_ID, nomeAluno: ALUNO.nome,
  dataAtualizacao: '2026-10-20', fase: 'ENVIADA', diasParaData: -11, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null,
  questionarioVersaoNumero: 1, questionarioVersaoId: 'q0000000-0000-4000-8000-000000000001', questionarioNome: 'Padrão',
  modelo: null, respostas: null, enviadaEm: '2026-10-20T12:00:00Z', feedback: null, versao: 1, resumo: null,
};
const NOVO: AlunoDetalhe = { ...FICHA, id: NOVO_ID, nome: 'Aluno Novo Fictício', telefone: null, objetivo: null, cpf: null, endereco: null, versao: 0 };
const titulosDeNivel1 = (page: Page) => page.locator('h1, [role="heading"][aria-level="1"]');
const sairSemSalvar = (page: Page) => page.getByText('Sair sem salvar?', { exact: true });

/** Alvo do botão de ícone (o `Pressable`) e o desenho dentro dele, arredondados. */
async function medidas(botao: Locator) {
  const alvo = (await caixaParada(botao))!;
  const desenho = (await caixaParada(botao.locator(':scope > div').first()))!;
  return { alvo: [Math.round(alvo.width), Math.round(alvo.height)], desenho: [Math.round(desenho.width), Math.round(desenho.height)] };
}

for (const largura of [390, 1280]) {
  test(`novo aluno (${largura}px): um h1 só; sem alteração sai direto; com o nome digitado pergunta; cadastrar vai à ficha sem perguntar`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina, pedidos } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...ROTAS_DA_FICHA,
      'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
      'GET /alunos': { corpo: { itens: [], total: 0 } },
      'POST /alunos': { corpo: NOVO },
      [`GET /alunos/${NOVO_ID}`]: { corpo: NOVO },
    });
    await page.goto('/treinador/alunos/novo');
    await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
    // C1: a trilha (só com o menu lateral) é navegação, não título.
    await expect(page.getByRole('navigation', { name: 'Trilha' })).toHaveCount(largura >= 768 ? 1 : 0);
    await expect(titulosDeNivel1(page)).toHaveCount(1);
    // C2: a seta de voltar tem 44×44 de alvo, com a moldura de 40 centrada.
    expect(await medidas(page.getByRole('button', { name: 'Voltar', exact: true }))).toEqual({ alvo: [44, 44], desenho: [40, 40] });

    // Sem alteração: sai direto.
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(page).toHaveURL(/\/treinador\/alunos$/);
    await expect(sairSemSalvar(page)).toHaveCount(0);

    // Com o nome digitado: o Voltar abre o painel na tela; "Continuar editando" fica com o que foi digitado.
    await page.goto('/treinador/alunos/novo');
    await page.getByLabel('Nome', { exact: true }).fill('Aluno Novo Fictício');
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(sairSemSalvar(page)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`novo-aluno-guarda-${largura}.png`) });
    await page.getByRole('button', { name: 'Continuar editando', exact: true }).click();
    await expect(sairSemSalvar(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/treinador\/alunos\/novo$/);
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Aluno Novo Fictício');

    // Cadastrar: vai à ficha sem perguntar, e o voltar do navegador não cai de novo no formulário.
    await page.getByRole('button', { name: 'Salvar aluno', exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${NOVO_ID}$`));
    await expect(page.getByRole('heading', { name: 'Aluno Novo Fictício', level: 1 })).toBeVisible();
    await expect(sairSemSalvar(page)).toHaveCount(0);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/alunos')).toHaveLength(1);
    // O voltar fecha primeiro a folha de liberar, que está por cima; o seguinte sai da ficha.
    await expect(page.getByRole('dialog', { name: /^Aluno cadastrado/ })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog', { name: /^Aluno cadastrado/ })).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/treinador\/alunos$/);
    expect(errosDaPagina).toEqual([]);
  });

  test(`novo aluno aberto direto (${largura}px): Cancelar vai à lista; com o nome digitado pergunta antes`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...ROTAS_DA_FICHA,
      'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
      'GET /alunos': { corpo: { itens: [], total: 0 } },
    });
    await page.goto('/treinador/alunos/novo');
    await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
    // 21/12 (A8): no PC o Cancelar está no cabeçalho e no fim do formulário; no celular, só no fim. Os dois saem pelo mesmo caminho.
    const cancelar = page.getByRole('button', { name: 'Cancelar', exact: true });
    await expect(cancelar).toHaveCount(largura >= 1280 ? 2 : 1);
    await cancelar.first().click();
    await expect(page).toHaveURL(/\/treinador\/alunos$/);
    await expect(sairSemSalvar(page)).toHaveCount(0);

    await page.goto('/treinador/alunos/novo');
    await page.getByLabel('Nome', { exact: true }).fill('Aluno Novo Fictício');
    await cancelar.last().click();
    await expect(sairSemSalvar(page)).toBeVisible();
    await page.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
    await expect(page).toHaveURL(/\/treinador\/alunos$/);
    expect(errosDaPagina).toEqual([]);
  });

  // A8 (21/12): o Salvar também no cabeçalho (o canto direito estava vazio); salvo, a ficha abre com a folha "Aluno cadastrado" (01/01,
  // `menos-cliques-5-10.spec.ts`); erro da API aparece no aviso (o rodapé está longe).
  test(`novo aluno (${largura}px): Salvar no cabeçalho abre a ficha com a folha de liberar; erro da API no aviso`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let falhar = true;
    const { errosDaPagina, pedidos } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...ROTAS_DA_FICHA,
      'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
      'GET /alunos': { corpo: { itens: [], total: 0 } },
      'POST /alunos': (_p, route) => (falhar ? json(route, erroApi(500, 'Não foi possível salvar agora.').corpo, 500) : json(route, NOVO)),
      [`GET /alunos/${NOVO_ID}`]: { corpo: NOVO },
    });
    await page.goto('/treinador/alunos/novo');
    const topo = page.getByRole('toolbar', { name: 'Ações do cadastro' });
    const salvarNoTopo = topo.getByRole('button', { name: 'Salvar aluno', exact: true });
    await expect(salvarNoTopo).toBeVisible();
    // No PC o Cancelar acompanha; no celular a seta já é o cancelar e o Cancelar fica no fim.
    await expect(topo.getByRole('button', { name: 'Cancelar', exact: true })).toHaveCount(largura >= 768 ? 1 : 0);
    // Sem nome, os dois Salvar ficam desabilitados (com o motivo).
    await expect(page.getByRole('button', { name: 'Salvar aluno', exact: true })).toHaveCount(2);
    await expect(salvarNoTopo).toBeDisabled();
    await page.screenshot({ path: testInfo.outputPath(`novo-aluno-topo-${largura}.png`) });

    await page.getByLabel('Nome', { exact: true }).fill('Aluno Novo Fictício');
    await salvarNoTopo.click();
    await expect(page.getByText('Não foi possível salvar agora.').first()).toBeVisible();
    await expect(page).toHaveURL(/\/treinador\/alunos\/novo$/);
    await page.screenshot({ path: testInfo.outputPath(`novo-aluno-erro-${largura}.png`) });

    falhar = false;
    await salvarNoTopo.click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${NOVO_ID}$`));
    const folha = page.getByRole('dialog', { name: /^Aluno cadastrado/ });
    await expect(folha.getByRole('button', { name: 'Gerar convite' }).or(folha.getByRole('button', { name: 'Enviar acesso no WhatsApp' })).first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`novo-aluno-liberar-${largura}.png`) });
    await folha.getByRole('button', { name: 'Concluir' }).click();
    await expect(folha).toHaveCount(0);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/alunos')).toHaveLength(2);
    expect(errosDaPagina).toEqual([]);
  });

  test(`novo aluno sem permissão de convite (${largura}px): salvo, só o aviso, sem a folha de liberar`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR.filter((p) => p !== 'ALUNO_CONVITE') })),
      ...ROTAS_DA_FICHA,
      'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
      'GET /alunos': { corpo: { itens: [], total: 0 } },
      'POST /alunos': { corpo: NOVO },
      [`GET /alunos/${NOVO_ID}`]: { corpo: NOVO },
    });
    await page.goto('/treinador/alunos/novo');
    await page.getByLabel('Nome', { exact: true }).fill('Aluno Novo Fictício');
    await page.getByRole('toolbar', { name: 'Ações do cadastro' }).getByRole('button', { name: 'Salvar aluno', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${NOVO_ID}$`));
    await expect(page.getByText('Aluno cadastrado.', { exact: true })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  // Cabeçalho do aluno (18/11): a seta é "Voltar para Alunos" e, na edição, sai dela para a leitura da ficha (D3); só
  // fora da edição volta à lista.
  test(`ficha (${largura}px): editar e sair pergunta; salvar e sair não; o ⋯ tem 44×44 com a moldura de 40`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...ROTAS_DA_FICHA,
      ...CEP_SEM_RESULTADO,
      'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
      'GET /alunos': { corpo: { itens: [], total: 0 } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
      [`PUT /alunos/${ALUNO_ID}`]: (p, route) => json(route, { ...FICHA, ...(p.corpo as object), versao: 2 }),
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    await expect(page.getByRole('heading', { name: ALUNO.nome, level: 1 })).toBeVisible();
    await expect(titulosDeNivel1(page)).toHaveCount(1);
    expect(await medidas(page.getByRole('button', { name: 'Mais ações do aluno', exact: true }))).toEqual({ alvo: [44, 44], desenho: [40, 40] });

    const voltar = page.getByRole('button', { name: 'Voltar para Alunos', exact: true });
    const editarDados = page.getByRole('button', { name: 'Editar dados', exact: true });
    // Abrir a edição sem mexer não deixa nada pendente: a seta fecha a edição, e a seguinte volta à lista.
    await editarDados.click();
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue(ALUNO.nome);
    await voltar.click();
    await expect(editarDados).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=ficha$`));
    await expect(sairSemSalvar(page)).toHaveCount(0);
    await voltar.click();
    await expect(page).toHaveURL(/\/treinador\/alunos$/);

    // Com alteração: a seta pergunta; depois de salvar, a saída volta a ser direta.
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    await editarDados.click();
    await page.getByLabel('Cidade').fill('Outra Cidade');
    await voltar.click();
    await expect(sairSemSalvar(page)).toBeVisible();
    await page.getByRole('button', { name: 'Continuar editando', exact: true }).click();
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Dados salvos.')).toBeVisible();
    await voltar.click();
    await expect(page).toHaveURL(/\/treinador\/alunos$/);
    await expect(sairSemSalvar(page)).toHaveCount(0);

    // E o "Sair sem salvar" de fato sai da edição, para a leitura da ficha.
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    await editarDados.click();
    await page.getByLabel('Cidade').fill('Mais Uma Cidade');
    await voltar.click();
    await page.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
    await expect(editarDados).toBeVisible();
    await expect(page.getByLabel('Cidade', { exact: true })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
  // D7 com as abas: a edição mora na aba Ficha do aluno e o "Revisar atualização" (Resumo) e a Folha da pasta (Planos) em
  // outras abas. Trocar de aba desmonta o formulário, então é a troca que pergunta; sem alteração troca direto.
  test(`ficha (${largura}px): trocar de aba com a edição alterada pergunta; sem alteração troca direto`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'PASTA_ALTERAR'] })),
      ...ROTAS_DA_FICHA,
      ...CEP_SEM_RESULTADO,
      'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
      [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [PASTA] },
      [`GET /alunos/${ALUNO_ID}/atualizacao`]: { corpo: ATUALIZACAO_ENVIADA },
      [`GET /atualizacoes/${ATUALIZACAO_ID}`]: { corpo: ATUALIZACAO_ENVIADA },
    });
    const aba = (nome: string) => page.getByRole('tab', { name: nome, exact: true });
    const pergunta = page.getByRole('alertdialog');

    // Com o nome mudado: pergunta; "Continuar editando" fica na aba Ficha com o que foi digitado.
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
    await page.getByLabel('Nome', { exact: true }).fill('Nome Trocado Fictício');
    await aba('Resumo').click();
    await expect(sairSemSalvar(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="alertdialog"]'))).toBe(true);
    await pergunta.getByRole('button', { name: 'Continuar editando', exact: true }).click();
    await expect(sairSemSalvar(page)).toHaveCount(0);
    await expect(aba('Ficha do aluno')).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=ficha$`));
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Nome Trocado Fictício');

    // "Sair sem salvar" troca de aba, e o Resumo leva à revisão sem perguntar de novo.
    await aba('Planos').click();
    await pergunta.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
    await expect(aba('Planos')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('button', { name: /^Pasta Plano 17, aberta/ })).toBeVisible();
    await aba('Resumo').click();
    await expect(sairSemSalvar(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Revisar atualização', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/atualizacoes/${ATUALIZACAO_ID}`));

    // Sem alteração (edição aberta e intacta): troca direto, sem painel.
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue(ALUNO.nome);
    await aba('Resumo').click();
    await expect(aba('Resumo')).toHaveAttribute('aria-selected', 'true');
    await expect(sairSemSalvar(page)).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  // D8: o "Cancelar" da edição só pergunta quando algum campo mudou, com a janela padrão (21/12).
  test(`ficha (${largura}px): "Cancelar" sem alteração fecha direto; com alteração pergunta "Sair sem salvar?"`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina, pedidos } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...ROTAS_DA_FICHA,
      ...CEP_SEM_RESULTADO,
      'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    });
    const nome = page.getByLabel('Nome', { exact: true });
    const cancelar = page.getByRole('button', { name: 'Cancelar', exact: true });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);

    await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
    await cancelar.click();
    await expect(nome).toHaveCount(0);
    await expect(sairSemSalvar(page)).toHaveCount(0);

    await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
    await nome.fill('Nome Trocado Fictício');
    await cancelar.click();
    await expect(sairSemSalvar(page)).toBeVisible();
    await page.getByRole('button', { name: 'Continuar editando', exact: true }).click();
    await expect(nome).toHaveValue('Nome Trocado Fictício');
    await cancelar.click();
    await page.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
    await expect(nome).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=ficha$`));
    await expect(page.getByText(ALUNO.nome).first()).toBeVisible();
    // Descartar não grava nada, e a saída volta a ser direta.
    expect(pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);
    // Cabeçalho do aluno (18/11): a seta da ficha chama-se "Voltar para Alunos".
    await page.getByRole('button', { name: 'Voltar para Alunos', exact: true }).click();
    await expect(page).toHaveURL(/\/treinador\/alunos$/);
    await expect(sairSemSalvar(page)).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}
