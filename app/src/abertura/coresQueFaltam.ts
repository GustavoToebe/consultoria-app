/**
 * Cores das prévias que ainda não estão em `medidas.ts` (o coordenador as move para lá e apaga este arquivo).
 * shortcut: cores fora de `medidas.ts`, trocar quando `COR`/`BLOCO` ganharem estes valores.
 */
export const COR_QUE_FALTA = {
  /** Bloco cinza do fundo: fundo e borda. */
  blocoCinza: 'rgba(255,255,255,0.035)',
  blocoCinzaBorda: 'rgba(255,255,255,0.07)',
  /** Bloco vermelho do fundo: fundo e borda. */
  blocoVermelho: 'rgba(225,29,42,0.12)',
  blocoVermelhoBorda: 'rgba(225,29,42,0.35)',
  /** Luz do Brilho (`stop-color` branco, opacidades 0 → .6 → 0) e o hover do botão "Tentar de novo". */
  branco: '#FFFFFF',
  /** Colares da barra das Anilhas. */
  colar: '#5A5A5A',
} as const;
