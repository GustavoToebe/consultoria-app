import { comPesos, lembrarMontagem, maquinaDoExercicio, nomeDaMaquinaNaLista, type Aparelho, type MontagemDoAparelho } from './aparelho';
import {
  anotarEnvio, aposEnvio, cadastroDe, comPendencias, diferencasDoConflito, edicoesPendentes, fundirDoServidor, lerAparelhosLocais, resolverConflito,
  type AparelhoDoServidor, type AparelhoLocal,
} from './aparelhoSincronizado';

const montagem = (apelido = 'Inclinado A', banco = 4): MontagemDoAparelho => ({
  aparelhoId: 'a1', apelido, ajustes: [{ nome: 'Banco', posicao: banco, limite: 8 }], esquerdo: [], direito: [],
});
const usar = (antes: AparelhoLocal[], m: MontagemDoAparelho, data = '2026-12-20', em = 'x') => comPendencias(antes, lembrarMontagem(antes, 'sup', m, data, em));
const doServidor = (versao: number, apelido = 'Inclinado A', banco = 4, ultimas: AparelhoDoServidor['ultimas'] = {}): AparelhoDoServidor => ({
  id: 'a1', versao, apelido, ajustes: [{ nome: 'Banco', posicao: banco, limite: 8 }], perfis: [], arquivado: false, ultimas,
});
const aceito = (versao: number, apelido?: string, banco?: number) => [{ id: 'a1', situacao: 'ACEITO' as const, motivo: null, aparelho: doServidor(versao, apelido, banco) }];
/** Um celular que já sincronizou o aparelho na versão 1. */
function sincronizado(): AparelhoLocal[] {
  const novo = usar([], montagem());
  return aposEnvio(novo, edicoesPendentes(novo), aceito(1));
}

describe('sincronização dos aparelhos', () => {
  it('novo aparelho vai na fila com versão 0; aceito fica ENVIADO e não sai de novo', () => {
    const novo = usar([], montagem());
    expect(edicoesPendentes(novo)).toEqual([{ id: 'a1', versaoBase: 0, apelido: 'Inclinado A', ajustes: montagem().ajustes, perfis: [], arquivado: false }]);
    const depois = sincronizado();
    expect(depois[0]).toMatchObject({ versao: 1, situacao: 'ENVIADO' });
    expect(edicoesPendentes(depois)).toEqual([]);
    // Usar de novo a mesma montagem não muda o cadastro: nada a enviar.
    expect(edicoesPendentes(usar(depois, montagem(), '2026-12-21'))).toEqual([]);
  });

  it('o que foi editado com o envio no ar continua pendente, sobre a versão nova', () => {
    const novo = usar([], montagem());
    const enviadas = edicoesPendentes(novo);
    const renomeado = usar(anotarEnvio(novo, enviadas), montagem('Janela'), '2026-12-21');
    const depois = aposEnvio(renomeado, enviadas, aceito(1));
    expect(edicoesPendentes(depois)).toEqual([expect.objectContaining({ versaoBase: 1, apelido: 'Janela' })]);
  });

  it('resposta perdida: o servidor devolver o próprio envio não é conflito', () => {
    const base = usar(sincronizado(), montagem('Janela'), '2026-12-21');
    const enviadas = edicoesPendentes(base);
    // Enviou, o servidor gravou (versão 2), a resposta não chegou e o aluno editou de novo.
    const editado = usar(anotarEnvio(base, enviadas), montagem('Janela', 5), '2026-12-22');
    const peloGet = fundirDoServidor(editado, [doServidor(2, 'Janela')]);
    expect(peloGet[0]).toMatchObject({ versao: 2, situacao: 'LOCAL' });
    const peloPost = aposEnvio(anotarEnvio(editado, edicoesPendentes(editado)), edicoesPendentes(editado),
      [{ id: 'a1', situacao: 'CONFLITO', motivo: null, aparelho: doServidor(2, 'Janela') }]);
    expect(peloPost[0]).toMatchObject({ versao: 2, situacao: 'LOCAL', apelido: 'Janela' });
  });

  it('edições divergentes viram conflito com prévia, e a escolha decide', () => {
    const meu = usar(sincronizado(), montagem('Janela'), '2026-12-21');
    const emConflito = fundirDoServidor(meu, [doServidor(2, 'Inclinado A', 6)]);
    expect(emConflito[0]).toMatchObject({ situacao: 'CONFLITO', apelido: 'Janela' });
    expect(diferencasDoConflito(emConflito[0]!)).toEqual([
      { campo: 'Apelido', aqui: 'Janela', servidor: 'Inclinado A' }, { campo: 'Ajustes', aqui: 'Banco 4/8', servidor: 'Banco 6/8' },
    ]);
    // Sem escolha, nada é enviado, mesmo mexendo de novo.
    expect(edicoesPendentes(usar(emConflito, montagem('Janela 2'), '2026-12-22'))).toEqual([]);
    expect(edicoesPendentes(resolverConflito(emConflito, 'a1', 'APARELHO'))).toEqual([expect.objectContaining({ versaoBase: 2, apelido: 'Janela' })]);
    // No servidor ela não divide o peso e aqui divide: ficar com a daqui desmarca lá (ausente, o servidor manteria).
    const semDivisao = fundirDoServidor(meu, [{ ...doServidor(2, 'Janela'), semDivisao: true }]);
    expect(edicoesPendentes(resolverConflito(semDivisao, 'a1', 'APARELHO'))).toEqual([expect.objectContaining({ versaoBase: 2, semDivisao: false })]);
    const [delas] = resolverConflito(emConflito, 'a1', 'SERVIDOR');
    expect(delas).toMatchObject({ versao: 2, situacao: 'ENVIADO', apelido: 'Inclinado A', ajustes: [{ nome: 'Banco', posicao: 6, limite: 8 }] });
    expect(delas).not.toHaveProperty('conflito');
  });

  it('a última montagem segue a data do treino: o que chega velho não substitui; o de outro celular chega', () => {
    const ultima = (data: string, banco: number) => ({ sup: { montagem: montagem('Inclinado A', banco), data, em: 'y' } });
    const meu = sincronizado();
    expect(fundirDoServidor(meu, [doServidor(1, 'Inclinado A', 4, ultima('2026-12-01', 2))])[0]!.ultimas.sup!.data).toBe('2026-12-20');
    expect(fundirDoServidor(meu, [doServidor(1, 'Inclinado A', 4, ultima('2026-12-22', 7))])[0]!.ultimas.sup!.montagem.ajustes[0]!.posicao).toBe(7);
    // Celular novo: tudo vem do servidor.
    expect(fundirDoServidor([], [doServidor(3, 'Inclinado A', 4, ultima('2026-12-22', 7))])[0]).toMatchObject({ versao: 3, situacao: 'ENVIADO' });
    // Resposta velha do GET não desfaz o que o envio já confirmou.
    const na2 = aposEnvio(usar(meu, montagem('Janela'), '2026-12-21'), edicoesPendentes(usar(meu, montagem('Janela'), '2026-12-21')), aceito(2, 'Janela'));
    expect(fundirDoServidor(na2, [doServidor(1)])[0]).toMatchObject({ versao: 2, apelido: 'Janela' });
    // Nem quando o conteúdo velho é igual ao que o aluno voltou a digitar: a edição continua na fila, sobre a versão 2.
    const voltou = usar(na2, montagem(), '2026-12-23');
    expect(fundirDoServidor(voltou, [doServidor(1)])[0]).toMatchObject({ versao: 2, situacao: 'LOCAL' });
  });

  it('o guardado no celular é conferido; a lista antiga sem versão volta como pendente', () => {
    const salvos = JSON.parse(JSON.stringify(fundirDoServidor(usar(sincronizado(), montagem('Janela'), '2026-12-21'), [doServidor(2, 'X')])));
    expect(lerAparelhosLocais(salvos)).toEqual(salvos);
    expect(lerAparelhosLocais('lixo')).toEqual([]);
    const antiga: Aparelho[] = [{ id: 'z', apelido: 'Z', arquivado: false, ultimas: {} }];
    expect(lerAparelhosLocais(antiga)).toEqual([{ ...antiga[0], versao: 0, situacao: 'LOCAL' }]);
  });
});

