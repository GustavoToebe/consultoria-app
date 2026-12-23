import type { DominioDeEmail } from '../api/tipos';
import { estadoDoDominio, TEXTOS_DO_ESTADO, validarDominioDeEmail } from './dominioDeEmail';

const dominio = (m: Partial<DominioDeEmail>): DominioDeEmail => ({
  configurado: true, dominio: 'suamarca.com.br', endereco: 'contato', situacao: 'PENDENTE', verificacaoPedidaEm: null,
  registros: [], versao: 0, ...m,
});

describe('domínio de e-mail próprio', () => {
  it('aceita domínio e endereço com maiúsculas, espaços e ponto final, como a API', () => {
    expect(validarDominioDeEmail(' Envio.SuaMarca.com.br. ', ' Contato ')).toEqual({});
  });

  it('recusa endereço de site, e-mail, IP e a parte antes do @ com o que não pode', () => {
    for (const ruim of ['', 'suamarca', 'http://suamarca.com', 'a@suamarca.com', '127.0.0.1', 'a..com']) {
      expect(validarDominioDeEmail(ruim, 'contato').dominio).toBeTruthy();
    }
    for (const ruim of ['', 'a@b', 'a b', 'a..b', '.a', 'joão']) {
      expect(validarDominioDeEmail('suamarca.com', ruim).endereco).toBeTruthy();
    }
  });

  it('diz o estado: sem domínio, aguardando o DNS, verificando, verificado e falhou', () => {
    expect(estadoDoDominio(dominio({ configurado: false }))).toBe('sem');
    expect(estadoDoDominio(dominio({}))).toBe('aguardando');
    expect(estadoDoDominio(dominio({ verificacaoPedidaEm: '2026-12-22T12:00:00Z' }))).toBe('verificando');
    expect(estadoDoDominio(dominio({ situacao: 'VERIFICADO' }))).toBe('verificado');
    expect(estadoDoDominio(dominio({ situacao: 'FALHOU' }))).toBe('falhou');
    expect(TEXTOS_DO_ESTADO.verificado.acao).toBeNull();
  });
});
