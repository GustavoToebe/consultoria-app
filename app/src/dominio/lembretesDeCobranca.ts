import type { LembreteDaCobranca, Lembretes, LembretesDaCobranca, TipoDeLembrete } from '../api/financeiroTipos';
import { hojeEmBrasilia } from './financeiro';
import { dataParaTela } from './formatos';

/**
 * Lembretes de cobrança: a configuração do Financeiro (dias antes, no dia, dias depois e o cartão Atraso; mesmos limites da API), os textos
 * da lista na folha da cobrança e o link do WhatsApp que o treinador abre à mão. O texto da mensagem vem pronto da API
 * (`whatsapp.mensagem`, o mesmo do e-mail): aqui só se monta o endereço `wa.me`. Nada daqui é guardado no aparelho.
 */

export const DIAS_ANTES_MAXIMO = 15;
export const DIAS_DEPOIS_MAXIMO = 30;

export const TEXTO_LEMBRETES =
  'O app manda ao aluno, por e-mail, um lembrete da mensalidade em aberto: antes do vencimento, no dia e depois. Só por e-mail e só com o e-mail do app ligado. Uma cobrança paga, cancelada ou de contratação pausada não recebe lembrete.';

/**
 * O passo de dias (− número +): soma `passo` e prende de 0 ao máximo, sempre inteiro. O valor nunca sai da faixa da API, então a
 * tela não tem erro de digitação a mostrar (o 422 do servidor continua no campo).
 */
export function ajustarDias(valor: number, passo: number, maximo: number): number {
  return Math.min(maximo, Math.max(0, Math.round(valor + passo)));
}

function dias(n: number): string {
  return n === 1 ? '1 dia' : `${n} dias`;
}

/** O valor do passo: "não manda" no 0 (0 = não manda), "1 dia", "3 dias". Também é o `aria-valuetext`. */
export function textoDosDias(n: number): string {
  return n === 0 ? 'não manda' : dias(n);
}

export type Lembrete = Pick<Lembretes, 'ligado' | 'diasAntes' | 'noDia' | 'diasDepois'>;

/** Os pontos da linha do tempo, na ordem do eixo; o que não manda (0 dias, dia desligado) fica fora. */
export function pontosDaLinhaDoTempo(l: Omit<Lembrete, 'ligado'>): { tipo: TipoDeLembrete; rotulo: string }[] {
  const pontos: { tipo: TipoDeLembrete; rotulo: string }[] = [];
  if (l.diasAntes > 0) pontos.push({ tipo: 'ANTES', rotulo: `${dias(l.diasAntes)} antes` });
  if (l.noDia) pontos.push({ tipo: 'NO_DIA', rotulo: 'No vencimento' });
  if (l.diasDepois > 0) pontos.push({ tipo: 'DEPOIS', rotulo: `${dias(l.diasDepois)} depois` });
  return pontos;
}

/** O texto equivalente à linha do tempo (ela é decorativa para o leitor de tela): "Lembretes 3 dias antes, no dia e 3 dias depois do vencimento." */
export function textoDaLinhaDoTempo(l: Omit<Lembrete, 'ligado'>): string {
  const resumo = resumoDosLembretes({ ...l, ligado: true });
  if (pontosDaLinhaDoTempo(l).length === 0) return `${resumo}: com os dias em 0 e o dia do vencimento desligado, nada é enviado.`;
  return `Lembretes ${resumo.charAt(0).toLowerCase()}${resumo.slice(1)} do vencimento.`;
}

export const STATUS_LIGADOS = 'Ligados: saem pelo e-mail do app.';
export const STATUS_DESLIGADOS = 'Desligados: nenhum lembrete é enviado. O que já foi enviado continua na folha de cada cobrança.';
export const STATUS_LIGADOS_SEM_EMAIL = 'Ligados, mas nenhum lembrete sai enquanto o e-mail do app estiver desligado.';

/** A linha sob o título do cartão, com o que está na tela (salvo ou não: a barra de salvar avisa o que falta salvar). */
export function statusDosLembretes(ligado: boolean, emailDisponivel: boolean): string {
  if (!ligado) return STATUS_DESLIGADOS;
  return emailDisponivel ? STATUS_LIGADOS : STATUS_LIGADOS_SEM_EMAIL;
}

