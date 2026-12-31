import { repassarRedeAoNetInfo } from './redeNaWeb';

test('a volta da rede avisada pela janela chega a quem escuta a conexão', () => {
  const conexao = new EventTarget();
  const janela = Object.assign(new EventTarget(), { navigator: { connection: conexao }, Event }) as unknown as Window & typeof globalThis;
  let avisos = 0;
  conexao.addEventListener('change', () => { avisos += 1; });
  repassarRedeAoNetInfo(janela);
  janela.dispatchEvent(new Event('online'));
  janela.dispatchEvent(new Event('offline'));
  expect(avisos).toBe(2);
});
