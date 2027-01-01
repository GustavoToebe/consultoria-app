import type { Painel } from '../api/financeiroTipos';
import { FONTE_CARREGANDO, FONTE_FALHOU, fontePronta } from './painelDoInicio';
import { resumoDaAgenda } from './resumoDaAgendaDoInicio';

const financeiro = (cobrancas: number, contratosTerminamNoMes?: number) =>
  fontePronta({ proximosRecebimentos: { em7Dias: { cobrancas } }, contratosTerminamNoMes } as unknown as Painel);
const textos = (r: ReturnType<typeof resumoDaAgenda>) => r.linhas.map((l) => l.texto);

describe('resumoDaAgenda', () => {
  it('uma linha por tipo, com a contagem e o link no mesmo Meus; atualizações não entram', () => {
    const r = resumoDaAgenda({ fontes: { financeiro: financeiro(4, 1) }, meus: true, verContratos: true });
    expect(textos(r)).toEqual(['4 cobranças vencem nos próximos 7 dias', '1 contrato termina este mês']);
    expect(r.linhas[0].href).toContain('/treinador/financeiro');
    expect(r.linhas[0].href).toContain('meus=true');
    expect(r.linhas[1].href).toBe('/treinador/contratos');
    expect(r.falhou).toBe(false);
  });

  it('singular, e o contrato abre o Financeiro quando a tela Contratos não existe para a pessoa', () => {
    const r = resumoDaAgenda({ fontes: { financeiro: financeiro(1, 2) }, meus: false, verContratos: false });
    expect(textos(r)).toEqual(['1 cobrança vence nos próximos 7 dias', '2 contratos terminam este mês']);
    expect(r.linhas[1].href).toContain('/treinador/financeiro');
  });

  it('zero, sem permissão, carregando e API sem o campo não aparecem', () => {
    expect(textos(resumoDaAgenda({ fontes: { financeiro: financeiro(0, 0) }, meus: false, verContratos: true }))).toEqual([]);
    expect(textos(resumoDaAgenda({ fontes: {}, meus: false, verContratos: true }))).toEqual([]);
    expect(textos(resumoDaAgenda({ fontes: { financeiro: FONTE_CARREGANDO }, meus: false, verContratos: true }))).toEqual([]);
    expect(textos(resumoDaAgenda({ fontes: { financeiro: financeiro(2) }, meus: false, verContratos: true }))).toEqual(['2 cobranças vencem nos próximos 7 dias']);
  });

  it('a fonte falhou: avisa', () => {
    const r = resumoDaAgenda({ fontes: { financeiro: FONTE_FALHOU }, meus: false, verContratos: true });
    expect([textos(r).length, r.falhou]).toEqual([0, true]);
  });
});
