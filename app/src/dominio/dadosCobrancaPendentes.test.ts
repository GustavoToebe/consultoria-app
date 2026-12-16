import {
  corpoDosDadosCobranca, dadosCobrancaComCep, dadosCobrancaIniciais, errosDosDadosCobranca,
} from './dadosCobrancaPendentes';

describe('dadosCobrancaPendentes', () => {
  it('inicia em PF pré-preenchido com o nome do usuário', () => {
    const d = dadosCobrancaIniciais('  Treinadora Fictícia  ');
    expect(d.tipoPessoa).toBe('PF');
    expect(d.nomeCobranca).toBe('Treinadora Fictícia');
    expect(d.documento).toBe('');
  });

  it('cobra todos os campos obrigatórios menos complemento e confere CPF/CNPJ, WhatsApp, CEP e UF', () => {
    const vazio = { ...dadosCobrancaIniciais(), tipoPessoa: '' as const };
    const erros = errosDosDadosCobranca(vazio);
    expect(erros.tipoPessoa).toBe('Escolha pessoa física ou jurídica.');
    expect(erros.documento).toBe('Informe o CPF ou o CNPJ.');
    expect(erros.nomeCobranca).toBe('Informe o nome completo ou a razão social.');
    expect(erros.whatsapp).toBe('Informe o WhatsApp.');
    expect(erros.cep).toBe('Informe o CEP.');
    expect(erros.logradouro).toBe('Informe a rua ou avenida.');
    expect(erros.numero).toBe('Informe o número (ou s/n).');
    expect(erros.bairro).toBe('Informe o bairro.');
    expect(erros.cidade).toBe('Informe a cidade.');
    expect(erros.uf).toBe('Escolha a UF.');
    expect(erros.complemento).toBeUndefined();

    const cpfRuim = { ...dadosCobrancaIniciais('Pessoa'), documento: '529.982.247-26', whatsapp: '(45) 99999-8888', cep: '85800-000', logradouro: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Cascavel', uf: 'PR' };
    expect(errosDosDadosCobranca(cpfRuim).documento).toBe('CPF inválido. Confira os 11 números.');
  });

  it('monta corpo normalizado sem complemento vazio e aplica CEP preservando número', () => {
    const comCep = dadosCobrancaComCep(
      { ...dadosCobrancaIniciais('Pessoa Fictícia'), documento: '529.982.247-25', whatsapp: '(45) 99999-8888', cep: '85800-000', numero: '100', complemento: '   ' },
      { logradouro: 'Rua Fictícia', bairro: 'Centro', cidade: 'Cascavel', uf: 'pr' },
    );
    expect(errosDosDadosCobranca(comCep)).toEqual({});
    expect(corpoDosDadosCobranca(comCep)).toEqual({
      tipoPessoa: 'PF',
      documento: '52998224725',
      nomeCobranca: 'Pessoa Fictícia',
      whatsapp: '(45) 99999-8888',
      cep: '85800-000',
      logradouro: 'Rua Fictícia',
      numero: '100',
      bairro: 'Centro',
      cidade: 'Cascavel',
      uf: 'PR',
    });
  });
});
