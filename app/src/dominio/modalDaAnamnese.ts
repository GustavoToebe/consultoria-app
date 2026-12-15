import type { AnamneseDetalhe, ConteudoQuestionario } from '../api/tipos';
import { haQuantoTempo } from './anamnese';
import { aceitaObrigatoria } from './editorQuestionario';
import { dataHoraParaTela, hojeIso, SEM_DADO } from './formatos';
import { itensDoIndice, secaoDaChave } from './indiceDoQuestionario';

/**
 * Regras do modal da anamnese na ficha (pedido do Gustavo, 15/12; `docs/planos/anamnese-cartao-e-modal-15-12.md`): a linha
 * de quem enviou, "Como o aluno responde", "O que foi enviado" (da versão enviada, que não muda) e a linha do tempo. Só
 * apresentação; a decisão é sempre da API.
 */

/** "Como o aluno responde" (lista com ícones): só o que o app faz hoje. O link não tem prazo: vale enquanto a anamnese aguarda. */
export const COMO_O_ALUNO_RESPONDE = [
  'No início do app, quando entrar',
  'Ou pelo link, sem precisar entrar',
  'Copiar ou enviar gera um link novo, e o anterior deixa de valer',
] as const;

/** Linha suave sob o título do modal: "Enviada em 05/12/2026 às 16:55 por Gustavo Toebe · há 10 dias". */
export function linhaDoEnvioNoModal(a: Pick<AnamneseDetalhe, 'atribuidaEm' | 'atribuidaPorNome'>, hoje: string = hojeIso()): string {
  const [data, hora] = dataHoraParaTela(a.atribuidaEm).split(' ');
  const dia = a.atribuidaEm ? a.atribuidaEm.slice(0, 10) : null;
  const quem = a.atribuidaPorNome?.trim() ? ` por ${a.atribuidaPorNome.trim()}` : '';
  return `Enviada em ${data}${hora ? ` às ${hora}` : ''}${quem}${dia ? ` · ${haQuantoTempo(dia, hoje)}` : ''}`;
}

const quantas = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * "O que foi enviado": as seções da versão enviada (a que não muda depois), cada uma com a contagem do índice do editor
 * ("6 perguntas · 2 obrigatórias") e os rótulos das perguntas, e o total numa linha.
 */
export function resumoDoQueFoiEnviado(modelo: ConteudoQuestionario): { total: string; secoes: { titulo: string; meta: string; perguntas: string[] }[] } {
  const itens = itensDoIndice(modelo).filter((x) => secaoDaChave(x.chave) !== null);
  const secoes = itens.map((x) => {
    const s = modelo.secoes[secaoDaChave(x.chave) as number];
    return { titulo: x.titulo, meta: x.meta, perguntas: s.perguntas.map((p) => p.rotulo.trim()).filter(Boolean) };
  });
  const perguntas = modelo.secoes.reduce((soma, s) => soma + s.perguntas.length, 0);
  const obrigatorias = modelo.secoes.reduce((soma, s) => soma + s.perguntas.filter((p) => aceitaObrigatoria(p.tipo) && p.obrigatoria).length, 0);
  const total = [quantas(secoes.length, 'seção', 'seções'), quantas(perguntas, 'pergunta', 'perguntas'), obrigatorias ? quantas(obrigatorias, 'obrigatória', 'obrigatórias') : null]
    .filter(Boolean).join(' · ');
  return { total, secoes };
}

/** Um marco da linha do tempo do modal: feito (com quando e quem) ou o próximo que ainda falta. */
export interface MarcoDaAnamnese { chave: 'enviada' | 'respondida' | 'revisada' | 'dispensada'; titulo: string; texto: string; feito: boolean }

/** Enviada → Respondida (→ Revisada) ou → Dispensada, com os eventos que existem; "aberta pelo aluno" não é registrada. */
export function marcosDaAnamnese(a: Pick<AnamneseDetalhe, 'situacao' | 'atribuidaEm' | 'atribuidaPorNome' | 'enviadaEm' | 'revisadaEm' | 'revisadaPorNome' | 'dispensadaEm' | 'dispensadaPorNome' | 'dispensaMotivo'>): MarcoDaAnamnese[] {
  const por = (nome: string | null) => (nome?.trim() ? ` por ${nome.trim()}` : '');
  const marcos: MarcoDaAnamnese[] = [{ chave: 'enviada', titulo: 'Enviada', texto: `${dataHoraParaTela(a.atribuidaEm)}${por(a.atribuidaPorNome)}`, feito: true }];
  if (a.enviadaEm) marcos.push({ chave: 'respondida', titulo: 'Respondida', texto: `Respondida pelo aluno em ${dataHoraParaTela(a.enviadaEm)}`, feito: true });
  if (a.situacao === 'DISPENSADA') {
    marcos.push({ chave: 'dispensada', titulo: 'Dispensada', texto: `${dataHoraParaTela(a.dispensadaEm)}${por(a.dispensadaPorNome)}. Motivo: ${a.dispensaMotivo?.trim() || SEM_DADO}`, feito: true });
  } else if (!a.enviadaEm) {
    marcos.push({ chave: 'respondida', titulo: 'Respondida', texto: 'Aguardando o aluno', feito: false });
  } else if (a.revisadaEm) {
    marcos.push({ chave: 'revisada', titulo: 'Revisada', texto: `${dataHoraParaTela(a.revisadaEm)}${por(a.revisadaPorNome)}`, feito: true });
  } else {
    marcos.push({ chave: 'revisada', titulo: 'Revisada', texto: 'Falta você revisar', feito: false });
  }
  return marcos;
}
