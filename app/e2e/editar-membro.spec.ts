import { expect, test, type Page } from '@playwright/test';

import type { MembroEquipe, PerfilEquipe } from '../src/api/equipeTipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Modal "Editar membro" (14/12, `docs/planos/editar-membro-14-12.md`): perfis em cartões gerados da lista real (com um
 * personalizado), "Ver permissões" em outra aba, interruptor "Membro ativo" com o efeito real, limite com "Hoje: N alunos" e
 * o aviso quando fica abaixo, e "Sair sem salvar?" ao fechar com alteração. Nenhuma regra muda: o que vai à API é o de antes.
 * Membros e perfis fictícios, em 390 e 1280 px.
 */
const ADMIN = { perfil: { id: 'p-adm', nome: 'Administrador', acessoTotal: true }, permissoes: [...PERMISSOES_TREINADOR, 'EQUIPE_LER', 'USUARIO_ALTERAR', 'PERFIL_ALTERAR'] };

const perfil = (id: string, nome: string, permissoes: string[], extra: Partial<PerfilEquipe> = {}): PerfilEquipe =>
  ({ id, nome, descricao: null, acessoTotal: false, sistema: false, ativo: true, permissoes, usuarios: 1, versao: 1, ...extra });
const PERFIS: PerfilEquipe[] = [
  perfil('p-adm', 'Administrador', ['ALUNO_LER'], { acessoTotal: true, sistema: true }),
  perfil('p-tre', 'Treinador', ['ALUNO_LER', 'ALUNO_SENSIVEL_LER', 'TREINO_LER', 'TREINO_ALTERAR']),
  perfil('p-nut', 'Nutricionista', ['ALUNO_LER', 'DIETA_LER']),
  perfil('p-ass', 'Assistente', ['ALUNO_LER']),
  // Personalizado, criado em "Perfis e permissões".
  perfil('p-est', 'Estagiário', ['ALUNO_LER', 'ALUNO_SENSIVEL_LER', 'TREINO_LER']),
];
const BIA: MembroEquipe = {
  id: 'm0000000-0000-4000-8000-000000000002', nome: 'Bia Exemplo', email: 'bia@exemplo.test', perfilId: 'p-tre', perfilNome: 'Treinador',
  ativo: true, convitePendente: false, conviteExpiraEm: null, ultimoAcesso: null, limiteDeAlunos: null,
};

const ATIVO = 'Desativar encerra a sessão dele na hora e bloqueia a entrada; os alunos continuam com ele como responsável.';
const INATIVO = 'Inativo: não entra no app; os alunos continuam com ele como responsável.';

const COMO_FUNCIONA = ['Conta só alunos ativos com este membro como responsável', 'Em branco: sem limite'];

const BASE: RespostasApi = {
  'GET /inscricoes': { corpo: { itens: [], total: 0 } },
  'GET /perfis': { corpo: PERFIS },
  'GET /permissoes/catalogo': { corpo: [] },
  'GET /alunos': { corpo: { itens: [], total: 12 } },
};

const putsDoMembro = (pedidos: { metodo: string; caminho: string; corpo: unknown }[]) =>
  pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === `/usuarios/${BIA.id}`).map((p) => p.corpo);
const putsDoLimite = (pedidos: { metodo: string; caminho: string; corpo: unknown }[]) =>
  pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.endsWith('/limite-de-alunos')).map((p) => p.corpo);

async function abrir(page: Page, largura: number, extra: RespostasApi = {}, membro: MembroEquipe = BIA) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, ADMIN)), ...BASE,
    'GET /usuarios': { corpo: [membro] },
    'PUT /usuarios/{id}': (p, route) => json(route, { ...membro, ...(p.corpo as object) }),
    'PUT /usuarios/{id}/limite-de-alunos': { status: 204 },
    ...extra,
  });
  await page.goto('/treinador/equipe');
  await page.getByRole('button', { name: `Editar ${membro.nome}` }).click();
  return { ...api, folha: page.getByRole('dialog', { name: 'Editar membro' }) };
}

