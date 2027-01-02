import { hojeEmBrasilia } from './financeiro';
import type { Atualizacao, AtualizacaoDaLista, FaseAtualizacao, OrdemDasAtualizacoes, SituacaoAtualizacao } from '../api/tipos';
import { comMaiuscula, dataSemAnoCorrente } from './datasRelativas';
import { ordemDaLista, ORDENS } from './filtrosDeAtualizacoes';
import { dataParaTela, hojeIso, numeroParaTela, somarDias } from './formatos';

export const DIAS_MAXIMOS_DE_ATRASO = 15;
/**
 * Acima disso o atraso não é contado em dias ("atrasada há 644943 dias" não diz nada): o texto passa a "desde dd/mm/aaaa".
 * Igual a `RegrasAtualizacao.DIAS_MAXIMOS_PARA_CONTAR_ATRASO` na API (que só guarda a constante: o texto é do app, e o
 * `diasDeAtraso` da resposta continua inteiro, porque painel e números dependem dele).
 */
export const DIAS_MAXIMOS_PARA_CONTAR_ATRASO = 365;
const diasPorExtenso = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;
/** O prazo que venceu, em DD/MM/AAAA: `hoje − diasDeAtraso` (a data do aviso de atraso, se houve, senão a original). */
export const desdeQuandoAtrasou = (diasDeAtraso: number, hoje: string = hojeIso()) => dataParaTela(somarDias(hoje, -diasDeAtraso));
/** "há 5 dias" ou, acima de 365 dias, "desde 02/11/2024". */
export const atrasoEmTexto = (diasDeAtraso: number, hoje: string = hojeIso()) =>
  diasDeAtraso > DIAS_MAXIMOS_PARA_CONTAR_ATRASO ? `desde ${desdeQuandoAtrasou(diasDeAtraso, hoje)}` : `há ${diasPorExtenso(diasDeAtraso)}`;
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000);
export const prazoAtualizacao = (data: string, atrasoAte: string | null) => atrasoAte && atrasoAte > data ? atrasoAte : data;

/**
 * Usa dias de calendário, sem arredondamento por hora ou horário de verão. Igual à API (RegrasAtualizacao):
 * o formulário abre pela data original; o aviso de atraso só adia o "atrasada" até max(data, atrasoAte).
 */
export function faseAtualizacao(hoje: string, data: string | null, atrasoAte: string | null, estado?: FaseAtualizacao) {
  if (!data) return { fase: 'NENHUMA' as FaseAtualizacao, diasParaData: 0, diasDeAtraso: 0 };
  const diasParaData = diasEntre(hoje, data);
  const diasParaPrazo = diasEntre(hoje, prazoAtualizacao(data, atrasoAte));
  const fase: FaseAtualizacao = estado === 'ENVIADA' || estado === 'REVISADA' ? estado
    : diasParaPrazo < 0 ? 'ATRASADA' : diasParaData <= 1 ? 'ABERTA' : diasParaData <= 3 ? 'AVISO' : 'NENHUMA';
  return { fase, diasParaData: diasParaPrazo, diasDeAtraso: Math.max(0, -diasParaPrazo) };
}
export function limitesNovaDataAtraso(hoje: string, data: string) {
  return { minimo: hoje > data ? hoje : data, maximo: somarDias(data, DIAS_MAXIMOS_DE_ATRASO) };
}
export function novaDataAtrasoValida(hoje: string, data: string, nova: string) {
  const { minimo, maximo } = limitesNovaDataAtraso(hoje, data);
  return nova >= minimo && nova <= maximo;
}
/** Atualização antiga aberta pelo histórico (`?id=`) só se lê: enviar ou avisar atraso vale só para a atual. */
export const formularioSomenteLeitura = (idPedido: string | undefined, idAtual: string | null | undefined, outras?: readonly { id: string }[] | null) =>
  !!idPedido && idPedido !== idAtual && !outras?.some((o) => o.id === idPedido);
