/** Na web não há push: nada a ouvir. */
export async function ouvirToqueDaSatisfacao(_navegar: (destino: string) => void): Promise<() => void> {
  return () => undefined;
}
