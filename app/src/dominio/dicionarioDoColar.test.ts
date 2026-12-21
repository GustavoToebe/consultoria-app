import type { Alimento } from '../api/tipos';
import { comCorrecoes, ensinoDe, resolverDicionario, SEM_DICIONARIO, TERMO_DO_APELIDO_MAXIMO } from './dicionarioDoColar';
import { alimentoUnicoPeloNome, chaveDoAlimento, lerDietaDeTexto } from './importarDietaDeTexto';
import { chaveDeNome, lerTreinoDeTexto, type ExercicioDaBibliotecaParaTexto } from './importarTreinoDeTexto';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';

// O uid novo sai do expo-crypto, que no Jest não gera nada: contador no lugar.
jest.mock('./uid', () => {
  let n = 0;
  return { ...jest.requireActual('./uid'), novoUid: () => `novo-${++n}` };
});

const alimento = (id: string, nome: string): Alimento => ({
  id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal: 165, proteina: 31, carboidrato: 0, gordura: 3.6, fibra: null,
  gramasPorUnidade: null, fonte: null, origem: 'CONSULTORIA', fatorCorrecao: null, fatorCoccao: null, grupo: null,
});
const ALIMENTOS = [alimento('al-frango', 'Peito de frango grelhado'), alimento('al-arroz', 'Arroz branco'), alimento('al-ovo-1', 'Ovo cozido'), alimento('al-ovo-2', 'Ovo Cozido')];
const EXERCICIOS: ExercicioDaBibliotecaParaTexto[] = [
  { id: 'ex-puxada', nome: 'Puxada frontal pronada', grupoMuscular: 'Costas', videoUrl: null, modalidade: 'MAQUINA' },
  { id: 'ex-esteira', nome: 'Esteira', grupoMuscular: null, videoUrl: null, modalidade: 'CARDIO' },
];

const APELIDOS = [
  { tipo: 'ALIMENTO_NAO_RECONHECIDO', termoOriginal: 'Frango grelh', valorMapeado: 'Peito de frango grelhado' },
  { tipo: 'EXERCICIO', termoOriginal: 'Puxada frent', valorMapeado: 'Puxada frontal pronada' },
  { tipo: 'ALIMENTO_NAO_RECONHECIDO', termoOriginal: 'Ovinho', valorMapeado: 'Ovo cozido' },
  { tipo: 'ALIMENTO_NAO_RECONHECIDO', termoOriginal: 'Sumiu', valorMapeado: 'Alimento que já saiu da biblioteca' },
];

const dicionarioDeAlimentos = (apelidos = APELIDOS) =>
  resolverDicionario(apelidos, 'ALIMENTO', chaveDoAlimento, (nome) => alimentoUnicoPeloNome(nome, ALIMENTOS));
const dicionarioDeExercicios = (apelidos = APELIDOS) =>
  resolverDicionario(apelidos, 'EXERCICIO', chaveDeNome, (nome) => {
    const achados = EXERCICIOS.filter((e) => chaveDeNome(e.nome) === chaveDeNome(nome));
    return achados.length === 1 ? achados[0] : undefined;
  });

describe('resolverDicionario', () => {
  test('separa por tipo, ignora o que não acha na biblioteca e não vê diferença de acento ou caixa no termo', () => {
    const alimentos = dicionarioDeAlimentos();
    // "Ovinho" aponta para "Ovo cozido", que a biblioteca tem duas vezes: sem saber qual, nada é ligado (nada é inventado).
    expect([...alimentos.keys()]).toEqual([chaveDoAlimento('Frango grelh')]);
    expect(alimentos.get(chaveDoAlimento('FRANGO  grelh'))?.id).toBe('al-frango');
    expect([...dicionarioDeExercicios().keys()]).toEqual([chaveDeNome('Puxada frent')]);
  });

  test('dois itens com o mesmo nome na biblioteca não viram vínculo (nada é adivinhado)', () => {
    expect(dicionarioDeAlimentos([{ tipo: 'ALIMENTO_NAO_RECONHECIDO', termoOriginal: 'Ovo', valorMapeado: 'Ovo cozido' }]).size).toBe(0);
  });

  test('sem apelidos (ou sem acesso a eles) o dicionário é vazio', () => {
    expect(dicionarioDeAlimentos([]).size).toBe(0);
    expect(resolverDicionario(undefined, 'ALIMENTO', chaveDoAlimento, () => undefined).size).toBe(0);
  });
});

