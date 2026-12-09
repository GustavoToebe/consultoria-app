import {
  alternarMarcado, LIMITE_DA_SELECAO, marcarTodos, mensagemDaConfirmacao, noLimite, paginaDepoisDeTirar, rotuloDoSelecionarTodos,
  rotuloDoTirar, textoDaBarra, textoDoSucesso, tituloDaConfirmacao, tudoMarcado,
} from './selecaoDaBiblioteca';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `id-${i + 1}`);

describe('selecaoDaBiblioteca', () => {
  it('o limite é o da API: 200 por chamada', () => {
    expect(LIMITE_DA_SELECAO).toBe(200);
  });

  it('alternar marca e desmarca, e não passa do limite', () => {
    const um = alternarMarcado(new Set(), 'a');
    expect([...um]).toEqual(['a']);
    expect([...alternarMarcado(um, 'a')]).toEqual([]);
    const cheio = new Set(ids(200));
    expect(alternarMarcado(cheio, 'outro')).toBe(cheio);
    // No limite, desmarcar continua valendo.
    expect(alternarMarcado(cheio, 'id-1').size).toBe(199);
  });

  it('marcar todos segue a ordem da tela, sem repetir, e para nos 200 primeiros', () => {
    expect([...marcarTodos(['b', 'a', 'b'])]).toEqual(['b', 'a']);
    const muitos = marcarTodos(ids(205));
    expect(muitos.size).toBe(200);
    expect(muitos.has('id-200')).toBe(true);
    expect(muitos.has('id-201')).toBe(false);
  });

  it('tudo marcado compara com o total do filtro ou com o limite', () => {
    expect(tudoMarcado(0, 0)).toBe(false);
    expect(tudoMarcado(3, 3)).toBe(true);
    expect(tudoMarcado(2, 3)).toBe(false);
    expect(tudoMarcado(200, 350)).toBe(true);
    expect(tudoMarcado(199, 350)).toBe(false);
  });

  it('texto da barra: nada, singular, plural e o limite', () => {
    expect(textoDaBarra(0)).toBe('Nenhum item marcado.');
    expect(textoDaBarra(1)).toBe('1 item marcado');
    expect(textoDaBarra(3)).toBe('3 itens marcados');
    expect(noLimite(199)).toBe(false);
    expect(textoDaBarra(200)).toBe('200 itens marcados. Limite de 200 por vez.');
  });

  it('rótulos dos botões levam a contagem', () => {
    expect(rotuloDoSelecionarTodos(42)).toBe('Selecionar todos (42)');
    expect(rotuloDoTirar(3)).toBe('Tirar da biblioteca (3)');
  });

  it('título da confirmação no singular e no plural', () => {
    expect(tituloDaConfirmacao(1)).toBe('Tirar 1 item da biblioteca?');
    expect(tituloDaConfirmacao(3)).toBe('Tirar 3 itens da biblioteca?');
  });

  it('mensagem da confirmação por aba: Exercícios e Alimentos voltam ao catálogo; Outros não tem catálogo', () => {
    expect(mensagemDaConfirmacao('exercicios', 3)).toBe(
      'Os planos que já usam estes itens continuam com eles. Eles deixam de aparecer para novos planos e voltam a ficar disponíveis em Copiar do catálogo pronto.');
    expect(mensagemDaConfirmacao('exercicios', 1)).toBe(
      'Os planos que já usam este item continuam com ele. Ele deixa de aparecer para novos planos e volta a ficar disponível em Copiar do catálogo pronto.');
    expect(mensagemDaConfirmacao('alimentos', 2)).toBe(
      'As dietas que já usam estes alimentos continuam com os valores gravados. Eles deixam de aparecer para novas dietas e voltam a ficar disponíveis em Copiar do catálogo pronto.');
    expect(mensagemDaConfirmacao('alimentos', 1)).toMatch(/^As dietas que já usam este alimento continuam .* volta a ficar disponível em Copiar do catálogo pronto\.$/);
    expect(mensagemDaConfirmacao('outros', 2)).toBe(
      'As dietas que já usam estes itens continuam com o que foi gravado nelas. Eles deixam de aparecer na biblioteca.');
    expect(mensagemDaConfirmacao('outros', 1)).toBe(
      'As dietas que já usam este item continuam com o que foi gravado nelas. Ele deixa de aparecer na biblioteca.');
    expect(mensagemDaConfirmacao('outros', 5)).not.toMatch(/catálogo/);
  });

  it('aviso de sucesso com a contagem', () => {
    expect(textoDoSucesso(1)).toBe('1 item saiu da biblioteca.');
    expect(textoDoSucesso(3)).toBe('3 itens saíram da biblioteca.');
  });

  it('página depois de tirar: fica se ainda existe, senão vai à última que sobrou', () => {
    expect(paginaDepoisDeTirar(0, 10, 3, 30)).toBe(0);
    expect(paginaDepoisDeTirar(1, 65, 3, 30)).toBe(1);
    // Tirou o único da última página: volta uma.
    expect(paginaDepoisDeTirar(2, 61, 1, 30)).toBe(1);
    // Um lote esvaziou várias páginas.
    expect(paginaDepoisDeTirar(4, 150, 120, 30)).toBe(0);
    // Tirou tudo: página 0.
    expect(paginaDepoisDeTirar(2, 65, 65, 30)).toBe(0);
  });
});
