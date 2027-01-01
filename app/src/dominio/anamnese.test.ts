import {
  cadastroMudou, haQuantoTempo, linhaDeEnvio, mostrarCartaoAnamnese, notaDoCadastro, permissaoDeLeituraDoDestino, permissaoDoDestino, respostasIniciais, seloDaAlteracao, seloDaAnamnese, seloNaFicha, temPendente, textoDoAplicarTodas, textoDoValor, textoParaRevisar,
} from './anamnese';

describe('anamnese', () => {
  it('selo com cor de significado, diferente para o aluno e para a equipe', () => {
    expect(seloDaAnamnese('PENDENTE')).toEqual({ texto: 'Aguardando o aluno', tipo: 'neutro' });
    expect(seloDaAnamnese('PENDENTE', true)).toEqual({ texto: 'Para responder', tipo: 'atencao' });
    expect(seloDaAnamnese('ENVIADA')).toEqual({ texto: 'Para revisar', tipo: 'atencao' });
    expect(seloDaAnamnese('ENVIADA', true)).toEqual({ texto: 'Enviada · aguardando revisão', tipo: 'neutro' });
    expect(seloDaAnamnese('REVISADA').tipo).toBe('sucesso');
    expect(seloDaAnamnese('DISPENSADA').tipo).toBe('neutro');
  });
  it('uma pendente por aluno', () => {
    expect(temPendente([{ situacao: 'ENVIADA' }, { situacao: 'DISPENSADA' }])).toBe(false);
    expect(temPendente([{ situacao: 'PENDENTE' }])).toBe(true);
  });
  it('linha da ficha: a mesma estrutura em todo estado, com quanto tempo faz', () => {
    expect(linhaDeEnvio({ atribuidaEm: '2026-12-05T19:55:00Z', questionarioVersaoNumero: 1 }, '2026-12-15')).toBe('Enviada em 05/12/2026 · há 10 dias · v1');
    expect(haQuantoTempo('2026-12-15', '2026-12-15')).toBe('hoje');
    expect(haQuantoTempo('2026-12-14', '2026-12-15')).toBe('ontem');
  });
  it('selo da ficha: aguardando e dispensada cinza, para revisar âmbar, respondida em verde com a data', () => {
    expect(seloNaFicha({ situacao: 'PENDENTE', enviadaEm: null })).toEqual({ texto: 'Aguardando o aluno', tipo: 'neutro' });
    expect(seloNaFicha({ situacao: 'ENVIADA', enviadaEm: '2026-12-10T12:00:00Z' })).toEqual({ texto: 'Para revisar', tipo: 'atencao' });
    expect(seloNaFicha({ situacao: 'REVISADA', enviadaEm: '2026-12-10T12:00:00Z' })).toEqual({ texto: 'Respondida em 10/12', tipo: 'sucesso' });
    expect(seloNaFicha({ situacao: 'DISPENSADA', enviadaEm: null })).toEqual({ texto: 'Dispensada', tipo: 'neutro' });
  });
  it('cartão do início só com pendente', () => {
    expect(mostrarCartaoAnamnese({ situacao: 'PENDENTE' })).toBe(true);
    expect(mostrarCartaoAnamnese({ situacao: 'ENVIADA' })).toBe(false);
    expect(mostrarCartaoAnamnese(null)).toBe(false);
  });
  it('o rascunho só vale para a mesma versão; enviada abre com as enviadas', () => {
    const a = { situacao: 'PENDENTE' as const, questionarioVersaoId: 'v1', respostas: {} };
    const rascunho = { questionarioVersaoId: 'v1', respostas: { x: 'fictício' }, fotosLocais: { f: ['a.jpg'] } };
    expect(respostasIniciais(a, rascunho)).toEqual({ respostas: { x: 'fictício' }, locais: { f: ['a.jpg'] }, secao: 0 });
    expect(respostasIniciais(a, { ...rascunho, secao: 3 }).secao).toBe(3);
    expect(respostasIniciais(a, { ...rascunho, secao: -1 }).secao).toBe(0);
    expect(respostasIniciais(a, { ...rascunho, questionarioVersaoId: 'v2', secao: 3 })).toEqual({ respostas: {}, locais: {}, secao: 0 });
    expect(respostasIniciais({ ...a, situacao: 'ENVIADA', respostas: { y: true } }, rascunho)).toEqual({ respostas: { y: true }, locais: {}, secao: 0 });
  });

  describe('respostas que alimentam o cadastro', () => {
    const modelo = { secoes: [{ titulo: 'A', perguntas: [{ id: 'pesagem', tipo: 'DATA' as const, rotulo: ' Data da pesagem ', obrigatoria: false }] }] };
    it('a tela diz qual data vale para o peso', () => {
      expect(notaDoCadastro({ tipo: 'PESO', destino: 'PESO', destinoData: 'pesagem' }, modelo))
        .toBe('Este peso vai para o seu histórico com a data respondida em “Data da pesagem” (sem ela, a data do envio).');
      expect(notaDoCadastro({ tipo: 'PESO', destino: 'PESO' }, modelo)).toBe('Este peso vai para o seu histórico com a data do envio.');
      // Data indicada que não existe mais no modelo: vale a do envio, e a tela diz isso.
      expect(notaDoCadastro({ tipo: 'PESO', destino: 'PESO', destinoData: 'fantasma' }, modelo)).toBe('Este peso vai para o seu histórico com a data do envio.');
      expect(notaDoCadastro({ tipo: 'TEXTO', destino: 'OBJETIVO' }, modelo)).toBe('Esta resposta vai para o objetivo do seu cadastro.');
      expect(notaDoCadastro({ tipo: 'PESO' }, modelo)).toBeNull();
      expect(notaDoCadastro({ tipo: 'TEXTO_LONGO', destino: 'OBJETIVO' }, modelo)).toBeNull();
      expect(notaDoCadastro({ tipo: 'TEXTO', destino: 'CPF' }, modelo)).toBe('Esta resposta vai para o CPF do seu cadastro.');
      expect(notaDoCadastro({ tipo: 'TELEFONE', destino: 'TELEFONE' }, modelo)).toBe('Esta resposta vai para o telefone do seu cadastro.');
      expect(notaDoCadastro({ tipo: 'ENDERECO', destino: 'ENDERECO' }, modelo)).toBe('Esta resposta vai para o endereço do seu cadastro.');
      expect(notaDoCadastro({ tipo: 'TEXTO', destino: 'ENDERECO' }, modelo)).toBeNull();
    });
    it('valor em texto, "—" sem dado', () => {
      expect(textoDoValor('PESO', { pesoKg: 80.5, data: '2026-01-10' })).toBe('80,5 kg em 10/01/2026');
      expect(textoDoValor('OBJETIVO', { texto: ' Objetivo fictício ' })).toBe('Objetivo fictício');
      expect(textoDoValor('OBJETIVO', null)).toBe('—');
      expect(textoDoValor('PESO', {})).toBe('—');
      expect(textoDoValor('CPF', { texto: '529.982.247-25' })).toBe('529.982.247-25');
      expect(textoDoValor('TELEFONE', { texto: '(45) 99999-8888' })).toBe('(45) 99999-8888');
      expect(textoDoValor('ENDERECO', { endereco: { cep: '01310-100', logradouro: 'Rua Exemplo', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Cidade Exemplo', uf: 'SP' } }))
        .toBe('Rua Exemplo, 100 - Centro · Cidade Exemplo/SP - 01310-100');
      expect(textoDoValor('ENDERECO', {})).toBe('—');
      expect(textoDoValor('CPF', null)).toBe('—');
      expect(textoDoValor('DATA_NASCIMENTO', { texto: '2001-03-09' })).toBe('09/03/2001');
      expect(textoDoValor('DATA_NASCIMENTO', {})).toBe('—');
    });
    it('selo e contagem das alterações', () => {
      expect(seloDaAlteracao({ situacao: 'PENDENTE', automatica: false })).toEqual({ texto: 'Para revisar', tipo: 'atencao' });
      expect(seloDaAlteracao({ situacao: 'APLICADA', automatica: true }).texto).toBe('Preenchido no envio');
      expect(seloDaAlteracao({ situacao: 'APLICADA', automatica: false }).texto).toBe('Aplicada');
      expect(seloDaAlteracao({ situacao: 'DESCARTADA', automatica: false }).tipo).toBe('neutro');
      expect(textoParaRevisar(0)).toBeNull();
      expect(textoParaRevisar(1)).toBe('1 alteração do cadastro para revisar');
      expect(textoParaRevisar(2)).toBe('2 alterações do cadastro para revisar');
    });

    it('o aviso do "Aplicar todas" conta as que entraram e só diz o nome do campo das que não', () => {
      expect(textoDoAplicarTodas(3, [])).toBe('3 alterações aplicadas ao cadastro.');
      expect(textoDoAplicarTodas(1, ['CPF', 'ENDERECO'])).toBe('1 alteração aplicada ao cadastro. Sem confirmação: CPF, Endereço.');
      expect(textoDoAplicarTodas(0, ['TELEFONE'])).toBe('Sem confirmação: Telefone.');
      expect(textoDoAplicarTodas(0, [])).toBe('Nenhuma alteração aplicada.');
    });

    it('o que foi confirmado deixa de valer com outro valor no cadastro ou a alteração já resolvida', () => {
      const alteracao = (id: string, atual: string | null, situacao = 'PENDENTE') => ({ id, destino: 'TELEFONE', valor: { texto: 'novo' }, valorAtual: atual === null ? null : { texto: atual }, situacao }) as never;
      const confirmadas = [alteracao('a', 'antigo'), alteracao('b', null)];
      expect(cadastroMudou(confirmadas, [alteracao('b', null), alteracao('a', 'antigo'), alteracao('c', 'outra')])).toBe(false);
      expect(cadastroMudou(confirmadas, [alteracao('a', 'trocado'), alteracao('b', null)])).toBe(true);
      expect(cadastroMudou(confirmadas, [alteracao('a', 'antigo'), alteracao('b', 'preenchido')])).toBe(true);
      expect(cadastroMudou(confirmadas, [alteracao('a', 'antigo', 'APLICADA'), alteracao('b', null)])).toBe(true);
      expect(cadastroMudou(confirmadas, null)).toBe(true);
    });
  });
});

describe('permissão por destino (igual a DestinoNoPerfil.permissao() na API)', () => {
  it('telefone é contato (ALUNO_ALTERAR/ALUNO_LER); os demais são dado sensível', () => {
    expect(permissaoDoDestino('TELEFONE')).toBe('ALUNO_ALTERAR');
    expect(permissaoDoDestino('SEXO')).toBe('ALUNO_ALTERAR');
    expect(permissaoDeLeituraDoDestino('TELEFONE')).toBe('ALUNO_LER');
    expect(permissaoDeLeituraDoDestino('SEXO')).toBe('ALUNO_LER');
    for (const d of ['NOME', 'EMAIL', 'DATA_NASCIMENTO', 'FOTO_PERFIL'] as const) {
      expect(permissaoDoDestino(d)).toBe('ALUNO_ALTERAR');
      expect(permissaoDeLeituraDoDestino(d)).toBe('ALUNO_LER');
    }
    for (const d of ['PESO', 'OBJETIVO', 'CPF', 'ENDERECO', 'ALTURA', 'OBSERVACOES'] as const) {
      expect(permissaoDoDestino(d)).toBe('ALUNO_SENSIVEL_ALTERAR');
      expect(permissaoDeLeituraDoDestino(d)).toBe('ALUNO_SENSIVEL_LER');
    }
  });
});
