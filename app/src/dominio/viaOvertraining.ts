/** D8: a marca do pacote offline traz `mostrarViaOvertraining`; pacote salvo antes do campo (ou marca ausente) = mostra, o padrão da consultoria. */
export const mostrarViaOvertraining = (marca: { mostrarViaOvertraining?: boolean | null } | null | undefined): boolean =>
  marca?.mostrarViaOvertraining !== false;
