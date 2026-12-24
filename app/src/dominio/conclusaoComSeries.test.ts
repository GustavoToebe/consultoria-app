import type { Configuracao, Sessao } from '../api/tipos';
import {
  algumaSerieMarcada, conclusaoLiberada, MOTIVO_SEM_SERIES, motivoSemSeries, SEM_SERIES_MARCADAS, sessaoSoGuia, treinoTemSerieMarcada,
} from './conclusaoComSeries';
import { seloDaConclusao } from './conclusaoNaTela';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';

type SerieDeTeste = { uid: string; tipo: string | null; cardio?: unknown; tecnica?: unknown };
const comSeries = (...exercicios: SerieDeTeste[][]) =>
  ({ exercicios: exercicios.map((series) => ({ modalidade: 'MAQUINA', series })) }) as unknown as Pick<Sessao, 'exercicios'>;
const deCardio = (...series: SerieDeTeste[]) => ({ exercicios: [{ modalidade: 'CARDIO', series }] }) as unknown as Pick<Sessao, 'exercicios'>;

const sessao = comSeries([{ uid: 'a1', tipo: 'WARM_UP' }, { uid: 'a2', tipo: 'WORKING' }], [{ uid: 'b1', tipo: 'WORKING' }]);

describe('concluir só com pelo menos uma série marcada (D1, 21/12)', () => {
  it('nenhuma série marcada: não conclui', () => {
    expect(algumaSerieMarcada(sessao, CONFIGURACAO_PADRAO, () => false)).toBe(false);
    expect(conclusaoLiberada(sessao, CONFIGURACAO_PADRAO, () => false)).toBe(false);
  });

  it('uma série de trabalho basta; só o aquecimento anotado não libera (23/12, o mesmo do servidor)', () => {
    for (const metodologia of [CONFIGURACAO_PADRAO, null]) {
      expect(algumaSerieMarcada(sessao, metodologia, (uid) => uid === 'a1')).toBe(false);
      expect(conclusaoLiberada(sessao, metodologia, (uid) => uid === 'a1')).toBe(false);
      expect(conclusaoLiberada(sessao, metodologia, (uid) => uid === 'a1' || uid === 'b1')).toBe(true);
      expect(conclusaoLiberada(sessao, metodologia, (uid) => uid === 'b1')).toBe(true);
    }
  });

  const treino = { planoVersaoId: 'v1', sessaoUid: 's1', serieUid: 'a2', data: '2026-12-21' };
  const registro = (parcial: Partial<{ planoVersaoId: string; sessaoUid: string; serieUid: string; data: string; concluida: boolean }>) => ({ ...treino, concluida: true, ...parcial });

  it('nos registros: só conta série concluída da mesma versão, sessão e dia', () => {
    expect(treinoTemSerieMarcada([], treino)).toBe(false);
    expect(treinoTemSerieMarcada([registro({ concluida: false })], treino)).toBe(false);
    expect(treinoTemSerieMarcada([registro({ data: '2026-12-20' })], treino)).toBe(false);
    expect(treinoTemSerieMarcada([registro({ sessaoUid: 's2' })], treino)).toBe(false);
    expect(treinoTemSerieMarcada([registro({ planoVersaoId: 'v2' })], treino)).toBe(false);
    expect(treinoTemSerieMarcada([registro({ concluida: false }), registro({})], treino)).toBe(true);
  });

  it('nos registros, com a sessão do plano: o aquecimento anotado não vale; sem ela, o servidor decide', () => {
    const aquecimento = registro({ serieUid: 'a1' });
    expect(treinoTemSerieMarcada([aquecimento], treino, sessao, CONFIGURACAO_PADRAO)).toBe(false);
    expect(treinoTemSerieMarcada([aquecimento, registro({})], treino, sessao, CONFIGURACAO_PADRAO)).toBe(true);
    expect(treinoTemSerieMarcada([aquecimento], treino)).toBe(true);
  });

  it('o código da recusa é o do servidor e o motivo é o do botão', () => {
    expect(SEM_SERIES_MARCADAS).toBe('SEM_SERIES_MARCADAS');
    expect(MOTIVO_SEM_SERIES).toBe('Marque pelo menos uma série');
    expect(motivoSemSeries(sessao, () => false)).toBe(MOTIVO_SEM_SERIES);
    // Quem já marcou o aquecimento precisa saber por que ele não basta.
    expect(motivoSemSeries(sessao, (uid) => uid === 'a1')).toBe('Marque pelo menos uma série além do aquecimento e do feeder');
  });
});

