import { blocosDaResposta, partirPeloAluno } from './respostaDoAgente';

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
