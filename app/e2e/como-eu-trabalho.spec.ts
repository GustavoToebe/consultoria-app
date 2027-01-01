import { expect, test, type Page } from '@playwright/test';

import type { ComoEuTrabalho, SecaoDoMetodo, SugestaoDoAgente } from '../src/api/tipos';
import { abrir, botao, campo, capturar, CONFIGURACAO, enviar, painel, PERMISSOES, RESPOSTA, type Opcoes } from './agente-treinador.dados';
import { erroApi, json, type RespostasApi } from './api-falsa';

/**
 * Configurações › Assistente de IA, passo A3: "Como eu trabalho" (com o Começo rápido), "O que o Over percebeu" e o cartão
 * "Guardar isso?" da conversa. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const GRAVA = [...PERMISSOES, 'MARCA_ALTERAR'];
const TRABALHO = `${CONFIGURACAO}?aba=trabalho`;
const PERCEBEU = `${CONFIGURACAO}?aba=percebeu`;
const TITULOS: [SecaoDoMetodo, string][] = [
  ['DIVISAO', 'Divisão de treino'], ['VOLUME', 'Volume e séries'], ['DESCANSO', 'Descanso'], ['TECNICAS', 'Técnicas'], ['EXERCICIOS', 'Exercícios preferidos e evitados'],
  ['DIETA', 'Dieta'], ['JEITO_DE_FALAR', 'Jeito de falar com o aluno'], ['OUTROS', 'Outros'], ['POSTS', 'Nos meus posts'],
];
const PERGUNTAS: ComoEuTrabalho['comecoRapido'] = [
  { secao: 'DIVISAO', pergunta: 'Como você costuma dividir o treino?', opcoes: ['Superior e inferior', 'Empurrar, puxar e pernas', 'Corpo inteiro'] },
  { secao: 'VOLUME', pergunta: 'Quantas séries por exercício?', opcoes: ['3 séries por exercício', '4 séries nos compostos e 3 nos isolados'] },
  { secao: 'DESCANSO', pergunta: 'Quanto de descanso entre as séries?', opcoes: ['60 a 90 segundos', '2 minutos nos compostos'] },
];
const CHEIO: Partial<Record<SecaoDoMetodo, string>> = {
  DIVISAO: 'Superior e inferior, quatro vezes na semana\nPernas sempre em dias separados',
  VOLUME: '4 séries nos compostos e 3 nos isolados\nNo máximo 20 séries por sessão',
  EXERCICIOS: 'Prefiro halteres à barra no supino para quem relata desconforto',
  DIETA: 'Troque alimento só por outro do mesmo grupo',
  JEITO_DE_FALAR: 'Frases curtas, sem termo técnico',
};
const SUGESTOES: SugestaoDoAgente[] = [
  { id: '80000001-0000-4000-8000-000000000000', secao: 'DESCANSO', texto: 'Descanso de 90 segundos nos isolados', motivo: 'Visto em 14 de 18 alunos', origem: 'PLANOS' },
  { id: '80000002-0000-4000-8000-000000000000', secao: 'EXERCICIOS', texto: 'Trocar a barra por halteres no supino', motivo: 'Você fez este ajuste em 3 alunos depois de aplicar uma proposta', origem: 'AJUSTE' },
  { id: '80000003-0000-4000-8000-000000000000', secao: 'OUTROS', texto: 'Não propor troca de divisão no meio do ciclo', motivo: 'Você recusou 3 propostas deste tipo', origem: 'RECUSA' },
  { id: '80000004-0000-4000-8000-000000000000', secao: 'TECNICAS', texto: 'Drop-set só na última série do isolado', motivo: 'Lido na fonte Método de hipertrofia', origem: 'FONTE' },
];

/** O servidor de mentira: guarda os textos, confere a versão e conta como a API. */
function servidor(textos: Partial<Record<SecaoDoMetodo, string>> = CHEIO, sugestoes = SUGESTOES, ativas = true) {
  const s = { textos: { ...textos }, versoes: {} as Partial<Record<SecaoDoMetodo, number>>, sugestoes: structuredClone(sugestoes), ativas, guardados: [] as { id: string; secao: SecaoDoMetodo; texto: string }[] };
  const versao = (secao: SecaoDoMetodo) => `v${s.versoes[secao] ?? 0}`;
  const linhas = (secao: SecaoDoMetodo) => (s.textos[secao] ?? '').split('\n').filter(Boolean);
  const mudar = (secao: SecaoDoMetodo, texto: string) => { s.textos[secao] = texto; s.versoes[secao] = (s.versoes[secao] ?? 0) + 1; };
  const secao = ([codigo, titulo]: [SecaoDoMetodo, string]) => ({ secao: codigo, titulo, texto: s.textos[codigo] ?? '', versao: versao(codigo) });
  const tudo = (): ComoEuTrabalho => ({ secoes: TITULOS.map(secao), total: TITULOS.reduce((n, [c]) => n + linhas(c).length, 0), maximo: 100, comecoRapido: PERGUNTAS }) as ComoEuTrabalho;
  const lista = () => ({ ativas: s.ativas, itens: s.ativas ? s.sugestoes : [] });
  const rotas: RespostasApi = {
    'GET /agente/como-eu-trabalho': (_p, r) => json(r, tudo()),
    'PUT /agente/como-eu-trabalho/{secao}': (p, r) => {
      const codigo = p.caminho.split('/').at(-1) as SecaoDoMetodo;
      const corpo = p.corpo as { texto: string; versao: string };
      if (corpo.versao !== versao(codigo)) return json(r, erroApi(409, 'Esta seção mudou. Recarregue para ver a versão atual.', 'CONFLITO_EDICAO').corpo, 409);
      const contato = corpo.texto.split('\n').findIndex((l) => l.includes('@'));
      if (contato >= 0) return json(r, erroApi(422, `Linha ${contato + 1}: Não guarde e-mail, telefone, documento ou endereço de site.`, 'AGENTE_INVALIDO').corpo, 422);
      mudar(codigo, corpo.texto);
      return json(r, secao(TITULOS.find(([c]) => c === codigo)!));
    },
    'POST /agente/preferencias': (p, r) => {
      const corpo = p.corpo as { secao: SecaoDoMetodo; texto: string };
      const novo = { id: `g${s.guardados.length}`, ...corpo };
      s.guardados.push(novo);
      mudar(corpo.secao, [...linhas(corpo.secao), corpo.texto].join('\n'));
      return json(r, novo, 201);
    },
    'PUT /agente/preferencias/{id}': (p, r) => {
      const g = s.guardados.find((x) => p.caminho.endsWith(x.id))!;
      const corpo = p.corpo as { secao: SecaoDoMetodo; texto: string };
      mudar(g.secao, linhas(g.secao).map((l) => (l === g.texto ? corpo.texto : l)).join('\n'));
      Object.assign(g, corpo);
      return json(r, g);
    },
    'GET /agente/sugestoes': (_p, r) => json(r, lista()),
    'PUT /agente/sugestoes/ativas': (p, r) => { s.ativas = (p.corpo as { ativas: boolean }).ativas; return json(r, lista()); },
    'POST /agente/sugestoes/{id}/aceitar': (p, r) => {
      const alvo = s.sugestoes.find((x) => p.caminho.includes(x.id));
      if (!alvo) return json(r, erroApi(409, 'Esta sugestão já foi decidida.', 'SUGESTAO_JA_DECIDIDA').corpo, 409);
      s.sugestoes = s.sugestoes.filter((x) => x !== alvo);
      const aceita = { ...alvo, ...(p.corpo as object | null) };
      mudar(aceita.secao, [...linhas(aceita.secao), aceita.texto].join('\n'));
      return json(r, aceita);
    },
    'POST /agente/sugestoes/{id}/recusar': (p, r) => { s.sugestoes = s.sugestoes.filter((x) => !p.caminho.includes(x.id)); return r.fulfill({ status: 204 }); },
  };
  return { s, rotas, mudar };
}

