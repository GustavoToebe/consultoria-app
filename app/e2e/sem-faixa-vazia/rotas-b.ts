import { expect, type Page } from '@playwright/test';

import { fixarHoje } from '../aluno';
import { erroApi, TREINADOR } from '../api-falsa';
import { ACESSO_TOTAL } from './base';
import { LANCAMENTO_SIMPLES } from '../financeiro-falso';
import { DO_BATEL, FEIJAO_DA_TACO, SEM_KCAL_DA_TACO } from '../taco-falsa';
import type { RotaDoPainel } from './tipos';
import { PLANO_ID, ROTAS_DA_DIETA_COM_ITENS_SEM_VALOR, ROTAS_DA_DIETA_COM_SUBSTITUTOS, ROTAS_DA_MOBILIDADE_COM_VIDEO, ROTAS_DOS_EDITORES } from './dados-b/editores';
import { MUITOS_PLANOS, rotasDoFinanceiroB } from './dados-b/financeiro';
import { INTERESSADO_ABERTO, ROTAS_AUDITORIA, ROTAS_CONTRATOS, ROTAS_EQUIPE, ROTAS_INTERESSADOS, ROTAS_LAYOUTS, ROTAS_VITRINE, ROTAS_WHATSAPP } from './dados-b/gestao';
import { ROTAS_IMPORTACAO } from './dados-b/importacao';
import { ROTAS_AUTOMACOES } from './dados-b/automacoes';
import { ANA, PERMISSOES_DAS_MENSAGENS, servidorDeConversas } from './dados-b/mensagens';
import { POST_ABERTO, ROTAS_POSTS } from './dados-b/posts';
import { ROTAS_SATISFACAO, ROTAS_SATISFACAO_NAO_CONFIGURADA, ROTAS_SATISFACAO_SEM_RESPOSTAS } from './dados-b/satisfacao';
import { DIETA, MODELO, ROTAS_DO_PLANEJAMENTO } from './dados-b/planejamento';
import { QUESTIONARIO_ID, ROTAS_DOS_QUESTIONARIOS } from './dados-b/questionarios';

/** Modelos e regras de quem edita (a base só lê contratos): os pontos de partida e o formulário do prazo. */
const COM_CONTRATO_ALTERAR = { permissoes: [...ACESSO_TOTAL, 'CONTRATO_ALTERAR'] };
/** Mensagens: a chave da plataforma ligada e as duas permissões (o servidor de mentira é por rota: nada aqui o altera). */
const COM_MENSAGENS = { permissoes: [...ACESSO_TOTAL, ...PERMISSOES_DAS_MENSAGENS], whatsappConversasHabilitado: true };
const PLANEJAMENTO = 'treinador/planejamento/index';
// Frente 4 (D5): cada modelo tem a visualização (`/:id`, o `index`) e o editor (`/:id/editar`).
const MODELO_ID = 'treinador/planejamento/modelo/[id]/editar';
const MODELO_VER = 'treinador/planejamento/modelo/[id]/index';
const QUESTIONARIO = 'treinador/planejamento/questionario/[id]';
const PERFIL = 'treinador/equipe/perfis/[id]';
/**
 * Editar layout (pedido de 11/12, item 3): o campo da mensagem e a conversa/folha da prévia ocupam a altura da coluna. Com o
 * texto curto, o vazio é o interior do campo editável e o fundo do chat (ou o papel), não faixa da página; mesmo caso da
 * margem da folha A4 em "Documentos · Personalizar".
 */
const EDITOR_NA_ALTURA = 'campo da mensagem e prévia (chat ou folha) na altura da coluna, como pedido em 11/12: o vazio é o interior do campo e o fundo da conversa/folha';

const planejamento = (aba: string, pronta: RegExp): RotaDoPainel =>
  ({ arquivo: PLANEJAMENTO, nome: `Planejamento · ${aba}`, caminho: `/treinador/planejamento?aba=${aba.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()}`, api: ROTAS_DO_PLANEJAMENTO, pronta });
const modelo = (nome: string, id: string, pronta: string | RegExp): RotaDoPainel =>
  ({ arquivo: MODELO_ID, nome: `Modelo · ${nome}`, caminho: `/treinador/planejamento/modelo/${id}/editar`, api: ROTAS_DO_PLANEJAMENTO, pronta });
const modeloVer = (nome: string, id: string, pronta: string | RegExp): RotaDoPainel =>
  ({ arquivo: MODELO_VER, nome: `Modelo · ${nome} · visualização`, caminho: `/treinador/planejamento/modelo/${id}`, api: ROTAS_DO_PLANEJAMENTO, pronta });
/** Os painéis `chaves` já recolhidos neste aparelho (a preferência `paineisRecolhidos`), antes de abrir a rota. */
const recolhidos = (...chaves: string[]) => (page: Page) => page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ paineisRecolhidos: p })),
  [TREINADOR.id, chaves] as const);