describe('sessão só-guia (Aquecimento e FS, decisão de 21/12)', () => {
  it('só aquecimento e feeder: conclui sem série marcada', () => {
    const soGuia = comSeries([{ uid: 'a1', tipo: 'WARM_UP' }, { uid: 'a2', tipo: 'FEEDER' }], [{ uid: 'b1', tipo: 'FEEDER' }]);
    expect(sessaoSoGuia(soGuia, CONFIGURACAO_PADRAO)).toBe(true);
    expect(conclusaoLiberada(soGuia, CONFIGURACAO_PADRAO, () => false)).toBe(true);
    // Sem metodologia vale a padrão.
    expect(sessaoSoGuia(soGuia, null)).toBe(true);
  });

  it('sessão sem série nenhuma não tem o que marcar: conclui', () => {
    expect(sessaoSoGuia({ exercicios: [] }, CONFIGURACAO_PADRAO)).toBe(true);
    expect(sessaoSoGuia(comSeries([]), CONFIGURACAO_PADRAO)).toBe(true);
  });

  it('uma série de trabalho, de cardio ou com técnica tira a sessão do só-guia', () => {
    expect(sessaoSoGuia(sessao, CONFIGURACAO_PADRAO)).toBe(false);
    expect(sessaoSoGuia(comSeries([{ uid: 'c', tipo: 'WARM_UP', cardio: { tipo: 'CONTINUO' } }]), CONFIGURACAO_PADRAO)).toBe(false);
    expect(sessaoSoGuia(comSeries([{ uid: 't', tipo: 'FEEDER', tecnica: { tipo: 'CLUSTER' } }]), CONFIGURACAO_PADRAO)).toBe(false);
  });

  // Os mesmos casos do servidor (`IndiceVersao.sessaoSoGuia`: cardio é a modalidade do exercício; tipo desconhecido ou
  // sem tipo pede registro), para os dois lados nunca discordarem sobre quem conclui sem série.
  it('espelho do servidor: exercício de cardio, tipo desconhecido ou sem tipo pedem registro', () => {
    expect(sessaoSoGuia(deCardio({ uid: 'c1', tipo: 'WARM_UP' }), CONFIGURACAO_PADRAO)).toBe(false);
    expect(sessaoSoGuia(comSeries([{ uid: 'x', tipo: 'NAO_EXISTE' }]), CONFIGURACAO_PADRAO)).toBe(false);
    expect(sessaoSoGuia(comSeries([{ uid: 'x', tipo: null }]), CONFIGURACAO_PADRAO)).toBe(false);
    // Um exercício só de aquecimento ao lado de outro com trabalho: a sessão pede registro (é a sessão que conta).
    expect(sessaoSoGuia(comSeries([{ uid: 'a', tipo: 'WARM_UP' }], [{ uid: 'w', tipo: 'WORKING' }]), CONFIGURACAO_PADRAO)).toBe(false);
    // Exercício só de aquecimento numa sessão só de guia: conclui (o `ehSerieSomenteGuia` da tela diria o contrário).
    expect(sessaoSoGuia(comSeries([{ uid: 'a', tipo: 'WARM_UP' }]), CONFIGURACAO_PADRAO)).toBe(true);
  });

  it('o "somenteGuia" antigo do tipo é lido e ignorado: a sessão só de aquecimento conclui sem série (23/12)', () => {
    const antigo: Configuracao = {
      ...CONFIGURACAO_PADRAO,
      tipos: CONFIGURACAO_PADRAO.tipos.map((t) => (t.codigo === 'WARM_UP' ? { ...t, somenteGuia: false } : t)),
    };
    expect(sessaoSoGuia(comSeries([{ uid: 'a1', tipo: 'WARM_UP' }]), antigo)).toBe(true);
  });
});

describe('selo único da comemoração (D2, 21/12)', () => {
  it('todas as séries feitas: só "Treino completo", verde', () => {
    expect(seloDaConclusao({ total: 15, feitas: 15, soGuia: false, resultado: 'COMPLETA' })).toEqual({ texto: 'Treino completo', tipo: 'sucesso' });
  });

  it('parcial: "Fiz em parte · 8 de 15 séries", âmbar, mesmo que o aluno tenha escolhido "Fiz tudo"', () => {
    expect(seloDaConclusao({ total: 15, feitas: 8, soGuia: false, resultado: 'PARCIAL' })).toEqual({ texto: 'Fiz em parte · 8 de 15 séries', tipo: 'atencao' });
    expect(seloDaConclusao({ total: 15, feitas: 8, soGuia: false, resultado: 'COMPLETA' })).toEqual({ texto: 'Fiz em parte · 8 de 15 séries', tipo: 'atencao' });
    expect(seloDaConclusao({ total: 1, feitas: 0, soGuia: false, resultado: 'PARCIAL' }).texto).toBe('Fiz em parte · 0 de 1 série');
  });

  it('nunca "0 de 0": só-guia é "Treino completo"; sem série prevista vale o resultado, sem números', () => {
    expect(seloDaConclusao({ total: 0, feitas: 0, soGuia: true, resultado: 'PARCIAL' })).toEqual({ texto: 'Treino completo', tipo: 'sucesso' });
    expect(seloDaConclusao({ total: 0, feitas: 0, soGuia: false, resultado: 'COMPLETA' }).texto).toBe('Treino completo');
    expect(seloDaConclusao({ total: 0, feitas: 0, soGuia: false, resultado: 'PARCIAL' })).toEqual({ texto: 'Fiz em parte', tipo: 'atencao' });
    for (const r of ['COMPLETA', 'PARCIAL', null] as const) {
      expect(seloDaConclusao({ total: 0, feitas: 0, soGuia: false, resultado: r }).texto).not.toMatch(/0 de 0/);
    }
  });
});