/** Link do cartão quando ainda não dá para responder (antes da véspera, com ou sem atraso avisado). */
export const linkCartaoAtualizacao = (a: Atualizacao) =>
  a.fase === 'AVISO' || a.fase === 'NENHUMA' ? 'Ver o que vou responder' : a.feedback ? 'Ler' : 'Ver respostas';
/** Com o aviso de atraso dado, o cartão segue na tela inicial até o envio. */
export const mostrarCartaoAtualizacao = (a: Atualizacao) =>
  a.fase === 'REVISADA' ? !!a.feedback?.naoLido : a.fase !== 'NENHUMA' || !!a.atrasoAte;
/** Enviada, vista pelo aluno: quem espera é ele, então neutro (D2); o texto diz o que falta. */
export const SELO_ENVIADA_DO_ALUNO = { texto: 'Enviada · aguardando revisão', tipo: 'neutro' } as const;
export function statusAtualizacao(a: Atualizacao, hoje: string = hojeIso()) {
  const data = dataParaTela(a.atrasoAte ?? a.dataAtualizacao);
  if (a.fase === 'REVISADA') return { texto: a.feedback?.naoLido ? 'Seu treinador respondeu sua atualização' : 'Revisada', tipo: 'sucesso' as const };
  if (a.fase === 'ENVIADA') return SELO_ENVIADA_DO_ALUNO;
  if (a.fase === 'ATRASADA') return { texto: `Atualização atrasada ${atrasoEmTexto(a.diasDeAtraso, hoje)}`, tipo: 'perigo' as const };
  if (a.atrasoAte) return { texto: `Você avisou: nova data ${data}`, tipo: 'atencao' as const };
  if (a.fase === 'ABERTA') return { texto: `Responda sua atualização até ${data}`, tipo: 'atencao' as const };
  return { texto: `Sua atualização é em ${a.diasParaData} dias (${data})`, tipo: 'neutro' as const };
}
/** Linha do topo da revisão: o que o feedback faz. Só enquanto a atualização enviada espera a resposta (D7, 02/12). */
export const EXPLICACAO_DA_REVISAO = "O aluno recebe seu feedback e a atualização sai da fila 'Para revisar'. Marcar como revisada tira da fila sem enviar nada ao aluno.";
/** Só na enviada que espera revisão: revisada (com ou sem feedback) não tem mais o que decidir. */
export const explicacaoDaRevisao = (a: Pick<Atualizacao, 'fase'>, podeResponder: boolean) =>
  podeResponder && a.fase === 'ENVIADA' ? EXPLICACAO_DA_REVISAO : null;
export const temAcaoAtualizacao = (a: Atualizacao) => a.fase === 'ABERTA' || a.fase === 'ATRASADA' || !!a.feedback?.naoLido;
/** Atualização de uma pasta: a vigente (pode ainda não ter linha gravada) ou a do histórico; null se nunca houve. */
export function atualizacaoDaPasta(pastaId: string, atual: Atualizacao | null | undefined, historico: readonly Atualizacao[]) {
  if (atual?.pastaId === pastaId) return atual;
  return historico.find(a => a.pastaId === pastaId) ?? null;
}
/**
 * Aviso de "Editar pasta" (hotfix de 28/12): com atualização enviada nesta pasta e outras datas, o dia do último envio
 * (Brasília); senão nulo. Só avisa: não bloqueia salvar.
 */
