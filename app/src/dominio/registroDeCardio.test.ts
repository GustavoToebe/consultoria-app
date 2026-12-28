import {
  ajustarCampo,
  BATIMENTO_E_CALORIAS_LIBERADOS, camposDoTipo, chaveDoCardio, distanciaDoRegistro, ehDoPlano, erroDaData, lerCampos,
  ritmoDoRegistro, textosDoRegistro, TIPOS_DE_REGISTRO, unidadeDaDistancia, vinculoValido,
} from './registroDeCardio';

describe('tipos e unidades', () => {
  it('a lista da biblioteca mais a caminhada', () => {
    expect(TIPOS_DE_REGISTRO.map((t) => t.codigo)).toEqual([
      'ESTEIRA', 'BIKE', 'ELIPTICO', 'ESCADA', 'REMO', 'CORRIDA_AO_AR_LIVRE', 'CAMINHADA', 'NATACAO', 'OUTRO',
    ]);
  });

  it('ritmo por tipo', () => {
    for (const t of ['ESTEIRA', 'CORRIDA_AO_AR_LIVRE', 'CAMINHADA'] as const) expect(ritmoDoRegistro(t, 1800, 5000)).toBe('6:00 min/km');
    expect(ritmoDoRegistro('BIKE', 3600, 24500)).toBe('24,5 km/h');
    expect(ritmoDoRegistro('OUTRO', 1800, 5000)).toBe('10 km/h');
    expect(ritmoDoRegistro('REMO', 500, 2000)).toBe('2:05 /500 m');
    expect(ritmoDoRegistro('NATACAO', 1100, 1000)).toBe('1:50 /100 m');
    expect(ritmoDoRegistro('ELIPTICO', 1800, 5000)).toBeNull();
    expect(ritmoDoRegistro('ESCADA', 1800, null)).toBeNull();
    expect(ritmoDoRegistro('ESTEIRA', 1800, null)).toBe('—');
  });

  it('distância: km, ou metros no remo e na natação; escada não tem', () => {
    expect(distanciaDoRegistro('ESTEIRA', 5234)).toBe('5,23 km');
    expect(distanciaDoRegistro('NATACAO', 1500)).toBe('1500 m');
    expect(distanciaDoRegistro('BIKE', null)).toBe('—');
    expect(unidadeDaDistancia('REMO')).toBe('m');
    expect(unidadeDaDistancia('ESCADA')).toBeNull();
  });
});

describe('trava de privacidade', () => {
  it('batimento e calorias estão travados: não aparecem nem são lidos', () => {
    expect(BATIMENTO_E_CALORIAS_LIBERADOS).toBe(false);
    for (const t of TIPOS_DE_REGISTRO) {
      expect(camposDoTipo(t.codigo)).not.toContain('batimentoMedio');
      expect(camposDoTipo(t.codigo)).not.toContain('calorias');
    }
    expect(lerCampos('ESTEIRA', { duracao: '30', batimentoMedio: '150', calorias: '999999' }))
      .toMatchObject({ valores: { duracaoSeg: 1800, batimentoMedio: null, calorias: null }, erros: {} });
  });

  it('liberados, entram na tela e têm limite', () => {
    expect(camposDoTipo('ESCADA', true)).toEqual(['duracao', 'andares', 'nivel', 'batimentoMedio', 'calorias', 'esforco']);
    expect(lerCampos('BIKE', { duracao: '30', batimentoMedio: '29', calorias: '10001' }, true).erros).toEqual({
      batimentoMedio: 'Batimento médio de 30 a 240.', calorias: 'Calorias de 1 a 10000.',
    });
    expect(lerCampos('BIKE', { duracao: '30', batimentoMedio: '240', calorias: '1' }, true).valores).toMatchObject({ batimentoMedio: 240, calorias: 1 });
  });
});

