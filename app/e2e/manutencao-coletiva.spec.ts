import { expect, test, type Page } from '@playwright/test';

import type { AlunoResumo, ResultadoLiberarAcesso, ResultadoLote, TagDaConsultoria } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi, type Resposta } from './api-falsa';

/**
 * Manutenção coletiva da lista de Alunos (`docs/planos/manutencao-coletiva-alunos.md`): sem o botão solto "Sem acesso ao
 * app", Selecionar → Marcar todos do filtro → folha "Manutenção coletiva" → Liberar acesso pelo e-mail com o resumo dos
 * impedidos, fatias de 100 com o progresso, parada no meio sem repetir o que passou, opções por permissão, tags e a
 * confirmação das ações que tiram. Só dados fictícios, API simulada. Capturas em `capturas/manutencao-coletiva/` (fora do git).
 */
const CAPTURAS = 'capturas/manutencao-coletiva';
const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
type Tema = 'CLARO' | 'ESCURO';

function aluno(n: number, extra: Partial<AlunoResumo> = {}): AlunoResumo {
  return { id: id(n), nome: `Aluno Fictício ${n}`, ativo: true, temAcesso: false, planoAtivo: null, ultimoRegistro: null, responsavelId: TREINADOR.id, atualizacao: null, ...extra };
}
const muitos = (quantos: number) => Array.from({ length: quantos }, (_, i) => aluno(100 + i));

/** `GET /alunos` que honra `acesso`, `pagina` e `tamanho` (padrão 30, teto 100), como a API. */
function lista(todos: AlunoResumo[]): Resposta {
  return (pedido, route) => {
    const filtrados = pedido.busca.getAll('acesso').includes('SEM') ? todos.filter((a) => !a.temAcesso) : todos;
    const tamanho = Math.min(100, Number(pedido.busca.get('tamanho') ?? 30));
    const pagina = Number(pedido.busca.get('pagina') ?? 0);
    return json(route, { itens: filtrados.slice(pagina * tamanho, (pagina + 1) * tamanho), total: filtrados.length });
  };
}

/** Cada fatia: 1 já tinha acesso, 2 sem e-mail, 1 com o e-mail de outra conta, 2 com e-mail repetido; o resto é liberado. */
function liberacao(alunoIds: string[]): ResultadoLiberarAcesso {
  return { selecionados: alunoIds.length, liberados: alunoIds.length - 6, jaTinhamAcesso: 1, semEmail: 2, emailEmUso: 1, emailRepetidoNaSelecao: 2, inativosOuDesativados: 0, anonimizados: 0 };
}

/** Resposta de lote; `falhar(n)` = a n-ésima chamada responde 500; `segurar(n)` = a n-ésima espera o teste liberar. */
function lote(montar: (ids: string[]) => unknown, opcoes: { falhar?: (n: number) => boolean; segurar?: (n: number) => Promise<void> | undefined } = {}): Resposta {
  let n = 0;
  return async (pedido, route) => {
    n++;
    await opcoes.segurar?.(n);
    if (opcoes.falhar?.(n)) return json(route, erroApi(500, 'Erro inesperado. Tente de novo.').corpo, 500);
    return json(route, montar((pedido.corpo as { alunoIds: string[] }).alunoIds));
  };
}
const contagem = (ids: string[], alterados = ids.length): ResultadoLote => ({ selecionados: ids.length, alterados, recusados: [] });

const TAGS: TagDaConsultoria[] = [
  { id: 't1', nome: 'Hipertrofia', cor: '#2B6CD0', totalAlunos: 3, versao: 1 },
  { id: 't2', nome: 'Online', cor: '#1F8F55', totalAlunos: 2, versao: 1 },
];

