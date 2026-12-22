import { buscaDoAlimento, notaDoNome, sugerir } from './sugestaoDoPronto';
import { comDuvida, contarConferencia, ehSegura, motivoDoArquivo, separarConferencia, textoDaConfianca } from './trazerPronto';

describe('confiança da sugestão', () => {
  it.each([
    ['arroz cozido', 'Arroz branco', true], ['Frango grelhado', 'Frango, peito', true], ['iogurte zero lactose', 'Iogurte natural', false], ['tapioca', 'Aveia', false],
  ])('alimento “%s” × “%s”: segura %s', (termo, candidato, segura) => {
    expect(ehSegura(notaDoNome(termo, candidato, 'ALIMENTO'))).toBe(segura);
  });
  it.each([
    ['Supino reto com barra', 'Supino reto', true], ['Remada', 'Remada curvada', false], ['Tríceps na polia', 'Tríceps com halteres', false], ['Supino', 'Agachamento', false],
  ])('exercício “%s” × “%s”: segura %s', (termo, candidato, segura) => {
    expect(ehSegura(notaDoNome(termo, candidato, 'EXERCICIO'))).toBe(segura);
  });
  it('escolhe o de maior nota; sem nada em comum, nenhum', () => {
    const lista = [{ nome: 'Arroz integral com brócolis' }, { nome: 'Arroz integral' }];
    expect(sugerir('arroz integral cozido', lista, 'ALIMENTO')).toEqual({ item: lista[1], nota: 1 });
    expect(sugerir('tapioca', lista, 'ALIMENTO')).toBeNull();
    expect(textoDaConfianca(0.867)).toBe('confiança 87%');
  });
  it('a busca na TACO sai sem o preparo', () => {
    expect(buscaDoAlimento('Arroz branco cozido (sem sal)')).toBe('arroz branco');
    expect(buscaDoAlimento('cozido')).toBe('cozido');
  });
});

describe('peças da janela', () => {
  const item = (uid: string, duvidas: string[]) => ({ uid, nome: uid, termo: uid, detalhe: null, vinculado: !duvidas.length, duvidas });
  it('dúvidas primeiro, no lugar mesmo depois de resolvidas ou ignoradas, e grupo sem nada some', () => {
    const grupos = (b: string[]) => [{ uid: 'g1', titulo: 'A', itens: [item('a', []), item('b', b)] }, { uid: 'g2', titulo: 'B', itens: [item('c', ['x'])] }];
    const primeiro = comDuvida(grupos(['Sem séries']));
    const r = separarConferencia(grupos([]), primeiro);
    expect(r.duvidas.map((d) => [d.grupo, d.item.uid])).toEqual([['A', 'b'], ['B', 'c']]);
    expect(r.reconhecidos.map((g) => [g.uid, g.itens.length])).toEqual([['g1', 1]]);
    expect(contarConferencia(grupos(['Sem séries']), ['c'])).toEqual({ entram: 2, pendentes: 1 });
  });
  it('confere formato e tamanho antes de subir', () => {
    expect(motivoDoArquivo({ nome: 'dieta.PDF', tamanho: 10 }, false, 1024)).toBeNull();
    expect(motivoDoArquivo({ nome: 'foto.png', tamanho: 10 }, false, 1024)).toContain('PDF ou DOCX');
    expect(motivoDoArquivo({ nome: 'foto.png', tamanho: 10 }, true, 1024)).toBeNull();
    expect(motivoDoArquivo({ nome: 'a.pdf', tamanho: 0 }, true, 1024)).toContain('vazio');
    expect(motivoDoArquivo({ nome: 'a.pdf', tamanho: 2048 }, true, 1024)).toContain('1 KB');
  });
});