describe('leitura dos campos', () => {
  it.each([['40', 2400], ['40:00', 2400], ['1:05:00', 3900], ['90 s', 90], ['1 min 30 s', 90], ['600:00', 36000], ['10 s', 10]])('tempo "%s" = %d s', (duracao, seg) => {
    expect(lerCampos('ELIPTICO', { duracao }).valores?.duracaoSeg).toBe(seg);
  });

  it('só o tempo é obrigatório e tem de 10 s a 10 h', () => {
    const erro = (duracao?: string) => lerCampos('ESTEIRA', { duracao }).erros.duracao;
    expect(erro()).toBe('Informe o tempo.');
    expect(erro('abc')).toBe('Confira o tempo.');
    for (const d of ['9 s', '601']) expect(erro(d)).toBe('O tempo precisa ficar entre 10 segundos e 10 horas.');
    expect(lerCampos('ESTEIRA', { duracao: '30' }).valores).toEqual({
      duracaoSeg: 1800, distanciaM: null, inclinacao: null, nivel: null, andares: null, batimentoMedio: null, calorias: null, esforco: null,
    });
  });

  it('distância em km com vírgula; em metros o ponto é de milhar', () => {
    expect(lerCampos('ESTEIRA', { duracao: '30', distancia: '5,25' }).valores?.distanciaM).toBe(5250);
    expect(lerCampos('REMO', { duracao: '10', distancia: '1.500' }).valores?.distanciaM).toBe(1500);
    expect(lerCampos('NATACAO', { duracao: '30', distancia: '1,5' }).erros.distancia).toBe('Confira a distância.');
    expect(lerCampos('BIKE', { duracao: '600', distancia: '500,1' }).erros.distancia).toBe('Confira a distância: até 500 km.');
    expect(lerCampos('BIKE', { duracao: '600', distancia: '0' }).erros.distancia).toBe('Confira a distância: até 500 km.');
  });

  it.each([
    ['ESTEIRA', '30'], ['CAMINHADA', '30'], ['CORRIDA_AO_AR_LIVRE', '30'], ['BIKE', '80'], ['OUTRO', '80'], ['ELIPTICO', '40'],
    ['REMO', '25000'], ['NATACAO', '10000'],
  ] as const)('velocidade máxima em %s: %s em 1 h passa, um metro a mais não', (tipo, distancia) => {
    expect(lerCampos(tipo, { duracao: '60', distancia }).erros).toEqual({});
    const demais = unidadeDaDistancia(tipo) === 'm' ? String(Number(distancia) + 1) : `${distancia},001`;
    expect(lerCampos(tipo, { duracao: '60', distancia: demais }).erros.distancia).toBe('A distância não combina com o tempo. Confira.');
  });

  it('limites dos outros campos, sem repetir o valor na mensagem', () => {
    expect(lerCampos('OUTRO', { duracao: '30', inclinacao: '-10,5', nivel: '1000', esforco: '11' }).erros).toEqual({
      inclinacao: 'Inclinação de -10% a 40%.', nivel: 'Nível de 0 a 999.', esforco: 'Esforço de 0 a 10.',
    });
    expect(lerCampos('ESCADA', { duracao: '30', andares: '0', esforco: '5,5' }).erros).toEqual({ andares: 'Andares de 1 a 2000.', esforco: 'Esforço de 0 a 10.' });
    expect(lerCampos('OUTRO', { duracao: '30', inclinacao: '-10', nivel: '7,25', esforco: '0' }).valores).toMatchObject({ inclinacao: -10, nivel: 7.3, esforco: 0 });
  });

  it('campo que não é do tipo sai nulo (troca de tipo não leva sobra)', () => {
    expect(lerCampos('ESCADA', { duracao: '30', distancia: '999', inclinacao: '99' }).valores).toMatchObject({ distanciaM: null, inclinacao: null });
  });

  it('corrigir um registro não muda os valores', () => {
    const r = { duracaoSeg: 3905, distanciaM: 5234, inclinacao: 2.5, nivel: null, andares: null, batimentoMedio: null, calorias: null, esforco: 7 };
    expect(lerCampos('ESTEIRA', textosDoRegistro('ESTEIRA', r)).valores).toEqual(r);
    const remo = { ...r, distanciaM: 12500, inclinacao: null, nivel: 6 };
    expect(lerCampos('REMO', textosDoRegistro('REMO', remo)).valores).toEqual(remo);
  });
});

