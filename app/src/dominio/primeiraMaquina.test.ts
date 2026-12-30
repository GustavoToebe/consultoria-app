import type { ExercicioPlano, RecordesDoPacote } from '../api/tipos';
import { grupoDaMontagem, type MontagemDoAparelho } from './aparelho';
import { exercicio, serie } from './exemplosDeTreino.apoioTeste';
import { gruposDeRecordes } from './historicoDoExercicio';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { marcaDoRegistro, melhores, recordesDoExercicio, type RegistroParaRecorde } from './recordesPessoais';
import { recordeDaWs } from './telaDoExercicio';
import { exerciciosDaEvolucao } from './tendenciaDoExercicio';

/** Item 7 de "Carga e ajustes": anotar só um ajuste não pode separar quem nunca tinha informado máquina do próprio histórico. */
const HOJE = '2026-12-28';
const montagem = (aparelhoId: string, extra: Partial<MontagemDoAparelho> = {}): MontagemDoAparelho => ({
  aparelhoId, apelido: 'Máquina 1', ajustes: [{ nome: 'Banco', posicao: 4, limite: null }], esquerdo: [], direito: [], ...extra,
});
const primeira = montagem('padrao-x1');
const supino: ExercicioPlano = exercicio('e1', { exercicioId: 'x1', nome: 'Supino', series: [serie('s1')] });
const reg = (carga: number, extra: Partial<RegistroParaRecorde> = {}): RegistroParaRecorde => ({
  planoVersaoId: 'v1', exercicioUid: 'e1', serieUid: 's1', exercicioId: 'x1', data: HOJE, carga, repeticoes: 8, concluida: true, etapas: null, ...extra,
});
const pacote: RecordesDoPacote = { ate: HOJE, exercicios: { x1: melhores([{ carga: 50, repeticoes: 8 }])! } };
const doDia = (registro: RegistroParaRecorde) => recordesDoExercicio({
  recordes: pacote, exercicio: supino, metodologia: CONFIGURACAO_PADRAO, versaoId: 'v1', data: HOJE, registros: [registro], serieDaVersao: () => null,
}).s1?.map((r) => r.tipo);

describe('primeira máquina do exercício (sem nome)', () => {
  it('o recorde continua contra o histórico sem montagem, mesmo depois de renomear', () => {
    expect(doDia(reg(55, { montagem: primeira }))).toEqual(['MAIOR_CARGA', 'MAIOR_VOLUME']);
    expect(doDia(reg(55, { montagem: { ...primeira, apelido: 'Perto da janela' } }))).toEqual(['MAIOR_CARGA', 'MAIOR_VOLUME']);
  });

  it('a comparação da WS com a última vez continua', () => {
    const hoje = marcaDoRegistro(reg(55, { montagem: primeira }))!;
    expect(recordeDaWs(hoje, { carga: 50, repeticoes: 8, data: '2026-12-21' })?.tipo).toBe('MAIS_CARGA');
  });

  it('evolução e histórico ficam num grupo só', () => {
    const feita = (carga: number, m?: MontagemDoAparelho) => ({
      trabalho: true, concluida: true, carga, repeticoes: 8, etapas: null, placas: null, pesoDaPlacaKg: null, ...(m && { montagem: m }),
    });
    const dia = (data: string, s: ReturnType<typeof feita>) => ({ data, sessoes: [{ exercicios: [{ exercicioId: 'x1', nome: 'Supino', grupoMuscular: 'Peito', series: [s] }] }] });
    // O `perfilId` é o que um servidor sem a regra devolveria: com a montagem em mãos, vale a regra do app.
    const [e] = exerciciosDaEvolucao([dia('2026-12-21', feita(50)), dia(HOJE, { ...feita(55, primeira), perfilId: 'padrao-x1' } as ReturnType<typeof feita>)] as never);
    expect(e!.posicoes.map((p) => [p.valor, p.rotulo, p.registros.length])).toEqual([['', 'Sem posição informada', 2]]);
    expect(gruposDeRecordes(pacote.exercicios, 'x1', []).map((g) => g.titulo)).toEqual([null]);
  });

  it('máquina diferente e posição da alavanca continuam sem se comparar', () => {
    expect(grupoDaMontagem(primeira)).toBeUndefined();
    expect(grupoDaMontagem(montagem('a2', { apelido: 'Máquina 2' }))).toBe('a2');
    expect(grupoDaMontagem(montagem('a1'))).toBe('a1');
    expect(grupoDaMontagem({ ...primeira, perfil: { id: 'p3', rotulo: '3' } })).toBe('padrao-x1|p3');
    expect(doDia(reg(55, { montagem: montagem('a2') }))).toBeUndefined();
    expect(doDia(reg(55, { montagem: { ...primeira, perfil: { id: 'p3', rotulo: '3' } } }))).toBeUndefined();
  });
});
