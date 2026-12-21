import { expect, test } from '@playwright/test';

import { erroApi, json, sessao, simularApi, TREINADOR } from './api-falsa';
import { CPF_FICTICIO } from './cadastro-falso';
import { ACESSO_TOTAL } from './sem-faixa-vazia/base';

/*
 * Modal bloqueante de dados faltantes para consultorias em teste (V159):
 * - aparece quando GET /eu devolve dadosCobrancaPendentes=true, sem botão de fechar nem Esc;
 * - valida campos obrigatórios e formato localmente antes de enviar;
 * - busca CEP autenticado (POST /enderecos/cep/consultar), mostra 409 DOCUMENTO_EM_USO sem fechar;
 * - ao salvar com sucesso (204), recarrega GET /eu, fecha o modal, exibe toast e libera a tela.
 */

test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const largura of [390, 1280]) {
  test.describe(`modal bloqueante de dados faltantes (${largura}px)`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('bloqueia a tela, valida, busca CEP, trata 409 e libera após salvar com sucesso', async ({ page }, testInfo) => {
      let pendente = true;
      let tentativas = 0;

      const baseSessao = await sessao(page, TREINADOR, {
        permissoes: ACESSO_TOTAL,
        perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true },
        emTeste: true,
        dadosCobrancaPendentes: true,
      });
      const euBase = (baseSessao['GET /eu'] as { corpo: Record<string, unknown> }).corpo;

      const { pedidos, errosDaPagina, naoTratadas } = await simularApi(page, {
        ...baseSessao,
        'GET /eu': (_p, route) => json(route, { ...euBase, dadosCobrancaPendentes: pendente }),
        'GET /painel': {
          corpo: {
            alunosAtivos: 0,
            planosPublicados: 0,
            atualizacoesParaRevisar: 0,
            atualizacoesAtrasadas: 0,
            atualizacoesAvisaramAtraso: 0,
            atualizacoesProximas: 0,
            registrosHoje: 0,
            semRegistro7Dias: 0,
            alunosSemPlano: 0,
          },
        },
        'GET /painel/atualizacoes-pendentes': { corpo: { itens: [], total: 0 } },
        'GET /alunos': { corpo: { itens: [], total: 0, pagina: 0, tamanho: 20 } },
        'GET /agenda/agendas': { corpo: [] },
        'GET /agenda/compromissos': { corpo: [] },
        'POST /enderecos/cep/consultar': (_p, route) =>
          json(route, { cep: '85800-000', logradouro: 'Rua Fictícia', bairro: 'Centro', cidade: 'Cascavel', uf: 'PR' }),
        'PUT /minha-conta/dados-cobranca': (_p, route) => {
          tentativas += 1;
          if (tentativas === 1) {
            const conflito = erroApi(409, 'Este CPF ou CNPJ já está vinculado a outra conta.', 'DOCUMENTO_EM_USO');
            return json(route, conflito.corpo, conflito.status);
          }
          pendente = false;
          return route.fulfill({ status: 204 });
        },
      });

      await page.goto('/treinador');

      const dialogo = page.getByRole('dialog', { name: 'Complete seu cadastro' });
      await expect(dialogo).toBeVisible();
      await expect(dialogo.getByText('Para continuar usando o Overtraining, por gentileza preencha os dados faltantes abaixo.')).toBeVisible();
      await expect(dialogo.getByRole('button', { name: 'Fechar' })).toHaveCount(0);
      await expect(dialogo.getByRole('button', { name: 'Sair da conta' })).toBeVisible();

      // Escape não fecha o modal bloqueante.
      await page.keyboard.press('Escape');
      await expect(dialogo).toBeVisible();

      // Nome completo já nasce pré-preenchido com o nome do usuário em PF.
      await expect(dialogo.getByLabel('Nome completo')).toHaveValue(TREINADOR.nome);

      // Tentar salvar sem preencher bloqueia localmente sem chamar a API.
      await dialogo.getByRole('button', { name: 'Salvar e continuar' }).click();
      await expect(dialogo.getByText('Informe o CPF.')).toBeVisible();
      await expect(dialogo.getByText('Informe o WhatsApp.')).toBeVisible();
      await expect(dialogo.getByText('Informe o CEP.')).toBeVisible();
      expect(pedidos.filter((p) => p.caminho === '/minha-conta/dados-cobranca')).toHaveLength(0);

      // Preencher dados válidos e autopreencher endereço via CEP autenticado.
      await dialogo.getByLabel('CPF', { exact: true }).fill(CPF_FICTICIO);
      await dialogo.getByLabel('WhatsApp', { exact: true }).pressSequentially('45999998888');
      await dialogo.getByLabel('CEP', { exact: true }).fill('85800000');
      await expect(dialogo.getByLabel('Rua, avenida…')).toHaveValue('Rua Fictícia');
      await expect(dialogo.getByLabel('Bairro')).toHaveValue('Centro');
      await expect(dialogo.getByLabel('Cidade')).toHaveValue('Cascavel');
      await dialogo.getByLabel('Número').fill('100');

      await page.screenshot({ path: testInfo.outputPath(`modal-dados-faltantes-${largura}.png`), fullPage: true });

      // Primeira tentativa: 409 DOCUMENTO_EM_USO mantém o modal aberto com o alerta.
      await dialogo.getByRole('button', { name: 'Salvar e continuar' }).click();
      await expect(dialogo.getByRole('alert')).toContainText('Este CPF ou CNPJ já está vinculado a outra conta.');
      await expect(dialogo).toBeVisible();

      // Segunda tentativa: 204 recarrega /eu, fecha o modal e libera a tela com toast de sucesso.
      await dialogo.getByRole('button', { name: 'Salvar e continuar' }).click();
      await expect(dialogo).toHaveCount(0);
      await expect(page.getByText('Dados salvos com sucesso.')).toBeVisible();

      const envio = pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/minha-conta/dados-cobranca');
      expect(envio?.corpo).toEqual({
        tipoPessoa: 'PF',
        documento: '52998224725',
        nomeCobranca: TREINADOR.nome,
        whatsapp: '(45) 99999-8888',
        cep: '85800-000',
        logradouro: 'Rua Fictícia',
        numero: '100',
        bairro: 'Centro',
        cidade: 'Cascavel',
        uf: 'PR',
      });
      expect(pedidos.filter((p) => p.caminho === '/enderecos/cep/consultar')).toHaveLength(1);
      expect(errosDaPagina).toEqual([]);
      expect(naoTratadas).toEqual([]);
    });
  });
}
