import {
  ABERTURAS,
  ACENDE,
  amostrar,
  CORRE,
  CURVA,
  curvar,
  duracaoRestante,
  ECG,
  ENTRA,
  faseVisivel,
  FRASE,
  fracaoDoLaco,
  fracaoNaPrevia,
  PISCA,
  proximaFase,
  type ReceitaDaAbertura,
  SAIDA,
  type Trilha,
} from './animacoes';
import { TEMPO, VARIACOES_DE_ABERTURA } from './medidas';

const trilhasDe = (r: ReceitaDaAbertura): [string, Trilha][] =>
  [
    ['grade', r.grade],
    ['simbolo.x', r.simbolo.x],
    ['simbolo.y', r.simbolo.y],
    ['simbolo.escala', r.simbolo.escala],
    ['barras.escalaX', r.barras?.escalaX],
    ['barras.y', r.barras?.y],
    ['barras.opacidade', r.barras?.opacidade],
    ['nome.opacidade', r.nome.opacidade],
    ['nome.x', r.nome.x],
    ['nome.y', r.nome.y],
    ['nome.espacamentoEm', r.nome.espacamentoEm],
    ['luz', r.luz],
    ['onda.opacidade', r.onda?.opacidade],
    ['onda.escala', r.onda?.escala],
  ].filter((par): par is [string, Trilha] => par[1] !== undefined);

const LACOS: [string, Trilha][] = [
  ['pisca', PISCA.opacidade],
  ['corre', CORRE.x],
  ['entra', ENTRA.opacidade],
  ['ecg.deslocamento', ECG.deslocamento],
  ['ecg.opacidade', ECG.opacidade],
  ['frase.opacidade', FRASE.opacidade],
  ['frase.y', FRASE.y],
  ['acende.apaga', ACENDE.apaga],
  ['acende.escala', ACENDE.escala],
  ['saida.opacidade', SAIDA.opacidade],
  ['saida.escala', SAIDA.escala],
];

describe('tabelas dos @keyframes', () => {
  const todas: [string, Trilha][] = [
    ...VARIACOES_DE_ABERTURA.flatMap((v) => trilhasDe(ABERTURAS[v]).map(([n, t]): [string, Trilha] => [`${v}.${n}`, t])),
    ...LACOS,
  ];

  it.each(todas)('%s vai de 0%% a 100%% com frações crescentes', (_nome, trilha) => {
    const fracoes = trilha.quadros.map(([f]) => f);
    expect(fracoes[0]).toBe(0);
    expect(fracoes[fracoes.length - 1]).toBe(1);
    fracoes.slice(1).forEach((f, i) => expect(f).toBeGreaterThan(fracoes[i]));
  });

  it('cada abertura termina como o fim da prévia', () => {
    for (const v of ['pulso', 'empilhar', 'desenhar', 'pulsar'] as const) {
      const r: ReceitaDaAbertura = ABERTURAS[v];
      const fim = fracaoNaPrevia(r, 1);
      expect(amostrar(r.simbolo.escala, fim)).toBe(0.44);
      expect(r.simbolo.y && amostrar(r.simbolo.y, fim)).toBe(-46);
      expect(amostrar(r.nome.opacidade, fim)).toBe(1);
      expect(amostrar(r.grade, fim)).toBe(1);
      expect(r.nome.lugar).toBe('embaixo');
    }
    const brilho: ReceitaDaAbertura = ABERTURAS.brilho;
    const fim = fracaoNaPrevia(brilho, 1);
    expect(amostrar(brilho.simbolo.escala, fim)).toBe(0.3);
    expect(brilho.simbolo.x && amostrar(brilho.simbolo.x, fim)).toBe(-107);
    expect(brilho.luz && amostrar(brilho.luz, fim)).toBe(250);
    expect(brilho.nome.lugar).toBe('ao lado');
  });

  it('as barras terminam paradas mesmo com o atraso (a terceira de cada abertura)', () => {
    for (const v of ['pulso', 'empilhar', 'desenhar'] as const) {
      const r: ReceitaDaAbertura = ABERTURAS[v];
      const b = r.barras!;
      const f = fracaoNaPrevia(r, 1, b.atrasosS[2]);
      if (b.escalaX) expect(amostrar(b.escalaX, f)).toBe(1);
      if (b.y) expect(amostrar(b.y, f)).toBe(0);
      if (b.opacidade) expect(amostrar(b.opacidade, f)).toBe(1);
    }
  });

  it('as ondas do Pulsar já sumiram no fim', () => {
    const r: ReceitaDaAbertura = ABERTURAS.pulsar;
    expect(amostrar(r.onda!.opacidade, fracaoNaPrevia(r, 1, r.onda!.atrasosS[1]))).toBe(0);
  });

  it('o progresso do app cobre só a parte antes do `sai` e encolhe os atrasos na mesma proporção', () => {
    const pulso: ReceitaDaAbertura = ABERTURAS.pulso;
    expect(fracaoNaPrevia(pulso, 0)).toBe(0);
    expect(fracaoNaPrevia(pulso, 1)).toBeCloseTo(0.86);
    // A barra 2 (atraso de .1 s) começa o `bump` (10%) 0,1 s de prévia depois da barra 1.
    expect(fracaoNaPrevia(pulso, 0.5, 0.1)).toBeCloseTo(0.43 - 0.1 / 3.6);
  });
});

