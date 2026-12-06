import { dataEmBrasilia } from './agendaPresencial';
import { dataSemAnoCorrente } from './datasRelativas';

/**
 * Reengajamento automático (Configurações › Aviso para quem sumiu): um push para o aluno que ficou N dias sem registrar treino,
 * uma vez por sumiço. O servidor manda e confere a mesma regra do texto (300 caracteres e só os dois marcadores); aqui fica o
 * espelho para a tela travar o Salvar e mostrar a prévia.
 */

export const MARCADORES_DO_REENGAJAMENTO = ['{primeiro_nome}', '{consultoria}'] as const;
export const TEXTO_MAXIMO_DO_REENGAJAMENTO = 300;
export const DIAS_PADRAO_DO_REENGAJAMENTO = 7;
/** Só estes dias (a API e o CHECK do banco repetem): o token de push some com 30 dias sem uso, então mais que 14 alcançaria poucos alunos. */
export const OPCOES_DIAS_DO_REENGAJAMENTO: readonly number[] = [3, 7, 14];
export const TEXTO_PADRAO_DO_REENGAJAMENTO =
  'Oi, {primeiro_nome}! Faz alguns dias que você não registra um treino. Que tal voltar hoje? Seu treino na {consultoria} está esperando.';

/** O nome fictício da prévia "Como o aluno vê" (nenhum aluno de verdade aparece aqui). */
export const NOME_DA_PREVIA = 'Ana';

/** Cada `{...}` do texto, como foi escrito (com as chaves). */
const marcadores = (texto: string): string[] => texto.match(/\{[^{}]*\}/g) ?? [];
const MARCADOR_ACEITO = /\{(primeiro_nome|consultoria)\}/g;

/**
 * O que impede salvar o texto, ou `null`. O tamanho é o do texto cru, com os marcadores (`length`, como o `String.length()` do
 * servidor); vazio é só espaço. Marcador diferente dos dois (inclusive com maiúscula ou espaço), chave solta e `<` ou `>`
 * são recusados, como em `TextoDoReengajamento.problema` (API).
 */
export function erroDoTextoDoReengajamento(texto: string): string | null {
  if (!texto.trim()) return 'Escreva o texto do aviso.';
  if (texto.length > TEXTO_MAXIMO_DO_REENGAJAMENTO) {
    return `Use até ${TEXTO_MAXIMO_DO_REENGAJAMENTO} caracteres (o texto tem ${texto.length}).`;
  }
  if (/[<>]/.test(texto)) return 'Não use < nem >.';
  const desconhecido = marcadores(texto).find((m) => !(MARCADORES_DO_REENGAJAMENTO as readonly string[]).includes(m));
  if (desconhecido) return `${desconhecido} não é reconhecido. Use só {primeiro_nome} e {consultoria}.`;
  if (/[{}]/.test(texto.replace(MARCADOR_ACEITO, ''))) return 'Feche a chave do marcador. Use só {primeiro_nome} e {consultoria}.';
  return null;
}

/** O texto como o aluno lê: cada marcador trocado pelo valor (todas as vezes que aparece). */
export function textoDaPrevia(texto: string, valores: { primeiroNome: string; consultoria: string }): string {
  return texto.replaceAll('{primeiro_nome}', valores.primeiroNome).replaceAll('{consultoria}', valores.consultoria);
}

/** A linha de estado da configuração, sob o título do cartão. */
export function rotuloDoReengajamento(ligado: boolean, dias: number): string {
  return ligado
    ? `Ligado: avisa quem ficar ${dias} ${dias === 1 ? 'dia' : 'dias'} sem registrar, 1 vez por sumiço.`
    : 'Desligado: nenhum aviso automático é enviado.';
}

/**
 * "Aviso enviado em 03/12" na folha "Sem registro" (`avisoEnviadoEm` do `/painel`, instante ISO): a data de Brasília, sem o
 * ano quando é o de `hoje` (AAAA-MM-DD). Ausente ou inválido = `null` (a linha não aparece).
 */
export function fraseDoAvisoEnviado(avisoEnviadoEm: string | null | undefined, hoje: string): string | null {
  if (!avisoEnviadoEm || Number.isNaN(Date.parse(avisoEnviadoEm))) return null;
  return `Aviso enviado em ${dataSemAnoCorrente(dataEmBrasilia(avisoEnviadoEm), hoje)}`;
}