for (const largura of [390, 1280]) {
  test.describe(`Editar membro em ${largura} px`, () => {
    test('topo com o e-mail de leitura e perfis gerados da lista real, com o personalizado', async ({ page }) => {
      const { folha, naoTratadas, errosDaPagina } = await abrir(page, largura);
      await expect(folha.getByText('bia@exemplo.test')).toBeVisible();
      await expect(folha.getByText('O e-mail é o login do membro e não muda aqui.')).toBeVisible();
      await expect(folha.getByRole('textbox', { name: /E-mail/ })).toHaveCount(0);
      await expect(folha.getByRole('link', { name: /Alterar e-mail/ })).toHaveCount(0);

      const grupo = folha.getByRole('radiogroup', { name: 'Perfil' });
      await expect(grupo.getByRole('radio')).toHaveCount(5);
      for (const p of PERFIS) await expect(grupo.getByRole('radio', { name: p.nome, exact: true })).toBeVisible();
      await expect(grupo.getByRole('radio', { name: 'Treinador', exact: true })).toHaveAttribute('aria-checked', 'true');
      await expect(grupo.getByText('Acesso total')).toBeVisible();
      await expect(grupo.getByText('3 permissões · vê dados sensíveis')).toBeVisible();
      await expect(grupo.getByText('2 permissões', { exact: true })).toBeVisible();
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('trocar o perfil marca "Alterações não salvas" e salva o perfil escolhido', async ({ page }) => {
      const { folha, pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura);
      await expect(folha.getByText('Alterações não salvas')).toHaveCount(0);
      const estagiario = folha.getByRole('radio', { name: 'Estagiário', exact: true });
      await estagiario.click();
      await expect(estagiario).toHaveAttribute('aria-checked', 'true');
      await expect(folha.getByRole('radio', { name: 'Treinador', exact: true })).toHaveAttribute('aria-checked', 'false');
      await expect(folha.getByText('Alterações não salvas')).toBeVisible();
      await folha.getByRole('button', { name: 'Salvar membro' }).click();
      await expect(folha).toHaveCount(0);
      expect(putsDoMembro(pedidos)).toEqual([{ nome: 'Bia Exemplo', perfilId: 'p-est', ativo: true }]);
      expect(putsDoLimite(pedidos)).toEqual([]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('desativar e reativar com o texto do efeito real', async ({ page }) => {
      const { folha, pedidos, errosDaPagina } = await abrir(page, largura);
      const ativo = folha.getByRole('switch', { name: 'Membro ativo' });
      await expect(ativo).toHaveAttribute('aria-checked', 'true');
      await expect(folha.getByText(ATIVO)).toBeVisible();
      await ativo.click();
      await expect(ativo).toHaveAttribute('aria-checked', 'false');
      await expect(folha.getByText(INATIVO)).toBeVisible();
      await folha.getByRole('button', { name: 'Salvar membro' }).click();
      await expect(page.getByText('A sessão será encerrada e ele não poderá entrar até ser reativado.')).toBeVisible();
      await page.getByRole('button', { name: 'Desativar membro', exact: true }).click();
      await expect(folha).toHaveCount(0);
      expect(putsDoMembro(pedidos)).toEqual([{ nome: 'Bia Exemplo', perfilId: 'p-tre', ativo: false }]);
      expect(errosDaPagina).toEqual([]);
    });

    test('reativar membro inativo, sem pedir confirmação', async ({ page }) => {
      const { folha, pedidos, errosDaPagina } = await abrir(page, largura, {}, { ...BIA, ativo: false });
      const ativo = folha.getByRole('switch', { name: 'Membro ativo' });
      await expect(ativo).toHaveAttribute('aria-checked', 'false');
      await expect(folha.getByText(INATIVO)).toBeVisible();
      await ativo.click();
      await expect(folha.getByText(ATIVO)).toBeVisible();
      await folha.getByRole('button', { name: 'Salvar membro' }).click();
      await expect(folha).toHaveCount(0);
      await expect(page.getByText('Desativar membro?')).toHaveCount(0);
      expect(putsDoMembro(pedidos)).toEqual([{ nome: 'Bia Exemplo', perfilId: 'p-tre', ativo: true }]);
      expect(errosDaPagina).toEqual([]);
    });

    test('limite: "Hoje: N alunos", em branco, 0 e abaixo do atual com o aviso', async ({ page }) => {
      const { folha, pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura);
      await expect(folha.getByText('Hoje: 12 alunos ativos como responsável')).toBeVisible();
      // A contagem é a do limite: ativos com ele como responsável.
      const busca = pedidos.find((p) => p.metodo === 'GET' && p.caminho === '/alunos')!.busca;
      expect(busca.get('situacao')).toBe('ATIVO');
      expect(busca.getAll('responsavel')).toEqual([BIA.id]);

      const campo = folha.getByRole('textbox', { name: 'Limite de alunos (opcional)' });
      await expect(campo).toHaveValue('');
      await expect(campo).toHaveAttribute('placeholder', 'Sem limite');
      // Sempre à vista o que muda o comportamento; o resto no "Como funciona", recolhido (pedido de 15/12).
      for (const frase of ['0: não recebe aluno novo', 'Baixar o limite não tira aluno de ninguém; só impede receber novos'])
        await expect(folha.getByText(frase, { exact: true })).toBeVisible();
      const comoFunciona = folha.getByRole('button', { name: 'Como funciona' });
      await expect(comoFunciona).toHaveAttribute('aria-expanded', 'false');
      for (const frase of COMO_FUNCIONA) await expect(folha.getByText(frase, { exact: true })).toHaveCount(0);
      await comoFunciona.click();
      for (const frase of COMO_FUNCIONA) await expect(folha.getByText(frase, { exact: true })).toBeVisible();
      // O rótulo do limite numa linha só.
      const rotulo = folha.getByRole('heading', { name: 'Limite de alunos · opcional' });
      const altura = await rotulo.evaluate((e) => [e.getBoundingClientRect().height, parseFloat(getComputedStyle(e).lineHeight)]);
      expect(altura[0]).toBeLessThan(altura[1] * 1.5);
      const aviso = folha.getByText(/^Ele já tem 12 alunos/);
      await expect(aviso).toHaveCount(0);

      await campo.fill('10');
      await expect(folha.getByText('Ele já tem 12 alunos; com o limite 10, não recebe novos até baixar para menos de 10.')).toBeVisible();
      await campo.fill('20');
      await expect(aviso).toHaveCount(0);
      await campo.fill('');
      await expect(aviso).toHaveCount(0);
      await campo.fill('0');
      await expect(folha.getByText('Ele já tem 12 alunos; com o limite 0, não recebe aluno novo.')).toBeVisible();
      // Só aviso: salva como antes.
      await folha.getByRole('button', { name: 'Salvar membro' }).click();
      await expect(folha).toHaveCount(0);
      expect(putsDoLimite(pedidos)).toEqual([{ limite: 0 }]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('sem a contagem de hoje, a linha e o aviso somem (nunca "0")', async ({ page }) => {
      const { folha, errosDaPagina } = await abrir(page, largura, { 'GET /alunos': erroApi(500, 'Erro interno.') });
      await expect(folha.getByRole('textbox', { name: 'Limite de alunos (opcional)' })).toBeVisible();
      await folha.getByRole('textbox', { name: 'Limite de alunos (opcional)' }).fill('0');
      await expect(folha.getByText(/^Hoje:/)).toHaveCount(0);
      await expect(folha.getByText(/^Ele já tem/)).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('fechar com alteração pede "Sair sem salvar?"; sem alteração, fecha direto', async ({ page }) => {
      const { folha, pedidos, errosDaPagina } = await abrir(page, largura);
      // Sem alteração: Cancelar fecha.
      await folha.getByRole('button', { name: 'Cancelar' }).click();
      await expect(folha).toHaveCount(0);

      await page.getByRole('button', { name: 'Editar Bia Exemplo' }).click();
      await folha.getByRole('textbox', { name: 'Nome do membro' }).fill('Bia Exemplo Silva');
      await folha.getByRole('button', { name: 'Cancelar' }).click();
      const pergunta = page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
      await expect(pergunta).toBeVisible();
      await pergunta.getByRole('button', { name: 'Continuar editando' }).click();
      await expect(folha.getByRole('textbox', { name: 'Nome do membro' })).toHaveValue('Bia Exemplo Silva');

      await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(pergunta).toBeVisible();
      await pergunta.getByRole('button', { name: 'Sair sem salvar' }).click();
      await expect(folha).toHaveCount(0);
      expect(putsDoMembro(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

for (const largura of [390, 1280]) {
  test(`Convidar membro usa os mesmos cartões de perfil e envia o escolhido (${largura} px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, ADMIN)), ...BASE,
      'GET /usuarios': { corpo: [BIA] },
      'POST /usuarios/convites': { corpo: { codigo: 'ABC123', link: 'https://exemplo.test/convite#codigo=x', expiraEm: '2026-12-22T15:00:00Z', emailEnviado: true } },
    });
    await page.goto('/treinador/equipe');
    await page.getByRole('button', { name: 'Convidar membro' }).first().click();
    const folha = page.getByRole('dialog', { name: 'Convidar membro' });
    const grupo = folha.getByRole('radiogroup', { name: 'Perfil' });
    await expect(grupo.getByRole('radio')).toHaveCount(5);
    // O padrão do convite continua o Assistente.
    await expect(grupo.getByRole('radio', { name: 'Assistente', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(grupo.getByText('3 permissões · vê dados sensíveis')).toBeVisible();
    await grupo.getByRole('radio', { name: 'Estagiário', exact: true }).click();
    await folha.getByRole('textbox', { name: 'Nome do membro' }).fill('Eva Amostra');
    await folha.getByRole('textbox', { name: 'E-mail do membro' }).fill('eva@exemplo.test');
    await folha.getByRole('button', { name: 'Enviar convite' }).click();
    await expect(page.getByRole('dialog', { name: 'Convite criado' })).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/usuarios/convites').map((p) => p.corpo))
      .toEqual([{ nome: 'Eva Amostra', email: 'eva@exemplo.test', perfilId: 'p-est' }]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

// 1366×768 (15/12): o modal cabe sem rolagem interna (rodapé à vista) e os cartões de perfil têm a mesma altura, o
// Administrador (sem "Ver permissões") inclusive, com o conteúdo centralizado na vertical.
for (const tema of ['CLARO', 'ESCURO', 'AREIA'] as const) {
  test(`Editar membro em 1366×768 cabe sem rolar, cartões da mesma altura (tema ${tema})`, async ({ page }) => {
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
    await page.setViewportSize({ width: 1366, height: 768 });
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, ADMIN)), ...BASE,
      'GET /usuarios': { corpo: [BIA] },
    });
    await page.goto('/treinador/equipe');
    await page.getByRole('button', { name: 'Editar Bia Exemplo' }).click();
    const folha = page.getByRole('dialog', { name: 'Editar membro' });
    await expect(folha.getByText('Hoje: 12 alunos ativos como responsável')).toBeVisible();
    // Aberto como chega (o "Como funciona" fechado): nada rola dentro do modal e o rodapé está à vista.
    const rolagens = () => folha.evaluate((d) => [...d.querySelectorAll('*')]
      .filter((e) => getComputedStyle(e).overflowY !== 'visible' && e.scrollHeight > e.clientHeight + 1).length);
    const rodapeAVista = async () => {
      const salvar = (await caixaParada(folha.getByRole('button', { name: 'Salvar membro' })))!;
      expect(salvar.y + salvar.height).toBeLessThanOrEqual(768);
    };
    expect(await rolagens()).toBe(0);
    await rodapeAVista();
    // Limite abaixo do atual: o aviso âmbar aparece logo abaixo do campo e o rodapé continua à vista (o corpo pode rolar:
    // com o aviso o conteúdo passa da altura da folha nessa tela, o "sempre que possível" do pedido de 15/12).
    await folha.getByRole('textbox', { name: 'Limite de alunos (opcional)' }).fill('10');
    await expect(folha.getByText('Ele já tem 12 alunos; com o limite 10, não recebe novos até baixar para menos de 10.')).toBeVisible();
    await rodapeAVista();
    const alturas = await Promise.all((await folha.getByTestId('cartao-do-perfil').all()).map(async (c) => (await caixaParada(c))!.height));
    expect(alturas).toHaveLength(5);
    for (const h of alturas) expect(Math.abs(h - alturas[0])).toBeLessThan(1);
    // Administrador: o nome e "Acesso total" no meio do cartão, sem sobra só embaixo.
    const admin = folha.getByTestId('cartao-do-perfil').filter({ hasText: 'Administrador' });
    const [cartao, texto] = [(await caixaParada(admin))!, (await caixaParada(admin.getByText('Acesso total')))!];
    const nome = (await caixaParada(admin.getByText('Administrador', { exact: true })))!;
    const [cima, baixo] = [nome.y - cartao.y, cartao.y + cartao.height - (texto.y + texto.height)];
    expect(Math.abs(cima - baixo)).toBeLessThan(3);
    expect(errosDaPagina).toEqual([]);
  });
}

test('"Ver permissões" abre a página do perfil em outra aba; perfil do sistema não tem o link', async ({ page }) => {
  const { folha, errosDaPagina } = await abrir(page, 1280);
  await expect(folha.getByRole('link', { name: /Ver permissões de Administrador/ })).toHaveCount(0);
  const link = folha.getByRole('link', { name: 'Ver permissões de Estagiário em outra aba' });
  await expect(link).toHaveAttribute('href', '/treinador/equipe/perfis/p-est');
  await expect(link).toHaveAttribute('target', '_blank');
  // O endereço é o que a aba pediu: ela nasce sem a API falsa (`page.route` é só desta página) e logo cai em "Entrar".
  const [aba, pedido] = await Promise.all([
    page.context().waitForEvent('page'),
    page.context().waitForEvent('request', (r) => r.isNavigationRequest()),
    link.click(),
  ]);
  expect(new URL(pedido.url()).pathname).toBe('/treinador/equipe/perfis/p-est');
  await aba.close();
  // A escolha não muda ao abrir o link.
  await expect(folha.getByRole('radio', { name: 'Treinador', exact: true })).toHaveAttribute('aria-checked', 'true');
  expect(errosDaPagina).toEqual([]);
});
