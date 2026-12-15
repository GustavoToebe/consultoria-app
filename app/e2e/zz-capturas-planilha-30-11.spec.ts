import { mkdirSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { planilhaFicticia } from './planilha-ficticia';

/**
 * Capturas da planilha completa (30/11): as 6 etapas (com a amostra ligada) em 2560, 1920, 1366 e 390, escuro e claro, com a
 * API simulada e a planilha fictícia (`planilha-ficticia.ts`). Só roda com `E2E_CAPTURAS=<pasta fora do git>` e grava
 * `<pasta>/planilha-etapaN-<largura>-<tema>.png` (mais `planilha-etapa1-vazia-...`, antes de escolher o arquivo). Só dados
 * fictícios. Copiado do caminho de `migracao-assistida-amostra.spec.ts`.
 */
const BASE = process.env.E2E_CAPTURAS;

const aba = (indice: number, nome: string, tipo: string, linhas: number, campos: Record<string, number>) => ({
  indice, nome, tipo, linhaDoCabecalho: 1, linhas, campos, avisos: [], formato: 'TABELA', blocos: [], tipoSalvo: null,
});
const ANALISE = {
  abas: [
    aba(0, 'Alunos', 'ALUNOS', 3, { CODIGO: 0, ALUNO: 1, EMAIL: 2, TELEFONE: 3, OBJETIVO: 4 }),
    aba(1, 'Pesos', 'PESOS', 3, { ALUNO_CODIGO: 0, DATA: 1, PESO: 2 }),
    aba(2, 'Treinos', 'TREINO', 3, { ALUNO_CODIGO: 0, EXERCICIO: 2, SERIES: 3 }),
    aba(3, 'Dietas', 'DIETA', 3, { ALUNO_CODIGO: 0, ALIMENTO: 3 }),
  ],
  ligacoes: [
    { abaFilha: 1, colunaFilha: 0, abaMae: 0, colunaMae: 0, por: 'CODIGO', ligadas: 3, naoLigadas: 0, ambiguas: 0, pendentes: [] },
    { abaFilha: 2, colunaFilha: 0, abaMae: 0, colunaMae: 0, por: 'CODIGO', ligadas: 3, naoLigadas: 0, ambiguas: 0, pendentes: [] },
    { abaFilha: 3, colunaFilha: 0, abaMae: 0, colunaMae: 0, por: 'CODIGO', ligadas: 2, naoLigadas: 1, ambiguas: 0, pendentes: [] },
  ],
  resumo: {
    alunos: 3, alunosInativos: 0, pesos: 3, pesosIniciais: 0, pesosIniciaisNoHistorico: 0, treinos: 2, exercicios: 3,
    refeicoes: 2, itensDeDieta: 3, suplementos: 1, exerciciosNaLista: 0, nomesDeExercicio: { certo: 1, provavel: 1, nenhum: 1 },
    nomesDeAlimento: { certo: 0, provavel: 1, nenhum: 0 }, prescricoes: 3, prescricoesNaoEntendidas: 0, prescricoesComSobra: 0,
    faixasRecuperadasDeData: 0,
  },
  problemas: [], problemasAlem: 0, problemasPorTipo: {},
  exercicios: [
    { nome: 'Supino de exemplo', nivel: 'PROVAVEL', sugestao: 'Supino reto com halteres', origem: 'BIBLIOTECA', nota: 0.7, ocorrencias: 1, respostaSalva: null, idSalvo: null },
    { nome: 'Remada inventada', nivel: 'NENHUM', sugestao: null, origem: null, nota: 0, ocorrencias: 1, respostaSalva: null, idSalvo: null },
  ],
  alimentos: [
    { nome: 'Feijão de exemplo', nivel: 'PROVAVEL', sugestao: 'Feijão carioca cozido', origem: 'BIBLIOTECA', nota: 0.6, ocorrencias: 1, respostaSalva: null, idSalvo: null },
  ],
  suplementos: [{ nome: 'Creatina de exemplo', sugestao: 'SUPLEMENTO', ocorrencias: 1, destinoSalvo: null }],
  situacoes: [],
  respostasSalvas: 2,
};
const CRIACAO = {
  alunosNovos: 2, alunosNovosInativos: 0, alunosReaproveitados: 1, pesos: 3, pesosIniciais: 0, pesosJaRegistrados: 0,
  exercicios: 1, pastas: 2, treinos: 2, sessoes: 2, exerciciosNosTreinos: 3, exerciciosLigados: 2, series: 10,
  dietas: 1, refeicoes: 2, itens: 3, itensLigados: 1, suplementos: 1, ergogenicos: 0, ergogenicosPulados: 0, faixasRecuperadasDeData: 0,
};
const PREVIA = {
  hash: 'hash-da-previa', criacao: CRIACAO, partesPuladas: [{ parte: 'OBJETIVO_E_OBSERVACOES', permissao: 'ALUNO_SENSIVEL_ALTERAR' }],
  pendencias: { exerciciosProvaveis: 1, alimentosProvaveis: 1, ligacoesAmbiguas: 0, suplementosSemClassificacao: 0, situacoesSemResposta: 0 },
  validacaoDosTreinos: { erros: 0, avisos: 1 },
  problemas: [
    { aba: 'Alunos', linha: 4, campo: 'EMAIL', tipo: 'EMAIL_INVALIDO' },
    { aba: 'Treinos', linha: 3, campo: null, tipo: 'EXERCICIO_SEM_SERIE' },
  ],
  problemasAlem: 0, problemasPorTipo: { EMAIL_INVALIDO: 1, EXERCICIO_SEM_SERIE: 1 },
};
const CONFIRMACAO = {
  importacaoId: 'i0000000-0000-4000-8000-000000000097', situacao: 'CONCLUIDA_COM_ERROS', criados: CRIACAO, partesPuladas: PREVIA.partesPuladas,
  validacaoDosTreinos: PREVIA.validacaoDosTreinos, problemas: 2, problemasPorTipo: PREVIA.problemasPorTipo,
};
const vazio = (numero: number, nome: string) => ({
  numero, chave: `linha:${numero + 1}`, situacao: 'NOVO', nome, ativo: true, email: null, telefone: null, objetivo: null, observacoes: null,
  pesos: 0, ultimosPesos: [], treino: null, dieta: null,
});
const AMOSTRA = {
  hash: 'hash-da-amostra', total: 3, inicio: 0, pasta: 'Importada da planilha (rascunho)',
  alunos: [
    { ...vazio(1, 'Aluna Fictícia Um'), email: 'aluna.um@exemplo.test', pesos: 2, ultimosPesos: [{ data: '2026-09-01', kg: 70 }, { data: '2026-10-01', kg: 71.5 }] },
    { ...vazio(2, 'Aluno Fictício Dois'), situacao: 'EXISTENTE', ativo: null, pesos: 1, ultimosPesos: [{ data: '2026-10-02', kg: 80 }] },
    vazio(3, 'Aluna Fictícia Três'),
  ],
};

const ALTURA: Record<number, number> = { 2560: 1440, 1920: 1080, 1366: 768, 390: 844 };

async function preparar(page: Page, largura: number, tema: 'ESCURO' | 'CLARO') {
  await page.setViewportSize({ width: largura, height: ALTURA[largura] });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER'], migracaoAssistidaHabilitada: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /importacoes': { corpo: { itens: [], total: 0, pagina: 0 } },
    'GET /importacoes/assistidas/sessoes': { corpo: [] },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /exercicios': { corpo: [{ id: 'e1', nome: 'Supino reto com halteres', grupoMuscular: 'Peito' }] },
    'GET /alimentos': { corpo: [] },
    'POST /importacoes/planilha-completa/analisar': (_p, route) => json(route, ANALISE),
    'POST /importacoes/planilha-completa/previa': (_p, route) => json(route, PREVIA),
    'POST /importacoes/planilha-completa/amostra': (_p, route) => json(route, AMOSTRA),
    'POST /importacoes/planilha-completa/confirmar': (_p, route) => json(route, CONFIRMACAO),
  });
}

