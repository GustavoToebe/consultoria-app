import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Atualizacao, ConteudoQuestionario } from '../src/api/tipos';
import { FEEDBACK_EM_POST_LIGADO } from '../src/dominio/feedbackEmPost';
import { ALUNO, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, PASTA_ID, rotasDaRevisao } from './pontos-de-atencao-falsos';

/**
 * O feedback do aluno em um post: "Usar em um post" na revisão da atualização, a escolha e a edição do texto, o aviso do nome e da
 * medida, a confirmação de que o aluno autorizou, juntar mais de um e o post que abre com os balões. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = 'e0000000-0000-4000-8000-0000000000d1';
const PRIMEIRO = ALUNO.nome.split(' ')[0];
const LONGO = `Aqui é ${PRIMEIRO}: perdi 3 kg e, mais do que isso, voltei a ter vontade de treinar. O treino cabe na minha semana e eu sei o que fazer em cada dia.`;
const CURTO = 'O atendimento é ótimo, sempre me respondem rápido.';
const MODELO: ConteudoQuestionario = {
  formato: 2, instrucoes: [],
  secoes: [{ uid: 's1', titulo: 'Seu mês', perguntas: [
    { id: 'peso', tipo: 'PESO', rotulo: 'Peso (em jejum)', obrigatoria: true },
    { id: 'refeicao', tipo: 'TEXTO', rotulo: 'Refeição mais difícil', obrigatoria: false },
    { id: 'feedback', tipo: 'TEXTO_LONGO', rotulo: 'Me diz um feedback desse mês', obrigatoria: false },
    { id: 'atendimento', tipo: 'TEXTO_LONGO', rotulo: 'E o atendimento?', obrigatoria: false },
    { id: 'duvida', tipo: 'TEXTO_LONGO', rotulo: 'Alguma dúvida?', obrigatoria: false },
  ] }],
};
const ATUAL: Atualizacao = {
  id: ID, pastaId: PASTA_ID, alunoId: ALUNO_ID, nomeAluno: ALUNO.nome, dataAtualizacao: '2026-11-20', fase: 'ENVIADA',
  diasParaData: -2, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 1,
  questionarioVersaoId: 'q0000000-0000-4000-8000-0000000000d1', questionarioNome: 'Padrão', modelo: MODELO, versao: 1,
  enviadaEm: '2026-11-20T12:00:00Z', feedback: null, resumo: null, atencao: [],
  respostas: { peso: 80, refeicao: 'Jantar', feedback: LONGO, atendimento: CURTO },
};

async function abrir(page: Page, largura: number, permissoes: string[] = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER', 'POST_ALTERAR']) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, { ...(await sessao(page, TREINADOR, { permissoes })), ...rotasDaRevisao(ATUAL, { corpo: [ATUAL] }) });
  await page.goto(`/treinador/atualizacoes/${ID}`);
  await expect(page.getByText('Refeição mais difícil', { exact: true })).toBeVisible();
  return api;
}
async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(pasta, `${nome}.png`) });
}

for (const largura of [390, 1280]) {
  test(`o que o aluno escreveu vira um post, com a autorização e sem ir para o servidor antes (${largura}px)`, async ({ page }) => {
    test.skip(!FEEDBACK_EM_POST_LIGADO, 'Desligado até haver autorização registrada do aluno para o texto.');
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura);
    // Só nas respostas escritas: nem no peso, nem na curta de um campo comum, nem na que ficou vazia.
    await expect(page.getByRole('button', { name: /^Usar em um post/ })).toHaveCount(2);
    await capturar(page, `feedback-revisao-${largura}`);
    await page.getByRole('button', { name: 'Usar em um post: Me diz um feedback desse mês' }).click();
    const folha = page.getByRole('dialog', { name: 'Usar em um post' });
    const criar = folha.getByRole('button', { name: /^Criar o post/ });
    await expect(folha.getByRole('checkbox', { name: 'Me diz um feedback desse mês' })).toBeChecked();
    await expect(folha.getByRole('checkbox', { name: 'E o atendimento?' })).not.toBeChecked();
    await expect(folha.getByText('Tem o nome do aluno. Tem peso ou medida. Confira antes de publicar.')).toBeVisible();
    await expect(criar).toBeDisabled();
    await capturar(page, `feedback-folha-${largura}`);
    const campo = folha.getByRole('textbox', { name: 'Texto no post: Me diz um feedback desse mês' });
    await campo.fill('a'.repeat(281));
    await expect(folha.getByText('Tem 281 letras. Deixe com até 280.')).toBeVisible();
    await campo.fill('Voltei a ter vontade de treinar. O treino cabe na minha semana.');
    await expect(folha.getByText(/Confira antes de publicar/)).toHaveCount(0);
    await expect(criar).toBeDisabled();
    await folha.getByRole('checkbox', { name: /^O aluno autorizou/ }).click();
    // Junta este e volta para escolher outro: o que já foi guardado aparece, e a autorização é pedida de novo.
    await folha.getByRole('button', { name: /^Juntar outro aluno/ }).click();
    await expect(folha).toBeHidden();
    await page.getByRole('button', { name: 'Usar em um post: E o atendimento?' }).click();
    await expect(folha.getByRole('list', { name: 'Já guardados' }).getByRole('listitem')).toHaveCount(1);
    await expect(criar).toBeDisabled();
    await folha.getByRole('checkbox', { name: /^O aluno autorizou/ }).click();
    await capturar(page, `feedback-juntando-${largura}`);
    await criar.click();
    await expect(page).toHaveURL(/\/treinador\/posts\/novo\?feedback=1$/);
    await expect(page.getByRole('textbox', { name: 'Feedbacks, 1' })).toHaveValue('Voltei a ter vontade de treinar. O treino cabe na minha semana.');
    await expect(page.getByRole('textbox', { name: 'Feedbacks, 2' })).toHaveValue(CURTO);
    await capturar(page, `feedback-editor-${largura}`);
    expect(pedidos.filter((p) => /^(POST|PUT|DELETE) \/posts/.test(`${p.metodo} ${p.caminho}`))).toEqual([]);
    // O voltar volta para a atualização, e antes pergunta: o post ainda não foi salvo.
    await page.goBack();
    await expect(page.getByRole('button', { name: 'Sair sem salvar' })).toBeVisible();
    await page.getByRole('button', { name: 'Sair sem salvar' }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/atualizacoes/${ID}`));
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('com a chave desligada, o botão não aparece para ninguém', async ({ page }) => {
  test.skip(FEEDBACK_EM_POST_LIGADO);
  await abrir(page, 1280);
  await expect(page.getByRole('button', { name: /^Usar em um post/ })).toHaveCount(0);
});

test('quem não edita posts não vê o botão', async ({ page }) => {
  await abrir(page, 1280, [...PERMISSOES_TREINADOR.filter((p) => p !== 'POST_ALTERAR'), 'ATUALIZACAO_LER']);
  await expect(page.getByRole('button', { name: /^Usar em um post/ })).toHaveCount(0);
});
