import { expect, test, type Page } from '@playwright/test';

import type { AlteracaoDoAgente, IdentidadeDoAgente, PreferenciaDoAgente, RespostaDoAgente, SaldoDoAgente } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';

/**
 * Assistente de IA do treinador (passo 4 de `docs/planos/assistente-operacional-ia.md`): o botão no topo, a coluna ao lado (PC)
 * ou a folha (celular), os créditos, os cartões de alteração e a tela em Configurações. API simulada, só dados fictícios.
 * Capturas em `E2E_CAPTURAS` quando a variável existe.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PERMISSOES = [...PERMISSOES_TREINADOR, 'AGENTE_USAR', 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'DIETA_LER', 'BIBLIOTECA_LER'];
const PASTA_ID = 'f0000000-0000-4000-8000-0000000000a1';
const EDITOR = `/treinador/treinos/${PLANO_ID}/editar`;
const CONFIGURACAO = '/treinador/configuracoes/assistente-de-ia';
const OVER: IdentidadeDoAgente = { nome: 'Over', estiloAvatar: 'ORBE', tom: 'DIRETO', temAvatarProprio: false, versao: null };
const SALDO: SaldoDoAgente = { franquiaMensal: 200, usadosNoCiclo: 70, disponivelMensal: 130, saldoAvulso: 50, disponivelTotal: 180, percentualDisponivel: 72, renovaEm: '2027-01-01' };
const ALTERACAO: AlteracaoDoAgente = { id: 'd0000000-0000-4000-8000-000000000001', tipo: 'TREINO', planoId: PLANO_ID, alunoId: ALUNO_ID, descricoes: ['Trocou um exercício'], desfeita: false };
const RESPOSTA: RespostaDoAgente = {
  mensagemId: 'c0000000-0000-4000-8000-000000000001', resposta: 'Pronto. Troquei o supino e mantive as séries.',
  etapas: ['Trocou Supino reto com barra por Supino com halteres'], alteracoes: [ALTERACAO], preferenciaSalva: null,
  creditos: { consumidos: 3, disponivelTotal: 60, disponivelMensal: 10, saldoAvulso: 50, percentualDisponivel: 24 },
};

interface Opcoes { largura: number; chave?: boolean; permissoes?: string[]; tema?: 'CLARO' | 'ESCURO'; rotas?: RespostasApi; caminho?: string }

async function abrir(page: Page, o: Opcoes) {
  await page.setViewportSize({ width: o.largura, height: 900 });
  if (o.tema) await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, o.tema] as const);
  // O rascunho do servidor: muda quando o assistente responde e volta ao desfazer.
  let trocado = false;
  const plano = () => {
    const d = planoDetalhe(false);
    // Num plano de pasta, como todo plano que o app cria: é a sessão da pasta que diz o que falta salvar.
    d.plano.pastaId = PASTA_ID;
    d.plano.versao = trocado ? 2 : 1;
    if (trocado) d.rascunho.sessoes[0].exercicios[0].nome = 'Supino com halteres';
    return d;
  };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? PERMISSOES, agenteHabilitado: o.chave ?? true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, plano()),
    [`GET /alunos/${ALUNO_ID}/planos-treino`]: (_p, route) => json(route, [plano().plano]),
    [`GET /alunos/${ALUNO_ID}/planos-dieta`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/planos-mobilidade`]: { corpo: [] },
    [`PUT /planos-treino/${PLANO_ID}/rascunho`]: (p, route) => { const d = plano(); return json(route, { ...d, plano: { ...d.plano, versao: d.plano.versao + 1 }, rascunho: (p.corpo as { conteudo: unknown }).conteudo ?? d.rascunho }); },
    [`POST /planos-treino/${PLANO_ID}/validar`]: { corpo: { erros: [], avisos: [] } },
    'GET /agente/configuracao': { corpo: OVER },
    'GET /agente/creditos': { corpo: SALDO },
    'GET /agente/preferencias': { corpo: [] },
    'POST /agente/conversas': { status: 201, corpo: { id: 'b0000000-0000-4000-8000-000000000001' } },
    'POST /agente/conversas/{id}/mensagens': (_p, route) => { trocado = true; return json(route, RESPOSTA); },
    [`POST /agente/alteracoes/${ALTERACAO.id}/desfazer`]: (_p, route) => { trocado = false; return json(route, { ...ALTERACAO, desfeita: true }); },
    ...o.rotas,
  });
  await page.goto(o.caminho ?? EDITOR);
  return api;
}

async function capturar(page: Page, nome: string, inteira = false) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  const janela = page.viewportSize()!;
  if (inteira) await page.setViewportSize({ width: janela.width, height: 1800 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${pasta}/${nome}.png` });
  if (inteira) await page.setViewportSize(janela);
}

const botao = (page: Page) => page.getByRole('button', { name: /^Assistente / });
const campo = (page: Page) => page.getByRole('textbox', { name: 'Pedido ao assistente' });
const enviar = (page: Page) => page.getByRole('button', { name: 'Enviar', exact: true });
/** A coluna (PC) ou a folha (celular). */
const painel = (page: Page, largura: number) => (largura >= 1280 ? page.getByRole('complementary', { name: /^Assistente / }) : page.getByRole('dialog', { name: /^Over/ }));
const doAgente = (pedidos: { caminho: string }[]) => pedidos.filter((p) => p.caminho.startsWith('/agente'));