export function envioAntesDeMudarAsDatas(
  pasta: { id: string; inicio: string | null; fim: string | null }, inicio: string | null, fim: string | null,
  historico: readonly Pick<Atualizacao, 'pastaId' | 'enviadaEm'>[],
): string | null {
  if (inicio === pasta.inicio && fim === pasta.fim) return null;
  const ultimo = historico.filter((a) => a.pastaId === pasta.id && a.enviadaEm).map((a) => a.enviadaEm!).sort().at(-1);
  return ultimo ? hojeEmBrasilia(new Date(ultimo)) : null;
}
/**
 * Lista de onde o treinador veio: a revisão em fila segue o mesmo filtro (`?situacao=&meus=`, e os responsáveis, o
 * período e a busca da barra de filtros, `?responsavel=<id>,nenhum&de=&ate=&busca=`, e o "Só com pontos de atenção",
 * `&comAtencao=true`).
 */
export interface FilaDeAtualizacoes { situacao: SituacaoAtualizacao; meus: boolean; responsavel?: string; de?: string; ate?: string; busca?: string; comAtencao?: true; ordem?: OrdemDasAtualizacoes }
const SITUACOES_DA_FILA: readonly SituacaoAtualizacao[] = ['PARA_REVISAR', 'ATRASADAS', 'AVISARAM_ATRASO', 'PROXIMAS'];
const ID_DA_FILA = /^([0-9a-z-]{8,64}|nenhum)$/i;
const DATA_DA_FILA = /^\d{4}-\d{2}-\d{2}$/;
/**
 * `atencaoDisponivel`: a tela vê os pontos de atenção (`pontosDeAtencaoVisiveis`). Sem ela o `comAtencao` do endereço é
 * ignorado (falha fechada, como o `lerDoEndereco` da lista).
 */
export function filaDosParametros(situacao: string | undefined, meus: string | undefined,
  extra: { responsavel?: string; de?: string; ate?: string; busca?: string; comAtencao?: string; ordem?: string } = {}, atencaoDisponivel = false): FilaDeAtualizacoes | null {
  const achada = SITUACOES_DA_FILA.find((s) => s === situacao);
  if (!achada) return null;
  const fila: FilaDeAtualizacoes = { situacao: achada, meus: meus === 'true' };
  const responsaveis = (extra.responsavel ?? '').split(',').map((r) => r.trim()).filter(Boolean);
  if (!fila.meus && responsaveis.length && responsaveis.every((r) => ID_DA_FILA.test(r))) fila.responsavel = responsaveis.join(',');
  if (extra.de && extra.ate && DATA_DA_FILA.test(extra.de) && DATA_DA_FILA.test(extra.ate)) { fila.de = extra.de; fila.ate = extra.ate; }
  const busca = extra.busca?.trim().slice(0, 100);
  if (busca) fila.busca = busca;
  if (atencaoDisponivel && extra.comAtencao === 'true') fila.comAtencao = true;
  const ordem = ordemDaLista(achada, extra.ordem);
  if (ordem && ordem !== ORDENS[0]) fila.ordem = ordem.valor;
  return fila;
}
/** O resto do endereço da fila: `&responsavel=`, `&de=&ate=`, `&busca=`, `&comAtencao=true` e `&ordem=` (só fora do padrão) quando há. */
const restoDaFila = (fila: FilaDeAtualizacoes) =>
  `${fila.responsavel ? `&responsavel=${encodeURIComponent(fila.responsavel)}` : ''}${fila.de && fila.ate ? `&de=${fila.de}&ate=${fila.ate}` : ''}${fila.busca ? `&busca=${encodeURIComponent(fila.busca)}` : ''}${fila.comAtencao ? '&comAtencao=true' : ''}${fila.ordem ? `&ordem=${fila.ordem}` : ''}`;
/** O filtro da API da fila (os responsáveis da vírgula viram parâmetros repetidos). */
export const filtroDaFila = (fila: FilaDeAtualizacoes) => ({
  ...(fila.responsavel ? { responsavel: fila.responsavel.split(',') } : {}),
  ...(fila.de && fila.ate ? { de: fila.de, ate: fila.ate } : {}),
  ...(fila.busca ? { busca: fila.busca } : {}),
  ...(fila.comAtencao ? { comAtencao: true } : {}),
});
/**
 * Os pontos de atenção (selo da lista, filtro e bloco da revisão) só aparecem com a chave `regrasAtencaoHabilitada` ligada
 * e com as permissões de ler as atualizações (R6: `ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER`). A API já manda nulo fora disso;
 * a tela confere também (falha fechada).
 */
