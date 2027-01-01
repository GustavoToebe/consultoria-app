import type { Profissoes, ProfissoesPreenchidas } from '../api/tipos';
import { textosDoEndereco, type Parametro } from './filtrosComuns';
import { grupoDoTexto } from './gruposDaLista';
import { LIMITES_QUESTIONARIO } from './questionario';
import type { OpcaoDaSelecao } from './selecaoMultiplaSuspensa';
import { semAcento } from './telas';

/**
 * Profissão do aluno e do interessado: o filtro "Profissão" (várias = OU; acento e caixa não contam) e as sugestões do
 * campo. As opções vêm da API com a contagem. Dado pessoal: nunca em log. Funções puras.
 */
export const PROFISSAO_NAO_INFORMADA = 'NAO_INFORMADA';
export const PROFISSAO_TAMANHO = LIMITES_QUESTIONARIO.profissaoTamanho;
/** A API recusa mais que isto num pedido (`FiltrosDeLista.MAXIMO_VALORES`). */
export const PROFISSOES_NO_FILTRO = 50;

export const rotuloDaProfissao = (valor: string): string => (valor === PROFISSAO_NAO_INFORMADA ? 'Não informada' : valor);

export const lerProfissoesDoEndereco = (valor: Parametro): string[] =>
  textosDoEndereco(valor, PROFISSAO_TAMANHO).slice(0, PROFISSOES_NO_FILTRO);

/**
 * As opções do filtro: as da API e "Não informada" no fim. A marcada fica sempre à vista: a que a API não trouxe (outros
 * filtros a zeraram) aparece com 0, e a escrita de outro jeito no link marca a que existe.
 */
export function opcoesDeProfissao(p: Profissoes | null | undefined, marcadas: readonly string[]): OpcaoDaSelecao[] {
  const itens = p?.itens ?? [];
  const mesma = (a: string, b: string) => semAcento(a) === semAcento(b);
  const sumidas = marcadas.filter((m) => m !== PROFISSAO_NAO_INFORMADA && !itens.some((i) => mesma(i.nome, m)));
  return [
    ...itens.map((i) => ({ valor: marcadas.find((m) => mesma(m, i.nome)) ?? i.nome, rotulo: i.nome, detalhe: String(i.total) })),
    // Sem a resposta da API não há contagem a mostrar.
    ...sumidas.map((m) => ({ valor: m, rotulo: m, ...(p ? { detalhe: '0' } : {}) })),
    { valor: PROFISSAO_NAO_INFORMADA, rotulo: rotuloDaProfissao(PROFISSAO_NAO_INFORMADA), ...(p ? { detalhe: String(p.naoInformada) } : {}) },
  ];
}

/** As opções do campo: "Não informada" (limpa), as já usadas e a gravada, se não estiver entre elas. */
export function sugestoesDeProfissao(p: Profissoes | null | undefined, atual: string): { valor: string; rotulo: string }[] {
  const nomes = (p?.itens ?? []).map((i) => i.nome);
  const todas = atual && !nomes.includes(atual) ? [atual, ...nomes] : nomes;
  return [{ valor: '', rotulo: rotuloDaProfissao(PROFISSAO_NAO_INFORMADA) }, ...todas.map((n) => ({ valor: n, rotulo: n }))];
}

/** O texto digitado: a profissão já usada com o mesmo nome (sem acento nem caixa) ou o texto como nova; vazio = nada. */
export const profissaoDoTexto = grupoDoTexto;

/** O que `POST /alunos/profissoes/preencher` exige (lê anamnese e inscrição e grava no cadastro). */
export const PERMISSOES_PARA_PREENCHER = ['ALUNO_ALTERAR', 'ANAMNESE_LER', 'ALUNO_SENSIVEL_LER', 'INSCRICAO_LER'] as const;

/** O aviso depois de preencher: só quantidades, nunca nome nem profissão. */
export function textoDoPreenchimento({ pelaAnamnese, pelaInscricao, acimaDoLimite }: ProfissoesPreenchidas): string {
  const total = pelaAnamnese + pelaInscricao;
  const feito = total ? `Profissão preenchida em ${total} ${total === 1 ? 'aluno' : 'alunos'}.` : 'Nenhuma profissão nova para preencher.';
  if (!acimaDoLimite) return feito;
  return `${feito} ${acimaDoLimite} ${acimaDoLimite === 1 ? 'ficou' : 'ficaram'} sem: a resposta passa de ${PROFISSAO_TAMANHO} caracteres.`;
}
