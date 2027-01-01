import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, Atualizacao, ItemDeAtualizacao, OcorrenciaDaPasta, PastaResumo, PlanoResumo } from '../src/api/tipos';
import { ALUNO, erroApi, json, MARCA, PERMISSOES_TREINADOR, rotasDaPasta, sessao, simularApi, TREINADOR, type PlanoDaPastaFalsa, type RespostasApi } from './api-falsa';
import { historicoAssentado } from './historico';
import { caixaParada } from './layoutEstavel';

/**
 * Folha da pasta (pedido de 27/11, sobre o bloco F de `docs/planos/atualizacao-pasta-e-questionarios.md`): o título é a
 * pasta pelo período ("Pasta de 16/11 a 30/11"), nunca o nome técnico; uma linha de situação com um selo só ("Vigente" ou
 * "Vencida há N dias") e o período com a duração; à direita "Finalizar pasta", ⓘ e ⋯. Abas Treino · Dieta · Mobilidade
 * com a contagem e o "+ Novo …" da aba no cabeçalho de "Planos desta pasta" (08/12: fora da linha das abas); cada plano com o selo logo depois do nome. A publicação mora no rodapé
 * fixo, numa barra de uma linha e altura fixa (11/12, tarde): "● N alterações" (abre a lista com o nome que o aluno vai ver)
 * ou "● Tudo publicado" com o botão desabilitado, "Avisar o aluno" (rótulo fixo, o sentido na dica) e o botão dividido
 * "Publicar alterações (N) | ▾": o ▾ tem "Publicar agora" e "Agendar…" (popover com "Liberar em"); com a data, o selo
 * "Libera em dd/mm" com ✕ entra à esquerda do botão, que vira "Agendar publicação (N)". Estreito, o selo e o botão descem
 * para a linha 2 na largura toda. A linha do plano tem nome, selo e botões no mesmo centro vertical. As
 * capturas (390 e 1280, claro e escuro: vigente com 1 rascunho e rodapé, vencida, tudo publicado, e o cartão "Atualizações" com as
 * datas abertas, a lista do "Trocar questionário" e o formulário de adicionar, passo 3 de `docs/planos/atualizacoes-recorrentes-11-12.md`) saem do último bloco, na pasta
 * `E2E_CAPTURAS`. Só dados fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const PASTA_ID = 'f0000000-0000-4000-8000-000000000017';
const captura = (nome: string) => (process.env.E2E_CAPTURAS ? `${process.env.E2E_CAPTURAS}/${nome}` : test.info().outputPath(nome));

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 15, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
/** Vigente em 27/11 (o relógio fixo), com o título técnico da importação: a Folha nunca o mostra no título. */
const ITEM_FIM_ID = 'f0000000-0000-4000-8000-000000000018';
const PASTA: PastaResumo = { id: PASTA_ID, alunoId: ALUNO_ID, titulo: 'Importada da planilha (rascunho)', inicio: '2026-11-16', fim: '2026-11-30', concluidaEm: null, liberarEm: '2026-12-01',
  atualizacoes: [{ id: ITEM_FIM_ID, tipo: 'FIM', semanas: null, data: null, questionarioId: null }] };
/** O período acabou em 11/11 e ela não foi finalizada: "Vencida há 16 dias" em 27/11. */
const VENCIDA: PastaResumo = { ...PASTA, inicio: '2026-11-01', fim: '2026-11-11', liberarEm: null };
const TITULO = 'Pasta de 16/11 a 30/11';
const DA_PASTA = 'da pasta de 16/11 a 30/11';
const ATUALIZACAO: Atualizacao = {
  id: 'e0000000-0000-4000-8000-000000000005', pastaId: PASTA_ID, alunoId: ALUNO_ID, nomeAluno: ALUNO.nome, dataAtualizacao: '2026-11-26',
  fase: 'ENVIADA', diasParaData: -1, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null,
  questionarioVersaoNumero: 1, questionarioVersaoId: 'q0000000-0000-4000-8000-000000000001', questionarioNome: 'Padrão',
  modelo: null, respostas: null, enviadaEm: '2026-11-26T12:00:00Z', feedback: null, versao: 1, resumo: null,
};
/** Atualização ainda sem envio ("Aguardando envio") e dois questionários publicados, fictícios. */
const ABERTA: Atualizacao = { ...ATUALIZACAO, dataAtualizacao: '2026-11-30', fase: 'ABERTA', diasParaData: 3, enviadaEm: null };
/** A data da atualização no cartão "Atualizações" (`GET /pastas/{id}/atualizacoes`), do item "No fim do período". */
const ocorrenciaDe = (a: Atualizacao, itemId = ITEM_FIM_ID, sequencia = 0): OcorrenciaDaPasta => ({
  id: a.id ?? '', itemId, sequencia, data: a.dataAtualizacao ?? '', fase: a.fase, diasParaData: a.diasParaData, diasDeAtraso: a.diasDeAtraso, atrasoAte: a.atrasoAte,
});
const FIM = 'atualização do fim do período';
const OPCOES_DE_QUESTIONARIO = [
  { id: 'q0000000-0000-4000-8000-000000000001', nome: 'Padrão', padrao: true },
  { id: 'q0000000-0000-4000-8000-000000000002', nome: 'Check-in quinzenal', padrao: false },
];
const BASE: Omit<PlanoResumo, 'id' | 'titulo'> = {
  alunoId: ALUNO_ID, pastaId: PASTA_ID, inicio: PASTA.inicio, fim: PASTA.fim, ativo: false, versaoPublicada: 0,
  publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
};
const TREINO: PlanoResumo = { ...BASE, id: 'b0000000-0000-4000-8000-000000000001', titulo: 'Treino do Plano 17', ativo: true, versaoPublicada: 2, publicadoEm: '2026-11-16T12:00:00Z', versao: 4 };
const RASCUNHO: PlanoResumo = { ...BASE, id: 'd0000000-0000-4000-8000-000000000001', titulo: 'Importada da planilha (rascunho)' };
const DIETA: PlanoResumo = { ...BASE, id: 'd0000000-0000-4000-8000-000000000002', titulo: 'Dieta do Plano 17', ativo: true, versaoPublicada: 1, publicadoEm: '2026-11-16T12:00:00Z', versao: 3 };
const MOBILIDADE: PlanoResumo = { ...BASE, id: 'c0000000-0000-4000-8000-000000000001', titulo: 'Mobilidade do Plano 17', versaoPublicada: 1, publicadoEm: '2026-11-26T12:00:00Z', liberarEm: '2026-12-05', versao: 2 };
/** Capturas: treino em uso, um rascunho de dieta (o do rodapé) e a mobilidade agendada. */
const COM_RASCUNHO: PlanoDaPastaFalsa[] = [{ tipo: 'treino', plano: TREINO }, { tipo: 'dieta', plano: RASCUNHO }, { tipo: 'mobilidade', plano: MOBILIDADE }];
/** Capturas: tudo publicado, sem rodapé. */
const SEM_ALTERACOES: PlanoDaPastaFalsa[] = [{ tipo: 'treino', plano: TREINO }, { tipo: 'dieta', plano: DIETA }];
const PERMISSOES = [...PERMISSOES_TREINADOR, 'PASTA_ALTERAR', 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR', 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER'];

async function abrir(page: Page, opcoes: { tema?: 'CLARO' | 'ESCURO'; pasta?: PastaResumo; planos: PlanoDaPastaFalsa[]; enviada?: boolean; permissoes?: string[]; extras?: RespostasApi }) {
  const permissoes = opcoes.permissoes ?? PERMISSOES;
  const pasta = opcoes.pasta ?? PASTA;
  await page.clock.setFixedTime(new Date('2026-11-27T12:00:00-03:00'));
  if (opcoes.tema) await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, opcoes.tema] as const);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 1 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alunos': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    'GET /questionarios/opcoes': { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [pasta] },
    [`GET /alunos/${ALUNO_ID}/pastas/vigente`]: { corpo: { pasta } },
    [`GET /alunos/${ALUNO_ID}/atualizacao`]: opcoes.enviada === false ? erroApi(404, 'Sem atualização.', 'NAO_ENCONTRADO') : { corpo: ATUALIZACAO },
    [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: opcoes.enviada === false ? [] : [ATUALIZACAO] },
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    [`GET /pastas/${PASTA_ID}/atualizacoes`]: { corpo: [ocorrenciaDe(opcoes.enviada === false ? ABERTA : ATUALIZACAO)] },
    ...rotasDaPasta({ alunoId: ALUNO_ID, pastaId: PASTA_ID, planos: opcoes.planos.map((p) => ({ ...p, plano: { ...p.plano } })), permissoes }),
    ...opcoes.extras,
  });
}

