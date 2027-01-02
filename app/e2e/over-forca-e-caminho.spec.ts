import { expect, test } from '@playwright/test';

import type { PropostaDoPlano } from '../src/api/tipos';
import { abrir, APARENCIA, botao, campo, capturar, CONFIGURACAO, doAgente, enviar, painel, PERMISSOES, PROPOSTA, RESPOSTA, SALDO } from './agente-treinador.dados';
import { json } from './api-falsa';
import { ALUNO_ID } from './editor-inspetor.dados';

/**
 * Força e jeito do Over iguais à prévia aprovada (item 14 do plano de 31/12) e os três caminhos da conversa (item 15): o botão da
 * tela certa, a lista de quem tem o mesmo nome, e "Mudar o treino" e "Mudar a dieta" com proposta. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });
// Relógio preso: as imagens saem sem enfeite de festa e a proposta não vence com o dia em que o teste roda.
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2027-01-12T15:00:00Z')));

const TUDO = [...new Set([...PERMISSOES, 'ALUNO_LER', 'DIETA_ALTERAR', 'MARCA_ALTERAR', 'FINANCEIRO_LER'])];
const DA_PREVIA = { ...SALDO, franquiaMensal: 1500, usadosNoCiclo: 260, disponivelMensal: 1240, saldoAvulso: 0, disponivelTotal: 1240, percentualDisponivel: 82 };
const CREDITOS = { consumidos: 38, disponivelTotal: 1202, disponivelMensal: 1202, saldoAvulso: 0, percentualDisponivel: 80 };
const ANA = { id: ALUNO_ID, nome: 'Ana Fictícia', planoAtivo: 'Hipertrofia', ultimoRegistro: '2026-12-30', telefone: '11900001234' };
const OUTRA_ANA = { id: 'a0000000-0000-4000-8000-0000000000c2', nome: 'Ana Fictícia', planoAtivo: null, ultimoRegistro: null, telefone: '11900005678' };

for (const largura of [390, 1366]) {
  test.describe(`Over em ${largura} px`, () => {
    for (const tema of ['CLARO', 'ESCURO'] as const) {
      test(`força e jeito: as peças da prévia, na ordem dela (${tema.toLowerCase()})`, async ({ page }) => {
        const api = await abrir(page, { largura, tema, permissoes: TUDO, caminho: APARENCIA, rotas: { 'GET /agente/creditos': { corpo: DA_PREVIA } } });
        const [forca, jeito] = [page.getByTestId('cartao').nth(0), page.getByTestId('cartao').nth(1)];
        await expect(forca.getByText('Restam 1.240 de 1.500 créditos')).toBeVisible();
        await expect(forca.getByText('Renovam em 01/01', { exact: true })).toBeVisible();
        for (const [cartao, ordem] of [
          [forca, ['Força do Over', 'Rápido', 'Gasta menos créditos', 'Equilibrado', 'Recomendado', 'Forte', 'Gasta bem mais créditos', 'Restam 1.240 de 1.500 créditos', 'Renovam em 01/01']],
          [jeito, ['Jeito de responder', 'Direto', 'Detalhista', 'Parceiro', 'Muda só o jeito de falar. Não muda a força.']],
        ] as const) {
          const texto = await cartao.innerText();
          const lugares = ordem.map((t) => texto.indexOf(t));
          expect(lugares).toEqual([...lugares].sort((a, b) => a - b));
          expect(lugares[0]).toBeGreaterThanOrEqual(0);
        }
        await expect(forca.getByRole('radio', { name: 'Equilibrado' })).toHaveAccessibleDescription('Escolhe sozinho: leve na conversa, forte ao montar treino, dieta e post Recomendado');
        await capturar(page, `item14-forca-e-jeito-${largura}-${tema}`, largura < 768);
        expect(api.errosDaPagina).toEqual([]);
      });

      test(`conversa: a força fica no topo e a resposta mostra o que gastou (${tema.toLowerCase()})`, async ({ page }) => {
        await abrir(page, { largura, tema, permissoes: TUDO, rotas: {
          'GET /agente/creditos': { corpo: DA_PREVIA },
          'POST /agente/conversas/{id}/mensagens': { corpo: { ...RESPOSTA, proposta: null, resposta: 'Falta o descanso no supino reto. O resto está completo.', creditos: CREDITOS } },
        } });
        await botao(page).click();
        const p = painel(page, largura);
        await campo(page).fill('Revise o treino A');
        await enviar(page).click();
        await expect(p.getByText('38 créditos', { exact: true })).toBeVisible();
        const forca = (await p.getByRole('button', { name: 'Força desta conversa: Equilibrado. Trocar' }).boundingBox())!;
        const nome = (await p.getByRole('heading', { name: 'Over', exact: true }).boundingBox())!;
        expect(Math.abs(forca.y + forca.height / 2 - nome.y - nome.height / 2)).toBeLessThan(6);
        expect(forca.x).toBeGreaterThan(nome.x + nome.width);
        expect(await p.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await capturar(page, `item14-conversa-${largura}-${tema}`);
      });
    }

    test('créditos fora do ar: o cartão da força diz e deixa tentar de novo, e as escolhas seguem', async ({ page }) => {
      let fora = true;
      await abrir(page, { largura, permissoes: TUDO, caminho: APARENCIA, rotas: { 'GET /agente/creditos': (_p, r) => (fora ? json(r, { status: 500, codigo: 'ERRO', mensagem: 'Erro interno.' }, 500) : json(r, SALDO)) } });
      await expect(page.getByText('Não deu para ver os créditos')).toBeVisible();
      await page.getByRole('radio', { name: 'Forte' }).click();
      await expect(page.getByRole('button', { name: 'Salvar assistente' })).toBeEnabled();
      await capturar(page, `item14-creditos-com-erro-${largura}`);
      fora = false;
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(page.getByText('Não deu para ver os créditos')).toHaveCount(0);
      await expect(page.getByRole('radio', { name: 'Forte' })).toBeChecked();
    });

    test('o Over não faz: um botão abre a tela certa', async ({ page }) => {
      const destinos = [{ tela: 'PLANOS_DO_ALUNO', alunoId: ALUNO_ID, aluno: 'Aluna Fictícia' }, { tela: 'COBRANCAS', alunoId: null, aluno: null }];
      let n = 0;
      const api = await abrir(page, { largura, permissoes: TUDO, caminho: CONFIGURACAO, eu: { pagamentosHabilitados: true }, rotas: {
        'POST /agente/conversas/{id}/mensagens': (_p, r) => json(r, { ...RESPOSTA, mensagemId: `m${n}`, proposta: null, resposta: n ? 'Eu não crio cobrança. Isso se faz no Financeiro.' : 'Eu não publico. Abra os planos da aluna, confira e toque em Publicar.', destino: destinos[n++] }),
      } });
      await botao(page).click();
      const p = painel(page, largura);
      await campo(page).fill('Publique o treino da Aluna Fictícia');
      await enviar(page).click();
      const abrirPlanos = p.getByRole('button', { name: 'Abrir os planos de Aluna Fictícia' });
      await expect(abrirPlanos).toBeVisible();
      await capturar(page, `item15-botao-da-tela-${largura}`);
      await abrirPlanos.click();
      await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=planos`));
      if (largura < 768) await botao(page).click();
      await campo(page).fill('Cobre a Aluna Fictícia');
      await enviar(page).click();
      await p.getByRole('button', { name: 'Abrir as cobranças' }).click();
      await expect(page).toHaveURL(/\/treinador\/financeiro\?aba=cobrancas/);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('dois alunos com o mesmo nome: a lista mostra o que os separa, e o pedido vai ao escolhido', async ({ page }) => {
      let primeira = true;
      const api = await abrir(page, { largura, permissoes: TUDO, caminho: CONFIGURACAO, rotas: {
        'POST /agente/conversas/{id}/mensagens': (_p, r) => {
          const sugeridos = primeira ? { alunosSugeridos: [ANA, OUTRA_ANA] } : null;
          primeira = false;
          return json(r, { ...RESPOSTA, proposta: null, resposta: sugeridos ? 'Há duas alunas com esse nome. Escolha qual.' : 'Pronto, este é o treino dela.', ...sugeridos });
        },
      } });
      await botao(page).click();
      const p = painel(page, largura);
      await campo(page).fill('Resuma o treino da Ana Fictícia');
      await enviar(page).click();
      const lista = p.getByRole('list', { name: 'Alunos para escolher' });
      await expect(lista.getByRole('button')).toHaveCount(2);
      await expect(lista.getByText('Em uso: Hipertrofia', { exact: false })).toContainText('Telefone com final 1234');
      await expect(p.getByRole('button', { name: /^Continuar na conversa/ })).toHaveCount(0);
      await capturar(page, `item15-mesmo-nome-${largura}`);
      // O telefone inteiro não vai à tela nem fica no aparelho.
      expect(await page.locator('body').innerText()).not.toContain(ANA.telefone);
      await lista.getByRole('button', { name: /final 5678/ }).click();
      await expect(p.getByText('Pronto, este é o treino dela.')).toBeVisible();
      expect(api.pedidos.filter((x) => x.metodo === 'POST' && x.caminho === '/agente/conversas').map((x) => x.corpo)).toEqual([{ alunoId: null }, { alunoId: OUTRA_ANA.id }]);
      expect(api.pedidos.filter((x) => x.caminho.endsWith('/mensagens')).map((x) => x.corpo)).toEqual([{ texto: 'Resuma o treino da Ana Fictícia', pedidoId: expect.any(String) }, { texto: 'Resuma o treino da Ana Fictícia', pedidoId: expect.any(String) }]);
      expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(/1190000|Hipertrofia/);
      expect(api.errosDaPagina).toEqual([]);
    });

    for (const [grupo, pedido, frase, tipo] of [
      ['Mudar o treino', 'Trocar um exercício', 'Quero trocar um exercício do treino de Ana Fictícia. Mostre os exercícios e pergunte qual sai', 'TREINO'],
      ['Mudar a dieta', 'Ajustar quantidades', 'Quero ajustar quantidades da dieta de Ana Fictícia. Pergunte o que mudar antes de propor', 'DIETA'],
    ] as const) {
      test(`${grupo}: escolhe o aluno, o Over propõe e nada muda até a pessoa aplicar`, async ({ page }) => {
        const proposta: PropostaDoPlano = { ...PROPOSTA, expiraEm: '2027-01-12T15:15:00Z', tipo, aluno: 'Ana Fictícia', plano: tipo === 'TREINO' ? 'Treino de janeiro' : 'Dieta de janeiro',
          ...(tipo === 'DIETA' && { consideracoes: [], diferencas: [{ onde: 'Almoço · Arroz branco', antes: 'Quantidade: 100 g', depois: 'Quantidade: 150 g' }] }) };
        const aluno = ({ id, nome, telefone, ultimoRegistro, planoAtivo }: typeof ANA | typeof OUTRA_ANA) => ({ id, nome, telefone, ultimoRegistro, planoAtivo: planoAtivo && { titulo: planoAtivo } });
        const api = await abrir(page, { largura, permissoes: TUDO, caminho: CONFIGURACAO, rotas: {
          'GET /alunos': { corpo: { itens: [aluno(ANA), aluno(OUTRA_ANA)], total: 2, pagina: 0, tamanho: 30 } },
          'POST /agente/conversas/{id}/mensagens': { corpo: { ...RESPOSTA, resposta: 'Preparei a mudança. Confira e aplique.', proposta } },
          [`POST /agente/propostas/${PROPOSTA.id}/confirmar`]: { corpo: { ...proposta, situacao: 'APLICADA', alteracaoId: 'd0000000-0000-4000-8000-000000000009' } },
        } });
        await botao(page).click();
        const p = painel(page, largura);
        await p.getByRole('button', { name: new RegExp(`^${grupo}`) }).click();
        await capturar(page, `item15-${tipo.toLowerCase()}-pedidos-${largura}`);
        await p.getByRole('button', { name: new RegExp(`^${pedido}`) }).click();
        // Aqui também o nome repetido diz quem é quem.
        await p.getByRole('button', { name: /^Ana Fictícia, Em uso: Hipertrofia/ }).click();
        await expect(campo(page)).toHaveValue(frase);
        expect(doAgente(api.pedidos).filter((x) => 'metodo' in x && x.metodo === 'POST')).toEqual([]);
        await enviar(page).click();
        const cartao = p.getByTestId('proposta-do-agente');
        await expect(cartao.getByText('Falta confirmar')).toBeVisible();
        await expect(cartao.getByText(/Nada foi gravado/)).toBeVisible();
        expect(api.pedidos.filter((x) => x.caminho.startsWith('/agente/propostas') || x.metodo === 'PUT')).toEqual([]);
        await capturar(page, `item15-${tipo.toLowerCase()}-proposta-${largura}`);
        await cartao.getByRole('button', { name: 'Aplicar no rascunho' }).click();
        await expect(cartao.getByText('Aplicada')).toBeVisible();
        expect(api.pedidos.filter((x) => x.caminho.endsWith('/confirmar'))).toHaveLength(1);
        expect(api.errosDaPagina).toEqual([]);
      });
    }
  });
}

test('sem permissão para a tela, o botão não aparece; sem alterar treino nem dieta, os grupos de mudar também não', async ({ page }) => {
  await abrir(page, { largura: 1366, permissoes: TUDO.filter((x) => !/^FINANCEIRO|^(TREINO|DIETA)_ALTERAR/.test(x)), caminho: CONFIGURACAO, eu: { pagamentosHabilitados: true }, rotas: {
    'POST /agente/conversas/{id}/mensagens': { corpo: { ...RESPOSTA, proposta: null, resposta: 'Peça a quem administra a consultoria.', destino: { tela: 'COBRANCAS', alunoId: null, aluno: null } } },
  } });
  await botao(page).click();
  const p = painel(page, 1366);
  await expect(p.getByRole('button', { name: /^Treino/ })).toBeVisible();
  await expect(p.getByRole('button', { name: /^Mudar/ })).toHaveCount(0);
  await campo(page).fill('Cobre a Aluna Fictícia');
  await enviar(page).click();
  await expect(p.getByText('Peça a quem administra a consultoria.')).toBeVisible();
  await expect(p.getByRole('button', { name: 'Abrir as cobranças' })).toHaveCount(0);
});
