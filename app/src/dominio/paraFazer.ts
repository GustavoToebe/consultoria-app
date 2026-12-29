import type { AvisoDeCompromisso, TipoAvisoCompromisso } from '../api/agendaTipos';
import type { ContratoDoAlunoResumo } from '../api/contratos';
import type { AvisoDePausa, CobrancaDoAluno } from '../api/financeiroTipos';
import type { Atualizacao } from '../api/tipos';
import type { TipoSelo } from '../ui/Selo';
import { textoDoAvisoDePausa } from './acessoPausado';
import { dataEmBrasilia, horaEmBrasilia } from './agendaPresencial';
import { DIAS_MAXIMOS_PARA_CONTAR_ATRASO, desdeQuandoAtrasou } from './atualizacao';
import { dataSemAnoCorrente } from './datasRelativas';
import { informacaoDaCobranca, pagamentoPendente, type ComoPagar } from './financeiro';
import { centavosParaTela, dataCurta, hojeIso } from './formatos';

export interface ItemParaFazer {
  titulo: string;
  /** Uma linha de contexto sob o título. */
  detalhe: string;
  selo: { texto: string; tipo: TipoSelo } | null;
  /** Abre a resposta (aberta ou atrasada): o item é a ação, e "Vou atrasar" aparece logo abaixo. */
  responder: boolean;
}

/** Anamnese pendente em "Suas pendências": o selo "Pendente" é neutro (conferir com o Gustavo: quem age é o aluno, D2 pediria âmbar). */
export const ITEM_ANAMNESE: ItemParaFazer = {
  titulo: 'Anamnese inicial',
  detalhe: 'Seu treinador pediu algumas informações.',
  selo: { texto: 'Pendente', tipo: 'neutro' },
  responder: true,
};

const FALTA_ENVIAR = 'Suas respostas estão neste aparelho, mas ainda não foram enviadas.';

/**
 * Atualização em "Suas pendências" do início do aluno. O título é sempre o mesmo ("Atualização do período"); o selo é
 * curto e diz de quê ("Até 20/10", "Atrasada 2 dias") e a frase vai no detalhe. Cor pela regra da seção 4.5 (D2): âmbar só
 * para quem precisa agir (responder até a data, nova data avisada), vermelho para atrasada, verde para resposta nova e
 * neutro para quem espera ("Enviada · aguardando revisão"). O detalhe diz quem age. `faltaEnviar`: há respostas guardadas
 * neste aparelho que não foram enviadas; o detalhe diz isso, porque quem preencheu costuma achar que já mandou.
 */
export function itemDaAtualizacao(a: Atualizacao, hoje: string = hojeIso(), faltaEnviar = false): ItemParaFazer {
  const titulo = 'Atualização do período';
  const data = a.atrasoAte ?? a.dataAtualizacao;
  const dia = data ? dataCurta(data) : '—';
  if (a.fase === 'REVISADA') {
    return { titulo, detalhe: 'Seu treinador respondeu. Toque para ler.', selo: { texto: 'Resposta nova', tipo: 'sucesso' }, responder: false };
  }
  if (a.fase === 'ENVIADA') {
    return { titulo, detalhe: 'Enviada. Aguardando o treinador.', selo: { texto: 'Enviada', tipo: 'neutro' }, responder: false };
  }
  if (a.fase === 'ATRASADA') {
    const dias = a.diasDeAtraso > DIAS_MAXIMOS_PARA_CONTAR_ATRASO ? `desde ${desdeQuandoAtrasou(a.diasDeAtraso, hoje)}` : `${a.diasDeAtraso} ${a.diasDeAtraso === 1 ? 'dia' : 'dias'}`;
    return { titulo, detalhe: `Era para ${dia}. ${faltaEnviar ? FALTA_ENVIAR : 'O rascunho fica salvo neste aparelho.'}`, selo: { texto: `Atrasada ${dias}`, tipo: 'perigo' }, responder: true };
  }
  if (a.fase === 'ABERTA') {
    const detalhe = faltaEnviar ? FALTA_ENVIAR : a.atrasoAte ? `Você avisou que vai responder até ${dia}.` : 'Questionário disponível. O rascunho fica salvo neste aparelho.';
    return { titulo, detalhe, selo: { texto: `Até ${dia}`, tipo: 'atencao' }, responder: true };
  }
  if (a.atrasoAte) {
    return { titulo, detalhe: `Você avisou: nova data ${dia}.`, selo: { texto: `Até ${dia}`, tipo: 'atencao' }, responder: false };
  }
  const quando = a.diasParaData === 1 ? 'amanhã' : `em ${a.diasParaData} dias`;
  return { titulo, detalhe: `Abre ${quando} (${dia}). Toque para ver as perguntas.`, selo: null, responder: false };
}

/** "Vencida há 3 dias" (a API decide que venceu; os dias contam de `vencimento` até `hoje`, no mínimo 1). */
function seloDeVencida(vencimento: string, hoje: string): { texto: string; tipo: TipoSelo } {
  const dias = Math.max(1, Math.round((Date.parse(hoje) - Date.parse(vencimento)) / 86_400_000));
  return { texto: `Vencida há ${dias} ${dias === 1 ? 'dia' : 'dias'}`, tipo: 'perigo' };
}

