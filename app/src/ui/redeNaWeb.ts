/**
 * Na web o NetInfo escuta só `navigator.connection`, que nem sempre avisa que a rede voltou: o app ficava "sem conexão"
 * com internet. O `online` da janela avisa, e aqui é repassado para onde o NetInfo escuta. A queda fica como estava.
 */
export function repassarRedeAoNetInfo(janela: Window & typeof globalThis): void {
  const conexao = (janela.navigator as Navigator & { connection?: EventTarget }).connection;
  if (!conexao) return; // sem `connection`, o NetInfo já escuta a janela
  janela.addEventListener('online', () => conexao.dispatchEvent(new janela.Event('change')));
}
