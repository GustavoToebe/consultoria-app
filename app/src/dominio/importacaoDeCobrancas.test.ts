import { contagensDaPrevia, textoDaPreviaDeCobrancas, textoDoResultadoDeCobrancas } from './importacaoDeCobrancas';
import { DESTINOS, destinosPermitidos, faltandoColuna, mapaDasSugestoes, podeCampoSensivel } from './mapeamentoDaImportacao';

const COBRANCAS = DESTINOS.find((d) => d.id === 'cobrancas')!;
const todas = () => true;

describe('importação de cobranças', () => {
  it('as três contagens da prévia somam o total; sem o campo novo da API, "não casaram" é 0', () => {
    expect(contagensDaPrevia({ linhas: 15, novos: 10, ignorados: 2, comErro: 3, naoCasaram: 2 }))
      .toEqual({ casaram: 12, naoCasaram: 2, comOutroErro: 1 });
    expect(contagensDaPrevia({ linhas: 4, novos: 4, ignorados: 0, comErro: 0 })).toEqual({ casaram: 4, naoCasaram: 0, comOutroErro: 0 });
    // Nunca passa do total com erro.
    expect(contagensDaPrevia({ linhas: 3, novos: 0, ignorados: 0, comErro: 1, naoCasaram: 5 }).naoCasaram).toBe(1);
  });

  it('textos da prévia e do resultado', () => {
    expect(textoDaPreviaDeCobrancas({ novos: 12, ignorados: 2 })).toBe('Ao confirmar, a importação vai criar 12 cobranças. 2 já foram importadas antes e ficam como estão.');
    expect(textoDaPreviaDeCobrancas({ novos: 1, ignorados: 0 })).toBe('Ao confirmar, a importação vai criar 1 cobrança.');
    expect(textoDaPreviaDeCobrancas({ novos: 0, ignorados: 1 })).toBe('Ao confirmar, nenhuma cobrança será criada. 1 já foi importada antes e fica como está.');
    expect(textoDoResultadoDeCobrancas({ novos: 12, ignorados: 0, comErro: 3 })).toBe('12 cobranças criadas, 3 linhas não importadas.');
    expect(textoDoResultadoDeCobrancas({ novos: 1, ignorados: 2, comErro: 1 })).toBe('1 cobrança criada, 2 já importadas antes, 1 linha não importada.');
    expect(textoDoResultadoDeCobrancas({ novos: 0, ignorados: 0, comErro: 0 })).toBe('0 cobranças criadas.');
  });

  it('o destino só aparece com FINANCEIRO_ALTERAR e o financeiro ligado', () => {
    expect(destinosPermitidos((c) => c === 'FINANCEIRO_ALTERAR').map((d) => d.id)).toEqual(['cobrancas']);
    expect(destinosPermitidos((c) => c === 'FINANCEIRO_ALTERAR', false)).toEqual([]);
    expect(destinosPermitidos((c) => c === 'FINANCEIRO_LER')).toEqual([]);
    expect(destinosPermitidos(todas).map((d) => d.id)).toContain('cobrancas');
  });

  it('mapeamento: basta o e-mail ou o CPF; valor e vencimento são obrigatórios', () => {
    const vazio = mapaDasSugestoes([], COBRANCAS, true).mapa;
    expect(faltandoColuna(COBRANCAS, 'email_cpf', vazio)).toEqual(['E-mail ou CPF do aluno', 'Valor', 'Vencimento']);
    const soEmail = mapaDasSugestoes([
      { campo: 'email', coluna: 0, confianca: 'EXATA' }, { campo: 'valor', coluna: 1, confianca: 'EXATA' },
      { campo: 'vencimento', coluna: 2, confianca: 'SINONIMO' },
    ], COBRANCAS, false).mapa;
    expect(faltandoColuna(COBRANCAS, 'email_cpf', soEmail)).toEqual([]);
    const soCpf = { ...vazio, cpf: 0, valor: 1, vencimento: 2 };
    expect(faltandoColuna(COBRANCAS, 'email_cpf', soCpf)).toEqual([]);
  });

  it('o CPF das cobranças pede só ver dado sensível; sem a permissão, a sugestão dele fica de fora', () => {
    const soLer = (c: string) => c === 'ALUNO_SENSIVEL_LER';
    expect(podeCampoSensivel(COBRANCAS, soLer)).toBe(true);
    expect(podeCampoSensivel(DESTINOS[0], soLer)).toBe(false);
    expect(mapaDasSugestoes([{ campo: 'cpf', coluna: 1, confianca: 'EXATA' }], COBRANCAS, false).mapa.cpf).toBeNull();
  });
});