describe('Colar dieta com o dicionário', () => {
  const TEXTO = 'Almoço\n150 g Frango grelh\n100 g Arroz branco\n80 g Peixe fictício';

  test('sem o dicionário o termo abreviado fica sem vínculo; com ele liga à biblioteca, com kcal e macros', () => {
    const sem = lerDietaDeTexto(TEXTO, ALIMENTOS);
    expect(sem.resumo.semVinculo).toBe(2);
    const com = lerDietaDeTexto(TEXTO, ALIMENTOS, dicionarioDeAlimentos());
    const itens = com.refeicoes[0].opcoes[0].itens;
    expect(com.resumo.semVinculo).toBe(1);
    expect(itens[0]).toMatchObject({ alimentoId: 'al-frango', nome: 'Peito de frango grelhado', quantidade: 150, kcal: 247.5, manual: false });
    // O que não está no dicionário nem na biblioteca continua manual, sem valor inventado.
    expect(itens[2]).toMatchObject({ alimentoId: null, nome: 'Peixe fictício', kcal: null, manual: true });
  });

  test('o apelido que aponta para um nome repetido na biblioteca não liga nada, e a correção da folha vale mais que o ensinado', () => {
    const base = dicionarioDeAlimentos();
    expect(lerDietaDeTexto('Lanche\n2 un Ovinho', ALIMENTOS, base).resumo.semVinculo).toBe(1);
    const corrigido = comCorrecoes(base, new Map([[chaveDoAlimento('Frango grelh'), ALIMENTOS[1]]]));
    expect(lerDietaDeTexto(TEXTO, ALIMENTOS, corrigido).refeicoes[0].opcoes[0].itens[0].alimentoId).toBe('al-arroz');
    expect(comCorrecoes(base, SEM_DICIONARIO)).toBe(base);
  });
});

describe('Colar treino com o dicionário', () => {
  const TEXTO = 'Treino A\nPuxada frent\n3x8 a 10 - WS\nSupino fictício\n3x10 - WS';

  test('o termo ensinado liga ao exercício da biblioteca (id, grupo na prévia); o resto segue sem vínculo', () => {
    const sem = lerTreinoDeTexto(TEXTO, CONFIGURACAO_PADRAO, EXERCICIOS);
    expect(sem.resumo.semBiblioteca).toBe(2);
    const com = lerTreinoDeTexto(TEXTO, CONFIGURACAO_PADRAO, EXERCICIOS, dicionarioDeExercicios());
    const [puxada, supino] = com.divisoes[0].itens;
    expect(puxada).toMatchObject({ vinculado: true, grupoMuscular: 'Costas', digitado: 'Puxada frent' });
    expect(puxada.plano).toMatchObject({ exercicioId: 'ex-puxada', nome: 'Puxada frontal pronada' });
    expect(supino).toMatchObject({ vinculado: false });
    expect(com.resumo.semBiblioteca).toBe(1);
  });

  test('exercício ensinado não vira cardio nem o contrário: o tipo da linha manda', () => {
    const cardio = new Map([[chaveDeNome('Puxada frent'), EXERCICIOS[1]]]);
    const leitura = lerTreinoDeTexto('Treino A\nPuxada frent\n3x8 - WS', CONFIGURACAO_PADRAO, EXERCICIOS, cardio);
    expect(leitura.divisoes[0].itens[0].plano.exercicioId).not.toBe('ex-esteira');
  });
});

describe('ensinoDe', () => {
  test('manda só termo e nome da biblioteca, com o tipo gravado na API', () => {
    expect(ensinoDe('ALIMENTO', ' Frango grelh ', 'Peito de frango grelhado')).toEqual({ tipo: 'ALIMENTO_NAO_RECONHECIDO', termoOriginal: 'Frango grelh', valorMapeado: 'Peito de frango grelhado' });
    expect(ensinoDe('EXERCICIO', 'Puxada frent', 'Puxada frontal pronada')?.tipo).toBe('EXERCICIO');
  });

  test('termo vazio ou maior que o limite da API não é lembrado', () => {
    expect(ensinoDe('ALIMENTO', '  ', 'Arroz')).toBeNull();
    expect(ensinoDe('ALIMENTO', 'a'.repeat(TERMO_DO_APELIDO_MAXIMO + 1), 'Arroz')).toBeNull();
    expect(ensinoDe('EXERCICIO', 'Puxada', 'b'.repeat(TERMO_DO_APELIDO_MAXIMO + 1))).toBeNull();
  });
});
