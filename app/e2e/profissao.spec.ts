import { expect, test, type Locator, type Page } from '@playwright/test';

import type { InscricaoResumo } from '../src/api/inscricoesTipos';
import type { AlunoDetalhe, AlunoResumo, MeusDadosResponse, Profissoes } from '../src/api/tipos';
import { ALUNO, erroApi, json, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { fixarHoje, MEUS_DADOS_VAZIOS, sessaoDeAluno } from './aluno';
import { contagensFalsas, resumoFalso, rotasDaTela } from './inscricoes-falsas';

/**
 * Profissão (`docs/planos/interessados-crm-v3.md`, passo 2): o filtro em Alunos e em Interessados, a profissão abaixo do nome
 * na Lista e no Kanban, o campo com sugestões no cadastro e a do próprio aluno em Meus dados. API simulada; só dados
 * fictícios. Capturas com `E2E_CAPTURAS`: `<base>/profissao-<caso>-<largura>.png`.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000001';
const OPCOES: Profissoes = { itens: [{ nome: 'Dentista', total: 2 }, { nome: 'Médico', total: 31 }, { nome: 'Personal, professor', total: 1 }], naoInformada: 4 };

const alunoFalso = (n: number, nome: string): AlunoResumo => ({
  id: `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, nome, ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null, responsavelId: TREINADOR.id, atualizacao: null,
});
/** Com o filtro, 31 alunos (duas páginas de 30); sem ele, dois. */
const COM_FILTRO = Array.from({ length: 31 }, (_, i) => alunoFalso(i + 1, `Pessoa Fictícia ${String(i + 1).padStart(2, '0')}`));

const captura = async (page: Page, nome: string) => {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/profissao-${nome}.png` });
};
const semRolagemHorizontal = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
const ultimo = (pedidos: PedidoFalso[], caminho: string) => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === caminho).at(-1);

async function marcar(page: Page, painel: Locator, opcoes: RegExp[], fechado = 'Qualquer') {
  await painel.getByRole('button', { name: `Profissão: ${fechado}. Escolher.` }).click();
  const lista = page.getByRole('dialog', { name: 'Profissão' });
  for (const o of opcoes) await lista.getByRole('checkbox', { name: o }).click();
  return lista;
}

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await fixarHoje(page);
    });

    test('Alunos: opções com contagem e busca, OU com "Não informada", endereço, segunda página e o ✕', async ({ page }) => {
      const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true } })),
        'GET /inscricoes': { corpo: { itens: [], total: 0 } },
        'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
        'GET /alunos/profissoes': { corpo: OPCOES },
        'GET /alunos': (p, route) => {
          const todos = p.busca.getAll('profissao').length ? COM_FILTRO : COM_FILTRO.slice(0, 2);
          const pagina = Number(p.busca.get('pagina') ?? 0);
          return json(route, { itens: todos.slice(pagina * 30, (pagina + 1) * 30), total: todos.length });
        },
      });
      await page.goto('/treinador/alunos');
      await page.getByRole('button', { name: /^Filtros, / }).click();
      const painel = page.getByRole('dialog', { name: 'Filtros de alunos' });
      const lista = await marcar(page, painel, []);
      await expect(lista.getByRole('checkbox', { name: 'Dentista, 2' })).toBeVisible();
      await expect(lista.getByRole('checkbox', { name: 'Não informada, 4' })).toBeVisible();
      await captura(page, `alunos-opcoes-${largura}`);
      // A busca ignora acento e maiúscula.
      await lista.getByLabel('Buscar profissão').fill('MEDICO');
      await expect(lista.getByRole('checkbox', { name: 'Dentista, 2' })).toHaveCount(0);
      await lista.getByRole('checkbox', { name: 'Médico, 31' }).click();
      await lista.getByLabel('Buscar profissão').fill('');
      await lista.getByRole('checkbox', { name: /^Personal, professor/ }).click();
      await lista.getByRole('checkbox', { name: /^Não informada/ }).click();
      await page.keyboard.press('Escape');
      await captura(page, `alunos-painel-${largura}`);
      await painel.getByRole('button', { name: 'Mostrar 31 alunos' }).click();

      const chip = page.getByRole('button', { name: 'Tirar filtro: Profissão: Médico, Personal, professor, Não informada' });
      await expect(chip).toBeVisible();
      const pedida = ['Médico', 'Personal, professor', 'NAO_INFORMADA'];
      expect(ultimo(pedidos, '/alunos')?.busca.getAll('profissao')).toEqual(pedida);
      expect(new URL(page.url()).searchParams.get('profissao')).toBe('Médico,Personal~1 professor,NAO_INFORMADA');
      await semRolagemHorizontal(page);
      await captura(page, `alunos-lista-${largura}`);

      // A segunda página leva o filtro, e o endereço aguenta atualizar.
      await page.getByRole('button', { name: /^Próxima/ }).click();
      await expect(page.getByText('Pessoa Fictícia 31')).toBeVisible();
      expect(ultimo(pedidos, '/alunos')?.busca.get('pagina')).toBe('1');
      expect(ultimo(pedidos, '/alunos')?.busca.getAll('profissao')).toEqual(pedida);
      await page.reload();
      await expect(chip).toBeVisible();
      await chip.click();
      await expect(chip).toHaveCount(0);
      await expect.poll(() => new URL(page.url()).searchParams.has('profissao')).toBe(false);
      await expect.poll(() => ultimo(pedidos, '/alunos')?.busca.has('profissao')).toBe(false);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Interessados: abaixo do nome na Lista e no Kanban, filtro nas duas visões e nas contagens, falha das opções e vazio', async ({ page }) => {
      const itens: InscricaoResumo[] = [
        resumoFalso(1, { nome: 'Ana Nova', profissao: 'Dentista' }),
        resumoFalso(2, { nome: 'Caio Contato', profissao: 'Coordenadora de atendimento ao cliente e de relacionamento com parceiros' }),
        resumoFalso(3, { nome: 'Davi Sem', profissao: null }),
      ];
      let falhar = true;
      const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR)),
        ...rotasDaTela(),
        'GET /questionarios/opcoes': { corpo: [] },
        'GET /inscricoes/contagens': { corpo: contagensFalsas({ NOVA: 3 }) },
        'GET /inscricoes/profissoes': (_p, route) => {
          if (falhar) { falhar = false; return json(route, erroApi(500, 'Erro inesperado.').corpo, 500); }
          return json(route, { itens: [{ nome: 'Dentista', total: 1 }, { nome: 'Piloto', total: 0 }], naoInformada: 1 });
        },
        'GET /inscricoes': (p, route) => {
          const pedidas = p.busca.getAll('profissao');
          const daEtapa = ['ABERTAS', 'NOVA', 'TODAS'].includes(p.busca.get('situacao') ?? 'ABERTAS') ? itens : [];
          const achadas = daEtapa.filter((i) => !pedidas.length || pedidas.includes(i.profissao ?? 'NAO_INFORMADA'));
          return json(route, { itens: achadas, total: achadas.length });
        },
      });
      await page.goto('/treinador/interessados');
      const daLista = page.getByRole('button', { name: 'Abrir inscrição de Ana Nova' });
      await expect(daLista).toBeVisible();
      await expect(page.getByText('Dentista', { exact: true })).toBeVisible();
      await expect(page.getByText(/^Coordenadora de atendimento/)).toBeVisible();
      await semRolagemHorizontal(page);
      await captura(page, `interessados-lista-${largura}`);

      await page.getByRole('button', { name: /^Filtros, / }).click();
      const painel = page.getByRole('dialog', { name: 'Filtros de inscrições' });
      await painel.getByRole('button', { name: 'Tentar de novo' }).click();
      await marcar(page, painel, [/^Dentista/, /^Não informada/]);
      await page.keyboard.press('Escape');
      await captura(page, `interessados-painel-${largura}`);
      await painel.getByRole('button', { name: 'Mostrar 2 inscrições' }).click();
      await expect(page.getByRole('button', { name: 'Abrir inscrição de Caio Contato' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Abrir inscrição de Davi Sem' })).toBeVisible();
      await expect.poll(() => ultimo(pedidos, '/inscricoes/contagens')?.busca.getAll('profissao')).toEqual(['Dentista', 'NAO_INFORMADA']);

      // O Kanban leva o mesmo filtro.
      await page.getByRole('tab', { name: 'Kanban' }).click();
      await expect(page.getByText('Dentista', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Tirar filtro: Profissão: Dentista, Não informada' })).toBeVisible();
      expect(ultimo(pedidos, '/inscricoes')?.busca.getAll('profissao')).toEqual(['Dentista', 'NAO_INFORMADA']);
      await captura(page, `interessados-kanban-${largura}`);

      // Link direto com uma que ninguém tem: vazio que fala dos filtros.
      await page.goto('/treinador/interessados?profissao=Piloto');
      await expect(page.getByRole('button', { name: 'Tirar filtro: Profissão: Piloto' })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Abrir inscrição de/ })).toHaveCount(0);
      await captura(page, `interessados-vazio-${largura}`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Interessados: preencher a profissão de quem já respondeu, pelo menu; erro avisa e dá para repetir', async ({ page }) => {
      let falhar = true;
      const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true } })),
        ...rotasDaTela(),
        'GET /questionarios/opcoes': { corpo: [] },
        'GET /inscricoes/contagens': { corpo: contagensFalsas({ NOVA: 1 }) },
        'GET /inscricoes': { corpo: { itens: [resumoFalso(1, { nome: 'Ana Nova', profissao: null })], total: 1 } },
        'POST /alunos/profissoes/preencher': (_p, route) => {
          if (falhar) { falhar = false; return json(route, erroApi(500, 'Não foi possível preencher.').corpo, 500); }
          return json(route, { pelaAnamnese: 2, pelaInscricao: 1, acimaDoLimite: 0 });
        },
      });
      await page.goto('/treinador/interessados');
      await expect(page.getByRole('button', { name: 'Abrir inscrição de Ana Nova' })).toBeVisible();
      const abrir = async () => {
        await page.getByRole('button', { name: 'Mais ações dos interessados' }).click();
        const acao = page.getByRole('dialog', { name: 'Interessados' }).getByRole('button', { name: /^Preencher profissão de quem já respondeu/ });
        await expect(acao).toBeVisible();
        return acao;
      };
      const acao = await abrir();
      await semRolagemHorizontal(page);
      await captura(page, `interessados-preencher-${largura}`);
      await acao.click();
      await expect(page.getByText('Não foi possível preencher.')).toBeVisible();
      await (await abrir()).click();
      await expect(page.getByText('Profissão preenchida em 3 alunos.')).toBeVisible();
      await captura(page, `interessados-preenchido-${largura}`);
      expect(pedidos.filter((p) => p.caminho === '/alunos/profissoes/preencher')).toHaveLength(2);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('ficha: escolhe uma já usada sem acento, grava uma nova e apaga; só vai o que mudou', async ({ page }) => {
      let ficha: AlunoDetalhe = {
        id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null, ativo: true, temAcesso: true, conviteExpiraEm: null,
        versao: 1, diasAtualizacao: null, anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
      };
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR)),
        'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
        'GET /alunos/profissoes': { corpo: OPCOES },
        [`GET /alunos/${ALUNO_ID}`]: (_p, route) => json(route, ficha),
        [`PUT /alunos/${ALUNO_ID}`]: (p, route) => {
          const { profissao } = p.corpo as { profissao?: string };
          ficha = { ...ficha, ...(profissao === undefined ? {} : { profissao: profissao || null }), versao: ficha.versao + 1 };
          return json(route, ficha);
        },
      });
      const enviados = () => pedidos.filter((p) => p.metodo === 'PUT').map((p) => (p.corpo as { profissao?: string }).profissao);
      const editar = () => page.getByRole('button', { name: 'Editar dados', exact: true }).click();
      const campo = (valor: string) => page.getByRole('button', { name: `Profissão (opcional): ${valor}. Escolher.` });
      const salvar = async () => {
        await page.getByRole('button', { name: 'Salvar', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Editar dados', exact: true })).toBeVisible();
      };
      await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
      await editar();
      await campo('Não informada').click();
      await page.getByLabel('Buscar ou digitar uma profissão').fill('medico');
      await captura(page, `ficha-sugestoes-${largura}`);
      await page.getByLabel('Buscar ou digitar uma profissão').press('Enter');
      await expect(campo('Médico')).toBeVisible();
      await captura(page, `ficha-edicao-${largura}`);
      await salvar();
      await expect(page.getByText('Médico', { exact: true })).toBeVisible();
      await captura(page, `ficha-leitura-${largura}`);

      await editar();
      await campo('Médico').click();
      await page.getByLabel('Buscar ou digitar uma profissão').fill('Piloto de testes');
      await page.getByRole('option', { name: 'Usar “Piloto de testes”, Profissão nova' }).click();
      await expect(campo('Piloto de testes')).toBeVisible();
      await salvar();

      await editar();
      await campo('Piloto de testes').click();
      await page.getByRole('option', { name: 'Não informada' }).click();
      await salvar();
      expect(enviados()).toEqual(['Médico', 'Piloto de testes', '']);
      expect(errosDaPagina).toEqual([]);
    });

    test('Novo aluno: a profissão vai no cadastro', async ({ page }) => {
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR)),
        'GET /alunos/profissoes': { corpo: OPCOES },
        'POST /alunos': erroApi(500, 'Erro inesperado.'),
      });
      await page.goto('/treinador/alunos/novo');
      await page.getByLabel('Nome', { exact: true }).fill('Pessoa Fictícia');
      await page.getByRole('button', { name: 'Profissão (opcional): Não informada. Escolher.' }).click();
      await page.getByRole('option', { name: 'Dentista' }).click();
      await page.getByRole('button', { name: 'Salvar aluno', exact: true }).first().click();
      await expect.poll(() => (pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/alunos')?.corpo as { profissao?: string } | undefined)?.profissao).toBe('Dentista');
      // Falhou: nada digitado se perde.
      await expect(page.getByRole('button', { name: 'Profissão (opcional): Dentista. Escolher.' })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('Meus dados: o aluno lê e corrige a própria', async ({ page }) => {
      let atual: MeusDadosResponse = { ...MEUS_DADOS_VAZIOS, nome: ALUNO.nome, email: ALUNO.email, emailDeAcesso: ALUNO.email, profissao: 'Dentista', versao: 1 };
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...(await sessaoDeAluno(page)),
        'GET /aluno/meus-dados': (_p, route) => json(route, atual),
        'PUT /aluno/meus-dados': (p, route) => {
          atual = { ...atual, profissao: (p.corpo as { profissao?: string }).profissao ?? null, versao: 2 };
          return json(route, atual);
        },
      });
      await page.goto('/aluno/conta');
      await page.getByRole('button', { name: /^Meus dados/ }).click();
      const folha = page.getByRole('dialog', { name: 'Meus dados' });
      await expect(folha.getByText('Dentista', { exact: true })).toBeVisible();
      await folha.getByRole('button', { name: 'Editar', exact: true }).click();
      await folha.getByLabel('Profissão (opcional)').fill('Professora');
      await captura(page, `meus-dados-${largura}`);
      await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(folha.getByText('Professora', { exact: true })).toBeVisible();
      expect(pedidos.filter((p) => p.metodo === 'PUT').map((p) => (p.corpo as { profissao?: string }).profissao)).toEqual(['Professora']);
      expect(errosDaPagina).toEqual([]);
    });
  });
}
