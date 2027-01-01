import { expect, test, type Locator, type Page } from '@playwright/test';

import type { EntregaDeAutomacao } from '../src/api/automacoes';
import type { PlanoResponse } from '../src/api/financeiroTipos';
import type { AlunoDetalhe, Receita } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';
import { estadoDoResponsavel, estadoFinanceiro, rotasDoFinanceiro, rotasDoResponsavel } from './financeiro-falso';
import { ROTAS_AUTOMACOES } from './sem-faixa-vazia/dados-b/automacoes';

/**
 * Menos cliques, PRs 5 e 10 (01/01, `docs/planos/menos-cliques.md`): cadastrar e liberar o aluno numa folha só, e enviar os avisos das
 * Automações de uma vez. Cada caminho é percorrido dos dois jeitos no mesmo app e `contador` conta os toques (digitar não conta).
 * Relógio em 19/10/2026; só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const LARGURAS = [390, 1366];
const altura = (largura: number) => (largura < 768 ? 844 : 768);

function contador() {
  let n = 0;
  return { toque: async (alvo: Locator) => { await alvo.click(); n += 1; }, total: () => n };
}
const TABELA: string[] = [];
const anotar = (caminho: string, largura: number, antes: number, depois: number) => {
  TABELA.push(`| ${caminho} | ${largura} | ${antes} | ${depois} |`);
  expect(depois).toBeLessThan(antes);
};
test.afterAll(() => { if (TABELA.length) console.log(`\n${TABELA.join('\n')}`); });

async function capturar(page: Page, nome: string) {
  const pasta = process.env.SWARM_CAPTURAS_DIR;
  if (pasta) await page.screenshot({ path: `${pasta}/item23b-${nome}.png`, animations: 'disabled' });
}
type Tema = 'CLARO' | 'ESCURO' | 'AREIA' | 'ALTO_CONTRASTE';
const usarTema = (page: Page, tema: Tema) =>
  page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(t === 'ALTO_CONTRASTE' ? { tema: 'CLARO', contraste: 'ALTO' } : { tema: t })), [TREINADOR.id, tema] as const);
/** O WhatsApp não é aberto de verdade: só se guarda o endereço. */
const semAbrirJanelas = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { __abertas: string[] };
  w.__abertas = [];
  window.open = ((url?: string | URL) => { w.__abertas.push(String(url)); return null; }) as typeof window.open;
});
const abertas = (page: Page) => page.evaluate(() => (window as unknown as { __abertas: string[] }).__abertas.map(decodeURIComponent));
const semRolagemHorizontal = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

// ---------- PR 5: cadastrar e liberar ----------

