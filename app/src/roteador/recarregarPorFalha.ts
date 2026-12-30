const CHAVE = 'treinos:recarregouPorFalha';
const INTERVALO_MS = 60_000;

/** Recarrega a página no máximo uma vez por minuto e só com internet: sem isso, uma falha de verdade viraria laço. */
export function recarregarPorFalha(
  agora = Date.now(),
  recarregar: () => void = () => window.location.reload(),
): boolean {
  if (typeof window === 'undefined' || navigator.onLine === false) return false;
  try {
    if (agora - Number(sessionStorage.getItem(CHAVE) ?? 0) < INTERVALO_MS) return false;
    sessionStorage.setItem(CHAVE, String(agora));
  } catch {
    return false; // sem onde anotar, não arrisca o laço
  }
  recarregar();
  return true;
}
