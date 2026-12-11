import { blocosDoMarkdown, pedacosDaLinha } from './markdown';

describe('markdown do corpo', () => {
  it('separa parágrafos, títulos e listas', () => {
    const blocos = blocosDoMarkdown('## Como usar\nPrimeira linha\nsegunda linha\n\n- um\n* dois\n\nFim.');
    expect(blocos.map((b) => b.tipo)).toEqual(['titulo', 'paragrafo', 'lista', 'paragrafo']);
    const paragrafo = blocos[1];
    expect(paragrafo.tipo === 'paragrafo' && paragrafo.linhas.length).toBe(2);
    const lista = blocos[2];
    expect(lista.tipo === 'lista' && lista.itens.map((i) => i.map((p) => p.texto).join(''))).toEqual(['um', 'dois']);
  });

  it('link só para rota interna ou https; outro destino vira texto', () => {
    expect(pedacosDaLinha('Veja [a agenda](/treinador/agenda) e [o site](https://exemplo.test).')).toEqual([
      { texto: 'Veja ', negrito: false, sublinhado: false },
      { texto: 'a agenda', link: '/treinador/agenda', interno: true, negrito: false, sublinhado: false },
      { texto: ' e ', negrito: false, sublinhado: false },
      { texto: 'o site', link: 'https://exemplo.test', interno: false, negrito: false, sublinhado: false },
      { texto: '.', negrito: false, sublinhado: false },
    ]);
    for (const perigoso of ['javascript:alert(1)', 'http://inseguro.test', '//outro.test', 'data:text/html,x']) {
      expect(pedacosDaLinha(`[clique](${perigoso})`).some((p) => p.link)).toBe(false);
    }
  });

  it('negrito vem do formato simples do app', () => {
    expect(pedacosDaLinha('um **forte** fim')).toEqual([
      { texto: 'um ', negrito: false, sublinhado: false },
      { texto: 'forte', negrito: true, sublinhado: false },
      { texto: ' fim', negrito: false, sublinhado: false },
    ]);
  });
});
