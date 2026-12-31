import type { MarcacaoDoDia, RefeicaoMarcada } from '../api/tipos';
import { diaFundido, fundirMarcacoes } from './marcacaoFundida';
import { avisoAoSairComPendencias, naoEnviadosDoAparelho } from './treinosNaoEnviados';

const m = (refeicaoUid: string): RefeicaoMarcada => ({ refeicaoUid, kcal: 100, proteina: 10, carboidrato: 5, gordura: 2 });
const dia = (data: string, ...itens: string[]): MarcacaoDoDia => ({ data, refeicoesMarcadas: itens.map(m), refeicoes: [{ uid: 'r1', nome: 'Café', itens: 2 }] });
const local = (data: string, situacao: 'LOCAL' | 'ENVIADO' | 'FALHOU', ...itens: string[]) => ({ ...dia(data, ...itens), situacao });

describe('fundirMarcacoes', () => {
  it('dia só no servidor, só no aparelho e nos dois (o do aparelho ganha)', () => {
    const mapa = fundirMarcacoes([local('2026-12-18', 'LOCAL', 'a', 'b'), local('2026-12-19', 'ENVIADO', 'c')], [dia('2026-12-17', 'x'), dia('2026-12-18', 'y')]);
    expect(diaFundido(mapa, '2026-12-17').refeicoesMarcadas.map((x) => x.refeicaoUid)).toEqual(['x']);
    expect(diaFundido(mapa, '2026-12-18').refeicoesMarcadas.map((x) => x.refeicaoUid)).toEqual(['a', 'b']);
    expect(diaFundido(mapa, '2026-12-19').refeicoesMarcadas.map((x) => x.refeicaoUid)).toEqual(['c']);
  });

  it('desmarcar tudo no aparelho vale mais que o servidor', () => {
    const mapa = fundirMarcacoes([local('2026-12-18', 'LOCAL')], [dia('2026-12-18', 'y')]);
    expect(diaFundido(mapa, '2026-12-18').refeicoesMarcadas).toEqual([]);
  });

  it('o dia que FALHOU continua local', () => {
    const mapa = fundirMarcacoes([local('2026-12-18', 'FALHOU', 'a')], [dia('2026-12-18', 'y')]);
    expect(diaFundido(mapa, '2026-12-18').refeicoesMarcadas.map((x) => x.refeicaoUid)).toEqual(['a']);
  });

  it('dia sem registro é vazio, nunca ausente', () => {
    expect(diaFundido(fundirMarcacoes([], []), '2026-12-18')).toEqual({ data: '2026-12-18', refeicoesMarcadas: [], refeicoes: [] });
  });
});

describe('aviso de "Sair" com marcação da dieta', () => {
  const fila = (marcacoes: { situacao: 'LOCAL' | 'ENVIADO' | 'FALHOU'; data: string }[]) => ({
    registros: [], sessoesConcluidasNoAparelho: [], mobilidadeNoAparelho: [], aguaNoAparelho: [], notasNoAparelho: [], midias: [],
    marcacoesNoAparelho: marcacoes,
  });

  it('conta os dias LOCAL ou FALHOU; enviado não conta', () => {
    expect(avisoAoSairComPendencias(...naoEnviadosDoAparelho(fila([{ situacao: 'ENVIADO', data: '2026-12-17' }])))).toBeNull();
    expect(avisoAoSairComPendencias(...naoEnviadosDoAparelho(fila([{ situacao: 'LOCAL', data: '2026-12-18' }])))).toBe(
      'Você tem marcação da dieta de 1 dia ainda não enviada. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo.',
    );
    expect(avisoAoSairComPendencias(...naoEnviadosDoAparelho(fila([{ situacao: 'LOCAL', data: '2026-12-18' }, { situacao: 'FALHOU', data: '2026-12-17' }])))).toContain('marcação da dieta de 2 dias');
  });

  it('sem o campo (fila antiga) não quebra', () => {
    const { marcacoesNoAparelho: _, ...sem } = fila([]);
    expect(avisoAoSairComPendencias(...naoEnviadosDoAparelho(sem))).toBeNull();
  });
});
