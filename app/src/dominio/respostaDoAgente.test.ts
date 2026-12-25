import type { CitacaoDoAgente } from '../api/tipos';
import { blocosDaResposta, citacaoAbre, lugarDaCitacao, nomeDaCitacao, partirPelasCitacoes, partirPeloAluno, separarUltimaPalavra } from './respostaDoAgente';

const texto = (linha: { texto: string }[]) => linha.map((t) => t.texto).join('');

it('parágrafos, títulos, listas e negrito, sem marca crua', () => {
  const blocos = blocosDaResposta('Vi **2 pontos**:\n\n- Supino\n  - 3 séries\n- Remada\n\n1. Um\n2) Dois\n\n## Fim\nLinha a\nLinha b');
  expect(blocos.map((b) => b.tipo)).toEqual(['paragrafo', 'lista', 'lista', 'titulo', 'paragrafo']);
  expect(blocos[0]).toMatchObject({ linhas: [[{ texto: 'Vi ', negrito: false }, { texto: '2 pontos', negrito: true }, { texto: ':' }]] });
  const itens = blocos.flatMap((b) => (b.tipo === 'lista' ? b.itens : []));
  expect(itens.map((i) => [i.marca, i.nivel, texto(i.linha)])).toEqual([['•', 0, 'Supino'], ['•', 1, '3 séries'], ['•', 0, 'Remada'], ['1.', 0, 'Um'], ['2.', 0, 'Dois']]);
  expect(blocos[4].tipo === 'paragrafo' && blocos[4].linhas.map(texto)).toEqual(['Linha a', 'Linha b']);
});

it('HTML, link, itálico, código e tabela viram texto comum', () => {
  const linhas = (t: string) => blocosDaResposta(t).flatMap((b) => (b.tipo === 'paragrafo' ? b.linhas.map(texto) : []));
  expect(linhas('<b>oi</b><script>x</script><br>fim')).toEqual(['oix', 'fim']);
  expect(linhas('Veja [o treino](https://exemplo.test) e `A1`, *leve*')).toEqual(['Veja o treino e A1, leve']);
  expect(linhas('| A | B |\n|---|---|\n| 1 | 2 |')).toEqual(['A · B', '1 · 2']);
  expect(linhas('3*4 e carga -2 kg, x < 5')).toEqual(['3*4 e carga -2 kg, x < 5']);
  expect(linhas('a\n\n---\n\nb')).toEqual(['a', 'b']);
});

it('o aluno do contexto é achado pelo nome, nunca pelo primeiro nome sozinho nem dentro de outro nome', () => {
  const ana = { nome: 'Ana Souza Lima' };
  const achados = (t: string) => partirPeloAluno(t, ana).filter((p) => p.aluno).map((p) => p.texto);
  expect(partirPeloAluno('O treino de Ana Souza Lima está pronto.', ana)).toEqual([{ texto: 'O treino de ', aluno: false }, { texto: 'Ana Souza Lima', aluno: true }, { texto: ' está pronto.', aluno: false }]);
  expect(achados('Ana Souza treinou')).toEqual(['Ana Souza']);
  expect(achados('Ana treinou; Joana Souza também')).toEqual([]);
  expect(achados('Ana Souza Prado é outra')).toEqual([]);
  expect(partirPeloAluno('Oi', null)).toEqual([{ texto: 'Oi', aluno: false }]);
  expect(partirPeloAluno('Beto (novo) veio', { nome: 'Beto' })).toEqual([{ texto: 'Beto', aluno: true }, { texto: ' (novo) veio', aluno: false }]);
});

describe('citações das fontes', () => {
  const c = (numero: number, r: Partial<CitacaoDoAgente> = {}): CitacaoDoAgente => ({ numero, fonteId: 'f1', trechoId: `t${numero}`, fonte: 'Meu método', titulo: 'Descanso', pagina: 3, ...r });
  const lidas = (t: string, ...citacoes: CitacaoDoAgente[]) => partirPelasCitacoes(t, citacoes).flatMap((p) => [p.texto, ...p.citacoes.map((x) => x.numero)]);
  it('o número vira a citação no ponto da frase, também dois seguidos, e o que não tem item fica texto', () => {
    expect(lidas('De 2 a 3 minutos. [1] Depois, a carga. [1][2]', c(1), c(2))).toEqual(['De 2 a 3 minutos.', 1, ' Depois, a carga.', 1, 2]);
    expect(lidas('Faça [3] séries [1].', c(1))).toEqual(['Faça [3] séries', 1, '.']);
    expect(lidas('Sem fonte [1]')).toEqual(['Sem fonte [1]']);
    expect(lidas('')).toEqual(['']);
  });
  it('a marca atravessa listas e negrito, e parênteses depois dela não a tomam por link', () => {
    const [lista, fim] = blocosDaResposta('- **Compostos** [1]\n\nSuba a carga [2](sem pressa).');
    expect(lista.tipo === 'lista' && lista.itens[0].linha.flatMap((t) => lidas(t.texto, c(1)))).toEqual(['Compostos', '', 1]);
    expect(fim.tipo === 'paragrafo' && lidas(texto(fim.linhas[0]), c(2))).toEqual(['Suba a carga', 2, '(sem pressa).']);
  });
  it('a última palavra vai junto do número, sem prender uma comprida demais', () => {
    expect(separarUltimaPalavra('entre as séries.')).toEqual(['entre as ', 'séries.']);
    expect([separarUltimaPalavra('séries. '), separarUltimaPalavra(''), separarUltimaPalavra('x'.repeat(30))]).toEqual([['séries. ', ''], ['', ''], ['x'.repeat(30), '']]);
  });
  it('nome e lugar, e a fonte excluída não abre', () => {
    const excluida = c(1, { fonteId: null, trechoId: null, fonte: null, titulo: null, pagina: null });
    expect([c(1), excluida].map((x) => [nomeDaCitacao(x), lugarDaCitacao(x), citacaoAbre(x)])).toEqual([['Meu método', 'Descanso · Página 3', true], ['Fonte excluída', '', false]]);
    expect(lugarDaCitacao({ titulo: null, pagina: 3 })).toBe('Página 3');
  });
});
