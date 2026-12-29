/**
 * Os planos que o app vende pelo WhatsApp: a fonte única de nome, preço e limites (tela do fim do teste e Assinatura e
 * faturas). Na ordem do menor para o maior. O fluxo online (`EXPO_PUBLIC_CONTA_CONTRATAR_E_PAGAR_NO_APP`) usa a lista
 * da Central. Não mude preço aqui sem pedido do dono.
 */
import { WHATSAPP_DA_EQUIPE } from './cadastroDeTreinador';
import { moedaParaTela } from './formatos';

export interface PlanoDeVenda {
  codigo: 'STARTER' | 'PREMIUM' | 'PRO';
  nome: string;
  mensal: number;
  /** `null` = sem limite. */
  alunos: number | null;
  equipe: number;
}

export const PLANOS: readonly PlanoDeVenda[] = [
  { codigo: 'STARTER', nome: 'Starter', mensal: 59.9, alunos: 30, equipe: 2 },
  { codigo: 'PREMIUM', nome: 'Premium', mensal: 79.9, alunos: 50, equipe: 5 },
  { codigo: 'PRO', nome: 'Pro', mensal: 189.9, alunos: null, equipe: 10 },
];

/** O menor plano que comporta os alunos E a equipe de hoje; `null` = nenhum comporta. */
export function planoQueAtende(alunos: number, equipe: number): PlanoDeVenda | null {
  return PLANOS.find((p) => (p.alunos === null || alunos <= p.alunos) && equipe <= p.equipe) ?? null;
}

/** O selo do plano recomendado. Sem aluno não há o que dizer. */
export function fraseQueAtende(alunos: number): string | null {
  if (alunos <= 0) return null;
  return alunos === 1 ? 'Atende o seu 1 aluno' : `Atende os seus ${alunos} alunos`;
}

export function limitesDoPlanoDeVenda(p: PlanoDeVenda): string {
  const alunos = p.alunos === null ? 'Alunos sem limite' : `Até ${p.alunos} alunos`;
  return `${alunos}\n${p.equipe} ${p.equipe === 1 ? 'pessoa' : 'pessoas'} na equipe`;
}

/** A mensagem que chega no WhatsApp da equipe. Sem a data do teste, a frase dela não vai. */
export function mensagemParaContratar({ plano, consultoria, ultimoDia, terminou }: {
  plano: PlanoDeVenda | null; consultoria: string | null | undefined; ultimoDia: string | null; terminou: boolean;
}): string {
  const oQue = plano ? `o plano ${plano.nome} (${moedaParaTela(plano.mensal)} por mês)` : 'um plano';
  const nome = consultoria?.trim();
  const para = !nome ? 'a minha consultoria' : /^consultoria\b/i.test(nome) ? `a ${nome}` : `a consultoria ${nome}`;
  const teste = !ultimoDia ? '' : terminou ? ` Meu teste terminou em ${ultimoDia}.` : ` Meu teste vai até ${ultimoDia}.`;
  return `Oi! Quero assinar ${oQue} para ${para}.${teste}`;
}

export function linkParaContratar(dados: Parameters<typeof mensagemParaContratar>[0]): string {
  return `https://wa.me/${WHATSAPP_DA_EQUIPE}?text=${encodeURIComponent(mensagemParaContratar(dados))}`;
}
