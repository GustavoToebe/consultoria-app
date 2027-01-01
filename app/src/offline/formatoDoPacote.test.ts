import { CONFIGURACAO_PADRAO } from '../dominio/metodologiaPadrao';
import { carga, exercicio, grupo, rir, serie, sessao } from '../dominio/exemplosDeTreino.apoioTeste';
import { pacoteNoFormatoAtual } from './formatoDoPacote';

const copia = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

/** Pacote salvo no formato atual: treino com grupo, série com técnica, cardio, back off e metodologia. */
function salvo(): Record<string, any> {
  const trabalho = serie('a', { repsMin: 3, repsMax: 6, esforco: rir(1) });
  const backOff = serie('b', { tipo: 'BACK_OFF', carga: carga('PERCENTUAL_WS', 85, null) });
  const cluster = serie('c', { tecnica: { tipo: 'CLUSTER', blocos: [4, 2], pausaSegundos: 15 }, repsMin: 6, repsMax: 6 });
  const cardio = serie('d', { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: { duracaoMin: 20, intervalos: { trabalhoSeg: 30, descansoSeg: 60, voltas: 8 } } });
  return {
    salvoEm: '2026-10-22T10:00:00Z',
    pacote: {
      configuracao: { tipoTrabalho: 'WS', arredondamentoKg: 0.5 },
      treino: {
        conteudo: {
          objetivo: null,
          orientacoes: null,
          metodologia: { id: 'm', nome: 'M', configuracao: copia(CONFIGURACAO_PADRAO) },
          sessoes: [
            sessao('s', [exercicio('e1', { series: [trabalho, backOff, cluster], grupoUid: 'g' }), exercicio('e2', { grupoUid: 'g' }), exercicio('e3', { modalidade: 'CARDIO', series: [cardio] })], [grupo('g', 'SUPERSET')]),
          ],
        },
      },
    },
  };
}