/** "3 dias antes, no dia e 3 dias depois"; "Desligados"; "Nenhum lembrete escolhido". */
export function resumoDosLembretes(l: Pick<Lembretes, 'ligado' | 'diasAntes' | 'noDia' | 'diasDepois'>): string {
  if (!l.ligado) return 'Desligados';
  const partes: string[] = [];
  if (l.diasAntes > 0) partes.push(`${dias(l.diasAntes)} antes`);
  if (l.noDia) partes.push('no dia');
  if (l.diasDepois > 0) partes.push(`${dias(l.diasDepois)} depois`);
  if (partes.length === 0) return 'Nenhum lembrete escolhido';
  const texto = partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * Cartão "Atraso" da aba Lembretes (30/11, `docs/planos/inadimplencia.md`): o aviso ao treinador (pendência no Início) e a
 * pausa automática do acesso, cada um com interruptor e dias, nas faixas da API (422 `fieldErrors` fora delas).
 */
export interface FaixaDeDias { minimo: number; maximo: number }
export const FAIXA_DO_AVISO_DE_ATRASO: FaixaDeDias = { minimo: 1, maximo: 60 };
export const FAIXA_DA_PAUSA_AUTOMATICA: FaixaDeDias = { minimo: 3, maximo: 60 };

type CamposDoAtraso = Pick<Lembretes, 'atrasoAvisoLigado' | 'atrasoAvisoDias' | 'pausaAutomaticaLigada' | 'pausaAutomaticaDias'>;

/** O cartão como está na tela: os dias ficam em texto (o que foi digitado), lidos só ao salvar. */
export interface AtrasoNaTela { avisoLigado: boolean; avisoDias: string; pausaLigada: boolean; pausaDias: string }

export const atrasoParaTela = (c: CamposDoAtraso): AtrasoNaTela => ({
  avisoLigado: c.atrasoAvisoLigado, avisoDias: String(c.atrasoAvisoDias), pausaLigada: c.pausaAutomaticaLigada, pausaDias: String(c.pausaAutomaticaDias),
});

/** Dias digitados: inteiro dentro da faixa, senão a mensagem do campo. */
export function lerDiasDoAtraso(texto: string, faixa: FaixaDeDias): { dias: number } | { erro: string } {
  const t = texto.trim();
  if (!t) return { erro: `Informe de ${faixa.minimo} a ${faixa.maximo} dias.` };
  const n = /^\d{1,3}$/.test(t) ? Number(t) : NaN;
  return n >= faixa.minimo && n <= faixa.maximo ? { dias: n } : { erro: `Use de ${faixa.minimo} a ${faixa.maximo} dias.` };
}

/**
 * Os quatro campos do `PUT` (a API os exige sempre) e os erros por campo. Desligado, o número digitado não vale nada: se
 * ele não se lê, vai o salvo (o campo está apagado e a API ainda confere a faixa).
 */
export function corpoDoAtraso(tela: AtrasoNaTela, salvo: CamposDoAtraso): {
  corpo: CamposDoAtraso; erros: { atrasoAvisoDias?: string; pausaAutomaticaDias?: string };
} {
  const erros: { atrasoAvisoDias?: string; pausaAutomaticaDias?: string } = {};
  const ler = (ligado: boolean, texto: string, faixa: FaixaDeDias, padrao: number, campo: keyof typeof erros): number => {
    const lido = lerDiasDoAtraso(texto, faixa);
    if ('dias' in lido) return lido.dias;
    if (ligado) erros[campo] = lido.erro;
    return padrao;
  };
  return {
    corpo: {
      atrasoAvisoLigado: tela.avisoLigado,
      atrasoAvisoDias: ler(tela.avisoLigado, tela.avisoDias, FAIXA_DO_AVISO_DE_ATRASO, salvo.atrasoAvisoDias, 'atrasoAvisoDias'),
      pausaAutomaticaLigada: tela.pausaLigada,
      pausaAutomaticaDias: ler(tela.pausaLigada, tela.pausaDias, FAIXA_DA_PAUSA_AUTOMATICA, salvo.pausaAutomaticaDias, 'pausaAutomaticaDias'),
    },
    erros,
  };
}

/** A linha sob o título do cartão: "Aviso com 3 dias de atraso; pausa automática desligada." */
export function resumoDoAtraso(c: CamposDoAtraso): string {
  const aviso = c.atrasoAvisoLigado ? `Aviso com ${dias(c.atrasoAvisoDias)} de atraso` : 'Aviso de atraso desligado';
  const pausa = c.pausaAutomaticaLigada ? `pausa automática com ${dias(c.pausaAutomaticaDias)}` : 'pausa automática desligada';
  return `${aviso}; ${pausa}.`;
}

const ROTULO_DO_TIPO: Record<TipoDeLembrete, string> = {
  ANTES: 'Antes do vencimento',
  NO_DIA: 'No dia do vencimento',
  DEPOIS: 'Depois do vencimento',
};

export function rotuloDoTipo(tipo: TipoDeLembrete): string {
  return ROTULO_DO_TIPO[tipo] ?? 'Lembrete';
}

/** Por que um lembrete foi cancelado, em palavras (código desconhecido = só "Cancelado"). */
const MOTIVOS: Record<string, string> = {
  COBRANCA_NAO_ABERTA: 'a cobrança não estava mais em aberto',
  NAO_E_MAIS_DEVIDO: 'os lembretes foram mudados ou desligados',
  ALUNO_DESLIGOU: 'o aluno desligou os lembretes',
  CONTRATACAO_NAO_ATIVA: 'contratação pausada ou encerrada',
  ALUNO_INATIVO: 'aluno inativo',
  SEM_EMAIL: 'o aluno não tem e-mail',
  EMAIL_DESLIGADO: 'e-mail do app desligado',
};

/** A data de Brasília de um instante da API (ISO com fuso). */
function diaDeBrasilia(instante: string): string {
  const data = new Date(instante);
  return Number.isNaN(data.getTime()) ? instante.slice(0, 10) : hojeEmBrasilia(data);
}

/** O selo e o texto de um lembrete na folha da cobrança. */
export function situacaoDoLembrete(l: LembreteDaCobranca): { selo: string; tom: 'sucesso' | 'atencao' | 'perigo' | 'neutro'; texto: string } {
  switch (l.situacao) {
    case 'ENVIADO':
      return { selo: 'Enviado', tom: 'sucesso', texto: `Enviado em ${dataParaTela(diaDeBrasilia(l.enviadoEm ?? l.atualizadoEm))}` };
    case 'PENDENTE':
      return { selo: 'Agendado', tom: 'neutro', texto: `Previsto para ${dataParaTela(l.dataPrevista)}` };
    case 'FALHOU':
      return { selo: 'Falhou', tom: 'perigo', texto: `Não foi enviado (${dataParaTela(diaDeBrasilia(l.atualizadoEm))})` };
    default: {
      const motivo = l.motivo ? MOTIVOS[l.motivo] : undefined;
      return { selo: 'Cancelado', tom: 'neutro', texto: motivo ? `Não enviado: ${motivo}` : 'Não enviado' };
    }
  }
}

/**
 * O número no formato do `wa.me` (só dígitos, com o 55 do Brasil). Aceita o telefone como a API grava, `(45) 99999-8888`,
 * ou já com +55. Fora de 10 ou 11 dígitos (sem o 55) = `null`: não há o que abrir.
 */
export function numeroDoWhatsApp(telefone: string | null | undefined): string | null {
  if (!telefone) return null;
  let digitos = telefone.replace(/\D/g, '');
  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith('55')) digitos = digitos.slice(2);
  if (digitos.length !== 10 && digitos.length !== 11) return null;
  return `55${digitos}`;
}

