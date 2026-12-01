import { acaoPrincipalDaDivisao, type EstadoDaDivisao } from './acaoDaDivisao';

const HOJE = '2026-10-21';
const base: EstadoDaDivisao = { data: HOJE, hoje: HOJE, concluida: false, comecado: false, temPendente: true };
const acao = (mudar: Partial<EstadoDaDivisao>) => acaoPrincipalDaDivisao({ ...base, ...mudar });

describe('acaoPrincipalDaDivisao', () => {
  it('sem nada começado: "Começar treino", sem secundário', () => {
    expect(acao({})).toEqual({ principal: 'COMECAR', treinarDeNovo: false });
  });

  it('começado (série marcada ou "Começar" tocado sem série): "Continuar"', () => {
    expect(acao({ comecado: true })).toEqual({ principal: 'CONTINUAR', treinarDeNovo: false });
  });

  it('concluído hoje ("Fiz em parte", com exercício por fazer): "Ver resumo" e "Treinar de novo"', () => {
    expect(acao({ concluida: true, comecado: true })).toEqual({ principal: 'VER_RESUMO', treinarDeNovo: true });
  });

  it('concluído hoje sem nada marcado também conta como concluído', () => {
    expect(acao({ concluida: true })).toEqual({ principal: 'VER_RESUMO', treinarDeNovo: true });
  });

  it('concluído hoje com tudo marcado ("Fiz tudo"): "Ver resumo" sem "Treinar de novo" (antes não havia "Começar")', () => {
    expect(acao({ concluida: true, comecado: true, temPendente: false })).toEqual({ principal: 'VER_RESUMO', treinarDeNovo: false });
  });

  it('reaberto (sem conclusão valendo) volta a "Continuar"', () => {
    expect(acao({ concluida: false, comecado: true })).toEqual({ principal: 'CONTINUAR', treinarDeNovo: false });
  });

  it('concluído em outro dia não muda o principal', () => {
    expect(acao({ data: '2026-10-19', concluida: true, comecado: true })).toEqual({ principal: 'CONTINUAR', treinarDeNovo: false });
    expect(acao({ data: '2026-10-19', concluida: true })).toEqual({ principal: 'COMECAR', treinarDeNovo: false });
    expect(acao({ data: '2026-10-19', concluida: true, temPendente: false })).toEqual({ principal: null, treinarDeNovo: false });
  });

  it('sem exercício por fazer e sem conclusão de hoje: nenhum principal', () => {
    expect(acao({ comecado: true, temPendente: false })).toEqual({ principal: null, treinarDeNovo: false });
  });
});
