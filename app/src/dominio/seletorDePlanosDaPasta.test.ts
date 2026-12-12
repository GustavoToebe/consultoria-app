import type { PlanoResumo, TipoPlano } from '../api/tipos';
import { opcoesDoSeletorDePlanos, pontoDoSelo, SELO_NAO_CRIADO, type EntradaDoSeletor } from './seletorDePlanosDaPasta';

const HOJE = '2026-12-11';
const plano = (id: string, extra: Partial<PlanoResumo> = {}): PlanoResumo => ({
  id, alunoId: 'a1', pastaId: 'f1', titulo: `Plano ${id}`, inicio: null, fim: null, ativo: false, versaoPublicada: 0,
  publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1, ...extra,
});
const RASCUNHO = { texto: 'Rascunho', tipo: 'atencao', agendado: false };
const PUBLICADO = { texto: 'Publicado', tipo: 'sucesso', agendado: false };
const publicado = (id: string) => plano(id, { versaoPublicada: 1, ativo: true });

const entrada = (parcial: Partial<EntradaDoSeletor> = {}): EntradaDoSeletor => ({
  planos: { treino: [plano('t1')], dieta: [publicado('d1')], mobilidade: [] },
  atual: { tipo: 'treino', plano: plano('t1') },
  le: () => true,
  podeCriar: () => true,
  falhou: {},
  ...parcial,
});
const porTipo = (e: EntradaDoSeletor) => Object.fromEntries((opcoesDoSeletorDePlanos(e, HOJE) ?? []).map((o) => [o.tipo, o]));

describe('seletor de planos da pasta', () => {
  it('plano fora de pasta: o seletor não aparece', () => {
    expect(opcoesDoSeletorDePlanos(entrada({ atual: { tipo: 'treino', plano: plano('t1', { pastaId: null }) } }), HOJE)).toBeNull();
  });

  it('três opções na ordem, o tipo aberto marcado, com o selo da Folha: rascunho, publicado e não criado', () => {
    const opcoes = opcoesDoSeletorDePlanos(entrada(), HOJE)!;
    expect(opcoes.map((o) => [o.rotulo, o.atual, o.selo?.texto ?? null])).toEqual([
      ['Treino', true, 'Rascunho'], ['Dieta', false, 'Publicado'], ['Mobilidade', false, 'Não criado'],
    ]);
    expect(opcoes[0].selo).toEqual(RASCUNHO);
    expect(opcoes[1].selo).toEqual(PUBLICADO);
    expect(opcoes[2].selo).toEqual(SELO_NAO_CRIADO);
  });

  it('um plano: abre o editor dele; o aberto não faz nada', () => {
    const o = porTipo(entrada());
    expect(o.treino.acao).toEqual({ tipo: 'atual' });
    expect(o.dieta.acao).toEqual({ tipo: 'abrir', planoId: 'd1' });
  });

  it('nenhum plano: "Criar … nesta pasta" para quem pode criar; sem poder, indisponível com o porquê', () => {
    expect(porTipo(entrada()).mobilidade.acao).toEqual({ tipo: 'criar', rotulo: 'Criar mobilidade nesta pasta' });
    const semDieta = entrada({ planos: { treino: [plano('t1')], dieta: [], mobilidade: [] }, podeCriar: (t: TipoPlano) => t !== 'dieta' });
    expect(porTipo(semDieta).dieta.acao).toEqual({ tipo: 'indisponivel', motivo: 'Nenhuma dieta nesta pasta.' });
    expect(porTipo(semDieta).mobilidade.acao).toEqual({ tipo: 'criar', rotulo: 'Criar mobilidade nesta pasta' });
  });

  it('mais de um plano do tipo: menu com título e selo, o aberto marcado na ordem da lista', () => {
    const e = entrada({ planos: { treino: [publicado('t0'), plano('t1')], dieta: [publicado('d1'), plano('d2')], mobilidade: [] } });
    const o = porTipo(e);
    expect(o.treino.acao).toEqual({ tipo: 'menu', planos: [
      { id: 't0', titulo: 'Plano t0', selo: PUBLICADO, atual: false },
      { id: 't1', titulo: 'Plano t1', selo: RASCUNHO, atual: true },
    ] });
    // No tipo aberto, o selo é o do plano aberto; nos outros, o que pede atenção vence o "Publicado".
    expect(o.treino.selo).toEqual(RASCUNHO);
    expect(o.dieta.selo).toEqual(RASCUNHO);
    expect(porTipo(entrada({ planos: { treino: [plano('t1')], dieta: [publicado('d1'), publicado('d2')], mobilidade: [] } })).dieta.selo).toEqual(PUBLICADO);
  });

  it('o plano aberto vale mais que a lista (velha ou ainda a caminho)', () => {
    const aberto = plano('t1', { versaoPublicada: 2, ativo: true, titulo: 'Novo título' });
    const velha = entrada({ atual: { tipo: 'treino', plano: aberto } });
    expect(porTipo(velha).treino.selo).toEqual(PUBLICADO);
    const aCaminho = entrada({ atual: { tipo: 'treino', plano: aberto }, planos: { treino: null, dieta: null, mobilidade: null } });
    expect(porTipo(aCaminho).treino).toMatchObject({ selo: PUBLICADO, acao: { tipo: 'atual' } });
    expect(porTipo(aCaminho).dieta).toMatchObject({ selo: null, acao: { tipo: 'carregando' } });
  });

  it('lista que falhou: indisponível com o motivo, nunca "Não criado"', () => {
    const e = entrada({ planos: { treino: [plano('t1')], dieta: null, mobilidade: [] }, falhou: { dieta: true } });
    expect(porTipo(e).dieta).toMatchObject({ selo: null, acao: { tipo: 'indisponivel', motivo: 'Não foi possível carregar os planos deste tipo.' } });
  });

  it('tipo que a pessoa não lê fica de fora, menos o do plano aberto', () => {
    const e = entrada({ atual: { tipo: 'dieta', plano: publicado('d1') }, le: (t: TipoPlano) => t === 'treino' });
    expect(opcoesDoSeletorDePlanos(e, HOJE)!.map((o) => o.tipo)).toEqual(['treino', 'dieta']);
  });
});

describe('pontoDoSelo', () => {
  it('âmbar para rascunho e alteração por publicar, verde para publicado, vazado para agendado, anel para não criado', () => {
    expect(pontoDoSelo({ texto: 'Rascunho', tipo: 'atencao', agendado: false })).toBe('rascunho');
    expect(pontoDoSelo({ texto: 'Alterações não publicadas', tipo: 'atencao', agendado: false })).toBe('rascunho');
    expect(pontoDoSelo({ texto: 'Publicado', tipo: 'sucesso', agendado: false })).toBe('publicado');
    expect(pontoDoSelo({ texto: 'Libera em 15/12', tipo: 'neutro', agendado: true })).toBe('agendado');
    expect(pontoDoSelo(SELO_NAO_CRIADO)).toBe('naoCriado');
  });

  it('sem selo (lista a caminho ou publicado fora de uso), nenhum ponto', () => {
    expect(pontoDoSelo(null)).toBeNull();
  });
});
