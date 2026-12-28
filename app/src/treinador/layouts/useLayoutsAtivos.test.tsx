/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactTestRenderer } from 'react-test-renderer';

import type { LayoutDeEnvio } from '../../api/layouts';
import type { TipoLayout } from '../../dominio/tagsDeLayout';
import { esquecerDaSessao, limparCacheDaSessao } from '../../ui/cacheDaSessao';
import { useLayoutsAtivos } from './useLayoutsAtivos';

const mockListar = jest.fn<Promise<LayoutDeEnvio[]>, [string, string?]>();
jest.mock('../../api/layouts', () => ({
  listarLayoutsAtivos: (tipoLayout: string, tipoEnvio?: string) => mockListar(tipoLayout, tipoEnvio),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const layout = (id: string, tipoLayout: TipoLayout, padrao: boolean): LayoutDeEnvio => ({
  id, nome: `Layout ${id}`, tipoLayout, tipoEnvio: 'WHATSAPP', assunto: null, conteudo: `Texto ${id}`,
  metaModeloNome: null, metaModeloIdioma: null, metaVariaveis: [], ativo: true, padrao, versao: 1, atualizadoEm: '2026-12-08T10:00:00Z',
});

function Sonda({ tipo, ativo = true }: { tipo: TipoLayout; ativo?: boolean }) {
  const { Text } = require('react-native') as typeof import('react-native');
  const { layouts, padrao, carregando } = useLayoutsAtivos(tipo, 'WHATSAPP', ativo);
  return <Text>{JSON.stringify({ ids: layouts.map((l) => l.id), padrao: padrao?.id ?? null, carregando })}</Text>;
}

let r!: ReactTestRenderer;
const estado = (): { ids: string[]; padrao: string | null; carregando: boolean } =>
  JSON.parse(String(r.root.findByType(require('react-native').Text).props.children));

describe('useLayoutsAtivos', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    limparCacheDaSessao();
  });

  it('não busca de novo o que está no cache e volta a buscar quando o layout é esquecido', async () => {
    mockListar.mockResolvedValueOnce([layout('a', 'ANIVERSARIO', true)]);
    await Renderer.act(async () => {
      r = Renderer.create(<Sonda tipo="ANIVERSARIO" />);
    });
    await Renderer.act(async () => {
      r = Renderer.create(<Sonda tipo="ANIVERSARIO" />);
    });
    expect(estado()).toEqual({ ids: ['a'], padrao: 'a', carregando: false });
    expect(mockListar).toHaveBeenCalledTimes(1);

    esquecerDaSessao('layouts-ativos:');
    mockListar.mockResolvedValueOnce([layout('b', 'ANIVERSARIO', true)]);
    await Renderer.act(async () => {
      r = Renderer.create(<Sonda tipo="ANIVERSARIO" />);
    });
    expect(estado().padrao).toBe('b');
  });

  it('diz que está carregando até a lista chegar e então devolve o padrão', async () => {
    let resolver!: (l: LayoutDeEnvio[]) => void;
    mockListar.mockReturnValueOnce(new Promise((ok) => { resolver = ok; }));
    await Renderer.act(async () => {
      r = Renderer.create(<Sonda tipo="ANIVERSARIO" />);
    });
    expect(estado()).toEqual({ ids: [], padrao: null, carregando: true });

    await Renderer.act(async () => {
      resolver([layout('a', 'ANIVERSARIO', false), layout('b', 'ANIVERSARIO', true)]);
    });
    expect(estado().carregando).toBe(false);
    expect(estado().padrao).toBe('b');
  });

  it('ao trocar o tipo não devolve o layout do tipo anterior enquanto o novo carrega', async () => {
    mockListar.mockResolvedValueOnce([layout('a', 'ANIVERSARIO', true)]);
    await Renderer.act(async () => {
      r = Renderer.create(<Sonda tipo="ANIVERSARIO" />);
    });
    expect(estado().padrao).toBe('a');

    mockListar.mockReturnValueOnce(new Promise(() => undefined));
    await Renderer.act(async () => {
      r.update(<Sonda tipo="SATISFACAO" />);
    });
    expect(estado()).toEqual({ ids: [], padrao: null, carregando: true });
  });

  it('deixa de fora o layout com tag que a tela do tipo não preenche (salvo antes de a API recusar)', async () => {
    mockListar.mockResolvedValueOnce([
      { ...layout('velho', 'ANIVERSARIO', true), conteudo: 'Parabéns, #PESSOA.PRIMEIRO_NOME#! Plano: #PLANO.NOME#.' },
      { ...layout('bom', 'ANIVERSARIO', false), conteudo: 'Parabéns, #PESSOA.PRIMEIRO_NOME#! Dia #ANIVERSARIO.DIA_MES#.' },
    ]);
    await Renderer.act(async () => {
      r = Renderer.create(<Sonda tipo="ANIVERSARIO" />);
    });
    expect(estado()).toEqual({ ids: ['bom'], padrao: 'bom', carregando: false });
  });

  it('falha em silêncio (lista vazia, sem carregar) e não busca quando desligado', async () => {
    mockListar.mockRejectedValueOnce(new Error('sem rede'));
    await Renderer.act(async () => {
      r = Renderer.create(<Sonda tipo="ANIVERSARIO" />);
    });
    expect(estado()).toEqual({ ids: [], padrao: null, carregando: false });

    mockListar.mockClear();
    await Renderer.act(async () => {
      r = Renderer.create(<Sonda tipo="ANIVERSARIO" ativo={false} />);
    });
    expect(mockListar).not.toHaveBeenCalled();
    expect(estado().carregando).toBe(false);
  });
});
