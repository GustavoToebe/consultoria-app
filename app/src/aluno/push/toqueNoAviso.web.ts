/** Na web não há push: nada a ouvir. */
export async function ouvirToqueNoAviso(_navegar: (destino: string) => void): Promise<() => void> {
  return () => undefined;
}
