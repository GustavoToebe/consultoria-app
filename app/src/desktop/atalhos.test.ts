import {
  CATALOGO_DE_ATALHOS,
  corresponderAtalho,
  ehMacOS,
  formatarAtalho,
  partesDoAtalho,
} from './atalhos';

describe('desktop/atalhos', () => {
  describe('detecção de plataforma e formatação (Windows vs macOS)', () => {
    it('identifica macOS e Windows corretamente', () => {
      expect(ehMacOS('MacIntel')).toBe(true);
      expect(ehMacOS('Win32')).toBe(false);
      expect(ehMacOS('Linux x86_64')).toBe(false);
      expect(ehMacOS('')).toBe(false);
    });

    it('formata atalhos corretamente para Windows', () => {
      expect(formatarAtalho('busca-global', false)).toBe('Ctrl+K');
      expect(formatarAtalho('salvar-rascunho', false)).toBe('Ctrl+S');
      expect(formatarAtalho('refazer', false)).toBe('Ctrl+Y');
      expect(formatarAtalho('nova-janela', false)).toBe('Ctrl+N');
      expect(formatarAtalho('nova-aba', false)).toBe('Ctrl+T');
      expect(formatarAtalho('reabrir-aba', false)).toBe('Ctrl+Shift+T');
      expect(formatarAtalho('proxima-aba', false)).toBe('Ctrl+Tab');
      expect(formatarAtalho('aba-anterior', false)).toBe('Ctrl+Shift+Tab');
      expect(formatarAtalho('tela-cheia', false)).toBe('F11');
      expect(formatarAtalho('guia-atalhos', false)).toBe('Ctrl+/');
      expect(formatarAtalho('cancelar', false)).toBe('Esc');
      expect(formatarAtalho('ir-alunos', false)).toBe('Alt+2');
      expect(formatarAtalho('confirmar-item', false)).toBe('Ctrl+Enter');
    });

    it('formata atalhos corretamente para macOS', () => {
      expect(formatarAtalho('busca-global', true)).toBe('⌘K');
      expect(formatarAtalho('salvar-rascunho', true)).toBe('⌘S');
      expect(formatarAtalho('refazer', true)).toBe('⌘⇧Z');
      expect(formatarAtalho('nova-janela', true)).toBe('⌘N');
      expect(formatarAtalho('nova-aba', true)).toBe('⌘T');
      expect(formatarAtalho('reabrir-aba', true)).toBe('⌘⇧T');
      expect(formatarAtalho('guia-atalhos', true)).toBe('⌘/');
      expect(formatarAtalho('cancelar', true)).toBe('Esc');
      expect(formatarAtalho('ir-agenda', true)).toBe('⌥3');
      expect(formatarAtalho('confirmar-item', true)).toBe('⌘↵');
    });

    it('retorna partes separadas para exibição em badges kbd', () => {
      expect(partesDoAtalho('reabrir-aba', false)).toEqual(['Ctrl', 'Shift', 'T']);
      expect(partesDoAtalho('reabrir-aba', true)).toEqual(['⌘', '⇧', 'T']);
    });
  });

  describe('matching de combinações', () => {
    it('reconhece atalhos principais no Windows', () => {
      expect(corresponderAtalho({ key: 'k', ctrlKey: true }, false)?.id).toBe('busca-global');
      expect(corresponderAtalho({ key: 's', ctrlKey: true }, false)?.id).toBe('salvar-rascunho');
      expect(corresponderAtalho({ key: 'p', ctrlKey: true }, false)?.id).toBe('imprimir-pdf');
      expect(corresponderAtalho({ key: 'w', ctrlKey: true }, false)?.id).toBe('fechar-janela');
      expect(corresponderAtalho({ key: 'z', ctrlKey: true }, false)?.id).toBe('desfazer');
      expect(corresponderAtalho({ key: 'y', ctrlKey: true }, false)?.id).toBe('refazer');
      expect(corresponderAtalho({ key: 'z', ctrlKey: true, shiftKey: true }, false)?.id).toBe('refazer');
      expect(corresponderAtalho({ key: 'b', ctrlKey: true }, false)).toBeNull();
      expect(corresponderAtalho({ key: 'n', ctrlKey: true }, false)?.id).toBe('nova-janela');
      expect(corresponderAtalho({ key: 'N', ctrlKey: true, shiftKey: true }, false)?.id).toBe('nova-janela');
      expect(corresponderAtalho({ key: 't', ctrlKey: true }, false)?.id).toBe('nova-aba');
      expect(corresponderAtalho({ key: 'T', ctrlKey: true, shiftKey: true }, false)?.id).toBe('reabrir-aba');
      expect(corresponderAtalho({ key: 'Tab', ctrlKey: true }, false)?.id).toBe('proxima-aba');
      expect(corresponderAtalho({ key: 'Tab', ctrlKey: true, shiftKey: true }, false)?.id).toBe('aba-anterior');
      expect(corresponderAtalho({ key: '1', ctrlKey: true }, false)?.id).toBe('aba-1');
      expect(corresponderAtalho({ key: '9', ctrlKey: true }, false)?.id).toBe('aba-9');
      expect(corresponderAtalho({ key: '=', ctrlKey: true }, false)?.id).toBe('zoom-mais');
      expect(corresponderAtalho({ key: '-', ctrlKey: true }, false)?.id).toBe('zoom-menos');
      expect(corresponderAtalho({ key: '0', ctrlKey: true }, false)?.id).toBe('zoom-reset');
      expect(corresponderAtalho({ key: 'F11' }, false)?.id).toBe('tela-cheia');
      expect(corresponderAtalho({ key: '/', ctrlKey: true }, false)?.id).toBe('guia-atalhos');
      expect(corresponderAtalho({ key: 'F1' }, false)?.id).toBe('guia-atalhos');
      expect(corresponderAtalho({ key: 'Escape' }, false)?.id).toBe('cancelar');
      expect(corresponderAtalho({ key: 'Enter', ctrlKey: true }, false)?.id).toBe('confirmar-item');
    });

    it('reconhece atalhos principais no macOS (Cmd/Meta) e ignora Ctrl solto', () => {
      expect(corresponderAtalho({ key: 'k', metaKey: true }, true)?.id).toBe('busca-global');
      expect(corresponderAtalho({ key: 'k', ctrlKey: true }, true)).toBeNull();
      expect(corresponderAtalho({ key: 'z', metaKey: true, shiftKey: true }, true)?.id).toBe('refazer');
      expect(corresponderAtalho({ key: 'n', metaKey: true, shiftKey: true }, true)?.id).toBe('nova-janela');
    });

    it('reconhece navegação rápida Alt+1..5', () => {
      expect(corresponderAtalho({ key: '1', altKey: true }, false)?.id).toBe('ir-inicio');
      expect(corresponderAtalho({ key: '2', altKey: true }, false)?.id).toBe('ir-alunos');
      expect(corresponderAtalho({ key: '3', altKey: true }, false)?.id).toBe('ir-agenda');
      expect(corresponderAtalho({ key: '4', altKey: true }, false)?.id).toBe('ir-biblioteca');
      expect(corresponderAtalho({ key: '5', altKey: true }, false)?.id).toBe('ir-financeiro');
    });

    it('cobre todas as 4 categorias no catálogo', () => {
      const categorias = new Set(CATALOGO_DE_ATALHOS.map((item) => item.categoria));
      expect(categorias).toEqual(new Set(['geral', 'navegacao', 'editores', 'janelas']));
    });
  });

  describe('bloqueio e liberação em campos editáveis', () => {
    const inputTexto = { tagName: 'INPUT', type: 'text' };
    const textarea = { tagName: 'TEXTAREA' };
    const contentEditable = { tagName: 'DIV', isContentEditable: true };
    const checkbox = { tagName: 'INPUT', type: 'checkbox' };

    it('permite Ctrl+S, Ctrl+K, Esc e Ctrl+Enter mesmo dentro de campos de texto', () => {
      expect(corresponderAtalho({ key: 's', ctrlKey: true, alvo: inputTexto }, false)?.id).toBe(
        'salvar-rascunho',
      );
      expect(corresponderAtalho({ key: 'k', ctrlKey: true, alvo: textarea }, false)?.id).toBe(
        'busca-global',
      );
      expect(corresponderAtalho({ key: 'Escape', alvo: contentEditable }, false)?.id).toBe(
        'cancelar',
      );
      expect(corresponderAtalho({ key: 'Enter', ctrlKey: true, alvo: textarea }, false)?.id).toBe(
        'confirmar-item',
      );
    });

    it('não intercepta Ctrl+Z, Ctrl+Y, Ctrl+B nem Alt+1 em campos de texto (preserva edição nativa)', () => {
      expect(corresponderAtalho({ key: 'z', ctrlKey: true, alvo: inputTexto }, false)).toBeNull();
      expect(corresponderAtalho({ key: 'y', ctrlKey: true, alvo: textarea }, false)).toBeNull();
      expect(corresponderAtalho({ key: 'b', ctrlKey: true, alvo: contentEditable }, false)).toBeNull();
      expect(corresponderAtalho({ key: '1', altKey: true, alvo: inputTexto }, false)).toBeNull();
    });

    it('permite Ctrl+Z quando foco está em input sem texto (checkbox)', () => {
      expect(corresponderAtalho({ key: 'z', ctrlKey: true, alvo: checkbox }, false)?.id).toBe(
        'desfazer',
      );
    });
  });
});
