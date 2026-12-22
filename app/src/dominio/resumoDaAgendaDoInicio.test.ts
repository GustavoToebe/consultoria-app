import type { Painel } from '../api/financeiroTipos';
import type { PainelTreinador } from '../api/tipos';
import { FONTE_CARREGANDO, FONTE_FALHOU, fontePronta } from './painelDoInicio';
import { resumoDaAgenda } from './resumoDaAgendaDoInicio';

const painel = (atualizacoesProximas: number | null) => fontePronta({ atualizacoesProximas } as unknown as PainelTreinador);
const financeiro = (cobrancas: number, contratosTerminamNoMes?: number) =>
  fontePronta({ proximosRecebimentos: { em7Dias: { cobrancas } }, contratosTerminamNoMes } as unknown as Painel);
const textos = (r: ReturnType<typeof resumoDaAgenda>) => r.linhas.map((l) => l.texto);

describe('resumoDaAgenda', () => {
  it('uma linha por tipo, com a contagem e o link no mesmo Meus', () => {
    const r = resumoDaAgenda({ fontes: { painel: painel(35), financeiro: financeiro(4, 1) }, meus: true, verContratos: true });
    expect(textos(r)).toEqual(['35 atualizações nos próximos 7 dias', '4 cobranças vencem nos próximos 7 dias', '1 contrato termina este mês']);
    expect(r.linhas[0].href).toContain('meus=true');
    expect(r.linhas[1].href).toContain('/treinador/financeiro');
    expect(r.linhas[2].href).toBe('/treinador/contratos');
    expect(r.falhou).toBe(false);
  });

  it('singular, e o contrato abre o Financeiro quando a tela Contratos não existe para a pessoa', () => {
    const r = resumoDaAgenda({ fontes: { painel: painel(1), financeiro: financeiro(1, 2) }, meus: false, verContratos: false });
    expect(textos(r)).toEqual(['1 atualização nos próximos 7 dias', '1 cobrança vence nos próximos 7 dias', '2 contratos terminam este mês']);
    expect(r.linhas[2].href).toContain('/treinador/financeiro');
  });

  it('zero, sem permissão, carregando e API sem o campo não aparecem', () => {
    expect(textos(resumoDaAgenda({ fontes: { painel: painel(0), financeiro: financeiro(0, 0) }, meus: false, verContratos: true }))).toEqual([]);
    expect(textos(resumoDaAgenda({ fontes: { painel: painel(null) }, meus: false, verContratos: true }))).toEqual([]);
    expect(textos(resumoDaAgenda({ fontes: { painel: FONTE_CARREGANDO, financeiro: financeiro(2) }, meus: false, verContratos: true }))).toEqual(['2 cobranças vencem nos próximos 7 dias']);
  });

  it('uma fonte falhou: avisa e mantém a outra', () => {
    const r = resumoDaAgenda({ fontes: { painel: FONTE_FALHOU, financeiro: financeiro(2) }, meus: false, verContratos: true });
    expect([textos(r).length, r.falhou]).toEqual([1, true]);
  });
});