describe('data, do plano e avulso', () => {
  it('até 60 dias para trás e nada no futuro', () => {
    expect(erroDaData('2026-12-27', '2026-12-27')).toBeNull();
    expect(erroDaData('2026-10-28', '2026-12-27')).toBeNull();
    expect(erroDaData('2026-10-27', '2026-12-27')).toBe('Data fora do período aceito (até 60 dias para trás).');
    expect(erroDaData('2026-12-28', '2026-12-27')).toMatch(/^Data no futuro/);
  });

  it('do plano tem os quatro; avulso, nenhum; parte deles é inválida', () => {
    const plano = { id: 'a', data: '2026-12-27', planoVersaoId: 'v', sessaoUid: 's', exercicioUid: 'e', serieUid: 'r' };
    const avulso = { id: 'b', data: '2026-12-27', serieUid: null };
    expect([ehDoPlano(plano), ehDoPlano(avulso)]).toEqual([true, false]);
    expect([vinculoValido(plano), vinculoValido(avulso), vinculoValido({ ...plano, serieUid: null })]).toEqual([true, true, false]);
    // Do plano: outro `id` na mesma série e dia é o mesmo registro; avulso: cada `id` é um.
    expect(chaveDoCardio({ ...plano, id: 'outro' })).toBe(chaveDoCardio(plano));
    expect(chaveDoCardio({ ...plano, data: '2026-12-26' })).not.toBe(chaveDoCardio(plano));
    expect(chaveDoCardio(avulso)).toBe('b');
  });
});

describe('− e + do resumo', () => {
  it('soma o passo de cada campo sem arredondar o resto', () => {
    expect(ajustarCampo('ESTEIRA', 'duracao', '31:42', 1)).toBe('32:42');
    expect(ajustarCampo('ESTEIRA', 'duracao', '40', -1)).toBe('39:00');
    expect(ajustarCampo('ESTEIRA', 'duracao', '59:30', 1)).toBe('1:00:30');
    expect(ajustarCampo('ESTEIRA', 'distancia', '4,23', 1)).toBe('4,33');
    expect(ajustarCampo('REMO', 'distancia', '1.500', -1)).toBe('1450');
    expect(ajustarCampo('ESTEIRA', 'inclinacao', '0', -1)).toBe('-0,5');
    expect(ajustarCampo('ESCADA', 'andares', '12', 1)).toBe('13');
    expect(ajustarCampo('BIKE', 'nivel', '7', -1)).toBe('6');
  });

  it('vazio: só o + preenche; voltar a zero esvazia; no limite ou ilegível não muda', () => {
    expect(ajustarCampo('ESTEIRA', 'distancia', '', -1)).toBe('');
    expect(ajustarCampo('ESTEIRA', 'distancia', '', 1)).toBe('0,1');
    expect(ajustarCampo('ESTEIRA', 'distancia', '0,1', -1)).toBe('');
    expect(ajustarCampo('ESCADA', 'andares', '1', -1)).toBe('');
    expect(ajustarCampo('ESTEIRA', 'duracao', '0:30', -1)).toBe('0:30');
    expect(ajustarCampo('ESTEIRA', 'duracao', '10:00:00', 1)).toBe('10:00:00');
    expect(ajustarCampo('ESTEIRA', 'inclinacao', '40', 1)).toBe('40');
    expect(ajustarCampo('ESTEIRA', 'distancia', 'x', 1)).toBe('x');
    expect(ajustarCampo('ESCADA', 'distancia', '2', 1)).toBe('2');
  });
});
