import { codigoDoFragmento } from './linkDeConvite';

/**
 * Sessão de suporte da Central (contrato v1, 5.4). A Central abre `/suporte#codigo=...` com o código de uso único (token
 * opaco de 256 bits em base64url, 43 caracteres); a tela troca o código pelo token de suporte (30 min, sem renovação,
 * acesso do Administrador, cada ação auditada com o operador) e a faixa fica visível em toda tela do treinador enquanto a sessão durar.
 */
export function codigoDeSuporte(fragmento: string): string | null {
  const codigo = codigoDoFragmento(fragmento);
  return /^[A-Za-z0-9_-]{43}$/.test(codigo) ? codigo : null;
}

export function textoDaFaixaDoSuporte(operadorNome: string): string {
  return `Modo suporte — ${operadorNome.trim() || 'operador da Central'}`;
}
