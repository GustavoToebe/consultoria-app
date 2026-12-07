/**
 * Apresentação do cartão "Aniversários" do Início (a regra de quem entra continua em `aniversariosDosAlunos`): quantos
 * nomes cabem e o "quando" de cada linha. Só dia e mês: nunca o ano nem a idade (D1 de `docs/planos/aniversarios.md`).
 */
import { DIAS_DA_SEMANA_CURTOS, DIAS_DA_SEMANA_POR_EXTENSO } from './agendaCalendario';
import { diaDaSemanaIso, somarDias } from './formatos';
import { linkDoWhatsAppComTexto, primeiroNome } from './inscricoes';
import type { TamanhoDoBloco } from './painelBlocos';

/** Quantos nomes o cartão mostra antes do "Ver todos (N)": Pequeno 3, Médio (o de fábrica) 5, Grande 10. */
export const limiteDoCartaoDeAniversarios = (tamanho: TamanhoDoBloco): 3 | 5 | 10 => (tamanho === 1 ? 3 : tamanho === 2 ? 5 : 10);

export interface QuandoDoAniversario {
  /** "Hoje", "Amanhã" ou "Em 2 dias · ter. 08/12". */
  texto: string;
  /** O mesmo para o leitor de tela, sem abreviação: "hoje", "amanhã", "em 2 dias, terça-feira, 08/12". */
  falado: string;
  ehHoje: boolean;
}

/** O "quando" da linha a partir de `diasAte` (0 = hoje) e de `hoje` ("aaaa-mm-dd", Brasília). */
export function quandoDoAniversario(diasAte: number, hoje: string): QuandoDoAniversario {
  if (diasAte <= 0) return { texto: 'Hoje', falado: 'hoje', ehHoje: true };
  if (diasAte === 1) return { texto: 'Amanhã', falado: 'amanhã', ehHoje: false };
  const dia = somarDias(hoje.slice(0, 10), diasAte);
  const semana = diaDaSemanaIso(dia) - 1;
  const ddmm = `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
  return {
    texto: `Em ${diasAte} dias · ${DIAS_DA_SEMANA_CURTOS[semana]} ${ddmm}`,
    falado: `em ${diasAte} dias, ${DIAS_DA_SEMANA_POR_EXTENSO[semana]}, ${ddmm}`,
    ehHoje: false,
  };
}

export const MOTIVO_SEM_TELEFONE_PARA_PARABENS = 'Sem telefone cadastrado.';

/** A mensagem pronta do "Dar parabéns": a mesma no dia e antes dele (o treinador manda quando quiser). */
export function mensagemDeParabens(nome: string | null | undefined): string {
  const primeiro = primeiroNome(nome);
  return `Feliz aniversário${primeiro ? `, ${primeiro}` : ''}! 🎉 Tudo de bom no seu novo ano. Conta comigo nos treinos!`;
}

/** `wa.me/55...?text=` com os parabéns; `null` sem telefone válido (o botão fica desabilitado com o motivo). */
export const linkDeParabensNoWhatsApp = (nome: string | null | undefined, telefone: string | null | undefined): string | null =>
  linkDoWhatsAppComTexto(telefone, mensagemDeParabens(nome));
