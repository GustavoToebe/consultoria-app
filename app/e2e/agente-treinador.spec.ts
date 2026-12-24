import { expect, test } from '@playwright/test';

import type { PreferenciaDoAgente } from '../src/api/tipos';
import { abrir, APARENCIA, APLICADA, botao, campo, capturar, CONFIGURACAO, doAgente, enviar, mensagem, OVER, painel, PERMISSOES, PROPOSTA, RESPOSTA, SALDO } from './agente-treinador.dados';
import { erroApi, json, PERMISSOES_TREINADOR } from './api-falsa';
import { ALUNO_ID } from './editor-inspetor.dados';
import { CLARO, ESCURO } from '../src/tema/tokens';

/**
 * Assistente de IA do treinador (passo 4 de `docs/planos/assistente-operacional-ia.md`): a conversa numa janela junto do balão
 * (PC) ou na folha (celular), os créditos, a proposta de alteração com antes e depois, e a tela em Configurações. O balão está em
 * `balao-do-assistente.spec`. API simulada, só dados fictícios. Capturas em `E2E_CAPTURAS` quando a variável existe.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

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
      test(`pede, confere a prévia, aplica, o editor acompanha e desfaz (${tema.toLowerCase()})`, async ({ page }) => {
        const api = await abrir(page, { largura, tema });
        await expect(page.getByText('Supino reto com barra').first()).toBeVisible();
        await capturar(page, `editor-fechado-${largura}-${tema}`);
        await botao(page).click();
        const p = painel(page, largura);
        const anel = p.getByRole('button', { name: /^Créditos/ }).locator('[role="progressbar"]');
        await expect(anel).toHaveAttribute('aria-valuenow', '72');
        await p.getByRole('button', { name: 'Créditos: 180' }).click();
        await expect(page.getByTestId('detalhe-dos-creditos').getByText('72% disponível. 180 de 250 · Renova em 01/01/2027')).toBeVisible();
        await capturar(page, `creditos-${largura}-${tema}`);
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('detalhe-dos-creditos')).toHaveCount(0);
        await expect(p.getByText('Contexto: Aluna Fictícia')).toBeVisible();
        await expect(p.getByText('O que fazer com Aluna Fictícia?')).toBeVisible();
        await capturar(page, `vazio-${largura}-${tema}`);

        await p.getByRole('button', { name: /^Treino/ }).click();
        await p.getByRole('button', { name: /^Revisar o rascunho/ }).click();
        await expect(campo(page)).toHaveValue('Revise o rascunho do treino de Aluna Fictícia e aponte o que falta ou se repete');
        await campo(page).fill('Troque o supino por outro parecido');
        if (largura >= 1280) await campo(page).press('Enter');
        else await enviar(page).click();
        await expect(p.getByText(RESPOSTA.resposta)).toBeVisible();
        const proposta = p.getByTestId('proposta-do-agente');
        await expect(proposta.getByText('Falta confirmar')).toBeVisible();
        await expect(proposta.getByText('Antes', { exact: true })).toBeVisible();
        await expect(proposta.getByText('Depois', { exact: true })).toBeVisible();
        await expect(proposta.getByText(/Nome: Supino com halteres/)).toBeVisible();
        await expect(proposta.getByText(/Nada foi gravado/)).toBeVisible();
        await expect(proposta.getByTestId('o-que-levei-em-conta').getByText('De onde veio: anamnese de 12/12/2026')).toBeVisible();
        // Os créditos acompanham a resposta, sem outra consulta.
        await expect(p.getByRole('button', { name: 'Créditos: 60' })).toBeVisible();
        await expect(anel).toHaveAttribute('aria-valuenow', '24');
        await expect(anel.locator('circle').nth(1)).toHaveAttribute('stroke', (tema === 'CLARO' ? CLARO : ESCURO).atencao);
        expect(api.pedidos.filter((x) => x.caminho === '/agente/creditos')).toHaveLength(1);
        expect(api.pedidos.find((x) => x.metodo === 'POST' && x.caminho === '/agente/conversas')?.corpo).toEqual({ alunoId: ALUNO_ID });
        expect(api.pedidos.find((x) => x.caminho.endsWith('/mensagens'))?.corpo).toEqual({ texto: 'Troque o supino por outro parecido' });
        // Só a prévia: o editor segue como estava até o clique em Aplicar.
        await expect(page.getByText('Supino com halteres', { exact: true })).toHaveCount(0);
        expect(api.pedidos.filter((x) => x.caminho.startsWith('/agente/propostas'))).toEqual([]);
        expect(await p.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await capturar(page, `proposta-${largura}-${tema}`);
        await proposta.getByRole('button', { name: 'Aplicar no rascunho' }).click();
        await expect(proposta.getByText('Aplicada')).toBeVisible();
        await expect(proposta.getByRole('button', { name: 'Aplicar no rascunho' })).toHaveCount(0);
        expect(api.pedidos.filter((x) => x.caminho.endsWith('/confirmar')).map((x) => x.corpo)).toEqual([null]);
        // No PC o editor ao lado já mostra o rascunho novo.
        if (largura >= 1280) await expect(page.getByText('Supino com halteres', { exact: true }).first()).toBeVisible();
        await capturar(page, `resposta-${largura}-${tema}`);

        await p.getByRole('button', { name: 'Desfazer' }).click();
        await expect(p.getByText('Desfeita')).toBeVisible();
        await expect(p.getByRole('button', { name: 'Desfazer' })).toHaveCount(0);
        await capturar(page, `desfeita-${largura}-${tema}`);

        // Só se fala em créditos, e nada da conversa fica no aparelho.
        expect(await page.locator('body').innerText()).not.toMatch(/token/i);
        // (O `/eu` guardado tem os códigos das permissões, por isso não se procura "agente".)
        const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
        expect(guardado).not.toMatch(/Troque o|Preparei a troca|conversas|creditos/i);

        if (largura >= 1280) await page.getByRole('button', { name: 'Minimizar conversa' }).click();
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

    for (const [caso, rotas, esperado] of [
      ['recusar não grava', {}, 'Recusada'],
      ['o plano mudou depois da prévia: nada é aplicado', {
        [`POST /agente/propostas/${PROPOSTA.id}/confirmar`]: erroApi(409, 'O plano mudou.', 'CONFLITO_EDICAO'),
        [`GET /agente/propostas/${PROPOSTA.id}`]: { corpo: { ...PROPOSTA, situacao: 'CONFLITO' } },
      }, 'Plano mudou'],
      ['a resposta da confirmação se perdeu: relê e mostra o que ficou', {
        [`POST /agente/propostas/${PROPOSTA.id}/confirmar`]: erroApi(500, 'Erro interno.'),
        [`GET /agente/propostas/${PROPOSTA.id}`]: { corpo: APLICADA },
      }, 'Aplicada'],
    ] as const) {
      test(caso, async ({ page }) => {
        const api = await abrir(page, { largura, rotas });
        await botao(page).click();
        await campo(page).fill('Troque o supino');
        await enviar(page).click();
        const proposta = painel(page, largura).getByTestId('proposta-do-agente');
        await proposta.getByRole('button', { name: esperado === 'Recusada' ? 'Recusar' : 'Aplicar no rascunho' }).click();
        await expect(proposta.getByText(esperado, { exact: true })).toBeVisible();
        await expect(proposta.getByRole('button', { name: /^(Aplicar no rascunho|Recusar)$/ })).toHaveCount(0);
        await capturar(page, `proposta-${esperado.toLowerCase().replace(' ', '-')}-${largura}`);
        expect(api.pedidos.filter((x) => /\/(confirmar|recusar)$/.test(x.caminho))).toHaveLength(1);
        expect(api.errosDaPagina).toEqual([]);
      });
    }

    test('erro da API: diz o que houve e devolve o texto ao campo', async ({ page }) => {
      const api = await abrir(page, { largura, rotas: { 'POST /agente/conversas/{id}/mensagens': erroApi(503, 'Provedor fora.', 'AGENTE_PROVEDOR_INDISPONIVEL') } });
      await botao(page).click();
      await campo(page).fill('Resuma o treino');
      await enviar(page).click();
      await expect(page.getByText('Não consegui responder', { exact: true })).toBeVisible();
      await expect(page.getByText('O serviço de IA está fora do ar agora. Espere alguns minutos.')).toBeVisible();
      await expect(campo(page)).toHaveValue('Resuma o treino');
      await expect(enviar(page)).toBeEnabled();
      await capturar(page, `erro-${largura}`);
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect.poll(() => api.pedidos.filter((p) => p.caminho.endsWith('/mensagens')).length).toBe(2);
      await expect(page.getByText('Não consegui responder', { exact: true })).toBeVisible();
      await expect(campo(page)).toHaveValue('Resuma o treino');
    });

    test('conexão caiu depois do envio: não repete, relê a conversa', async ({ page }) => {
      const api = await abrir(page, {
        largura,
        rotas: {
          'POST /agente/conversas/{id}/mensagens': (_p, route) => route.abort(),
          'GET /agente/conversas/{id}': { corpo: { id: 'b0000000-0000-4000-8000-000000000001', alunoContextoId: ALUNO_ID, mensagens: [
            mensagem('m1', 'USUARIO', 'Troque o supino'), mensagem('m2', 'ASSISTENTE', 'Feito.', { proposta: PROPOSTA }),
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
      await expect(page.getByTestId('proposta-do-agente')).toBeVisible();
      await expect(campo(page)).toHaveValue('');
      expect(api.pedidos.filter((p) => p.caminho.endsWith('/mensagens'))).toHaveLength(1);
    });

    test('sem créditos: o número e o motivo dizem, e nada é enviado', async ({ page }) => {
      const api = await abrir(page, { largura, rotas: { 'GET /agente/creditos': { corpo: { ...SALDO, usadosNoCiclo: 200, disponivelMensal: 0, saldoAvulso: 0, disponivelTotal: 0, percentualDisponivel: 0 } } } });
      await botao(page).click();
      await expect(painel(page, largura).getByRole('button', { name: 'Créditos: 0' })).toBeVisible();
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
      test(`Configurações: jeito de responder e preferências (${tema.toLowerCase()})`, async ({ page }) => {
        const permissoes = [...PERMISSOES, 'MARCA_ALTERAR'];
        const lista: PreferenciaDoAgente[] = [];
        const api = await abrir(page, {
          largura, tema, permissoes, caminho: APARENCIA,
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
        await expect(page.getByRole('heading', { level: 1, name: 'Aparência do Over' })).toBeVisible();
        await expect(page.getByText('Nenhuma preferência ainda')).toBeVisible();
        await capturar(page, `config-vazia-${largura}-${tema}`, true);

        // Ele se chama Over para todos: não há nome para trocar.
        await expect(page.getByRole('textbox', { name: 'Nome', exact: true })).toHaveCount(0);
        await expect(page.getByText(/Até 30 caracteres/)).toHaveCount(0);
        // O símbolo é sempre o do Overtraining: não há aparência para escolher nem imagem para enviar.
        await expect(page.getByTestId('previa-do-agente').getByTestId('simbolo-do-over')).toBeAttached();
        await expect(page.getByText('Aparência', { exact: true })).toHaveCount(0);
        await expect(page.getByRole('button', { name: /imagem/i })).toHaveCount(0);
        const previa = page.getByTestId('previa-do-agente');
        await expect(previa.getByText('Exemplo', { exact: true })).toBeVisible();
        const exemplos = new Set<string>();
        for (const jeito of ['Direto', 'Detalhista', 'Parceiro']) {
          await page.getByRole('radio', { name: jeito }).click();
          exemplos.add(await previa.innerText());
        }
        expect(exemplos.size).toBe(3);
        await capturar(page, `config-editando-${largura}-${tema}`, true);
        await page.getByRole('button', { name: 'Salvar assistente' }).click();
        await expect(page.getByText('Assistente salvo.')).toBeVisible();
        expect(api.pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/agente/configuracao')?.corpo).toEqual({ tom: 'PARCEIRO' });
        await expect(page.getByRole('button', { name: 'Falar com o Over' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Salvar assistente' })).toHaveCount(0);

        const folha = page.getByRole('dialog', { name: 'Nova preferência' });
        // O exemplo só enche o formulário; nada é salvo sem a pessoa.
        await page.getByRole('button', { name: /^Troque alimento só por outro do mesmo grupo/ }).click();
        await expect(folha.getByRole('textbox', { name: 'Preferência' })).toHaveValue('Troque alimento só por outro do mesmo grupo');
        await expect(folha.getByRole('radio', { name: 'Dieta' })).toBeChecked();
        await folha.getByRole('button', { name: 'Cancelar' }).click();
        await expect(folha).toHaveCount(0);
        expect(lista).toEqual([]);

        await page.getByRole('button', { name: 'Adicionar preferência' }).click();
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

        // Com o aviso na tela o balão sobe; quando ele some, o balão desce e podia engolir o clique no meio (mouse apertado no
        // "⋯", solto no balão). Espera o aviso sair, rola até o "⋯" e só clica quando ele está livre.
        await expect(page.getByRole('button', { name: 'Fechar aviso' })).toHaveCount(0);
        const mais = page.getByRole('button', { name: /^Mais ações da preferência/ });
        await expect.poll(() => mais.evaluate((e) => {
          e.scrollIntoView({ block: 'center' });
          const r = e.getBoundingClientRect();
          return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        })).toBe(true);
        await mais.click();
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
      await expect(page.getByText('Para mudar o jeito de responder, peça a quem administra a consultoria.')).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Nome', exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Adicionar preferência' })).toHaveCount(0);
      expect(api.pedidos.filter((p) => p.caminho === '/agente/preferencias')).toEqual([]);
      await capturar(page, `config-leitura-${largura}`);
    });

    test('Configurações: erro ao carregar oferece tentar de novo', async ({ page }) => {
      let falhar = true;
      await abrir(page, { largura, permissoes: [...PERMISSOES, 'MARCA_ALTERAR'], caminho: APARENCIA, rotas: { 'GET /agente/configuracao': (_p, r) => (falhar ? json(r, erroApi(500, 'Erro interno.').corpo, 500) : json(r, OVER)) } });
      await expect(page.getByText(/Não foi possível carregar o assistente/)).toBeVisible();
      falhar = false;
      await page.getByRole('button', { name: /Tentar de novo/i }).click();
      await expect(page.getByRole('radio', { name: 'Direto' })).toBeChecked();
    });
  });
}

test('na conversa sem aluno, um toque continua na conversa do aluno citado com o mesmo pedido', async ({ page }) => {
  let primeira = true;
  const api = await abrir(page, { largura: 390, caminho: CONFIGURACAO, rotas: {
    'POST /agente/conversas/{id}/mensagens': (_p, route) => {
      const sugestao = primeira ? { alunoSugerido: { id: ALUNO_ID, nome: 'Aluna Fictícia' } } : null;
      primeira = false;
      return json(route, { ...RESPOSTA, proposta: null, resposta: 'Posso continuar na conversa dela.', ...sugestao });
    },
  } });
  await botao(page).click();
  const p = painel(page, 390);
  await campo(page).fill('Ajuste o treino da Aluna Fictícia');
  await enviar(page).click();
  await p.getByRole('button', { name: 'Continuar na conversa de Aluna Fictícia' }).click();
  await expect(p.getByText('Contexto: Aluna Fictícia')).toBeVisible();
  await expect(p.getByRole('button', { name: /^Continuar na conversa/ })).toHaveCount(0);
  await expect.poll(() => api.pedidos.filter((x) => x.metodo === 'POST' && x.caminho === '/agente/conversas').map((x) => x.corpo))
    .toEqual([{ alunoId: null }, { alunoId: ALUNO_ID }]);
  await expect.poll(() => api.pedidos.filter((x) => x.caminho.endsWith('/mensagens')).map((x) => x.corpo))
    .toEqual([{ texto: 'Ajuste o treino da Aluna Fictícia' }, { texto: 'Ajuste o treino da Aluna Fictícia' }]);
  expect(api.errosDaPagina).toEqual([]);
});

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

for (const [largura, tema] of [[360, 'CLARO'], [3440, 'ESCURO']] as const) {
  test(`saúde do aluno fora da IA: o lembrete fica junto do campo, sem o motivo (${largura} px)`, async ({ page }) => {
    const api = await abrir(page, { largura, tema, rotas: { [`GET /agente/alunos/${ALUNO_ID}/saude`]: { corpo: { bloqueada: true } } } });
    await botao(page).click();
    const p = painel(page, largura);
    await expect(p.getByText('Não escreva dados de saúde deste aluno.')).toBeVisible();
    await expect(campo(page)).toBeVisible();
    expect(await p.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await capturar(page, `lembrete-de-saude-${largura}-${tema}`);
    // Sem o aluno no contexto, some.
    await p.getByRole('button', { name: 'Tirar Aluna Fictícia do contexto' }).click();
    await expect(p.getByText('Não escreva dados de saúde deste aluno.')).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('saúde do aluno fora da IA: a releitura que falha não apaga o lembrete', async ({ page }) => {
  let leituras = 0;
  const api = await abrir(page, { largura: 1280, rotas: { [`GET /agente/alunos/${ALUNO_ID}/saude`]: (_p, r) => {
    leituras += 1;
    return leituras === 1 ? json(r, { bloqueada: true }) : json(r, erroApi(500, 'Erro interno.').corpo, 500);
  } } });
  await botao(page).click();
  const lembrete = painel(page, 1280).getByText('Não escreva dados de saúde deste aluno.');
  await expect(lembrete).toBeVisible();
  await campo(page).fill('Resuma o treino');
  await enviar(page).click();
  await expect(painel(page, 1280).getByText(RESPOSTA.resposta)).toBeVisible();
  await expect.poll(() => leituras).toBeGreaterThan(1);
  await page.waitForTimeout(300);
  await expect(lembrete).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('a conversa fica com o aluno com que começou, mesmo noutra tela; o outro pede conversa nova', async ({ page }) => {
  await abrir(page, { largura: 1280 });
  await botao(page).click();
  await campo(page).fill('Resuma o treino');
  await enviar(page).click();
  const p = painel(page, 1280);
  await expect(p.getByText(RESPOSTA.resposta)).toBeVisible();
  await page.getByRole('link', { name: /^Biblioteca/ }).click();
  await expect(page).toHaveURL(/\/treinador\/biblioteca/);
  await expect(p.getByText('Contexto: Aluna Fictícia')).toBeVisible();
  await p.getByRole('button', { name: 'Nova conversa' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Começar outra' }).click();
  await expect(p.getByTestId('contexto-do-agente')).toHaveCount(0);
});

test('o que o acesso não permite mais aparece como indisponível, na lista e na conversa', async ({ page }) => {
  const id = 'b0000000-0000-4000-8000-0000000000cc';
  const datas = { criadoEm: '2026-12-21T12:00:00Z', atualizadoEm: '2026-12-21T12:01:00Z' };
  const api = await abrir(page, {
    largura: 390,
    rotas: {
      'GET /agente/conversas': { corpo: [{ id, titulo: null, oculta: true, alunoContextoId: null, ...datas }] },
      [`GET /agente/conversas/${id}`]: { corpo: { id, alunoContextoId: null, mensagens: [
        mensagem('m1', 'USUARIO', 'Veja o exame'), mensagem('m2', 'ASSISTENTE', '', { texto: null, oculta: true }),
      ] } },
    },
  });
  await botao(page).click();
  await page.getByRole('button', { name: 'Mais opções do assistente' }).click();
  await page.getByRole('button', { name: /^Conversas/ }).click();
  await page.getByRole('button', { name: /^Conversa indisponível/ }).click();
  await expect(page.getByText('Esta resposta não está mais disponível para o seu acesso.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Atualizar conversa' })).toHaveCount(0);
  await capturar(page, 'oculta-390');
  expect(api.errosDaPagina).toEqual([]);
});

test('outro turno em andamento: diz o que o servidor disse e mantém o texto', async ({ page }) => {
  await abrir(page, { largura: 390, rotas: { 'POST /agente/conversas/{id}/mensagens': erroApi(409, 'Espere a resposta anterior chegar.', 'AGENTE_EM_ANDAMENTO') } });
  await botao(page).click();
  await campo(page).fill('Resuma o treino');
  await enviar(page).click();
  await expect(page.getByText('Espere a resposta anterior chegar.')).toBeVisible();
  await expect(campo(page)).toHaveValue('Resuma o treino');
});

test('quem só vê as preferências não tem botão de criar nem de mudar, nem exemplo', async ({ page }) => {
  let lista: PreferenciaDoAgente[] = [{ id: 'f1', categoria: 'TREINO', texto: '3 séries nos isolados' }];
  await abrir(page, { largura: 390, caminho: APARENCIA, rotas: { 'GET /agente/preferencias': (_p, r) => json(r, lista) } });
  await expect(page.getByText('3 séries nos isolados')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Mais ações da preferência|^Adicionar preferência/ })).toHaveCount(0);
  lista = [];
  await page.reload();
  await expect(page.getByText('Nenhuma preferência ainda')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Exemplos de preferência' })).toHaveCount(0);
});
