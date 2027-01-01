import { lerProfissoesDoEndereco, opcoesDeProfissao, PROFISSAO_NAO_INFORMADA, profissaoDoTexto, PROFISSOES_NO_FILTRO, sugestoesDeProfissao, textoDoPreenchimento } from './profissoes';

const API = { itens: [{ nome: 'Dentista', total: 3 }, { nome: 'Médico', total: 1 }], naoInformada: 4 };

describe('profissões', () => {
  test('opções do filtro: as da API com contagem e "Não informada" por último', () => {
    expect(opcoesDeProfissao(API, [])).toEqual([
      { valor: 'Dentista', rotulo: 'Dentista', detalhe: '3' }, { valor: 'Médico', rotulo: 'Médico', detalhe: '1' },
      { valor: PROFISSAO_NAO_INFORMADA, rotulo: 'Não informada', detalhe: '4' },
    ]);
  });

  test('a marcada nunca some: outra escrita marca a que existe, a zerada aparece com 0 e, sem resposta ainda, sem contagem', () => {
    expect(opcoesDeProfissao(API, ['MEDICO', 'Piloto']).map((o) => [o.valor, o.rotulo, o.detalhe])).toEqual([
      ['Dentista', 'Dentista', '3'], ['MEDICO', 'Médico', '1'], ['Piloto', 'Piloto', '0'], [PROFISSAO_NAO_INFORMADA, 'Não informada', '4'],
    ]);
    expect(opcoesDeProfissao(undefined, ['Piloto'])).toEqual([{ valor: 'Piloto', rotulo: 'Piloto' }, { valor: PROFISSAO_NAO_INFORMADA, rotulo: 'Não informada' }]);
  });

  test('endereço: sem repetir, ignora vazio e acima de 80, no máximo o que a API aceita', () => {
    expect(lerProfissoesDoEndereco(`Dentista,,Dentista,${'p'.repeat(81)}`)).toEqual(['Dentista']);
    expect(lerProfissoesDoEndereco(Array.from({ length: 60 }, (_, i) => `P${i}`))).toHaveLength(PROFISSOES_NO_FILTRO);
  });

  test('campo: "Não informada" limpa, a gravada fica à vista e o digitado reaproveita a que já existe', () => {
    expect(sugestoesDeProfissao(API, 'Piloto').map((o) => o.rotulo)).toEqual(['Não informada', 'Piloto', 'Dentista', 'Médico']);
    expect(sugestoesDeProfissao(null, '')).toEqual([{ valor: '', rotulo: 'Não informada' }]);
    expect(profissaoDoTexto(' medico ', ['', 'Dentista', 'Médico'])).toBe('Médico');
    expect(profissaoDoTexto('Piloto', ['Médico'])).toBe('Piloto');
    expect(profissaoDoTexto('  ', ['Médico'])).toBeNull();
  });
});

describe('o aviso do preenchimento', () => {
  it('soma as duas origens, no singular e no plural, e diz quem ficou de fora', () => {
    const de = (pelaAnamnese: number, pelaInscricao: number, acimaDoLimite = 0) => textoDoPreenchimento({ pelaAnamnese, pelaInscricao, acimaDoLimite });
    expect(de(0, 0)).toBe('Nenhuma profissão nova para preencher.');
    expect(de(1, 0)).toBe('Profissão preenchida em 1 aluno.');
    expect(de(2, 1)).toBe('Profissão preenchida em 3 alunos.');
    expect(de(0, 0, 1)).toBe('Nenhuma profissão nova para preencher. 1 ficou sem: a resposta passa de 80 caracteres.');
    expect(de(1, 1, 2)).toBe('Profissão preenchida em 2 alunos. 2 ficaram sem: a resposta passa de 80 caracteres.');
  });
});
