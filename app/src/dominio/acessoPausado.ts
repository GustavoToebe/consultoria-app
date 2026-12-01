import { ErroApi } from '@plataforma/web';

import { centavosParaTela } from './formatos';

/** Código que a API devolve (403) em qualquer rota do aluno fora da whitelist quando o acesso está pausado por atraso. */
export const CODIGO_ACESSO_PAUSADO = 'ACESSO_PAUSADO_POR_ATRASO';

/**
 * O erro é o "acesso do aluno pausado por atraso" (403 `ACESSO_PAUSADO_POR_ATRASO`)?
 * O cliente avisa a sessão, que marca `acessoPausado: true` no perfil sem deslogar o aluno, levando-o à tela de regularização.
 */
export function ehAcessoPausado(erro: unknown): boolean {
  return erro instanceof ErroApi && erro.status === 403 && erro.codigo === CODIGO_ACESSO_PAUSADO;
}

/**
 * Ordena cobranças em aberto na tela de acesso pausado: as vencidas aparecem primeiro, e dentro de cada grupo pelo
 * vencimento mais antigo primeiro.
 */
export function ordenarCobrancasParaRegularizacao<T extends { vencida: boolean; vencimento: string }>(cobrancas: readonly T[]): T[] {
  return [...cobrancas].sort((a, b) => {
    if (a.vencida !== b.vencida) return a.vencida ? -1 : 1;
    return a.vencimento.localeCompare(b.vencimento);
  });
}

/**
 * Aviso prévio da pausa automática (`avisoDePausa` do `GET /aluno/financeiro`, 3 dias antes): o mesmo texto no item de "Suas
 * pendências" e no topo do "Meu plano". Só informa (regra das lojas: nada de "pague", link nem "fale com o treinador"), então
 * vale igual no celular com a chave de pagamento desligada. `diasRestantes` 0 (ou menos, se a rotina ainda não rodou) = "hoje".
 */
export function textoDoAvisoDePausa(aviso: { diasRestantes: number; valorCentavos: number }): string {
  const quando = aviso.diasRestantes <= 0 ? 'hoje' : `em ${aviso.diasRestantes} ${aviso.diasRestantes === 1 ? 'dia' : 'dias'}`;
  return `Seu acesso será pausado ${quando} se a mensalidade de ${centavosParaTela(aviso.valorCentavos)} não for paga`;
}
