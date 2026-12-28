import { ErroPonteDesktop } from '../plataforma/ponteDesktop';
import {
  bytesParaBase64,
  cancelarOperacaoArquivoDesktop,
  lerArquivoEmBlocosDesktop,
  mostrarNaPastaDesktop,
  otimizarImagemDesktop,
  salvarArquivoComoDesktop,
  sanitizarNomeArquivoExportacao,
  selecionarArquivosDesktop,
} from './arquivosDesktop';

describe('desktop/arquivosDesktop', () => {
  const globalObj = globalThis as Record<string, unknown>;
  const originalWindow = globalObj.window;

  afterEach(() => {
    globalObj.window = originalWindow;
  });

  describe('sanitizarNomeArquivoExportacao', () => {
    const dataFixa = new Date('2026-12-23T15:30:00Z');

    it('gera nome limpo no padrão overtraining-<tipo>-YYYY-MM-DD.<ext>', () => {
      expect(sanitizarNomeArquivoExportacao('treino', 'pdf', dataFixa)).toBe(
        'overtraining-treino-2026-12-23.pdf',
      );
      expect(sanitizarNomeArquivoExportacao('Dieta', '.PDF', dataFixa)).toBe(
        'overtraining-dieta-2026-12-23.pdf',
      );
      expect(sanitizarNomeArquivoExportacao('overtraining-contrato.pdf', 'pdf', dataFixa)).toBe(
        'overtraining-contrato-2026-12-23.pdf',
      );
      expect(sanitizarNomeArquivoExportacao('Avaliação', 'pdf', dataFixa)).toBe(
        'overtraining-avaliacao-2026-12-23.pdf',
      );
    });

    it('descarta nomes pessoais, travessia de caminho e nomes reservados do Windows', () => {
      const casos = [
        'João da Silva (92kg)',
        'Maria Oliveira — Dieta',
        'CON',
        'NUL',
        'COM1',
        'LPT9',
        '../../etc/passwd',
        'a:b*c?d<e>f|g',
        '   ',
      ];

      for (const entrada of casos) {
        const resultado = sanitizarNomeArquivoExportacao(entrada, 'pdf', dataFixa);
        expect(resultado).toBe('overtraining-documento-2026-12-23.pdf');
        expect(resultado).not.toMatch(/[<>:"/\\|?*]/);
      }
    });

    it('sanitiza extensões inválidas ou vazias', () => {
      expect(sanitizarNomeArquivoExportacao('cartao', '..\\PNG', dataFixa)).toBe(
        'overtraining-cartao-2026-12-23.png',
      );
      expect(sanitizarNomeArquivoExportacao('treino', '   ', dataFixa)).toBe(
        'overtraining-treino-2026-12-23.bin',
      );
    });
  });

  describe('codificação de bytes em base64', () => {
    it('preserva bytes arbitrários sem corrupção', () => {
      const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]); // %PDF-1.7
      expect(bytesParaBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
    });
  });

  describe('fallback fora do ambiente desktop', () => {
    beforeEach(() => {
      globalObj.window = {};
    });

    it('retorna fallbacks seguros sem lançar erro para seleção, salvamento, pasta, cancelamento e imagem', async () => {
      await expect(
        selecionarArquivosDesktop({ multiplos: true, filtros: [{ nome: 'PDF', extensoes: ['pdf'] }] }),
      ).resolves.toEqual({ cancelado: true, arquivos: [] });

      await expect(
        salvarArquivoComoDesktop({
          nomePadrao: 'overtraining-contrato.pdf',
          extensao: 'pdf',
          conteudoBase64: 'JVBERi0xLjc=',
        }),
      ).resolves.toEqual({ salvo: false, cancelado: false });

      await expect(mostrarNaPastaDesktop('caminho-opaco-1')).resolves.toBe(false);
      await expect(cancelarOperacaoArquivoDesktop('op-1')).resolves.toBe(false);
      await expect(otimizarImagemDesktop('AAAA', 1200)).resolves.toEqual({
        conteudoBase64: 'AAAA',
      });
    });

    it('rejeita leitura em blocos fora do desktop com ErroPonteDesktop', async () => {
      await expect(lerArquivoEmBlocosDesktop('arq-1')).rejects.toBeInstanceOf(ErroPonteDesktop);
    });
  });

  describe('invocação dos comandos Rust no ambiente desktop', () => {
    it('invoca todos os comandos D5 com argumentos normalizados e nome sanitizado', async () => {
      const invoke = jest
        .fn()
        .mockResolvedValueOnce({
          cancelado: false,
          arquivos: [{ arquivoId: 'arq-1', nome: 'planilha.xlsx', tamanhoBytes: 1024 }],
        })
        .mockResolvedValueOnce({ salvo: true, caminhoId: 'salvo-1' })
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({
          dadosBase64: 'QUJD',
          bytesLidos: 3,
          fimDoArquivo: true,
          proximoDeslocamento: 3,
          operacaoId: 'op-9',
        })
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ conteudoBase64: 'OTIMIZADO', largura: 1080, altura: 1080 });

      globalObj.window = { __TAURI_INTERNALS__: { invoke } };

      const sel = await selecionarArquivosDesktop({
        multiplos: true,
        filtros: [{ nome: 'Planilhas', extensoes: ['xlsx', 'csv'] }],
      });
      expect(sel.cancelado).toBe(false);
      expect(invoke).toHaveBeenNthCalledWith(1, 'arquivos_selecionar', {
        multiplos: true,
        filtros: [{ nome: 'Planilhas', extensoes: ['xlsx', 'csv'] }],
      });

      const salvo = await salvarArquivoComoDesktop({
        nomePadrao: 'João Silva - contrato.pdf',
        extensao: '.PDF',
        conteudoBase64: 'JVBERi0xLjc=',
      });
      expect(salvo).toEqual({ salvo: true, caminhoId: 'salvo-1' });
      expect(invoke).toHaveBeenNthCalledWith(2, 'arquivos_salvar_como', {
        nomePadrao: 'overtraining-documento.pdf',
        extensao: 'pdf',
        conteudoBase64: 'JVBERi0xLjc=',
      });

      await expect(mostrarNaPastaDesktop('  salvo-1  ')).resolves.toBe(true);
      expect(invoke).toHaveBeenNthCalledWith(3, 'arquivos_mostrar_na_pasta', {
        caminhoId: 'salvo-1',
      });

      const bloco = await lerArquivoEmBlocosDesktop('arq-1', {
        deslocamento: 0,
        tamanhoBloco: 65536,
        operacaoId: 'op-9',
      });
      expect(bloco.fimDoArquivo).toBe(true);
      expect(invoke).toHaveBeenNthCalledWith(4, 'arquivos_ler_bloco', {
        arquivoId: 'arq-1',
        deslocamento: 0,
        tamanhoBloco: 65536,
        operacaoId: 'op-9',
      });

      await expect(cancelarOperacaoArquivoDesktop('op-9')).resolves.toBe(true);
      expect(invoke).toHaveBeenNthCalledWith(5, 'arquivos_cancelar', {
        operacaoId: 'op-9',
      });

      const img = await otimizarImagemDesktop('ORIG', 1080);
      expect(img).toEqual({ conteudoBase64: 'OTIMIZADO', largura: 1080, altura: 1080 });
      expect(invoke).toHaveBeenNthCalledWith(6, 'arquivos_otimizar_imagem', {
        conteudoBase64: 'ORIG',
        larguraMaxima: 1080,
      });
    });
  });
});