export const pontosDeAtencaoVisiveis = (habilitada: boolean, pode: (codigo: string) => boolean) =>
  habilitada && pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER');
export const caminhoAtualizacaoTreinador = (a: Pick<Atualizacao,'id'|'alunoId'>, fila?: FilaDeAtualizacoes | null) => {
  const base = a.id ? `/treinador/atualizacoes/${a.id}` : `/treinador/atualizacoes/previa?alunoId=${a.alunoId}`;
  if (!fila) return base;
  return `${base}${a.id ? '?' : '&'}situacao=${fila.situacao}${fila.meus ? '&meus=true' : ''}${restoDaFila(fila)}`;
};
/**
 * "Próxima ›": a primeira da lista que não é a atual (ao responder, a atual sai de "Para revisar"). Pelo id da ocorrência:
 * a mesma pasta pode ter várias na fila (uma semanal atrasada e a do fim, por exemplo).
 */
export const proximaDaFila = <T extends { id: string | null }>(itens: readonly T[], idAtual: string | null): T | null =>
  itens.find((i) => i.id !== idAtual) ?? null;
/**
 * "Enviar e abrir a próxima": a que vem depois da atual na lista lida antes do envio (respondida, a atual sai dela), para não voltar às que a
 * pessoa pulou; sem nenhuma depois, a primeira que sobrou; nula = a fila acabou.
 */
export const seguinteDaFila = <T extends { id: string | null }>(itens: readonly T[], idAtual: string | null): T | null => {
  const atual = itens.findIndex((i) => i.id === idAtual);
  return (atual >= 0 ? itens[atual + 1] : undefined) ?? proximaDaFila(itens, idAtual);
};
/** Lista aberta a partir de um contador do Início: leva junto o escopo "Meus alunos", para o total bater com a lista. */
export const caminhoListaAtualizacoes = (situacao: string, meus: boolean, fila?: Omit<FilaDeAtualizacoes, 'situacao' | 'meus'>) =>
  `/treinador/atualizacoes?situacao=${situacao}${meus ? '&meus=true' : ''}${fila ? restoDaFila({ situacao: 'PARA_REVISAR', meus, ...fila }) : ''}`;
/**
 * Selo da atualização para o treinador. `texto` diz de quê ("Atualização em 15 dias") e serve fora das telas de
 * atualização (lista de alunos, pastas, resumo da ficha); `curto` ("Em 15 dias") serve onde o assunto já é a
 * atualização (lista e detalhe de atualizações). Selo curto: a frase longa vai no corpo do cartão.
 */
export function statusAtualizacaoTreinador(a:Pick<AtualizacaoDaLista,'fase'|'diasDeAtraso'|'diasParaData'|'atrasoAte'>, hoje:string=hojeIso()) {
  const selo=(curto:string,tipo:'atencao'|'sucesso'|'perigo'|'neutro',texto=`Atualização ${curto[0].toLowerCase()}${curto.slice(1)}`)=>({texto,curto,tipo});
  if(a.fase==='ENVIADA')return selo('Para revisar','atencao');
  // D6 de `docs/planos/cores-de-destaque.md` (13/11, vale mais que o guia de 11/11): revisada é concluída, em verde.
  if(a.fase==='REVISADA')return selo('Revisada','sucesso');
  if(a.fase==='ATRASADA')return selo(`Atrasada ${atrasoEmTexto(a.diasDeAtraso,hoje)}`,'perigo');
  if(a.atrasoAte)return selo(`Adiada para ${paraQuando(a.atrasoAte,hoje)}`,'neutro');
  return selo(comMaiuscula(emDias(a.diasParaData)),'neutro');
}
/**
 * Cartão "Atualização do período" na folha da pasta: o selo diz só o estado (o prazo vai na linha da data). Os rótulos
 * seguem os da tela de Atualizações ("Para revisar", "Revisada", o `curto` da fila); não enviada é "Aguardando envio", e vencida a "Atrasada".
 */