/**
 * "Pagamento em aberto" em "Suas pendências": cobrança vencida (a API decide) ou que vence em até 3 dias. É um aviso, não
 * uma cobrança: não há botão de pagar aqui (o item leva à Conta, onde fica o "Pagar", se a plataforma o tem). Exceção da
 * cobrança (D11), os mesmos três tons do "Meu plano" e do treinador: vencida em vermelho ("Vencida há N dias", sem
 * bloquear nada), a vencer em âmbar ("Vence dd/mm"). No celular sem o "Pagar" (`modo` `informar`) o
 * detalhe só informa, no formato de `informacaoDaCobranca`, sem frase de chamada. Sem pendência, `null`.
 */
export function itemDoPagamento(
  abertas: readonly CobrancaDoAluno[] | null | undefined,
  hoje: string,
  modo: ComoPagar = 'botao',
): ItemParaFazer | null {
  const pendentes = pagamentoPendente(abertas, hoje).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  if (pendentes.length === 0) return null;
  const primeira = pendentes[0];
  const vencidas = pendentes.filter((c) => c.vencida).length;
  const titulo = 'Pagamento em aberto';
  const valor = centavosParaTela(primeira.valorCentavos);
  const quando = dataCurta(primeira.vencimento);
  const mais = pendentes.length > 1 ? ` (e mais ${pendentes.length - 1})` : '';
  const informacao = modo === 'informar' ? informacaoDaCobranca(primeira) : null;
  if (informacao) {
    return {
      titulo, detalhe: `${informacao}${mais}`,
      selo: primeira.vencida ? seloDeVencida(primeira.vencimento, hoje) : { texto: `Vence ${quando}`, tipo: 'atencao' }, responder: false,
    };
  }
  if (vencidas > 0) {
    return { titulo, detalhe: `${valor}${mais}, venceu em ${quando}. Fale com o seu treinador.`, selo: seloDeVencida(primeira.vencimento, hoje), responder: false };
  }
  return { titulo, detalhe: `${valor}${mais}, vence em ${quando}.`, selo: { texto: `Vence ${quando}`, tipo: 'atencao' }, responder: false };
}

/**
 * Aviso prévio da pausa automática em "Suas pendências" (`avisoDePausa` do `GET /aluno/financeiro`): leva à Conta, como o
 * "Pagamento em aberto", e vem antes dele (é o mais urgente). Selo âmbar com a data: avisa, ainda não bloqueou. O texto só
 * informa (`textoDoAvisoDePausa`), igual em qualquer plataforma. Sem aviso, `null`.
 */
export function itemDoAvisoDePausa(aviso: AvisoDePausa | null | undefined): ItemParaFazer | null {
  if (!aviso) return null;
  return {
    titulo: 'Pausa do acesso',
    detalhe: textoDoAvisoDePausa(aviso),
    selo: { texto: aviso.diasRestantes <= 0 ? 'Pausa hoje' : `Pausa em ${dataCurta(aviso.pausaEm)}`, tipo: 'atencao' },
    responder: false,
  };
}

// ---- Avisos de compromisso (D12) ----

/** Quantos avisos aparecem de uma vez em "Suas pendências"; a API devolve até 20 (os mais novos primeiro). */
export const AVISOS_VISIVEIS = 5;

/** Item de aviso: `ids` são os avisos que tocar marca como vistos (um, ou todos os "novos" do grupo); `id` é o primeiro. */
export interface ItemDoAviso extends ItemParaFazer {
  id: string;
  ids: string[];
  tipo: TipoAvisoCompromisso;
}

const SELO_DO_AVISO: Record<TipoAvisoCompromisso, string> = { NOVO: 'Novo', REMARCADO: 'Remarcado', CANCELADO: 'Cancelado' };

/**
 * A frase do aviso (D12), com data e hora de Brasília do `inicio` copiado no momento do aviso e o ano só quando não é o
 * corrente: "Novo compromisso: 05/11 às 09:00 com Ana", "Compromisso remarcado: agora 05/11 às 09:00 com Ana",
 * "Compromisso cancelado: 05/11 às 09:00 com Ana". Sem responsável, "com a equipe". `hoje` é a data de Brasília.
 */
export function textoDoAviso(a: Pick<AvisoDeCompromisso, 'tipo' | 'inicio' | 'responsavelNome'>, hoje: string): string {
  const quando = `${dataSemAnoCorrente(dataEmBrasilia(a.inicio), hoje)} às ${horaEmBrasilia(a.inicio)}`;
  const quem = `com ${a.responsavelNome?.trim() || 'a equipe'}`;
  if (a.tipo === 'REMARCADO') return `Compromisso remarcado: agora ${quando} ${quem}`;
  return `${a.tipo === 'CANCELADO' ? 'Compromisso cancelado' : 'Novo compromisso'}: ${quando} ${quem}`;
}