describe('formato do pacote salvo no aparelho', () => {
  it('aceita o formato atual completo', () => {
    expect(pacoteNoFormatoAtual(salvo())).toBe(true);
  });

  it('a versão que espera o treino acabar (`retencao`) passa pela mesma conferência', () => {
    const p = salvo();
    p.pacote.retencao = { terminar: [], treino: copia(p.pacote.treino) };
    expect(pacoteNoFormatoAtual(p)).toBe(true);
    p.pacote.retencao.treino.conteudo.sessoes = 'formato mais novo';
    expect(pacoteNoFormatoAtual(p)).toBe(false);
  });

  it('aceita `tiposDeCardio` no topo e o pacote antigo sem ele (o app instalado não recusa)', () => {
    const p = salvo();
    expect(pacoteNoFormatoAtual(p)).toBe(true);
    p.pacote.tiposDeCardio = { x1: 'ESTEIRA' };
    expect(pacoteNoFormatoAtual(p)).toBe(true);
  });

  it('aceita pacote sem treino e sem metodologia', () => {
    const p = salvo();
    p.pacote.treino = null;
    expect(pacoteNoFormatoAtual(p)).toBe(true);
    const q = salvo();
    delete q.pacote.treino.conteudo.metodologia;
    expect(pacoteNoFormatoAtual(q)).toBe(true);
  });

  it('treino por semanas: aceita as semanas e confere a sessão de cada uma', () => {
    const p = salvo();
    const c = p.pacote.treino.conteudo;
    c.semanas = [{ sessoes: copia(c.sessoes) }, { sessoes: copia(c.sessoes) }];
    c.sessoes = [];
    expect(pacoteNoFormatoAtual(p)).toBe(true);
    // Série da Semana 2 no formato antigo (tipo número): recusa, como na raiz.
    c.semanas[1].sessoes[0].exercicios[0].series[0].tipo = 3;
    expect(pacoteNoFormatoAtual(p)).toBe(false);
    c.semanas = [{ sessoes: 'x' }];
    expect(pacoteNoFormatoAtual(p)).toBe(false);
  });

  it('aceita carga por bloco do Cluster e retomadas do Rest-pause e confere o formato delas', () => {
    const p = salvo();
    const t = p.pacote.treino.conteudo.sessoes[0].exercicios[0].series[2].tecnica;
    t.cargasDosBlocos = [{ modo: 'DA_SERIE', percentual: null }, { modo: 'PERCENTUAL_WS', percentual: 90 }];
    t.retomadas = [{ repsMin: 2, repsMax: 3, amrap: null, carga: { modo: 'DA_SERIE', percentual: null } }];
    expect(pacoteNoFormatoAtual(p)).toBe(true);
    t.cargasDosBlocos = [{ modo: 'ACIMA_DA_ANTERIOR', percentual: 5 }];
    expect(pacoteNoFormatoAtual(p)).toBe(false);
    t.cargasDosBlocos = null;
    t.retomadas = [{ repsMin: '2', repsMax: 3, carga: null }];
    expect(pacoteNoFormatoAtual(p)).toBe(false);
  });

  it('a dieta com variações por dia não entra na conferência estrita (o pacote só confere o treino; a dieta é um documento à parte)', () => {
    const p = salvo();
    p.pacote.dieta = { conteudo: { refeicoes: [], variacoes: [{ uid: 'v', rotulo: 'Zero carbo', dias: [2, 4, 6], refeicoes: [] }] } };
    expect(pacoteNoFormatoAtual(p)).toBe(true);
  });

  it('aceita as alternativas do exercício (até 3) e confere o formato delas, estritamente', () => {
    const com = (alternativas: unknown) => {
      const p = salvo();
      p.pacote.treino.conteudo.sessoes[0].exercicios[0].alternativas = alternativas;
      return p;
    };
    const alt = (n: number, extra: Record<string, unknown> = {}) => ({ exercicioId: `x${n}`, nome: `Alternativa ${n}`, videoUrl: null, ...extra });
    expect(pacoteNoFormatoAtual(com([alt(1), alt(2, { videoUrl: 'https://exemplo.com/v' }), alt(3)]))).toBe(true);
    // A API omite a lista vazia, mas o pacote salvo por um app mais novo ou um servidor que mande `null` continua legível.
    expect(pacoteNoFormatoAtual(com(undefined))).toBe(true);
    expect(pacoteNoFormatoAtual(com(null))).toBe(true);
    expect(pacoteNoFormatoAtual(com([alt(1), alt(2), alt(3), alt(4)]))).toBe(false);
    expect(pacoteNoFormatoAtual(com('x'))).toBe(false);
    expect(pacoteNoFormatoAtual(com([alt(1, { extra: 1 })]))).toBe(false);
    expect(pacoteNoFormatoAtual(com([alt(1, { exercicioId: null })]))).toBe(false);
    expect(pacoteNoFormatoAtual(com([alt(1, { exercicioId: '' })]))).toBe(false);
    expect(pacoteNoFormatoAtual(com([alt(1, { nome: 3 })]))).toBe(false);
    expect(pacoteNoFormatoAtual(com([alt(1, { videoUrl: 3 })]))).toBe(false);
    expect(pacoteNoFormatoAtual(com(['x']))).toBe(false);
  });

  it('recusa o que não é pacote', () => {
    for (const ruim of [null, 'x', [], {}, { salvoEm: 1, pacote: {} }, { salvoEm: 'x', pacote: { configuracao: {} } }]) expect(pacoteNoFormatoAtual(ruim)).toBe(false);
  });

  it('recusa a série do formato antigo (intensidade, tipo em texto sem os campos novos)', () => {
    const p = salvo();
    const s = p.pacote.treino.conteudo.sessoes[0].exercicios[0].series[0];
    delete s.carga;
    s.intensidade = { modo: 'CARGA_TRABALHO', rir: 1 };
    expect(pacoteNoFormatoAtual(p)).toBe(false);
  });

  it('recusa campo desconhecido na série, no esforço, na técnica e no cardio (a carga é a única parte tolerante)', () => {
    const alterar = (fn: (series: Record<string, any>[]) => void) => {
      const p = salvo();
      fn(p.pacote.treino.conteudo.sessoes[0].exercicios[0].series);
      return p;
    };
    expect(pacoteNoFormatoAtual(alterar((s) => (s[0].alvoTexto = 'x')))).toBe(false);
    expect(pacoteNoFormatoAtual(alterar((s) => (s[0].esforco.extra = 1)))).toBe(false);
    expect(pacoteNoFormatoAtual(alterar((s) => (s[2].tecnica.extra = 1)))).toBe(false);
    const c = salvo();
    c.pacote.treino.conteudo.sessoes[0].exercicios[2].series[0].cardio.extra = 1;
    expect(pacoteNoFormatoAtual(c)).toBe(false);
  });

  it('aceita o cardio intervalado novo (D16) e confere os enums e os tipos dele, estritamente', () => {
    const com = (cardio: Record<string, unknown>) => {
      const p = salvo();
      p.pacote.treino.conteudo.sessoes[0].exercicios[2].series[0].cardio = cardio;
      return p;
    };
    // O bloco SIT do contrato (docs/planos/cardio-e-hiit.md, seção a).
    const sit = {
      modo: 'INTERVALADO', protocolo: 'SIT', duracaoMin: null, distanciaKm: null, ritmo: null, zona: null, esforcoMaximo: true,
      aquecimentoSeg: 240, desaquecimentoSeg: 180, recuperacaoTipo: 'PASSIVA', intervalos: { trabalhoSeg: 30, descansoSeg: 180, voltas: 6 },
    };
    expect(pacoteNoFormatoAtual(com(sit))).toBe(true);
    // O contínuo (sem as chaves novas) e o modo explícito continuam valendo.
    expect(pacoteNoFormatoAtual(com({ duracaoMin: 10, distanciaKm: null, ritmo: null, zona: 2, intervalos: null }))).toBe(true);
    expect(pacoteNoFormatoAtual(com({ ...sit, modo: 'CONTINUO', protocolo: null, recuperacaoTipo: null, esforcoMaximo: null }))).toBe(true);
    for (const ruim of [
      { modo: 'TABATA' }, { protocolo: 'EMOM' }, { recuperacaoTipo: 'LEVE' }, { esforcoMaximo: 'sim' },
      { aquecimentoSeg: '240' }, { desaquecimentoSeg: '3 min' }, { chaveNova: 1 },
    ]) expect(pacoteNoFormatoAtual(com({ ...sit, ...ruim }))).toBe(false);
  });

  it('recusa técnica, papel e região fora da lista, e números que não são números', () => {
    const q = salvo();
    q.pacote.treino.conteudo.sessoes[0].exercicios[0].series[2].tecnica.tipo = 'OUTRA';
    expect(pacoteNoFormatoAtual(q)).toBe(false);
    const r = salvo();
    r.pacote.treino.conteudo.sessoes[0].exercicios[0].series[0].repsMin = '3';
    expect(pacoteNoFormatoAtual(r)).toBe(false);
    const t = salvo();
    t.pacote.treino.conteudo.metodologia.configuracao.tipos[0].papel = 'QUALQUER';
    expect(pacoteNoFormatoAtual(t)).toBe(false);
  });

  describe('forma de carga que o app não conhece (pacote de um treinador mais novo que o app instalado)', () => {
    const primeiraSerie = (p: Record<string, any>) => p.pacote.treino.conteudo.sessoes[0].exercicios[0].series[0];

    it('modo desconhecido e chave nova dentro da carga NÃO invalidam o pacote', () => {
      const p = salvo();
      primeiraSerie(p).carga.modo = 'MODO_QUE_NAO_EXISTE';
      primeiraSerie(p).carga.chaveNova = { qualquer: 'coisa' };
      expect(pacoteNoFormatoAtual(p)).toBe(true);
    });

    it('vale também na carga padrão da metodologia', () => {
      const p = salvo();
      const tipo = p.pacote.treino.conteudo.metodologia.configuracao.tipos[0];
      tipo.cargaPadrao = { modo: 'MODO_QUE_NAO_EXISTE', chaveNova: 1 };
      expect(pacoteNoFormatoAtual(p)).toBe(true);
    });

    it('os números que o app conhece continuam conferidos', () => {
      for (const ruim of [{ valorKg: '10' }, { percentualMin: '80' }, { percentualMax: NaN }, { kgMin: '2' }, { kgMax: Infinity }]) {
        const p = salvo();
        primeiraSerie(p).carga = { modo: 'MODO_QUE_NAO_EXISTE', ...ruim };
        expect(pacoteNoFormatoAtual(p)).toBe(false);
      }
    });

    it('o modo precisa existir e ser texto (carga sem modo ou com modo numérico não é uma forma nova, é formato errado)', () => {
      for (const modo of [undefined, 3, '', null]) {
        const p = salvo();
        primeiraSerie(p).carga = { modo, percentualMin: null };
        expect(pacoteNoFormatoAtual(p)).toBe(false);
      }
    });

    it('erro de formato fora da carga continua recusando o pacote, mesmo com a carga nova', () => {
      const p = salvo();
      primeiraSerie(p).carga.modo = 'MODO_QUE_NAO_EXISTE';
      primeiraSerie(p).campoQueNaoExiste = 'x';
      expect(pacoteNoFormatoAtual(p)).toBe(false);
    });

    it('a carga da etapa (bloco do Cluster, retomada) segue estrita', () => {
      const p = salvo();
      p.pacote.treino.conteudo.sessoes[0].exercicios[0].series[2].tecnica.cargasDosBlocos = [{ modo: 'MODO_QUE_NAO_EXISTE', percentual: null }];
      expect(pacoteNoFormatoAtual(p)).toBe(false);
    });
  });

  it('grupo da sessão: exigido e conferido', () => {
    const p = salvo();
    delete p.pacote.treino.conteudo.sessoes[0].grupos;
    expect(pacoteNoFormatoAtual(p)).toBe(false);
    const q = salvo();
    q.pacote.treino.conteudo.sessoes[0].grupos[0].tecnica = 'OUTRO';
    expect(pacoteNoFormatoAtual(q)).toBe(false);
    const r = salvo();
    r.pacote.treino.conteudo.sessoes[0].exercicios[0].juntoComAnterior = true;
    expect(pacoteNoFormatoAtual(r)).toBe(false);
  });

  it('equipamento do exercício (copiado da biblioteca): ausente, nulo e texto aceitos; outro tipo, recusado', () => {
    const com = (valor: unknown) => {
      const p = salvo();
      p.pacote.treino.conteudo.sessoes[0].exercicios[0].equipamento = valor;
      return p;
    };
    expect(pacoteNoFormatoAtual(salvo())).toBe(true);
    expect(pacoteNoFormatoAtual(com(null))).toBe(true);
    expect(pacoteNoFormatoAtual(com('Máquina de remada'))).toBe(true);
    expect(pacoteNoFormatoAtual(com(3))).toBe(false);
    expect(pacoteNoFormatoAtual(com({ nome: 'x' }))).toBe(false);
  });

  it('cor do tipo de série (escolhida pelo treinador): ausente, nula e texto aceitos; outro tipo, recusado', () => {
    const tipos = (p: Record<string, any>) => p.pacote.treino.conteudo.metodologia.configuracao.tipos;
    const comHex = salvo();
    tipos(comHex)[0].cor = '#1A2B3C';
    expect(pacoteNoFormatoAtual(comHex)).toBe(true);
    const nula = salvo();
    tipos(nula)[0].cor = null;
    expect(pacoteNoFormatoAtual(nula)).toBe(true);
    const numero = salvo();
    tipos(numero)[0].cor = 123;
    expect(pacoteNoFormatoAtual(numero)).toBe(false);
  });

  it('a metodologia do formato antigo é recusada: tipos sem código e sem combinações', () => {
    const semCodigo = salvo();
    delete semCodigo.pacote.treino.conteudo.metodologia.configuracao.tipos[0].codigo;
    expect(pacoteNoFormatoAtual(semCodigo)).toBe(false);
    const antiga = salvo();
    const conf = antiga.pacote.treino.conteudo.metodologia.configuracao;
    conf.tipos[0].intensidadePadrao = null;
    expect(pacoteNoFormatoAtual(antiga)).toBe(false);
    const semCombinacoes = salvo();
    // A API sempre devolve as sete; sem o campo, a lista não é a atual (campo desconhecido ou ausente é recusado pelo `lista`).
    semCombinacoes.pacote.treino.conteudo.metodologia.configuracao.combinacoes = undefined;
    expect(pacoteNoFormatoAtual(semCombinacoes)).toBe(false);
  });

  it('o pacote da configuração precisa trazer o rótulo da série de trabalho e o arredondamento', () => {
    const p = salvo();
    delete p.pacote.configuracao.tipoTrabalho;
    expect(pacoteNoFormatoAtual(p)).toBe(false);
    const q = salvo();
    q.pacote.configuracao.arredondamentoKg = '0.5';
    expect(pacoteNoFormatoAtual(q)).toBe(false);
  });

  it('recordes pessoais (Engajamento 0.2): ausentes aceitos; presentes, conferidos', () => {
    const p = salvo();
    p.pacote.recordes = { ate: '2026-10-22', exercicios: { x1: { maiorCarga: 70, maiorVolume: 720, repeticoesPorCarga: [{ carga: 60, repeticoes: 12 }] } } };
    expect(pacoteNoFormatoAtual(p)).toBe(true);
    const vazio = salvo();
    vazio.pacote.recordes = { ate: '2026-10-22', exercicios: {} };
    expect(pacoteNoFormatoAtual(vazio)).toBe(true);
    for (const ruim of [
      { exercicios: {} },
      { ate: '2026-10-22', exercicios: [] },
      { ate: '2026-10-22', exercicios: { x1: { maiorCarga: '70', maiorVolume: 720, repeticoesPorCarga: [] } } },
      { ate: '2026-10-22', exercicios: { x1: { maiorCarga: 70, maiorVolume: 720, repeticoesPorCarga: [{ carga: 60 }] } } },
    ]) {
      const q = salvo();
      q.pacote.recordes = ruim;
      expect(pacoteNoFormatoAtual(q)).toBe(false);
    }
  });
  it('coluna "Anterior" (Engajamento 0.3): ausente aceita; presente, conferida', () => {
    const p = salvo();
    p.pacote.anteriores = {
      ate: '2026-10-22',
      exercicios: {
        x1: {
          data: '2026-10-20',
          series: [
            { tipo: 'WORKING', ordem: 1, carga: 60, repeticoes: 8, etapas: null },
            { tipo: 'WORKING', ordem: 2, carga: null, repeticoes: null, etapas: [{ posicao: 1, repeticoes: 4, carga: 40, situacao: 'FEITA' }] },
          ],
        },
      },
    };
    expect(pacoteNoFormatoAtual(p)).toBe(true);
    for (const ruim of [
      { exercicios: {} },
      { ate: '2026-10-22', exercicios: [] },
      { ate: '2026-10-22', exercicios: { x1: { series: [] } } },
      { ate: '2026-10-22', exercicios: { x1: { data: '2026-10-20', series: [{ tipo: 'WORKING', carga: 60, repeticoes: 8, etapas: null }] } } },
      { ate: '2026-10-22', exercicios: { x1: { data: '2026-10-20', series: [{ tipo: 'WORKING', ordem: 1, carga: '60', repeticoes: 8, etapas: null }] } } },
    ]) {
      const q = salvo();
      q.pacote.anteriores = ruim;
      expect(pacoteNoFormatoAtual(q)).toBe(false);
    }
  });
  it('perfil de resistência prescrito: aceito no exercício e na série, com o que vier dentro; texto no lugar do objeto recusa', () => {
    const com = (valor: unknown) => {
      const p = salvo();
      const e = p.pacote.treino.conteudo.sessoes[0].exercicios[0];
      e.perfilDeResistencia = valor;
      e.series[0].perfilDeResistencia = valor;
      return p;
    };
    expect(pacoteNoFormatoAtual(com({ divisao: [{ nome: 'Em cima', percentual: 100 }], chaveNova: 1 }))).toBe(true);
    // O app que já está no aparelho recebe a máquina com outro número de pontos sem recusar o plano.
    for (const n of [2, 4, 6]) expect(pacoteNoFormatoAtual(com({ divisao: Array.from({ length: n }, (_, i) => ({ nome: `Ponto ${i + 1}` })) }))).toBe(true);
    expect(pacoteNoFormatoAtual(com(null))).toBe(true);
    expect(pacoteNoFormatoAtual(com('3'))).toBe(false);
  });
});
