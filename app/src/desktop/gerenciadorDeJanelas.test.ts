import {
  _resetarEstadoLocalDeJanelasParaTeste,
  abrirEmNovaJanela,
  adquirirLockDeEdicao,
  EVENTO_ATUALIZACAO_DADOS,
  gerarIdentificadorOpaco,
  liberarLockDeEdicao,
  ouvirAtualizacaoDeDados,
  propagarAtualizacaoDeDados,
  sanitizarTituloJanela,
} from './gerenciadorDeJanelas';

describe('desktop/gerenciadorDeJanelas', () => {
  const globalObj = globalThis as Record<string, unknown>;
  const originalWindow = globalObj.window;

  beforeEach(() => {
    _resetarEstadoLocalDeJanelasParaTeste();
  });

  afterEach(() => {
    globalObj.window = originalWindow;
  });

  describe('privacidade: identificadores opacos e títulos seguros', () => {
    it('gera identificador opaco sem incluir nome do aluno ou dados sensíveis', () => {
      const labelAux = gerarIdentificadorOpaco('auxiliar', 'joao-silva-dieta-2200kcal');
      const labelLei = gerarIdentificadorOpaco('leitura', 'maria-souza-lesao-joelho');

      expect(labelAux).toMatch(/^ovt-aux-[a-z0-9]{7,}$/);
      expect(labelLei).toMatch(/^ovt-lei-[a-z0-9]{7,}$/);
      expect(labelAux).not.toContain('joao');
      expect(labelAux).not.toContain('dieta');
      expect(labelLei).not.toContain('maria');
      expect(labelLei).not.toContain('lesao');
    });

    it('sanitiza título da janela para nunca expor nomes de alunos ou observações clínicas', () => {
      expect(sanitizarTituloJanela('Treino', 'auxiliar')).toBe('Overtraining — Treino');
      expect(sanitizarTituloJanela('Dieta', 'leitura')).toBe('Overtraining — Dieta (Somente leitura)');
      expect(sanitizarTituloJanela('Ficha de João da Silva (92kg)', 'auxiliar')).toBe(
        'Overtraining — Janela auxiliar',
      );
      expect(sanitizarTituloJanela('Maria Oliveira — Protocolo', 'leitura')).toBe(
        'Overtraining — Somente leitura',
      );
    });
  });

  describe('abertura de nova janela (desktop vs fallback)', () => {
    it('retorna modo indisponivel fora do ambiente desktop sem lançar erro', async () => {
      globalObj.window = {};

      const resultado = await abrirEmNovaJanela({
        rota: '/treinador/treinos/123',
        titulo: 'Treino',
        tipo: 'auxiliar',
        recursoId: 'treino-123',
      });

      expect(resultado).toMatchObject({
        aberta: false,
        modo: 'indisponivel',
        tituloSeguro: 'Overtraining — Treino',
      });
      expect(resultado.label).toMatch(/^ovt-aux-/);
    });

    it('invoca comando abrir_janela_auxiliar no Tauri com dados sanitizados', async () => {
      const invoke = jest.fn().mockResolvedValue(undefined);
      globalObj.window = { __TAURI_INTERNALS__: { invoke } };

      const resultado = await abrirEmNovaJanela({
        rota: '/treinador/alunos/99',
        titulo: 'Ficha do Aluno Confidencial',
        tipo: 'leitura',
        recursoId: 'aluno-99',
      });

      expect(resultado.aberta).toBe(true);
      expect(resultado.modo).toBe('desktop');
      expect(resultado.tituloSeguro).toBe('Overtraining — Somente leitura');
      expect(invoke).toHaveBeenCalledWith(
        'abrir_janela_auxiliar',
        expect.objectContaining({
          label: resultado.label,
          rota: '/treinador/alunos/99',
          titulo: 'Overtraining — Somente leitura',
          tipo: 'leitura',
        }),
      );
    });
  });

  describe('lock de edição por recurso (1 janela escritora)', () => {
    it('detecta conflito quando outra janela já detém o lock e libera corretamente (fallback local)', async () => {
      globalObj.window = {};

      const primeiro = await adquirirLockDeEdicao('rascunho-treino-42', 'janela-1');
      expect(primeiro).toEqual({
        adquirido: true,
        recursoId: 'rascunho-treino-42',
        janelaDona: 'janela-1',
      });

      const conflito = await adquirirLockDeEdicao('rascunho-treino-42', 'janela-2');
      expect(conflito).toEqual({
        adquirido: false,
        recursoId: 'rascunho-treino-42',
        janelaDona: 'janela-1',
      });

      await liberarLockDeEdicao('rascunho-treino-42', 'janela-1');

      const aposLiberar = await adquirirLockDeEdicao('rascunho-treino-42', 'janela-2');
      expect(aposLiberar).toEqual({
        adquirido: true,
        recursoId: 'rascunho-treino-42',
        janelaDona: 'janela-2',
      });
    });

    it('delega aquisição e liberação de lock ao backend Tauri quando no desktop', async () => {
      const invoke = jest
        .fn()
        .mockResolvedValueOnce({ adquirido: false, janelaDona: 'ovt-aux-abc1234' })
        .mockResolvedValueOnce(undefined);
      globalObj.window = { __TAURI_INTERNALS__: { invoke } };

      const resultado = await adquirirLockDeEdicao('dieta-77');
      expect(resultado).toEqual({
        adquirido: false,
        recursoId: 'dieta-77',
        janelaDona: 'ovt-aux-abc1234',
      });
      expect(invoke).toHaveBeenNthCalledWith(
        1,
        'adquirir_lock_edicao',
        expect.objectContaining({ recursoId: expect.any(String) }),
      );

      await liberarLockDeEdicao('dieta-77');
      expect(invoke).toHaveBeenNthCalledWith(
        2,
        'liberar_lock_edicao',
        expect.objectContaining({ recursoId: expect.any(String) }),
      );
    });
  });

  describe('sincronização de eventos entre janelas', () => {
    it('propaga e escuta atualizações em fallback fora do desktop', async () => {
      globalObj.window = {};
      const recebido = jest.fn();

      const cancelar = await ouvirAtualizacaoDeDados(recebido);
      await propagarAtualizacaoDeDados('treino', 't-10');

      expect(recebido).toHaveBeenCalledWith(
        expect.objectContaining({
          escopo: 'treino',
          id: 't-10',
          atualizadoEm: expect.any(String),
        }),
      );

      cancelar();
      recebido.mockClear();
      await propagarAtualizacaoDeDados('dieta', 'd-20');
      expect(recebido).not.toHaveBeenCalled();
    });

    it('propaga e escuta atualizações via ponte Tauri no desktop', async () => {
      let callbackEvento: ((bruto: unknown) => void) | undefined;
      const invoke = jest
        .fn()
        .mockResolvedValueOnce(11) // plugin:event|listen
        .mockResolvedValueOnce(undefined) // propagar_atualizacao_dados
        .mockResolvedValueOnce(undefined); // plugin:event|unlisten

      globalObj.window = {
        __TAURI_INTERNALS__: {
          invoke,
          transformCallback: jest.fn((cb: (bruto: unknown) => void) => {
            callbackEvento = cb;
            return 3;
          }),
          unregisterCallback: jest.fn(),
        },
      };

      const recebido = jest.fn();
      const cancelar = await ouvirAtualizacaoDeDados(recebido);

      expect(invoke).toHaveBeenCalledWith(
        'plugin:event|listen',
        expect.objectContaining({ event: EVENTO_ATUALIZACAO_DADOS }),
      );

      await propagarAtualizacaoDeDados('ficha', 'aluno-1');
      expect(invoke).toHaveBeenCalledWith(
        'propagar_atualizacao_dados',
        expect.objectContaining({ escopo: 'ficha', id: 'aluno-1' }),
      );

      callbackEvento?.({
        event: EVENTO_ATUALIZACAO_DADOS,
        id: 11,
        payload: { escopo: 'ficha', id: 'aluno-1', atualizadoEm: '2026-12-23T00:00:00.000Z' },
      });
      expect(recebido).toHaveBeenCalledWith({
        escopo: 'ficha',
        id: 'aluno-1',
        atualizadoEm: '2026-12-23T00:00:00.000Z',
      });

      cancelar();
    });
  });
});
