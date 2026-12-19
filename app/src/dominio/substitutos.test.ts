import type { Alimento, ItemDieta } from '../api/tipos';
import { comQuantidadeDigitada, somar } from './dieta';
import { comMedidaCaseira } from './medidaCaseira';
import {
  avisoDeParecido, calcularQuantidadeEquivalente, comNovosSubstitutos, comQuantidadeDoSubstituto, devolverSubstituto, equivalencia, type EscalaEmCurso, escalarNaEdicao,
  escalarSubstitutos, impedimentoDoCandidato, novoSubstituto, rotuloDoAdicionarSubstitutos, semOAlimentoAtual, SUBSTITUTOS_MAXIMO, textoDaSelecaoDeSubstitutos, textoDoSubstituto,
  tituloDosSubstitutos, vagasDeSubstituto,
} from './substitutos';

/** Alimentos e números fictícios (por 100 g). */
const alimento = (id: string, extra: Partial<Alimento> = {}): Alimento => ({
  id, nome: id, baseQuantidade: 100, baseUnidade: 'g', kcal: 150, proteina: 5, carboidrato: 30, gordura: 1,
  gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: null, ...extra,
});
const arroz: ItemDieta = {
  uid: 'i', alimentoId: 'arroz', nome: 'Arroz', quantidade: 100, unidade: 'g', kcal: 128, proteina: 2.5, carboidrato: 28,
  gordura: 0.2, manual: false,
};