const fundo = (botao: Locator) => botao.evaluate((el) => getComputedStyle(el).backgroundColor);
const caixa = async (l: Locator) => { const c = await caixaParada(l); expect(c).not.toBeNull(); return c!; };
const centro = async (l: Locator) => { const c = await caixa(l); return c.y + c.height / 2; };
/** O rodapé da `Folha` (marca `data-rodape-da-folha`). */
const rodapeDa = (folha: Locator) => folha.locator('[data-rodape-da-folha="sim"]');
/** O ▾ do botão dividido, o menu e o popover (fora do DOM da Folha: são `Modal`s próprios). */
const setaDe = (folha: Locator) => folha.getByRole('button', { name: 'Mais opções de publicação' });
/** O selo da data escolhida ("Libera em 15/12" no PC; só "15/12" na barra estreita). */
const seloDe = (folha: Locator) => rodapeDa(folha).getByTestId('selo-da-data');
const popoverDe = (page: Page) => page.getByRole('dialog', { name: 'Agendar publicação' });
/** "Agendar…" pelo menu, a data no popover e "Agendar publicação (N)" do popover: a data fica no selo da barra. */
async function agendarPeloMenu(page: Page, folha: Locator, data: string, n: number) {
  await setaDe(folha).click();
  await page.getByRole('menuitem', { name: 'Agendar…' }).click();
  const popover = popoverDe(page);
  await popover.getByRole('textbox', { name: 'Liberar em' }).fill(data);
  await popover.getByRole('button', { name: `Agendar publicação (${n}) ${DA_PASTA}` }).click();
  await expect(popover).toHaveCount(0);
}

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 }); });

    test('cabeçalho: o título é a pasta, um selo só e o período com a duração', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, { enviada: false, planos: [{ tipo: 'treino', plano: TREINO }] });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await expect(folha).toBeVisible();
      await expect(folha.getByText('Importada da planilha (rascunho)')).toHaveCount(0);
      await expect(folha.getByText('Vigente', { exact: true })).toBeVisible();
      await expect(folha.getByText(/^Vencida/)).toHaveCount(0);
      await expect(folha.getByText('16/11 a 30/11 · 15 dias', { exact: true })).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Finalizar pasta' })).toBeVisible();
      // O ⓘ ao lado do "Finalizar pasta" virou o popover "Como fechar o período" (15/12).
      await expect(folha.getByRole('button', { name: 'Como fechar o período' })).toBeVisible();
      await expect(folha.getByRole('button', { name: `Mais ações ${DA_PASTA}` })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('pasta vencida: "Vencida há 16 dias", sem o "Vigente"', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, { enviada: false, pasta: VENCIDA, planos: [{ tipo: 'treino', plano: TREINO }] });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: 'Pasta de 01/11 a 11/11' });
      await expect(folha.getByText('Vencida há 16 dias', { exact: true })).toBeVisible();
      await expect(folha.getByText('Vigente', { exact: true })).toHaveCount(0);
      await expect(folha.getByText('01/11 a 11/11 · 11 dias', { exact: true })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('caminho feliz: o rodapé conta, lista com o nome que o aluno vê, publica e some', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, { enviada: false, planos: [{ tipo: 'treino', plano: { ...TREINO, rascunhoAlteradoDepoisDePublicar: true } }, { tipo: 'dieta', plano: RASCUNHO }] });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      const publicar = folha.getByRole('button', { name: `Publicar alterações (2) ${DA_PASTA}` });
      await expect(publicar).toBeEnabled();
      expect(await fundo(publicar)).not.toBe(await fundo(folha.getByRole('button', { name: 'Finalizar pasta' })));
      // O botão dividido e "Avisar o aluno" no rodapé; o padrão é agora (sem selo de data) e avisando. O contador mostra "2 alterações".
      await expect(setaDe(folha)).toBeVisible();
      await expect(seloDe(folha)).toHaveCount(0);
      await expect(rodapeDa(folha).getByText('2 alterações', { exact: true })).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Como a publicação funciona' })).toHaveCount(0);
      await expect(folha.getByRole('button', { name: 'Sobre o aviso ao aluno' })).toHaveCount(0);
      await expect(folha.getByRole('switch', { name: 'Avisar o aluno' })).toBeChecked();
      // A lista do que vai sair: o rascunho técnico já com o nome que o aluno vai ver.
      await folha.getByRole('button', { name: '2 alterações para publicar: ver a lista' }).click();
      const lista = page.getByRole('dialog', { name: '2 alterações para publicar' });
      await expect(lista.getByText(`Dieta de ${ALUNO.nome}`, { exact: true })).toBeVisible();
      // A ajuda que era o ⓘ do contador mora na lista (11/12); o rodapé não tem mais ⓘ.
      await expect(lista.getByText(/Se algum plano tiver erro, nada é publicado\./)).toBeVisible();
      await expect(lista.getByText('Hoje na lista: Importada da planilha (rascunho)')).toBeVisible();
      await expect(lista.getByText('Treino do Plano 17', { exact: true })).toBeVisible();
      await lista.getByRole('button', { name: 'Fechar', exact: true }).click();
      // Abas com a contagem; o "+ Novo" no cabeçalho do cartão, com o rótulo da aba, acima da linha das abas e com folga
      // (08/12: na linha das abas ele encostava na divisória).
      await expect(folha.getByRole('tab', { name: 'Treino (1)' })).toHaveAttribute('aria-selected', 'true');
      const novoTreino = folha.getByRole('button', { name: 'Novo treino', exact: true });
      await expect(novoTreino).toBeVisible();
      const [novo, abas] = [await caixaParada(novoTreino), await caixaParada(folha.getByRole('tablist'))];
      expect(novo!.y + novo!.height + 8).toBeLessThanOrEqual(abas!.y);
      expect(novo!.height).toBeGreaterThanOrEqual(44);
      await folha.getByRole('tab', { name: 'Dieta (1)' }).click();
      await expect(folha.getByRole('button', { name: 'Nova dieta', exact: true })).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Novo treino', exact: true })).toHaveCount(0);
      await expect(folha.getByRole('tabpanel', { name: 'Dieta (1)' }).getByText('Rascunho', { exact: true })).toBeVisible();
      await folha.getByRole('tab', { name: 'Treino (1)' }).click();
      await expect(folha.getByRole('tabpanel', { name: 'Treino (1)' }).getByText('Alterações não publicadas', { exact: true })).toBeVisible();
      await publicar.click();
      await expect(page.getByText(/^Treino e dieta publicad/)).toBeVisible();
      // Sem nada a publicar (11/12): "Tudo publicado", o botão desabilitado e sem as opções da liberação.
      await expect(folha.getByText('Tudo publicado', { exact: true })).toBeVisible();
      await expect(folha.getByRole('button', { name: `Publicar alterações ${DA_PASTA}` })).toBeDisabled();
      await expect(setaDe(folha)).toHaveCount(0);
      expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/publicar'))).toHaveLength(1);
      expect(errosDaPagina).toEqual([]);
    });

    test('agendar pelo menu: popover com "Liberar em", as mensagens de hoje e Esc ou fora fecham sem agendar', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, { enviada: false, planos: [{ tipo: 'treino', plano: TREINO }, { tipo: 'dieta', plano: RASCUNHO }] });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await expect(folha.getByRole('button', { name: `Publicar alterações (1) ${DA_PASTA}` })).toBeVisible();
      await expect(folha.getByRole('textbox', { name: 'Liberar em' })).toHaveCount(0);
      // O menu do ▾: "Publicar agora" e "Agendar…".
      await setaDe(folha).click();
      await expect(page.getByRole('menuitem')).toHaveText([/^Publicar agora/, /^Agendar…/]);
      await page.getByRole('menuitem', { name: 'Agendar…' }).click();
      const popover = popoverDe(page);
      const campo = popover.getByRole('textbox', { name: 'Liberar em' });
      await expect(campo).toBeFocused();
      await expect(popover.getByText('A partir de amanhã (28/11/2026) até 31/12/2031. Até lá, o aluno continua com o que já via.')).toBeVisible();
      // Vazio e fora da faixa: as mensagens de hoje, sem fechar e sem publicar.
      const confirmar = popover.getByRole('button', { name: `Agendar publicação (1) ${DA_PASTA}` });
      await confirmar.click();
      await expect(popover.getByText('Informe o dia em que o aluno passa a ver o plano.')).toBeVisible();
      await campo.fill('27/11/2026');
      await expect(popover.getByText('Escolha um dia a partir de amanhã (28/11/2026) até 31/12/2031.')).toBeVisible();
      await confirmar.click();
      await expect(popover).toBeVisible();
      // Esc fecha sem agendar (a Folha continua aberta) e o foco volta ao ▾; tocar fora também.
      await page.keyboard.press('Escape');
      await expect(popover).toHaveCount(0);
      await expect(folha).toBeVisible();
      await expect(setaDe(folha)).toBeFocused();
      await expect(seloDe(folha)).toHaveCount(0);
      await setaDe(folha).click();
      await page.getByRole('menuitem', { name: 'Agendar…' }).click();
      await expect(campo).toHaveValue('');
      await campo.fill('05/12/2026');
      await page.mouse.click(5, 5);
      await expect(popover).toHaveCount(0);
      await expect(seloDe(folha)).toHaveCount(0);
      await expect(folha.getByRole('button', { name: `Publicar alterações (1) ${DA_PASTA}` })).toBeVisible();
      // Data válida: o selo entra, o principal vira "Agendar publicação (1)" e publica com a data.
      await agendarPeloMenu(page, folha, '05/12/2026', 1);
      await expect(seloDe(folha)).toHaveText(largura === 1280 ? 'Libera em 05/12' : '05/12');
      await expect(folha.getByRole('button', { name: `Agendar publicação (1) ${DA_PASTA}` })).toBeFocused();
      expect(pedidos.some((p) => p.caminho.endsWith('/publicar'))).toBe(false);
      await folha.getByRole('button', { name: `Agendar publicação (1) ${DA_PASTA}` }).click();
      await expect(page.getByText(/^Dieta publicada/)).toBeVisible();
      const corpo = pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/publicar'))?.corpo;
      expect(corpo).toMatchObject({ liberarEm: '2026-12-05' });
      expect(corpo).not.toHaveProperty('avisarAluno');
      expect(errosDaPagina).toEqual([]);
    });

    test('selo "Libera em": o ✕ volta para publicar agora e o "Publicar agora" do menu publica sem a data', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, { enviada: false, planos: [{ tipo: 'treino', plano: TREINO }, { tipo: 'dieta', plano: RASCUNHO }] });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await agendarPeloMenu(page, folha, '05/12/2026', 1);
      const selo = seloDe(folha);
      await expect(selo).toHaveText(largura === 1280 ? 'Libera em 05/12' : '05/12');
      // O ✕ tira a data: some o selo, o botão volta a "Publicar alterações (1)" e o foco vai para ele.
      await seloDe(folha).click();
      await expect(selo).toHaveCount(0);
      await expect(folha.getByRole('button', { name: `Publicar alterações (1) ${DA_PASTA}` })).toBeFocused();
      // Reaberto, o "Agendar…" começa vazio; com a data de novo, o "Publicar agora" do menu publica sem ela.
      await agendarPeloMenu(page, folha, '06/12/2026', 1);
      await expect(seloDe(folha)).toContainText('06/12');
      await setaDe(folha).click();
      await page.getByRole('menuitem', { name: 'Publicar agora' }).click();
      await expect(page.getByText(/^Dieta publicada/)).toBeVisible();
      const corpos = pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/publicar')).map((p) => p.corpo);
      expect(corpos).toHaveLength(1);
      expect(corpos[0]).not.toHaveProperty('liberarEm');
      expect(corpos[0]).not.toHaveProperty('avisarAluno');
      expect(errosDaPagina).toEqual([]);
    });

    // "Avisar o aluno" ligado e desligado, publicando agora e agendado: o corpo de sempre (ligado = o campo não vai).
    for (const [agendado, avisar] of [[false, true], [false, false], [true, true], [true, false]] as const) {
      test(`avisar o aluno ${avisar ? 'ligado' : 'desligado'}, ${agendado ? 'agendado' : 'agora'}: o rótulo fica fixo e o corpo é o de sempre`, async ({ page }) => {
        const { pedidos, errosDaPagina } = await abrir(page, { enviada: false, planos: [{ tipo: 'treino', plano: TREINO }, { tipo: 'dieta', plano: RASCUNHO }] });
        await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
        const folha = page.getByRole('dialog', { name: TITULO });
        const aviso = folha.getByRole('switch', { name: 'Avisar o aluno', exact: true });
        await expect(aviso).toBeChecked();
        if (agendado) await agendarPeloMenu(page, folha, '05/12/2026', 1);
        // O rótulo não muda; o sentido está na dica (pedido de 11/12, tarde).
        await expect(folha.getByText('Avisar o aluno', { exact: true })).toBeVisible();
        await expect(folha.getByText(/Avisar o aluno quando liberar/)).toHaveCount(0);
        await expect(aviso).toHaveAccessibleDescription(`${agendado ? 'Avisa quando liberar' : 'Avisa ao publicar'}. O aviso só diz que há um plano novo.`);
        if (!avisar) await aviso.click();
        await expect(aviso).toBeChecked({ checked: avisar });
        await folha.getByRole('button', { name: `${agendado ? 'Agendar publicação' : 'Publicar alterações'} (1) ${DA_PASTA}` }).click();
        await expect(page.getByText(/^Dieta publicada/)).toBeVisible();
        const corpos = pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/publicar')).map((p) => p.corpo as Record<string, unknown>);
        expect(corpos).toHaveLength(1);
        const liberacao = Object.fromEntries(Object.entries(corpos[0]).filter(([k]) => k !== 'versoes' && k !== 'confirmarAvisos'));
        expect(liberacao).toEqual({ ...(agendado ? { liberarEm: '2026-12-05' } : {}), ...(avisar ? {} : { avisarAluno: false }) });
        expect(errosDaPagina).toEqual([]);
      });
    }

    test('avisar o aluno: ligado por padrão (o pedido não leva o campo) e desligado manda avisarAluno false', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, { enviada: false, planos: [{ tipo: 'treino', plano: TREINO }, { tipo: 'dieta', plano: RASCUNHO }] });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      const aviso = folha.getByRole('switch', { name: 'Avisar o aluno', exact: true });
      await expect(aviso).toBeChecked();
      // A explicação que era o ⓘ é a descrição do interruptor, com o sentido do aviso na frente (11/12, tarde: o texto mudou no pedido).
      await expect(aviso).toHaveAccessibleDescription('Avisa ao publicar. O aviso só diz que há um plano novo.');
      await aviso.click();
      await expect(aviso).not.toBeChecked();
      // O rótulo também liga e desliga.
      await folha.getByText('Avisar o aluno', { exact: true }).click();
      await expect(aviso).toBeChecked();
      await aviso.click();
      await folha.getByRole('button', { name: `Publicar alterações (1) ${DA_PASTA}` }).click();
      await expect(page.getByText(/^Dieta publicada/)).toBeVisible();
      const corpos = pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/publicar')).map((p) => p.corpo);
      expect(corpos).toHaveLength(1);
      expect(corpos[0]).toMatchObject({ avisarAluno: false });
      expect(corpos[0]).not.toHaveProperty('liberarEm');
      expect(errosDaPagina).toEqual([]);
    });

    test('erro no plano (422): nada publicado, a lista por plano no corpo e o botão desabilitado com o motivo', async ({ page }) => {
      const planos: PlanoDaPastaFalsa[] = [{ tipo: 'treino', plano: { ...TREINO, rascunhoAlteradoDepoisDePublicar: true } }];
      const { errosDaPagina } = await abrir(page, {
        enviada: false, planos,
        extras: rotasDaPasta({ alunoId: ALUNO_ID, pastaId: PASTA_ID, planos, permissoes: PERMISSOES, erros: [{ field: 'treino.sessoes', message: 'Inclua ao menos uma sessão.' }] }),
      });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      const publicar = folha.getByRole('button', { name: `Publicar alterações (1) ${DA_PASTA}` });
      await publicar.click();
      await expect(folha.getByText('Nada foi publicado', { exact: true })).toBeVisible();
      await expect(folha.getByText('Inclua ao menos uma sessão.')).toBeVisible();
      await expect(publicar).toBeDisabled();
      await expect(folha.getByText('Corrija 1 problema no treino')).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('erro da API ao publicar (500): nada muda e a mensagem aparece na Folha', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, {
        enviada: false, planos: [{ tipo: 'treino', plano: TREINO }, { tipo: 'dieta', plano: RASCUNHO }],
        extras: { [`POST /pastas/${PASTA_ID}/publicar`]: erroApi(500, 'Falha no servidor.') },
      });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await folha.getByRole('button', { name: `Publicar alterações (1) ${DA_PASTA}` }).click();
      await expect(folha.getByText(/Falha no servidor|Não foi possível|Tente de novo/).first()).toBeVisible();
      await folha.getByRole('tab', { name: 'Dieta (1)' }).click();
      await expect(folha.getByRole('tabpanel', { name: 'Dieta (1)' }).getByText('Rascunho', { exact: true })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('atualização enviada: selo "Para revisar" (o da tela de Atualizações), "Revisar atualização" é o primário e o Publicar vira secundário', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, { planos: [{ tipo: 'treino', plano: TREINO }, { tipo: 'dieta', plano: RASCUNHO }] });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      const revisar = folha.getByRole('button', { name: 'Revisar atualização' });
      const publicar = folha.getByRole('button', { name: `Publicar alterações (1) ${DA_PASTA}` });
      await expect(publicar).toBeEnabled();
      // O fundo assenta depois de o botão habilitar (no runner mais lento o 1º quadro ainda tinha outro tom): espera ficar igual.
      const finalizar = folha.getByRole('button', { name: 'Finalizar pasta' });
      await expect.poll(async () => (await fundo(publicar)) === (await fundo(finalizar))).toBe(true);
      expect(await fundo(revisar)).not.toBe(await fundo(publicar));
      await expect(folha.getByText('Para revisar', { exact: true })).toBeVisible();
      await expect(folha.getByText('26/11/2026 · 1 data', { exact: true })).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Abrir atualização', exact: true })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('cartão "Atualizações": aguardando envio, enviada e revisada (selo, data com a contagem, questionário e as datas abertas)', async ({ page }) => {
      const REVISADA: Atualizacao = { ...ATUALIZACAO, fase: 'REVISADA', feedback: { texto: 'Boa!', em: '2026-11-27T10:00:00Z', editadoEm: null, naoLido: true } };
      const estados = [
        { atualizacao: ABERTA, selo: 'Aguardando envio', data: '30/11/2026 · em 3 dias', revisar: false },
        { atualizacao: ATUALIZACAO, selo: 'Para revisar', data: '26/11/2026', revisar: true },
        { atualizacao: REVISADA, selo: 'Revisada', data: '26/11/2026', revisar: false },
      ];
      for (const e of estados) {
        const { errosDaPagina } = await abrir(page, {
          planos: SEM_ALTERACOES,
          extras: {
            'GET /questionarios/opcoes': { corpo: OPCOES_DE_QUESTIONARIO },
            [`GET /alunos/${ALUNO_ID}/atualizacao`]: { corpo: e.atualizacao },
            [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: [e.atualizacao] },
            [`GET /pastas/${PASTA_ID}/atualizacoes`]: { corpo: [ocorrenciaDe(e.atualizacao)] },
          },
        });
        await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
        const folha = page.getByRole('dialog', { name: TITULO });
        await expect(folha.getByRole('heading', { name: 'Atualizações', exact: true })).toBeVisible();
        await expect(folha.getByText('No fim do período', { exact: true })).toBeVisible();
        // Selo em pílula nos três estados (o neutro também: sem fundo ele parecia texto solto, 08/12).
        await expect(folha.getByText(e.selo, { exact: true }).first()).toBeVisible();
        expect(await fundo(folha.getByText(e.selo, { exact: true }).first().locator('..'))).not.toBe('rgba(0, 0, 0, 0)');
        await expect(folha.getByText(`${e.data} · 1 data`, { exact: true })).toBeVisible();
        await expect(folha.getByText('Questionário: O mesmo do aluno', { exact: true })).toBeVisible();
        await expect(folha.getByRole('button', { name: `Revisar ${FIM}`, exact: true })).toHaveCount(e.revisar ? 1 : 0);
        const trocar = folha.getByRole('button', { name: new RegExp(`^Trocar questionário da ${FIM}`) });
        await expect(trocar).toBeVisible();
        expect((await caixa(trocar)).height).toBeGreaterThanOrEqual(44);
        await folha.getByRole('button', { name: `Ver as datas da ${FIM}`, exact: true }).click();
        const data = folha.getByRole('link', { name: `Atualização do fim do período, ${e.data}, ${e.selo}. Abrir.` });
        await expect(data).toBeVisible();
        expect(await fundo(data.getByText(e.selo, { exact: true }).locator('..'))).not.toBe('rgba(0, 0, 0, 0)');
        await expect(folha.getByRole('button', { name: `Ocultar as datas da ${FIM}`, exact: true })).toBeVisible();
        expect(errosDaPagina).toEqual([]);
      }
    });

    test('trocar o questionário de uma atualização: escolhe na lista e grava no item (PUT /pastas/{id}/atualizacoes/itens/{itemId})', async ({ page }) => {
      const outro = OPCOES_DE_QUESTIONARIO[1];
      // A Folha relê as pastas depois de gravar: a lista falsa devolve o que o PUT gravou.
      let atual: PastaResumo = PASTA;
      const { pedidos, errosDaPagina } = await abrir(page, {
        planos: SEM_ALTERACOES,
        extras: {
          'GET /questionarios/opcoes': { corpo: OPCOES_DE_QUESTIONARIO },
          [`GET /alunos/${ALUNO_ID}/pastas`]: (_p, route) => json(route, [atual]),
          [`PUT /pastas/${PASTA_ID}/atualizacoes/itens/${ITEM_FIM_ID}`]: (_p, route) => {
            atual = { ...PASTA, atualizacoes: [{ ...PASTA.atualizacoes![0], questionarioId: outro.id }] };
            return json(route, atual);
          },
        },
      });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await folha.getByRole('button', { name: new RegExp(`^Trocar questionário da ${FIM}`) }).click();
      await page.getByRole('option', { name: outro.nome, exact: true }).click();
      await expect(page.getByText('Questionário atualizado.')).toBeVisible();
      await expect(folha.getByText(`Questionário: ${outro.nome}`, { exact: true })).toBeVisible();
      const put = pedidos.find((p) => p.metodo === 'PUT' && p.caminho === `/pastas/${PASTA_ID}/atualizacoes/itens/${ITEM_FIM_ID}`);
      expect(put?.corpo).toMatchObject({ questionarioId: outro.id });
      expect(errosDaPagina).toEqual([]);
    });

    test('adicionar "A cada 1 semana" e "Todo mês": o POST leva o item e as datas vêm da API (exemplo do plano: 10/12 a 31/01)', async ({ page }) => {
      // Pasta de 10/12/2026 a 31/01/2027 com o "No fim do período": a semanal pula 07/01 (perto do fim do mês, D12) e 28/01 (perto do fim).
      const PERIODO: PastaResumo = { ...PASTA, inicio: '2026-12-10', fim: '2027-01-31', liberarEm: null };
      const SEMANAL = 'f0000000-0000-4000-8000-000000000019';
      const MENSAL = 'f0000000-0000-4000-8000-000000000020';
      let itens: ItemDeAtualizacao[] = [...PERIODO.atualizacoes!];
      const datas: Record<string, string[]> = {
        [ITEM_FIM_ID]: ['2027-01-31'],
        [SEMANAL]: ['2026-12-17', '2026-12-24', '2026-12-31', '2027-01-14', '2027-01-21'],
        [MENSAL]: ['2027-01-10'],
      };
      const ocorrencias = () => itens.flatMap((i) => (datas[i.id] ?? []).map((data, n): OcorrenciaDaPasta => ({
        id: `e${i.id.slice(1, 30)}${String(n).padStart(6, '0')}`, itemId: i.id, sequencia: n, data, fase: 'ABERTA', diasParaData: 1, diasDeAtraso: 0, atrasoAte: null,
      })));
      const { pedidos, errosDaPagina } = await abrir(page, {
        pasta: PERIODO, enviada: false, planos: SEM_ALTERACOES,
        extras: {
          'GET /questionarios/opcoes': { corpo: OPCOES_DE_QUESTIONARIO },
          [`GET /alunos/${ALUNO_ID}/pastas`]: (_p, route) => json(route, [{ ...PERIODO, atualizacoes: itens }]),
          [`GET /pastas/${PASTA_ID}/atualizacoes`]: (_p, route) => json(route, ocorrencias()),
          [`POST /pastas/${PASTA_ID}/atualizacoes/itens`]: (p, route) => {
            const corpo = p.corpo as { tipo: ItemDeAtualizacao['tipo']; semanas: number | null; questionarioId: string | null };
            itens = [...itens, { id: corpo.tipo === 'MENSAL' ? MENSAL : SEMANAL, tipo: corpo.tipo, semanas: corpo.semanas ?? null, data: null, questionarioId: corpo.questionarioId ?? null }];
            return json(route, { ...PERIODO, atualizacoes: itens });
          },
        },
      });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: /^Pasta de 10\/12/ });
      await folha.getByRole('button', { name: 'Adicionar atualização', exact: true }).click();
      const form = page.getByRole('dialog', { name: 'Adicionar atualização' });
      await expect(form.getByRole('radio', { name: 'No fim do período' })).toHaveCount(0);
      await expect(form.getByRole('textbox', { name: /A cada quantas semanas/ })).toHaveValue('1');
      await form.getByRole('button', { name: 'Adicionar atualização', exact: true }).click();
      await expect(page.getByText('Atualização adicionada.')).toBeVisible();
      await expect(folha.getByText('Toda semana', { exact: true })).toBeVisible();
      await expect(folha.getByText(/^17\/12\/2026 .*· 5 datas$/)).toBeVisible();
      await folha.getByRole('button', { name: 'Ver as datas da atualização semanal', exact: true }).click();
      for (const d of ['17/12/2026', '24/12/2026', '31/12/2026', '14/01/2027', '21/01/2027']) await expect(folha.getByRole('link', { name: new RegExp(`^Atualização semanal, ${d}`) })).toBeVisible();
      await expect(folha.getByRole('link', { name: /07\/01\/2027|28\/01\/2027/ })).toHaveCount(0);

      await folha.getByRole('button', { name: 'Adicionar atualização', exact: true }).click();
      await form.getByRole('radio', { name: 'Todo mês' }).click();
      await form.getByRole('button', { name: 'Adicionar atualização', exact: true }).click();
      await expect(folha.getByText('Todo mês', { exact: true })).toBeVisible();
      await expect(folha.getByText(/^10\/01\/2027 .*· 1 data$/)).toBeVisible();
      const posts = pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/pastas/${PASTA_ID}/atualizacoes/itens`);
      expect(posts.map((p) => p.corpo)).toEqual([
        expect.objectContaining({ tipo: 'SEMANAS', semanas: 1, questionarioId: null }),
        expect.objectContaining({ tipo: 'MENSAL', questionarioId: null }),
      ]);
      expect(errosDaPagina).toEqual([]);
    });

    test('remover uma atualização pede confirmação no painel e manda o DELETE do item', async ({ page }) => {
      let atual: PastaResumo = PASTA;
      const { pedidos, errosDaPagina } = await abrir(page, {
        planos: SEM_ALTERACOES,
        extras: {
          [`GET /alunos/${ALUNO_ID}/pastas`]: (_p, route) => json(route, [atual]),
          [`GET /pastas/${PASTA_ID}/atualizacoes`]: (_p, route) => json(route, atual.atualizacoes?.length ? [ocorrenciaDe(ATUALIZACAO)] : []),
          [`DELETE /pastas/${PASTA_ID}/atualizacoes/itens/${ITEM_FIM_ID}`]: (_p, route) => { atual = { ...PASTA, atualizacoes: [] }; return json(route, atual); },
        },
      });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await folha.getByRole('button', { name: `Remover ${FIM}`, exact: true }).click();
      await expect(page.getByText(`Remover a ${FIM}?`)).toBeVisible();
      await page.getByRole('button', { name: 'Remover atualização', exact: true }).click();
      await expect(page.getByText('Atualização removida.')).toBeVisible();
      await expect(folha.getByText('Nenhuma atualização nesta pasta')).toBeVisible();
      expect(pedidos.some((p) => p.metodo === 'DELETE' && p.caminho === `/pastas/${PASTA_ID}/atualizacoes/itens/${ITEM_FIM_ID}`)).toBe(true);
      expect(errosDaPagina).toEqual([]);
    });

    test('sem PASTA_ALTERAR o cartão é só leitura: sem adicionar, trocar nem remover', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, { planos: SEM_ALTERACOES, permissoes: PERMISSOES.filter((p) => p !== 'PASTA_ALTERAR') });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await expect(folha.getByText('No fim do período', { exact: true })).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Adicionar atualização', exact: true })).toHaveCount(0);
      await expect(folha.getByRole('button', { name: new RegExp(`^Trocar questionário da ${FIM}`) })).toHaveCount(0);
      await expect(folha.getByRole('button', { name: `Remover ${FIM}`, exact: true })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('o 422 da API aparece no campo do formulário e nada é adicionado', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, {
        planos: SEM_ALTERACOES,
        extras: { [`POST /pastas/${PASTA_ID}/atualizacoes/itens`]: erroApi(422, 'Confira a atualização.', 'ATUALIZACAO_ITEM_INVALIDO', [{ field: 'semanas', message: 'Use de 1 a 12 semanas.' }]) },
      });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await folha.getByRole('button', { name: 'Adicionar atualização', exact: true }).click();
      const form = page.getByRole('dialog', { name: 'Adicionar atualização' });
      await form.getByRole('button', { name: 'Adicionar atualização', exact: true }).click();
      await expect(form.getByText('Use de 1 a 12 semanas.').first()).toBeVisible();
      await expect(form).toBeVisible();
      await expect(folha.getByText('Toda semana', { exact: true })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('pasta sem atualização: o vazio diz o porquê e oferece adicionar', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, { pasta: { ...PASTA, atualizacoes: [] }, enviada: false, planos: SEM_ALTERACOES, extras: { [`GET /pastas/${PASTA_ID}/atualizacoes`]: { corpo: [] } } });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await expect(folha.getByText('Nenhuma atualização nesta pasta')).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Adicionar atualização', exact: true })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('falha ao carregar as datas: a lista de itens fica e o erro tem "Tentar de novo"', async ({ page }) => {
      let falhar = true;
      const { errosDaPagina } = await abrir(page, {
        planos: SEM_ALTERACOES,
        extras: { [`GET /pastas/${PASTA_ID}/atualizacoes`]: (_p, route) => (falhar ? json(route, { status: 500, message: 'Falha no servidor.', codigo: null, fieldErrors: [] }, 500) : json(route, [ocorrenciaDe(ATUALIZACAO)])) },
      });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await expect(folha.getByText(/^Não foi possível carregar as datas/)).toBeVisible();
      await expect(folha.getByText('No fim do período', { exact: true })).toBeVisible();
      falhar = false;
      await folha.getByRole('button', { name: /Tentar de novo/ }).click();
      await expect(folha.getByText('26/11/2026 · 1 data', { exact: true })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('sem alterações: "Tudo publicado" e o botão desabilitado, sem as opções e sem o motivo repetido', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, { enviada: false, planos: SEM_ALTERACOES });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await expect(folha.getByRole('tab', { name: 'Treino (1)' })).toBeVisible();
      await expect(folha.getByText('Publicado', { exact: true })).toBeVisible();
      await expect(rodapeDa(folha).getByText('Tudo publicado', { exact: true })).toBeVisible();
      await expect(folha.getByRole('button', { name: `Publicar alterações ${DA_PASTA}` })).toBeDisabled();
      await expect(folha.getByRole('button', { name: /para publicar/ })).toHaveCount(0);
      await expect(setaDe(folha)).toHaveCount(0);
      await expect(folha.getByRole('switch')).toHaveCount(0);
      await expect(folha.getByText(/^Nada para publicar/)).toHaveCount(0);
      expect(pedidos.some((p) => p.caminho.endsWith('/publicar'))).toBe(false);
      expect(errosDaPagina).toEqual([]);
    });

    test('layout do rodapé: altura fixa, nada sai do lugar entre agora e agendado (uma linha no PC, duas no estreito)', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, { enviada: false, planos: [{ tipo: 'treino', plano: { ...TREINO, rascunhoAlteradoDepoisDePublicar: true } }, { tipo: 'dieta', plano: RASCUNHO }] });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      const rodape = rodapeDa(folha);
      const contador = folha.getByRole('button', { name: '2 alterações para publicar: ver a lista' });
      const aviso = folha.getByRole('switch', { name: 'Avisar o aluno', exact: true });
      const rotuloDoAviso = folha.getByText('Avisar o aluno', { exact: true });
      const publicar = folha.getByRole('button', { name: `Publicar alterações (2) ${DA_PASTA}` });
      const seta = setaDe(folha);
      await expect(publicar).toBeVisible();
      const antes = { r: await caixa(rodape), c: await caixa(contador), a: await caixa(aviso), t: await caixa(rotuloDoAviso), p: await caixa(publicar), s: await caixa(seta) };
      // O ▾ encosta na parte principal, na mesma altura.
      expect(Math.abs(antes.s.x - (antes.p.x + antes.p.width))).toBeLessThanOrEqual(1);
      expect(Math.abs(antes.s.y - antes.p.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(antes.s.height - antes.p.height)).toBeLessThanOrEqual(1);
      // Nenhum rótulo quebra: o do aviso tem a altura de uma linha.
      expect(antes.t.height).toBeLessThanOrEqual(24);
      if (largura === 1280) {
        // Uma linha: os centros do contador, do interruptor, do rótulo do aviso e do botão a 2 px uns dos outros.
        const centros = [await centro(contador), await centro(aviso), await centro(rotuloDoAviso), await centro(publicar), await centro(seta)];
        expect(Math.max(...centros) - Math.min(...centros)).toBeLessThanOrEqual(2);
        // O ▾ encosta na borda direita do rodapé (16 px de respiro) e o contador na esquerda.
        expect(Math.abs(antes.r.x + antes.r.width - 16 - (antes.s.x + antes.s.width))).toBeLessThanOrEqual(2);
        expect(antes.c.x - antes.r.x).toBeLessThanOrEqual(17);
      } else {
        // Duas linhas: o botão embaixo do contador e, com o ▾, na largura do rodapé (menos o respiro de 16 px de cada lado).
        expect(antes.p.y).toBeGreaterThanOrEqual(antes.c.y + antes.c.height);
        expect(Math.abs(antes.s.x + antes.s.width - antes.p.x - (antes.r.width - 32))).toBeLessThanOrEqual(2);
      }
      // Agendado: o selo entra à esquerda do botão; a barra tem a mesma altura e o contador, o aviso e o ▾ não se mexem.
      await agendarPeloMenu(page, folha, '15/12/2026', 2);
      const selo = seloDe(folha);
      await expect(selo).toHaveText(largura === 1280 ? 'Libera em 15/12' : '15/12');
      const agendar = folha.getByRole('button', { name: `Agendar publicação (2) ${DA_PASTA}` });
      const depois = { r: await caixa(rodape), c: await caixa(contador), a: await caixa(aviso), s: await caixa(seta), p: await caixa(agendar), x: await caixa(seloDe(folha)) };
      expect(Math.abs(depois.r.height - antes.r.height)).toBeLessThanOrEqual(1);
      for (const k of ['c', 'a', 's'] as const) {
        expect(Math.abs(depois[k].x - antes[k].x)).toBeLessThanOrEqual(1);
        expect(Math.abs(depois[k].y - antes[k].y)).toBeLessThanOrEqual(1);
      }
      // O selo (e o ✕) ficam à esquerda do botão, na linha dele e no mesmo centro.
      expect(depois.x.x + depois.x.width).toBeLessThanOrEqual(depois.p.x + 1);
      expect(Math.abs((await centro(selo.getByText(/15\/12/))) - (await centro(agendar)))).toBeLessThanOrEqual(2);
      // De volta a agora: a mesma altura de novo.
      await seloDe(folha).click();
      await expect(selo).toHaveCount(0);
      expect(Math.abs((await caixa(rodape)).height - antes.r.height)).toBeLessThanOrEqual(1);
      expect(errosDaPagina).toEqual([]);
    });

    test('linha do plano: nome, selo e botões no mesmo centro vertical, o selo logo depois do nome (treino, dieta e mobilidade)', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const PLANO_18 = (id: string, titulo: string): PlanoResumo => ({ ...BASE, id, titulo });
      const { errosDaPagina } = await abrir(page, {
        enviada: false,
        permissoes: [...PERMISSOES, 'TREINO_LER'],
        planos: [
          { tipo: 'treino', plano: PLANO_18('b0000000-0000-4000-8000-000000000018', 'PLano 18') },
          { tipo: 'dieta', plano: PLANO_18('d0000000-0000-4000-8000-000000000018', 'Dieta do Plano 18') },
          { tipo: 'mobilidade', plano: PLANO_18('c0000000-0000-4000-8000-000000000018', 'Mobilidade do Plano 18') },
        ],
      });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      for (const [aba, nome] of [['Treino (1)', 'PLano 18'], ['Dieta (1)', 'Dieta do Plano 18'], ['Mobilidade (1)', 'Mobilidade do Plano 18']] as const) {
        await folha.getByRole('tab', { name: aba }).click();
        const painel = folha.getByRole('tabpanel', { name: aba });
        const texto = painel.getByText(nome, { exact: true });
        const selo = painel.getByTestId('selo-do-plano');
        const editar = painel.getByRole('button', { name: new RegExp(`^Editar .*“${nome}”$`) });
        await expect(selo).toHaveText('Rascunho');
        const [t, s] = [await caixa(texto), await caixa(selo)];
        // No PC tudo numa linha; em 390 o cartão quebra e "Editar" e o ⋯ descem (a linha de leitura fica: nome e selo).
        const centros = [await centro(texto), await centro(selo), ...(largura === 1280 ? [await centro(editar), await centro(painel.getByRole('button', { name: `Mais ações de ${nome}` }))] : [])];
        expect(Math.max(...centros) - Math.min(...centros), aba).toBeLessThanOrEqual(2);
        // Logo depois do nome: só o vão da linha (8 px) e o respiro do link (4 px) entre os dois.
        expect(s.x - (t.x + t.width), aba).toBeGreaterThanOrEqual(0);
        expect(s.x - (t.x + t.width), aba).toBeLessThanOrEqual(16);
      }
      expect(errosDaPagina).toEqual([]);
    });

    test('vazio: aba sem plano diz que não há e oferece o "Novo"', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, { enviada: false, planos: [{ tipo: 'treino', plano: TREINO }] });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await folha.getByRole('tab', { name: 'Dieta (0)' }).click();
      const painel = folha.getByRole('tabpanel', { name: 'Dieta (0)' });
      await expect(painel.getByText('Nenhuma dieta nesta pasta')).toBeVisible();
      await expect(painel.getByRole('button', { name: 'Nova dieta' })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('sem PASTA_ALTERAR: sem Finalizar no topo nem Editar e Copiar no ⋯', async ({ page }) => {
      const permissoes = PERMISSOES.filter((p) => p !== 'PASTA_ALTERAR');
      const { errosDaPagina } = await abrir(page, { enviada: false, permissoes, planos: [{ tipo: 'treino', plano: TREINO }] });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      const folha = page.getByRole('dialog', { name: TITULO });
      await expect(folha.getByRole('tab', { name: 'Treino (1)' })).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Finalizar pasta' })).toHaveCount(0);
      await expect(folha.getByRole('button', { name: /Editar pasta|Copiar para outro período/ })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('⋯ da pasta: "Editar pasta" e "Copiar para outro período" vêm primeiro e abrem as folhas de sempre', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, { enviada: false, planos: [{ tipo: 'treino', plano: TREINO }] });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      await page.getByRole('dialog', { name: TITULO }).getByRole('button', { name: `Mais ações ${DA_PASTA}` }).click();
      const menu = page.getByRole('dialog', { name: TITULO });
      const itens = menu.getByRole('button');
      await expect(itens.filter({ hasText: 'Editar pasta' })).toBeVisible();
      await expect(itens.filter({ hasText: 'Copiar para outro período' })).toBeVisible();
      await itens.filter({ hasText: 'Editar pasta' }).click();
      await expect(page.getByRole('dialog', { name: 'Editar pasta' })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    // Pedido de 01/12 (D2): as duas ações do ⋯ trazem "Finalizar a pasta atual" marcado; desmarcar manda `false`.
    const NOVA: PastaResumo = { ...PASTA, id: 'f0000000-0000-4000-8000-000000000018', titulo: 'Plano 18', inicio: '2026-12-01', fim: '2026-12-15' };
    const replicar = { [`POST /pastas/${PASTA_ID}/replicar`]: { corpo: NOVA } };
    const abrirAcao = async (page: Page, acao: string) => {
      await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      await page.getByRole('dialog', { name: TITULO }).getByRole('button', { name: `Mais ações ${DA_PASTA}` }).click();
      await page.getByRole('dialog', { name: TITULO }).getByRole('button').filter({ hasText: acao }).click();
    };
    for (const finalizar of [true, false]) {
      test(`copiar para outro período: "Finalizar a pasta atual" marcado por padrão${finalizar ? '' : ', desmarcado'} (finalizarOrigem ${finalizar})`, async ({ page }) => {
        const { pedidos, errosDaPagina } = await abrir(page, { enviada: false, planos: [{ tipo: 'treino', plano: TREINO }], extras: replicar });
        await abrirAcao(page, 'Copiar para outro período');
        const folha = page.getByRole('dialog', { name: 'Copiar para outro período' });
        await expect(folha.getByText(/cópia dos treinos, das dietas e da mobilidade de .* como estão no editor/)).toBeVisible();
        const caixa = folha.getByRole('checkbox', { name: 'Finalizar a pasta atual' });
        await expect(caixa).toBeChecked();
        await expect(folha.getByText('A pasta atual passa a constar como concluída. O aluno só passa a ver os planos novos quando você publicar.')).toBeVisible();
        if (!finalizar) {
          await caixa.click();
          await expect(caixa).not.toBeChecked();
        }
        await folha.getByLabel('Título').fill('Plano 18');
        await folha.getByRole('button', { name: 'Copiar', exact: true }).click();
        await expect(page.getByText(finalizar ? 'Pasta Plano 18 criada como rascunho. A anterior foi finalizada.' : 'Pasta Plano 18 criada como rascunho.', { exact: true })).toBeVisible();
        const post = pedidos.find((p) => p.metodo === 'POST' && p.caminho === `/pastas/${PASTA_ID}/replicar`);
        expect(post?.corpo).toMatchObject({ titulo: 'Plano 18', inicio: '2026-12-01', fim: '2026-12-15', finalizarOrigem: finalizar });
        expect(errosDaPagina).toEqual([]);
      });

      test(`renovar para o próximo ciclo: "Finalizar a pasta atual" marcado por padrão${finalizar ? '' : ', desmarcado'} (finalizarOrigem ${finalizar})`, async ({ page }) => {
        const { pedidos, errosDaPagina } = await abrir(page, { enviada: false, planos: [{ tipo: 'treino', plano: TREINO }], extras: replicar });
        await abrirAcao(page, 'Renovar para o próximo ciclo');
        const painel = page.getByRole('alertdialog');
        await expect(painel.getByText(/treinos, dietas e mobilidades/)).toBeVisible();
        const caixa = painel.getByRole('checkbox', { name: 'Finalizar a pasta atual' });
        await expect(caixa).toBeChecked();
        if (!finalizar) {
          await caixa.click();
          await expect(caixa).not.toBeChecked();
        }
        await painel.getByRole('button', { name: 'Renovar para o próximo ciclo' }).click();
        await expect(page.getByText(finalizar ? 'Pasta Plano 18 criada como rascunho. A anterior foi finalizada.' : 'Pasta Plano 18 criada como rascunho.', { exact: true })).toBeVisible();
        const post = pedidos.find((p) => p.metodo === 'POST' && p.caminho === `/pastas/${PASTA_ID}/replicar`);
        expect(post?.corpo).toMatchObject({ inicio: '2026-12-01', fim: '2026-12-15', finalizarOrigem: finalizar });
        expect(errosDaPagina).toEqual([]);
      });
    }

    test('pasta já finalizada: as duas ações não oferecem "Finalizar a pasta atual" nem mandam o campo', async ({ page }) => {
      const concluida: PastaResumo = { ...PASTA, concluidaEm: '2026-11-26T12:00:00Z' };
      const { pedidos, errosDaPagina } = await abrir(page, { pasta: concluida, enviada: false, planos: [{ tipo: 'treino', plano: TREINO }], extras: replicar });
      await abrirAcao(page, 'Renovar para o próximo ciclo');
      const painel = page.getByRole('alertdialog');
      await expect(painel.getByRole('button', { name: 'Renovar para o próximo ciclo' })).toBeVisible();
      await expect(painel.getByRole('checkbox', { name: 'Finalizar a pasta atual' })).toHaveCount(0);
      // Iniciar a pasta nova continua valendo para a finalizada, e nasce desmarcada.
      await expect(painel.getByRole('checkbox', { name: 'Iniciar a pasta nova' })).not.toBeChecked();
      await painel.getByRole('button', { name: 'Renovar para o próximo ciclo' }).click();
      await expect(page.getByText('Pasta Plano 18 criada como rascunho.', { exact: true })).toBeVisible();
      const post = pedidos.find((p) => p.metodo === 'POST' && p.caminho === `/pastas/${PASTA_ID}/replicar`);
      expect(post?.corpo).not.toHaveProperty('finalizarOrigem');
      expect(errosDaPagina).toEqual([]);
    });

    for (const tema of ['CLARO', 'ESCURO'] as const) {
      test(`capturas: vigente com rascunho, vencida e sem alterações (${tema})`, async ({ page }) => {
        const sufixo = `${tema.toLowerCase()}-${largura}`;
        // Sem a entrada em cascata das linhas: a captura não pega a lista no meio da animação.
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const { errosDaPagina } = await abrir(page, { tema, planos: COM_RASCUNHO });
        await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
        const folha = page.getByRole('dialog', { name: TITULO });
        await expect(folha.getByText('Treino do Plano 17')).toBeVisible();
        await expect(folha.getByRole('button', { name: `Publicar alterações (1) ${DA_PASTA}` })).toBeVisible();
        await page.screenshot({ path: captura(`pasta-vigente-rascunho-${sufixo}.png`) });
        await folha.getByRole('tab', { name: /^Dieta/ }).click();
        await page.screenshot({ path: captura(`pasta-vigente-dieta-${sufixo}.png`) });
        await setaDe(folha).click();
        await page.getByRole('menuitem', { name: 'Agendar…' }).click();
        await popoverDe(page).getByRole('textbox', { name: 'Liberar em' }).fill('15/12/2026');
        await page.screenshot({ path: captura(`pasta-vigente-popover-${sufixo}.png`) });
        await popoverDe(page).getByRole('button', { name: `Agendar publicação (1) ${DA_PASTA}` }).click();
        await expect(seloDe(folha)).toContainText('15/12');
        await page.screenshot({ path: captura(`pasta-vigente-agendar-${sufixo}.png`) });
        await folha.getByRole('button', { name: '1 alteração para publicar: ver a lista' }).click();
        await expect(page.getByRole('dialog', { name: '1 alteração para publicar' })).toBeVisible();
        await page.screenshot({ path: captura(`pasta-vigente-lista-${sufixo}.png`) });
        expect(errosDaPagina).toEqual([]);
      });

      test(`capturas: pasta vencida (${tema})`, async ({ page }) => {
        const sufixo = `${tema.toLowerCase()}-${largura}`;
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const { errosDaPagina } = await abrir(page, { tema, pasta: VENCIDA, planos: COM_RASCUNHO, enviada: false });
        await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
        const folha = page.getByRole('dialog', { name: 'Pasta de 01/11 a 11/11' });
        await expect(folha.getByText('Vencida há 16 dias', { exact: true })).toBeVisible();
        await page.screenshot({ path: captura(`pasta-vencida-${sufixo}.png`) });
        expect(errosDaPagina).toEqual([]);
      });

      test(`capturas: pasta sem alterações, com "Tudo publicado" (${tema})`, async ({ page }) => {
        const sufixo = `${tema.toLowerCase()}-${largura}`;
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const { errosDaPagina } = await abrir(page, { tema, planos: SEM_ALTERACOES });
        await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
        const folha = page.getByRole('dialog', { name: TITULO });
        await expect(folha.getByText('Treino do Plano 17')).toBeVisible();
        await page.screenshot({ path: captura(`pasta-sem-alteracoes-${sufixo}.png`) });
        expect(errosDaPagina).toEqual([]);
      });

      test(`capturas: cartão "Atualizações" com duas atualizações, as datas abertas, a lista do "Trocar" e o formulário de adicionar (${tema})`, async ({ page }) => {
        const sufixo = `${tema.toLowerCase()}-${largura}`;
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const SEMANAL: ItemDeAtualizacao = { id: 'f0000000-0000-4000-8000-000000000019', tipo: 'SEMANAS', semanas: 2, data: null, questionarioId: OPCOES_DE_QUESTIONARIO[1].id };
        const pasta: PastaResumo = { ...PASTA, atualizacoes: [...PASTA.atualizacoes!, SEMANAL] };
        const { errosDaPagina } = await abrir(page, {
          tema, pasta, planos: SEM_ALTERACOES,
          extras: {
            'GET /questionarios/opcoes': { corpo: OPCOES_DE_QUESTIONARIO },
            [`GET /pastas/${PASTA_ID}/atualizacoes`]: { corpo: [
              ocorrenciaDe(ATUALIZACAO),
              ocorrenciaDe({ ...ATUALIZACAO, id: 'e0000000-0000-4000-8000-000000000006', dataAtualizacao: '2026-11-19', fase: 'REVISADA', diasParaData: -8 }, SEMANAL.id, 0),
              ocorrenciaDe({ ...ABERTA, id: 'e0000000-0000-4000-8000-000000000007', dataAtualizacao: '2026-12-03', diasParaData: 6 }, SEMANAL.id, 1),
            ] },
          },
        });
        await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
        const folha = page.getByRole('dialog', { name: TITULO });
        const cartao = folha.getByRole('heading', { name: 'Atualizações', exact: true });
        await expect(folha.getByText('A cada 2 semanas', { exact: true })).toBeVisible();
        await cartao.scrollIntoViewIfNeeded();
        await page.screenshot({ path: captura(`pasta-atualizacoes-${sufixo}.png`) });
        await folha.getByRole('button', { name: 'Ver as datas da atualização a cada 2 semanas', exact: true }).click();
        await expect(folha.getByRole('link', { name: /^Atualização a cada 2 semanas, 03\/12\/2026/ })).toBeVisible();
        await page.screenshot({ path: captura(`pasta-atualizacoes-datas-${sufixo}.png`) });
        await folha.getByRole('button', { name: new RegExp(`^Trocar questionário da ${FIM}`) }).click();
        await expect(page.getByRole('option', { name: 'Check-in quinzenal', exact: true })).toBeVisible();
        await page.screenshot({ path: captura(`pasta-questionario-aberto-${sufixo}.png`) });
        await page.keyboard.press('Escape');
        await folha.getByRole('button', { name: 'Adicionar atualização', exact: true }).click();
        await expect(page.getByRole('dialog', { name: 'Adicionar atualização' })).toBeVisible();
        await page.screenshot({ path: captura(`pasta-adicionar-atualizacao-${sufixo}.png`) });
        expect(errosDaPagina).toEqual([]);
      });
    }
  });
}

// No celular o contador e o interruptor dividem a linha; sem ver a dieta o contador vira "Pelo menos N" e o rótulo
// não pode virar "Avisar o…".
for (const largura of [360, 390]) {
  test(`o "Avisar o aluno" do rodapé aparece inteiro em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await abrir(page, {
      enviada: false,
      planos: [{ tipo: 'treino', plano: { ...TREINO, rascunhoAlteradoDepoisDePublicar: true } }, { tipo: 'dieta', plano: RASCUNHO }],
      permissoes: PERMISSOES.filter((p) => !p.startsWith('DIETA_')),
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
    const rodape = rodapeDa(page.getByRole('dialog', { name: TITULO }));
    await expect(rodape.getByText('Pelo menos 1 alteração')).toBeVisible();
    const rotulo = rodape.getByText('Avisar o aluno', { exact: true });
    await expect(rotulo).toBeVisible();
    expect(await rotulo.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test('layout do rodapé na folha estreita do PC (900 px): contador e opções na linha 1, o botão na linha 2 na largura toda', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  const { errosDaPagina } = await abrir(page, { enviada: false, planos: [{ tipo: 'treino', plano: { ...TREINO, rascunhoAlteradoDepoisDePublicar: true } }, { tipo: 'dieta', plano: RASCUNHO }] });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
  const folha = page.getByRole('dialog', { name: TITULO });
  const publicar = folha.getByRole('button', { name: `Publicar alterações (2) ${DA_PASTA}` });
  await expect(publicar).toBeVisible();
  const [r, c, p] = [await caixa(rodapeDa(folha)), await caixa(folha.getByRole('button', { name: '2 alterações para publicar: ver a lista' })), await caixa(publicar)];
  // Linha 1: contador e o aviso centrados entre si; linha 2: o botão dividido na largura toda.
  const centros = [
    await centro(folha.getByRole('button', { name: '2 alterações para publicar: ver a lista' })), await centro(folha.getByRole('switch', { name: 'Avisar o aluno', exact: true })),
  ];
  expect(Math.max(...centros) - Math.min(...centros)).toBeLessThanOrEqual(2);
  expect(p.y).toBeGreaterThanOrEqual(c.y + c.height);
  const s = await caixa(setaDe(folha));
  expect(Math.abs(s.x + s.width - p.x - (r.width - 32))).toBeLessThanOrEqual(2);
  expect(errosDaPagina).toEqual([]);
});

// "Iniciar a pasta nova" (28/12): a cópia já publica (ou agenda) a pasta nova na mesma chamada.
const INICIADA: PastaResumo = { ...PASTA, id: 'f0000000-0000-4000-8000-000000000018', titulo: 'Plano 18', inicio: '2026-12-01', fim: '2026-12-15', liberarEm: null };
const REPLICAR = `POST /pastas/${PASTA_ID}/replicar`;
const DOIS_PLANOS: PlanoDaPastaFalsa[] = [{ tipo: 'treino', plano: TREINO }, { tipo: 'dieta', plano: DIETA }];

/**
 * Depois do replicar a API falsa passa a trazer a pasta nova, os planos dela (publicados só com `iniciar`) e, se não ficou
 * agendada, ela como vigente. `recusas` são as respostas antes do sucesso.
 */
function replicando(nova: PastaResumo, recusas: { status: number; corpo: unknown }[] = [], demora = 0): RespostasApi {
  let criada = false;
  let iniciada = false;
  const planos = (original: PlanoResumo) => (criada
    ? [original, { ...original, id: original.id.replace(/^./, 'e'), pastaId: nova.id, ativo: false, versaoPublicada: iniciada ? 1 : 0, liberarEm: nova.liberarEm }]
    : [original]);
  return {
    [`GET /alunos/${ALUNO_ID}/pastas`]: (_p, route) => json(route, criada ? [nova, PASTA] : [PASTA]),
    [`GET /alunos/${ALUNO_ID}/pastas/vigente`]: (_p, route) => json(route, { pasta: iniciada && !nova.liberarEm ? nova : PASTA }),
    [`GET /alunos/${ALUNO_ID}/planos-treino`]: (_p, route) => json(route, planos(TREINO)),
    [`GET /alunos/${ALUNO_ID}/planos-dieta`]: (_p, route) => json(route, planos(DIETA)),
    [`GET /pastas/${nova.id}/atualizacoes`]: { corpo: [] },
    [REPLICAR]: async (pedido, route) => {
      const recusa = recusas.shift();
      if (recusa) return json(route, recusa.corpo, recusa.status);
      if (demora) await new Promise((r) => setTimeout(r, demora));
      criada = true;
      iniciada = !!(pedido.corpo as { iniciar?: boolean }).iniciar;
      return json(route, nova);
    },
  };
}

async function abrirCopia(page: Page, acao = 'Copiar para outro período') {
  await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
  await page.getByRole('dialog', { name: TITULO }).getByRole('button', { name: `Mais ações ${DA_PASTA}` }).click();
  await page.getByRole('dialog', { name: TITULO }).getByRole('button').filter({ hasText: acao }).click();
  return acao === 'Copiar para outro período' ? page.getByRole('dialog', { name: acao }) : page.getByRole('alertdialog');
}
/** A linha da pasta nova na lista, sem recarregar a página. */
const linhaNova = (page: Page) => page.getByRole('button', { name: /^Pasta Plano 18, / });
const corposEnviados = (pedidos: { metodo: string; caminho: string; corpo: unknown }[]) =>
  pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/replicar')).map((p) => p.corpo as Record<string, unknown>);

for (const largura of [390, 1280]) {
  test.describe(`iniciar a pasta nova (${largura}px)`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 }); });

    test('nasce desmarcada; o texto e o botão seguem a data; inicia sem avisar e "Abrir pasta" leva à nova', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, { enviada: false, planos: DOIS_PLANOS, extras: replicando(INICIADA) });
      const folha = await abrirCopia(page);
      const caixa = folha.getByRole('checkbox', { name: 'Iniciar a pasta nova' });
      await expect(caixa).not.toBeChecked();
      await expect(folha.getByRole('switch', { name: 'Avisar o aluno' })).toHaveCount(0);
      await expect(folha.getByRole('button', { name: 'Copiar', exact: true })).toBeVisible();
      await expect(folha.getByText(/, como rascunhos\.$/)).toBeVisible();

      await caixa.click();
      await expect(folha.getByText('O aluno passa a ver em 01/12. Até lá, segue na pasta atual.')).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Copiar e agendar' })).toBeVisible();
      await expect(folha.getByText(/como rascunhos/)).toHaveCount(0);
      await expect(folha.getByText(/quando você publicar/)).toHaveCount(0);
      await expect(folha.getByText(`Copia os treinos, as dietas e a mobilidade de “${PASTA.titulo}” como estão no editor.`, { exact: true })).toBeVisible();
      await expect(folha.getByText(`“${PASTA.titulo}” passa a constar como concluída.`, { exact: true })).toBeVisible();
      await folha.getByRole('textbox', { name: 'Início' }).fill('27/11/2026');
      await expect(folha.getByText('O aluno passa a ver os planos novos agora.')).toBeVisible();
      const avisar = folha.getByRole('switch', { name: 'Avisar o aluno' });
      await expect(avisar).toBeChecked();
      await avisar.click();
      await folha.getByLabel('Título').fill('Plano 18');
      await folha.getByRole('button', { name: 'Copiar e iniciar' }).click();

      await expect(page.getByText('Pasta Plano 18 iniciada. A anterior foi finalizada.', { exact: true })).toBeVisible();
      expect(corposEnviados(pedidos)).toEqual([expect.objectContaining({ titulo: 'Plano 18', inicio: '2026-11-27', finalizarOrigem: true, iniciar: true, avisarAluno: false })]);
      await expect(linhaNova(page)).toHaveAccessibleName(/^Pasta Plano 18, aberta, vigente, /);
      await expect(linhaNova(page)).not.toHaveAccessibleName(/rascunho|agendado/);
      await page.getByRole('button', { name: 'Abrir pasta' }).click();
      await expect(page.getByRole('dialog', { name: 'Pasta de 01/12 a 15/12' })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('plano com erro e tipo repetido: a pasta não é criada, o formulário fica e dá para copiar só como rascunho', async ({ page }) => {
      const erros = erroApi(422, 'Há planos com erros que impedem a publicação. Nada foi publicado.', 'PLANO_INVALIDO', [{ field: 'dieta.refeicoes', message: 'Inclua ao menos uma refeição.' }]);
      const repetidos = erroApi(409, 'A pasta tem mais de um plano.', 'PLANOS_PENDENTES_DUPLICADOS', [{ field: 'treino', message: 'x' }, { field: 'treino', message: 'y' }]);
      const { pedidos, errosDaPagina } = await abrir(page, { enviada: false, planos: DOIS_PLANOS, extras: replicando(INICIADA, [erros, repetidos]) });
      const folha = await abrirCopia(page);
      await folha.getByLabel('Título').fill('Plano 18');
      await folha.getByRole('checkbox', { name: 'Iniciar a pasta nova' }).click();
      await folha.getByRole('button', { name: 'Copiar e agendar' }).click();
      await expect(folha.getByText('A pasta não foi criada', { exact: true })).toBeVisible();
      await expect(folha.getByText('Dieta: Dieta do Plano 17', { exact: true })).toBeVisible();
      await expect(folha.getByText('Inclua ao menos uma refeição.')).toBeInViewport();
      await expect(folha.getByRole('button', { name: 'Copiar só como rascunho' })).toBeVisible();
      // Nenhum "Abrir <plano>": a cópia não existe (o "Abrir calendário" é dos campos de data).
      await expect(folha.getByRole('button', { name: /^Abrir (?!calendário)/ })).toHaveCount(0);
      // Mudar o que foi preenchido tira o resultado, que valia para a tentativa anterior.
      await folha.getByLabel('Título').fill('Plano 19');
      await expect(folha.getByText('A pasta não foi criada')).toHaveCount(0);
      await folha.getByRole('button', { name: 'Copiar e agendar' }).click();
      await expect(folha.getByText(/^Há mais de um treino nesta pasta \(“Treino do Plano 17”\)\./)).toBeVisible();
      await expect(folha.getByLabel('Título')).toHaveValue('Plano 19');
      await folha.getByRole('button', { name: 'Copiar só como rascunho' }).click();
      await expect(page.getByText('Pasta Plano 18 criada como rascunho. A anterior foi finalizada.', { exact: true })).toBeVisible();
      const corpos = corposEnviados(pedidos);
      expect(corpos).toHaveLength(3);
      expect(corpos[2]).not.toHaveProperty('iniciar');
      await expect(linhaNova(page)).toHaveAccessibleName(/^Pasta Plano 18, aberta, rascunho, /);
      expect(errosDaPagina).toEqual([]);
    });

    test('Renovar: avisos pedem "Iniciar mesmo assim" no próprio painel e a pasta fica agendada', async ({ page }) => {
      const aviso = erroApi(422, 'Confira os avisos antes de publicar. Nada foi publicado.', 'CONFIRMAR_AVISOS', [{ field: 'treino.sessoes', message: 'Nenhuma sessão é de descanso.' }]);
      const agendada = { ...INICIADA, liberarEm: '2026-12-01' };
      const { pedidos, errosDaPagina } = await abrir(page, { enviada: false, planos: DOIS_PLANOS, extras: replicando(agendada, [aviso]) });
      const painel = await abrirCopia(page, 'Renovar para o próximo ciclo');
      await painel.getByRole('checkbox', { name: 'Iniciar a pasta nova' }).click();
      await expect(painel.getByText(/em rascunho/)).toHaveCount(0);
      await painel.getByRole('button', { name: 'Renovar e agendar' }).click();
      await expect(painel.getByText('Nenhuma sessão é de descanso.')).toBeInViewport();
      await expect(painel.getByRole('button', { name: 'Renovar e agendar' })).toBeInViewport();
      await painel.getByRole('button', { name: 'Iniciar mesmo assim' }).click();
      await expect(page.getByText('Pasta Plano 18 agendada para 01/12. A anterior foi finalizada.', { exact: true })).toBeVisible();
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
      expect(corposEnviados(pedidos).map((c) => [c.iniciar, c.confirmarAvisos])).toEqual([[true, undefined], [true, true]]);
      await expect(linhaNova(page)).toHaveAccessibleName(/, agendado para 01\/12, /);
      await expect(linhaNova(page)).not.toHaveAccessibleName(/rascunho|vigente/);
      expect(errosDaPagina).toEqual([]);
    });

    test('Renovar: outro erro aparece no painel, que continua aberto com o que foi marcado', async ({ page }) => {
      const negado = erroApi(403, 'Você não tem permissão para publicar.', 'PERMISSAO_NEGADA');
      await abrir(page, { enviada: false, planos: DOIS_PLANOS, extras: replicando(INICIADA, [negado]) });
      const painel = await abrirCopia(page, 'Renovar para o próximo ciclo');
      await painel.getByRole('checkbox', { name: 'Iniciar a pasta nova' }).click();
      await painel.getByRole('button', { name: 'Renovar e agendar' }).click();
      await expect(painel.getByText(/permissão/)).toBeInViewport();
      await expect(painel.getByRole('checkbox', { name: 'Iniciar a pasta nova' })).toBeChecked();
    });

    test('sem publicar dieta, ou sem plano na pasta, a opção fica desabilitada com o motivo', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, { enviada: false, permissoes: PERMISSOES.filter((x) => x !== 'DIETA_PUBLICAR'), planos: DOIS_PLANOS });
      const folha = await abrirCopia(page);
      await expect(folha.getByRole('checkbox', { name: 'Iniciar a pasta nova' })).toBeDisabled();
      await expect(folha.getByText('Falta permissão para publicar a dieta.')).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('pasta sem plano: desabilitada', async ({ page }) => {
      await abrir(page, { enviada: false, planos: [] });
      const folha = await abrirCopia(page);
      await expect(folha.getByRole('checkbox', { name: 'Iniciar a pasta nova' })).toBeDisabled();
      await expect(folha.getByText('Esta pasta não tem plano para publicar.')).toBeVisible();
    });

    test('toque duplo manda um pedido só', async ({ page }) => {
      const { pedidos } = await abrir(page, { enviada: false, planos: DOIS_PLANOS, extras: replicando(INICIADA, [], 500) });
      const folha = await abrirCopia(page);
      await folha.getByLabel('Título').fill('Plano 18');
      await folha.getByRole('button', { name: 'Copiar', exact: true }).dblclick();
      await expect(page.getByText(/^Pasta Plano 18 criada como rascunho\./)).toBeVisible();
      expect(corposEnviados(pedidos)).toHaveLength(1);
    });
  });
}

