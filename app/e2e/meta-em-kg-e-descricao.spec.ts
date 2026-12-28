import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import type { AlunoDetalhe, AlunoRequest, Receita, RegistroPeso } from '../src/api/tipos';
import { sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { conteudoDoPlano } from './editor-inspetor.dados';

/**
 * Meta de peso em kg (campo na ficha, linha "Meta: 70,5 kg · faltam 10,0 kg" no cartão Peso da equipe e do aluno) e descrição
 * dos modelos de treino e de dieta no editor. Só dados fictícios. Capturas só com `E2E_CAPTURAS=<pasta>`.
 */
const capturar = async (page: Page, nome: string) => {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: path.join(process.env.E2E_CAPTURAS, `${nome}.png`) });
};
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const usarTema = (page: Page, id: string, tema: string) =>
  page.addInitScript(([i, t]) => localStorage.setItem(`treinos:${i}:preferencias`, JSON.stringify({ tema: t })), [id, tema] as const);

const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, ativo: true, temAcesso: true, conviteExpiraEm: null,
  versao: 1, diasAtualizacao: null, anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const pesos = (metaDoPesoKg: number | null): RegistroPeso[] => [
  { id: 'p2', data: '2026-10-26', pesoKg: 80.5, variacao: -0.7, observacao: null, metaDoPeso: 'REDUZIR', metaDoPesoKg },
  { id: 'p1', data: '2026-10-19', pesoKg: 81.2, variacao: null, observacao: null, metaDoPeso: 'REDUZIR', metaDoPesoKg },
];