describe('placas da pilha no cadastro', () => {
  const pesos = { unidade: 'kg' as const, placas: [{ kg: 25, escrito: 25 }, { kg: 32, escrito: 32 }] };

  it('salvar numa máquina nova a deixa na fila, com os pesos, e ela é a do exercício', () => {
    const locais = comPendencias([], comPesos([], { id: 'padrao-x', apelido: 'Remada baixa' }, pesos));
    expect(edicoesPendentes(locais)[0]).toMatchObject({ id: 'padrao-x', versaoBase: 0, pesos });
    expect(maquinaDoExercicio(lerAparelhosLocais(JSON.parse(JSON.stringify(locais))), 'x')?.pesos).toEqual(pesos);
    expect(maquinaDoExercicio(locais, 'y')).toBeNull();
  });

  it('corrigir uma placa é mudança; chegar do servidor sem pesos (null) é igual a não ter', () => {
    const doServidor = { id: 'a1', versao: 1, apelido: 'A', ajustes: [], perfis: [], arquivado: false, ultimas: {}, pesos: null } as unknown as AparelhoDoServidor;
    const [local] = fundirDoServidor([], [doServidor]);
    expect(local!.pesos).toBeUndefined();
    expect('pesos' in cadastroDe(local!)).toBe(false);
    const comNovos = comPendencias([local!], comPesos([local!], local!, pesos));
    expect(comNovos[0]!.situacao).toBe('LOCAL');
    expect(diferencasDoConflito({ ...comNovos[0]!, conflito: doServidor })).toEqual([{ campo: 'Pesos', aqui: '25 a 32 kg · 2 placas', servidor: '—' }]);
  });

  it('o nome automático vira o do exercício na lista', () => {
    const nomes = new Map([['x', 'Remada baixa']]);
    expect(nomeDaMaquinaNaLista({ id: 'padrao-x', apelido: 'Máquina 1', ultimas: {} }, nomes)).toBe('Remada baixa');
    expect(nomeDaMaquinaNaLista({ id: 'padrao-x', apelido: 'Perto da janela', ultimas: {} }, nomes)).toBe('Perto da janela');
  });
});
