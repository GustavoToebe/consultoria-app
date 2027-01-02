/**
 * O que o botão + escreve no campo da conversa, a partir do plano e da agenda: a pessoa revisa antes de enviar, e o campo mostra
 * exatamente o que o aluno recebe. Só o que o treinador escreveu; nada é calculado nem inventado.
 */
import type { ExercicioPlano, ModeloDoWhatsApp, Refeicao } from '../api/tipos';
import { dataEmBrasilia, horaEmBrasilia } from './agendaPresencial';
import { VARIAVEIS_DA_MENSAGEM } from './inscricoes';
import { textoDaQuantidade } from './medidaCaseira';
import { estruturaDaSerie } from './resumoDaSerie';

export function textoDoExercicio(e: Pick<ExercicioPlano, 'nome' | 'series' | 'observacao'>): string {
  return [e.nome, ...e.series.map((s, i) => `${i + 1}ª série: ${estruturaDaSerie(s)}`), e.observacao?.trim()].filter(Boolean).join('\n');
}

export function textoDaRefeicao(r: Pick<Refeicao, 'nome' | 'horario' | 'observacao' | 'opcoes'>): string {
  const opcoes = r.opcoes.map((o) => [
    r.opcoes.length > 1 ? `${o.rotulo}:` : null,
    ...o.itens.map((i) => [`- ${i.nome}: ${textoDaQuantidade(i)}`, i.observacao?.trim()].filter(Boolean).join(', ')),
  ].filter(Boolean).join('\n'));
  return [[r.nome, r.horario].filter(Boolean).join(' · '), ...opcoes, r.observacao?.trim()].filter(Boolean).join('\n');
}

export function textoDoCompromisso(inicio: string): string {
  const [, mes, dia] = dataEmBrasilia(inicio).split('-');
  return `O nosso próximo compromisso é no dia ${dia}/${mes}, às ${horaEmBrasilia(inicio)}.`;
}

export const textoDoLinkDaAtualizacao = (origem: string): string => `Para enviar a sua atualização, entre por aqui: ${origem}/aluno/atualizacao`;

export const juntarAoRascunho = (rascunho: string, texto: string): string => (rascunho.trim() ? `${rascunho.trimEnd()}\n${texto}` : texto);

/** As variáveis das respostas prontas que ficaram sem valor: com elas, não envia (o servidor também recusa). */
export const faltaPreencher = (texto: string): string[] => VARIAVEIS_DA_MENSAGEM.map((v) => v.chave).filter((chave) => texto.includes(chave));

/** O modelo como o aluno vai receber; o que falta aparece como `{{n}}`. */
export function previaDoModelo(m: Pick<ModeloDoWhatsApp, 'cabecalho' | 'corpo' | 'rodape'>, variaveis: readonly string[]): string {
  const corpo = m.corpo.replace(/\{\{([1-9][0-9]?)\}\}/g, (inteiro, n: string) => variaveis[Number(n) - 1]?.trim() || inteiro);
  return [m.cabecalho, corpo, m.rodape].filter((parte) => parte?.trim()).join('\n');
}
