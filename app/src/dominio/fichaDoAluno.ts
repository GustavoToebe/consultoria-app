import type { CardioDoTreinador, ItemDeAtividade, SituacaoLesao } from '../api/tipos';
import { imagemDoCardio } from './cartaoDoCardio';
import { dataRelativa } from './datasRelativas';
import { numeroParaTela } from './formatos';
import { TIPOS_DE_REGISTRO } from './registroDeCardio';
import { textoDoEsforco } from './treinoConcluidoNaFicha';

/** Abas da ficha do aluno do treinador, na ordem da tela (`?aba=` no endereço). */
export type AbaDaFicha = 'resumo' | 'planos' | 'acompanhamento' | 'evolucao' | 'exames' | 'contratos' | 'ficha';

export const ABAS_DA_FICHA: readonly { valor: AbaDaFicha; rotulo: string }[] = [
  { valor: 'resumo', rotulo: 'Resumo' },
  { valor: 'planos', rotulo: 'Planos' },
  { valor: 'acompanhamento', rotulo: 'Acompanhamento' },
  { valor: 'evolucao', rotulo: 'Evolução' },
  { valor: 'exames', rotulo: 'Exames' },
  { valor: 'contratos', rotulo: 'Contratos' },
  { valor: 'ficha', rotulo: 'Ficha do aluno' },
];

/** O que a ficha precisa saber de quem a abre: as mesmas coisas que `treinador/alunos/[id].tsx` consulta bloco a bloco. */
export interface ContextoDaFicha {
  pode: (codigo: string) => boolean;
  pagamentosHabilitados: boolean;
  retornoHabilitado: boolean;
  /** Contrato digital ligado na plataforma; ausente = desligado. */
  contratosHabilitados?: boolean;
}

/** Blocos de conteúdo que moram nas abas Planos, Acompanhamento, Evolução, Exames e Ficha (o Resumo só reúne o que decide a próxima ação). */
export type BlocoDaFicha =
  | 'pastas'
  | 'frequencia' | 'agua' | 'treinosConcluidos' | 'cardio' | 'recordesDaSemana' | 'trocasDeExercicio' | 'evolucaoDasRespostas'
  | 'peso' | 'avaliacaoFisica' | 'fotos' | 'progresso' | 'exames'
  | 'dadosDoAluno' | 'acessoAoApp' | 'prazoDeAcesso' | 'planoContratado' | 'contratos' | 'anamnese' | 'lesoes';

/**
 * Cada bloco, a aba onde fica e a condição que a ficha usa hoje para mostrá-lo (a API autoriza de novo). `dadosDoAluno`
 * inclui o ciclo, e `acessoAoApp` (situação, conta e as ações do convite e da senha) tem as condições dos botões dentro do
 * cartão; as pastas aparecem a quem abre a ficha (`ALUNO_LER`, da própria rota). Aba sem nenhum bloco permitido não aparece.
 */
const BLOCOS: readonly { bloco: BlocoDaFicha; aba: AbaDaFicha; visivel: (c: ContextoDaFicha) => boolean }[] = [
  { bloco: 'pastas', aba: 'planos', visivel: () => true },
  // Frequência (com a mobilidade, `mostraMobilidade`) e água ficam dentro do bloco de registros; a água é dado de dieta (a rota pede as duas).
  { bloco: 'frequencia', aba: 'acompanhamento', visivel: (c) => c.pode('REGISTRO_LER') },
  { bloco: 'agua', aba: 'acompanhamento', visivel: (c) => c.pode('REGISTRO_LER') && c.pode('ALUNO_SENSIVEL_LER') },
  { bloco: 'treinosConcluidos', aba: 'acompanhamento', visivel: (c) => c.retornoHabilitado && c.pode('REGISTRO_LER') },
  // O registro do cardio não depende do retorno.
  { bloco: 'cardio', aba: 'acompanhamento', visivel: (c) => c.pode('REGISTRO_LER') },
  { bloco: 'recordesDaSemana', aba: 'acompanhamento', visivel: (c) => c.retornoHabilitado && c.pode('REGISTRO_LER') },
  // A troca "só hoje" vem das séries: não depende do retorno.
  { bloco: 'trocasDeExercicio', aba: 'acompanhamento', visivel: (c) => c.pode('REGISTRO_LER') },
  { bloco: 'evolucaoDasRespostas', aba: 'acompanhamento', visivel: (c) => c.pode('ATUALIZACAO_LER') && c.pode('ALUNO_SENSIVEL_LER') },
  // Evolução (Gustavo, 28/11): Peso, Avaliação física, Progresso e Fotos. Em duas pilhas (tela larga) os dois primeiros
  // abrem cada uma e os outros vão, nesta ordem, para a mais baixa (`dominio/pilhasEquilibradas`).
  { bloco: 'peso', aba: 'evolucao', visivel: (c) => c.pode('ALUNO_SENSIVEL_LER') },
  { bloco: 'avaliacaoFisica', aba: 'evolucao', visivel: (c) => c.pode('ALUNO_SENSIVEL_LER') },
  { bloco: 'progresso', aba: 'evolucao', visivel: (c) => c.pode('REGISTRO_LER') },
  { bloco: 'fotos', aba: 'evolucao', visivel: (c) => c.pode('ATUALIZACAO_LER') && c.pode('ALUNO_SENSIVEL_LER') },
  // Exames de sangue (V169): aba própria; a permissão do exame e o dado sensível (a API exige as duas).
  { bloco: 'exames', aba: 'exames', visivel: (c) => c.pode('EXAME_LER') && c.pode('ALUNO_SENSIVEL_LER') },
  { bloco: 'dadosDoAluno', aba: 'ficha', visivel: () => true },
  { bloco: 'acessoAoApp', aba: 'ficha', visivel: () => true },
  { bloco: 'prazoDeAcesso', aba: 'ficha', visivel: () => true },
  { bloco: 'planoContratado', aba: 'ficha', visivel: (c) => c.pagamentosHabilitados && c.pode('FINANCEIRO_LER') },
  { bloco: 'contratos', aba: 'contratos', visivel: (c) => c.contratosHabilitados === true && c.pode('CONTRATO_LER') },
  { bloco: 'anamnese', aba: 'ficha', visivel: (c) => c.pode('ANAMNESE_LER') && c.pode('ALUNO_SENSIVEL_LER') },
  { bloco: 'lesoes', aba: 'ficha', visivel: (c) => c.pode('ALUNO_SENSIVEL_LER') },
];

