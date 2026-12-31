import type { EmblemaDoCartao } from './conquistasDoCartao';
import { conteudoDoCartao, conteudoFalado, type FontesDoConteudo } from './conteudoDoCartao';

const emblema = (titulo: string): EmblemaDoCartao => ({ tipo: titulo, titulo, familia: 'RECORDE', grau: 4, raridade: 'EPICO', descricao: `Descrição de ${titulo}.` });
const FONTES: FontesDoConteudo = {
  nomeDaConsultoria: 'Equipe Teste', via: true, data: '2026-12-30',
  treino: { nome: 'Costas', titulo: '38º treino', numeros: [], exercicios: [], melhores: [], dias: [], sequencia: null },
  emblemas: [emblema('Sem teto')], elo: { patente: { codigo: 'OURO', divisao: 2 } as never, nome: 'Ouro II', xp: '+55 XP hoje' },
};
const comEmblemas = (n: number) => ({ ...FONTES, emblemas: ['A', 'B', 'C', 'D', 'E'].slice(0, n).map(emblema) });

describe('conteúdo da imagem', () => {
  it('um emblema vira o assunto: título e descrição dele', () => {
    const c = conteudoDoCartao(FONTES, 'conquistas', true);
    expect(c).toMatchObject({ assunto: 'conquista', titulo: 'Sem teto', descricao: 'Descrição de Sem teto', rodape: '38º treino · Ouro II' });
    expect(c.meio).toMatchObject({ tipo: 'emblemas', mais: null });
  });
  it('dois ou três em fileira; mais de três, os três primeiros e "+ N"', () => {
    expect(conteudoDoCartao(comEmblemas(3), 'conquistas', true)).toMatchObject({ titulo: '3 conquistas', descricao: null, meio: { mais: null } });
    const cinco = conteudoDoCartao(comEmblemas(5), 'conquistas', true);
    expect(cinco).toMatchObject({ titulo: '5 conquistas', meio: { mais: '+ 2' } });
    expect(cinco.meio?.tipo === 'emblemas' && cinco.meio.emblemas).toHaveLength(3);
  });
  it('"Mostrar emblema" desligado tira o desenho, não os nomes', () => {
    expect(conteudoDoCartao(FONTES, 'conquistas', false)).toMatchObject({ titulo: 'Sem teto', meio: null });
    expect(conteudoDoCartao(comEmblemas(5), 'conquistas', false)).toMatchObject({ descricao: 'A · B · C · + 2', meio: null });
  });
  it('elo: o nome e o XP do dia; sem XP, nada no lugar', () => {
    expect(conteudoDoCartao(FONTES, 'elo', true)).toMatchObject({ assunto: 'elo', titulo: 'Ouro II', descricao: '+55 XP hoje', rodape: '38º treino · 30/12' });
    expect(conteudoDoCartao({ ...FONTES, elo: { ...FONTES.elo!, xp: null } }, 'elo', true).descricao).toBeNull();
  });
  it('elo no estilo do aluno: o desenho leva o estilo e o leitor de tela ouve qual é; no Lapidado, só "desenho do elo"', () => {
    const c = conteudoDoCartao({ ...FONTES, elo: { ...FONTES.elo!, estilo: 'HALTER' } }, 'elo', true);
    expect(c.meio).toMatchObject({ tipo: 'elo', estilo: 'HALTER' });
    expect(conteudoFalado(c)).toContain('Desenho do elo no estilo Halter.');
    expect(conteudoFalado(conteudoDoCartao(FONTES, 'elo', true))).toContain('Desenho do elo.');
  });
  it('a imagem que nasce do emblema não fala de treino', () => {
    const c = conteudoDoCartao({ ...FONTES, treino: null, elo: null }, 'conquistas', true);
    expect(c).toMatchObject({ treino: null, numeroDoTreino: null, numeros: [], rodape: 'Conquistado em 30/12/2026' });
    expect(conteudoFalado(c)).not.toMatch(/treino/i);
  });
  it('o leitor de tela ouve a raridade do próprio emblema', () => {
    expect(conteudoFalado(conteudoDoCartao(FONTES, 'conquistas', true))).toBe('Sem teto. Descrição de Sem teto. Emblema Sem teto (épico). 38º treino · Ouro II. Equipe Teste');
  });
});
