import { mudarOpcao, type ConfigPdf, type ValoresPdf } from './configuracaoPdf';
import { moverPara } from './reordenar';

/**
 * As seções dos seis documentos em PDF (N2 e N3 de `docs/planos/documentos-pdf-motor.md`, D17 e D18): o nome de cada uma na
 * tela, a que não se esconde (o conteúdo do documento) e o que o painel e os geradores perguntam. A lista de seções por
 * documento é a do `ESQUEMA` (`configuracaoPdf`), que também é o que a API aceita.
 */

export type DocumentoDoPdf = 'treino' | 'dieta' | 'mobilidade' | 'listaDeCompras' | 'cargas' | 'avaliacaoFisica';
export type SecaoDe<D extends DocumentoDoPdf> = ValoresPdf[D]['ordem'][number];

export const DOCUMENTOS_DO_PDF: readonly DocumentoDoPdf[] = ['treino', 'dieta', 'mobilidade', 'listaDeCompras', 'cargas', 'avaliacaoFisica'];

export const NOME_DO_DOCUMENTO: Record<DocumentoDoPdf, string> = {
  treino: 'Treino',
  dieta: 'Dieta',
  mobilidade: 'Mobilidade',
  listaDeCompras: 'Lista de compras',
  cargas: 'Relatório de cargas',
  avaliacaoFisica: 'Avaliação física',
};

interface Secao {
  nome: string;
  /** O que ela traz, ou quando aparece. */
  detalhe?: string;
  /** Não se esconde: por quê, no lugar do interruptor. */
  fixa?: string;
}

const TEXTO: Secao = { nome: 'Texto livre', fixa: 'Sai quando há texto' };

const SECOES: { [D in DocumentoDoPdf]: Record<SecaoDe<D>, Secao> } = {
  treino: {
    APRESENTACAO: { nome: 'Objetivo e orientações' },
    SESSOES: { nome: 'Sessões de treino', fixa: 'Sempre no documento' },
    GLOSSARIO: { nome: 'Como ler este treino', detalhe: 'Só o que o treino usa: tipos de série, técnicas, RIR e RPE.' },
    INSTRUCOES: { nome: 'Instruções', detalhe: 'As da metodologia do treino.' },
    TEXTO,
  },
  dieta: {
    IDENTIFICACAO: { nome: 'Identificação do aluno', detalhe: 'Objetivo, data de início e água.' },
    REFEICOES: { nome: 'Plano alimentar', detalhe: 'Totais do dia e refeições.', fixa: 'Sempre no documento' },
    ORIENTACOES: { nome: 'Orientações e observações' },
    SUPLEMENTOS: { nome: 'Suplementação' },
    ERGOGENICOS: { nome: 'Medicação e ergogênicos', detalhe: 'Os dados de exemplo da prévia não trazem.' },
    PESO: { nome: 'Acompanhamento de peso' },
    LISTA: { nome: 'Lista de compras', fixa: 'Só no PDF detalhado' },
    TEXTO,
  },
  mobilidade: {
    ORIENTACOES: { nome: 'Orientações' },
    SECOES: { nome: 'Exercícios', fixa: 'Sempre no documento' },
    TEXTO,
  },
  listaDeCompras: {
    LISTA: { nome: 'Itens da lista', fixa: 'Sempre no documento' },
    TEXTO,
  },
  cargas: {
    RESUMO: { nome: 'Resumo', detalhe: 'Aluno, período e total de registros.' },
    CARGAS: { nome: 'Cargas por exercício', fixa: 'Sempre no documento' },
    TEXTO,
  },
  avaliacaoFisica: {
    MEDIDAS: { nome: 'Comparativo de medidas', fixa: 'Sempre no documento' },
    PESO: { nome: 'Peso do dia' },
    GRAFICO: { nome: 'Gráfico de evolução', detalhe: 'Quando há uma medida escolhida para o gráfico.' },
    OBSERVACOES: { nome: 'Observações' },
    TEXTO,
  },
};

export interface LinhaDaSecao extends Secao {
  id: string;
  visivel: boolean;
}

/** As seções do documento na ordem escolhida, com o nome e se saem no PDF. */
export function linhasDasSecoes(documento: DocumentoDoPdf, valores: ValoresPdf): LinhaDaSecao[] {
  const nomes: Record<string, Secao> = SECOES[documento];
  const { ordem, ocultas }: { ordem: string[]; ocultas: string[] } = valores[documento];
  return ordem.map((id) => ({ id, ...nomes[id], visivel: !ocultas.includes(id) }));
}

/** O que o gerador monta, na ordem. */
export function secoesVisiveis<D extends DocumentoDoPdf>(documento: D, valores: ValoresPdf): SecaoDe<D>[] {
  const { ordem, ocultas }: { ordem: SecaoDe<D>[]; ocultas: string[] } = valores[documento];
  return ordem.filter((id) => !ocultas.includes(id));
}

/** Leva a seção da posição `de` para a `para` (o soltar do arraste e o "Mover para" do ⋯). */
export function moverSecao(config: ConfigPdf, documento: DocumentoDoPdf, valores: ValoresPdf, de: number, para: number): ConfigPdf {
  return mudarOpcao(config, documento, 'ordem', moverPara<string>(valores[documento].ordem, de, para));
}

/** Esconde ou mostra. As escondidas ficam na ordem do documento: esconder A e B dá o mesmo que esconder B e A. */
export function mostrarSecao(config: ConfigPdf, documento: DocumentoDoPdf, valores: ValoresPdf, id: string, visivel: boolean): ConfigPdf {
  const escondidas = Object.keys(SECOES[documento]).filter((s) => (s === id ? !visivel : (valores[documento].ocultas as string[]).includes(s)));
  return mudarOpcao(config, documento, 'ocultas', escondidas);
}

/** Resumo no cabeçalho fechado do cartão do documento: "Todas as seções", "2 escondidas · texto livre". */
export function resumoDasSecoes(documento: DocumentoDoPdf, valores: ValoresPdf): string {
  const { ocultas, textoLivre } = valores[documento];
  return [
    ocultas.length === 0 ? 'Todas as seções' : `${ocultas.length} ${ocultas.length === 1 ? 'seção escondida' : 'seções escondidas'}`,
    ...(textoLivre.trim() ? ['com texto livre'] : []),
    ...(documento === 'treino' && valores.treino.paginaPorSessao ? ['uma sessão por página'] : []),
    ...(documento === 'dieta' && valores.dieta.formaPadrao === 'DETALHADO' ? ['detalhada'] : []),
  ].join(' · ');
}