export const blocoVisivel = (bloco: BlocoDaFicha, contexto: ContextoDaFicha): boolean =>
  BLOCOS.some((b) => b.bloco === bloco && b.visivel(contexto));

/** A linha da mobilidade no resumo de frequência: os registros e o plano de mobilidade (lido com as permissões do treino). */
export const mostraMobilidade = (contexto: ContextoDaFicha): boolean => contexto.pode('REGISTRO_LER') && contexto.pode('TREINO_LER');

/** Os blocos permitidos de uma aba, na ordem em que a tela os mostra. */
export const blocosDaAba = (aba: AbaDaFicha, contexto: ContextoDaFicha): BlocoDaFicha[] =>
  BLOCOS.filter((b) => b.aba === aba && b.visivel(contexto)).map((b) => b.bloco);

/** As abas que a pessoa pode abrir: Resumo sempre; as outras só se algum bloco delas é permitido (a Ficha tem sempre os dados do aluno). */
export const abasVisiveis = (contexto: ContextoDaFicha): AbaDaFicha[] =>
  ABAS_DA_FICHA.filter((a) => a.valor === 'resumo' || blocosDaAba(a.valor, contexto).length > 0).map((a) => a.valor);

/**
 * Aba pedida pelo endereço (`?aba=`). Valor desconhecido (ou de lista, ou ausente) abre o Resumo; com `permitidas`, uma aba que o
 * perfil não vê também.
 */
export function abaDaUrl(valor: string | string[] | undefined, permitidas?: readonly AbaDaFicha[]): AbaDaFicha {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  const aba = ABAS_DA_FICHA.find((a) => a.valor === bruto)?.valor;
  return aba && (!permitidas || permitidas.includes(aba)) ? aba : 'resumo';
}

const preenchido = (valor: string | string[] | undefined): boolean => {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  return typeof bruto === 'string' && bruto.trim() !== '';
};

/** `?pastaId=` ("Voltar à pasta", "Abrir pasta" da atualização, atividade recente) abre a aba Planos; sem ele, nada a dizer (`null`). */
export const abaParaPasta = (pastaId: string | string[] | undefined): AbaDaFicha | null => (preenchido(pastaId) ? 'planos' : null);

/** `?editar=1` (editar o cadastro) abre a aba Ficha do aluno; qualquer outro valor, nada a dizer (`null`). */
export const abaParaEditar = (editar: string | string[] | undefined): AbaDaFicha | null =>
  (Array.isArray(editar) ? editar[0] : editar) === '1' ? 'ficha' : null;

const TEXTO_DO_EVENTO: Record<string, string> = {
  ATUALIZACAO_ENVIADA: 'Atualização enviada',
  TREINO_CONCLUIDO: 'Treino concluído',
  PLANO_PUBLICADO: 'Plano publicado',
  PESO_REGISTRADO: 'Peso registrado',
};

/** O título fixo que a API manda (sem valor de peso, resposta nem nome de exercício); sem ele, um texto genérico do tipo. */
export const textoDoEvento = (item: Pick<ItemDeAtividade, 'tipo' | 'titulo'>): string =>
  item.titulo.trim() || TEXTO_DO_EVENTO[item.tipo] || 'Atividade registrada';

