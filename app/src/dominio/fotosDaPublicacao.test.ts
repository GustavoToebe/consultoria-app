import type { RascunhoDoPost } from './comunidade';
import { estadoDasFotos, fotosDoTreinoParaEscolher, podeAlternar, publicacaoDoTreinoAlterada, textoDoContador } from './fotosDaPublicacao';

describe('fotosDoTreinoParaEscolher', () => {
  it('junta as do aparelho e as do servidor sem repetir e nunca oferece vídeo', () => {
    const locais = [
      { id: 'b', tipo: 'FOTO' as const, criadaEm: '2026-12-01T10:02:00Z' },
      { id: 'a', tipo: 'FOTO' as const, criadaEm: '2026-12-01T10:01:00Z' },
      { id: 'v', tipo: 'VIDEO' as const, criadaEm: '2026-12-01T10:00:00Z' },
    ];
    const servidor = [
      { id: 'c', tipo: 'FOTO' as const, ordem: 2 },
      { id: 'a', tipo: 'FOTO' as const, ordem: 0 },
      { id: 'v2', tipo: 'VIDEO' as const, ordem: 1 },
    ];
    expect(fotosDoTreinoParaEscolher(locais, servidor)).toEqual(['a', 'b', 'c']);
  });

  it('sem fotos, lista vazia', () => {
    expect(fotosDoTreinoParaEscolher([], [{ id: 'v', tipo: 'VIDEO' }])).toEqual([]);
  });
});

describe('estadoDasFotos', () => {
  it('o cartão conta 1 e as fotos do treino só contam marcadas', () => {
    const e = estadoDasFotos({ fotoIds: ['cartao'], cartaoId: 'cartao', copias: {} });
    expect(e.total).toBe(1);
    expect(e.contador).toBe('1/4 fotos');
    expect(e.cartaoAnexado).toBe(true);
    expect(e.marcadas.size).toBe(0);
  });

  it('tirar o cartão libera a vaga', () => {
    const cheio = estadoDasFotos({ fotoIds: ['cartao', 'p1', 'p2', 'p3'], cartaoId: 'cartao', copias: {} });
    expect(cheio.cabeMais).toBe(false);
    const semCartao = estadoDasFotos({ fotoIds: ['p1', 'p2', 'p3'], cartaoId: 'cartao', copias: {} });
    expect(semCartao.cartaoAnexado).toBe(false);
    expect(semCartao.cabeMais).toBe(true);
    expect(semCartao.motivo).toBeNull();
  });

  it('marcada = a cópia ainda está em fotoIds; 4 no máximo, desmarcar sempre pode', () => {
    const e = estadoDasFotos({ fotoIds: ['cartao', 'c1', 'p1', 'p2'], cartaoId: 'cartao', copias: { t1: 'c1', t2: 'c-tirada' } });
    expect([...e.marcadas]).toEqual(['t1']);
    expect(e.cabeMais).toBe(false);
    expect(e.motivo).toBe('Até 4 fotos por publicação.');
    expect(podeAlternar(e, 't1')).toBe(true);
    expect(podeAlternar(e, 't2')).toBe(false);
    expect(podeAlternar(estadoDasFotos({ fotoIds: ['cartao'], cartaoId: 'cartao', copias: {} }), 't2')).toBe(true);
  });

  it('sem cartão (modelo com foto ou geração que falhou) nada fica anexado por conta dele', () => {
    expect(estadoDasFotos({ fotoIds: [], cartaoId: null, copias: {} }).cartaoAnexado).toBe(false);
    expect(textoDoContador(0)).toBe('0/4 fotos');
  });
});

describe('publicacaoDoTreinoAlterada', () => {
  const inicial: RascunhoDoPost = { tipo: 'RESULTADO', texto: 'Treino concluído.', fotoIds: ['cartao'] };
  it('o cartão que veio anexado não conta como mudança', () => {
    expect(publicacaoDoTreinoAlterada(inicial, inicial, 'cartao')).toBe(false);
  });
  it('tirar o cartão, marcar uma foto ou mexer no texto contam', () => {
    expect(publicacaoDoTreinoAlterada({ ...inicial, fotoIds: [] }, inicial, 'cartao')).toBe(true);
    expect(publicacaoDoTreinoAlterada({ ...inicial, fotoIds: ['cartao', 'c1'] }, inicial, 'cartao')).toBe(true);
    expect(publicacaoDoTreinoAlterada({ ...inicial, texto: 'Outro' }, inicial, 'cartao')).toBe(true);
  });
  it('sem cartão, vale a regra de sempre', () => {
    const r: RascunhoDoPost = { tipo: 'RESULTADO', texto: 'Treino concluído.' };
    expect(publicacaoDoTreinoAlterada(r, r, null)).toBe(false);
  });
});
