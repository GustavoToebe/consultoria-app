/** @jest-environment jsdom */
import type { Marca } from '../api/tipos';
import { BLOCOS_DO_RELATORIO, montarRelatorio, type Celula, type SecaoDoRelatorio } from '../dominio/relatorioDoAluno';
import { dia, relatorio, serie, sessao, setePorNove, trecho } from '../dominio/relatorioDoAluno.apoioTeste';
import { montarCorpo } from './imprimir.web';
import { AVISO_DE_FOTOS, documentoRelatorioDoAluno } from './pdfRelatorioDoAluno';

const MARCA = { nome: 'Consultoria Fictícia', corPrimaria: '#3355aa', logoUrl: null } as Marca;
const todas = (r = setePorNove(), omitirVazias = false, fotos: Parameters<typeof montarRelatorio>[1]['fotos'] = []) =>
  montarRelatorio(r, { blocos: new Set(BLOCOS_DO_RELATORIO.map((b) => b.id)), omitirVazias, unidade: 'kg', hoje: '2026-12-22', fotos });
const pagina = (secoes: readonly SecaoDoRelatorio[], aluno = 'Aluna Fictícia', marca = MARCA) => {
  const raiz = document.createElement('div');
  raiz.append(montarCorpo(documentoRelatorioDoAluno({ marca, logoDataUri: null, aluno, de: '2026-11-02', ate: '2026-11-22', secoes, geradoEm: new Date('2026-12-22T15:00:00Z') }).corpo));
  return raiz;
};

/** Todo texto que a tela mostra, na ordem. */
const daCelula = (c: Celula) => (typeof c === 'string' ? [c] : [c.fracao === null ? '—' : `${Math.round(c.fracao * 100)}%`]);
const textos = (s: SecaoDoRelatorio): string[] => [s.titulo, ...(s.vazia !== null ? [s.vazia] : s.partes.flatMap((p) => {
  switch (p.tipo) {
    case 'texto': return [p.texto];
    case 'indicadores': return p.itens.flatMap((i) => [i.rotulo, i.valor, i.detalhe ?? '']);
    case 'lista': return [p.titulo ?? '', ...p.itens];
    case 'tabela': return [...p.colunas.map((c) => c.titulo), ...p.linhas.flatMap((l) => ('grupo' in l ? [l.grupo, l.detalhe ?? ''] : l.celulas.flatMap(daCelula)))];
    case 'fotos': return p.pares.map((x) => x.posicao);
  }
}))];

describe('PDF do relatório da ficha', () => {
  it('leva a marca, o período, a data de geração e a conta da adesão', () => {
    const texto = pagina(todas()).textContent ?? '';
    for (const t of ['Consultoria Fictícia', 'Aluna Fictícia', '02/11/2026 a 22/11/2026', '22/12/2026', '77,8%', '7 ÷ 9']) expect(texto).toContain(t);
  });

  it('diz o mesmo que a tela, seção por seção e na mesma ordem', () => {
    for (const secoes of [todas(), todas(relatorio()), todas(setePorNove(), true)]) {
      const texto = pagina(secoes).textContent ?? '';
      let posicao = 0;
      for (const t of secoes.flatMap(textos)) {
        const achado = texto.indexOf(t, posicao);
        expect({ t, achou: achado >= 0 }).toEqual({ t, achou: true });
        posicao = achado + t.length;
      }
    }
  });

  it('avisa que tem fotos do aluno só quando há foto no documento', () => {
    const foto = (uri: string | null) => [{ posicao: 'Frente', data: '2026-11-02', uri }];
    expect(pagina(todas(setePorNove(), false, foto('data:image/jpeg;base64,AAAA'))).textContent).toContain(AVISO_DE_FOTOS);
    for (const semFoto of [[], foto(null)]) expect(pagina(todas(setePorNove(), false, semFoto)).textContent).not.toContain(AVISO_DE_FOTOS);
  });

  it('texto do usuário não vira HTML', () => {
    const ataque = (campo: string) => `"><b>${campo}</b><img src=x onerror=alert(1)>'`;
    const r = relatorio({
      programacao: [trecho('2026-11-02', '2026-11-22', [sessao('a', ataque('sessao'), 1)], { titulo: ataque('plano') })],
      dias: [dia('2026-11-02', 'a', [serie(30, 10)], ataque('exercicio'))],
      recordes: [{ data: '2026-11-02', exercicioId: 'e', exercicio: ataque('recorde'), recordes: [{ tipo: 'MAIOR_CARGA', carga: 30, repeticoes: 10, valor: 30 }] }],
    });
    const raiz = pagina(todas(r, false, [{ posicao: ataque('posicao'), data: '2026-11-02', uri: 'data:image/jpeg;base64,AAAA' }]), ataque('aluno'), { ...MARCA, nome: ataque('marca') });
    expect(raiz.querySelectorAll('b')).toHaveLength(0);
    expect([...raiz.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual(['data:image/jpeg;base64,AAAA']);
    for (const campo of ['sessao', 'plano', 'exercicio', 'recorde', 'posicao', 'aluno', 'marca']) expect(raiz.textContent).toContain(ataque(campo));
  });
});
