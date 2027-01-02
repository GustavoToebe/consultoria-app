import type { NomeLigado, NomeSemLigacao, ResultadoDaLigacao } from '../api/tipos';
import {
  avisoSemLigacao, enviarEmLotes, type EscolhaDaLigacao, filtrarLigados, filtrarLinhas, itemParaLigar, linhasDaLigacao, nomesCitados,
  nomesNoMesmoExercicio, ondeEsta, porqueDaEscolha, resumoDaLigacao, separarLinhas,
} from './ligarExercicios';
import type { SugestaoDaLigacao } from './sugestaoDaLigacao';

const nome = (n: string, extra: Partial<NomeSemLigacao> = {}): NomeSemLigacao => ({ nome: n, cardio: false, alunos: 1, modelos: 0, ...extra });
const SUPINO: SugestaoDaLigacao = { origem: 'biblioteca', id: 'e1', nome: 'Supino reto', nota: 0.94, segura: true };
const escolha = (extra: Partial<EscolhaDaLigacao> = {}): EscolhaDaLigacao => ({ origem: 'biblioteca', id: 'e1', nome: 'Supino reto', nota: 0.94, ...extra });
const resultado = (n: string, extra: Partial<ResultadoDaLigacao> = {}): ResultadoDaLigacao =>
  ({ nome: n, cardio: false, ligado: true, motivo: null, exercicioId: 'e1', alunos: 1, modelos: 0, series: 3, ...extra });
const ligado = (n: string, extra: Partial<NomeLigado> = {}): NomeLigado =>
  ({ nome: n, cardio: false, exercicioId: 'e1', exercicioNome: 'Supino reto', alunos: 1, modelos: 0, ligadoEm: '2027-01-02T12:00:00Z', ...extra });

describe('a lista', () => {
  const linhas = linhasDaLigacao(
    [nome('Supino c/ barra'), nome('Supino c barra'), nome('Remada fictícia'), nome('Supino do modelo', { alunos: 0, modelos: 2 })],
    (n) => (n.startsWith('Supino') ? SUPINO : { ...SUPINO, nome: 'Rosca', nota: 0.4, segura: false }),
  );

  it('sugestão que não é segura não vira escolha pronta', () => {
    expect(linhas.map((l) => l.sugestao?.nome ?? null)).toEqual(['Supino reto', 'Supino reto', null, 'Supino reto']);
  });
  it('nomes que só mudam na pontuação continuam duas linhas', () => {
    expect(new Set(linhas.map((l) => l.chave)).size).toBe(4);
  });
  it('separa quem tem aluno de "só em modelos", mesmo com sugestão', () => {
    const s = separarLinhas(linhas);
    expect(s.comSugestao).toHaveLength(2);
    expect(s.semSugestao.map((l) => l.nome)).toEqual(['Remada fictícia']);
    expect(s.soEmModelos.map((l) => l.nome)).toEqual(['Supino do modelo']);
  });
  it('filtra por sugestão e busca sem acento no nome e no exercício sugerido', () => {
    expect(filtrarLinhas(linhas, '', 'SEM').map((l) => l.nome)).toEqual(['Remada fictícia']);
    expect(filtrarLinhas(linhas, 'FICTICIA', 'TODOS')).toHaveLength(1);
    expect(filtrarLinhas(linhas, 'reto', 'COM')).toHaveLength(3);
    expect(filtrarLinhas(linhas, 'ficticia', 'COM')).toEqual([]);
    expect(filtrarLigados([ligado('Sup.'), ligado('Remada', { exercicioNome: 'Remada curvada' })], 'curvada').map((l) => l.nome)).toEqual(['Remada']);
  });
  it('diz onde está e de onde veio a escolha', () => {
    expect(ondeEsta({ alunos: 1, modelos: 0 })).toBe('1 aluno');
    expect(ondeEsta({ alunos: 3, modelos: 2 })).toBe('3 alunos · 2 modelos');
    expect(porqueDaEscolha(escolha())).toBe('Nome parecido · 94%');
    expect(porqueDaEscolha(escolha({ origem: 'catalogo' }))).toBe('Do catálogo padrão · Nome parecido · 94%');
    expect(porqueDaEscolha(escolha({ origem: 'dicionario' }))).toBe('Do Dicionário');
    expect(porqueDaEscolha(escolha({ origem: 'manual' }))).toBe('Escolhido por você');
  });
});