const ID = 'a0000000-0000-4000-8000-000000000510';
const TUDO = [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_APLICAR', 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR', 'PASTA_ALTERAR', 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'];
const NOVO: AlunoDetalhe = {
  id: ID, nome: 'Aluna Nova Fictícia', email: 'nova@exemplo.test', telefone: '(45) 99999-8888', objetivo: null, cpf: null, endereco: null, dataNascimento: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 0, diasAtualizacao: null, anonimizado: false, emailDeAcesso: 'nova@exemplo.test',
  aguardandoPrimeiroAcesso: false, temSenhaDefinida: false,
};
const SEM_ACESSO: Partial<AlunoDetalhe> = { email: null, temAcesso: false, emailDeAcesso: null };
const PLANO: PlanoResponse = {
  id: 'b0000000-0000-4000-8000-000000000510', nome: 'Plano Mensal', valorCentavos: 39_700, periodicidade: 'MENSAL', arquivado: false,
  criadoEm: '2026-10-01T12:00:00Z', versao: 0, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null, incluiTreino: true, incluiDieta: true,
};
const PACOTE: Receita = {
  id: '30000000-0000-4000-8000-000000000510', tipo: 'PASTA_PLANO', origem: 'CONSULTORIA', nome: 'Pacote de início', descricao: 'Treino e dieta para começar.', ordem: 1, pastaId: null, versao: 1,
  conteudo: { planos: [{ titulo: 'Semana A', treino: { sessoes: [{ uid: 't1', nome: 'Treino A', exercicios: [] }] }, dieta: null }] },
};

interface OpcoesDoCadastro { permissoes?: string[]; aluno?: Partial<AlunoDetalhe>; rotas?: RespostasApi; tema?: Tema; contratos?: boolean }
async function noCadastro(page: Page, largura: number, o: OpcoesDoCadastro = {}) {
  await page.setViewportSize({ width: largura, height: altura(largura) });
  await usarTema(page, o.tema ?? 'CLARO');
  await semAbrirJanelas(page);
  await fixarHoje(page);
  const aluno = { ...NOVO, ...o.aluno };
  const estado = estadoFinanceiro({ planos: [PLANO], contratacoes: [], cobrancas: [], alunos: [] });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? TUDO, pagamentosHabilitados: true, contratosHabilitados: o.contratos })),
    ...rotasDoFinanceiro(estado), ...rotasDoResponsavel(estadoDoResponsavel()),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /alunos': { corpo: { itens: [], total: 0 } },
    'POST /alunos': { corpo: aluno },
    [`GET /alunos/${ID}`]: (_p, route) => json(route, aluno),
    [`GET /alunos/${ID}/pastas`]: { corpo: [] },
    'GET /receitas': { corpo: [PACOTE] },
    'GET /pastas-modelos': { corpo: [] },
    [`POST /receitas/${PACOTE.id}/aplicar`]: { corpo: { pastaId: 'd0000000-0000-4000-8000-000000000510', planoId: null, tipo: 'PASTA_PLANO' } },
    [`POST /alunos/${ID}/convite`]: (_p, route) => {
      aluno.conviteExpiraEm = '2026-10-26T12:00:00Z';
      return json(route, { codigo: 'ABCDEFGHJK', link: 'https://app.exemplo.test/convite#codigo=ABCDEFGHJK', expiraEm: aluno.conviteExpiraEm });
    },
    ...o.rotas,
  });
  const gravacoes = () => api.pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/')).map((p) => `${p.metodo} ${p.caminho}`);
  const cadastrar = async () => {
    await page.goto('/treinador/alunos/novo');
    await page.getByLabel('Nome', { exact: true }).fill(NOVO.nome);
    await page.getByRole('toolbar', { name: 'Ações do cadastro' }).getByRole('button', { name: 'Salvar aluno', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ID}`));
  };
  return { ...api, estado, gravacoes, cadastrar, folha: page.getByRole('dialog', { name: /^Aluno cadastrado/ }) };
}

/** Da folha do pacote em diante os dois caminhos são iguais. */
async function usarPacote(page: Page, c: ReturnType<typeof contador>) {
  await c.toque(page.getByRole('dialog', { name: /^Pacote/ }).getByRole('button', { name: 'Usar este modelo' }));
  await c.toque(page.getByRole('dialog', { name: `Aplicar: ${PACOTE.nome}` }).getByRole('button', { name: 'Criar cópia para o aluno' }));
}
async function contratar(page: Page, c: ReturnType<typeof contador>) {
  const folha = page.getByRole('dialog', { name: 'Contratar plano' });
  await c.toque(folha.getByRole('button', { name: /^Plano:/ }));
  await c.toque(page.getByRole('radio', { name: /^Plano Mensal/ }));
  await c.toque(folha.getByRole('button', { name: 'Contratar plano' }));
  await expect(folha).toHaveCount(0);
}
/** Cada uma das três gravou uma vez só; o WhatsApp não grava. */
const AS_DUAS = [`POST /receitas/${PACOTE.id}/aplicar`, `POST /alunos/${ID}/contratacoes`];

for (const largura of LARGURAS) {
  test(`${largura} px: liberar o aluno na folha depois de salvar custa menos toques que pela ficha`, async ({ page }) => {
    const api = await noCadastro(page, largura);
    // Antes: a ação "Convidar agora" do aviso abria a aba Ficha; hoje o mesmo passo é a própria aba.
    await page.goto(`/treinador/alunos/${ID}`);
    const antes = contador();
    await antes.toque(page.getByRole('tab', { name: 'Ficha do aluno', exact: true }));
    await antes.toque(page.getByRole('button', { name: 'Enviar acesso no WhatsApp' }));
    await antes.toque(page.getByRole('tab', { name: 'Planos', exact: true }));
    await antes.toque(page.getByRole('button', { name: 'Usar pacote' }));
    await usarPacote(page, antes);
    await expect(page.getByText('Pasta copiada como rascunho.')).toBeVisible();
    await page.waitForTimeout(500); // A folha que fecha volta uma entrada do histórico.
    await antes.toque(page.getByRole('tab', { name: 'Ficha do aluno', exact: true }));
    await antes.toque(page.getByRole('button', { name: 'Contratar plano' }));
    await contratar(page, antes);
    expect(api.gravacoes()).toEqual(AS_DUAS);
    const textoDeAntes = (await abertas(page))[0];
    api.pedidos.length = 0;
    api.estado.contratacoes.length = 0;
    await page.waitForTimeout(500);

    await api.cadastrar();
    await expect(api.folha.getByText(`Liberado. O aluno entra com ${NOVO.email}`, { exact: false })).toBeVisible();
    await expect(api.folha.getByRole('button', { name: 'Concluir' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ID}$`));
    await capturar(page, `liberar-${largura}-normal`);
    const depois = contador();
    await depois.toque(api.folha.getByRole('button', { name: 'Enviar acesso no WhatsApp' }));
    expect(await abertas(page)).toEqual([textoDeAntes]);
    await depois.toque(api.folha.getByRole('button', { name: 'Usar pacote' }));
    await usarPacote(page, depois);
    await expect(api.folha.getByText('Rascunho criado')).toBeVisible();
    await expect(api.folha.getByRole('button', { name: 'Usar pacote' })).toHaveCount(0);
    await depois.toque(api.folha.getByRole('button', { name: 'Contratar plano' }));
    await contratar(page, depois);
    await expect(api.folha.getByText('Plano contratado', { exact: true })).toBeVisible();
    await capturar(page, `liberar-${largura}-feito`);
    await semRolagemHorizontal(page);
    await depois.toque(api.folha.getByRole('button', { name: 'Concluir' }));
    await expect(api.folha).toHaveCount(0);
    anotar('Cadastrar, enviar acesso, pacote e plano', largura, antes.total(), depois.total());
    expect(api.gravacoes()).toEqual(['POST /alunos', ...AS_DUAS]);
    // A ficha já mostra o plano contratado, e recarregar não reabre a folha.
    await page.getByRole('tab', { name: 'Ficha do aluno', exact: true }).click();
    await expect(page.getByText('Plano Mensal').first()).toBeVisible();
    await page.reload();
    await expect(page.getByText('Plano Mensal').first()).toBeVisible();
    await expect(api.folha).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`${largura} px: sem e-mail, gera o convite ali, uma vez, e a ficha fica sabendo`, async ({ page }) => {
    let falhar = true;
    const api = await noCadastro(page, largura, { aluno: SEM_ACESSO, rotas: {} });
    await page.route(`**/alunos/${ID}/convite`, (route) => {
      if (!falhar) return route.fallback();
      falhar = false;
      const e = erroApi(500, 'Não foi possível gerar agora.');
      return json(route, e.corpo, 500);
    });
    await api.cadastrar();
    await expect(api.folha.getByText('Sem e-mail no cadastro. Gere um convite para o aluno criar o acesso.')).toBeVisible();
    await expect(api.folha.getByRole('button', { name: 'Enviar acesso no WhatsApp' })).toHaveCount(0);
    const gerar = api.folha.getByRole('button', { name: 'Gerar convite' });
    await gerar.click();
    await expect(api.folha.getByRole('alert')).toBeVisible();
    await capturar(page, `liberar-${largura}-erro`);
    // A ficha fora do ar logo depois: a folha não vai buscá-la, senão o link (que só aparece agora) se perderia.
    let buscas = 0;
    await page.route(`**/alunos/${ID}`, (route) => {
      if (route.request().resourceType() === 'document') return route.fallback();
      buscas += 1;
      return json(route, erroApi(500, 'Fora do ar.').corpo, 500);
    });
    await gerar.click();
    await expect(api.folha.getByText('Convite pronto. Envie o link: ele só aparece agora.')).toBeVisible();
    await expect(api.folha.getByRole('alert')).toHaveCount(0);
    await api.folha.getByRole('button', { name: 'Enviar acesso no WhatsApp' }).click();
    const [endereco] = await abertas(page);
    expect(endereco).toContain('wa.me/5545999998888');
    expect(endereco).toContain('https://app.exemplo.test/convite');
    expect(endereco).toContain('Válido até 26/10/2026');
    expect(buscas).toBe(0);
    await capturar(page, `liberar-${largura}-convite`);
    await api.folha.getByRole('button', { name: 'Concluir' }).click();
    // O cartão da ficha já conhece o convite: gerar outro pergunta antes.
    await page.getByRole('tab', { name: 'Ficha do aluno', exact: true }).click();
    await page.getByRole('button', { name: 'Gerar outro convite' }).click();
    await expect(page.getByText('O código e o link anteriores param de funcionar.')).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`${largura} px: contratar pela folha oferece o contrato digital, como na ficha`, async ({ page }) => {
    const api = await noCadastro(page, largura, { permissoes: [...TUDO, 'CONTRATO_LER', 'CONTRATO_ALTERAR'], contratos: true });
    await api.cadastrar();
    await api.folha.getByRole('button', { name: 'Contratar plano' }).click();
    await contratar(page, contador());
    await expect(page).toHaveURL(/aba=contratos/);
    await expect(api.folha).toHaveCount(0);
    expect(api.gravacoes()).toEqual(['POST /alunos', `POST /alunos/${ID}/contratacoes`]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`${largura} px: cada parte respeita a permissão; sem telefone o WhatsApp diz por quê; sem pacote, a lista vazia`, async ({ page }) => {
    const longo = { nome: 'Maria Aparecida dos Santos Albuquerque de Oliveira Fictícia', telefone: null, email: 'maria.aparecida.dos.santos.albuquerque@exemplo-de-dominio-longo.test', emailDeAcesso: 'maria.aparecida.dos.santos.albuquerque@exemplo-de-dominio-longo.test' };
    const api = await noCadastro(page, largura, { permissoes: TUDO.filter((p) => p !== 'FINANCEIRO_ALTERAR'), aluno: longo, rotas: { 'GET /receitas': { corpo: [] } }, tema: 'ESCURO' });
    await api.cadastrar();
    await expect(api.folha.getByRole('button', { name: 'Usar pacote' })).toBeVisible();
    await expect(api.folha.getByRole('button', { name: 'Contratar plano' })).toHaveCount(0);
    await expect(api.folha.getByRole('button', { name: 'Enviar acesso no WhatsApp' })).toBeDisabled();
    await expect(api.folha.getByText('Cadastre o telefone do aluno para abrir o WhatsApp.', { exact: false }).first()).toBeVisible();
    await expect(api.folha.getByRole('button', { name: 'Copiar mensagem' })).toBeEnabled();
    await semRolagemHorizontal(page);
    await capturar(page, `liberar-${largura}-enorme-escuro`);
    await api.folha.getByRole('button', { name: 'Usar pacote' }).click();
    const pacotes = page.getByRole('dialog', { name: /^Pacote/ });
    await expect(pacotes).toBeVisible();
    await capturar(page, `liberar-${largura}-sem-pacote-escuro`);
    await page.keyboard.press('Escape');
    // Desistir do pacote volta à folha, sem marcar nada.
    await expect(api.folha.getByRole('button', { name: 'Usar pacote' })).toBeVisible();
    await api.folha.getByRole('button', { name: 'Concluir' }).click();
    expect(api.gravacoes()).toEqual(['POST /alunos']);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`${largura} px: sem nenhuma das permissões, só o aviso de cadastrado`, async ({ page }) => {
    const api = await noCadastro(page, largura, { permissoes: PERMISSOES_TREINADOR.filter((p) => p !== 'ALUNO_CONVITE') });
    await api.cadastrar();
    await expect(page.getByText('Aluno cadastrado.', { exact: true })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}

// ---------- PR 10: enviar os avisos de uma vez ----------

const QUEM_ENVIA = [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'REGISTRO_REAGIR'];
const aviso = (n: number, parte: Partial<EntregaDeAutomacao> = {}): EntregaDeAutomacao => ({
  id: `aviso-${n}`, alunoId: `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, aluno: `Aluno Fictício ${String(n).padStart(3, '0')}`, telefone: '(11) 98888-7777',
  regra: 'Aluno sem treinar', evento: 'SEM_TREINO', situacao: 'PENDENTE', motivo: null, texto: `Oi, Aluno ${n}! Senti sua falta nos treinos. Está tudo bem?`,
  criadaEm: '2026-10-18T12:00:00Z', enviadaEm: null, aguardaEquipe: false, respostas: [], ...parte,
});
const avisos = (n: number) => Array.from({ length: n }, (_, i) => aviso(i + 1));
const CONVERSA = aviso(900, { aluno: 'Aluna com Resposta Fictícia', situacao: 'ENVIADA', enviadaEm: '2026-10-17T12:00:00Z', aguardaEquipe: true,
  respostas: [{ id: 'rp1', doAluno: true, texto: 'Volto amanhã.', criadaEm: '2026-10-18T13:00:00Z' }] });
const TEXTO_LONGO = 'Oi! Vi que você está há alguns dias sem registrar treino e queria saber como você está. '.repeat(11).trim();

interface Fila { itens: EntregaDeAutomacao[]; enviados: { id: string; texto: string }[] }
async function naFila(page: Page, largura: number, itens: EntregaDeAutomacao[], o: {
  permissoes?: string[]; tema?: Tema; rotas?: RespostasApi;
  /** Roda antes da resposta do envio; devolve `true` quando já respondeu. */
  aoEnviar?: (id: string, fila: Fila, route: Parameters<typeof json>[0]) => Promise<boolean> | boolean;
} = {}) {
  await page.setViewportSize({ width: largura, height: altura(largura) });
  await usarTema(page, o.tema ?? 'CLARO');
  await semAbrirJanelas(page);
  await fixarHoje(page);
  const fila: Fila = { itens, enviados: [] };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? QUEM_ENVIA })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    ...ROTAS_AUTOMACOES,
    'GET /automacoes/revisar': (p: PedidoFalso, route) => {
      const pagina = Number(p.busca.get('pagina') ?? 0);
      return json(route, { itens: fila.itens.slice(pagina * 50, pagina * 50 + 50), total: fila.itens.length });
    },
    'POST /automacoes/entregas/{id}/enviar': async (p, route) => {
      const id = p.caminho.split('/')[3];
      if (await o.aoEnviar?.(id, fila, route)) return;
      const achado = fila.itens.find((e) => e.id === id && e.situacao === 'PENDENTE');
      if (!achado) { await json(route, erroApi(409, 'Este aviso já foi resolvido.', 'AVISO_RESOLVIDO').corpo, 409); return; }
      fila.itens = fila.itens.filter((e) => e.id !== id);
      fila.enviados.push({ id, texto: (p.corpo as { texto: string }).texto });
      await json(route, { ...achado, situacao: 'ENVIADA' });
    },
    ...o.rotas,
  });
  await page.goto('/treinador/automacoes');
  await expect(page.getByRole('heading', { level: 1, name: 'Automações' })).toBeVisible();
  return { ...api, fila, folha: page.getByRole('dialog', { name: 'Enviar avisos no app' }), abrir: (n: number) => page.getByRole('button', { name: `Enviar todos no app (${n})`, exact: true }) };
}

for (const largura of LARGURAS) {
  test(`${largura} px: enviar os avisos de uma vez, desmarcando um e levando o texto editado`, async ({ page }) => {
    const { fila, folha, abrir, errosDaPagina } = await naFila(page, largura, [CONVERSA, ...avisos(9)]);
    // Um por um, como antes.
    const antes = contador();
    for (let i = 0; i < 8; i++) {
      await antes.toque(page.getByRole('button', { name: 'Enviar no app', exact: true }).first());
      await expect.poll(() => fila.enviados.length).toBe(i + 1);
      await expect(page.getByRole('button', { name: 'Enviar no app', exact: true })).toHaveCount(8 - i);
    }
    fila.itens = [CONVERSA, ...avisos(9)];
    fila.enviados = [];
    await page.reload();

    await page.getByRole('textbox', { name: 'Mensagem (revise antes de enviar)' }).first().fill('Texto revisado por mim.');
    await expect(abrir(9)).toBeVisible();
    await capturar(page, `avisos-${largura}-fila`);
    const depois = contador();
    await depois.toque(abrir(9));
    await expect(folha.getByRole('checkbox', { checked: true })).toHaveCount(9);
    await expect(folha.getByText('Texto revisado por mim.')).toBeVisible();
    await expect(folha.getByText('Resposta do aluno: responda na conversa.')).toBeAttached();
    await capturar(page, `avisos-${largura}-normal`);
    await semRolagemHorizontal(page);
    // Desmarcar é escolha, não faz parte do caminho medido.
    await folha.getByRole('checkbox', { name: /^Aluno Fictício 009/ }).click();
    await depois.toque(folha.getByRole('button', { name: 'Enviar 8 avisos' }));
    await expect(folha.getByText('8 avisos enviados.')).toBeVisible();
    // O botão tocado saiu da tela: o teclado continua dentro da folha.
    await page.keyboard.press('Tab');
    expect(await folha.evaluate((no) => no.contains(document.activeElement))).toBe(true);
    await capturar(page, `avisos-${largura}-fim`);
    await depois.toque(folha.getByRole('button', { name: 'Fechar', exact: true }).last());
    await expect(folha).toHaveCount(0);
    anotar('Enviar 8 avisos no app', largura, antes.total(), depois.total());
    expect(fila.enviados.map((e) => e.id)).toEqual(avisos(8).map((a) => a.id));
    expect(fila.enviados[0].texto).toBe('Texto revisado por mim.');
    await expect(abrir(1)).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: 120 avisos em três páginas, textos longos; o botão conta a fila inteira`, async ({ page }) => {
    test.slow();
    const itens = [...avisos(119), aviso(120, { aluno: 'Maximiliano Aparecido dos Santos Albuquerque Fictício de Oliveira', texto: TEXTO_LONGO }), CONVERSA];
    const { fila, folha, abrir, errosDaPagina } = await naFila(page, largura, itens, { tema: 'ESCURO' });
    await page.getByRole('button', { name: /^Próxima/ }).first().click();
    await expect(page.getByText('Aluno Fictício 051')).toBeVisible();
    await abrir(120).click();
    await expect(folha.getByRole('checkbox', { checked: true })).toHaveCount(120);
    await folha.getByText('Maximiliano', { exact: false }).scrollIntoViewIfNeeded();
    await semRolagemHorizontal(page);
    await capturar(page, `avisos-${largura}-enorme-escuro`);
    await folha.getByRole('button', { name: 'Enviar 120 avisos' }).click();
    await expect(folha.getByText('120 avisos enviados.')).toBeVisible({ timeout: 30_000 });
    expect(new Set(fila.enviados.map((e) => e.id)).size).toBe(120);
    expect(fila.enviados).toHaveLength(120);
    await folha.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    // De volta à primeira página, que é a que existe.
    await expect(page.getByText('Volto amanhã.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Enviar todos no app/ })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: o que mudou, saiu ou já foi ao WhatsApp não vai; a fila que zera mantém o resultado`, async ({ page }) => {
    const { fila, folha, abrir, errosDaPagina } = await naFila(page, largura, avisos(4));
    await page.getByRole('button', { name: /WhatsApp/ }).first().click();
    await abrir(3).click();
    await expect(folha.getByText('Você já abriu este aviso no WhatsApp.')).toBeAttached();
    // Com a lista aberta: o 2 saiu e o 3 voltou com o mesmo id e outro texto.
    fila.itens = [aviso(3, { texto: 'Outra mensagem, que ninguém revisou.' }), aviso(4)];
    await folha.getByRole('button', { name: 'Enviar 3 avisos' }).click();
    await expect(folha.getByText('1 aviso enviado.')).toBeVisible();
    await expect(folha.getByText('Saiu da fila enquanto a lista estava aberta.')).toBeVisible();
    await expect(folha.getByText('A mensagem mudou enquanto a lista estava aberta. Revise a nova na fila.')).toBeVisible();
    await expect(folha.getByRole('button', { name: /^Tentar de novo/ })).toHaveCount(0);
    expect(fila.enviados.map((e) => e.id)).toEqual(['aviso-4']);
    await capturar(page, `avisos-${largura}-mudou`);
    await folha.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    // O texto novo está no cartão, para revisar; agora a fila zera com a folha aberta.
    await expect(page.getByRole('textbox', { name: 'Mensagem (revise antes de enviar)' })).toHaveValue('Outra mensagem, que ninguém revisou.');
    await abrir(1).click();
    await folha.getByRole('button', { name: 'Enviar 1 aviso' }).click();
    await expect(page.getByText('Nada para revisar.', { exact: false })).toBeAttached();
    await expect(folha.getByText('1 aviso enviado.')).toBeVisible();
    await folha.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await capturar(page, `avisos-${largura}-vazio`);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: falha parcial e resposta perdida: tentar de novo só nas falhas, sem repetir; toque duplo envia uma vez`, async ({ page }) => {
    const tentativas: string[] = [];
    const { fila, folha, abrir, errosDaPagina } = await naFila(page, largura, avisos(5), {
      aoEnviar: async (id, f, route) => {
        tentativas.push(id);
        const vez = tentativas.filter((t) => t === id).length;
        if (id === 'aviso-2' && vez === 1) { await json(route, erroApi(500, 'Falhou.').corpo, 500); return true; }
        if (id === 'aviso-4' && vez === 1) {
          // Chegou ao servidor, mas a resposta se perdeu no caminho.
          f.enviados.push({ id, texto: '' });
          f.itens = f.itens.filter((e) => e.id !== id);
          await route.abort();
          return true;
        }
        return false;
      },
    });
    await abrir(5).click();
    await folha.getByRole('button', { name: 'Enviar 5 avisos' }).dblclick();
    await expect(folha.getByText('2 avisos enviados.')).toBeVisible();
    await expect(folha.getByText('O servidor não conseguiu enviar.')).toBeVisible();
    await expect(folha.getByText('Sem resposta do servidor: não dá para saber se chegou.')).toBeVisible();
    await expect(folha.getByText('Não chegou a ser enviado.')).toBeVisible();
    expect(tentativas).toEqual(['aviso-1', 'aviso-2', 'aviso-3', 'aviso-4']);
    await capturar(page, `avisos-${largura}-erro`);
    await folha.getByRole('button', { name: 'Tentar de novo (3)' }).dblclick();
    await expect(folha.getByText('4 avisos enviados.')).toBeVisible();
    await expect(folha.getByText('Saiu da fila: pode ter sido enviado na primeira tentativa. Confira no Histórico.')).toBeVisible();
    expect(tentativas.slice(4)).toEqual(['aviso-2', 'aviso-5']);
    // Cada aviso chegou uma vez só.
    expect(fila.enviados.map((e) => e.id).sort()).toEqual(avisos(5).map((a) => a.id));
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: sem conferir a fila nada sai; parar guarda o resto`, async ({ page }) => {
    let leitura: 'normal' | 'erro' | 'sem rede' = 'normal';
    let soltar: () => void = () => undefined;
    const { fila, folha, abrir, errosDaPagina } = await naFila(page, largura, avisos(3), {
      aoEnviar: (id) => (id === 'aviso-1' ? new Promise<boolean>((r) => { soltar = () => r(false); }) : false),
    });
    await page.route('**/automacoes/revisar**', (route) => {
      if (leitura === 'sem rede') return route.abort();
      return leitura === 'erro' ? json(route, erroApi(500, 'Falhou.').corpo, 500) : route.fallback();
    });
    await abrir(3).click();
    const todos = folha.getByRole('checkbox');
    for (let i = 0; i < 3; i++) await todos.nth(i).click();
    await expect(folha.getByRole('button', { name: 'Enviar 0 avisos' })).toBeDisabled();
    for (let i = 0; i < 3; i++) await todos.nth(i).click();
    leitura = 'erro';
    await folha.getByRole('button', { name: 'Enviar 3 avisos' }).click();
    await expect(folha.getByText('Nada foi enviado agora: não deu para conferir a fila.', { exact: false })).toBeVisible();
    await capturar(page, `avisos-${largura}-sem-rede`);
    // Sem rede o app insiste sozinho na leitura; "Parar" volta à lista na hora, com as marcas.
    leitura = 'sem rede';
    await folha.getByRole('button', { name: 'Enviar 3 avisos' }).click();
    await expect(folha.getByText('Conferindo a fila')).toBeVisible();
    await folha.getByRole('button', { name: 'Parar' }).click();
    await expect(folha.getByRole('button', { name: 'Enviar 3 avisos' })).toBeEnabled();
    await expect(folha.getByRole('alert')).toHaveCount(0);
    expect(fila.enviados).toEqual([]);
    leitura = 'normal';
    await folha.getByRole('button', { name: 'Enviar 3 avisos' }).click();
    await expect(folha.getByText('Enviando: 0 de 3')).toBeVisible();
    await folha.getByRole('button', { name: 'Parar' }).click();
    // Enviando, o Esc não fecha.
    await page.keyboard.press('Escape');
    await expect(folha).toBeVisible();
    soltar();
    await expect(folha.getByText('1 aviso enviado.')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Tentar de novo (2)' })).toBeVisible();
    expect(fila.enviados.map((e) => e.id)).toEqual(['aviso-1']);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: as duas folhas em Areia e em Alto contraste`, async ({ page }) => {
    const { folha, abrir, errosDaPagina } = await naFila(page, largura, [CONVERSA, ...avisos(2)], { tema: 'ALTO_CONTRASTE' });
    await abrir(2).click();
    await expect(folha.getByText('Resposta do aluno: responda na conversa.')).toBeVisible();
    await semRolagemHorizontal(page);
    await capturar(page, `avisos-${largura}-alto-contraste`);
    expect(errosDaPagina).toEqual([]);
    const outra = await page.context().newPage();
    const api = await noCadastro(outra, largura, { tema: 'AREIA' });
    await api.cadastrar();
    await expect(api.folha.getByRole('button', { name: 'Contratar plano' })).toBeVisible();
    await capturar(outra, `liberar-${largura}-areia`);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`${largura} px: sem a permissão de enviar, o botão não aparece`, async ({ page }) => {
    const { errosDaPagina } = await naFila(page, largura, avisos(3), { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER'] });
    await expect(page.getByText('Aluno Fictício 001')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Enviar/ })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}
