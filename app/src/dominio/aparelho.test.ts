import {
  aparelhosDoExercicio, APARELHOS_MAXIMO, arquivarAparelho, comAnilha, lembrarMontagem, lerMontagem, montagemDaSerie, normalizarAparelhos, subtotalDoLado,
  textoDaMontagem, totalDaMontagem, ultimaMontagemDe, chaveDoRecorde, grupoDaMontagem, resumoDasAnilhas, comCadastro, formularioDaMontagem, montagemDoFormulario, semAparelho, suporteNovo,
  partesDosLados, semPosicao, type Aparelho, type MontagemDoAparelho, type SuporteDeAnilhas,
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
    expect(textoDaMontagem(montagem())).toBe('Inclinado A · Banco 4/8 · Encosto 2/3 · Cada lado: 20\u00a0kg superior · 20\u00a0kg central · 17,5\u00a0kg inferior • 115\u00a0kg de anilhas');
  });

  it('um lado só: não infere o outro; lados diferentes aparecem os dois', () => {
    const um = montagem({ direito: [] });
    expect(totalDaMontagem(um)).toBeNull();
    expect(textoDaMontagem(um)).toContain('só o lado esquerdo: 20\u00a0kg superior · 20\u00a0kg central · 17,5\u00a0kg inferior');
    const dois = montagem({ ajustes: [], direito: [suporte('Superior', 20, 2)] });
    expect(totalDaMontagem(dois)).toBe(97.5);
    expect(textoDaMontagem(dois)).toBe('Inclinado A · lado esquerdo: 20\u00a0kg superior · 20\u00a0kg central · 17,5\u00a0kg inferior, lado direito: 40\u00a0kg superior • 97,5\u00a0kg de anilhas');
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
  it('sem nada do aparelho a folha pode gravar só a carga; ajuste, posição ou anilhas por lado pedem o apelido', () => {
    const f = formularioDaMontagem(null);
    expect(semAparelho({ ...f, ajustes: [{ nome: '', posicao: null, limite: null }] })).toBe(true);
    expect(semAparelho({ ...f, apelido: 'A' })).toBe(false);
    expect(semAparelho({ ...f, ajustes: [{ nome: 'Banco', posicao: null, limite: null }] })).toBe(false);
    expect(semAparelho({ ...f, comAnilhas: true })).toBe(false);
  });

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

describe('total das anilhas', () => {
  const lado = (...kg: number[]) => [{ nome: 'Suporte 1', anilhas: kg.map((k) => ({ kg: k, quantidade: 1 })) }];
  const com = (e: number[], d: number[]) => montagem({ esquerdo: e.length ? lado(...e) : [], direito: d.length ? lado(...d) : [] });

  it('lados iguais, um lado só e assimetria', () => {
    expect(resumoDasAnilhas(com([20, 20, 17.5], [20, 20, 17.5]))).toMatchObject({ total: 115, assimetrico: false, texto: '57,5\u00a0kg por lado • 115\u00a0kg de anilhas' });
    expect(resumoDasAnilhas(com([20], []))).toEqual({ esquerdo: 20, direito: null, total: null, assimetrico: false, texto: 'só o lado esquerdo: 20\u00a0kg' });
    expect(resumoDasAnilhas(com([20], [17.5]))).toMatchObject({ total: 37.5, assimetrico: true, texto: 'esquerdo 20\u00a0kg, direito 17,5\u00a0kg • 37,5\u00a0kg de anilhas' });
    expect(resumoDasAnilhas(com([], []))).toBeNull();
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
    // Lista cheia: o novo não entra (o servidor recusaria) e nada é descartado.
    let cheio: Aparelho[] = [];
    for (let i = 0; i <= APARELHOS_MAXIMO; i++) cheio = lembrarMontagem(cheio, 'sup', montagem({ aparelhoId: `id${i}` }), '2026-10-19', String(i).padStart(3, '0'));
    expect(cheio).toHaveLength(APARELHOS_MAXIMO);
    expect(cheio.some((a) => a.id === 'id0')).toBe(true);
    expect(cheio.some((a) => a.id === `id${APARELHOS_MAXIMO}`)).toBe(false);
  });
});

/** A alavanca saiu das telas em 30/12; o que já foi registrado com ela continua. */
describe('registro antigo com a posição da alavanca', () => {
  const com = (id: string, rotulo: string) => montagem({ esquerdo: [], direito: [], perfil: { id, rotulo } });
  const lista = (rotulo: string): Aparelho[] => [{ id: 'a1', apelido: 'Inclinado A', arquivado: false, perfis: [{ id: 'p5', rotulo }], ultimas: {} }];

  it('continua no texto, na leitura e no grupo dele', () => {
    expect(textoDaMontagem(com('p5', '5'))).toBe('Inclinado A · Banco 4/8 · Encosto 2/3 · Perfil 5');
    expect(lerMontagem(JSON.stringify(com('p5', '5')))).toEqual(com('p5', '5'));
    expect(lerMontagem({ ...pino, perfil: null })).toEqual(pino);
    expect(lerMontagem(com('p5', 'x'.repeat(21)))).toBeNull();
    // Aparelho e posição; aparelho sem posição; sem montagem (sem identificação).
    expect(chaveDoRecorde('e', com('p5', '5'))).toBe('e|a1|p5');
    expect(chaveDoRecorde('e', pino)).toBe('e|a1');
    expect(chaveDoRecorde('e', null)).toBe('e');
    expect(grupoDaMontagem(null)).toBeUndefined();
  });

  it('o cadastro antigo não perde as posições, e a máquina nova não ganha nenhuma', () => {
    const antiga = lista('5');
    const [a] = lembrarMontagem(antiga, 'e', pino, '2026-10-19', 'x');
    expect(a!.perfis).toEqual([{ id: 'p5', rotulo: '5' }]);
    expect(normalizarAparelhos(antiga)).toEqual(antiga);
    expect(lembrarMontagem([], 'e', pino, '2026-10-19', 'x')[0]).not.toHaveProperty('perfis');
    expect(comCadastro(com('p5', '5'), lista('Alongado')).perfil?.rotulo).toBe('Alongado');
    // Fora do cadastro deste celular: o registro mostra a posição que tem.
    expect(comCadastro(com('p9', '9'), lista('5')).perfil?.rotulo).toBe('9');
  });

  it('mudar o banco de um registro antigo não apaga a posição dele', () => {
    const f = formularioDaMontagem(com('p5', '5'));
    f.ajustes[0]!.posicao = 6;
    expect(montagemDoFormulario(f, 'a1').montagem).toEqual({ ...com('p5', '5'), ajustes: [{ nome: 'Banco', posicao: 6, limite: 8 }, { nome: 'Encosto', posicao: 2, limite: 3 }] });
    expect(montagemDoFormulario(formularioDaMontagem(pino), 'a1').montagem).not.toHaveProperty('perfil');
  });

  it('a série nova não herda a posição', () => {
    expect(semPosicao(com('p5', '5'))).toEqual(pino);
    expect(semPosicao(pino)).toBe(pino);
    expect(semPosicao(null)).toBeNull();
    const aparelhos = lembrarMontagem([], 'e', com('p5', '5'), '2026-10-19', 'x');
    expect(ultimaMontagemDe(aparelhos, 'e')).toEqual(pino);
  });
});

it('"Cada lado" e o nome do lado saem separados, para a tela e o PDF darem destaque', () => {
  expect(partesDosLados('Máquina 1 · Cada lado: 10 kg em cima • 20 kg de anilhas')).toEqual([
    { texto: 'Máquina 1 · ', destaque: false }, { texto: 'Cada lado:', destaque: true }, { texto: ' 10 kg em cima • 20 kg de anilhas', destaque: false },
  ]);
  expect(partesDosLados('lado esquerdo: 10 kg em cima, lado direito: 5 kg embaixo').filter((x) => x.destaque).map((x) => x.texto)).toEqual(['lado esquerdo:', 'lado direito:']);
  expect(partesDosLados('20 kg por lado')).toEqual([{ texto: '20 kg por lado', destaque: false }]);
});