/** Onde abrir o detalhe do evento: outra tela pelo endereço, ou a Folha de uma pasta da própria ficha (aba Planos, `?pastaId=`). */
export type DestinoDoEvento = { tipo: 'rota'; href: string } | { tipo: 'pasta'; pastaId: string };

/** `null` quando não há tela de detalhe (treino concluído, peso, plano fora de pasta) ou o destino é desconhecido. */
export function destinoDoEvento(item: Pick<ItemDeAtividade, 'destino'>): DestinoDoEvento | null {
  const destino = item.destino;
  if (!destino || !destino.id) return null;
  if (destino.tipo === 'ATUALIZACAO') return { tipo: 'rota', href: `/treinador/atualizacoes/${encodeURIComponent(destino.id)}` };
  if (destino.tipo === 'PASTA') return { tipo: 'pasta', pastaId: destino.id };
  return null;
}

/** O registro de peso de data mais recente (a lista da API não promete ordem); `null` sem nenhum. */
export const ultimoPeso = <T extends { data: string }>(pesos: readonly T[]): T | null =>
  pesos.reduce<T | null>((ultimo, p) => (!ultimo || p.data > ultimo.data ? p : ultimo), null);

/**
 * Aviso discreto do Resumo, só com a contagem (nunca região, descrição nem observação da lesão): `null` sem `ALUNO_SENSIVEL_LER`,
 * sem lesões ou sem nenhuma ativa. Com a situação em todas, conta as que ainda não estão recuperadas (ativa e em recuperação) e
 * diz "ativas"; se alguma vier sem situação não dá para presumir que continua ativa e diz "registradas".
 */
export function avisoDeLesoes(lesoes: readonly { situacao?: SituacaoLesao | null }[], podeVerSensivel: boolean): string | null {
  if (!podeVerSensivel || lesoes.length === 0) return null;
  if (lesoes.every((l) => !!l.situacao)) {
    const ativas = lesoes.filter((l) => l.situacao !== 'RECUPERADA').length;
    return ativas === 0 ? null : `${ativas} ${ativas === 1 ? 'lesão ativa' : 'lesões ativas'}`;
  }
  return `${lesoes.length} ${lesoes.length === 1 ? 'lesão registrada' : 'lesões registradas'}`;
}

/** O cartão Cardio separa o que é do plano do que o aluno fez por conta própria; grupo sem registro não aparece. */
export const gruposDoCardio = (cardios: readonly CardioDoTreinador[]): { titulo: string; cardios: CardioDoTreinador[] }[] =>
  [
    { titulo: 'Do plano', cardios: cardios.filter((c) => c.doPlano) },
    { titulo: 'Por conta própria', cardios: cardios.filter((c) => !c.doPlano) },
  ].filter((g) => g.cardios.length > 0);

/**
 * Uma linha do cartão Cardio: "Esteira · ontem" e "5,23 km em 30:00 · 5:44 min/km · inclinação 2%", só com o que o aluno
 * informou. O tipo entra quando o nome do exercício não o diz (o aluno fez na bike o que era na esteira). Batimento e
 * calorias não entram nunca; o esforço vem nulo da API sem `ALUNO_SENSIVEL_LER`.
 */
export function linhaDoCardio(c: CardioDoTreinador, hoje: string): { titulo: string; metadados: string; esforco: string | null } {
  const { nome, destaque, detalhes } = imagemDoCardio({ ...c, removido: false })!;
  const [tempo, ...ritmo] = detalhes.map((n) => n.valor);
  const exercicio = c.exercicioNome?.trim();
  const tipo = c.tipo === 'OUTRO' ? null : TIPOS_DE_REGISTRO.find((t) => t.codigo === c.tipo)!.rotulo;
  return {
    titulo: `${exercicio || nome} · ${dataRelativa(c.data, hoje)}`,
    // Espaço que não quebra: em 390 px o valor não fica sozinho na linha de baixo.
    metadados: [
      exercicio && tipo && !exercicio.toLowerCase().includes(tipo.toLowerCase()) ? tipo : null,
      tempo ? `${destaque.valor} em ${tempo}` : `Tempo ${destaque.valor}`,
      ...ritmo,
      c.inclinacao != null ? `inclinação\u00a0${numeroParaTela(c.inclinacao, 1)}%` : null,
      c.nivel != null ? `nível\u00a0${numeroParaTela(c.nivel, 1)}` : null,
      c.andares != null ? `${c.andares} ${c.andares === 1 ? 'andar' : 'andares'}` : null,
    ].filter(Boolean).join(' · '),
    esforco: textoDoEsforco(c.esforco),
  };
}
