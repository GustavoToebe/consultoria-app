import type { PastaResumo, PlanoDetalhe, PlanoResumo } from '../../../src/api/tipos';
import { erroApi, type RespostasApi } from '../../api-falsa';
import { DIETA, MOBILIDADE, ROTAS_DO_PLANEJAMENTO, TREINO } from './planejamento';

/** Editores do plano do aluno (treino, dieta, mobilidade), com pasta e aluno fictícios. */
export const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000b1';
export const PASTA: PastaResumo = { id: 'b0000000-0000-4000-8000-0000000000b1', alunoId: ALUNO_ID, titulo: 'Plano de Aluno fictício 07', inicio: '2026-12-01', fim: '2026-12-28', concluidaEm: null };

export const PLANO_ID = { treino: 'p0000000-0000-4000-8000-0000000000b1', dieta: 'p0000000-0000-4000-8000-0000000000b2', mobilidade: 'p0000000-0000-4000-8000-0000000000b3' };

const detalhe = <C>(id: string, titulo: string, rascunho: C): PlanoDetalhe<C> => {
  const plano: PlanoResumo = {
    id, alunoId: ALUNO_ID, pastaId: PASTA.id, titulo, inicio: PASTA.inicio, fim: PASTA.fim, ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: true, versao: 2,
  };
  return { plano, rascunho, versoes: [{ id: `v-${id}`, numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }] };
};

const TREINO_DO_ALUNO = detalhe(PLANO_ID.treino, 'Treino de dezembro', TREINO);
const DIETA_DO_ALUNO = detalhe(PLANO_ID.dieta, 'Dieta de dezembro', DIETA);
const MOBILIDADE_DO_ALUNO = detalhe(PLANO_ID.mobilidade, 'Mobilidade de dezembro', MOBILIDADE);

export const ROTAS_DOS_EDITORES: RespostasApi = {
  ...ROTAS_DO_PLANEJAMENTO,
  [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluno fictício 07', email: 'aluno07@exemplo.invalid', situacao: 'ATIVO' } },
  [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
  [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [PASTA] },
  // Nenhuma atualização aberta: a faixa da atualização no editor trata o 404 como "nenhuma".
  [`GET /alunos/${ALUNO_ID}/atualizacao`]: erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
  [`GET /planos-treino/${PLANO_ID.treino}`]: { corpo: TREINO_DO_ALUNO },
  [`GET /planos-dieta/${PLANO_ID.dieta}`]: { corpo: DIETA_DO_ALUNO },
  [`GET /planos-mobilidade/${PLANO_ID.mobilidade}`]: { corpo: MOBILIDADE_DO_ALUNO },
  // As listas da pasta, que o seletor "Treino · Dieta · Mobilidade" do cabeçalho lê (11/12).
  [`GET /alunos/${ALUNO_ID}/planos-treino`]: { corpo: [TREINO_DO_ALUNO.plano] },
  [`GET /alunos/${ALUNO_ID}/planos-dieta`]: { corpo: [DIETA_DO_ALUNO.plano] },
  [`GET /alunos/${ALUNO_ID}/planos-mobilidade`]: { corpo: [MOBILIDADE_DO_ALUNO.plano] },
};

/**
 * A mobilidade do aluno com vídeo no 1º item (11/12): a entrada do item aberto no teste-guarda mede também a linha Vídeo |
 * miniatura (a imagem do YouTube não sai daqui: a API falsa aborta o que sai da origem e a miniatura vira a caixa neutra).
 */
const MOBILIDADE_COM_VIDEO = {
  ...MOBILIDADE,
  secoes: MOBILIDADE.secoes.map((s, i) => (i ? s : { ...s, itens: s.itens.map((it, j) => (j ? it : { ...it, videoUrl: 'https://youtu.be/exemploFict' })) })),
};
export const ROTAS_DA_MOBILIDADE_COM_VIDEO: RespostasApi = {
  ...ROTAS_DOS_EDITORES,
  [`GET /planos-mobilidade/${PLANO_ID.mobilidade}`]: { corpo: detalhe(PLANO_ID.mobilidade, 'Mobilidade de dezembro', MOBILIDADE_COM_VIDEO) },
};

/**
 * A dieta do aluno com o 1º alimento do café (o pão) com medida caseira e dois substitutos (hotfix 14/12): a entrada do
 * alimento aberto no teste-guarda mede as duas colunas com conteúdo dos dois lados, não só o "Nenhum".
 */
const DIETA_COM_SUBSTITUTOS = {
  ...DIETA,
  refeicoes: DIETA.refeicoes.map((r, i) => (i ? r : { ...r, opcoes: r.opcoes.map((o, j) => (j ? o : { ...o, itens: o.itens.map((it, k) => (k ? it : {
    ...it, medidaCaseira: 'fatia', medidaCaseiraQtd: 2,
    substitutos: [{ alimentoId: null, nome: 'Tapioca fictícia', quantidade: 60, unidade: 'g' }, { alimentoId: null, nome: 'Cuscuz fictício', quantidade: 80, unidade: 'g' }],
  })) })) })),
};
export const ROTAS_DA_DIETA_COM_SUBSTITUTOS: RespostasApi = {
  ...ROTAS_DOS_EDITORES,
  [`GET /planos-dieta/${PLANO_ID.dieta}`]: { corpo: detalhe(PLANO_ID.dieta, 'Dieta de dezembro', DIETA_COM_SUBSTITUTOS) },
};

/**
 * A dieta do aluno com um item sem kcal e macros na opção A das duas primeiras refeições (14/12): a entrada do teste-guarda
 * mede a linha marcada, o chip da refeição, o aviso do Total do dia com os links e o item aberto com as saídas.
 */
const semValor = (uid: string, nome: string) => ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g' as const, manual: false, kcal: null, proteina: null, carboidrato: null, gordura: null, fibra: null });
const DIETA_COM_ITENS_SEM_VALOR = {
  ...DIETA,
  refeicoes: DIETA.refeicoes.map((r, i) => (i > 1 ? r : { ...r, opcoes: r.opcoes.map((o, j) => (j ? o : { ...o, itens: [semValor(`sv${i}`, `Frutas fictícias ${i + 1}`), ...o.itens] })) })),
};
export const ROTAS_DA_DIETA_COM_ITENS_SEM_VALOR: RespostasApi = {
  ...ROTAS_DOS_EDITORES,
  [`GET /planos-dieta/${PLANO_ID.dieta}`]: { corpo: detalhe(PLANO_ID.dieta, 'Dieta de dezembro', DIETA_COM_ITENS_SEM_VALOR) },
};