const abrirTela = (page: Page, o: Partial<Opcoes> & { largura: number }) => abrir(page, { permissoes: GRAVA, caminho: TRABALHO, ...o });
const tela = (page: Page) => page.getByTestId('configuracao-do-agente');
const secao = (page: Page, titulo: string) => page.getByRole('list', { name: 'Seções' }).getByRole('button', { name: new RegExp(`^${titulo}, `) });
const texto = (page: Page, titulo: string) => page.getByRole('textbox', { name: `Combinados de ${titulo}` });
const salvar = (page: Page) => page.getByRole('button', { name: 'Salvar seção' });
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const largura of [390, 1280]) {
  test.describe(`Como eu trabalho em ${largura} px`, () => {
    test('a aba abre pelo endereço, a seção é escrita e salva com um combinado por linha', async ({ page }) => {
      const { s, rotas } = servidor();
      const api = await abrirTela(page, { largura, caminho: CONFIGURACAO, rotas });
      await page.getByRole('tab', { name: 'Como eu trabalho' }).click();
      await expect(page).toHaveURL(/aba=trabalho/);
      await expect(page.getByText('7 de 100 combinados')).toBeVisible();
      await secao(page, 'Volume e séries').click();
      await expect(texto(page, 'Volume e séries')).toHaveValue(CHEIO.VOLUME!);
      await texto(page, 'Volume e séries').fill(`${CHEIO.VOLUME}\n\n  Aquecimento   não conta como série \nno máximo 20 series por sessão`);
      await capturar(page, `trabalho-editando-${largura}`);
      await salvar(page).click();
      await expect(page.getByText('Seção salva.')).toBeVisible();
      // Linha vazia, espaço sobrando e repetida (sem contar acento) não vão.
      expect(s.textos.VOLUME).toBe(`${CHEIO.VOLUME}\nAquecimento não conta como série`);
      await expect(page.getByText('8 de 100 combinados')).toBeVisible();
      await expect(salvar(page)).toHaveCount(0);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('a seção dos posts avisa que não vale na conversa', async ({ page }) => {
      await abrirTela(page, { largura, rotas: servidor().rotas });
      const nota = page.getByText('Esta seção vale só quando o Over escreve um post, não na conversa');
      await secao(page, 'Volume e séries').click();
      await expect(texto(page, 'Volume e séries')).toBeVisible();
      await expect(nota).toHaveCount(0);
      if (largura < 1000) await page.goBack();
      await secao(page, 'Nos meus posts').click();
      await expect(nota).toBeVisible();
      await capturar(page, `trabalho-posts-${largura}`);
    });

    test('vazio: o Começo rápido guarda no toque, deixa pular, voltar e trocar a resposta', async ({ page }) => {
      const { s, rotas } = servidor({});
      const api = await abrirTela(page, { largura, rotas });
      await expect(page.getByText('perguntas com respostas prontas', { exact: false })).toBeVisible();
      await capturar(page, `trabalho-vazio-${largura}`);
      await page.getByRole('button', { name: 'Começo rápido' }).click();
      const folha = page.getByRole('dialog', { name: /^Começo rápido/ });
      await expect(folha.getByText('Pergunta 1 de 3')).toBeVisible();
      await capturar(page, `trabalho-comeco-${largura}`);
      await folha.getByRole('button', { name: 'Superior e inferior' }).click();
      await expect(folha.getByText('Pergunta 2 de 3')).toBeVisible();
      await expect(folha.getByRole('group', { name: 'Quantas séries por exercício?' })).toBeFocused();
      await folha.getByRole('button', { name: 'Voltar' }).click();
      await expect(folha.getByRole('button', { name: 'Superior e inferior, guardada' })).toBeVisible();
      await capturar(page, `trabalho-comeco-guardada-${largura}`);
      await folha.getByRole('button', { name: 'Corpo inteiro' }).click();
      await folha.getByRole('button', { name: 'Pular' }).click();
      await folha.getByRole('button', { name: '60 a 90 segundos' }).click();
      await expect(folha).toHaveCount(0);
      await expect(page.getByText('2 combinados guardados.')).toBeVisible();
      expect(s.textos).toEqual({ DIVISAO: 'Corpo inteiro', DESCANSO: '60 a 90 segundos' });
      await expect(page.getByText('2 de 100 combinados')).toBeVisible();
      // A pergunta sem resposta continua à mão.
      await page.getByRole('button', { name: 'Começo rápido' }).click();
      await expect(folha.getByText('Pergunta 1 de 1')).toBeVisible();
      expect(api.errosDaPagina).toEqual([]);
    });

    test('Começo rápido: a recusa aparece na folha e a pergunta não anda', async ({ page }) => {
      await abrirTela(page, { largura, rotas: { ...servidor({}).rotas, 'POST /agente/preferencias': erroApi(409, 'O limite é de 100 combinados.', 'AGENTE_PREFERENCIAS_LIMITE') } });
      await page.getByRole('button', { name: 'Começo rápido' }).click();
      const folha = page.getByRole('dialog', { name: /^Começo rápido/ });
      await folha.getByRole('button', { name: 'Corpo inteiro' }).click();
      await expect(folha.getByText(/A consultoria chegou ao limite de combinados/)).toBeVisible();
      await expect(folha.getByText('Pergunta 1 de 3')).toBeVisible();
    });

    test('a linha recusada aparece no campo com o começo dela, e o texto fica', async ({ page }) => {
      const { s, rotas } = servidor();
      await abrirTela(page, { largura, rotas });
      await secao(page, 'Descanso').click();
      await texto(page, 'Descanso').fill('90 segundos nos isolados\nDúvidas em treino@exemplo.test');
      await salvar(page).click();
      await expect(page.getByText('Linha 2 (“Dúvidas em treino@exemplo.test”): Não guarde e-mail, telefone, documento ou endereço de site.')).toBeVisible();
      await expect(texto(page, 'Descanso')).toBeFocused();
      await capturar(page, `trabalho-erro-linha-${largura}`);
      await texto(page, 'Descanso').fill('a'.repeat(241));
      await salvar(page).click();
      await expect(page.getByText(/use até 240 caracteres \(tem 241\)/)).toBeVisible();
      expect(s.textos.DESCANSO).toBeUndefined();
    });

    test('conflito: nada se perde; junta os dois e salva em cima da versão nova', async ({ page }) => {
      const { s, rotas, mudar } = servidor();
      await abrirTela(page, { largura, rotas });
      await secao(page, 'Dieta').click();
      await texto(page, 'Dieta').fill(`${CHEIO.DIETA}\nÁgua sempre no plano`);
      mudar('DIETA', `${CHEIO.DIETA}\nQuatro refeições por dia`);
      await salvar(page).click();
      await expect(page.getByText('Esta seção mudou em outro lugar')).toBeVisible();
      await expect(page.getByRole('listitem').filter({ hasText: /^Quatro refeições por dia$/ })).toBeVisible();
      await expect(texto(page, 'Dieta')).toHaveValue(`${CHEIO.DIETA}\nÁgua sempre no plano`);
      await capturar(page, `trabalho-conflito-${largura}`);
      await page.getByRole('button', { name: 'Juntar os dois' }).click();
      await expect(texto(page, 'Dieta')).toBeFocused();
      await expect(page.getByText('Esta seção mudou em outro lugar')).toHaveCount(0);
      await salvar(page).click();
      await expect(page.getByText('Seção salva.')).toBeVisible();
      expect(s.textos.DIETA).toBe(`${CHEIO.DIETA}\nQuatro refeições por dia\nÁgua sempre no plano`);
    });

    test('texto não salvo: pergunta antes de sair da seção, e continuar mantém o que foi escrito', async ({ page }) => {
      await abrirTela(page, { largura, rotas: servidor().rotas });
      await secao(page, 'Descanso').click();
      await texto(page, 'Descanso').fill('90 segundos');
      const sair = largura >= 1280 ? secao(page, 'Dieta') : page.getByRole('dialog', { name: 'Descanso' }).getByRole('button', { name: 'Cancelar' });
      await sair.click();
      const aviso = page.getByRole('alertdialog');
      await expect(aviso).toBeVisible();
      await capturar(page, `trabalho-nao-salvo-${largura}`);
      await aviso.getByRole('button', { name: 'Continuar editando' }).click();
      await expect(texto(page, 'Descanso')).toHaveValue('90 segundos');
      if (largura >= 1280) {
        await page.getByRole('tab', { name: 'O que o Over percebeu' }).click();
        await aviso.getByRole('button', { name: 'Continuar editando' }).click();
        await expect(page).toHaveURL(/aba=trabalho/);
      }
      await sair.click();
      await aviso.getByRole('button', { name: 'Sair sem salvar' }).click();
      await expect(texto(page, 'Descanso')).toHaveCount(0);
      await secao(page, 'Descanso').click();
      await expect(texto(page, 'Descanso')).toHaveValue('');
    });

    test('quem só vê lê os combinados, sem campo nem botão; sem nenhum, a tela diz quem escreve', async ({ page }) => {
      const { s, rotas } = servidor();
      await abrirTela(page, { largura, permissoes: PERMISSOES, rotas });
      await secao(page, 'Volume e séries').click();
      await expect(page.getByRole('listitem').filter({ hasText: /^No máximo 20 séries por sessão$/ })).toBeVisible();
      await expect(page.getByRole('textbox', { name: /^Combinados/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Começo rápido|Salvar seção/ })).toHaveCount(0);
      await capturar(page, `trabalho-leitura-${largura}`);
      s.textos = {};
      await page.reload();
      await expect(page.getByText('Nenhum combinado ainda')).toBeVisible();
      await capturar(page, `trabalho-leitura-vazia-${largura}`);
    });

    test('erro ao carregar oferece tentar de novo; erro ao salvar mantém o texto', async ({ page }) => {
      let falhar = true;
      const { rotas } = servidor();
      const ler = rotas['GET /agente/como-eu-trabalho'] as (p: never, r: never) => unknown;
      const erro = erroApi(500, 'Erro interno.');
      await abrirTela(page, { largura, rotas: { ...rotas, 'GET /agente/como-eu-trabalho': (p, r) => (falhar ? json(r, erro.corpo, 500) : ler(p as never, r as never)) as Promise<void>, 'PUT /agente/como-eu-trabalho/{secao}': erro } });
      await expect(page.getByText(/Não foi possível carregar o Como eu trabalho/)).toBeVisible();
      await capturar(page, `trabalho-erro-${largura}`);
      falhar = false;
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await secao(page, 'Descanso').click();
      await texto(page, 'Descanso').fill('90 segundos');
      await salvar(page).click();
      await expect(page.getByText(/A seção não foi salva/)).toBeVisible();
      await expect(texto(page, 'Descanso')).toHaveValue('90 segundos');
    });
  });

  test.describe(`O que o Over percebeu em ${largura} px`, () => {
    const sugestoes = (page: Page) => page.getByRole('list', { name: 'Sugestões' }).getByRole('listitem');

    test('aceitar guarda, recusar tira, editar ajusta antes de guardar', async ({ page }) => {
      const { s, rotas } = servidor();
      const api = await abrirTela(page, { largura, caminho: PERCEBEU, rotas });
      await expect(sugestoes(page)).toHaveCount(4);
      await expect(page.getByText('Visto em 14 de 18 alunos')).toBeVisible();
      await page.getByRole('button', { name: 'Aceitar: Descanso de 90 segundos nos isolados' }).click();
      await expect(page.getByText('Guardado em Descanso.')).toBeVisible();
      await expect(sugestoes(page)).toHaveCount(3);
      expect(s.textos.DESCANSO).toBe('Descanso de 90 segundos nos isolados');
      await expect(page.getByRole('group', { name: 'Sugestões', exact: true })).toBeFocused();

      await page.getByRole('button', { name: /^Recusar: Não propor/ }).click();
      await expect(page.getByText('Sugestão recusada.')).toBeVisible();
      await expect(sugestoes(page)).toHaveCount(2);

      await page.getByRole('button', { name: /^Editar: Drop-set/ }).click();
      const folha = page.getByRole('dialog', { name: 'Editar sugestão' });
      await expect(folha.getByRole('radio', { name: 'Técnicas' })).toBeChecked();
      await capturar(page, `percebeu-editar-${largura}`);
      await folha.getByRole('textbox', { name: 'Combinado' }).fill('');
      await folha.getByRole('button', { name: 'Guardar combinado' }).click();
      await expect(folha.getByText('Escreva o combinado.')).toBeVisible();
      await folha.getByRole('textbox', { name: 'Combinado' }).fill('Drop-set só na última série');
      await folha.getByRole('radio', { name: 'Volume e séries' }).click();
      await folha.getByRole('button', { name: 'Guardar combinado' }).click();
      await expect(folha).toHaveCount(0);
      await expect(page.getByText('Guardado em Volume e séries.')).toBeVisible();
      expect(s.textos.VOLUME).toBe(`${CHEIO.VOLUME}\nDrop-set só na última série`);
      expect(api.pedidos.filter((p) => p.caminho.endsWith('/aceitar')).at(-1)?.corpo).toEqual({ secao: 'VOLUME', texto: 'Drop-set só na última série' });
      expect(api.errosDaPagina).toEqual([]);
    });

    test('desligar tira a lista; vazio explica de onde as sugestões vêm', async ({ page }) => {
      const { s, rotas } = servidor();
      await abrirTela(page, { largura, caminho: PERCEBEU, rotas });
      const chave = page.getByRole('switch', { name: 'Sugerir coisas novas' });
      await chave.click();
      await expect(page.getByText('Sugestões desligadas')).toBeVisible();
      await capturar(page, `percebeu-desligado-${largura}`);
      expect(s.ativas).toBe(false);
      s.sugestoes = [];
      await chave.click();
      await expect(page.getByText('Nada novo por enquanto')).toBeVisible();
      await capturar(page, `percebeu-vazio-${largura}`);
    });

    test('já decidida em outro lugar: avisa e relê; recusa da API fica no cartão', async ({ page }) => {
      const { s, rotas } = servidor();
      const aceitar = rotas['POST /agente/sugestoes/{id}/aceitar'] as (p: never, r: never) => Promise<void>;
      let cheio = true;
      await abrirTela(page, { largura, caminho: PERCEBEU, rotas: { ...rotas, 'POST /agente/sugestoes/{id}/aceitar': (p, r) => (cheio ? json(r, erroApi(409, 'O limite é de 100 combinados.', 'AGENTE_PREFERENCIAS_LIMITE').corpo, 409) : aceitar(p as never, r as never)) } });
      await page.getByRole('button', { name: /^Aceitar: Descanso/ }).click();
      await expect(sugestoes(page).first().getByText(/A consultoria chegou ao limite de combinados/)).toBeVisible();
      await capturar(page, `percebeu-erro-${largura}`);
      cheio = false;
      s.sugestoes = s.sugestoes.slice(1);
      await page.getByRole('button', { name: /^Aceitar: Descanso/ }).click();
      await expect(page.getByText('Esta sugestão já tinha sido decidida.')).toBeVisible();
      await expect(sugestoes(page)).toHaveCount(3);
    });

    test('quem só vê lê as sugestões, sem decidir', async ({ page }) => {
      await abrirTela(page, { largura, permissoes: PERMISSOES, caminho: PERCEBEU, rotas: servidor().rotas });
      await expect(sugestoes(page)).toHaveCount(4);
      await expect(page.getByRole('button', { name: /^(Aceitar|Editar|Recusar)/ })).toHaveCount(0);
      await expect(tela(page).getByRole('switch')).toHaveCount(0);
      await capturar(page, `percebeu-leitura-${largura}`);
    });
  });

  test.describe(`Guardar isso? em ${largura} px`, () => {
    const comCombinado: RespostasApi = { 'POST /agente/conversas/{id}/mensagens': { corpo: { ...RESPOSTA, resposta: 'Certo, nos isolados ficam 3 séries.', proposta: null, combinado: { secao: 'VOLUME', texto: 'Nos isolados, 3 séries' } } } };
    async function corrigir(page: Page) {
      await botao(page).click();
      await campo(page).fill('Nos isolados são 3 séries, vale para as próximas');
      await enviar(page).click();
      return painel(page, largura).getByTestId('combinado-do-agente');
    }

    test('só o toque guarda; o link abre a aba já com o combinado', async ({ page }) => {
      const { s, rotas } = servidor();
      const api = await abrirTela(page, { largura, caminho: `${CONFIGURACAO}?fonte=60000001-0000-4000-8000-000000000000`, rotas: { ...rotas, ...comCombinado } });
      const cartao = await corrigir(page);
      await expect(cartao.getByText('Nos isolados, 3 séries')).toBeVisible();
      await expect(cartao.getByText('Vai para Como eu trabalho › Volume e séries e vale para toda a equipe.')).toBeVisible();
      await capturar(page, `guardar-${largura}`);
      expect(s.guardados).toEqual([]);
      await cartao.getByRole('button', { name: 'Guardar', exact: true }).click();
      await expect(cartao.getByText('Guardado', { exact: true })).toBeVisible();
      expect(s.guardados).toEqual([{ id: 'g0', secao: 'VOLUME', texto: 'Nos isolados, 3 séries' }]);
      await capturar(page, `guardar-feito-${largura}`);
      await cartao.getByRole('button', { name: 'Ver em Como eu trabalho' }).click();
      await expect(page).toHaveURL(/aba=trabalho/);
      await expect(page.getByRole('tab', { name: 'Como eu trabalho' })).toHaveAttribute('aria-selected', 'true');
      await expect(secao(page, 'Volume e séries')).toHaveAccessibleName('Volume e séries, 3 combinados');
      expect(api.errosDaPagina).toEqual([]);
    });

    test('Agora não tira o cartão sem gravar; a recusa da API aparece nele', async ({ page }) => {
      const { s, rotas } = servidor();
      await abrirTela(page, { largura, rotas: { ...rotas, ...comCombinado, 'POST /agente/preferencias': erroApi(422, 'Não guarde e-mail, telefone, documento ou endereço de site.', 'AGENTE_INVALIDO') } });
      const cartao = await corrigir(page);
      await cartao.getByRole('button', { name: 'Guardar', exact: true }).click();
      await expect(cartao.getByText('Não guarde e-mail, telefone, documento ou endereço de site.')).toBeVisible();
      await cartao.getByRole('button', { name: 'Agora não' }).click();
      await expect(cartao).toHaveCount(0);
      await expect(campo(page)).toBeFocused();
      expect(s.guardados).toEqual([]);
    });
  });
}

test('a conversa guarda com a aba aberta por trás, e o rascunho de outra seção não se perde', async ({ page }) => {
  const { rotas } = servidor();
  await abrirTela(page, { largura: 1920, rotas: { ...rotas, 'POST /agente/conversas/{id}/mensagens': { corpo: { ...RESPOSTA, proposta: null, combinado: { secao: 'VOLUME', texto: 'Nos isolados, 3 séries' } } } } });
  await secao(page, 'Descanso').click();
  await texto(page, 'Descanso').fill('90 segundos');
  await botao(page).click();
  await campo(page).fill('Nos isolados são 3 séries');
  await enviar(page).click();
  await page.getByTestId('combinado-do-agente').getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('8 de 100 combinados')).toBeVisible();
  await expect(texto(page, 'Descanso')).toHaveValue('90 segundos');
});

for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`sem rolagem lateral nem faixa vazia em ${largura} px (${tema.toLowerCase()})`, async ({ page }) => {
      await abrirTela(page, { largura, tema, rotas: servidor().rotas });
      await expect(secao(page, 'Volume e séries')).toBeVisible();
      const area = (await tela(page).boundingBox())!;
      const encheALargura = async (l: ReturnType<Page['getByTestId']>) => {
        const caixas = await l.evaluateAll((es) => es.map((e) => e.getBoundingClientRect()).map((r) => ({ esquerda: r.left, direita: r.right, base: r.bottom })));
        expect(Math.abs(Math.min(...caixas.map((c) => c.esquerda)) - area.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(Math.max(...caixas.map((c) => c.direita)) - (area.x + area.width))).toBeLessThanOrEqual(1);
        return caixas;
      };
      if (largura >= 1280) {
        // As seções e o texto; o cartão do topo é das três abas.
        const caixas = await encheALargura(tela(page).getByTestId('cartao').filter({ hasNot: page.getByRole('heading', { name: 'Como o Over aprende com você' }) }));
        expect(caixas).toHaveLength(2);
        expect(Math.abs(caixas[0].base - caixas[1].base)).toBeLessThanOrEqual(1);
      }
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `trabalho-larguras-${largura}-${tema}`);

      await page.getByRole('tab', { name: 'O que o Over percebeu' }).click();
      await expect(page.getByText('Visto em 14 de 18 alunos')).toBeVisible();
      await encheALargura(tela(page).getByTestId('cartao'));
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `percebeu-larguras-${largura}-${tema}`);
    });
  }
}
