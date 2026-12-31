/**
 * Na web o NetInfo escuta só `navigator.connection`, que nem sempre avisa que a rede voltou: o app ficava "sem conexão"
 * com internet. Os eventos `online` e `offline` da janela avisam, e aqui são repassados para onde o NetInfo escuta.
 */
export function repassarRedeAoNetInfo(janela: Window & typeof globalThis): void {
  const conexao = (janela.navigator as Navigator & { connection?: EventTarget }).connection;
  if (!conexao) return; // sem `connection`, o NetInfo já escuta a janela
  const repassar = () => conexao.dispatchEvent(new janela.Event('change'));
  janela.addEventListener('online', repassar);
  janela.addEventListener('offline', repassar);
}
