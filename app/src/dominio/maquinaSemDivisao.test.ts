import type { Serie } from '../api/tipos';
import { comSemDivisao, lerMontagem, montagensDoAparelho, normalizarAparelhos, type Aparelho, type MontagemDoAparelho } from './aparelho';
import { aposEnvio, comPendencias, diferencasDoConflito, edicoesPendentes, fundirDoServidor, lerAparelhosLocais } from './aparelhoSincronizado';
import { exercicio, serie, sessao } from './exemplosDeTreino.apoioTeste';
import { comMarcaDeSemDivisao, maquinaSemDivisao } from './maquinaSemDivisao';

// Dados fictícios.
const DIVISAO = [{ nome: 'Em cima', percentual: 70 }, { nome: 'Embaixo', percentual: 30 }];
const suporte = (nome: string, kg: number) => ({ nome, anilhas: [{ kg, quantidade: 1 }] });
const montagem = (extra: Partial<MontagemDoAparelho> = {}): MontagemDoAparelho => ({ aparelhoId: 'padrao-leg', apelido: 'Máquina 1', ajustes: [], esquerdo: [], direito: [], ...extra });
const nosPontos = montagem({ esquerdo: [suporte('Em cima', 20)], direito: [suporte('Em cima', 20)] });
const maquina: Aparelho = { id: 'padrao-leg', apelido: 'Máquina 1', arquivado: false, semDivisao: true, ultimas: {} };
const outra: Aparelho = { id: 'b', apelido: 'Leg da outra academia', arquivado: false, ultimas: {} };

describe('Minha máquina não divide o peso', () => {
  it('fica na máquina, cria a que faltava, dá para desfazer e não apaga o resto do cadastro', () => {
    const criada = comSemDivisao([outra], { id: 'padrao-leg', apelido: 'Máquina 1' }, true);
    expect(criada).toEqual([outra, maquina]);
    const comAjuste = { ...maquina, ajustes: [{ nome: 'Banco', posicao: 4, limite: null }], arquivado: true };
    expect(comSemDivisao([comAjuste], maquina, false)).toEqual([{ ...comAjuste, semDivisao: false, arquivado: false }]);
    // Guardada no celular e lida de novo.
    expect(normalizarAparelhos(JSON.parse(JSON.stringify(criada)))[1]).toMatchObject({ semDivisao: true });
    const cheia = Array.from({ length: 100 }, (_, i) => ({ ...outra, id: `m${i}` }));
    expect(comSemDivisao(cheia, maquina, true)).toHaveLength(100);
  });

  it('vale para a máquina da série; em outra máquina, ou já lançada ponto a ponto, segue por ponto', () => {
    const lista = [maquina, outra];
    expect(maquinaSemDivisao(lista, 'leg', null, DIVISAO)?.id).toBe('padrao-leg');
    expect(maquinaSemDivisao(lista, 'leg', montagem(), DIVISAO)?.id).toBe('padrao-leg');
    expect(maquinaSemDivisao(lista, 'leg', montagem({ aparelhoId: 'b' }), DIVISAO)).toBeNull();
    expect(maquinaSemDivisao(lista, 'leg', nosPontos, DIVISAO)).toBeNull();
    // Anilhas fora dos pontos pedidos é o lançamento de quem não divide.
    expect(maquinaSemDivisao(lista, 'leg', montagem({ esquerdo: [suporte('Suporte 1', 20)] }), DIVISAO)?.id).toBe('padrao-leg');
    expect(maquinaSemDivisao(lista, 'supino', null, DIVISAO)).toBeNull();
    expect(maquinaSemDivisao([{ ...maquina, semDivisao: false }], 'leg', null, DIVISAO)).toBeNull();
  });

  it('sincroniza: marca e desfaz sobem, o servidor traz de volta e o conflito diz o que difere', () => {
    const local = comPendencias([], comSemDivisao([], maquina, true));
    expect(edicoesPendentes(local)[0]).toMatchObject({ id: 'padrao-leg', versaoBase: 0, semDivisao: true });
    const doServidor = { id: 'padrao-leg', versao: 1, apelido: 'Máquina 1', ajustes: [], perfis: [], arquivado: false, semDivisao: true, ultimas: {} };
    const enviada = aposEnvio(local, edicoesPendentes(local), [{ id: 'padrao-leg', situacao: 'ACEITO', motivo: null, aparelho: doServidor }]);
    expect(enviada[0]).toMatchObject({ situacao: 'ENVIADO', semDivisao: true });
    // Em outro celular.
    expect(fundirDoServidor([], [doServidor])[0]).toMatchObject({ semDivisao: true, situacao: 'ENVIADO' });
    // Desfazer vai como falso: ausente o servidor manteria.
    const desfeita = comPendencias(enviada, comSemDivisao(enviada, maquina, false));
    expect(edicoesPendentes(desfeita)[0]).toMatchObject({ versaoBase: 1, semDivisao: false });
    expect(lerAparelhosLocais(JSON.parse(JSON.stringify(desfeita)))[0]).toMatchObject({ semDivisao: false });
    // "Não divide: não" e nunca ter dito são o mesmo cadastro.
    expect(comPendencias([{ ...outra, versao: 1, situacao: 'ENVIADO' }], comSemDivisao([outra], outra, false))[0]).toMatchObject({ situacao: 'ENVIADO' });
    expect(diferencasDoConflito({ ...desfeita[0]!, situacao: 'CONFLITO', conflito: { ...doServidor, versao: 2 } })).toEqual([{ campo: 'Divide o peso', aqui: 'Sim', servidor: 'Não' }]);
  });
});

