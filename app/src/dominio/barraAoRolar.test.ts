import { BARRA_VISIVEL, barraPodeEsconder, LIMIAR_DA_BARRA, proximaBarra, TOPO_DA_BARRA, type EstadoDaBarra } from './barraAoRolar';

const MAXIMO = 2000;

/** Aplica uma sequência de deslocamentos (a partir do primeiro, já parado nele) e devolve o estado final. */
function rolar(posicoes: number[], maximo = MAXIMO, inicio: EstadoDaBarra = BARRA_VISIVEL): EstadoDaBarra {
  let estado = inicio;
  let anterior = posicoes[0];
  for (const atual of posicoes.slice(1)) {
    estado = proximaBarra({ anterior, atual, maximo, estado });
    anterior = atual;
  }
  return estado;
}

describe('proximaBarra', () => {
  it('perto do topo fica sempre visível, mesmo descendo', () => {
    expect(rolar([10, 20, TOPO_DA_BARRA]).escondida).toBe(false);
    expect(proximaBarra({ anterior: 500, atual: 0, maximo: MAXIMO, estado: { escondida: true, acumulado: 40 } })).toEqual(BARRA_VISIVEL);
  });

  it('esconde ao descer além do limiar', () => {
    expect(rolar([100, 100 + LIMIAR_DA_BARRA]).escondida).toBe(true);
    expect(rolar([100, 300, 600]).escondida).toBe(true);
  });

  it('volta ao subir além do limiar', () => {
    const escondida = rolar([100, 400]);
    expect(escondida.escondida).toBe(true);
    expect(proximaBarra({ anterior: 400, atual: 400 - LIMIAR_DA_BARRA, maximo: MAXIMO, estado: escondida }).escondida).toBe(false);
  });

  it('tremida abaixo do limiar não troca o estado', () => {
    // Visível: +5, −5, +5 nunca soma 12 na mesma direção.
    expect(rolar([100, 105, 100, 105, 100, 105]).escondida).toBe(false);
    // Escondida: a tremida também não a traz de volta.
    const escondida = rolar([100, 400]);
    let estado = escondida;
    for (const [anterior, atual] of [[400, 395], [395, 400], [400, 395], [395, 400]]) {
      estado = proximaBarra({ anterior, atual, maximo: MAXIMO, estado });
    }
    expect(estado.escondida).toBe(true);
  });

  it('soma o movimento lento na mesma direção', () => {
    expect(rolar([100, 104, 108, 112, 116]).escondida).toBe(true);
  });

  it('ignora o elástico além do fim do conteúdo', () => {
    const escondida = rolar([100, 1990]);
    // Passa do máximo e volta para ele: a volta do elástico não é "subir".
    const noElastico = proximaBarra({ anterior: 1990, atual: MAXIMO + 60, maximo: MAXIMO, estado: escondida });
    expect(noElastico).toEqual(escondida);
    expect(proximaBarra({ anterior: MAXIMO + 60, atual: MAXIMO, maximo: MAXIMO, estado: noElastico })).toEqual(escondida);
  });

  it('o elástico acima do topo deixa visível', () => {
    expect(proximaBarra({ anterior: 30, atual: -40, maximo: MAXIMO, estado: { escondida: true, acumulado: 20 } })).toEqual(BARRA_VISIVEL);
  });

  it('tela que não rola (ou quase) deixa a barra sempre visível', () => {
    expect(rolar([0, 20], 0).escondida).toBe(false);
    expect(proximaBarra({ anterior: 0, atual: 20, maximo: TOPO_DA_BARRA, estado: { escondida: true, acumulado: 20 } })).toEqual(BARRA_VISIVEL);
  });
});

describe('barraPodeEsconder', () => {
  const livre = { ativo: true, fixa: false, leitor: false, foco: false };
  it('pode esconder quando vale e nada a segura', () => {
    expect(barraPodeEsconder(livre)).toBe(true);
  });
  it('descanso correndo (fixa) mantém a barra à vista', () => {
    expect(barraPodeEsconder({ ...livre, fixa: true })).toBe(false);
  });
  it('fora do celular ou da tela que rola, com leitor de tela ou com foco em campo, não esconde', () => {
    expect(barraPodeEsconder({ ...livre, ativo: false })).toBe(false);
    expect(barraPodeEsconder({ ...livre, leitor: true })).toBe(false);
    expect(barraPodeEsconder({ ...livre, foco: true })).toBe(false);
  });
});
