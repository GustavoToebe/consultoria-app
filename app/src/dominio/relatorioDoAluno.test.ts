import { medidasVazias } from './avaliacaoFisica';
import { BLOCOS_DO_RELATORIO, montarRelatorio, periodoDoRelatorio, separarSeries, textoDaTaxa, type BlocoDoRelatorio, type OpcoesDoRelatorio, type Parte } from './relatorioDoAluno';
import { dia, relatorio, serie, setePorNove } from './relatorioDoAluno.apoioTeste';
import { telaParaKg } from './unidadeDeCarga';

const opcoes = (outras: Partial<OpcoesDoRelatorio> = {}): OpcoesDoRelatorio => ({
  blocos: new Set(BLOCOS_DO_RELATORIO.map((b) => b.id)), omitirVazias: false, unidade: 'kg', hoje: '2026-12-22', fotos: [], ...outras,
});
const secao = (r: Parameters<typeof montarRelatorio>[0], id: BlocoDoRelatorio, o = opcoes()) => {
  const s = montarRelatorio(r, o).find((x) => x.id === id);
  if (!s) throw new Error(`Sem a seção ${id}`);
  return s;
};
const tabela = (partes: Parte[]) => partes.find((p) => p.tipo === 'tabela') as Extract<Parte, { tipo: 'tabela' }>;
const tudo = (x: unknown) => JSON.stringify(x);

describe('relatório do aluno', () => {
  it('7 de 9 mostra 77,8% com a conta à vista', () => {
    const s = secao(setePorNove(), 'ADESAO');
    expect(tudo(s.partes)).toContain('77,8%');
    expect(tudo(s.partes)).toContain('7 de 9 treinos previstos: 7 ÷ 9 = 77,8%.');
    expect(textoDaTaxa(null)).toBe('—');
    expect(textoDaTaxa(1)).toBe('100,0%');
  });

  it('intervalo vazio: "—" com a explicação, e as seções vazias podem sair', () => {
    const r = relatorio();
    const s = secao(r, 'ADESAO');
    expect(tudo(s.partes)).toContain('"valor":"—"');
    expect(tudo(s.partes)).toContain('Nenhum plano publicado valia nestes dias.');
    expect(montarRelatorio(r, opcoes({ omitirVazias: true })).map((x) => x.id)).toEqual(['AUSENCIAS']);
    expect(montarRelatorio(r, opcoes())).toHaveLength(BLOCOS_DO_RELATORIO.length);
  });

  it('cargas em kg e lb: guarda em kg, mostra numa unidade só e não inventa mudança', () => {
    const r = relatorio({ dias: [dia('2026-11-02', 'a', [serie(telaParaKg(100, 'lb'), 10)]), dia('2026-11-09', 'a', [serie(telaParaKg(100, 'lb'), 10)])] });
    const emLb = tabela(secao(r, 'EXERCICIOS', opcoes({ unidade: 'lb' })).partes);
    expect(tudo(emLb)).toContain('100 lb × 10 para 100 lb × 10 · Estável');
    expect(tudo(emLb)).toContain('2.000 lb');
    expect(tudo(tabela(secao(r, 'EXERCICIOS').partes))).not.toContain(' lb');
  });

  it('separa o que fica fora da evolução com o motivo', () => {
    const umLado = { aparelhoId: '00000000-0000-4000-8000-000000000001', apelido: 'Leg', ajustes: [], esquerdo: [{ nome: 'Suporte 1', anilhas: [{ kg: 20, quantidade: 2 }] }], direito: [] };
    const r = relatorio({ dias: [dia('2026-11-02', 'a', [serie(30, 10), serie(null, 12), serie(40, 8, { montagem: umLado }), serie(10, 10, { trabalho: false, papel: 'AQUECIMENTO' }), serie(30, null)])] });
    expect(separarSeries(r.dias).fora).toEqual({ montagemIncompleta: 1, semCarga: 1, semRepeticoes: 0, deApoio: 1 });
    const linhas = tabela(secao(r, 'EXERCICIOS').partes).linhas;
    // 30 × 10 conhecido; a série sem repetições deixa o volume como subtotal.
    expect(linhas[1]).toEqual({ celulas: ['nov/2026', '1', '2', '30 kg × 10', '300 kg *'] });
    expect(tudo(secao(r, 'AUSENCIAS').partes)).toContain('1 série com anilhas de um lado só');
  });

  it('registro ausente é "—", zero é zero', () => {
    const meses = tabela(secao({ ...setePorNove(), ate: '2026-12-05' }, 'MESES').partes).linhas;
    expect(meses[0]).toEqual({ celulas: ['nov/2026', '7', '7', '2.100 kg', '0'] });
    expect(meses[1]).toEqual({ celulas: ['dez/2026', '0', '0', '—', '0'] });
  });

  it('medidas do aluno e em polegadas não entram na mesma linha das do profissional', () => {
    const de = (data: string, cintura: number, extra = {}) => ({ data, medidas: { ...medidasVazias(), cintura }, ...extra });
    const r = relatorio({ avaliacoes: [de('2026-11-03', 80), de('2026-11-10', 31, { unidade: 'POL' }), de('2026-11-20', 78, { origem: 'ALUNO' })] });
    expect(tabela(secao(r, 'MEDIDAS').partes).linhas.map((l) => ('celulas' in l ? [l.celulas[0], l.celulas[1], l.celulas[3]] : l))).toEqual([
      ['Cintura', '31,0 pol (10/11)', 'Uma medida só'],
      ['Cintura', '80,0 cm (03/11)', 'Uma medida só'],
      ['Cintura (informado pelo aluno)', '78,0 cm (20/11)', 'Uma medida só'],
    ]);
  });

  it('medidas e fotos só com a seção escolhida; sem permissão a seção não tem dado para vazar', () => {
    const r = relatorio({ pesos: [{ data: '2026-11-20', pesoKg: 79 }, { data: '2026-11-03', pesoKg: 80 }] });
    expect(tudo(montarRelatorio(r, opcoes({ blocos: new Set<BlocoDoRelatorio>(['ADESAO', 'AUSENCIAS']) })))).not.toContain('80 kg');
    expect(tabela(secao(r, 'MEDIDAS').partes).linhas).toEqual([{ celulas: ['Peso', '80 kg (03/11)', '79 kg (20/11)', '−1,0 kg'] }]);
    expect(secao(relatorio({ pesos: null, avaliacoes: null }), 'MEDIDAS').vazia).not.toBeNull();
  });

  it('frequência longa agrupa por mês', () => {
    const linhas = tabela(secao({ ...setePorNove(), de: '2026-01-05', ate: '2026-12-20' }, 'FREQUENCIA').partes).linhas;
    expect(linhas).toHaveLength(12);
    expect(linhas[10]).toEqual({ celulas: ['nov/2026', '9', '7', { fracao: 7 / 9 }, ''] });
  });

  it('períodos: 30 dias, 3 e 6 meses com fim de mês e desde o início', () => {
    expect(periodoDoRelatorio('30', '2026-12-22')).toEqual({ de: '2026-11-23', ate: '2026-12-22' });
    expect(periodoDoRelatorio('3M', '2026-12-22')).toEqual({ de: '2026-09-23', ate: '2026-12-22' });
    expect(periodoDoRelatorio('6M', '2026-08-31')).toEqual({ de: '2026-03-01', ate: '2026-08-31' });
    expect(periodoDoRelatorio('INICIO', '2026-12-22').de).toBeNull();
  });
});