/**
 * Aviso de compromisso em "Suas pendências": a frase da D12 no título, selo neutro com o tipo (coisa que já aconteceu ou vai
 * acontecer, sem ação do aluno: D7). Só avisa: sem botão de confirmar presença; tocar marca como visto e leva ao cartão "Seus
 * compromissos" do mesmo Início.
 */
export function itemDoAviso(a: AvisoDeCompromisso, hoje: string): ItemDoAviso {
  return {
    id: a.id, ids: [a.id], tipo: a.tipo, titulo: textoDoAviso(a, hoje), detalhe: 'Toque para ver seus compromissos.',
    selo: { texto: SELO_DO_AVISO[a.tipo] ?? 'Aviso', tipo: 'neutro' }, responder: false,
  };
}

/**
 * Dois ou mais avisos "novo compromisso" viram um item só, "4 compromissos novos" (N8 da auditoria: 4 avisos separados
 * inflavam o "Suas pendências: 7"). Tocar nele marca todos como vistos. Remarcado e cancelado seguem um por item, porque
 * cada um diz um horário diferente. Um "novo" sozinho continua com a frase completa.
 */
export function itemDosNovos(novos: readonly AvisoDeCompromisso[]): ItemDoAviso {
  return {
    id: novos[0].id, ids: novos.map((n) => n.id), tipo: 'NOVO', titulo: `${novos.length} compromissos novos`,
    detalhe: 'Toque para ver seus compromissos.', selo: { texto: SELO_DO_AVISO.NOVO, tipo: 'neutro' }, responder: false,
  };
}

/**
 * Os avisos da lista da API (não vistos, mais novos primeiro: a ordem da API se mantém) como itens, sem repetir `id` e sem
 * aviso de data inválida, com os "novos" agrupados num item (no lugar do primeiro deles); no máximo {@link AVISOS_VISIVEIS}
 * aparecem e `ocultos` conta os itens que ficam para depois (cada um some quando o aluno vê o anterior). `total` (com os
 * ocultos) é o que o ponto da aba Início e a contagem das pendências usam.
 */
export function avisosDoInicio(avisos: readonly AvisoDeCompromisso[] | null | undefined, hoje: string):
  { itens: ItemDoAviso[]; ocultos: number; total: number } {
  const vistos = new Set<string>();
  const validos: AvisoDeCompromisso[] = [];
  for (const a of avisos ?? []) {
    if (vistos.has(a.id) || Number.isNaN(Date.parse(a.inicio))) continue;
    vistos.add(a.id);
    validos.push(a);
  }
  const novos = validos.filter((a) => a.tipo === 'NOVO');
  const todos = validos.flatMap((a) => {
    if (novos.length < 2 || a.tipo !== 'NOVO') return [itemDoAviso(a, hoje)];
    return a === novos[0] ? [itemDosNovos(novos)] : [];
  });
  const itens = todos.slice(0, AVISOS_VISIVEIS);
  return { itens, ocultos: todos.length - itens.length, total: todos.length };
}

/** Há aviso de compromisso não visto (o ponto na aba Início). */
export const temAvisoDeCompromisso = (avisos: readonly AvisoDeCompromisso[] | null | undefined): boolean =>
  !!avisos?.some((a) => !Number.isNaN(Date.parse(a.inicio)));

// ---- Contrato para assinar ----

/** Contrato pendente em "Suas pendências": a ação é abrir a tela do contrato (`href`). */
export interface ItemDoContrato extends ItemParaFazer {
  href: string;
}

/**
 * Contratos pendentes do aluno como UM item, o primeiro de "Suas pendências" (é a única pendência que pode travar, D3). Título
 * "Assinar contrato" ("Assinar 2 contratos"); o detalhe é o título do mais urgente (+ " e mais N") e o selo e o `href` também
 * são os dele. Mais urgente: prazo terminado (a API diz `vencido`), depois o menor prazo e, por fim, o mais antigo. Só conta
 * `PENDENTE`; sem nenhum, `null`.
 */
export function itemDoContrato(lista: readonly ContratoDoAlunoResumo[] | null | undefined): ItemDoContrato | null {
  const pendentes = (lista ?? []).filter((c) => c.situacao === 'PENDENTE');
  if (pendentes.length === 0) return null;
  const maisUrgente = [...pendentes].sort((a, b) =>
    Number(b.vencido) - Number(a.vencido)
    || (a.prazoAte ?? '￿').localeCompare(b.prazoAte ?? '￿')
    || a.geradoEm.localeCompare(b.geradoEm))[0];
  const outros = pendentes.length - 1;
  const prazo = maisUrgente.prazoAte ? dataCurta(dataEmBrasilia(maisUrgente.prazoAte)) : null;
  return {
    titulo: outros === 0 ? 'Assinar contrato' : `Assinar ${pendentes.length} contratos`,
    detalhe: outros === 0 ? maisUrgente.titulo : `${maisUrgente.titulo} e mais ${outros}`,
    selo: maisUrgente.vencido ? { texto: 'Prazo terminou', tipo: 'perigo' } : { texto: prazo ? `Até ${prazo}` : 'Para assinar', tipo: 'atencao' },
    responder: false,
    href: `/aluno/contrato/${encodeURIComponent(maisUrgente.id)}`,
  };
}
