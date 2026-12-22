import {
  aparelhosDoExercicio, APARELHOS_MAXIMO, arquivarAparelho, comAnilha, lembrarMontagem, lerMontagem, montagemDaSerie, normalizarAparelhos, subtotalDoLado,
  textoDaMontagem, totalDaMontagem, ultimaMontagemDe, formularioDaMontagem, montagemDoFormulario, suporteNovo, type Aparelho, type MontagemDoAparelho, type SuporteDeAnilhas,
} from './aparelho';

const suporte = (nome: string, kg: number, quantidade = 1): SuporteDeAnilhas => ({ nome, anilhas: [{ kg, quantidade }] });
const LADO = [suporte('Superior', 20), suporte('Central', 20), { nome: 'Inferior', anilhas: [{ kg: 10, quantidade: 1 }, { kg: 5, quantidade: 1 }, { kg: 2.5, quantidade: 1 }] }];
const montagem = (parcial: Partial<MontagemDoAparelho> = {}): MontagemDoAparelho => ({
  aparelhoId: 'a1', apelido: 'Inclinado A', ajustes: [{ nome: 'Banco', posicao: 4, limite: 8 }, { nome: 'Encosto', posicao: 2, limite: 3 }], esquerdo: LADO, direito: LADO, ...parcial,
});
const pino = montagem({ esquerdo: [], direito: [] });

describe('montagem do aparelho', () => {
  it('soma cada lado e o total (20 + 20 + 17,5 = 57,5 por lado)', () => {
    expect(subtotalDoLado(LADO)).toBe(57.5);
    expect(totalDaMontagem(montagem())).toBe(115);
    expect(textoDaMontagem(montagem())).toBe('Inclinado A · Banco 4/8 · Encosto 2/3 · 57,5 kg por lado');
  });

  it('um lado só: não infere o outro; lados diferentes aparecem os dois', () => {
    const um = montagem({ direito: [] });
    expect(totalDaMontagem(um)).toBeNull();
    expect(textoDaMontagem(um)).toContain('só o lado esquerdo: 57,5 kg');
    const dois = montagem({ ajustes: [], direito: [suporte('Superior', 20, 2)] });
    expect(totalDaMontagem(dois)).toBe(97.5);
    expect(textoDaMontagem(dois)).toBe('Inclinado A · esquerdo 57,5 kg, direito 40 kg');
  });

  it('sem anilhas (pino) não diz nada de lado', () => {
    expect(totalDaMontagem(pino)).toBeNull();
    expect(textoDaMontagem(pino)).toBe('Inclinado A · Banco 4/8 · Encosto 2/3');
  });

  it('a distribuição só fica com a carga igual ao total, fora de placas e de carga extra', () => {
    expect(montagemDaSerie(montagem(), { carga: 115 })).toEqual(montagem());
    expect(montagemDaSerie(montagem(), { carga: 120 })).toEqual(pino);
    expect(montagemDaSerie(montagem(), { carga: null })).toEqual(pino);
    expect(montagemDaSerie(montagem(), { carga: 115, semAnilhas: true })).toEqual(pino);
    expect(montagemDaSerie(montagem({ direito: [] }), { carga: 100 })).toEqual(montagem({ direito: [] }));
    expect(montagemDaSerie(null, { carga: 100 })).toBeNull();
  });

  it('lê o guardado (texto ou objeto) e descarta lixo', () => {
    expect(lerMontagem(JSON.stringify(montagem()))).toEqual(montagem());
    for (const lixo of [null, '{', 'x', [], {}, { ...montagem(), apelido: ' ' }, { ...montagem(), ajustes: [{ nome: 'Banco', posicao: 9, limite: 8 }] },
      { ...montagem(), esquerdo: [suporte('S', 0)] }, { ...montagem(), esquerdo: [suporte('S', 20, 21)] }, { ...montagem(), esquerdo: [suporte('S', 1000, 3)] },
      { ...montagem(), esquerdo: [{ nome: 'S', anilhas: [] }] }]) {
      expect(lerMontagem(lixo)).toBeNull();
    }
  });

  it('toque na anilha soma e tira; zerada sai', () => {
    const s = comAnilha(comAnilha(suporte('S', 20), 20, 1), 5, 1);
    expect(s.anilhas).toEqual([{ kg: 20, quantidade: 2 }, { kg: 5, quantidade: 1 }]);
    expect(comAnilha(s, 5, -1).anilhas).toEqual([{ kg: 20, quantidade: 2 }]);
  });
});

