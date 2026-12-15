import { seletorDoCampo } from './irAoCampoDaMobilidade';

jest.mock('../treino/ContadoresDoTreino', () => ({ ESPERA_DA_SELECAO: 0 }));
jest.mock('../plano/TelaDoEditor', () => ({ mostrarAbaixoDaBarra: jest.fn() }));

/** O campo de cada regra da validação (11/12): o nome acessível que o editor dá a ele; sem campo, só a seção. */
describe('seletorDoCampo', () => {
  it('campos do item pelo nome acessível, com o número do item na seção', () => {
    expect(seletorDoCampo('secoes[1].itens[0].nome')).toEqual({ secao: 1, seletor: '[aria-label="Nome do item 1"]' });
    expect(seletorDoCampo('secoes[0].itens[2].prescricao')).toEqual({ secao: 0, seletor: '[aria-label="Prescrição do item 3"]' });
    expect(seletorDoCampo('secoes[0].itens[0].videoUrl')).toEqual({ secao: 0, seletor: '[aria-label="Vídeo do item 1 (link do YouTube, opcional)"]' });
    expect(seletorDoCampo('secoes[0].itens[0].observacao')).toEqual({ secao: 0, seletor: '[aria-label="Observação do item 1 (opcional)"]' });
  });

  it('a seção: o título; sem item, o "Novo item" dela', () => {
    expect(seletorDoCampo('secoes[2].titulo')).toEqual({ secao: 2, seletor: '[aria-label="Título da seção 3"]' });
    expect(seletorDoCampo('secoes[0].itens')).toEqual({ secao: 0, seletor: '[data-testid="novo-item"] [role="button"], [data-testid="novo-item"] button' });
  });

  it('o que não é campo da tela (identificador) só rola; fora das seções (período), nada', () => {
    expect(seletorDoCampo('secoes[0].itens[1].uid')).toEqual({ secao: 0, seletor: null });
    expect(seletorDoCampo('secoes[0].uid')).toEqual({ secao: 0, seletor: null });
    expect(seletorDoCampo('fim')).toBeNull();
  });
});