for (const largura of [2560, 1920, 1366, 390]) {
  for (const tema of ['ESCURO', 'CLARO'] as const) {
    test(`capturas: planilha completa, 6 etapas (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      test.skip(!BASE, 'só com E2E_CAPTURAS');
      mkdirSync(BASE!, { recursive: true });
      const { naoTratadas, errosDaPagina } = await preparar(page, largura, tema);
      // Só depois de o botão principal assentar (habilitado ou não), sem o hover do último clique e sem transição (os cinzas das capturas de 30/11).
      const capturar = async (nome: string, botao: string, habilitado = true) => {
        const principal = page.getByRole('button', { name: botao, exact: true });
        await (habilitado ? expect(principal).toBeEnabled() : expect(principal).toBeDisabled());
        // O ponteiro fica onde foi o último clique (o principal da etapa anterior): sem tirar, a captura sai com o hover.
        await page.mouse.move(0, 0);
        await page.screenshot({ path: `${BASE}/planilha-${nome}-${largura}-${tema.toLowerCase()}.png`, animations: 'disabled' });
      };

      await page.goto('/treinador/importacao/planilha-completa');
      await expect(page.getByRole('heading', { name: 'Planilha completa', level: 1 })).toBeVisible();
      await capturar('etapa1-vazia', 'Continuar', false);
      await page.getByLabel('Arquivo da planilha').setInputFiles(planilhaFicticia());
      await expect(page.getByText('planilha-ficticia.xlsx')).toBeVisible();
      await capturar('etapa1', 'Continuar');

      await page.getByRole('button', { name: 'Continuar' }).click();
      await expect(page.getByText('“Treinos”', { exact: true })).toBeVisible();
      await capturar('etapa2', 'Continuar');

      await page.getByRole('button', { name: 'Continuar' }).click();
      await expect(page.getByLabel('Buscar em exercícios')).toBeVisible();
      await capturar('etapa3', 'Gerar prévia');

      await page.getByRole('button', { name: 'Gerar prévia' }).click();
      await expect(page.getByText('Treinos e dietas entram em rascunho: nada é publicado e o aluno não vê nada até você revisar e publicar cada plano.')).toBeVisible();
      await capturar('etapa4', 'Ver a amostra');

      await page.getByRole('button', { name: 'Ver a amostra' }).click();
      await expect(page.getByText('Alunos 1 a 3 de 3')).toBeVisible();
      await capturar('etapa5', 'Confirmar importação');

      await page.getByRole('button', { name: 'Confirmar importação' }).click();
      await expect(page.getByRole('button', { name: 'Concluir' })).toBeVisible();
      await capturar('etapa6', 'Concluir');

      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}