async function abrir(page: Page, largura: number, tema: Tema, alunos: AlunoResumo[], rotas: RespostasApi = {}, permissoes = [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR']) {
  await page.setViewportSize({ width: largura, height: largura < 600 ? 844 : 900 });
  await page.addInitScript(([uid, t]) => localStorage.setItem(`treinos:${uid}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes, pagamentosHabilitados: true, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true } })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alunos': lista(alunos),
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }, { id: 'r2', nome: 'Beatriz Equipe' }] },
    'GET /tags-de-alunos': { corpo: TAGS },
    ...rotas,
  });
}

const folha = (page: Page) => page.getByRole('dialog', { name: 'Manutenção coletiva' });
const postsEm = (pedidos: PedidoFalso[], caminho: string) => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === caminho).map((p) => p.corpo as Record<string, unknown>);

async function selecionarTodosEAbrir(page: Page, total: number) {
  await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
  await page.getByRole('button', { name: `Marcar todos do filtro (${total})` }).click();
  await expect(page.getByText(`${total} alunos marcados`, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Manutenção coletiva', exact: true }).click();
  await expect(folha(page).getByText(`${total} alunos selecionados`)).toBeVisible();
}

async function escolher(page: Page, acao: RegExp) {
  await folha(page).getByRole('button', { name: /^O que alterar:/ }).click();
  await page.getByRole('option', { name: acao }).click();
}

for (const [largura, tema] of [[390, 'ESCURO'], [1280, 'CLARO'], [390, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`${largura} ${tema}: sem o botão solto; todos do filtro → liberar acesso em 2 chamadas e o resumo com os impedidos`, async ({ page }) => {
    const alunos = muitos(150);
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, tema, alunos, { 'POST /alunos/lote/acesso/liberar': lote(liberacao) });
    await page.goto('/treinador/alunos?acesso=SEM');
    await expect(page.getByRole('link', { name: /^Abrir Aluno Fictício 100/ })).toBeVisible();
    // O atalho saiu: o filtro Acesso ao app continua só dentro de Filtros (o chip do filtro aplicado aparece em "Filtrando").
    await expect(page.getByRole('button', { name: 'Sem acesso ao app', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Filtros/ })).toBeVisible();
    await page.screenshot({ path: `${CAPTURAS}/lista-sem-botao-${largura}-${tema.toLowerCase()}.png` });

    await selecionarTodosEAbrir(page, 150);
    const f = folha(page);
    // Nada escolhido: o botão diz o motivo e nada sai.
    await expect(f.getByRole('button', { name: 'Aplicar', exact: true })).toBeDisabled();
    await expect(f.getByText('Escolha o que alterar.')).toBeVisible();
    await escolher(page, /^Liberar acesso pelo e-mail/);
    await expect(f.getByText(/Quem tem e-mail no cadastro e ainda não tem acesso/)).toBeVisible();
    await page.screenshot({ path: `${CAPTURAS}/folha-liberar-${largura}-${tema.toLowerCase()}.png` });

    // Não tira nada: aplica sem painel de confirmação, em fatias de 100.
    await f.getByRole('button', { name: 'Liberar acesso (150)' }).click();
    await expect(f.getByText('138 acessos liberados')).toBeVisible();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    const posts = postsEm(pedidos, '/alunos/lote/acesso/liberar').map((c) => c.alunoIds as string[]);
    expect(posts.map((l) => l.length)).toEqual([100, 50]);
    expect(posts.flat()).toEqual(alunos.map((a) => a.id));
    for (const linha of ['2 já tinham acesso', '4 sem e-mail no cadastro', '2 com o e-mail de outra conta', '4 com o mesmo e-mail de outro aluno sem acesso (nenhum deles ganhou acesso)']) {
      await expect(f.getByText(`• ${linha}`)).toBeVisible();
    }
    await expect(f.getByText(/corrija o e-mail na ficha e libere de novo/)).toBeVisible();
    // Nenhum nome no resumo.
    await expect(f.getByText(/Aluno Fictício/)).toHaveCount(0);
    await page.screenshot({ path: `${CAPTURAS}/resumo-liberar-${largura}-${tema.toLowerCase()}.png` });

    // Concluir sai da seleção e recarrega a lista.
    const antes = pedidos.filter((p) => p.caminho === '/alunos').length;
    await f.getByRole('button', { name: 'Concluir', exact: true }).click();
    await expect(folha(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Selecionar', exact: true })).toBeVisible();
    await expect.poll(() => pedidos.filter((p) => p.caminho === '/alunos').length).toBeGreaterThan(antes);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const [largura, tema] of [[390, 'ESCURO'], [1280, 'CLARO']] as const) {
  test.describe(`${largura} ${tema}`, () => {
    test('mais de 100: progresso "Aplicando 200 de 250", parada na 2ª fatia e "Tentar de novo" só com o que faltou', async ({ page }) => {
      const alunos = muitos(250);
      let liberarSegunda: () => void = () => {};
      const segunda = new Promise<void>((r) => { liberarSegunda = r; });
      const { pedidos, errosDaPagina } = await abrir(page, largura, tema, alunos, {
        'POST /alunos/lote/responsavel': lote((ids) => contagem(ids), { falhar: (n) => n === 2, segurar: (n) => (n === 2 ? segunda : undefined) }),
      });
      await page.goto('/treinador/alunos?acesso=SEM');
      await selecionarTodosEAbrir(page, 250);
      await escolher(page, /^Responsável da equipe/);
      const f = folha(page);
      await expect(f.getByRole('button', { name: 'Trocar responsável (250)' })).toBeDisabled();
      await f.getByRole('button', { name: /^Novo responsável:/ }).click();
      await page.getByRole('option', { name: 'Beatriz Equipe' }).click();
      await f.getByRole('button', { name: 'Trocar responsável (250)' }).click();

      // A 2ª fatia está no ar: o progresso diz até onde ela vai e a folha não fecha.
      await expect(f.getByText('Aplicando 200 de 250')).toBeVisible();
      await page.screenshot({ path: `${CAPTURAS}/progresso-${largura}-${tema.toLowerCase()}.png` });
      await page.keyboard.press('Escape');
      await expect(folha(page)).toBeVisible();
      liberarSegunda();

      await expect(f.getByText('Parou em 100 de 250')).toBeVisible();
      await expect(f.getByText('150 alunos ficaram sem alteração. O que já foi aplicado continua valendo e não é repetido.')).toBeVisible();
      await expect(f.getByText('Erro inesperado. Tente de novo.')).toBeVisible();
      await expect(f.getByText('100 alunos atualizados')).toBeVisible();
      await page.screenshot({ path: `${CAPTURAS}/falha-no-meio-${largura}-${tema.toLowerCase()}.png` });
      expect(postsEm(pedidos, '/alunos/lote/responsavel')).toHaveLength(2);

      await f.getByRole('button', { name: 'Tentar de novo (150)' }).click();
      await expect(f.getByText('250 alunos atualizados')).toBeVisible();
      await expect(f.getByText('Parou em', { exact: false })).toHaveCount(0);
      const posts = postsEm(pedidos, '/alunos/lote/responsavel');
      expect(posts.map((c) => (c.alunoIds as string[]).length)).toEqual([100, 100, 100, 50]);
      // A 1ª fatia não se repete: a nova tentativa manda a que falhou e a seguinte, com o responsável escolhido.
      expect((posts[2].alunoIds as string[])).toEqual(alunos.slice(100, 200).map((a) => a.id));
      expect((posts[3].alunoIds as string[])).toEqual(alunos.slice(200).map((a) => a.id));
      expect(posts.every((c) => c.responsavelId === 'r2')).toBe(true);
      expect(errosDaPagina).toEqual([]);
    });

    test('tags: substituir sem nenhuma pede confirmação "Remover todas as tags"; adicionar vai direto', async ({ page }) => {
      const alunos = muitos(3);
      const { pedidos, errosDaPagina } = await abrir(page, largura, tema, alunos, { 'POST /alunos/lote/tags': lote((ids) => contagem(ids, 2)) });
      await page.goto('/treinador/alunos');
      await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
      await page.getByRole('button', { name: 'Marcar visíveis', exact: true }).click();
      await page.getByRole('button', { name: 'Manutenção coletiva', exact: true }).click();
      await escolher(page, /^Tags/);
      const f = folha(page);
      await expect(f.getByRole('button', { name: 'Adicionar tags (3)' })).toBeDisabled();
      await expect(f.getByText('Escolha ao menos uma tag.')).toBeVisible();
      await f.getByRole('button', { name: /^Tags:/ }).click();
      await page.getByRole('checkbox', { name: 'Online' }).click();
      await page.keyboard.press('Escape');
      await page.screenshot({ path: `${CAPTURAS}/folha-tags-${largura}-${tema.toLowerCase()}.png` });
      await f.getByRole('button', { name: 'Adicionar tags (3)' }).click();
      await expect(f.getByText('2 alunos atualizados')).toBeVisible();
      await expect(f.getByText('• 1 já estava assim')).toBeVisible();
      expect(postsEm(pedidos, '/alunos/lote/tags')).toEqual([{ alunoIds: alunos.map((a) => a.id), modo: 'ADICIONAR', tagIds: ['t2'] }]);
      await f.getByRole('button', { name: 'Concluir', exact: true }).click();

      // Substituir sem tag = tirar todas: confirmação de perigo antes de qualquer chamada.
      await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
      await page.getByRole('button', { name: 'Marcar visíveis', exact: true }).click();
      await page.getByRole('button', { name: 'Manutenção coletiva', exact: true }).click();
      await escolher(page, /^Tags/);
      await folha(page).getByRole('radio', { name: 'Substituir' }).click();
      await expect(folha(page).getByText('Sem tag escolhida, todas as tags dos alunos selecionados são removidas.')).toBeVisible();
      await folha(page).getByRole('button', { name: 'Substituir tags (3)' }).click();
      const painel = page.getByRole('alertdialog', { name: 'Remover todas as tags?' });
      await expect(painel.getByText('Todas as tags de 3 alunos são removidas.')).toBeVisible();
      await page.screenshot({ path: `${CAPTURAS}/confirmar-tags-${largura}-${tema.toLowerCase()}.png` });
      await painel.getByRole('button', { name: 'Cancelar', exact: true }).click();
      expect(postsEm(pedidos, '/alunos/lote/tags')).toHaveLength(1);
      await folha(page).getByRole('button', { name: 'Substituir tags (3)' }).click();
      await page.getByRole('alertdialog', { name: 'Remover todas as tags?' }).getByRole('button', { name: 'Remover todas as tags' }).click();
      await expect(folha(page).getByText('2 alunos atualizados')).toBeVisible();
      expect(postsEm(pedidos, '/alunos/lote/tags').at(-1)).toEqual({ alunoIds: alunos.map((a) => a.id), modo: 'SUBSTITUIR', tagIds: [] });
      expect(errosDaPagina).toEqual([]);
    });

    test('inativar pede confirmação e o resumo diz quem ficou de fora pelo contrato; reativar acesso avisa da pausa automática', async ({ page }) => {
      const alunos = muitos(3);
      const recusa = { alunoId: alunos[0].id, codigo: 'CONTRATO_FECHADO_VIGENTE', mensagem: 'Encerre o contrato antes de inativar (com ou sem multa).' };
      const { pedidos, errosDaPagina } = await abrir(page, largura, tema, alunos, {
        'POST /alunos/lote/desativar': lote((ids) => ({ selecionados: ids.length, alterados: 2, recusados: [recusa] })),
      });
      await page.goto('/treinador/alunos');
      await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
      await page.getByRole('button', { name: 'Marcar visíveis', exact: true }).click();
      await page.getByRole('button', { name: 'Manutenção coletiva', exact: true }).click();

      // Os dois rótulos da pausa são longos: em segmentos iguais quebram em duas linhas, sem cortar.
      await escolher(page, /^Pausa automática por atraso/);
      await folha(page).getByRole('radio', { name: 'Nunca pausar automaticamente' }).click();
      await expect(folha(page).getByRole('button', { name: 'Aplicar regra da pausa (3)' })).toBeEnabled();
      await page.screenshot({ path: `${CAPTURAS}/folha-pausa-${largura}-${tema.toLowerCase()}.png` });

      await escolher(page, /^Reativar acesso/);
      await expect(folha(page).getByText(/pode pausar de novo quem continuar com pagamento atrasado/)).toBeVisible();
      await page.screenshot({ path: `${CAPTURAS}/folha-reativar-acesso-${largura}-${tema.toLowerCase()}.png` });

      await escolher(page, /^Situação do cadastro/);
      await folha(page).getByRole('radio', { name: 'Inativar' }).click();
      await folha(page).getByRole('button', { name: 'Inativar alunos (3)' }).click();
      const painel = page.getByRole('alertdialog', { name: 'Inativar os alunos selecionados?' });
      await expect(painel).toBeVisible();
      await expect(painel.getByText(/parcelas de cobrança avulsa que vencem de hoje em diante serão canceladas/)).toBeVisible();
      expect(postsEm(pedidos, '/alunos/lote/desativar')).toHaveLength(0);
      await painel.getByRole('button', { name: 'Inativar', exact: true }).click();
      await expect(folha(page).getByText('2 alunos inativados')).toBeVisible();
      await expect(folha(page).getByText('• 1 ficou de fora: encerre o contrato antes (com ou sem multa)')).toBeVisible();
      await page.screenshot({ path: `${CAPTURAS}/resumo-inativar-${largura}-${tema.toLowerCase()}.png` });
      expect(errosDaPagina).toEqual([]);
    });

    test('opções por permissão: só ALUNO_CONVITE vê as do acesso; sem permissão de lote nenhuma, não há Selecionar', async ({ page }) => {
      const alunos = muitos(2);
      await abrir(page, largura, tema, alunos, {}, ['ALUNO_LER', 'ALUNO_CONVITE']);
      await page.goto('/treinador/alunos');
      await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
      await page.getByRole('button', { name: 'Marcar visíveis', exact: true }).click();
      await page.getByRole('button', { name: 'Manutenção coletiva', exact: true }).click();
      await folha(page).getByRole('button', { name: /^O que alterar:/ }).click();
      const nomes = await page.getByRole('option').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.textContent ?? ''));
      expect(nomes.map((n) => n.split(',')[0])).toEqual(['Liberar acesso pelo e-mail', 'Desativar acesso', 'Reativar acesso', 'Gerar links de convite']);
      await page.screenshot({ path: `${CAPTURAS}/opcoes-so-convite-${largura}-${tema.toLowerCase()}.png` });
    });

    test('sem nenhuma permissão de lote, a lista não oferece Selecionar', async ({ page }) => {
      await abrir(page, largura, tema, muitos(2), {}, ['ALUNO_LER']);
      await page.goto('/treinador/alunos');
      await expect(page.getByRole('link', { name: /^Abrir Aluno Fictício 100/ })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Selecionar', exact: true })).toHaveCount(0);
    });
  });
}

// Tema areia e contraste alto (decisão de 05/12: só as telas novas, uma captura de cada): a folha abre e o texto cabe, sem erro de página.
for (const [rotulo, preferencias] of [['areia', { tema: 'AREIA' }], ['contraste-alto', { tema: 'CLARO', contraste: 'ALTO' }]] as const) {
  test(`folha Manutenção coletiva em ${rotulo} (1280 px)`, async ({ page }) => {
    const api = await abrir(page, 1280, 'CLARO', muitos(3));
    await page.addInitScript(([uid, p]) => localStorage.setItem(`treinos:${uid}:preferencias`, JSON.stringify(p)), [TREINADOR.id, preferencias] as const);
    await page.goto('/treinador/alunos');
    await expect(page.getByRole('link', { name: /^Abrir Aluno Fictício 100/ })).toBeVisible();
    // Com 3 alunos o total cabe na tela: não existe "Marcar todos do filtro", só "Marcar visíveis".
    await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
    await page.getByRole('button', { name: 'Marcar visíveis' }).click();
    await page.getByRole('button', { name: 'Manutenção coletiva', exact: true }).click();
    await expect(folha(page).getByText('3 alunos selecionados')).toBeVisible();
    await expect(folha(page).getByRole('button', { name: /^O que alterar:/ })).toBeVisible();
    await page.screenshot({ path: `${CAPTURAS}/folha-liberar-1280-${rotulo}.png` });
    expect(api.errosDaPagina).toEqual([]);
  });
}
