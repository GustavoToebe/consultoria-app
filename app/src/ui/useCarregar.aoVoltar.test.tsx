import { ErroApi } from '@plataforma/web';
import { AppState } from 'react-native';

import { INTERVALO_AO_VOLTAR_MS, useCarregar, type OpcoesDoCarregar } from './useCarregar';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

let tela!: ReturnType<typeof useCarregar<string>>;
const guardar = (valor: typeof tela) => {
  tela = valor;
};
function Sonda({ buscar, opcoes, aoRender }: { buscar: () => Promise<string>; opcoes?: OpcoesDoCarregar<string>; aoRender: typeof guardar }) {
  aoRender(useCarregar('chave', buscar, opcoes));
  return null;
}

let agora = 0;
let ouvintes: ((estado: string) => void)[] = [];
let montado: import('react-test-renderer').ReactTestRenderer | null = null;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  agora = 1_000_000;
  ouvintes = [];
  jest.spyOn(Date, 'now').mockImplementation(() => agora);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, ouvinte) => {
    ouvintes.push(ouvinte as (estado: string) => void);
    return { remove: () => { ouvintes = ouvintes.filter((o) => o !== ouvinte); } } as never;
  });
});

afterEach(async () => {
  await Renderer.act(async () => montado?.unmount());
  montado = null;
  jest.restoreAllMocks();
});

const montar = async (buscar: () => Promise<string>, opcoes: OpcoesDoCarregar<string> = { aoVoltar: true }) => {
  await Renderer.act(async () => {
    montado = Renderer.create(<Sonda buscar={buscar} opcoes={opcoes} aoRender={guardar} />);
  });
};
const voltar = () => Renderer.act(async () => [...ouvintes].forEach((o) => o('active')));
const passar = () => {
  agora += INTERVALO_AO_VOLTAR_MS;
};

describe('useCarregar: volta ao app', () => {
  it('voltas seguidas fazem uma busca só, sem passar por "carregando"', async () => {
    const buscar = jest.fn<Promise<string>, []>().mockResolvedValue('velho');
    await montar(buscar);
    await voltar();
    expect(buscar).toHaveBeenCalledTimes(1);

    passar();
    let soltar!: (v: string) => void;
    buscar.mockImplementation(() => new Promise((r) => { soltar = r; }));
    await voltar();
    passar();
    await voltar();
    expect(buscar).toHaveBeenCalledTimes(2);
    expect(tela).toMatchObject({ dados: 'velho', carregando: false });

    await Renderer.act(async () => soltar('novo'));
    expect(tela.dados).toBe('novo');
  });

  it('falha passageira mantém o que está na tela e a próxima volta já tenta; recusa do servidor mostra o erro', async () => {
    const buscar = jest.fn<Promise<string>, []>().mockResolvedValue('velho');
    await montar(buscar);
    passar();
    for (const status of [0, 429, 503]) {
      buscar.mockRejectedValue(new ErroApi(status, 'X', 'x'));
      await voltar();
      expect(tela).toMatchObject({ dados: 'velho', erro: undefined, carregando: false });
    }
    expect(buscar).toHaveBeenCalledTimes(4);

    buscar.mockRejectedValue(new ErroApi(403, 'SEM_PERMISSAO', 'x'));
    await voltar();
    expect(tela.dados).toBeUndefined();
    expect(tela.erro).toBeInstanceOf(ErroApi);
  });

  it('resposta atrasada não cobre o que foi trocado na tela no meio', async () => {
    const buscar = jest.fn<Promise<string>, []>().mockResolvedValue('velho');
    await montar(buscar);
    passar();
    let soltar!: (v: string) => void;
    buscar.mockImplementation(() => new Promise((r) => { soltar = r; }));
    await voltar();
    await Renderer.act(async () => tela.definir('salvo agora'));
    await Renderer.act(async () => soltar('de antes'));
    expect(tela.dados).toBe('salvo agora');
  });

  it('cópia do aparelho não conta para o intervalo', async () => {
    const buscar = jest.fn<Promise<string>, []>().mockResolvedValue('copia');
    await montar(buscar, { aoVoltar: true, naoConta: (v) => v === 'copia' });
    await voltar();
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it('sem a opção, voltar não busca', async () => {
    const buscar = jest.fn<Promise<string>, []>().mockResolvedValue('velho');
    await montar(buscar, {});
    passar();
    await voltar();
    expect(buscar).toHaveBeenCalledTimes(1);
  });
});
