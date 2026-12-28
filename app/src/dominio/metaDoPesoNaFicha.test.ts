import { linhaDaMeta, linhaDaMetaEmKg, metaEmKgParaEnvio, metaParaEnvio, opcaoDaMeta, opcoesDaMetaDoAluno, textoDaMeta } from './metaDoPesoNaFicha';

describe('meta do peso na ficha', () => {
  it('abre em "Padrão" quando a meta lida é nula ou ausente', () => {
    expect(opcaoDaMeta(null)).toBe('PADRAO');
    expect(opcaoDaMeta(undefined)).toBe('PADRAO');
    expect(opcaoDaMeta('AUMENTAR')).toBe('AUMENTAR');
  });

  it('"Padrão" vai como PADRAO_DA_CONSULTORIA, nunca nulo; as três metas vão como estão', () => {
    expect(metaParaEnvio('PADRAO')).toBe('PADRAO_DA_CONSULTORIA');
    expect(metaParaEnvio('REDUZIR')).toBe('REDUZIR');
    expect(metaParaEnvio('AUMENTAR')).toBe('AUMENTAR');
    expect(metaParaEnvio('SEM_META')).toBe('SEM_META');
  });

  it('a leitura diz a meta ou "Padrão da consultoria"', () => {
    expect(textoDaMeta(undefined)).toBe('Padrão da consultoria');
    expect(textoDaMeta('SEM_META')).toBe('Sem meta');
  });

  it('a linha da D4 só aparece com REDUZIR ou AUMENTAR', () => {
    expect(linhaDaMeta('REDUZIR', 'equipe')).toBe('Cores pela meta: reduzir o peso');
    expect(linhaDaMeta('AUMENTAR', 'equipe')).toBe('Cores pela meta: aumentar o peso');
    expect(linhaDaMeta('AUMENTAR', 'aluno')).toBe('Verde: no caminho da sua meta');
    expect(linhaDaMeta('SEM_META', 'equipe')).toBeNull();
    expect(linhaDaMeta('SEM_META', 'aluno')).toBeNull();
    expect(linhaDaMeta(undefined, 'aluno')).toBeNull();
  });
});

it('a opção "Padrão da consultoria" diz qual é; sem o padrão carregado, só o nome', () => {
  expect(opcoesDaMetaDoAluno('REDUZIR').map((o) => o.rotulo)).toEqual(['Padrão da consultoria (Reduzir)', 'Reduzir', 'Aumentar', 'Sem meta']);
  expect(opcoesDaMetaDoAluno(null)[0]).toEqual({ valor: 'PADRAO', rotulo: 'Padrão da consultoria' });
});

describe('meta de peso em kg', () => {
  const peso = (data: string, pesoKg: number, metaDoPeso?: 'REDUZIR' | 'AUMENTAR' | 'SEM_META') =>
    ({ id: data, data, pesoKg, variacao: null, observacao: null, metaDoPeso });

  it('sem meta não há linha; sem peso, "—"', () => {
    expect(linhaDaMetaEmKg(null, [peso('2026-10-01', 80)])).toBeNull();
    expect(linhaDaMetaEmKg(undefined, [])).toBeNull();
    expect(linhaDaMetaEmKg(70, [])).toBe('Meta: 70,0 kg · faltam —');
  });

  it('usa o registro mais recente, em qualquer ordem, e arredonda a diferença', () => {
    expect(linhaDaMetaEmKg(70, [peso('2026-10-01', 80, 'REDUZIR'), peso('2026-10-08', 72.3, 'REDUZIR')])).toBe('Meta: 70,0 kg · faltam 2,3 kg');
    expect(linhaDaMetaEmKg(80.5, [peso('2026-10-08', 79.4, 'AUMENTAR')])).toBe('Meta: 80,5 kg · falta 1,1 kg');
    expect(linhaDaMetaEmKg(70, [peso('2026-10-08', 70, 'REDUZIR')])).toBe('Meta: 70,0 kg · na meta');
  });

  it('fora do lado da direção (ou sem direção) diz acima ou abaixo, nunca "atingida"', () => {
    expect(linhaDaMetaEmKg(85, [peso('2026-10-08', 80, 'REDUZIR')])).toBe('Meta: 85,0 kg · 5,0 kg abaixo da meta');
    expect(linhaDaMetaEmKg(70, [peso('2026-10-08', 72, 'AUMENTAR')])).toBe('Meta: 70,0 kg · 2,0 kg acima da meta');
    expect(linhaDaMetaEmKg(70, [peso('2026-10-08', 72, 'SEM_META')])).toBe('Meta: 70,0 kg · 2,0 kg acima da meta');
  });

  it('o envio aceita vírgula; vazio apaga; o que não é número vai para a API recusar', () => {
    expect(metaEmKgParaEnvio(' 70,5 ')).toBe('70.5');
    expect(metaEmKgParaEnvio('  ')).toBe('');
    expect(metaEmKgParaEnvio('abc')).toBe('abc');
  });
});
