import type { Alimento, ConteudoDieta } from '../api/tipos';
import { conferirDieta, dietaConferida, dietaDoArquivoLido, dietaDoTexto, itemLido, ligarItem, mudarQuantidade } from './conferirDieta';
import { normalizarDieta } from './dieta';
import { lerDietaDeTexto, procuradorDeAlimento } from './importarDietaDeTexto';

jest.mock('./uid', () => {
  let n = 0;
  return { ...jest.requireActual('./uid'), novoUid: () => `novo-${++n}` };
});

const alimento = (id: string, nome: string, extra: Partial<Alimento> = {}): Alimento => ({
  id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal: 100, proteina: 10, carboidrato: 10, gordura: 1, fibra: null,
  gramasPorUnidade: null, fonte: null, origem: 'CONSULTORIA', fatorCorrecao: null, fatorCoccao: null, grupo: null, ...extra,
});
const ARROZ = alimento('al-arroz', 'Arroz branco', { kcal: 130 });
const PAO = alimento('al-pao', 'Pão de forma', { kcal: 250, medidasCaseiras: [{ nome: 'fatia', quantidade: 25 }] });
const BANANA = alimento('al-banana', 'Banana');
const BIBLIOTECA = [ARROZ, PAO, BANANA];
const ler = (texto: string) => dietaDoTexto(lerDietaDeTexto(texto, BIBLIOTECA));
const TEXTO = 'Café da manhã 7h\n2 fatias de pão\nArroz branco 150 g\n1 banana\nAlmoço\nfrango à vontade\n2 fatias de pão';
const uidDe = (l: ReturnType<typeof ler>, termo: string) => Object.entries(l.origens).find(([, o]) => o.termo === termo)![0];

it('diz o que falta em cada item e o horário que o texto não trouxe', () => {
  const [cafe, almoco] = conferirDieta(ler(TEXTO), BIBLIOTECA);
  expect(cafe.titulo).toBe('Café da manhã · 07:00');
  expect(almoco.titulo).toBe('Almoço · sem horário');
  expect(cafe.itens.map((i) => [i.nome, i.duvidas])).toEqual([
    ['pão', ['Fora da biblioteca', 'Sem quantidade']], ['Arroz branco', []], ['Banana', ['A biblioteca não tem o peso de 1 un']],
  ]);
  expect(almoco.itens[0]).toMatchObject({ nome: 'frango', detalhe: 'à vontade', duvidas: ['Fora da biblioteca', 'Sem quantidade'] });
});

it('ligar vale para o mesmo nome e usa a medida que o alimento tem', () => {
  const lida = ler(TEXTO);
  const nova = ligarItem(lida, uidDe(lida, 'pão'), PAO);
  const paes = nova.refeicoes.flatMap((r) => r.opcoes[0].itens).filter((i) => i.alimentoId === 'al-pao');
  expect(paes).toHaveLength(2);
  expect(paes[1]).toMatchObject({ quantidade: 50, medidaCaseiraQtd: 2, kcal: 125 });
});

it('quantidade digitada recalcula; zero ou vazio continua sem quantidade', () => {
  const lida = ler(TEXTO);
  const uid = uidDe(lida, 'Arroz branco');
  expect(itemLido(mudarQuantidade(lida, uid, 200, 'g', ARROZ), uid)).toMatchObject({ quantidade: 200, kcal: 260 });
  expect(itemLido(mudarQuantidade(lida, uid, 0, 'g', ARROZ), uid)).toMatchObject({ quantidade: null, kcal: null });
});

it('ignorados saem, com a refeição que ficou vazia', () => {
  const lida = ler('Almoço\nArroz branco 100 g\nJantar\nCouve 50 g');
  const pronta = dietaConferida({ ...lida, ignorados: [uidDe(lida, 'Couve')] });
  expect(pronta.refeicoes.map((r) => r.nome)).toEqual(['Almoço']);
  expect(pronta.resumo).toMatchObject({ refeicoes: 1, alimentos: 1 });
});

it('do arquivo: calcula pela biblioteca, tenta ligar pelo nome e nunca inventa valor', () => {
  const item = (uid: string, nome: string, extra = {}) => ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal: null, proteina: null, carboidrato: null, gordura: null, manual: true, ...extra });
  const arquivo = {
    ...normalizarDieta(null), objetivo: 'Do arquivo', aguaLitros: 3, suplementacao: [{ uid: 's', nome: 'Creatina' }],
    refeicoes: [{ uid: 'r', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'o', rotulo: 'A', itens: [
      item('i1', 'Arroz branco', { alimentoId: 'al-arroz', manual: false, observacao: 'Ou: Banana 80 g' }), item('i2', 'banana'), item('i3', 'Prato fictício'),
    ] }] }],
  } as unknown as ConteudoDieta;
  const lida = dietaDoArquivoLido(arquivo, [], BIBLIOTECA, procuradorDeAlimento(BIBLIOTECA));
  const [arroz, banana, prato] = lida.refeicoes[0].opcoes[0].itens;
  expect(arroz).toMatchObject({ kcal: 130, observacao: null, substitutos: [{ alimentoId: 'al-banana', quantidade: 80, kcal: 80 }] });
  expect(banana).toMatchObject({ alimentoId: 'al-banana', kcal: 100 });
  expect(prato).toMatchObject({ alimentoId: null, kcal: null });
  expect(lida).toMatchObject({ objetivo: 'Do arquivo', aguaLitros: 3, resumo: { refeicoes: 1, alimentos: 3, semVinculo: 1 } });
  expect(lida.avisos[0]).toContain('suplementação');
});