/** A folha "Lista de compras" do modelo de dieta, aberta e com a contagem esperada de itens. */
const listaDeCompras = (itens: number): RotaDoPainel['modal'] => ({
  seletor: '[role="dialog"]',
  abrir: async (page) => {
    await page.getByRole('button', { name: 'Lista de compras', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Lista de compras' });
    await folha.getByText('Itens da lista', { exact: true }).waitFor();
    await folha.getByText(`${itens} itens · 7 dias`, { exact: true }).waitFor();
  },
});
/** O mesmo modelo com uma ceia de 16 itens manuais: 25 itens na lista (24/12, a folha batia no teto da altura em 3440×1440). */
const DIETA_LONGA = {
  ...MODELO.PLANO_DIETA,
  conteudo: { ...DIETA, refeicoes: [...DIETA.refeicoes, {
    uid: 'ceia', nome: 'Ceia', horario: '22:00', observacao: null, modoDePreparo: null,
    opcoes: [{ uid: 'ceia-0', rotulo: 'A', itens: Array.from({ length: 16 }, (_, i) => ({
      uid: `ceia-i${i}`, alimentoId: null, nome: `Item fictício da ceia ${i + 1}`, quantidade: 10 * (i + 1), unidade: 'g' as const,
      kcal: null, proteina: null, carboidrato: null, gordura: null, manual: true,
    })) }],
  }] },
};
const questionario = (nome: string, id: string, pronta: string | RegExp): RotaDoPainel =>
  ({ arquivo: QUESTIONARIO, nome: `Questionário · ${nome}`, caminho: `/treinador/planejamento/questionario/${id}`, api: ROTAS_DOS_QUESTIONARIOS, pronta });
/** O item aberto da mobilidade (11/12): abre o 1º item da seção em edição; a medida vê os campos na largura do item. */
/** O 1º alimento do café aberto (hotfix 14/12): o cabeçalho com o "Trocar" e as colunas "Quanto" e "Substitutos" (com dois). */
async function abrirAlimentoDaDieta(page: Page) {
  await page.getByRole('button', { name: /^Pão fictício, quantidade/ }).first().click();
  await expect(page.getByTestId('alimento-aberto')).toBeVisible();
}
/** O 1º item sem valor aberto (14/12): o bloco âmbar com "Trocar alimento" no topo do alimento. */
async function abrirItemSemValor(page: Page) {
  await page.getByRole('link', { name: /^Mostrar .* · Frutas fictícias 1$/ }).click();
  await expect(page.getByTestId('saidas-sem-valor')).toBeVisible();
}
async function abrirItemDaMobilidade(page: Page) {
  await page.getByRole('button', { name: /^Item 1 de \d+:/ }).first().click();
  await expect(page.getByTestId('item-aberto')).toBeVisible();
}
// Financeiro e Interessados contam dias a partir de "hoje": relógio fixo em 19/10/2026, o dos dados.
/** Painel fixo de detalhe da Auditoria (pedido de 27/11): fica à espera de um evento escolhido. */
export const AUDITORIA_PAINEL = 'painel de detalhe à espera de uma escolha (pedido de 27/11): mostra o evento tocado na lista';
/** Glossário de métricas aberto (14/12): a preferência do aparelho que lembra o bloco aberto (`ui/GlossarioDeMetricas`). */
export const comGlossarioAberto = (chave: string) => async (page: Page) => {
  await fixarHoje(page);
  await page.addInitScript(([id, k]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ paineisRecolhidos: [`glossario-aberto:${k}`] })), [TREINADOR.id, chave] as const);
};
/** Contas bastantes para a lista do A pagar passar da dobra. */
const CONTAS_A_PAGAR = {
  itens: Array.from({ length: 16 }, (_, i) => ({
    id: `d0000000-0000-4000-8000-0000000009${String(i + 1).padStart(2, '0')}`, data: `2026-10-${String(i + 12).padStart(2, '0')}`, descricao: `Conta fictícia a pagar ${String(i + 1).padStart(2, '0')}`,
    valorCentavos: 9_000 + i * 500, tipo: 'SAIDA', categoria: 'Aluguel', criadoEm: '2026-10-01T12:00:00Z', versao: 0, ...LANCAMENTO_SIMPLES, situacao: 'A_PAGAR',
  })),
  atrasadas: { valorCentavos: 84_000, quantidade: 7 }, hoje: { valorCentavos: 12_500, quantidade: 1 }, proximos7: { valorCentavos: 100_000, quantidade: 7 }, depois: { valorCentavos: 16_500, quantidade: 1 },
};
const financeiro = (nome: string, aba: string, pronta: string | RegExp): RotaDoPainel =>
  ({ arquivo: 'treinador/financeiro', nome: `Financeiro · ${nome}`, caminho: `/treinador/financeiro?aba=${aba}`, api: rotasDoFinanceiroB(), preparar: fixarHoje, pronta });
const interessados = (nome: string, visao: string, pronta: string | RegExp): RotaDoPainel =>
  ({ arquivo: 'treinador/interessados/index', nome: `Interessados · ${nome}`, caminho: `/treinador/interessados?visao=${visao}`, api: ROTAS_INTERESSADOS, preparar: fixarHoje, pronta });

const posts = { api: ROTAS_POSTS, eu: { permissoes: [...ACESSO_TOTAL, 'POST_ALTERAR'] }, preparar: fixarHoje };