export function seloDaAtualizacaoDaPasta(a:Pick<Atualizacao,'fase'>) {
  if(a.fase==='ENVIADA')return {texto:'Para revisar',tipo:'atencao' as const};
  if(a.fase==='REVISADA')return {texto:'Revisada',tipo:'sucesso' as const};
  if(a.fase==='ATRASADA')return {texto:'Atrasada',tipo:'perigo' as const};
  return {texto:'Aguardando envio',tipo:'neutro' as const};
}
/**
 * "31/12/2026 · em 23 dias": a data do período e, enquanto o aluno não enviou, quanto falta ("hoje", "atrasada há 3 dias").
 * Com aviso de atraso vale a nova data (o prazo), como no selo da fila. Enviada ou revisada é só a data.
 */
export function dataDaAtualizacaoDaPasta(a:Pick<Atualizacao,'fase'|'dataAtualizacao'|'atrasoAte'|'diasParaData'|'diasDeAtraso'>, hoje:string=hojeIso()) {
  if(!a.dataAtualizacao)return '';
  if(a.fase==='ENVIADA'||a.fase==='REVISADA')return dataParaTela(a.dataAtualizacao);
  const prazo=dataParaTela(prazoAtualizacao(a.dataAtualizacao,a.atrasoAte));
  const quando=a.fase==='ATRASADA'?`atrasada ${atrasoEmTexto(a.diasDeAtraso,hoje)}`:emDias(a.diasParaData);
  return `${prazo}${a.atrasoAte?' · adiada':''} · ${quando}`;
}
/**
 * Depois de "Adiada para": "hoje" ou "amanhã" (decididos pela diferença em dias) ou a data ("24/10", "02/01/2027" em outro ano).
 * "em 5 dias" ficaria "Adiada para em 5 dias".
 */
function paraQuando(iso:string,hoje:string):string {
  const dias=diasEntre(hoje,iso);
  if(dias===0)return 'hoje';
  if(dias===1)return 'amanhã';
  return dataSemAnoCorrente(iso,hoje);
}
/** Distância em dias a partir de hoje: "hoje", "amanhã", "em 3 dias"; no passado, "há 2 dias". */
export function emDias(dias:number):string {
  if(dias===0)return 'hoje';
  if(dias===1)return 'amanhã';
  if(dias===-1)return 'ontem';
  return dias>0?`em ${dias} dias`:`há ${-dias} dias`;
}
export const podeResponderAtualizacao = (a: Atualizacao, hoje: string) =>
  !!a.dataAtualizacao && a.fase !== 'ENVIADA' && a.fase !== 'REVISADA' && hoje >= somarDias(a.dataAtualizacao, -1);

/**
 * N17: "1 treino registrado no período (≈0,2 por semana)". Conta os dias com treino registrado no app, que é o que a
 * API sabe; sem o dado do período, "—" (nunca zero inventado). A média só aparece quando a API a manda.
 */
export function fraseDeTreinosNoPeriodo(diasComTreino: number | null | undefined, mediaPorSemana: number | null | undefined): string {
  if (diasComTreino == null) return 'Treinos registrados no período: —';
  const quantos = diasComTreino === 1 ? '1 treino registrado' : diasComTreino === 0 ? 'Nenhum treino registrado' : `${diasComTreino} treinos registrados`;
  // Sem nenhum treino, "(≈0 por semana)" só repete o zero.
  return `${quantos} no período${mediaPorSemana == null || diasComTreino === 0 ? '' : ` (≈${numeroParaTela(mediaPorSemana, 1)} por semana)`}`;
}
