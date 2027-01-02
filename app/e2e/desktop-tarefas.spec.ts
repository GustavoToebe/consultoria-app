import { expect, test, type Page, type Route } from '@playwright/test';

import type { AlunoDetalhe, PessoaDaTarefa, Tarefa, TarefaNova } from '../src/api/tipos';
import { hojeEmBrasilia } from '../src/dominio/agendaPresencial';
import { somarDias } from '../src/dominio/formatos';
import { ALUNO, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { simularTauri } from './tauri-falso';

/**
 * Tarefas do treinador no app de computador (Tauri simulado), com uma API de tarefas que guarda estado como a de verdade: a tela
 * relê a lista depois de cada escrita. `CAPTURAS=<pasta>` grava as telas. Só dados fictícios.
 */
const HOJE = hojeEmBrasilia();
const LUCAS: PessoaDaTarefa = { tipo: 'ALUNO', id: 'a0000000-0000-4000-8000-000000000002', nome: 'Lucas Fictício' };
const MARINA: PessoaDaTarefa = { tipo: 'INTERESSADO', id: 'f0000000-0000-4000-8000-000000000001', nome: 'Marina Fictícia' };
const PERMISSOES = [...new Set([...PERMISSOES_TREINADOR, 'ALUNO_LER', 'INSCRICAO_LER'])];

const tarefa = (id: string, titulo: string, extra: Partial<Tarefa> = {}): Tarefa => ({
  id, titulo, observacao: null, data: null, hora: null, repeticao: 'NUNCA', diasDaSemana: [], pessoa: null, concluidaEm: null, versao: 0, ...extra,
});
const LISTA: Tarefa[] = [
  tarefa('t1', 'Retornar o contato', { data: somarDias(HOJE, -1), pessoa: MARINA }),
  tarefa('t2', 'Revisar o treino antes da viagem', { data: HOJE, hora: '18:00', pessoa: LUCAS }),
  tarefa('t3', 'Conferir as atualizações da semana', { data: somarDias(HOJE, 3), repeticao: 'SEMANAL', diasDaSemana: ['MONDAY'] }),
  tarefa('t4', 'Separar as fotos da avaliação', { pessoa: { tipo: 'ALUNO', id: null, nome: null } }),
  tarefa('t5', 'Mandar o contrato', { data: HOJE, concluidaEm: new Date().toISOString() }),
];

interface Pedido { metodo: string; caminho: string; corpo: (TarefaNova & { versao?: number }) | null }
interface ApiDeTarefas { lista: Tarefa[]; pedidos: Pedido[]; falhas: { status: number; corpo: unknown }[] }

/** Faz o que a API faz: `pedidoId` repetido não cria outra, concluir a que repete cria a próxima e reabrir a apaga. */
async function simularTarefas(page: Page, lista: Tarefa[]): Promise<ApiDeTarefas> {
  const api: ApiDeTarefas = { lista: structuredClone(lista), pedidos: [], falhas: [] };
  const porPedido = new Map<string, string>();
  const pessoaDo = (c: TarefaNova, atual: PessoaDaTarefa | null): PessoaDaTarefa | null => (c.alunoId ? LUCAS : c.inscricaoId ? MARINA : atual && !atual.id ? atual : null);
  const dadosDo = (c: TarefaNova) => ({
    titulo: c.titulo, observacao: c.observacao ?? null, data: c.data ?? null, hora: c.hora ?? null, repeticao: c.repeticao ?? 'NUNCA' as const, diasDaSemana: c.diasDaSemana ?? [],
  });
  const responder = (rota: Route, corpo: unknown, status = 200) => rota.fulfill({ status, contentType: 'application/json', body: JSON.stringify(corpo) });
  await page.route(/\/api\/tarefas(\/|$)/, async (rota) => {
    const pedido = rota.request();
    const [, , , id, acao] = new URL(pedido.url()).pathname.split('/');
    const metodo = pedido.method();
    const corpo = pedido.postDataJSON() as Pedido['corpo'];
    api.pedidos.push({ metodo, caminho: [id, acao].filter(Boolean).join('/'), corpo });
    const falha = api.falhas.length && (metodo !== 'GET' || api.falhas[0].status === 500) ? api.falhas.shift() : undefined;
    if (falha) return responder(rota, falha.corpo, falha.status);
    if (metodo === 'GET') return responder(rota, api.lista);
    if (!id) {
      const existente = api.lista.find((t) => t.id === porPedido.get(corpo!.pedidoId));
      if (existente) return responder(rota, existente);
      const nova = { ...tarefa(`n${api.lista.length}`, ''), ...dadosDo(corpo!), pessoa: pessoaDo(corpo!, null) };
      porPedido.set(corpo!.pedidoId, nova.id);
      api.lista.push(nova);
      return responder(rota, nova);
    }
    const t = api.lista.find((x) => x.id === id)!;
    if (acao === 'concluir') {
      t.concluidaEm = new Date().toISOString();
      if (t.repeticao !== 'NUNCA') api.lista.push({ ...t, id: `${id}-proxima`, concluidaEm: null, data: somarDias(t.data!, 7) });
    } else if (acao === 'reabrir') {
      t.concluidaEm = null;
      api.lista = api.lista.filter((x) => x.id !== `${id}-proxima`);
    } else {
      if (corpo!.versao !== t.versao) return responder(rota, { codigo: 'CONFLITO_EDICAO', mensagem: 'Esta tarefa foi alterada em outra janela. Recarregue para ver a versão atual.' }, 409);
      Object.assign(t, dadosDo(corpo!), { pessoa: pessoaDo(corpo!, t.pessoa), versao: t.versao + 1 });
    }
    return responder(rota, t);
  });
  return api;
}

const FICHA: AlunoDetalhe = {
  id: LUCAS.id!, nome: LUCAS.nome!, email: ALUNO.email, telefone: null, objetivo: null, ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null,
  anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, cadastroAlteradoEm: null, ultimoAcesso: null, ultimoPlanoPublicado: null,
};

async function abrir(page: Page, { largura = 1280, tema = 'CLARO' as 'CLARO' | 'ESCURO', lista = LISTA, caminho = '/treinador/tarefas', desktop = true, falhas = [] as ApiDeTarefas['falhas'], antesDeAbrir = async () => {} } = {}) {
  await page.setViewportSize({ width: largura, height: 800 });
  const api = await sessao(page, TREINADOR, { permissoes: PERMISSOES });
  if (desktop) await simularTauri(page, api, tema);
  const { errosDaPagina } = await simularApi(page, {
    ...api,
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /alunos': { corpo: { itens: [{ id: LUCAS.id, nome: LUCAS.nome, ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null }], total: 1 } },
    'GET /inscricoes': { corpo: { itens: [{ id: MARINA.id, nome: MARINA.nome, whatsapp: '(45) 90000-0000' }], total: 1 } },
    [`GET /alunos/${LUCAS.id}`]: { corpo: FICHA },
    ...Object.fromEntries(['pesos', 'lesoes', 'pastas', 'execucoes', 'agua', 'planos-dieta'].map((parte) => [`GET /alunos/${LUCAS.id}/${parte}`, { corpo: [] }])),
    [`GET /alunos/${LUCAS.id}/atividade-recente`]: { corpo: { itens: [] } },
  });
  const tarefas = await simularTarefas(page, lista);
  tarefas.falhas.push(...falhas);
  await antesDeAbrir();
  await page.goto(caminho);
  return { tarefas, errosDaPagina };
}

const foto = async (page: Page, nome: string) => {
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/item32-${nome}.png`, animations: 'disabled' });
};
const campo = (page: Page) => page.getByRole('textbox', { name: 'Nova tarefa' });
const linha = (page: Page, titulo: string) => page.getByRole('listitem').filter({ hasText: titulo });
const folha = (page: Page, nome = 'Tarefa') => page.getByRole('dialog', { name: nome, exact: true });
const escritas = (api: ApiDeTarefas) => api.pedidos.filter((p) => p.metodo !== 'GET');
/** Pelo cartão: em 390 px a barra da janela (mínimo de 1024 no programa) já passa da largura por conta própria. */
const semRolagemLateral = (page: Page) => expect.poll(() => page.getByTestId('cartao').evaluate((c) => c.scrollWidth <= c.clientWidth && c.getBoundingClientRect().right <= innerWidth)).toBe(true);

for (const largura of [390, 1280, 1366]) {
  test(`a lista por quando, criar com Enter, concluir e desfazer (${largura} px)`, async ({ page }) => {
    const { tarefas, errosDaPagina } = await abrir(page, { largura });
    await expect(page.getByRole('heading', { level: 1, name: 'Tarefas' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Atrasada', 'Hoje', 'Depois', 'Sem data', 'Concluídas · 1']);
    await semRolagemLateral(page);
    await foto(page, `lista-${largura}`);

    await campo(page).fill('Comprar elásticos');
    await campo(page).press('Enter');
    await expect(linha(page, 'Comprar elásticos')).toBeVisible();
    await expect(campo(page)).toHaveValue('');
    await expect(campo(page)).toBeFocused();
    expect(escritas(tarefas)).toHaveLength(1);

    await page.getByRole('checkbox', { name: 'Concluir Retornar o contato' }).click();
    await expect(page.getByText('Tarefa concluída.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Concluídas · 2' })).toBeVisible();
    // A linha saiu do lugar: o foco vai à bolinha seguinte.
    await expect(page.getByRole('checkbox', { name: 'Concluir Revisar o treino antes da viagem' })).toBeFocused();
    await foto(page, `desfazer-${largura}`);
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(page.getByRole('checkbox', { name: 'Concluir Retornar o contato' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Concluídas · 1' })).toBeVisible();

    await page.getByRole('button', { name: /^Concluídas/ }).click();
    await page.getByRole('checkbox', { name: 'Reabrir Mandar o contrato' }).click();
    await expect(page.getByRole('checkbox', { name: 'Concluir Mandar o contrato' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`criar com repetição e editar (${largura} px)`, async ({ page }) => {
    const { tarefas } = await abrir(page, { largura, lista: [] });
    await expect(page.getByText('Nenhuma tarefa', { exact: true })).toBeVisible();
    await foto(page, `vazia-${largura}`);
    await campo(page).fill('Conferir as cargas');
    await page.getByRole('button', { name: 'Mais opções da nova tarefa' }).click();
    const nova = folha(page, 'Nova tarefa');
    await expect(nova.getByRole('textbox', { name: 'Título' })).toHaveValue('Conferir as cargas');
    await foto(page, `folha-nova-${largura}`);

    await nova.getByRole('button', { name: /^Pessoa: / }).click();
    await nova.getByRole('button', { name: /^Aluno: / }).click();
    await page.getByRole('radio', { name: LUCAS.nome! }).click();
    await nova.getByRole('button', { name: 'Fechar aluno' }).click();
    await nova.getByRole('button', { name: /^Repetir: Não repete/ }).click();
    await nova.getByRole('radio', { name: 'Toda semana' }).click();
    for (const marcado of await nova.getByRole('checkbox', { checked: true }).all()) await marcado.click();
    await nova.getByRole('button', { name: 'Salvar' }).click();
    await expect(nova.getByText('Escolha ao menos um dia da semana.')).toBeVisible();
    await expect(nova.getByRole('checkbox').first()).toBeFocused();
    await nova.getByRole('checkbox', { name: 'Segunda-feira' }).click();
    await nova.getByRole('checkbox', { name: 'Quarta-feira' }).click();
    await expect(nova.getByText('Escolha ao menos um dia da semana.')).toBeHidden();
    await nova.getByRole('button', { name: /^Quando: Hoje/ }).click();
    await nova.getByLabel('Hora', { exact: true }).fill('1830');
    await foto(page, `folha-aberta-${largura}`);
    await nova.getByRole('button', { name: 'Salvar' }).click();
    await expect(nova).toBeHidden();
    await expect(linha(page, 'Conferir as cargas')).toContainText('18:30');
    await expect(campo(page)).toHaveValue('');
    expect(escritas(tarefas)[0].corpo).toMatchObject({
      titulo: 'Conferir as cargas', data: HOJE, hora: '18:30', repeticao: 'SEMANAL', diasDaSemana: ['MONDAY', 'WEDNESDAY'], alunoId: LUCAS.id, inscricaoId: null,
    });

    await page.getByRole('button', { name: /^Abrir Conferir as cargas/ }).click();
    const aberta = folha(page);
    await expect(aberta.getByRole('button', { name: /^Repetir: Toda semana: Seg e Qua/ })).toBeVisible();
    await foto(page, `folha-editar-${largura}`);
    await aberta.getByRole('button', { name: /^Repetir: / }).click();
    await aberta.getByRole('radio', { name: 'Todo mês' }).click();
    await aberta.getByRole('button', { name: 'Salvar' }).click();
    await expect(aberta).toBeHidden();
    expect(escritas(tarefas)[1].corpo).toMatchObject({ repeticao: 'MENSAL', diasDaSemana: [], alunoId: LUCAS.id, versao: 0 });
  });
}

test('falha ao criar mantém o texto e a nova tentativa leva o mesmo pedidoId', async ({ page }) => {
  const { tarefas } = await abrir(page, { lista: [] });
  await campo(page).press('Enter');
  await expect(page.getByText('Escreva o que precisa ser feito.')).toBeVisible();
  await campo(page).fill('Ligar para o fornecedor');
  tarefas.falhas.push({ status: 503, corpo: { mensagem: 'Serviço indisponível. Tente de novo.' } });
  await campo(page).press('Enter');
  await expect(page.getByText('O servidor teve um problema. Tente de novo.')).toBeVisible();
  await expect(campo(page)).toHaveValue('Ligar para o fornecedor');
  await foto(page, 'erro-ao-criar-1280');
  await campo(page).press('Enter');
  await expect(linha(page, 'Ligar para o fornecedor')).toHaveCount(1);
  const [primeiro, segundo] = escritas(tarefas);
  expect(segundo.corpo!.pedidoId).toBe(primeiro.corpo!.pedidoId);
});

test('concluir a que repete traz a próxima, e Desfazer a tira', async ({ page }) => {
  await abrir(page);
  await page.getByRole('checkbox', { name: 'Concluir Conferir as atualizações da semana' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Concluídas · 2' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Concluir Conferir as atualizações da semana' })).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Concluídas · 1' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Concluir Conferir as atualizações da semana' })).toHaveCount(1);
});

test('falha ao concluir devolve a bolinha e avisa', async ({ page }) => {
  const { tarefas } = await abrir(page);
  await expect(linha(page, 'Revisar o treino')).toBeVisible();
  tarefas.falhas.push({ status: 503, corpo: { mensagem: 'Serviço indisponível.' } });
  const bolinha = page.getByRole('checkbox', { name: 'Concluir Revisar o treino antes da viagem' });
  await bolinha.click();
  await expect(page.getByText(/Não deu para concluir a tarefa/)).toBeVisible();
  await expect(bolinha).not.toBeChecked();
});

test('a pessoa com acesso é um link; sem acesso, só o tipo, e salvar mantém o vínculo', async ({ page }) => {
  const { tarefas } = await abrir(page);
  await expect(linha(page, 'Revisar o treino').getByRole('link', { name: LUCAS.nome! })).toHaveAttribute('href', `/treinador/alunos/${LUCAS.id}`);
  await expect(linha(page, 'Retornar o contato').getByRole('link', { name: MARINA.nome! })).toHaveAttribute('href', `/treinador/interessados/${MARINA.id}`);
  const semAcesso = linha(page, 'Separar as fotos');
  await expect(semAcesso).toContainText('Aluno');
  await expect(semAcesso.getByRole('link')).toHaveCount(0);
  await page.getByRole('button', { name: /^Abrir Separar as fotos/ }).click();
  await folha(page).getByRole('button', { name: /^Aluno: Aluno sem acesso/ }).click();
  await expect(folha(page).getByText('Você não tem mais acesso a esta pessoa.')).toBeVisible();
  await expect(folha(page).getByRole('button', { name: /^Tirar/ })).toHaveCount(0);
  await folha(page).getByRole('textbox', { name: 'Observação (opcional)' }).fill('As três poses');
  await folha(page).getByRole('button', { name: 'Salvar' }).click();
  await expect(folha(page)).toBeHidden();
  expect(escritas(tarefas)[0].corpo).toMatchObject({ observacao: 'As três poses', alunoId: null, inscricaoId: null });
  await expect(semAcesso).toContainText('Aluno');

  // Dá para trocar por outra pessoa; tirar a escolhida volta ao vínculo de antes, e salvar com ela grava a nova.
  await page.getByRole('button', { name: /^Abrir Separar as fotos/ }).click();
  await folha(page).getByRole('button', { name: /^Aluno: Aluno sem acesso/ }).click();
  const escolher = async () => {
    await folha(page).getByRole('button', { name: 'Aluno: Escolher aluno. Escolher.' }).click();
    await page.getByRole('radio', { name: LUCAS.nome! }).click();
  };
  await escolher();
  await folha(page).getByRole('button', { name: 'Tirar aluno' }).click();
  await expect(folha(page).getByText('Você não tem mais acesso a esta pessoa.')).toBeVisible();
  await escolher();
  await folha(page).getByRole('button', { name: 'Salvar' }).click();
  await expect(folha(page)).toBeHidden();
  expect(escritas(tarefas)[1].corpo).toMatchObject({ alunoId: LUCAS.id, inscricaoId: null, versao: 1 });
});

test('sem conexão: a lista continua, criar e concluir falham sem perder nada', async ({ page }) => {
  await abrir(page);
  await expect(linha(page, 'Revisar o treino')).toBeVisible();
  await page.route(/\/api\/tarefas(\/|$)/, (rota) => rota.abort('internetdisconnected'));
  await campo(page).fill('Anotar sem rede');
  await campo(page).press('Enter');
  await expect(page.getByTestId('cartao').getByText(/conex|internet/i)).toBeVisible();
  await expect(campo(page)).toHaveValue('Anotar sem rede');
  await page.getByRole('checkbox', { name: 'Concluir Revisar o treino antes da viagem' }).click();
  await expect(page.getByText(/Não deu para concluir a tarefa/)).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Concluir Revisar o treino antes da viagem' })).not.toBeChecked();
  await foto(page, 'sem-conexao-1280');
});

test('a primeira carga mostra o esqueleto, sem o vazio', async ({ page }) => {
  let soltar = () => {};
  const espera = new Promise<void>((r) => { soltar = r; });
  await abrir(page, { antesDeAbrir: () => page.route(/\/api\/tarefas$/, async (rota) => { await espera; await rota.fallback(); }) });
  await expect(page.getByLabel('Carregando tarefas')).toBeVisible();
  await expect(page.getByLabel('Carregando tarefas').locator('..')).not.toHaveCSS('opacity', '0');
  await expect(page.getByText('Nenhuma tarefa', { exact: true })).toHaveCount(0);
  await foto(page, 'carregando-1280');
  soltar();
  await expect(linha(page, 'Retornar o contato')).toBeVisible();
});

test('alterada em outra janela: mostra o conflito e carrega a versão atual', async ({ page }) => {
  const { tarefas } = await abrir(page);
  await page.getByRole('button', { name: /^Abrir Retornar o contato/ }).click();
  Object.assign(tarefas.lista[0], { titulo: 'Retornar o contato às 10h', versao: 3 });
  await folha(page).getByRole('textbox', { name: 'Título' }).fill('Outro título');
  await folha(page).getByRole('button', { name: 'Salvar' }).click();
  await expect(folha(page).getByText(/alterada em outra janela/)).toBeVisible();
  await foto(page, 'conflito-1280');
  await folha(page).getByRole('button', { name: 'Carregar a versão atual' }).click();
  await expect(folha(page).getByRole('textbox', { name: 'Título' })).toHaveValue('Retornar o contato às 10h');
  await folha(page).getByRole('button', { name: 'Salvar' }).click();
  await expect(folha(page)).toBeHidden();
  expect(escritas(tarefas).at(-1)!.corpo!.versao).toBe(3);
});

test('fechar a folha com alteração pergunta antes', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: /^Abrir Retornar o contato/ }).click();
  await folha(page).getByRole('textbox', { name: 'Título' }).fill('Outro');
  await folha(page).getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(folha(page)).toBeHidden();
  await expect(linha(page, 'Retornar o contato')).toBeVisible();
});

test('erro ao carregar tem como tentar de novo', async ({ page }) => {
  const erro = { status: 500, corpo: { mensagem: 'Erro interno.' } };
  const { tarefas } = await abrir(page, { falhas: Array.from({ length: 20 }, () => erro) });
  await expect(page.getByText(/Não deu para carregar as tarefas/)).toBeVisible();
  await foto(page, 'erro-ao-carregar-1280');
  tarefas.falhas.length = 0;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(linha(page, 'Retornar o contato')).toBeVisible();
});

for (const largura of [390, 1280]) {
  test(`tema escuro, com título longo e cinco atrasadas (${largura} px)`, async ({ page }) => {
    const longo = `${'Conferir com o aluno cada exercício trocado na última atualização '.repeat(3)}${'x'.repeat(5)}`.slice(0, 200);
    const lista = [...LISTA, ...Array.from({ length: 4 }, (_, i) => tarefa(`a${i}`, i ? `Atrasada ${i}` : longo, { data: somarDias(HOJE, -3 - i), repeticao: i ? 'NUNCA' : 'DIARIA', pessoa: LUCAS }))];
    await abrir(page, { largura, tema: 'ESCURO', lista });
    await expect(page.getByRole('heading', { level: 2, name: 'Atrasadas' })).toBeVisible();
    await semRolagemLateral(page);
    await foto(page, `escuro-${largura}`);
    await page.getByRole('button', { name: /^Abrir Revisar o treino/ }).click();
    await folha(page).getByRole('button', { name: /^Quando: / }).click();
    await foto(page, `escuro-folha-${largura}`);
  });

  test(`"Criar tarefa" na ficha abre com o aluno (${largura} px)`, async ({ page }) => {
    const { tarefas } = await abrir(page, { largura, caminho: `/treinador/alunos/${LUCAS.id}`, lista: [] });
    await page.getByRole('button', { name: 'Criar tarefa' }).click();
    const nova = folha(page, 'Nova tarefa');
    await expect(nova.getByRole('button', { name: `Aluno: ${LUCAS.nome}. Aluno` })).toBeVisible();
    await foto(page, `ficha-${largura}`);
    await nova.getByRole('button', { name: 'Cancelar' }).click();
    await foto(page, `ficha-botao-${largura}`);
    await page.getByRole('button', { name: 'Criar tarefa' }).click();
    await nova.getByRole('textbox', { name: 'Título' }).fill('Enviar a avaliação');
    await nova.getByRole('textbox', { name: 'Título' }).press('Enter');
    await expect(page.getByText('Tarefa criada.')).toBeVisible();
    expect(escritas(tarefas)[0].corpo).toMatchObject({ titulo: 'Enviar a avaliação', alunoId: LUCAS.id });
    await page.getByRole('button', { name: 'Ver tarefas' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Tarefas' })).toBeVisible();
    await expect(linha(page, 'Enviar a avaliação')).toBeVisible();
  });
}

test('o menu do app de computador leva às tarefas', async ({ page }) => {
  await abrir(page, { caminho: '/treinador/ajuda' });
  await page.getByRole('link', { name: 'Tarefas', exact: true }).click();
  await expect(page).toHaveURL(/\/treinador\/tarefas$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Tarefas' })).toBeVisible();
});

test('no navegador não há menu, rota, botão na ficha nem chamada a /tarefas', async ({ page }) => {
  const { tarefas } = await abrir(page, { desktop: false });
  await expect(page).toHaveURL(/\/treinador$/);
  await expect(page.getByRole('link', { name: 'Alunos', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Tarefas', exact: true })).toHaveCount(0);
  await page.goto(`/treinador/alunos/${LUCAS.id}`);
  await expect(page.getByRole('heading', { level: 1, name: LUCAS.nome! })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Criar tarefa' })).toHaveCount(0);
  expect(tarefas.pedidos).toEqual([]);
});
