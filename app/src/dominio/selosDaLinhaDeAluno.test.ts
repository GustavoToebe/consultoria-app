import type { TagDeAluno } from '../api/tipos';
import {
  alvoDoMaisTags, dicaDoMaisTags, lugarDaListaDeTags, rotuloDoMaisTags, selosDeExcecaoDoAluno, tagsEscondidasDaLinha, textoDoAtraso,
} from './selosDaLinhaDeAluno';

const tag = (n: number, nome = `Tag ${n}`): TagDeAluno => ({ id: `t0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, nome, cor: '#2B6CD0' });
const varias = (n: number) => Array.from({ length: n }, (_, i) => tag(i + 1));

describe('selosDeExcecaoDoAluno', () => {
  it('o atraso diz quantos dias (de `diasDeAtraso`), no singular e no plural, e vem primeiro', () => {
    const selos = selosDeExcecaoDoAluno({ ativo: false, temAcesso: false, diasDeAtraso: 12 });
    expect(selos).toEqual([{ texto: 'Atraso de 12 dias', tipo: 'perigo' }, { texto: 'Inativo', tipo: 'neutro' }]);
    expect(textoDoAtraso(1)).toBe('Atraso de 1 dia');
  });

  it('sem atraso (nulo, ausente ou 0) não tem selo de atraso', () => {
    expect(selosDeExcecaoDoAluno({ ativo: true, temAcesso: true, diasDeAtraso: null })).toEqual([]);
    expect(selosDeExcecaoDoAluno({ ativo: true, temAcesso: true })).toEqual([]);
    expect(selosDeExcecaoDoAluno({ ativo: true, temAcesso: true, diasDeAtraso: 0 })).toEqual([]);
  });

  it('"Sem acesso" só para quem está ativo; aluno em dia e com acesso não tem selo', () => {
    expect(selosDeExcecaoDoAluno({ ativo: true, temAcesso: false, diasDeAtraso: null })).toEqual([{ texto: 'Sem acesso', tipo: 'neutro' }]);
    expect(selosDeExcecaoDoAluno({ ativo: true, temAcesso: true, diasDeAtraso: null })).toEqual([]);
  });

  it('"Acesso pausado" âmbar e "Acesso desativado" neutro com ● só para aluno ativo, preservando o atraso', () => {
    expect(selosDeExcecaoDoAluno({ ativo: true, temAcesso: true, diasDeAtraso: 3, acessoDesativadoMotivo: 'ATRASO' })).toEqual([
      { texto: 'Atraso de 3 dias', tipo: 'perigo' },
      { texto: 'Acesso pausado', tipo: 'atencao' },
    ]);
    expect(selosDeExcecaoDoAluno({ ativo: true, temAcesso: true, diasDeAtraso: null, acessoDesativadoMotivo: 'MANUAL' })).toEqual([
      { texto: 'Acesso desativado', tipo: 'neutro', ponto: true },
    ]);
    // Pausado sem conta: o selo do acesso no lugar do "Sem acesso" (um selo de acesso por linha).
    expect(selosDeExcecaoDoAluno({ ativo: true, temAcesso: false, diasDeAtraso: 1, acessoDesativadoMotivo: 'ATRASO' })).toEqual([
      { texto: 'Atraso de 1 dia', tipo: 'perigo' },
      { texto: 'Acesso pausado', tipo: 'atencao' },
    ]);
    expect(selosDeExcecaoDoAluno({ ativo: false, temAcesso: true, diasDeAtraso: null, acessoDesativadoMotivo: 'ATRASO' })).toEqual([
      { texto: 'Inativo', tipo: 'neutro' },
    ]);
  });
});

describe('tags que não cabem na linha', () => {
  it('até duas tags: nada escondido, sem rótulo nem dica', () => {
    expect(tagsEscondidasDaLinha(varias(2))).toEqual([]);
    expect(rotuloDoMaisTags(varias(2))).toBeNull();
    expect(dicaDoMaisTags([])).toBeNull();
  });

  it('com quatro, as duas últimas vão para o "+N": o rótulo e a dica as listam', () => {
    const tags = [tag(1, 'Online'), tag(2, 'Retorno'), tag(3, 'Presencial'), tag(4, 'Avançado')];
    expect(tagsEscondidasDaLinha(tags).map((t) => t.nome)).toEqual(['Presencial', 'Avançado']);
    expect(rotuloDoMaisTags(tags)).toBe('Mais 2 tags: Presencial, Avançado');
    expect(dicaDoMaisTags(tags)).toBe('Presencial\nAvançado');
  });

  it('uma só escondida diz "tag" no singular', () => {
    expect(rotuloDoMaisTags(varias(3))).toBe('Mais 1 tag: Tag 3');
  });
});

describe('alvoDoMaisTags', () => {
  it('desenho pequeno: 44 × 44 centrado nele', () => {
    expect(alvoDoMaisTags({ x: 100, y: 50, w: 30, h: 22 })).toEqual({ x: 93, y: 39, w: 44, h: 44 });
  });

  it('desenho largo: 4 px de folga de cada lado, altura de 44', () => {
    expect(alvoDoMaisTags({ x: 10, y: 0, w: 60, h: 22 })).toEqual({ x: 6, y: -11, w: 68, h: 44 });
  });

  it('ainda sem medida: sem alvo (o botão não aparece em cima das iniciais)', () => {
    expect(alvoDoMaisTags({ x: 0, y: 0, w: 0, h: 0 })).toBeNull();
  });
});

describe('lugarDaListaDeTags', () => {
  const janela = { largura: 390, altura: 800 };
  const lista = { largura: 240, altura: 120 };

  it('abre embaixo do "+N", alinhada pela esquerda dele', () => {
    expect(lugarDaListaDeTags({ x: 60, y: 200, w: 30, h: 22 }, lista, janela)).toEqual({ esquerda: 60, topo: 226 });
  });

  it('perto da borda direita, encosta na folga; perto do fim da janela, sobe', () => {
    expect(lugarDaListaDeTags({ x: 300, y: 700, w: 30, h: 22 }, lista, janela)).toEqual({ esquerda: 134, topo: 576 });
  });

  it('sem espaço em cima nem embaixo, fica dentro da janela', () => {
    expect(lugarDaListaDeTags({ x: 0, y: 40, w: 30, h: 22 }, { largura: 240, altura: 750 }, janela)).toEqual({ esquerda: 16, topo: 34 });
  });
});
