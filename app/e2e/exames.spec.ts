import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe } from '../src/api/tipos';
import type { Exame, ExameEntrada, ExamesDoAluno, SerieDoMarcador } from '../src/api/exames';
import { dietaFalsa, fixarHoje, MEUS_DADOS_VAZIOS, sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Exames de sangue (V169, `docs/planos/exames-de-sangue-21-12.md`): a aba Exames da ficha (equipe) e Conta › Meus exames (aluno)
 * em 390 e 1280 px. Lista com os valores como o laudo traz, "Fora da faixa no laudo" só onde o laudo marca, o app nunca escreve
 * "alto", "baixo" ou "normal", cadastro manual, conferência (só a equipe) e a aba escondida de quem não tem `EXAME_LER`.
 * Relógio fixo em 19/10/2026 (Brasília). API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = 'a0000000-0000-4000-8000-000000000002';
const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

const ENVIADO: Exame = {
  id: 'e-1', dataColeta: '2026-09-10', laboratorio: 'Laboratório Fictício', origem: 'ALUNO', situacao: 'ENVIADO_PELO_ALUNO', conferidoEm: null,
  temArquivo: true, arquivoTipo: 'PDF', criadoEm: '2026-09-11T10:00:00Z',
  marcadores: [
    { id: 'm-1', nome: 'Glicose', valor: '92', valorNumerico: 92, unidade: 'mg/dL', faixaDoLaudo: '70 a 99', foraDaFaixaNoLaudo: false },
    { id: 'm-2', nome: 'Colesterol total', valor: '215', valorNumerico: 215, unidade: 'mg/dL', faixaDoLaudo: 'até 190', foraDaFaixaNoLaudo: true },
  ],
};
const ANTIGO: Exame = {
  ...ENVIADO, id: 'e-0', dataColeta: '2026-03-05', situacao: 'CONFERIDO', origem: 'TREINADOR', conferidoEm: '2026-03-06T10:00:00Z', temArquivo: false, arquivoTipo: null,
  marcadores: [{ id: 'm-0', nome: 'Glicose', valor: '88', valorNumerico: 88, unidade: 'mg/dL', faixaDoLaudo: null, foraDaFaixaNoLaudo: false }],
};
const SERIES: SerieDoMarcador[] = [
  { chave: 'glicose', nome: 'Glicose', pontos: [
    { exameId: 'e-0', dataColeta: '2026-03-05', valor: '88', valorNumerico: 88, unidade: 'mg/dL', faixaDoLaudo: null, foraDaFaixaNoLaudo: false },
    { exameId: 'e-1', dataColeta: '2026-09-10', valor: '92', valorNumerico: 92, unidade: 'mg/dL', faixaDoLaudo: '70 a 99', foraDaFaixaNoLaudo: false },
  ] },
];
const VALORES_DO_ENVIADO = 'Valores do exame de 10/09/2026 · Laboratório Fictício';
const LISTA: ExamesDoAluno = { arquivoHabilitado: true, leituraPorIa: false, exames: [ENVIADO, ANTIGO] };

function rotasDeExames(base: string, enviados: ExameEntrada[], conferidos: string[]): RespostasApi {
  return {
    [`GET ${base}`]: { corpo: LISTA },
    [`GET ${base}/marcadores`]: { corpo: SERIES },
    [`POST ${base}`]: (p, route) => {
      enviados.push(p.corpo as ExameEntrada);
      return json(route, { ...ENVIADO, id: 'e-novo', marcadores: [] }, 201);
    },
    [`POST ${base}/e-1/conferir`]: (_p, route) => { conferidos.push('e-1'); return json(route, { ...ENVIADO, situacao: 'CONFERIDO' }); },
  };
}

async function abrirFicha(page: Page, largura: number, permissoes: string[]) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const enviados: ExameEntrada[] = [];
  const conferidos: string[] = [];
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    [`GET /alunos/${ID}/anamneses`]: { corpo: [] },
    ...rotasDeExames(`/alunos/${ID}/exames`, enviados, conferidos),
  });
  await page.goto(`/treinador/alunos/${ID}?aba=exames`);
  return { enviados, conferidos };
}