/** Grupo B do teste-guarda: Planejamento, editores, Financeiro, Interessados, Posts, Vitrine, WhatsApp, Equipe, Auditoria, Contratos, Layouts, Documentos e Importação. */
export const ROTAS_B: RotaDoPainel[] = [
  // ---- Planejamento: uma entrada por aba ----
  planejamento('Treino', /^Semana fictícia/),
  planejamento('Dieta', /^Dieta fictícia/),
  planejamento('Pacotes', /^Pacote fictício/),
  planejamento('Mobilidade', /^Mobilidade fictícia/),
  planejamento('Atualização', /^Check-in fictícia/),
  planejamento('Anamnese', /^Anamnese fictícia/),
  planejamento('Inscrição', /^Inscrição fictícia/),
  // Os alvos são fixos: com a lista vazia, os cartões já preenchem a tela.
  { arquivo: 'treinador/planejamento/orientacoes', nome: 'Orientações de cuidado', caminho: '/treinador/planejamento/orientacoes', pronta: 'Sem orientação' },

  // ---- Editor de modelo: uma entrada por tipo ----
  modelo('Semana de treino', MODELO.PLANO_TREINO.id, 'Peito e tríceps'),
  modelo('Dia de treino', MODELO.SESSAO_TREINO.id, /Supino reto com barra/),
  modelo('Receita de séries', MODELO.SERIES.id, /85% a 90% da WS/),
  modelo('Metodologia', MODELO.METODOLOGIA.id, 'Top set'),
  modelo('Dieta', MODELO.PLANO_DIETA.id, /Lanche da tarde/),
  { ...modelo('Dieta · lista recolhida', MODELO.PLANO_DIETA.id, /Lanche da tarde/), preparar: recolhidos('editor:lista-de-refeicoes') },
  { ...modelo('Dieta · resumo da semana recolhido', MODELO.PLANO_DIETA.id, /Lanche da tarde/), preparar: recolhidos('editor:resumo-da-semana-dieta') },
  modelo('Refeição', MODELO.REFEICAO.id, /Frango fictício/),
  modelo('Pacote', MODELO.PASTA_PLANO.id, /Mobilidade fictícia geral/),
  modelo('Mobilidade', MODELO.MOBILIDADE.id, /Quadril/),
  { ...modelo('Mobilidade · item aberto', MODELO.MOBILIDADE.id, /Quadril/), depoisDeAbrir: abrirItemDaMobilidade },

  // ---- Visualização do modelo (Frente 4): um tipo por forma de leitura (resumo, itens da mobilidade, planos do pacote) ----
  modeloVer('Semana de treino', MODELO.PLANO_TREINO.id, 'Somente leitura'),
  modeloVer('Mobilidade', MODELO.MOBILIDADE.id, /Quadril/),
  modeloVer('Pacote', MODELO.PASTA_PLANO.id, /Planos do pacote/),
  // Passo 3 da Frente 4: dia de treino, receita de séries e metodologia na visualização própria (a semana fica acima).
  modeloVer('Dia de treino', MODELO.SESSAO_TREINO.id, /Supino reto com barra/),
  modeloVer('Receita de séries', MODELO.SERIES.id, /Esta receita:/),
  modeloVer('Metodologia', MODELO.METODOLOGIA.id, 'Top set'),

  // ---- Editor de questionário ----
  questionario('Atualização', QUESTIONARIO_ID.atualizacao, 'Histórico de saúde'),
  questionario('Anamnese', QUESTIONARIO_ID.anamnese, 'Histórico de saúde'),
  { ...questionario('Inscrição', QUESTIONARIO_ID.inscricao, 'Sobre o seu treino'),
    faixaAceitaEm: { '3440×1440 · aberto': 'índice "Nesta página" fixo ao rolar (navegação); com as poucas seções da inscrição ele é mais curto que 60% da tela alta', '3440×1440 · recolhido': 'índice "Nesta página" fixo ao rolar (navegação); com as poucas seções da inscrição ele é mais curto que 60% da tela alta' } },

  // ---- Editores do plano do aluno ----
  { arquivo: 'treinador/treinos/[id]/editar', nome: 'Plano · Treino', caminho: `/treinador/treinos/${PLANO_ID.treino}/editar`, api: ROTAS_DOS_EDITORES, pronta: 'Peito e tríceps' },
  // Os três painéis recolhíveis do editor de treino recolhidos (10/12): o trilho da lista, a linha "+ Adicionar" e o do resumo.
  { arquivo: 'treinador/treinos/[id]/editar', nome: 'Plano · Treino · painéis recolhidos', caminho: `/treinador/treinos/${PLANO_ID.treino}/editar`, api: ROTAS_DOS_EDITORES, pronta: 'Peito e tríceps',
    preparar: (page) => page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ paineisRecolhidos: p })),
      [TREINADOR.id, ['editor:lista-de-exercicios', 'editor:adicionar-exercicio', 'editor:resumo-da-sessao']] as const) },
  { arquivo: 'treinador/dietas/[id]/editar', nome: 'Plano · Dieta', caminho: `/treinador/dietas/${PLANO_ID.dieta}/editar`, api: ROTAS_DOS_EDITORES, pronta: /Lanche da tarde/ },
  // A coluna da lista da dieta recolhida (12/12): o trilho com os números; a refeição fica com a largura.
  { arquivo: 'treinador/dietas/[id]/editar', nome: 'Plano · Dieta · lista recolhida', caminho: `/treinador/dietas/${PLANO_ID.dieta}/editar`, api: ROTAS_DOS_EDITORES, pronta: /Lanche da tarde/,
    preparar: recolhidos('editor:lista-de-refeicoes') },
  // O "Resumo da semana" da dieta recolhido (12/12): só a faixa com os selos.
  { arquivo: 'treinador/dietas/[id]/editar', nome: 'Plano · Dieta · resumo da semana recolhido', caminho: `/treinador/dietas/${PLANO_ID.dieta}/editar`, api: ROTAS_DOS_EDITORES, pronta: /Lanche da tarde/,
    preparar: recolhidos('editor:resumo-da-semana-dieta') },
  // 12/12: a folha "Lista de compras" aberta, medida por dentro: opções das refeições (~35%) ao lado da lista (~65%). Sem
  // grupo nos fatores (`GET /alimentos/fatores` vazio), os 10 itens caem num grupo só, o caso em que sobrava a metade direita.
  {
    // 15/12: o botão saiu do editor da dieta do aluno (a lista abre no "Ver como o aluno"); o do modelo de dieta ficou.
    arquivo: MODELO_ID, nome: 'Modelo · Dieta · Lista de compras', caminho: `/treinador/planejamento/modelo/${MODELO.PLANO_DIETA.id}/editar`,
    api: ROTAS_DO_PLANEJAMENTO, pronta: /Lanche da tarde/, modal: listaDeCompras(9),
  },
  {
    arquivo: MODELO_ID, nome: 'Modelo · Dieta · Lista de compras longa', caminho: `/treinador/planejamento/modelo/${MODELO.PLANO_DIETA.id}/editar`,
    api: { ...ROTAS_DO_PLANEJAMENTO, 'GET /receitas/{id}': { corpo: DIETA_LONGA } }, pronta: /Lanche da tarde/, modal: listaDeCompras(25),
  },
  { arquivo: 'treinador/dietas/[id]/editar', nome: 'Plano · Dieta · alimento aberto', caminho: `/treinador/dietas/${PLANO_ID.dieta}/editar`,
    api: ROTAS_DA_DIETA_COM_SUBSTITUTOS, pronta: /Lanche da tarde/, depoisDeAbrir: abrirAlimentoDaDieta },
  // 17/12: "Escolher alimento" com a busca feita, os da consultoria e a seção "TACO" depois deles.
  {
    arquivo: 'treinador/dietas/[id]/editar', nome: 'Plano · Dieta · Escolher alimento com TACO', caminho: `/treinador/dietas/${PLANO_ID.dieta}/editar`,
    api: { ...ROTAS_DOS_EDITORES, 'GET /catalogo/alimentos': { corpo: { itens: [FEIJAO_DA_TACO, SEM_KCAL_DA_TACO, DO_BATEL], total: 3 } } }, pronta: /Lanche da tarde/,
    modal: {
      seletor: '[role="dialog"]',
      abrir: async (page) => {
        // Com várias opções o rótulo leva "na opção A": o testID pega o primeiro "Novo alimento".
        await page.getByTestId('novo-alimento').first().click();
        const folha = page.getByRole('dialog', { name: 'Escolher alimento' });
        await folha.getByRole('textbox', { name: 'Buscar alimento' }).fill('fe');
        await folha.getByRole('group', { name: 'Alimentos da TACO' }).waitFor();
      },
    },
  },
  // Itens sem kcal e macros (14/12): a linha marcada, o chip, o aviso com os links e o item aberto com "Trocar alimento".
  { arquivo: 'treinador/dietas/[id]/editar', nome: 'Plano · Dieta · itens sem valor', caminho: `/treinador/dietas/${PLANO_ID.dieta}/editar`,
    api: ROTAS_DA_DIETA_COM_ITENS_SEM_VALOR, pronta: /Lanche da tarde/, depoisDeAbrir: abrirItemSemValor },
  { arquivo: 'treinador/mobilidades/[id]/editar', nome: 'Plano · Mobilidade', caminho: `/treinador/mobilidades/${PLANO_ID.mobilidade}/editar`, api: ROTAS_DOS_EDITORES, pronta: /Quadril/ },
  // O item aberto (11/12): os campos na largura toda do item; com vídeo no 1º item, também a linha Vídeo | miniatura.
  { arquivo: 'treinador/mobilidades/[id]/editar', nome: 'Plano · Mobilidade · item aberto', caminho: `/treinador/mobilidades/${PLANO_ID.mobilidade}/editar`,
    api: ROTAS_DA_MOBILIDADE_COM_VIDEO, pronta: /Quadril/, depoisDeAbrir: abrirItemDaMobilidade },
  // ---- Visualização do plano do aluno (Frente 4, `/:id`): o treino já com a tela própria (passo 2); dieta e mobilidade
  // ainda com a leitura de antes, até os passos 4 e 5 ----
  { arquivo: 'treinador/treinos/[id]/index', nome: 'Plano · Treino · visualização', caminho: `/treinador/treinos/${PLANO_ID.treino}`, api: ROTAS_DOS_EDITORES, pronta: 'Somente leitura' },
  // O "Resumo da semana" na visualização (12/12) recolhido: só a faixa com os selos.
  { arquivo: 'treinador/treinos/[id]/index', nome: 'Plano · Treino · visualização · resumo da semana recolhido', caminho: `/treinador/treinos/${PLANO_ID.treino}`, api: ROTAS_DOS_EDITORES,
    pronta: 'Somente leitura', preparar: recolhidos('editor:resumo-da-semana') },
  // O "Resumo da sessão" recolhido: o botão de expandir vai ao cabeçalho da sessão e a grade fica com a largura toda.
  { arquivo: 'treinador/treinos/[id]/index', nome: 'Plano · Treino · visualização · resumo recolhido', caminho: `/treinador/treinos/${PLANO_ID.treino}`, api: ROTAS_DOS_EDITORES, pronta: 'Somente leitura',
    preparar: (page) => page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ paineisRecolhidos: p })),
      [TREINADOR.id, ['editor:resumo-da-sessao']] as const) },
  { arquivo: 'treinador/mobilidades/[id]/index', nome: 'Plano · Mobilidade · visualização', caminho: `/treinador/mobilidades/${PLANO_ID.mobilidade}`, api: ROTAS_DOS_EDITORES, pronta: /Quadril/ },
  // ---- Mobilidade em leitura (o editor em leitura, 14/12): o Resumo da 3ª coluna e o "Resumo do plano" recolhidos (as
  // chaves do editor) ----
  { arquivo: 'treinador/mobilidades/[id]/index', nome: 'Plano · Mobilidade · visualização · resumo recolhido', caminho: `/treinador/mobilidades/${PLANO_ID.mobilidade}`, api: ROTAS_DOS_EDITORES, pronta: 'Somente leitura',
    preparar: (page) => page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ paineisRecolhidos: p })),
      [TREINADOR.id, ['editor:resumo-da-mobilidade', 'editor:resumo-do-plano-mobilidade']] as const) },
  // ---- Visualização da dieta (Frente 4, passo 4): a do aluno e as dos modelos de dieta e de refeição ----
  { arquivo: 'treinador/dietas/[id]/index', nome: 'Plano · Dieta · visualização', caminho: `/treinador/dietas/${PLANO_ID.dieta}`, api: ROTAS_DOS_EDITORES, pronta: /Lanche da tarde/ },
  { arquivo: 'treinador/dietas/[id]/index', nome: 'Plano · Dieta · visualização · resumo da semana recolhido', caminho: `/treinador/dietas/${PLANO_ID.dieta}`, api: ROTAS_DOS_EDITORES, pronta: /Lanche da tarde/,
    preparar: recolhidos('editor:resumo-da-semana-dieta') },
  modeloVer('Dieta', MODELO.PLANO_DIETA.id, /Lanche da tarde/),
  modeloVer('Refeição', MODELO.REFEICAO.id, /Frango fictício/),

  // ---- Financeiro: uma entrada por aba ----
  financeiro('Visão geral', 'visao', /Aluno fictício 01/),
  { ...financeiro('Visão geral · glossário aberto', 'visao', /Aluno fictício 01/), preparar: comGlossarioAberto('financeiro') },
  financeiro('Cobranças', 'cobrancas', /Aluno fictício 01/),
  financeiro('Planos', 'planos', 'Plano fictício 1'),
  // Planos comerciais (redesenho de 15/12): a tabela sem planos, com muitos e o modal Novo plano aberto, medido por dentro.
  { ...financeiro('Planos · nenhum', 'planos', 'Nenhum plano comercial ainda'), api: rotasDoFinanceiroB([]) },
  { ...financeiro('Planos · muitos', 'planos', 'Plano fictício extra 1'), api: rotasDoFinanceiroB(MUITOS_PLANOS) },
  {
    ...financeiro('Planos · modal Novo plano', 'planos', 'Plano fictício 1'),
    // Sem exceção (Gustavo, 15/12): a prévia e Onde aparece numa coluna com a altura do conteúdo, que gruda no topo; a sobra fica no fim dela.
    modal: {
      seletor: '[role="dialog"]',
      abrir: async (page) => {
        await page.getByRole('button', { name: 'Novo plano' }).first().click();
        await page.getByRole('dialog', { name: 'Novo plano' }).getByText('Como aparece na inscrição').waitFor();
      },
    },
  },
  financeiro('Movimentações · Extrato', 'lancamentos', 'Lançamento fictício 01'),
  { ...financeiro('Movimentações · A pagar', 'lancamentos&parte=pagar', 'Conta fictícia a pagar 01'), api: { ...rotasDoFinanceiroB(), 'GET /financeiro/a-pagar': { corpo: CONTAS_A_PAGAR } } },
  financeiro('Movimentações · Contas', 'lancamentos&parte=contas', 'Onde cai cada recebimento'),
  financeiro('Movimentações · Resultado', 'lancamentos&parte=resultado', 'Ficou na consultoria'),
  financeiro('Lembretes', 'lembretes', 'Lembretes 3 dias antes, no dia e 3 dias depois do vencimento.'),
  financeiro('Recebimento', 'recebimento', 't***@exemplo.invalid'),

  // ---- Interessados: uma entrada por visão ----
  interessados('Lista', 'lista', 'Interessado fictício 01'),
  interessados('Kanban', 'kanban', 'Interessado fictício 01'),
  interessados('Indicadores', 'indicadores', '7 de 42 já viraram aluno'),
  { ...interessados('Indicadores · glossário aberto', 'indicadores', '7 de 42 já viraram aluno'), preparar: comGlossarioAberto('interessados') },
  // 14/12: o detalhe de uma inscrição pelo link direto, no modal largo (~1100 px), medido por dentro: as duas colunas
  // da aba Atendimento acabam juntas, com o último cartão de cada uma esticado até a base.
  {
    arquivo: 'treinador/interessados/[id]', nome: 'Interessados · Detalhe aberto', caminho: `/treinador/interessados/${INTERESSADO_ABERTO}`,
    api: ROTAS_INTERESSADOS, preparar: fixarHoje, pronta: 'Interessado fictício 01',
    modal: {
      seletor: '[role="dialog"]',
      abrir: async (page) => { await page.getByRole('dialog').getByRole('tabpanel', { name: /^Atendimento/ }).waitFor(); },
    },
  },

  // Editor de posts (24/12): a lista e o editor na aba Página e na mais curta, a Legenda (de 2560 em diante os três painéis ficam lado a lado, sem abas).
  { arquivo: 'treinador/posts/index', nome: 'Posts', caminho: '/treinador/posts', ...posts, eu: { ...posts.eu, agenteHabilitado: true }, pronta: '12 rascunhos guardados na consultoria.' },
  { arquivo: 'treinador/posts/[id]', nome: 'Posts · Novo', caminho: '/treinador/posts/novo', ...posts, pronta: 'Título da página',
    faixaAceitaEm: Object.fromEntries(['1920×1080', '2560×1080', '3440×1440'].flatMap((tela) => ['aberto', 'recolhido'].map((menu) => [`${tela} · ${menu}`, 'coluna das miniaturas de um post novo: só há uma página, e a coluna enche com as que forem incluídas']))) },
  { arquivo: 'treinador/posts/[id]', nome: 'Posts · Editor', caminho: `/treinador/posts/${POST_ABERTO.id}`, ...posts, pronta: 'Título da página' },
  { arquivo: 'treinador/posts/[id]', nome: 'Posts · Editor · Legenda', caminho: `/treinador/posts/${POST_ABERTO.id}`, ...posts, pronta: 'Título da página',
    depoisDeAbrir: async (page) => { if (page.viewportSize()!.width < 2560) await page.getByRole('tab', { name: 'Legenda' }).click(); } },
  { arquivo: 'treinador/vitrine/index', nome: 'Vitrine', caminho: '/treinador/vitrine', api: ROTAS_VITRINE, eu: { lojaHabilitada: true, marketplaceHabilitado: true }, pronta: 'Item fictício 01' },
  { arquivo: 'treinador/vitrine/perfil-profissional', nome: 'Perfil profissional', caminho: '/treinador/vitrine/perfil-profissional', eu: { lojaHabilitada: true, marketplaceHabilitado: true },
    api: { 'GET /perfil-profissional': { corpo: { id: 'f0000000-0000-4000-8000-000000000001', codigo: 'codigo-ficticio', publicado: false, nomePublico: 'Profissional Fictício', apresentacao: 'Apresentação fictícia.',
      formacao: 'Formação fictícia', especialidades: 'Musculação', atendeOnline: true, atendePresencial: false, cidade: null, uf: null, precoMensalCentavos: 20000, mostrarPlanos: true, avaliacaoInicial: null,
      whatsapp: '(45) 98888-7777', registroProfissional: 'CREF 000000-G/PR', verificacao: null, temFoto: false, fotoAtualizadaEm: null, temCapa: false, capaAtualizadaEm: null,
      oferta: [{ icone: 'TREINO', texto: 'Treino novo todo mês' }], planoDestacadoId: null, versao: 1 } }, 'GET /perfis-profissionais': { corpo: [] },
      'GET /perfil-profissional/previa': erroApi(503, 'Falha fictícia.', 'INDISPONIVEL'),
      'GET /perfil-profissional/planos': { corpo: [{ id: 'a0000000-0000-4000-8000-000000000001', nome: 'Acompanhamento', periodicidade: 'MENSAL', valorCentavos: 20000 }] } }, pronta: 'Nome que aparece' },
  { arquivo: 'treinador/vitrine/pagina-da-consultoria', nome: 'Página da consultoria', caminho: '/treinador/vitrine/pagina-da-consultoria', eu: { marketplaceHabilitado: true },
    api: { 'GET /vitrine/consultoria': { corpo: { publicada: true, codigo: 'codigo-ficticio', apresentacao: 'Apresentação fictícia.', especialidades: 'Musculação', atendeOnline: true, atendePresencial: false, cidade: null, uf: null,
      atendeDesde: 2020, mostrarAlunos: true, mostrarPreco: false, secoes: ['RESULTADOS', 'AVALIACOES', 'EQUIPE'], temCapa: false, capaAtualizadaEm: null, versao: 1 } },
      'GET /vitrine/consultoria/avaliacoes': { corpo: { notas: { media: 5, total: 1, porNota: [1, 0, 0, 0, 0] }, avaliacoes: [
        { id: 'a0000000-0000-4000-8000-000000000001', nota: 5, texto: 'Texto fictício da avaliação.', nome: 'Aluno', escolhida: true, atualizadaEm: '2026-12-20T12:00:00Z' }] } },
      'GET /vitrine/consultoria/resultados': { corpo: [] } }, pronta: 'Texto fictício da avaliação.' },
  { arquivo: 'treinador/whatsapp', nome: 'WhatsApp', caminho: '/treinador/whatsapp', api: ROTAS_WHATSAPP, pronta: 'Lembrete antes do vencimento' },
  { arquivo: 'treinador/marca/dominio-de-email', nome: 'Domínio de e-mail · sem domínio', caminho: '/treinador/marca/dominio-de-email', eu: { emailDominioProprioHabilitado: true },
    api: { 'GET /consultoria/dominio-de-email': { corpo: { configurado: false, registros: [] } } }, pronta: 'Seu domínio' },
  { arquivo: 'treinador/marca/dominio-de-email', nome: 'Domínio de e-mail · registros', caminho: '/treinador/marca/dominio-de-email', eu: { emailDominioProprioHabilitado: true },
    api: { 'GET /consultoria/dominio-de-email': { corpo: { configurado: true, dominio: 'envio.marcaficticia.com.br', endereco: 'contato', situacao: 'PENDENTE', verificacaoPedidaEm: null, versao: 0,
      registros: [{ finalidade: 'SPF', tipo: 'MX', nome: 'send.envio', valor: 'feedback-smtp.exemplo.invalid', prioridade: 10, verificado: false },
        { finalidade: 'DKIM', tipo: 'TXT', nome: 'resend._domainkey.envio', valor: 'p=CHAVEPUBLICAFICTICIA', prioridade: null, verificado: false }] } } }, pronta: 'Registros DNS' },
  { arquivo: 'treinador/equipe', nome: 'Equipe · Membros', caminho: '/treinador/equipe?aba=membros', api: ROTAS_EQUIPE, preparar: fixarHoje, pronta: 'Pessoa fictícia 02' },
  { arquivo: 'treinador/equipe', nome: 'Equipe · Perfis', caminho: '/treinador/equipe?aba=perfis', api: ROTAS_EQUIPE, preparar: fixarHoje, pronta: 'Estagiário' },
  // Página do perfil de acesso (11/12): editar, criar e editar com seções abertas (a matriz alinhada na largura toda).
  { arquivo: PERFIL, nome: 'Perfil · Editar', caminho: '/treinador/equipe/perfis/p-est', api: ROTAS_EQUIPE, pronta: (page) => page.getByRole('heading', { name: 'Editar perfil' }) },
  { arquivo: PERFIL, nome: 'Perfil · Novo', caminho: '/treinador/equipe/perfis/novo', api: ROTAS_EQUIPE, pronta: (page) => page.getByRole('heading', { name: 'Novo perfil' }) },
  { arquivo: PERFIL, nome: 'Perfil · Editar (seções abertas)', caminho: '/treinador/equipe/perfis/p-est?secao=Alunos,Planos,Conte%C3%BAdo,Consultoria', api: ROTAS_EQUIPE, pronta: 'Criar e editar perfis' },
  { arquivo: 'treinador/auditoria', nome: 'Auditoria', caminho: '/treinador/auditoria', api: ROTAS_AUDITORIA, preparar: fixarHoje, pronta: /Pessoa fictícia 01/, faixaAceita: AUDITORIA_PAINEL },
  { arquivo: 'treinador/satisfacao', nome: 'Satisfação', caminho: '/treinador/satisfacao', api: ROTAS_SATISFACAO, preparar: fixarHoje, pronta: 'Aluno Fictício 01' },
  // 14/12: os outros dois estados da tela (o passo a passo com a prévia do aluno e a configurada sem respostas no período).
  { arquivo: 'treinador/satisfacao', nome: 'Satisfação · Não configurada', caminho: '/treinador/satisfacao', api: ROTAS_SATISFACAO_NAO_CONFIGURADA, preparar: fixarHoje, pronta: 'Peça a primeira avaliação' },
  { arquivo: 'treinador/satisfacao', nome: 'Satisfação · Configurar aberto', caminho: '/treinador/satisfacao', api: ROTAS_SATISFACAO, preparar: fixarHoje, pronta: 'Aluno Fictício 01',
    depoisDeAbrir: (page) => page.getByRole('button', { name: 'Configurar pesquisa' }).click() },
  { arquivo: 'treinador/satisfacao', nome: 'Satisfação · Sem respostas', caminho: '/treinador/satisfacao', api: ROTAS_SATISFACAO_SEM_RESPOSTAS, preparar: fixarHoje, pronta: 'Sem respostas no período' },
  { arquivo: 'treinador/automacoes', nome: 'Automações · Para revisar', caminho: '/treinador/automacoes', api: ROTAS_AUTOMACOES, pronta: 'Aluno Fictício 01' },
  { arquivo: 'treinador/automacoes', nome: 'Automações · Regras', caminho: '/treinador/automacoes?aba=regras', api: ROTAS_AUTOMACOES, pronta: 'Pergunta da semana' },
  { arquivo: 'treinador/automacoes', nome: 'Automações · Histórico', caminho: '/treinador/automacoes?aba=historico', api: ROTAS_AUTOMACOES, pronta: 'Aluno Fictício 04' },
  { arquivo: 'treinador/mensagens', nome: 'Mensagens', caminho: '/treinador/mensagens', api: servidorDeConversas().rotas, eu: COM_MENSAGENS, preparar: fixarHoje, pronta: 'Ana Fictícia',
    faixaAceita: 'a coluna da conversa espera a escolha na lista ao lado, como o cliente de mensagens que a pessoa já usa' },
  { arquivo: 'treinador/mensagens', nome: 'Mensagens · conversa aberta', caminho: '/treinador/mensagens', api: servidorDeConversas().rotas, eu: COM_MENSAGENS, preparar: fixarHoje, pronta: 'Ana Fictícia',
    depoisDeAbrir: async (page) => {
      await page.getByRole('button', { name: new RegExp(`^${ANA.nome}`) }).click();
      await page.getByText('Vi sim, obrigada!').waitFor();
      // Balões à esquerda e à direita não são colunas: a última mensagem é de um lado só.
      await page.getByTestId('mensagens-da-conversa').locator('> div').evaluate((el) => el.setAttribute('data-colunas-livres', ''));
    },
    faixaAceita: 'fundo do chat: a mensagem recebida fica à esquerda e a enviada à direita, com largura de leitura no balão' },
  { arquivo: 'treinador/contratos', nome: 'Contratos', caminho: '/treinador/contratos', api: ROTAS_CONTRATOS, pronta: 'Aluno fictício 01' },
  // Modelos e regras (14/12): com modelos (lista e prazo lado a lado, mesma altura) e sem nenhum (os pontos de partida em cartões).
  { arquivo: 'treinador/contratos', nome: 'Contratos · Modelos e regras', caminho: '/treinador/contratos', api: ROTAS_CONTRATOS, pronta: 'Aluno fictício 01', eu: COM_CONTRATO_ALTERAR,
    depoisDeAbrir: async (page) => { await page.getByRole('tab', { name: 'Modelos e regras' }).click(); await page.getByText('Modelo de contrato fictício 01').first().waitFor(); } },
  { arquivo: 'treinador/contratos', nome: 'Contratos · Modelos e regras (sem modelos)', caminho: '/treinador/contratos', api: { ...ROTAS_CONTRATOS, 'GET /contratos/modelos': { corpo: [] } }, eu: COM_CONTRATO_ALTERAR,
    pronta: 'Aluno fictício 01',
    depoisDeAbrir: async (page) => { await page.getByRole('tab', { name: 'Modelos e regras' }).click(); await page.getByRole('group', { name: 'Em branco' }).waitFor(); } },
  // Editor de modelo de contrato (14/12, pedido B): as três colunas do Editar layout (`ui/editor/TresColunasDoDocumento`), até a base.
  { arquivo: 'treinador/contratos', nome: 'Contratos · Editar modelo', caminho: '/treinador/contratos', api: ROTAS_CONTRATOS, eu: COM_CONTRATO_ALTERAR,
    abrir: async (page) => {
      await page.getByRole('tab', { name: 'Modelos e regras' }).click();
      await page.getByRole('button', { name: 'Editar modelo Modelo de contrato fictício 01' }).click();
    },
    pronta: (page) => page.getByRole('heading', { level: 1, name: 'Editar modelo de contrato' }),
    faixaAceitaEm: { '3440×1440 · aberto': EDITOR_NA_ALTURA, '3440×1440 · recolhido': EDITOR_NA_ALTURA } },
  { arquivo: 'treinador/layouts', nome: 'Layouts', caminho: '/treinador/layouts', api: ROTAS_LAYOUTS, eu: { permissoes: [...ACESSO_TOTAL, 'LAYOUT_LER', 'LAYOUT_ALTERAR'] }, pronta: 'Layout fictício 01' },
  // Editar layout (11/12): estado da lista, aberto pela linha. Um por tipo de envio (as três colunas de cada um). A faixa
  // interna aceita é só onde ela aparece (telas altas); a medida das colunas (mesma base) e a da sobra seguem valendo.
  ...([['WhatsApp', '01', ['1920×1080', '2560×1080', '3440×1440']], ['E-mail', '02', ['3440×1440']], ['Impressão', '04', ['3440×1440']]] as const)
    .map(([envio, n, telasAltas]): RotaDoPainel => ({
      arquivo: 'treinador/layouts', nome: `Layouts · Editar (${envio})`, caminho: '/treinador/layouts', api: ROTAS_LAYOUTS,
      eu: { permissoes: [...ACESSO_TOTAL, 'LAYOUT_LER', 'LAYOUT_ALTERAR'] },
      abrir: (page) => page.getByRole('button', { name: `Abrir layout Layout fictício ${n}` }).click(),
      pronta: (page) => page.getByRole('heading', { level: 1, name: 'Editar layout' }),
      faixaAceitaEm: Object.fromEntries(telasAltas.flatMap((tela) => (['aberto', 'recolhido'] as const).map((menu) => [`${tela} · ${menu}`, EDITOR_NA_ALTURA]))),
    })),
  { arquivo: 'treinador/documentos', nome: 'Documentos', caminho: '/treinador/documentos', pronta: 'Minimalista' },
  { arquivo: 'treinador/documentos/personalizar', nome: 'Documentos · Personalizar', caminho: '/treinador/documentos/personalizar', pronta: /Cor de destaque|Cores/,
    faixaAceita: 'margem branca da folha A4 da prévia (o papel como sai no PDF) e o vão entre folhas; a margem não encolhe sem mudar o documento' },

  // ---- Importação ----
  { arquivo: 'treinador/importacao/index', nome: 'Importação', caminho: '/treinador/importacao', api: ROTAS_IMPORTACAO, preparar: fixarHoje, pronta: 'planilha-ficticia-01.xlsx' },
  { arquivo: 'treinador/importacao/nova', nome: 'Importação · Nova', caminho: '/treinador/importacao/nova', api: ROTAS_IMPORTACAO, pronta: 'XLSX ou CSV · até 900 KB' },
  { arquivo: 'treinador/importacao/assistida', nome: 'Importação · Assistida', caminho: '/treinador/importacao/assistida', api: ROTAS_IMPORTACAO, preparar: fixarHoje, pronta: '1 · Arquivos' },
  // 10/12: o endereço antigo do dicionário redireciona para a aba dele na Importação (é ela que se mede aqui).
  { arquivo: 'treinador/importacao/dicionario', nome: 'Importação · Dicionário', caminho: '/treinador/importacao/dicionario', api: ROTAS_IMPORTACAO, pronta: 'Termo fictício 01' },
  { arquivo: 'treinador/importacao/index', nome: 'Importação · Aba Planilha completa', caminho: '/treinador/importacao?aba=planilha-completa', api: ROTAS_IMPORTACAO, pronta: 'Importar planilha completa' },
  { arquivo: 'treinador/importacao/planilha-completa', nome: 'Importação · Planilha completa', caminho: '/treinador/importacao/planilha-completa', api: ROTAS_IMPORTACAO, pronta: /Ao continuar, a planilha é lida/ },
];