/** `https://wa.me/55...?text=...`, aberto fora do app (sem token). `null` sem número válido ou sem mensagem. */
export function linkDoWhatsApp(telefone: string | null | undefined, mensagem: string | null | undefined): string | null {
  const numero = numeroDoWhatsApp(telefone);
  if (!numero || !mensagem || !mensagem.trim()) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}

export const MOTIVO_SEM_TELEFONE = 'O aluno não tem telefone no cadastro.';

/** Aluno inativo: só a mensalidade já vencida e a cobrança de saída têm mensagem (a API decide; este é o texto do `ALUNO_INATIVO`). */
export const MOTIVO_ALUNO_INATIVO = 'O aluno está inativo: só a cobrança vencida e a de saída têm mensagem.';

/**
 * O botão "Enviar pelo WhatsApp" na folha (o nome acessível mantém "abrir WhatsApp com a mensagem"). Some (`null`) quando não há o que enviar: cobrança que não está em aberto
 * (`COBRANCA_NAO_ABERTA`) ou aluno anonimizado (`ALUNO_ANONIMIZADO`). Fica desabilitado, com o porquê, quando a API não manda
 * a mensagem por o aluno estar inativo (`ALUNO_INATIVO`) e quando falta telefone válido. Nada é registrado como enviado.
 */
export function botaoDoWhatsApp(dados: LembretesDaCobranca | null | undefined): { link: string | null; motivo: string | null } | null {
  if (!dados) return null;
  if (!dados.whatsapp) return dados.motivoSemWhatsapp === 'ALUNO_INATIVO' ? { link: null, motivo: MOTIVO_ALUNO_INATIVO } : null;
  const link = linkDoWhatsApp(dados.whatsapp.telefone, dados.whatsapp.mensagem);
  return link ? { link, motivo: null } : { link: null, motivo: MOTIVO_SEM_TELEFONE };
}