for (const largura of [390, 1280]) {
  test.describe(`Assistente de IA em ${largura} px`, () => {
    for (const [caso, o] of [['com a chave desligada', { chave: false }], ['sem a permissão', { permissoes: PERMISSOES.filter((p) => p !== 'AGENTE_USAR') }]] as const) {
      test(`${caso}, nada aparece nem é consultado`, async ({ page }) => {
        const api = await abrir(page, { largura, ...o, permissoes: 'permissoes' in o ? [...o.permissoes] : undefined });
        await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
        await expect(botao(page)).toHaveCount(0);
        await page.goto(CONFIGURACAO);
        // Sem a permissão a guarda leva a outra tela de Configurações; com a chave desligada, diz que não está disponível.
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
        await expect(page.getByText('Assistente de IA', { exact: true })).toHaveCount(0);
        expect(doAgente(api.pedidos)).toEqual([]);
        expect(api.errosDaPagina).toEqual([]);
      });
    }

    for (const tema of ['CLARO', 'ESCURO'] as const) {
      test(`pede, vê antes e depois, o editor acompanha e desfaz (${tema.toLowerCase()})`, async ({ page }) => {
        const api = await abrir(page, { largura, tema });
        await expect(page.getByText('Supino reto com barra').first()).toBeVisible();
        await capturar(page, `editor-fechado-${largura}-${tema}`);
        await botao(page).click();
        const p = painel(page, largura);
        await expect(p.getByText('72% disponível')).toBeVisible();
        await expect(p.getByText('Contexto: Aluna Fictícia')).toBeVisible();
        await expect(p.getByText('O que fazer com Aluna Fictícia?')).toBeVisible();
        await capturar(page, `vazio-${largura}-${tema}`);

        await p.getByRole('button', { name: 'Troque um exercício do treino por outro parecido' }).click();
        await expect(campo(page)).toHaveValue('Troque um exercício do treino por outro parecido');
        if (largura >= 1280) await campo(page).press('Enter');
        else await enviar(page).click();
        await expect(p.getByText('Pronto. Troquei o supino e mantive as séries.')).toBeVisible();
        await expect(p.getByText('Antes', { exact: true })).toBeVisible();
        await expect(p.getByText('Supino com halteres', { exact: true })).toBeVisible();
        // Os créditos acompanham a resposta, sem outra consulta; 24% é atenção.
        await expect(p.getByText('24% disponível')).toBeVisible();
        expect(api.pedidos.find((x) => x.caminho.endsWith('/mensagens'))?.corpo).toEqual({ texto: 'Troque um exercício do treino por outro parecido', alunoContextoId: ALUNO_ID });
        // No PC o editor ao lado já mostra o rascunho novo.
        if (largura >= 1280) await expect(page.getByRole('button', { name: 'Editar Supino com halteres' })).toBeVisible();
        await capturar(page, `resposta-${largura}-${tema}`);

        await p.getByRole('button', { name: 'Desfazer' }).click();
        await expect(p.getByText('Desfeita')).toBeVisible();
        await expect(p.getByRole('button', { name: 'Desfazer' })).toHaveCount(0);
        await capturar(page, `desfeita-${largura}-${tema}`);

        // Só se fala em créditos, e nada da conversa fica no aparelho.
        expect(await page.locator('body').innerText()).not.toMatch(/token/i);
        // (O `/eu` guardado tem os códigos das permissões, por isso não se procura "agente".)
        const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
        expect(guardado).not.toMatch(/supino|Troque um exerc|Troquei|conversas|creditos/i);

        if (largura >= 1280) await page.getByRole('button', { name: 'Fechar assistente' }).click();
        else await page.keyboard.press('Escape');
        await expect(campo(page)).toHaveCount(0);
        await expect(botao(page)).toBeFocused();
        await expect(page.getByText('Supino reto com barra').first()).toBeVisible();
        // Reabrir continua a conversa.
        await botao(page).click();
        await expect(painel(page, largura).getByText('Desfeita')).toBeVisible();
        expect(api.naoTratadas.filter((x) => x.includes('/agente'))).toEqual([]);
        expect(api.errosDaPagina).toEqual([]);
      });
    }

    test('publicar pergunta antes e avisa que vai o rascunho inteiro', async ({ page }) => {
      const api = await abrir(page, { largura, rotas: { [`POST /planos-treino/${PLANO_ID}/publicar`]: (_p, r) => json(r, planoDetalhe(false)) } });
      await botao(page).click();
      await campo(page).fill('Troque o supino');
      await enviar(page).click();
      await painel(page, largura).getByRole('button', { name: 'Publicar treino' }).click();
      const pergunta = page.getByRole('alertdialog', { name: 'Publicar treino?' });
      await expect(pergunta.getByText('O aluno passa a ver o rascunho inteiro deste plano, não só o que o assistente mudou.')).toBeVisible();
      await capturar(page, `publicar-${largura}`);
      expect(api.pedidos.filter((p) => p.caminho.endsWith('/publicar'))).toEqual([]);
      await pergunta.getByRole('button', { name: 'Publicar treino' }).click();
      await expect(painel(page, largura).getByText('Publicado', { exact: true })).toBeVisible();
      expect(api.pedidos.filter((p) => p.caminho.endsWith('/publicar'))).toHaveLength(1);
    });

    test('erro da API: diz o que houve e devolve o texto ao campo', async ({ page }) => {
      await abrir(page, { largura, rotas: { 'POST /agente/conversas/{id}/mensagens': erroApi(503, 'Provedor fora.', 'AGENTE_PROVEDOR_INDISPONIVEL') } });
      await botao(page).click();
      await campo(page).fill('Resuma o treino');
      await enviar(page).click();
      await expect(page.getByText('O assistente não respondeu agora. Tente de novo em alguns minutos.')).toBeVisible();
      await expect(campo(page)).toHaveValue('Resuma o treino');
      await expect(enviar(page)).toBeEnabled();
      await capturar(page, `erro-${largura}`);
    });

    test('conexão caiu depois do envio: não repete, relê a conversa', async ({ page }) => {
      const api = await abrir(page, {
        largura,
        rotas: {
          'POST /agente/conversas/{id}/mensagens': (_p, route) => route.abort(),
          'GET /agente/conversas/{id}': { corpo: { id: 'b0000000-0000-4000-8000-000000000001', alunoContextoId: ALUNO_ID, mensagens: [
            { id: 'm1', papel: 'USUARIO', texto: 'Troque o supino', criadoEm: '2026-12-21T12:00:00Z', alteracoes: [] },
            { id: 'm2', papel: 'ASSISTENTE', texto: 'Feito.', criadoEm: '2026-12-21T12:00:09Z', alteracoes: [ALTERACAO] },
          ] } },
        },
      });
      await botao(page).click();
      await campo(page).fill('Troque o supino');
      await enviar(page).click();
      await expect(page.getByText(/^A conexão caiu antes da resposta/)).toBeVisible();
      await expect(enviar(page)).toBeDisabled();
      await capturar(page, `incerto-${largura}`);
      await page.getByRole('button', { name: 'Atualizar conversa' }).click();
      await expect(page.getByText('Feito.', { exact: true })).toBeVisible();
      await expect(campo(page)).toHaveValue('');
      expect(api.pedidos.filter((p) => p.caminho.endsWith('/mensagens'))).toHaveLength(1);
    });

    test('sem créditos: o anel e o motivo dizem, e nada é enviado', async ({ page }) => {
      const api = await abrir(page, { largura, rotas: { 'GET /agente/creditos': { corpo: { ...SALDO, usadosNoCiclo: 200, disponivelMensal: 0, saldoAvulso: 0, disponivelTotal: 0, percentualDisponivel: 0 } } } });
      await botao(page).click();
      await expect(page.getByText('Sem créditos', { exact: true })).toBeVisible();
      await campo(page).fill('Resuma o treino');
      await expect(enviar(page)).toBeDisabled();
      await expect(page.getByText('Sem créditos do assistente.')).toBeVisible();
      await capturar(page, `sem-creditos-${largura}`);
      expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/agente'))).toEqual([]);
    });

    test('desligado no meio do uso: o painel fecha e avisa', async ({ page }) => {
      await abrir(page, { largura, rotas: { 'POST /agente/conversas': erroApi(503, 'Desligado.', 'AGENTE_INDISPONIVEL') } });
      await botao(page).click();
      await campo(page).fill('Resuma o treino');
      await enviar(page).click();
      await expect(page.getByText('O assistente está desligado no momento.')).toBeVisible();
      await expect(campo(page)).toHaveCount(0);
    });

    for (const tema of ['CLARO', 'ESCURO'] as const) {
      test(`Configurações: identidade e preferências (${tema.toLowerCase()})`, async ({ page }) => {
        const permissoes = [...PERMISSOES, 'MARCA_ALTERAR'];
        const lista: PreferenciaDoAgente[] = [];
        const api = await abrir(page, {
          largura, tema, permissoes, caminho: CONFIGURACAO,
          rotas: {
            'GET /agente/preferencias': (_p, r) => json(r, lista),
            'POST /agente/preferencias': (p, r) => {
              const corpo = p.corpo as Omit<PreferenciaDoAgente, 'id'>;
              if (corpo.texto.includes('@')) { const e = erroApi(422, 'Confira.', 'AGENTE_INVALIDO', [{ field: 'texto', message: 'Não guarde contato nem dado de pessoa.' }]); return json(r, e.corpo, 422); }
              lista.push({ id: `f${lista.length}`, ...corpo });
              return json(r, lista.at(-1), 201);
            },
            'DELETE /agente/preferencias/{id}': (_p, r) => { lista.pop(); return r.fulfill({ status: 204 }); },
            'PUT /agente/configuracao': (p, r) => json(r, { ...OVER, ...(p.corpo as object), versao: 1 }),
          },
        });
        await expect(page.getByRole('heading', { level: 1, name: 'Assistente de IA' })).toBeVisible();
        await expect(page.getByText('Nenhuma preferência ainda')).toBeVisible();
        await capturar(page, `config-vazia-${largura}-${tema}`, true);

        const nome = page.getByRole('textbox', { name: 'Nome', exact: true });
        await nome.fill('Max #1');
        await expect(page.getByText('Use só letras, números, espaço, ponto, apóstrofo ou hífen.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Salvar assistente' })).toBeDisabled();
        await nome.fill('Max');
        await page.getByRole('radio', { name: 'Escudo' }).click();
        await expect(page.getByTestId('previa-do-agente').getByTestId('avatar-do-agente-ESCUDO')).toBeAttached();
        await page.getByRole('radio', { name: 'Parceiro' }).click();
        await capturar(page, `config-editando-${largura}-${tema}`, true);
        await page.getByRole('button', { name: 'Salvar assistente' }).click();
        await expect(page.getByText('Assistente salvo.')).toBeVisible();
        expect(api.pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/agente/configuracao')?.corpo).toEqual({ nome: 'Max', estiloAvatar: 'ESCUDO', tom: 'PARCEIRO' });
        // O botão do topo muda na hora.
        await expect(page.getByRole('button', { name: 'Assistente Max' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Salvar assistente' })).toHaveCount(0);

        await page.getByRole('button', { name: 'Adicionar preferência' }).click();
        const folha = page.getByRole('dialog', { name: 'Nova preferência' });
        await folha.getByRole('button', { name: 'Salvar preferência' }).click();
        await expect(folha.getByText('Escreva a preferência.')).toBeVisible();
        await folha.getByRole('textbox', { name: 'Preferência' }).fill('fale com ana@exemplo.test');
        await folha.getByRole('button', { name: 'Salvar preferência' }).click();
        await expect(folha.getByText('Não guarde contato nem dado de pessoa.')).toBeVisible();
        await capturar(page, `config-folha-${largura}-${tema}`);
        await folha.getByRole('textbox', { name: 'Preferência' }).fill('Uso 3 séries nos exercícios isolados');
        await folha.getByRole('button', { name: 'Salvar preferência' }).click();
        await expect(folha).toHaveCount(0);
        await expect(page.getByText('Uso 3 séries nos exercícios isolados')).toBeVisible();
        await capturar(page, `config-cheia-${largura}-${tema}`, true);

        await page.getByRole('button', { name: /^Mais ações da preferência/ }).click();
        await page.getByRole('button', { name: /^Excluir/ }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir preferência' }).click();
        await expect(page.getByText('Nenhuma preferência ainda')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        expect(await page.locator('body').innerText()).not.toMatch(/token/i);
        expect(api.errosDaPagina).toEqual([]);
      });
    }

    test('Configurações sem MARCA_ALTERAR: só leitura; sem alterar treino nem dieta, sem as preferências', async ({ page }) => {
      const api = await abrir(page, { largura, permissoes: [...PERMISSOES_TREINADOR, 'AGENTE_USAR'], caminho: CONFIGURACAO });
      await expect(page.getByText('Para mudar o nome ou a aparência, peça a quem administra a consultoria.')).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Nome', exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Adicionar preferência' })).toHaveCount(0);
      expect(api.pedidos.filter((p) => p.caminho === '/agente/preferencias')).toEqual([]);
      await capturar(page, `config-leitura-${largura}`);
    });

    test('Configurações: erro ao carregar oferece tentar de novo', async ({ page }) => {
      let falhar = true;
      await abrir(page, { largura, permissoes: [...PERMISSOES, 'MARCA_ALTERAR'], caminho: CONFIGURACAO, rotas: { 'GET /agente/configuracao': (_p, r) => (falhar ? json(r, erroApi(500, 'Erro interno.').corpo, 500) : json(r, OVER)) } });
      await expect(page.getByText(/Não foi possível carregar o assistente/)).toBeVisible();
      falhar = false;
      await page.getByRole('button', { name: /Tentar de novo/i }).click();
      await expect(page.getByRole('textbox', { name: 'Nome', exact: true })).toHaveValue('Over');
    });
  });
}

test('com a conversa aberta, alteração não salva no editor bloqueia o envio até salvar', async ({ page }) => {
  await abrir(page, { largura: 1280 });
  await botao(page).click();
  await campo(page).fill('Troque o supino');
  await expect(enviar(page)).toBeEnabled();
  await page.getByRole('button', { name: 'Excluir exercício: Supino reto com barra' }).click();
  await expect(page.getByText('O editor tem alterações não salvas, e o assistente só mexe no que está salvo.')).toBeVisible();
  await expect(enviar(page)).toBeDisabled();
  await capturar(page, 'nao-salvo-1280');
  await page.getByRole('button', { name: 'Salvar rascunho do editor' }).click();
  await expect(enviar(page)).toBeEnabled();
  await expect(campo(page)).toHaveValue('Troque o supino');
});
