import { deslocamentoParaMostrar } from './RolagemComTopo';
import { folgaDoTeclado } from './tecladoDaWeb';

jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: {} }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

describe('deslocamentoParaMostrar (campo focado com o teclado aberto)', () => {
  it('campo já visível não rola', () => {
    expect(deslocamentoParaMostrar({ topo: 100, altura: 44 }, 0, 400, 16)).toBeNull();
  });

  it('campo coberto pelo teclado rola até caber embaixo, com folga', () => {
    expect(deslocamentoParaMostrar({ topo: 500, altura: 44 }, 0, 400, 16)).toBe(160);
  });

  it('campo acima da janela volta para o topo com folga', () => {
    expect(deslocamentoParaMostrar({ topo: 300, altura: 44 }, 600, 400, 16)).toBe(284);
  });

  it('campo mais alto que a janela mostra o topo, não o fim', () => {
    expect(deslocamentoParaMostrar({ topo: 200, altura: 600 }, 0, 400, 16)).toBe(184);
  });

  it('janela sem medida não rola', () => {
    expect(deslocamentoParaMostrar({ topo: 500, altura: 44 }, 0, 0, 16)).toBeNull();
  });
});

describe('folgaDoTeclado (teclado virtual na web do celular)', () => {
  const base = { alturaDaJanela: 844, alturaVisivel: 844, topoVisivel: 0, escala: 1, campoFocado: true };
  it('teclado fechado ou só a barra do navegador: zero', () => {
    expect(folgaDoTeclado(base)).toBe(0);
    expect(folgaDoTeclado({ ...base, alturaVisivel: 790 })).toBe(0);
  });
  it('teclado aberto: o que ele cobre do pé da janela, descontada a área visível que rolou', () => {
    expect(folgaDoTeclado({ ...base, alturaVisivel: 500 })).toBe(344);
    expect(folgaDoTeclado({ ...base, alturaVisivel: 500, topoVisivel: 100 })).toBe(244);
  });
  it('sem campo focado ou com zoom de pinça: zero (a folha não pula)', () => {
    expect(folgaDoTeclado({ ...base, alturaVisivel: 500, campoFocado: false })).toBe(0);
    expect(folgaDoTeclado({ ...base, alturaVisivel: 422, escala: 2 })).toBe(0);
  });
});