async function abrirAluno(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const enviados: ExameEntrada[] = [];
  await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO)),
    'GET /aluno/dieta': { corpo: dietaFalsa(4, 3) },
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/meus-dados': { corpo: { ...MEUS_DADOS_VAZIOS, nome: 'Aluno Teste', emailDeAcesso: ALUNO.email, versao: 1 } },
    'GET /aluno/indicacao': { corpo: { link: null } },
    ...rotasDeExames('/aluno/exames', enviados, []),
  });
  await page.goto('/aluno/exames');
  return { enviados };
}

const COM_EXAMES = [...PERMISSOES_TREINADOR, 'ALUNO_SENSIVEL_LER', 'EXAME_LER', 'EXAME_ALTERAR'];

for (const largura of [390, 1280]) {
  test.describe(`largura ${largura}`, () => {
    test('equipe: a aba lista os valores como o laudo traz e nunca interpreta', async ({ page }) => {
      await abrirFicha(page, largura, COM_EXAMES);
      await expect(page.getByRole('heading', { name: 'Exames de sangue' })).toBeVisible();
      await expect(page.getByText('10/09/2026 · Laboratório Fictício')).toBeVisible();
      // O histórico por marcador repete valor e faixa: cada conferência diz em qual das duas listas olha.
      const valores = page.getByLabel(VALORES_DO_ENVIADO);
      await expect(valores.getByText('92 mg/dL')).toBeVisible();
      await expect(valores.getByText('Faixa do laudo: 70 a 99')).toBeVisible();
      await expect(page.getByLabel('Datas de Glicose').getByText('92 mg/dL')).toBeVisible();
      // O laudo marcou só o colesterol: o aviso aparece uma vez na lista (e uma na lista do histórico, que traz o mesmo valor do laudo).
      await expect(page.getByText('Fora da faixa no laudo').first()).toBeVisible();
      await expect(page.getByText('Enviado pelo aluno')).toBeVisible();
      await expect(page.getByText('Conferido', { exact: true })).toBeVisible();
      // Antes de ler o texto da tela: o histórico (outra consulta) também não pode interpretar.
      await expect(page.getByRole('heading', { name: 'Histórico por marcador' })).toBeVisible();
      const texto = (await page.locator('body').innerText()).toLowerCase();
      for (const proibida of [' alto', ' baixo', ' normal', 'elevado']) expect(texto).not.toContain(proibida);
    });

    test('equipe: novo exame digitado vai à API com os valores como estão e fecha a folha', async ({ page }) => {
      const { enviados } = await abrirFicha(page, largura, COM_EXAMES);
      await page.getByRole('button', { name: 'Novo exame' }).click();
      const folha = page.getByRole('dialog', { name: 'Novo exame' });
      await expect(folha.getByRole('textbox', { name: 'Data da coleta' })).toHaveValue('19/10/2026');
      await folha.getByRole('button', { name: 'Adicionar marcador' }).click();
      await folha.getByRole('textbox', { name: 'Nome do marcador 1' }).fill('Ferritina');
      await folha.getByRole('textbox', { name: 'Valor do marcador 1' }).fill('101,5');
      await folha.getByRole('textbox', { name: 'Unidade do marcador 1' }).fill('ng/mL');
      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha).toBeHidden();
      expect(enviados).toEqual([{
        dataColeta: '2026-10-19', laboratorio: null,
        marcadores: [{ nome: 'Ferritina', valor: '101,5', unidade: 'ng/mL', faixaDoLaudo: null, foraDaFaixaNoLaudo: false }],
      }]);
    });

    test('equipe: o PDF do laudo vai até 10 MB; um byte a mais é recusado antes de enviar', async ({ page }) => {
      await abrirFicha(page, largura, COM_EXAMES);
      await page.getByRole('button', { name: 'Novo exame' }).click();
      const folha = page.getByRole('dialog', { name: 'Novo exame' });
      await expect(folha.getByText('PDF ou foto do laudo, até 10 MB.')).toBeVisible();
      const pdfDe = (bytes: number) => {
        const buffer = Buffer.alloc(bytes);
        buffer.write('%PDF-1.7 laudo ficticio');
        return { name: 'laudo.pdf', mimeType: 'application/pdf', buffer };
      };
      const escolher = async (arquivo: ReturnType<typeof pdfDe>) => {
        const seletor = page.waitForEvent('filechooser');
        await folha.getByRole('button', { name: 'Anexar PDF' }).click();
        await (await seletor).setFiles(arquivo);
      };
      await escolher(pdfDe(10 * 1024 * 1024 + 1));
      await expect(folha.getByText('O arquivo passa de 10 MB. Envie um PDF menor ou uma foto do laudo.')).toBeVisible();
      await escolher(pdfDe(10 * 1024 * 1024));
      await expect(folha.getByText('PDF escolhido: será enviado ao salvar.')).toBeVisible();
      await expect(folha.getByText('O arquivo passa de 10 MB.', { exact: false })).toHaveCount(0);
    });

    test('equipe: marcador sem valor trava o Salvar', async ({ page }) => {
      await abrirFicha(page, largura, COM_EXAMES);
      await page.getByRole('button', { name: 'Novo exame' }).click();
      const folha = page.getByRole('dialog', { name: 'Novo exame' });
      await folha.getByRole('button', { name: 'Adicionar marcador' }).click();
      await folha.getByRole('textbox', { name: 'Nome do marcador 1' }).fill('Ferritina');
      await expect(folha.getByRole('button', { name: 'Salvar', exact: true })).toBeDisabled();
      await expect(folha.getByText('Informe o valor como está no laudo.')).toBeVisible();
    });

    test('equipe: conferir pede confirmação e chama a API', async ({ page }) => {
      const { conferidos } = await abrirFicha(page, largura, COM_EXAMES);
      await page.getByRole('button', { name: /Marcar o exame de 10\/09\/2026/ }).click();
      const painel = page.getByRole('alertdialog', { name: 'Marcar este exame como conferido?' });
      await expect(painel).toBeVisible();
      await painel.getByRole('button', { name: 'Conferir' }).click();
      await expect.poll(() => conferidos).toEqual(['e-1']);
    });

    test('equipe sem a permissão de exames não vê a aba', async ({ page }) => {
      await abrirFicha(page, largura, [...PERMISSOES_TREINADOR, 'ALUNO_SENSIVEL_LER']);
      await expect(page.getByRole('tab', { name: 'Exames' })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Exames de sangue' })).toHaveCount(0);
    });

    test('equipe só com leitura vê a lista sem os botões de alterar', async ({ page }) => {
      await abrirFicha(page, largura, [...PERMISSOES_TREINADOR, 'ALUNO_SENSIVEL_LER', 'EXAME_LER']);
      await expect(page.getByLabel(VALORES_DO_ENVIADO).getByText('92 mg/dL')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Novo exame' })).toHaveCount(0);
    });

    test('aluno: Meus exames mostra os próprios exames, edita só o que ainda não foi conferido e não confere', async ({ page }) => {
      await abrirAluno(page, largura);
      await expect(page.getByRole('heading', { level: 1, name: 'Meus exames' })).toBeVisible();
      await expect(page.getByLabel(VALORES_DO_ENVIADO).getByText('92 mg/dL')).toBeVisible();
      // O exame conferido não tem Editar nem Apagar para o aluno; o enviado tem os dois, e ninguém do lado do aluno confere.
      await expect(page.getByRole('button', { name: /^Editar o exame/ })).toHaveCount(1);
      await expect(page.getByRole('button', { name: /^Apagar o exame/ })).toHaveCount(1);
      await expect(page.getByRole('button', { name: /^Marcar o exame/ })).toHaveCount(0);
    });

    test('aluno: o exame novo vai para a API do aluno', async ({ page }) => {
      const { enviados } = await abrirAluno(page, largura);
      await page.getByRole('button', { name: 'Novo exame' }).click();
      const folha = page.getByRole('dialog', { name: 'Novo exame' });
      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha).toBeHidden();
      expect(enviados).toHaveLength(1);
      expect(enviados[0].dataColeta).toBe('2026-10-19');
    });
  });
}