describe('a marca em cada série', () => {
  const treino = (series: Serie[], exercicioId = 'leg') => ({
    versaoId: 'v1', conteudo: { sessoes: [sessao('sa', [exercicio('e1', { exercicioId, series, perfilDeResistencia: { divisao: DIVISAO } })])] } as never,
  });
  const plano = treino([serie('s1'), serie('s2', { perfilDeResistencia: { recado: 'devagar' } })]);
  const dados = { planoVersaoId: 'v1', exercicioUid: 'e1', serieUid: 's1', exercicioId: 'leg' as string | null, carga: 80 as number | null, repeticoes: 8 as number | null, concluida: true, montagem: null as MontagemDoAparelho | null };

  it('entra na série que pedia o peso por ponto, mesmo sem montagem, e guarda a máquina', () => {
    expect(comMarcaDeSemDivisao(dados, [maquina], plano).montagem).toEqual({ ...montagem(), semDivisao: true });
    const ajustada = montagem({ ajustes: [{ nome: 'Banco', posicao: 4, limite: null }] });
    expect(comMarcaDeSemDivisao({ ...dados, montagem: ajustada }, [maquina], plano).montagem).toEqual({ ...ajustada, semDivisao: true });
  });

  it('sem montagem na série, leva os ajustes que a máquina já guarda: os deste exercício, senão os do cadastro', () => {
    const banco = (posicao: number) => [{ nome: 'Banco', posicao, limite: 8 }];
    const comAjustes = { ...maquina, ajustes: banco(4) };
    expect(comMarcaDeSemDivisao(dados, [comAjustes], plano).montagem).toEqual({ ...montagem({ ajustes: banco(4) }), semDivisao: true });
    const usada = { ...comAjustes, ultimas: { leg: { montagem: montagem({ ajustes: banco(6) }), data: '2026-12-20', em: '2026-12-20T10:00:00Z' } } };
    expect(comMarcaDeSemDivisao(dados, [usada], plano).montagem).toEqual({ ...montagem({ ajustes: banco(6) }), semDivisao: true });
  });

  it('não entra onde não cabe: máquina que divide, série sem pedido, outro exercício, por ponto, sem registro ou outra versão', () => {
    expect(comMarcaDeSemDivisao(dados, [{ ...maquina, semDivisao: false }], plano)).toBe(dados);
    for (const mudanca of [{ serieUid: 's2' }, { exercicioId: 'alternativa' }, { exercicioId: null }, { montagem: nosPontos }, { planoVersaoId: 'v0' }, { carga: null, repeticoes: null, concluida: false }]) {
      const d = { ...dados, ...mudanca };
      expect(comMarcaDeSemDivisao(d, [maquina, { ...maquina, id: 'padrao-alternativa' }], plano)).toBe(d);
    }
    expect(comMarcaDeSemDivisao(dados, [maquina], null)).toBe(dados);
  });

  it('a marca copiada da última vez sai quando a máquina passou a dividir', () => {
    const copiada = { ...dados, montagem: montagem({ semDivisao: true }) };
    expect(comMarcaDeSemDivisao(copiada, [{ ...maquina, semDivisao: false }], plano).montagem).toEqual(montagem());
  });

  it('corrigir a série já feita depois de desfazer a escolha mantém a marca do dia; lançar por ponto a tira', () => {
    const divide = [{ ...maquina, semDivisao: false }];
    const feita = montagem({ semDivisao: true });
    const corrigida = { ...dados, repeticoes: 9, montagem: feita };
    expect(comMarcaDeSemDivisao(corrigida, divide, plano, feita)).toBe(corrigida);
    expect(comMarcaDeSemDivisao({ ...dados, montagem: { ...nosPontos, semDivisao: true } }, divide, plano, feita).montagem).toEqual(nosPontos);
    expect(comMarcaDeSemDivisao({ ...dados, montagem: { ...feita, aparelhoId: 'b' } }, [...divide, outra], plano, feita).montagem).toEqual(montagem({ aparelhoId: 'b' }));
  });

  it('é lida de volta e aparece no histórico', () => {
    const lida = lerMontagem(JSON.stringify(montagem({ semDivisao: true })));
    expect(lida).toEqual(montagem({ semDivisao: true }));
    expect(montagensDoAparelho([{ montagem: lida }])).toBe('Máquina 1 · Máquina sem esse ajuste');
  });
});
