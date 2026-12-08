import { AREA_DO_AVISO_COM_PREVIA_AO_LADO, AREA_DO_AVISO_EM_LINHA, arranjoDoAviso, PREVIA_DO_AVISO } from './arranjoDoAviso';

describe('arranjoDoAviso', () => {
  it('sem medida e abaixo de 952: pilha (a prévia por último)', () => {
    expect(arranjoDoAviso(0)).toEqual({ tipo: 'pilha' });
    expect(arranjoDoAviso(Number.NaN)).toEqual({ tipo: 'pilha' });
    // 1280 e 1366 de janela, com o menu e a lista de Configurações: ~692 e ~778 de largura útil.
    expect(arranjoDoAviso(692)).toEqual({ tipo: 'pilha' });
    expect(arranjoDoAviso(778)).toEqual({ tipo: 'pilha' });
    expect(arranjoDoAviso(951.9)).toEqual({ tipo: 'pilha' });
  });

  it('de 952 a 1527: "Quando avisar" em cima e o texto com a prévia ao lado, um terço da área entre 360 e 440', () => {
    expect(AREA_DO_AVISO_COM_PREVIA_AO_LADO).toBe(952);
    expect(arranjoDoAviso(952)).toEqual({ tipo: 'previaAoLado', previa: 360 });
    expect(arranjoDoAviso(1200)).toEqual({ tipo: 'previaAoLado', previa: 392 });
    // 1920 de janela dentro de Configurações: ~1332.
    expect(arranjoDoAviso(1332)).toEqual({ tipo: 'previaAoLado', previa: 436 });
    expect(arranjoDoAviso(1527)).toEqual({ tipo: 'previaAoLado', previa: 440 });
  });

  it('1528 ou mais: os três cartões numa linha, a prévia na largura de uma notificação e o resto para o formulário', () => {
    expect(AREA_DO_AVISO_EM_LINHA).toBe(1528);
    expect(arranjoDoAviso(1528)).toEqual({ tipo: 'linha', previa: 440 });
    expect(arranjoDoAviso(1940)).toEqual({ tipo: 'linha', previa: 440 });
    expect(arranjoDoAviso(2788)).toEqual({ tipo: 'linha', previa: 440 });
  });

  it('a prévia nunca sai de 360 a 440: não sobra coluna larga com um cartão pequeno dentro', () => {
    for (let l = 952; l <= 3600; l += 37) {
      const a = arranjoDoAviso(l);
      if (a.tipo === 'pilha') throw new Error('não era para empilhar');
      expect(a.previa).toBeGreaterThanOrEqual(PREVIA_DO_AVISO.minimo);
      expect(a.previa).toBeLessThanOrEqual(PREVIA_DO_AVISO.maximo);
    }
  });
});