describe('o pedido', () => {
  it('manda um id só: o do catálogo ou o da biblioteca', () => {
    expect(itemParaLigar(nome('X'), escolha())).toEqual({ nome: 'X', cardio: false, exercicioId: 'e1' });
    expect(itemParaLigar(nome('X'), escolha({ origem: 'catalogo', id: 'c1' }))).toEqual({ nome: 'X', cardio: false, catalogoId: 'c1' });
  });
  it('vai em lotes de 200 e, se um falhar, guarda o que já valeu', async () => {
    const itens = Array.from({ length: 401 }, (_, i) => i);
    const tamanhos: number[] = [];
    const tudo = await enviarEmLotes(itens, async (lote) => { tamanhos.push(lote.length); return lote; });
    expect(tamanhos).toEqual([200, 200, 1]);
    expect(tudo).toEqual({ feitos: itens, erro: null });
    const queda = new Error('sem rede');
    const parcial = await enviarEmLotes(itens, async (lote) => { if (lote[0] === 200) throw queda; return lote; });
    expect(parcial.feitos).toHaveLength(200);
    expect(parcial.erro).toBe(queda);
  });
});

describe('dois nomes no mesmo exercício', () => {
  const marcado = (n: string, e: Partial<EscolhaDaLigacao> = {}, cardio = false) => ({ nome: n, cardio, escolha: escolha(e) });
  it('junta os marcados e os que já estão ligados', () => {
    expect(nomesNoMesmoExercicio([marcado('Sup A'), marcado('Sup B')], [])).toEqual([{ exercicio: 'Supino reto', nomes: ['Sup A', 'Sup B'] }]);
    expect(nomesNoMesmoExercicio([marcado('Sup A')], [ligado('Sup C')])).toEqual([{ exercicio: 'Supino reto', nomes: ['Sup A', 'Sup C'] }]);
  });
  it('o do catálogo com o nome do que já existe na biblioteca é o mesmo', () => {
    expect(nomesNoMesmoExercicio([marcado('Sup A'), marcado('Sup B', { origem: 'catalogo', id: 'c1', nome: 'SUPINO RETO' })], [])).toHaveLength(1);
  });
  it('não acusa o mesmo nome em outro aluno, outro tipo nem ligados sem nada marcado', () => {
    expect(nomesNoMesmoExercicio([marcado('Sup A')], [ligado('sup a')])).toEqual([]);
    expect(nomesNoMesmoExercicio([marcado('Sup A'), marcado('Sup B', {}, true)], [])).toEqual([]);
    expect(nomesNoMesmoExercicio([], [ligado('Sup A'), ligado('Sup B')])).toEqual([]);
  });
});

describe('o resultado', () => {
  it('tudo certo', () => {
    expect(resumoDaLigacao([resultado('A')], 1)).toMatchObject({ titulo: '1 exercício ligado.', falhas: [] });
    expect(resumoDaLigacao([resultado('A'), resultado('B')], 2).titulo).toBe('2 exercícios ligados.');
  });
  it('falha parcial diz qual nome e o que fazer, e conta o que ficou sem resposta', () => {
    const r = resumoDaLigacao([resultado('A'), resultado('B', { ligado: false, motivo: 'TIPO_DIFERENTE', exercicioId: null })], 4);
    expect(r.titulo).toBe('1 ligado, 3 não');
    expect(r.ligados.map((l) => l.nome)).toEqual(['A']);
    expect(r.falhas).toEqual([
      '“B”: cardio só se liga a cardio, e musculação a musculação. Escolha outro.',
      '2 nomes ficaram sem resposta do servidor. Confira a lista e ligue de novo.',
    ]);
  });
  it('nenhum ligado', () => {
    expect(resumoDaLigacao([resultado('A', { ligado: false, motivo: 'NADA_A_LIGAR', exercicioId: null })], 1).titulo).toBe('O exercício não foi ligado');
  });
});

it('o aviso do editor e do Trazer pronto cita até dois nomes', () => {
  expect(nomesCitados(['A', 'B'])).toBe('“A” e “B”');
  expect(nomesCitados(['A', 'B', 'C', 'D'])).toBe('“A”, “B” e mais 2');
  expect(avisoSemLigacao([])).toBeNull();
  expect(avisoSemLigacao([{ nome: ' Remada ' }])).toEqual({
    titulo: '1 exercício ainda sem ligação', texto: '“Remada” fica sem “Trocar exercício”, sem recorde e sem gráfico.',
  });
  expect(avisoSemLigacao([{ nome: 'A' }, { nome: 'B' }])?.texto).toBe('“A” e “B” ficam sem “Trocar exercício”, sem recorde e sem gráfico.');
});
