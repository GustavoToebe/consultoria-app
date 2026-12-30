import type {
  AcaoParaFazer, InscricaoDetalhe, ItemParaFazer, MotivoParaFazer, PassoDoAluno, PrimeirosPassos, RetornoInscricao,
} from '../api/inscricoesTipos';
import { comMaiuscula, dataRelativa, instanteRelativo } from './datasRelativas';
import { dataDaTela, dataParaTela, somarDias } from './formatos';
import { rotuloDoMotivo, type TipoDeSelo } from './inscricoes';

/**
 * O dia a dia de Interessados (`docs/planos/interessados-crm-v3.md`, passos 4 a 7): a fila "Para fazer agora", o que oferecer
 * depois de um contato, os primeiros passos de quem foi aceito e o "Chamar de novo em". Quem decide o motivo e a ordem é a
 * API; aqui ficam só os textos e as contas da tela. Funções puras.
 */

const ROTULO_DO_MOTIVO: Record<MotivoParaFazer, { texto: string; tipo: TipoDeSelo }> = {
  PAGOU_FALTA_APROVAR: { texto: 'Pagou, falta aprovar', tipo: 'atencao' },
  RETORNO_ATRASADO: { texto: 'Retorno atrasado', tipo: 'perigo' },
  NOVA_SEM_CONTATO: { texto: 'Nova, sem primeiro contato', tipo: 'neutro' },
  RETORNO_HOJE: { texto: 'Retorno de hoje', tipo: 'atencao' },
  CHAMAR_DE_NOVO: { texto: 'Dia de chamar de novo', tipo: 'atencao' },
  PARADA_SEM_RETORNO: { texto: 'Parada, sem retorno marcado', tipo: 'neutro' },
};
export const seloDoParaFazer = (m: MotivoParaFazer) => ROTULO_DO_MOTIVO[m];

/** O botão da linha: uma ação só, a do motivo. */
export const ACAO_PARA_FAZER: Record<AcaoParaFazer, string> = {
  APROVAR: 'Aprovar', ABRIR_WHATSAPP: 'Abrir WhatsApp', MARCAR_RETORNO: 'Marcar retorno', REABRIR_E_CHAMAR: 'Reabrir e chamar',
};

/** A frase curta debaixo do nome: o que combinou, desde quando ou por que a pessoa tinha desistido. */
export function detalheDoParaFazer(i: ItemParaFazer, hoje: string, agora = new Date()): string {
  if (i.motivo === 'CHAMAR_DE_NOVO') return `Tinha desistido: ${rotuloDoMotivo(i.motivoEncerramento)}`;
  if (i.retornoData) return `${comMaiuscula(dataRelativa(i.retornoData, hoje))}: ${i.retornoDescricao ?? 'retorno marcado'}`;
  return `Última atividade: ${instanteRelativo(i.ultimaAtividadeEm, agora)}`;
}

/** "2 tentativas sem resposta" da linha e do cartão; zero não diz nada. */
export const textoDeTentativas = (n: number): string | null => (n > 0 ? `${n} ${n === 1 ? 'tentativa' : 'tentativas'} sem resposta` : null);

/** O retorno pendente mais antigo que já venceu ou é de hoje: o contato feito agora é o dele. */
export function retornoDoContato(retornos: readonly RetornoInscricao[], hoje: string): RetornoInscricao | null {
  return retornos.filter((r) => !r.concluidoEm && r.data <= hoje).sort((a, b) => a.data.localeCompare(b.data))[0] ?? null;
}

/** Depois de "Respondeu": passar a nova para Em contato e concluir o retorno combinado. Nada muda sozinho. */
export function ofertasDaResposta(d: Pick<InscricaoDetalhe, 'situacao' | 'retornos'>, hoje: string): { emContato: boolean; retorno: RetornoInscricao | null } {
  return { emContato: d.situacao === 'NOVA', retorno: retornoDoContato(d.retornos, hoje) };
}

const FALTA: Record<PassoDoAluno, string> = {
  ENTROU_NO_APP: 'Falta entrar no app',
  ANAMNESE_RESPONDIDA: 'Falta a anamnese',
  TREINO_PUBLICADO: 'Falta publicar o treino',
  PRIMEIRO_TREINO: 'Falta o primeiro treino',
};
export const ROTULO_PASSO_PENDENTE = 'Com passo pendente';

/** O próximo passo de quem foi aceito; `null` = não se aplica (não aceita, sem permissão ou sem passo nenhum). */
export function seloDosPrimeirosPassos(p: PrimeirosPassos | null): { texto: string; tipo: TipoDeSelo } | null {
  if (!p || p.passos.length === 0) return null;
  return p.proximo ? { texto: FALTA[p.proximo], tipo: 'atencao' } : { texto: 'Tudo pronto', tipo: 'sucesso' };
}

/** Último dia do "Chamar de novo em": a retenção apaga aos 180 dias, então a data vai até a véspera. */
export const DIAS_PARA_CHAMAR_DE_NOVO = 179;

/** A data digitada em "Chamar de novo em": vazia vale (é opcional); fora de amanhã até 179 dias, o erro. */
export function chamarDeNovoDaTela(texto: string, hoje: string): { data: string | null; erro: string | null } {
  const data = dataDaTela(texto);
  if (data === null) return { data: null, erro: null };
  const [minimo, maximo] = [somarDias(hoje, 1), somarDias(hoje, DIAS_PARA_CHAMAR_DE_NOVO)];
  if (data === undefined) return { data: null, erro: 'Data inválida.' };
  if (data < minimo || data > maximo) return { data: null, erro: `Use uma data entre ${dataParaTela(minimo)} e ${dataParaTela(maximo)}.` };
  return { data, erro: null };
}

/** O motivo já escrito ao reabrir quem combinou uma data (dá para trocar). */
export const motivoDeChamarDeNovo = (data: string | null) => (data ? `Combinado chamar de novo em ${dataParaTela(data)}` : '');