describe('folha do aparelho', () => {
  it('ida e volta; linha de ajuste vazia e suporte sem anilha saem', () => {
    const f = formularioDaMontagem(montagem());
    expect(f.comAnilhas).toBe(true);
    f.ajustes.push({ nome: '', posicao: null, limite: null });
    f.esquerdo.push(suporteNovo(f.esquerdo));
    expect(montagemDoFormulario(f, 'a1')).toEqual({ montagem: montagem(), erros: {} });
  });

  it('em branco começa em "Pino + extra" e pede o apelido; em placas as anilhas não valem', () => {
    const f = formularioDaMontagem(null);
    expect(f.comAnilhas).toBe(false);
    expect(montagemDoFormulario(f, 'x').erros.apelido).toBeDefined();
    expect(montagemDoFormulario({ ...f, apelido: ' Janela ' }, 'x').montagem).toEqual({ aparelhoId: 'x', apelido: 'Janela', ajustes: [], esquerdo: [], direito: [] });
    expect(formularioDaMontagem(montagem(), true).comAnilhas).toBe(false);
  });

  it('erros de ajuste e de anilhas; um lado só continua um lado só', () => {
    const f = { ...formularioDaMontagem(null), apelido: 'A', ajustes: [{ nome: 'Banco', posicao: null, limite: 8 }], comAnilhas: true };
    expect(montagemDoFormulario(f, 'x').erros).toEqual({ ajustes: expect.any(String), anilhas: expect.any(String) });
    const um = montagemDoFormulario({ ...f, ajustes: [], esquerdo: [suporte(' ', 20)] }, 'x').montagem!;
    expect(um.esquerdo).toEqual([suporte('Suporte 1', 20)]);
    expect(um.direito).toEqual([]);
  });
});

describe('aparelhos do aluno', () => {
  const b = montagem({ aparelhoId: 'b1', apelido: 'Inclinado B', ajustes: [{ nome: 'Banco', posicao: 1, limite: null }] });
  let aparelhos: Aparelho[] = [];
  aparelhos = lembrarMontagem(aparelhos, 'sup', montagem(), '2026-10-19', '2026-10-19T10:00:00.000Z');
  aparelhos = lembrarMontagem(aparelhos, 'sup', b, '2026-10-19', '2026-10-19T11:00:00.000Z');

  it('volta a última confirmada do exercício, e a de cada aparelho', () => {
    expect(ultimaMontagemDe(aparelhos, 'sup')).toEqual(b);
    expect(aparelhosDoExercicio(aparelhos, 'sup').map((a) => a.id)).toEqual(['b1', 'a1']);
    expect(aparelhos.find((a) => a.id === 'a1')!.ultimas.sup!.montagem).toEqual(montagem());
    expect(ultimaMontagemDe(aparelhos, 'outro')).toBeNull();
  });

  it('registro atrasado (data anterior) não substitui o mais recente', () => {
    const atrasado = lembrarMontagem(aparelhos, 'sup', { ...b, ajustes: [] }, '2026-10-12', '2026-10-25T00:00:00.000Z');
    expect(ultimaMontagemDe(atrasado, 'sup')).toEqual(b);
  });

  it('renomear vale para a lista; arquivar tira sem apagar; reusar o id traz de volta', () => {
    const renomeado = lembrarMontagem(aparelhos, 'sup', { ...b, apelido: 'Janela' }, '2026-10-19', '2026-10-19T12:00:00.000Z');
    expect(ultimaMontagemDe(renomeado, 'sup')!.apelido).toBe('Janela');
    const arquivado = arquivarAparelho(aparelhos, 'b1');
    expect(ultimaMontagemDe(arquivado, 'sup')).toEqual(montagem());
    expect(arquivado).toHaveLength(2);
    expect(ultimaMontagemDe(lembrarMontagem(arquivado, 'sup', b, '2026-10-20', 'z'), 'sup')).toEqual(b);
  });

  it('o que veio do aparelho é conferido e tem teto', () => {
    expect(normalizarAparelhos(JSON.parse(JSON.stringify(aparelhos)))).toEqual(aparelhos);
    expect(normalizarAparelhos('lixo')).toEqual([]);
    expect(normalizarAparelhos([{ id: 'x' }, { id: 'y', apelido: 'Y', ultimas: { sup: { data: '2026-01-01', em: 'a', montagem: {} } } }])).toEqual([{ id: 'y', apelido: 'Y', arquivado: false, ultimas: {} }]);
    let cheio: Aparelho[] = [];
    for (let i = 0; i <= APARELHOS_MAXIMO; i++) cheio = lembrarMontagem(cheio, 'sup', montagem({ aparelhoId: `id${i}` }), '2026-10-19', String(i).padStart(3, '0'));
    expect(cheio).toHaveLength(APARELHOS_MAXIMO);
    expect(cheio.some((a) => a.id === `id${APARELHOS_MAXIMO}`)).toBe(true);
  });
});