for (const [largura, tema] of [[390, 'CLARO'], [390, 'ESCURO'], [1280, 'CLARO'], [1280, 'ESCURO']] as const) {
  const sufixo = `${largura}-${tema.toLowerCase()}`;

  test(`ficha: meta em kg grava, aparece no cartão Peso, apaga e mostra o erro da API no campo (${sufixo})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await page.clock.setFixedTime(new Date('2026-12-20T12:00:00-03:00'));
    await usarTema(page, TREINADOR.id, tema);
    let meta: number | null = null;
    let recusar = false;
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /alunos/${ALUNO_ID}`]: (_p, route) => json(route, { ...FICHA, metaDoPesoKg: meta }),
      [`GET /alunos/${ALUNO_ID}/pesos`]: (_p, route) => json(route, pesos(meta)),
      [`PUT /alunos/${ALUNO_ID}`]: (p, route) => {
        if (recusar) {
          const e = erroApi(422, 'Confira os dados do aluno.', 'ALUNO_INVALIDO', [{ field: 'metaDoPesoKg', message: 'A meta precisa ser maior que 0 e menor que 500 kg.' }]);
          return json(route, e.corpo, e.status);
        }
        const enviada = (p.corpo as AlunoRequest).metaDoPesoKg;
        if (enviada != null) meta = enviada === '' ? null : Number(enviada);
        return json(route, { ...FICHA, versao: 2, metaDoPesoKg: meta });
      },
    });
    const campo = page.getByLabel('Meta em kg (opcional)', { exact: true });
    const editar = () => page.getByRole('button', { name: 'Editar dados', exact: true }).click();
    const salvar = () => page.getByRole('button', { name: 'Salvar', exact: true }).click();
    const aba = (nome: string) => page.getByRole('tab', { name: nome, exact: true }).click();
    const linha = page.getByText(/^Meta: /);

    // O cartão Peso já foi lido sem meta: depois de salvar ele não pode mostrar o guardado.
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
    await expect(page.getByText('Cores pela meta: reduzir o peso', { exact: true })).toBeVisible();
    await expect(linha).toHaveCount(0);
    await aba('Ficha do aluno');
    await editar();
    await campo.fill('70.5');
    await expect(campo).toHaveValue('70,5');
    await campo.scrollIntoViewIfNeeded();
    await capturar(page, `ficha-campo-${sufixo}`);
    await salvar();
    await expect(page.getByLabel('Meta em kg: 70,5 kg', { exact: true })).toBeVisible();
    await aba('Evolução');
    await expect(linha).toHaveText('Meta: 70,5 kg · faltam 10,0 kg');
    await linha.scrollIntoViewIfNeeded();
    expect(await semRolagemLateral(page)).toBe(true);
    await capturar(page, `ficha-peso-${sufixo}`);

    // Erro da API no campo, sem perder o que foi digitado.
    await aba('Ficha do aluno');
    await editar();
    await expect(campo).toHaveValue('70,5');
    recusar = true;
    await campo.fill('0');
    await salvar();
    await expect(page.getByText('A meta precisa ser maior que 0 e menor que 500 kg.', { exact: true })).toBeVisible();
    await expect(campo).toHaveValue('0');
    // No celular o campo fica longe do Salvar: o aviso vai também ao lado do botão.
    await expect(page.getByText('Corrija os campos marcados.', { exact: true })).toBeInViewport();
    await capturar(page, `ficha-erro-salvar-${sufixo}`);
    await campo.scrollIntoViewIfNeeded();
    await capturar(page, `ficha-erro-${sufixo}`);

    // Vazio apaga, e a linha some do cartão.
    recusar = false;
    await campo.fill('');
    await salvar();
    await expect(page.getByLabel(/^Meta em kg: 70,5/)).toHaveCount(0);
    await aba('Evolução');
    await expect(page.getByText('Cores pela meta: reduzir o peso', { exact: true })).toBeVisible();
    await expect(linha).toHaveCount(0);
    expect(pedidos.filter((p) => p.metodo === 'PUT').map((p) => (p.corpo as AlunoRequest).metaDoPesoKg)).toEqual(['70.5', '0', '']);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Histórico do aluno: a meta em kg aparece só para ler; sem registro, o cartão fica vazio (${sufixo})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await usarTema(page, ALUNO.id, tema);
    let registros = pesos(70.5);
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/pesos': (_p, route) => json(route, registros),
      'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
      'GET /aluno/avaliacoes-fisicas': { corpo: [] },
    });
    await page.goto('/aluno/historico?aba=corpo');
    await expect(page.getByText('Meta: 70,5 kg · faltam 10,0 kg', { exact: true })).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await capturar(page, `aluno-peso-${sufixo}`);
    registros = [];
    await page.reload();
    await expect(page.getByText('Nenhum registro de peso.', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Meta: /)).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  for (const tipo of ['PLANO_TREINO', 'PLANO_DIETA'] as const) {
    test(`modelo ${tipo}: a descrição se edita pelo lápis, conta como não salva e só vai quando muda (${sufixo})`, async ({ page }) => {
      const id = 'm0000000-0000-4000-8000-0000000000d1';
      await page.setViewportSize({ width: largura, height: 900 });
      await usarTema(page, TREINADOR.id, tema);
      const antiga = 'x'.repeat(380);
      let modelo: Receita = { id, tipo, origem: 'CONSULTORIA', nome: 'Modelo fictício', descricao: antiga, pastaId: null, ordem: 1, versao: 1, conteudo: tipo === 'PLANO_TREINO' ? conteudoDoPlano(false) : { refeicoes: [] } };
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'ALUNO_LER', 'TREINO_ALTERAR', 'DIETA_ALTERAR'] })),
        'GET /inscricoes': { corpo: { itens: [], total: 0 } },
        'GET /exercicios': { corpo: [] },
        'GET /alimentos': { corpo: [] },
        'GET /receitas': { corpo: [] },
        'GET /alunos': { corpo: { itens: [], total: 0 } },
        [`GET /receitas/${id}`]: (_p, route) => json(route, modelo),
        [`PUT /receitas/${id}/conteudo`]: (p, route) => { modelo = { ...modelo, ...(p.corpo as Receita), versao: modelo.versao + 1 }; return json(route, modelo); },
      });
      const lapis = page.getByRole('button', { name: 'Editar nome e descrição', exact: true });
      const salvar = page.getByRole('button', { name: 'Salvar modelo', exact: true });
      const descricao = page.getByRole('textbox', { name: 'Descrição (opcional)', exact: true });
      const envios = () => pedidos.filter((p) => p.metodo === 'PUT').map((p) => p.corpo as Partial<Receita>);

      await page.goto(`/treinador/planejamento/modelo/${id}/editar`);
      await lapis.click();
      await expect(descricao).toHaveValue(antiga);

      // Só o nome mudou: a descrição antiga, acima do limite, não vai (a API a recusaria).
      await page.getByRole('textbox', { name: 'Nome do modelo' }).fill('Modelo fictício 2');
      await salvar.click();
      await expect.poll(() => envios().length).toBe(1);
      expect(envios()[0]).not.toHaveProperty('descricao');
      await expect(page.getByTestId('indicador-de-salvamento')).toHaveText(/^Salvo/);

      // Mudou e continua longa: o campo diz o limite.
      await descricao.press('End');
      await descricao.press('Backspace');
      await expect(page.getByText('Use até 300 caracteres.', { exact: true })).toBeVisible();
      await capturar(page, `modelo-${tipo}-longa-${sufixo}`);

      await descricao.fill('Base de força para quem treina quatro dias por semana.');
      await expect(page.getByText('Use até 300 caracteres.', { exact: true })).toHaveCount(0);
      await expect(page.getByTestId('indicador-de-salvamento')).toHaveText('Alterações não salvas');
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `modelo-${tipo}-${sufixo}`);
      await salvar.click();
      await expect.poll(() => envios().length).toBe(2);
      expect(envios()[1].descricao).toBe('Base de força para quem treina quatro dias por semana.');

      // "Aplicar ao aluno" mostra a descrição que acabou de ser salva.
      await page.getByRole('button', { name: 'Concluir', exact: true }).click();
      await expect(descricao).toHaveCount(0);
      await page.getByRole('button', { name: /^Aplicar ao aluno/ }).click();
      await expect(page.getByText(/^Descrição do modelo: Base de força para quem treina/)).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });
  }
}
