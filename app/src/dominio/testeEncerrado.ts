import { ErroApi } from '@plataforma/web';

import type { Papel } from '../api/tipos';

/** Código do 403 de consultoria bloqueada (login, renovação, aceite de convite e, no teste encerrado, rota fora da lista). */
export const CODIGO_ACESSO_BLOQUEADO = 'ACESSO_BLOQUEADO';
/** Motivo estruturado do bloqueio, em `fieldErrors[0].field` e no `bloqueio.motivo` do `GET /eu` (docs/integracao-central.md 4.1). */
export const MOTIVO_TESTE_ENCERRADO = 'TESTE_ENCERRADO';
/** Idem para a assinatura em atraso (contrato 6.7.1): o Administrador entra só para pagar. */
export const MOTIVO_ATRASO_PAGAMENTO = 'ATRASO_PAGAMENTO';

/** O `GET /eu` diz que a pessoa só entra para assinar (o Administrador com o teste encerrado). */
export function soParaAssinar(eu: { bloqueio?: { motivo: string } | null }): boolean {
  return eu.bloqueio?.motivo === MOTIVO_TESTE_ENCERRADO;
}

/**
 * O erro é o 403 `ACESSO_BLOQUEADO` do teste encerrado? Para o Administrador, vem de uma rota fora da lista (a sessão passa a
 * mostrar a tela de bloqueio); para equipe e aluno, do login ou da renovação.
 */
export function ehTesteEncerrado(erro: unknown): boolean {
  return ehBloqueioCom(erro, MOTIVO_TESTE_ENCERRADO);
}

/** O mesmo 403 quando o motivo é a assinatura em atraso. */
export function ehAtrasoDePagamento(erro: unknown): boolean {
  return ehBloqueioCom(erro, MOTIVO_ATRASO_PAGAMENTO);
}

/**
 * O 403 do teste encerrado para as telas do fim: se é aluno e, só na entrada com senha ou código, o WhatsApp público da
 * consultoria (para o "Falar com o treinador"; sem ele, o botão não aparece). `null` se o erro é outro.
 */
export function bloqueioDoTeste(erro: unknown): { aluno: boolean; whatsappDoTreinador: string | null } | null {
  if (!ehTesteEncerrado(erro)) return null;
  const campo = (nome: string) => (erro as ErroApi).campos.find((c) => c.field === nome)?.message || null;
  return { aluno: campo('PAPEL') === 'ALUNO', whatsappDoTreinador: campo('WHATSAPP_DO_TREINADOR') };
}

function ehBloqueioCom(erro: unknown, motivo: string): boolean {
  return erro instanceof ErroApi && erro.status === 403 && erro.codigo === CODIGO_ACESSO_BLOQUEADO
    && erro.campos[0]?.field === motivo;
}

/** Textos da tela do fim na entrada. A do aluno nunca fala de teste, plano ou dinheiro. */
export const TEXTOS_DO_FIM_NA_ENTRADA = {
  equipe: {
    titulo: 'O teste desta consultoria acabou',
    subtitulo: 'Para voltar a usar, fale com o administrador da consultoria.',
    itens: ['Nada foi apagado: alunos, treinos e dietas estão guardados.', 'Quando o acesso voltar, é só entrar de novo.'],
  },
  aluno: {
    titulo: 'Seu acesso está pausado',
    subtitulo: 'Para voltar a usar o app, fale com o seu treinador.',
    itens: ['O treino que o seu treinador montou está guardado.', 'Quando o acesso voltar, é só entrar de novo.'],
  },
} as const;

/** Texto pronto do "Falar com o treinador" dessa tela (sem falar de cobrança, ao contrário da pausa por atraso). */
export const MENSAGEM_DO_ALUNO_PAUSADO = 'Oi! Meu acesso ao app está pausado. Pode me ajudar?';

/** Texto de reserva quando o servidor não manda mensagem (o servidor sempre manda; isto só evita tela vazia). */
const TEXTO_PADRAO: Record<Papel, string> = {
  TREINADOR: 'O acesso desta consultoria está suspenso. Fale com o administrador da consultoria.',
  ALUNO: 'O acesso do seu treinador está suspenso. Fale com ele.',
};

/**
 * Mensagem da entrada recusada por consultoria bloqueada (qualquer 403 `ACESSO_BLOQUEADO`, do teste encerrado ou da chave
 * global), ou `null` se o erro é outro. A mensagem é a do servidor, que conhece o papel da conta (a entrada não: um aluno pode
 * usar a do treinador): a da equipe diz para falar com o administrador e a do aluno nunca fala de cobrança. Sem mensagem, o
 * texto de reserva do público da entrada.
 */
export function bloqueioDaEntrada(erro: unknown, publico: Papel): string | null {
  if (!(erro instanceof ErroApi) || erro.status !== 403 || erro.codigo !== CODIGO_ACESSO_BLOQUEADO) return null;
  const doServidor = erro.campos[0]?.message?.trim() || erro.message?.trim();
  return doServidor || TEXTO_PADRAO[publico];
}
