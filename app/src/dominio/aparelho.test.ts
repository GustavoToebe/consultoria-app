import {
  aparelhosDoExercicio, APARELHOS_MAXIMO, arquivarAparelho, comAnilha, lembrarMontagem, lerMontagem, montagemDaSerie, normalizarAparelhos, subtotalDoLado,
  textoDaMontagem, totalDaMontagem, ultimaMontagemDe, chaveDoRecorde, grupoDaMontagem, resumoDasAnilhas, comCadastro, mudancaDePosicao, perfilNovo, formularioDaMontagem, montagemDoFormulario, semAparelho, suporteNovo,
  comMaisUmaPosicao, perfisDoFormulario, posicaoQueFica, posicoesUsadas, type Aparelho, type MontagemDoAparelho, type PerfilDeResistencia, type SuporteDeAnilhas,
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
    expect(textoDaMontagem(montagem())).toBe('Inclinado A · Banco 4/8 · Encosto 2/3 · 57,5\u00a0kg por lado • 115\u00a0kg de anilhas');
  });

  it('um lado só: não infere o outro; lados diferentes aparecem os dois', () => {
    const um = montagem({ direito: [] });
    expect(totalDaMontagem(um)).toBeNull();
    expect(textoDaMontagem(um)).toContain('só o lado esquerdo: 57,5\u00a0kg');
    const dois = montagem({ ajustes: [], direito: [suporte('Superior', 20, 2)] });
    expect(totalDaMontagem(dois)).toBe(97.5);
    expect(textoDaMontagem(dois)).toBe('Inclinado A · esquerdo 57,5\u00a0kg, direito 40\u00a0kg • 97,5\u00a0kg de anilhas');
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
    expect(semAparelho({ ...f, perfis: [{ id: 'p1', rotulo: '1' }] })).toBe(false);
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

describe('perfil de resistência (seletor)', () => {
  const com = (id: string, rotulo: string) => montagem({ esquerdo: [], direito: [], perfil: { id, rotulo } });
  const lista = (rotulo: string): Aparelho[] => [{ id: 'a1', apelido: 'Inclinado A', arquivado: false, perfis: [{ id: 'p5', rotulo }], ultimas: {} }];

  it('vai no texto e na leitura; fora da regra derruba a montagem; sem posição, nada muda', () => {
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

  it('o cadastro guarda as posições; renomear muda a sugestão, não a série registrada', () => {
    const registrada = com('p5', '5');
    const [a] = lembrarMontagem([], 'e', registrada, '2026-10-19', 'x', [{ id: 'p5', rotulo: '5' }, { id: 'p3', rotulo: '3' }]);
    expect(a!.perfis).toHaveLength(2);
    expect(a!.ultimas.e!.montagem.perfil).toEqual({ id: 'p5', rotulo: '5' });
    expect(comCadastro(registrada, lista('Alongado')).perfil?.rotulo).toBe('Alongado');
    expect(registrada.perfil?.rotulo).toBe('5');
    // Tirada do cadastro: não volta na sugestão.
    expect(comCadastro(com('p9', '9'), lista('5')).perfil).toBeUndefined();
    expect(normalizarAparelhos(lista('5'))).toEqual(lista('5'));
  });

  it('a folha abre na última posição, deixa trocar e não numera repetido', () => {
    const f = formularioDaMontagem(com('p5', '5'), false, [{ id: 'p3', rotulo: '3' }]);
    expect(f.perfilId).toBe('p5');
    expect(f.perfis.map((p) => p.id)).toEqual(['p3', 'p5']);
    expect(montagemDoFormulario({ ...f, perfilId: 'p3' }, 'a1').montagem?.perfil).toEqual({ id: 'p3', rotulo: '3' });
    expect(montagemDoFormulario({ ...f, perfilId: null }, 'a1').montagem).not.toHaveProperty('perfil');
    expect(perfilNovo([{ id: 'a', rotulo: '2' }], 'b')).toEqual({ id: 'b', rotulo: '3' });
  });

  it('dar nome é opcional: apagar o nome volta ao número, e a posição nunca sai do cadastro', () => {
    const f = { ...formularioDaMontagem(null), perfis: [{ id: 'a', rotulo: ' ' }, { id: 'b', rotulo: ' Leve ' }, { id: 'c', rotulo: '' }] };
    expect(perfisDoFormulario(f)).toEqual([{ id: 'a', rotulo: '1' }, { id: 'b', rotulo: 'Leve' }, { id: 'c', rotulo: '3' }]);
    // O número já é o nome de outra: o próximo livre.
    expect(perfisDoFormulario({ ...f, perfis: [{ id: 'a', rotulo: '' }, { id: 'b', rotulo: '' }, { id: 'c', rotulo: '1' }] }).map((p) => p.rotulo)).toEqual(['2', '3', '1']);
  });

  it('posições usadas: a última de cada exercício, os registros e os recordes, só desta máquina; sem recordes não dá para saber', () => {
    const aparelhos: Aparelho[] = [{ id: 'a1', apelido: 'A', arquivado: false, ultimas: { outro: { montagem: com('p1', '1'), data: '2026-10-01', em: 'x' } } }];
    const montagens = [com('p3', '3'), null, 'lixo', { ...com('p4', '4'), aparelhoId: 'a2' }, pino];
    const recordes = { 'e|a1|p5': {}, 'e|a1': {}, e: {}, 'e|a2|p6': {} };
    expect([...posicoesUsadas('a1', { aparelhos, montagens, recordes })!].sort()).toEqual(['p1', 'p3', 'p5']);
    expect(posicoesUsadas('a1', { aparelhos, montagens, recordes: undefined })).toBeNull();
  });

  it('diminuir para na posição que um registro usa; a que saiu volta com o mesmo id', () => {
    const [p1, p2, p3] = ['1', '2', '3'].map((n) => ({ id: `p${n}`, rotulo: n })) as [PerfilDeResistencia, PerfilDeResistencia, PerfilDeResistencia];
    const salvas = [p1, { ...p2, rotulo: 'Pesada' }, p3];
    expect(posicaoQueFica(salvas, salvas, new Set(['p2']))).toBeNull();
    expect(posicaoQueFica(salvas.slice(0, 2), salvas, new Set(['p2']))?.rotulo).toBe('Pesada');
    // Sem saber o que foi usado, a salva fica; a criada agora sai.
    expect(posicaoQueFica(salvas, salvas, null)).toEqual(p3);
    expect(posicaoQueFica([...salvas, { id: 'nova', rotulo: '4' }], salvas, null)).toBeNull();
    expect(posicaoQueFica([], salvas, null)).toBeNull();
    expect(comMaisUmaPosicao([p1], salvas, 'nova')).toEqual([p1, salvas[1]]);
    expect(comMaisUmaPosicao(salvas, salvas, 'nova').at(-1)).toEqual({ id: 'nova', rotulo: '4' });
    expect(comMaisUmaPosicao([], [], 'nova')).toEqual([{ id: 'nova', rotulo: '1' }]);
  });

  it('sinaliza a mudança de posição só no mesmo aparelho', () => {
    expect(mudancaDePosicao(com('p3', '3'), com('p5', '5'))).toBe('Posição diferente da última vez (era Perfil 5).');
    expect(mudancaDePosicao(com('p5', '5'), com('p5', '5'))).toBeNull();
    expect(mudancaDePosicao({ ...com('p3', '3'), aparelhoId: 'a2' }, com('p5', '5'))).toBeNull();
    expect(mudancaDePosicao(com('p3', '3'), pino)).toBeNull();
  });
});