for (const [largura, altura] of [[390, 844], [1280, 900], [1920, 1080], [2560, 1080]]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`capturas: iniciar a pasta nova, com a opção marcada e o erro (${tema}, ${largura}px)`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const erros = erroApi(422, 'Há planos com erros.', 'PLANO_INVALIDO', [{ field: 'dieta.refeicoes', message: 'Inclua ao menos uma refeição.' }]);
      const { errosDaPagina } = await abrir(page, { tema, enviada: false, planos: DOIS_PLANOS, extras: replicando(INICIADA, [erros, erros]) });
      const sufixo = `${tema.toLowerCase()}-${largura}`;
      const folha = await abrirCopia(page);
      await folha.getByLabel('Título').fill('1.1');
      await folha.getByRole('checkbox', { name: 'Iniciar a pasta nova' }).click();
      await folha.getByRole('switch', { name: 'Avisar o aluno' }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: captura(`pasta-iniciar-${sufixo}.png`) });
      await folha.getByRole('button', { name: 'Copiar e agendar' }).click();
      await expect(folha.getByRole('button', { name: 'Copiar só como rascunho' })).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: captura(`pasta-iniciar-erro-${sufixo}.png`) });
      await folha.getByRole('button', { name: 'Cancelar' }).click();
      await expect(folha).toBeHidden();
      // A folha some antes de a volta no histórico chegar.
      await historicoAssentado(page);
      const painel = await abrirCopia(page, 'Renovar para o próximo ciclo');
      await painel.getByRole('checkbox', { name: 'Iniciar a pasta nova' }).click();
      await painel.getByRole('button', { name: 'Renovar e agendar' }).click();
      await expect(painel.getByRole('button', { name: 'Copiar só como rascunho' })).toBeVisible();
      await page.screenshot({ path: captura(`pasta-iniciar-renovar-${sufixo}.png`) });
      expect(errosDaPagina).toEqual([]);
    });
  }
}