describe('substitutos', () => {
  it('o próprio alimento do item sai dos candidatos (e da contagem); parecido de outro id e já adicionado ficam', () => {
    const comUm = { ...arroz, substitutos: [{ alimentoId: 'feijao', nome: 'Feijão', quantidade: 100, unidade: 'g' as const }] };
    const lista = [alimento('arroz'), alimento('arroz-da-casa', { nome: 'Arroz' }), alimento('feijao'), alimento('batata')];
    expect(semOAlimentoAtual(comUm, lista).map((a) => a.id)).toEqual(['arroz-da-casa', 'feijao', 'batata']);
    expect(semOAlimentoAtual(comUm, lista)).toHaveLength(3);
    // Item manual (sem alimento) ou sem item: nada sai.
    expect(semOAlimentoAtual({ alimentoId: null }, lista)).toHaveLength(4);
    expect(semOAlimentoAtual(undefined, lista)).toHaveLength(4);
  });

  it('equivalência pelo carboidrato (o macro escolhido no seletor), arredondada a 5 g', () => {
    // 28 g de carboidrato ÷ (25 g por 100 g) = 112 g → 110 g.
    expect(calcularQuantidadeEquivalente(arroz, alimento('macarrao', { carboidrato: 25 }), 'carboidrato')).toBe(110);
  });

  it('o padrão é a caloria (Saraiva, 18/12): arroz → macarrão, batata e pão dão as mesmas calorias', () => {
    // 128 kcal do arroz ÷ kcal por 100 g de cada um, no passo de 5 g: macarrão 85 g, batata 245 g, pão 50 g.
    const macarrao = alimento('macarrao', { kcal: 150, carboidrato: 31 });
    const batata = alimento('batata', { kcal: 52, carboidrato: 12 });
    const pao = alimento('pao', { kcal: 265, carboidrato: 49 });
    expect(calcularQuantidadeEquivalente(arroz, macarrao)).toBe(85);
    expect(calcularQuantidadeEquivalente(arroz, batata)).toBe(245);
    expect(calcularQuantidadeEquivalente(arroz, pao)).toBe(50); // 48,3 g → 50 g (passo de 5 g)
    for (const a of [macarrao, batata, pao]) {
      const t = equivalencia(arroz, a)!;
      expect(Math.abs(t.valores.kcal! - 128)).toBeLessThan(0.1 * 128);
      expect(t.resto?.nutriente).toBe('kcal');
    }
  });

  it('sem o macro escolhido no substituto não há equivalência (nada de cair em outra base); sem dado nenhum, não inventa', () => {
    expect(calcularQuantidadeEquivalente(arroz, alimento('pao', { carboidrato: null, kcal: 200 }), 'carboidrato')).toBeNull();
    // 128 kcal ÷ (200 kcal por 100 g) = 64 g → 65 g.
    expect(calcularQuantidadeEquivalente(arroz, alimento('pao', { carboidrato: null, kcal: 200 }))).toBe(65);
    expect(calcularQuantidadeEquivalente(arroz, alimento('nada', { kcal: null, proteina: null, carboidrato: null, gordura: null }))).toBeNull();
    expect(calcularQuantidadeEquivalente({ ...arroz, kcal: null, proteina: null, carboidrato: null, gordura: null }, alimento('x'))).toBeNull();
  });

  it('em unidade arredonda a meia unidade e nunca dá zero', () => {
    expect(calcularQuantidadeEquivalente(arroz, alimento('ovo', { baseQuantidade: 1, baseUnidade: 'un', carboidrato: 300 }), 'carboidrato')).toBe(0.5);
  });

  it('novo substituto: a equivalência; sem dado, "—" (não inventa a base do alimento como equivalente)', () => {
    // Mantendo o carboidrato: 110 g de um alimento de 150 kcal por 100 g = 165 kcal gravadas para o aluno ver.
    expect(novoSubstituto(arroz, alimento('macarrao', { carboidrato: 25 }), 'carboidrato')).toEqual({ alimentoId: 'macarrao', nome: 'macarrao', quantidade: 110, unidade: 'g', kcal: 165, proteina: 5.5, carboidrato: 27.5, gordura: 1.1 });
    // Os macros acompanham a quantidade digitada na mesma proporção da kcal.
    expect(comQuantidadeDoSubstituto({ alimentoId: 'm', nome: 'm', quantidade: 110, unidade: 'g', kcal: 165, proteina: 5.5, carboidrato: 27.5, gordura: 1.1 }, 220))
      .toEqual({ alimentoId: 'm', nome: 'm', quantidade: 220, unidade: 'g', kcal: 330, proteina: 11, carboidrato: 55, gordura: 2.2 });
    expect(novoSubstituto(arroz, alimento('nada', { kcal: null, proteina: null, carboidrato: null, gordura: null })).quantidade).toBeNull();
  });

  it('até 6, sem o próprio alimento nem repetido: o impedimento de cada candidato da folha', () => {
    const cheio = { ...arroz, substitutos: Array.from({ length: SUBSTITUTOS_MAXIMO }, (_, n) => ({ alimentoId: `s${n}`, nome: 's', quantidade: 1, unidade: 'g' as const })) };
    expect(impedimentoDoCandidato(arroz, alimento('arroz'), false, 0)).toBe('atual');
    expect(impedimentoDoCandidato(cheio, alimento('novo'), false, 0)).toBe('limite');
    expect(impedimentoDoCandidato({ ...arroz, substitutos: [{ alimentoId: 'm', nome: 'm', quantidade: 1, unidade: 'g' }] }, alimento('m'), false, 0)).toBe('adicionado');
    expect(impedimentoDoCandidato(arroz, alimento('m'), false, 0)).toBeNull();
    // Com 4 já no item cabem 2: marcados 2, o terceiro fica no limite; o marcado sempre pode ser desmarcado.
    const quatro = { ...arroz, substitutos: cheio.substitutos.slice(0, 4) };
    expect(vagasDeSubstituto(quatro)).toBe(2);
    expect(impedimentoDoCandidato(quatro, alimento('x'), false, 2)).toBe('limite');
    expect(impedimentoDoCandidato(quatro, alimento('y'), true, 2)).toBeNull();
    expect(vagasDeSubstituto(cheio)).toBe(0);
    expect(vagasDeSubstituto(arroz)).toBe(6);
  });

  it('textos do bloco e da folha: título, contador e botão', () => {
    expect(tituloDosSubstitutos(4)).toBe('Substitutos · 4 de 6');
    expect(tituloDosSubstitutos(0)).toBe('Substitutos · 0 de 6');
    expect(textoDaSelecaoDeSubstitutos(3, 5)).toBe('3 selecionados · cabem mais 2');
    expect(textoDaSelecaoDeSubstitutos(1, 2)).toBe('1 selecionado · cabe mais 1');
    expect(textoDaSelecaoDeSubstitutos(0, 6)).toBe('Nenhum selecionado · cabem mais 6');
    expect(textoDaSelecaoDeSubstitutos(2, 2)).toBe('2 selecionados · Limite de 6 substitutos');
    expect(rotuloDoAdicionarSubstitutos(3)).toBe('Adicionar 3 substitutos');
    expect(rotuloDoAdicionarSubstitutos(1)).toBe('Adicionar 1 substituto');
    expect(rotuloDoAdicionarSubstitutos(0)).toBe('Adicionar substitutos');
  });

  it('adicionar vários: na ordem da escolha, pelo Manter, sem o próprio nem repetido, até o limite', () => {
    const ja = { alimentoId: 'm', nome: 'm', quantidade: 1, unidade: 'g' as const };
    const item = { ...arroz, substitutos: [ja, ...Array.from({ length: 3 }, (_, n) => ({ ...ja, alimentoId: `s${n}` }))] };
    const batata = alimento('batata', { kcal: 52, carboidrato: 12 });
    const lista = comNovosSubstitutos(item, [batata, alimento('arroz'), alimento('m'), alimento('pao'), alimento('sobra')], 'carboidrato');
    expect(lista.map((s) => s.alimentoId)).toEqual(['m', 's0', 's1', 's2', 'batata', 'pao']);
    // A quantidade é a do Manter escolhido (28 g de carboidrato ÷ 12 por 100 g = 233 g → 235 g).
    expect(lista[4]).toEqual(novoSubstituto(item, batata, 'carboidrato'));
    expect(lista[4].quantidade).toBe(235);
    // Sem Manter, Calorias.
    expect(comNovosSubstitutos(arroz, [batata])[0]).toEqual(novoSubstituto(arroz, batata));
  });

  it('o Desfazer do remover devolve o substituto na posição de antes', () => {
    const s = (id: string) => ({ alimentoId: id, nome: id, quantidade: 100, unidade: 'g' as const });
    expect(devolverSubstituto([s('a'), s('c')], 1, s('b')).map((x) => x.alimentoId)).toEqual(['a', 'b', 'c']);
    expect(devolverSubstituto([s('a')], 4, s('b')).map((x) => x.alimentoId)).toEqual(['a', 'b']);
    expect(devolverSubstituto(Array.from({ length: SUBSTITUTOS_MAXIMO }, (_, n) => s(`x${n}`)), 0, s('b'))).toHaveLength(SUBSTITUTOS_MAXIMO);
  });

  it('parecido: o mesmo alimento ou o mesmo nome (sem acento, caixa nem pontuação) do item ou de outro substituto', () => {
    const s = (id: string | null, nome: string) => ({ alimentoId: id, nome, quantidade: 100, unidade: 'g' as const });
    const subs = [s('arroz', 'Outro nome'), s(null, 'ARROZ'), s('feijao', 'Feijão, cozido'), s(null, 'feijao  cozido'), s('batata', 'Batata')];
    expect(avisoDeParecido(arroz, subs, 0)).toBe('Parecido com o alimento original');
    expect(avisoDeParecido(arroz, subs, 1)).toBe('Parecido com o alimento original');
    expect(avisoDeParecido(arroz, subs, 2)).toBe('Parecido com outro substituto');
    expect(avisoDeParecido(arroz, subs, 3)).toBe('Parecido com outro substituto');
    expect(avisoDeParecido(arroz, subs, 4)).toBeNull();
    // O nome da biblioteca do item também conta (o item pode ter nome de exibição).
    expect(avisoDeParecido({ ...arroz, nome: 'Arroz da casa', nomeBiblioteca: 'Batata' }, subs, 4)).toBe('Parecido com o alimento original');
    // O mesmo critério da folha (19/12): "Pão de forma branco" é parecido com "Pão, trigo, forma, branco".
    const pao = { ...arroz, alimentoId: 'pao', nome: 'Pão, trigo, forma, branco' };
    expect(avisoDeParecido(pao, [s('pao-casa', 'Pão de forma branco')], 0)).toBe('Parecido com o alimento original');
  });

  it('mudar a quantidade do item leva os substitutos na mesma proporção', () => {
    const subs = [{ alimentoId: 'm', nome: 'Macarrão', quantidade: 110, unidade: 'g' as const }];
    expect(escalarSubstitutos(subs, 100, 150)).toEqual([{ ...subs[0], quantidade: 165 }]);
    const com = { ...arroz, substitutos: subs };
    expect(escalarNaEdicao(null, com, comQuantidadeDigitada(com, { quantidade: 200 }))[0].substitutos?.[0].quantidade).toBe(220);
    expect(escalarSubstitutos(subs, null, 150)).toBe(subs);
  });

  /** Simula a tela: cada tecla grava o item e a próxima parte do item gravado, com a escala guardada entre elas. */
  const digitar = (inicial: ItemDieta, teclas: (number | null)[]) => {
    let item = inicial;
    let escala: EscalaEmCurso | null = null;
    const vistos: (number | null)[] = [];
    for (const q of teclas) {
      [item, escala] = escalarNaEdicao(escala, item, comQuantidadeDigitada(item, { quantidade: q }));
      vistos.push(item.substitutos![0].quantidade);
    }
    return { item, vistos, escala };
  };
  const comMacarrao = { ...arroz, substitutos: [{ alimentoId: 'm', nome: 'Macarrão', quantidade: 110, unidade: 'g' as const }] };

  it('digitar tecla a tecla escala da base, sem acumular o arredondamento', () => {
    // "2", "20", "200": antes ia a 5, 20, 200... e terminava em 500.
    expect(digitar(comMacarrao, [2, 20, 200]).item.substitutos![0].quantidade).toBe(220);
    // Apagar (vazio volta à base) e digitar "1", "15", "150".
    const { vistos } = digitar(comMacarrao, [null, 1, 15, 150]);
    expect(vistos).toEqual([110, 5, 15, 165]);
  });

  it('medida que troca a unidade (2 un → 100 g) não escala; os gramas digitados depois escalam dali', () => {
    const ovo = alimento('ovo', { gramasPorUnidade: 50, medidasCaseiras: [{ nome: 'unidade', quantidade: 50 }] });
    const emUn: ItemDieta = { ...arroz, alimentoId: 'ovo', quantidade: 2, unidade: 'un', substitutos: [{ alimentoId: 'm', nome: 'M', quantidade: 100, unidade: 'g' }] };
    const [comMedida, escala] = escalarNaEdicao(null, emUn, comMedidaCaseira(emUn, ovo.medidasCaseiras![0], 2, ovo));
    expect(comMedida).toMatchObject({ quantidade: 100, unidade: 'g' });
    expect(comMedida.substitutos![0].quantidade).toBe(100);
    expect(escalarNaEdicao(escala, comMedida, comQuantidadeDigitada(comMedida, { quantidade: 150 }))[0].substitutos![0].quantidade).toBe(150);
  });

  it('mexer à mão no substituto começa outra base', () => {
    const { item, escala } = digitar(comMacarrao, [200]);
    const ajustado = { ...item, substitutos: [{ ...item.substitutos![0], quantidade: 230 }] };
    expect(escalarNaEdicao(escala, ajustado, comQuantidadeDigitada(ajustado, { quantidade: 100 }))[0].substitutos![0].quantidade).toBe(115);
  });

  it('substituto nunca soma no total', () => {
    const comSub = { ...arroz, substitutos: [{ alimentoId: 'm', nome: 'Macarrão', quantidade: 500, unidade: 'g' as const }] };
    expect(somar([comSub]).kcal).toBe(128);
  });

  it('texto do substituto', () => {
    expect(textoDoSubstituto({ alimentoId: null, nome: 'Macarrão', quantidade: 110, unidade: 'g' })).toBe('Macarrão · 110 g');
    expect(textoDoSubstituto({ alimentoId: null, nome: 'Macarrão', quantidade: null, unidade: 'g' })).toBe('Macarrão · —');
  });
});
