/**
 * Marca na raiz da página (`data-ponteiro`) que a última ação foi do mouse ou do dedo. O navegador trata como teclado o foco
 * que a tela põe por script (a `Folha` ao abrir foca o primeiro controle), e o anel aparecia em volta de um botão que ninguém
 * tocou. Com a marca, o `global.css` não desenha o anel; a primeira tecla a tira, e o anel volta onde o foco está.
 */
export function acompanharPonteiro(documento: Document): () => void {
  const raiz = documento.documentElement;
  const ponteiro = () => raiz.setAttribute('data-ponteiro', '');
  const tecla = (e: KeyboardEvent) => {
    // Segurar Ctrl, Shift, Alt ou a tecla do sistema sozinha não é andar pelo teclado.
    if (!['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) raiz.removeAttribute('data-ponteiro');
  };
  // Na captura: vale mesmo quando a peça segura o evento.
  documento.addEventListener('pointerdown', ponteiro, true);
  documento.addEventListener('keydown', tecla, true);
  return () => {
    documento.removeEventListener('pointerdown', ponteiro, true);
    documento.removeEventListener('keydown', tecla, true);
    raiz.removeAttribute('data-ponteiro');
  };
}