describe('curvar e amostrar', () => {
  it('reproduz as curvas do CSS', () => {
    expect(curvar(CURVA.linear, 0.3)).toBe(0.3);
    expect(curvar(CURVA.easeInOut, 0.5)).toBeCloseTo(0.5, 5);
    expect(curvar(CURVA.easeOut, 0.5)).toBeGreaterThan(0.5);
    expect(curvar(CURVA.easeIn, 0.5)).toBeLessThan(0.5);
    // `cubic-bezier(.42,0,.58,1)` em .25 vale ≈ .1291 (valor de referência do navegador).
    expect(curvar(CURVA.easeInOut, 0.25)).toBeCloseTo(0.1291, 3);
    expect(curvar(CURVA.easeInOut, 0)).toBe(0);
    expect(curvar(CURVA.easeInOut, 1)).toBe(1);
  });

  it('o Empilhar passa do ponto e volta (y1 = 1,4)', () => {
    const maximo = Math.max(...Array.from({ length: 99 }, (_, i) => curvar(CURVA.quica, (i + 1) / 100)));
    expect(maximo).toBeGreaterThan(1);
  });

  it('aplica a curva em cada intervalo, não na animação inteira', () => {
    const t: Trilha = { curva: CURVA.easeInOut, quadros: [[0, 0], [0.5, 10], [1, 20]] };
    expect(amostrar(t, 0.25)).toBeCloseTo(5, 5);
    expect(amostrar(t, 0.5)).toBe(10);
    expect(amostrar(t, 0.75)).toBeCloseTo(15, 5);
    expect(amostrar(t, -1)).toBe(0);
    expect(amostrar(t, 2)).toBe(20);
  });
});

describe('laços do carregamento', () => {
  it('fracaoDoLaco dá a volta e respeita o atraso', () => {
    expect(fracaoDoLaco(0, 2400)).toBe(0);
    expect(fracaoDoLaco(1200, 2400)).toBe(0.5);
    expect(fracaoDoLaco(2400, 2400)).toBe(0);
    expect(fracaoDoLaco(0, 8000, 2000)).toBe(0.75);
    expect(fracaoDoLaco(2000, 8000, 2000)).toBe(0);
  });

  it('a barra da Base sai inteira pela esquerda e entra até 250%', () => {
    expect(amostrar(CORRE.x, 0)).toBe(-1);
    expect(amostrar(CORRE.x, 1)).toBe(2.5);
  });

  it('cada frase fica visível no seu quarto do ciclo de 8 s', () => {
    FRASE.atrasosMs.forEach((atraso, i) => {
      const meio = fracaoDoLaco(atraso + 1000, FRASE.cicloMs, FRASE.atrasosMs[i]);
      expect(amostrar(FRASE.opacidade, meio)).toBe(1);
      expect(amostrar(FRASE.opacidade, fracaoDoLaco(atraso + 3000, FRASE.cicloMs, atraso))).toBe(0);
    });
  });
});

describe('fases', () => {
  it('segue barras → animando → carregando, e o pronto só tira do carregando', () => {
    expect(proximaFase('barras', 'variacaoEscolhida')).toBe('animando');
    expect(proximaFase('animando', 'animacaoAcabou')).toBe('carregando');
    expect(proximaFase('barras', 'animacaoAcabou')).toBe('barras');
    expect(proximaFase('carregando', 'variacaoEscolhida')).toBe('carregando');
    expect(faseVisivel('animando', { pronto: true, reduzido: false })).toBe('animando');
    expect(faseVisivel('carregando', { pronto: false, reduzido: false })).toBe('carregando');
    expect(faseVisivel('carregando', { pronto: true, reduzido: false })).toBe('saindo');
    expect(faseVisivel('barras', { pronto: true, reduzido: false })).toBe('barras');
  });

  it('com movimento reduzido a animação não roda: já é o logo final', () => {
    expect(faseVisivel('animando', { pronto: false, reduzido: true })).toBe('carregando');
    expect(faseVisivel('animando', { pronto: true, reduzido: true })).toBe('saindo');
  });

  it('duracaoRestante: inteira sem pronto; com pronto, no máximo a acelerada', () => {
    expect(duracaoRestante(0, false)).toBe(TEMPO.aberturaMs);
    expect(duracaoRestante(0.5, false)).toBe(TEMPO.aberturaMs / 2);
    expect(duracaoRestante(0, true)).toBe(TEMPO.aceleradaMs);
    expect(duracaoRestante(0.5, true)).toBe(TEMPO.aceleradaMs);
    expect(duracaoRestante(0.9, true)).toBeCloseTo(TEMPO.aberturaMs * 0.1);
    expect(duracaoRestante(1, true)).toBe(0);
    // Pronto em qualquer ponto: a abertura inteira nunca passa de `aberturaMs`.
    for (let p = 0; p <= 1; p += 0.05) expect(p * TEMPO.aberturaMs + duracaoRestante(p, true)).toBeLessThanOrEqual(TEMPO.aberturaMs + 1e-9);
  });
});
