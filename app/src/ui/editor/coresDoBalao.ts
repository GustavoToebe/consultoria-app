/**
 * Cores da prévia do balão do WhatsApp (`PreviaBalaoWhatsApp`), por modo do tema. Sólidas (sem alfa), para o contraste ser
 * conferido em `ui/contrasteDasPecas.test.ts`: texto e hora ≥ 4,5:1 sobre o balão e sobre o fundo do trecho monoespaçado.
 */
// shortcut: cores do balão do WhatsApp são exceção de marca, trocar se o token de marca for criado
export const CORES_DO_BALAO = {
  claro: {
    conversa: '#EFEAE2',
    balao: '#D9FDD3',
    texto: '#111B21',
    secundario: '#54656F',
    codigo: '#C9EBC5',
  },
  escuro: {
    conversa: '#0B141A',
    balao: '#005C4B',
    texto: '#E9EDEF',
    secundario: '#D1D7DB',
    codigo: '#004236',
  },
} as const;
