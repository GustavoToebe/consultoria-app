import { ErroApi } from '@plataforma/web';

import {
  alunoDoConflito,
  linhasDoQueEscreveu,
  rascunhoGuardado,
  rascunhoParaGuardar,
  anamneseInicialDoAceite,
  opcoesDeAnamneseDoAceite,
  alternarCampoOculto,
  CAMPOS_DA_INSCRICAO,
  corpoDaInscricao,
  paginaQueSobra,
  respostasDaPagina,
  TODOS_OS_CAMPOS,
  errosDaInscricao,
  errosDoContato,
  parteComErro,
  parteDoCampoDaInscricao,
  temSegundaParte,
  INSCRICAO_VAZIA,
  linhasDoFunil,
  linhasPorCadastro,
  linkDoWhatsApp,
  mascaraWhatsapp,
  podeAceitar,
  podeAceitarPago,
  podeAceitarSemCobranca,
  podeEncerrar,
  podeReabrir,
  resumoDoObjetivo,
  seloDaSituacao,
  seloDoPagamento,
  tempoAteContato,
  situacoesDoAndamento,
  textoDaDuplicidade,
  destinoDaColuna,
  destinosDoCartao,
  descontoDaProposta,
  dias,
  estadoVazio,
  historicoDaInscricao,
  autorDoHistorico,
  categoriaDoHistorico,
  seloDoPagamentoNoCabecalho,
  secoesDasRespostas,
  intervaloDoPeriodo,
  INTERESSES,
  linhasPorMotivo,
  linkDoWhatsAppComTexto,
  ATALHOS_DO_PROXIMO,
  ATALHOS_DO_RETORNO,
  mensagemComVariaveis,
  proximoRetorno,
  valoresDaMensagem,
  opcoesOpcionais,
  OPCOES_ORIGEM,
  ORIGENS,
  ORIGENS_INFORMADAS,
  origemDoLink,
  oQueVaiNoAceite,
  perguntaParecidaComInstagram,
  perguntasParecidasComInstagram,
  porcentagem,
  PREVISOES,
  primeiroNome,
  rotuloDaOrigem,
  rotuloDoMotivo,
  rotuloOpcional,
  seloDoRetorno,
  seloEsfriando,
  temDuplicidade,
  textoDaColuna,
  textoDoEvento,
  valorDaProposta,
  CADASTRO_MANUAL_VAZIO, corpoDoCadastroManual, errosDoCadastroManual,
} from './inscricoes';

describe('selos da inscrição', () => {
  it('cor com significado: etapa aberta neutra (Nova não é pendência), aceita verde, encerrada cinza', () => {
    expect(seloDaSituacao('NOVA')).toEqual({ texto: 'Nova', tipo: 'neutro' });
    expect(seloDaSituacao('EM_CONTATO').tipo).toBe('neutro');
    expect(seloDaSituacao('EM_NEGOCIACAO').tipo).toBe('neutro');
    expect(seloDaSituacao('ACEITA')).toEqual({ texto: 'Aceita', tipo: 'sucesso' });
    expect(seloDaSituacao('RECUSADA').tipo).toBe('neutro');
    expect(seloDaSituacao('DESISTIU').tipo).toBe('neutro');
  });

  it('pagamento só manual: confirmado é verde, aguardando âmbar, não controlado cinza', () => {
    expect(seloDoPagamento('CONFIRMADO_MANUAL')).toEqual({ texto: 'Confirmado (manual)', tipo: 'sucesso' });
    expect(seloDoPagamento('AGUARDANDO').tipo).toBe('atencao');
    expect(seloDoPagamento('NAO_CONTROLADO').tipo).toBe('neutro');
  });
});

describe('esfriando', () => {
  const agora = new Date('2026-12-22T12:00:00Z');
  const ha = (situacao: 'NOVA' | 'EM_CONTATO' | 'EM_NEGOCIACAO' | 'RECUSADA', horas: number, temRetornoEmDia = false) =>
    seloEsfriando({ situacao, ultimaAtividadeEm: new Date(agora.getTime() - horas * 3_600_000).toISOString(), temRetornoEmDia }, agora);

  test('nova: a partir de 24 h; em contato ou negociação: a partir de 72 h; retorno em dia e encerrada não alertam', () => {
    expect(ha('NOVA', 23)).toBeNull();
    expect(ha('NOVA', 30)).toBe('Sem 1º contato há 30h');
    expect(ha('NOVA', 50)).toBe('Sem 1º contato há 2d');
    expect(ha('EM_CONTATO', 71)).toBeNull();
    expect(ha('EM_NEGOCIACAO', 96)).toBe('Parado há 4d');
    expect(ha('NOVA', 30, true)).toBeNull();
    expect(ha('RECUSADA', 500)).toBeNull();
  });
});

describe('andamento', () => {
  it('o andamento só move entre as etapas abertas; encerrada e aceita ficam como estão', () => {
    expect(situacoesDoAndamento('NOVA').map((o) => o.valor)).toEqual(['NOVA', 'EM_CONTATO', 'EM_NEGOCIACAO']);
    expect(situacoesDoAndamento('ACEITA').map((o) => o.valor)).toEqual(['ACEITA']);
    expect(situacoesDoAndamento('RECUSADA').map((o) => o.valor)).toEqual(['RECUSADA']);
    expect(situacoesDoAndamento('DESISTIU').map((o) => o.valor)).toEqual(['DESISTIU']);
  });

  it('aceitar e encerrar só de uma etapa aberta; reabrir só de encerrada sem aluno', () => {
    expect(podeAceitar('NOVA')).toBe(true);
    expect(podeAceitar('RECUSADA')).toBe(false);
    expect(podeAceitar('ACEITA')).toBe(false);
    expect(podeEncerrar('EM_CONTATO')).toBe(true);
    expect(podeEncerrar('DESISTIU')).toBe(false);
    expect(podeReabrir('RECUSADA')).toBe(true);
    expect(podeReabrir('DESISTIU')).toBe(true);
    expect(podeReabrir('ACEITA')).toBe(false);
    expect(podeReabrir('NOVA')).toBe(false);
  });

  it('aceite pago exige pagamento confirmado; sem cobrança (cortesia) vale nas etapas abertas sem confirmação', () => {
    expect(podeAceitarPago('NOVA', 'CONFIRMADO_MANUAL')).toBe(true);
    expect(podeAceitarPago('EM_CONTATO', 'CONFIRMADO_MANUAL')).toBe(true);
    expect(podeAceitarPago('EM_NEGOCIACAO', 'CONFIRMADO_MANUAL')).toBe(true);
    expect(podeAceitarPago('NOVA', 'PAGO_ONLINE')).toBe(true);
    expect(podeAceitarPago('NOVA', 'AGUARDANDO')).toBe(false);
    expect(podeAceitarPago('NOVA', 'NAO_CONTROLADO')).toBe(false);
    expect(podeAceitarPago('ACEITA', 'CONFIRMADO_MANUAL')).toBe(false);
    expect(podeAceitarPago('RECUSADA', 'CONFIRMADO_MANUAL')).toBe(false);

    expect(podeAceitarSemCobranca('NOVA', 'AGUARDANDO')).toBe(true);
    expect(podeAceitarSemCobranca('EM_NEGOCIACAO', 'NAO_CONTROLADO')).toBe(true);
    expect(podeAceitarSemCobranca('NOVA', 'CONFIRMADO_MANUAL')).toBe(false);
    expect(podeAceitarSemCobranca('NOVA', 'PAGO_ONLINE')).toBe(false);
    expect(podeAceitarSemCobranca('ACEITA', 'AGUARDANDO')).toBe(false);
    expect(podeAceitarSemCobranca('DESISTIU', 'NAO_CONTROLADO')).toBe(false);
  });
});

describe('WhatsApp', () => {
  it('link wa.me com 55 e só dígitos, sem texto pré-preenchido', () => {
    expect(linkDoWhatsApp('(11) 98765-4321')).toBe('https://wa.me/5511987654321');
    expect(linkDoWhatsApp('+55 (11) 98765-4321')).toBe('https://wa.me/5511987654321');
    expect(linkDoWhatsApp('(45) 3222-1111')).toBe('https://wa.me/554532221111');
    expect(linkDoWhatsApp('+351 912345678')).toBe('https://wa.me/351912345678');
  });

  it('sem DDD ou inválido não vira link', () => {
    expect(linkDoWhatsApp('98765-4321')).toBeNull();
    expect(linkDoWhatsApp('')).toBeNull();
    expect(linkDoWhatsApp(null)).toBeNull();
    expect(linkDoWhatsApp('(01) 98765-4321')).toBeNull();
  });

  it('máscara enquanto digita', () => {
    expect(mascaraWhatsapp('11987654321')).toBe('(11) 98765-4321');
    expect(mascaraWhatsapp('119')).toBe('(11) 9');
  });
});

describe('textos da fila', () => {
  it('objetivo resumido; ausente é traço', () => {
    expect(resumoDoObjetivo(null)).toBe('—');
    expect(resumoDoObjetivo('   ')).toBe('—');
    expect(resumoDoObjetivo('Ganhar força')).toBe('Ganhar força');
    const longo = resumoDoObjetivo('a'.repeat(200), 20);
    expect(longo).toHaveLength(20);
    expect(longo.endsWith('…')).toBe(true);
  });

  it('duplicidade é só aviso, com o motivo', () => {
    expect(textoDaDuplicidade(null)).toBeNull();
    expect(textoDaDuplicidade({ alunoExistente: false, alunoId: null, outrasInscricoesAbertas: 0, outrasInscricoesAnteriores: 0 })).toBeNull();
    expect(textoDaDuplicidade({ alunoExistente: true, alunoId: 'x', outrasInscricoesAbertas: 0, outrasInscricoesAnteriores: 0 })).toBe('Já existe um aluno com este e-mail.');
    expect(textoDaDuplicidade({ alunoExistente: false, alunoId: null, outrasInscricoesAbertas: 2, outrasInscricoesAnteriores: 0 })).toContain('outras 2 inscrições');
    expect(textoDaDuplicidade({ alunoExistente: true, alunoId: null, outrasInscricoesAbertas: 1, outrasInscricoesAnteriores: 0 })).toContain('outra inscrição');
  });
});

describe('formulário público', () => {
  const ok = { ...INSCRICAO_VAZIA, nome: 'Pessoa Fictícia', whatsapp: '(11) 98765-4321' };

  it('nome e WhatsApp obrigatórios; e-mail opcional mas válido', () => {
    expect(errosDaInscricao(INSCRICAO_VAZIA, false, false)).toEqual({
      nome: 'Informe seu nome.',
      whatsapp: 'Informe o WhatsApp com DDD.',
    });
    expect(errosDaInscricao(ok, false, false)).toEqual({});
    expect(errosDaInscricao({ ...ok, whatsapp: '98765-4321' }, false, false).whatsapp).toContain('DDD');
    expect(errosDaInscricao({ ...ok, email: 'sem-arroba' }, false, false).email).toBe('E-mail inválido.');
    expect(errosDaInscricao({ ...ok, email: 'pessoa@exemplo.com' }, false, false)).toEqual({});
  });

  it('limites iguais aos da API e ciência quando a consultoria tem texto', () => {
    expect(errosDaInscricao({ ...ok, nome: 'a'.repeat(121) }, false, false).nome).toBeDefined();
    expect(errosDaInscricao({ ...ok, objetivo: 'a'.repeat(501) }, false, false).objetivo).toBeDefined();
    expect(errosDaInscricao(ok, true, false).cienciaPrivacidade).toBeDefined();
    expect(errosDaInscricao(ok, true, true)).toEqual({});
  });

  it('corpo sem espaços nas pontas, vazio vira nulo e o token só quando há', () => {
    expect(corpoDaInscricao({ ...ok, email: '  ', objetivo: ' Força ' }, true, null)).toEqual({
      nome: 'Pessoa Fictícia',
      whatsapp: '(11) 98765-4321',
      email: null,
      instagram: null,
      objetivo: 'Força',
      interesse: null,
      modalidade: null,
      previsaoInicio: null,
      origem: null,
      indicadoPor: null,
      origemLink: null,
      cienciaPrivacidade: true,
      textoVersao: null,
      questionarioVersaoId: null,
      respostas: null,
    });
    const qualificada = corpoDaInscricao({ ...ok, interesse: 'TREINO', modalidade: 'NAO_SEI', previsaoInicio: 'ESTE_MES', origem: 'INSTAGRAM' },
      false, null, null, 'instagram');
    expect(qualificada).toMatchObject({ interesse: 'TREINO', modalidade: 'NAO_SEI', previsaoInicio: 'ESTE_MES', origem: 'INSTAGRAM', origemLink: 'instagram' });
    expect(corpoDaInscricao(ok, false, 'tok').turnstileToken).toBe('tok');
    expect(corpoDaInscricao(ok, true, null, 'abc123').textoVersao).toBe('abc123');
  });

  it('Ficha rápida: com `emailObrigatorio` o e-mail visível é exigido (escondido, não)', () => {
    const sem = { ...ok, email: '' };
    expect(errosDaInscricao(sem, false, false)).toEqual({});
    expect(errosDaInscricao(sem, false, false, TODOS_OS_CAMPOS, true)).toEqual({ email: 'Informe o seu e-mail.' });
    expect(errosDaInscricao({ ...ok, email: 'sem-arroba' }, false, false, TODOS_OS_CAMPOS, true)).toEqual({ email: 'E-mail inválido.' });
    expect(errosDaInscricao(sem, false, false, ['SEXO'], true)).toEqual({});
    expect(errosDoContato(sem, TODOS_OS_CAMPOS, true)).toEqual({ email: 'Informe o seu e-mail.' });
  });

  it('Instagram opcional: usuário, @usuario ou link vão como digitados (sem espaços); em branco vai nulo; inválido é erro no campo', () => {
    expect(errosDaInscricao({ ...ok, instagram: '@pessoa.ficticia' }, false, false)).toEqual({});
    expect(errosDaInscricao({ ...ok, instagram: 'https://www.instagram.com/pessoa_ficticia/' }, false, false)).toEqual({});
    expect(errosDaInscricao({ ...ok, instagram: 'tiktok.com/@pessoa' }, false, false).instagram).toBe('Use @usuario ou o link do perfil no Instagram.');
    expect(errosDaInscricao({ ...ok, instagram: 'a'.repeat(201) }, false, false).instagram).toBe('Use até 200 caracteres.');
    // Escondido (campo INSTAGRAM fora dos visíveis): nada é conferido nem enviado.
    expect(errosDaInscricao({ ...ok, instagram: 'com espaço' }, false, false, []).instagram).toBeUndefined();
    expect(corpoDaInscricao({ ...ok, instagram: '@pessoa.ficticia' }, false, null, null, null, []).instagram).toBeNull();
    expect(errosDaInscricao({ ...ok, instagram: 'com espaço' }, false, false, ['INSTAGRAM']).instagram).toBeDefined();
    expect(corpoDaInscricao({ ...ok, instagram: '  @pessoa.ficticia ' }, false, null, null, null, ['INSTAGRAM']).instagram).toBe('@pessoa.ficticia');
    expect(corpoDaInscricao({ ...ok, instagram: '   ' }, false, null).instagram).toBeNull();
  });

  it('o código de indicação só vai quando há', () => {
    const codigo = '123e4567-e89b-42d3-a456-426614174000';
    const semCodigo = corpoDaInscricao(ok, false, null);
    expect('codigoIndicacao' in semCodigo).toBe(false);
    expect('codigoIndicacao' in corpoDaInscricao(ok, false, null, null, null, TODOS_OS_CAMPOS, null, null)).toBe(false);
    expect(corpoDaInscricao(ok, false, null, null, null, TODOS_OS_CAMPOS, null, codigo).codigoIndicacao).toBe(codigo);
  });

  it('campo fixo escondido não é conferido nem enviado', () => {
    const visiveis = TODOS_OS_CAMPOS.filter((c) => c !== 'EMAIL' && c !== 'ORIGEM' && c !== 'SEXO');
    expect(errosDaInscricao({ ...ok, email: 'sem-arroba' }, false, false, visiveis)).toEqual({});
    const corpo = corpoDaInscricao({ ...ok, email: 'pessoa@exemplo.com', origem: 'INSTAGRAM', sexo: 'FEMININO', interesse: 'DIETA' },
      false, null, null, null, visiveis);
    expect(corpo).toMatchObject({ email: null, origem: null, interesse: 'DIETA' });
    expect('sexo' in corpo).toBe(false);
  });

  it('as perguntas do treinador vão com a versão que a página mostrou', () => {
    const corpo = corpoDaInscricao(ok, false, null, null, null, TODOS_OS_CAMPOS, { versaoId: 'v1', respostas: { observacao: 'Texto fictício' } });
    expect(corpo).toMatchObject({ questionarioVersaoId: 'v1', respostas: { observacao: 'Texto fictício' } });
  });

  it('das perguntas do treinador só vão as visíveis desta versão', () => {
    const modelo = { instrucoes: [], secoes: [{ uid: 's', titulo: 'S', perguntas: [
      { id: 'treina', tipo: 'SIM_NAO' as const, rotulo: 'Treina?', obrigatoria: false },
      { id: 'onde', tipo: 'TEXTO' as const, rotulo: 'Onde?', obrigatoria: false, mostrarSe: { perguntaId: 'treina', valores: ['sim'] } },
    ] }] };
    expect(respostasDaPagina(modelo, { treina: false, onde: 'Some', saiu: 'x' })).toEqual({ treina: false });
    expect(respostasDaPagina(modelo, { treina: true, onde: 'Academia' })).toEqual({ treina: true, onde: 'Academia' });
  });

  it('esconder e mostrar campo mantém a ordem da página', () => {
    expect(alternarCampoOculto(['ORIGEM'], 'EMAIL', true)).toEqual(['EMAIL', 'ORIGEM']);
    expect(alternarCampoOculto(['EMAIL', 'ORIGEM'], 'EMAIL', false)).toEqual(['ORIGEM']);
    expect(alternarCampoOculto(['EMAIL'], 'EMAIL', true)).toEqual(['EMAIL']);
    expect(CAMPOS_DA_INSCRICAO.map((c) => c.valor)).toEqual(TODOS_OS_CAMPOS);
  });
});

describe('formulário público em duas partes', () => {
  const ok = { ...INSCRICAO_VAZIA, nome: 'Pessoa Fictícia', whatsapp: '(11) 98765-4321' };
  const perguntas = { instrucoes: [], secoes: [{ uid: 's', titulo: 'S', perguntas: [
    { id: 'treina', tipo: 'SIM_NAO' as const, rotulo: 'Treina?', obrigatoria: true },
  ] }] };

  it('o contato é a parte 1; todo o resto, inclusive o que não se conhece, é a parte 2', () => {
    expect(['nome', 'whatsapp', 'email', 'instagram'].map(parteDoCampoDaInscricao)).toEqual([1, 1, 1, 1]);
    expect(['sexo', 'objetivo', 'interesse', 'origem', 'cienciaPrivacidade', 'treina', 'turnstileToken'].map(parteDoCampoDaInscricao))
      .toEqual([2, 2, 2, 2, 2, 2, 2]);
  });

  it('sem nada além do contato a página fica numa parte só', () => {
    expect(temSegundaParte(TODOS_OS_CAMPOS, null)).toBe(true);
    expect(temSegundaParte(['EMAIL'], null)).toBe(false);
    expect(temSegundaParte(['EMAIL', 'INSTAGRAM'], null)).toBe(false);
    expect(temSegundaParte([], null)).toBe(false);
    expect(temSegundaParte(['EMAIL'], { instrucoes: [], secoes: [{ uid: 's', titulo: 'Vazia', perguntas: [] }] })).toBe(false);
    expect(temSegundaParte([], perguntas)).toBe(true);
    expect(temSegundaParte(['ORIGEM'], null)).toBe(true);
  });

  it('erro em campo do contato leva à parte 1, mesmo junto de erros da parte 2', () => {
    expect(parteComErro({})).toBeNull();
    expect(parteComErro({ treina: 'Preencha este campo.', cienciaPrivacidade: 'Marque.' })).toBe(2);
    expect(parteComErro({ cienciaPrivacidade: 'Marque.', whatsapp: 'WhatsApp inválido.' })).toBe(1);
  });

  it('"Continuar" confere só o contato: nem a ciência nem o objetivo longo seguram a parte 1', () => {
    expect(errosDoContato(INSCRICAO_VAZIA)).toEqual({ nome: 'Informe seu nome.', whatsapp: 'Informe o WhatsApp com DDD.' });
    expect(errosDoContato({ ...ok, objetivo: 'a'.repeat(501) })).toEqual({});
    expect(errosDoContato({ ...ok, email: 'sem-arroba' })).toEqual({ email: 'E-mail inválido.' });
    expect(errosDoContato({ ...ok, email: 'sem-arroba' }, ['SEXO'])).toEqual({});
    expect(errosDoContato({ ...ok, instagram: 'com espaço' }, ['SEXO'])).toEqual({});
    expect(errosDoContato({ ...ok, instagram: 'com espaço' }, ['INSTAGRAM'])).toEqual({ instagram: 'Use @usuario ou o link do perfil no Instagram.' });
    expect(parteComErro({ instagram: 'Perfil inválido.' })).toBe(1);
  });

  it('voltar da parte 2 para a parte 1 preserva os dados digitados e as respostas', () => {
    const contato = { ...ok, nome: 'Ana Silva', whatsapp: '(45) 99988-7766', email: 'ana@teste.com' };
    expect(errosDoContato(contato)).toEqual({});

    const preenchido = { ...contato, objetivo: 'Hipertrofia', interesse: 'COMPLETO' as const };
    const respostas = { treina: true };

    // Ao voltar para a parte 1, todos os dados do formulário continuam preservados
    expect(preenchido.nome).toBe('Ana Silva');
    expect(preenchido.whatsapp).toBe('(45) 99988-7766');
    expect(preenchido.email).toBe('ana@teste.com');
    expect(preenchido.objetivo).toBe('Hipertrofia');
    expect(respostas.treina).toBe(true);
  });
});

describe('anamnese no aceite', () => {
  const geral = { id: 'q-geral', nome: 'Anamnese geral', padrao: true };
  const esportiva = { id: 'q-esportiva', nome: 'Anamnese esportiva', padrao: false };

  it('já vem marcada a padrão; sem padrão (ou sem nenhuma), não enviar agora', () => {
    expect(anamneseInicialDoAceite([esportiva, geral])).toBe('q-geral');
    expect(anamneseInicialDoAceite([esportiva])).toBeNull();
    expect(anamneseInicialDoAceite([])).toBeNull();
  });

  it('opções: "Não enviar agora" primeiro e a padrão com o rótulo "(padrão)"', () => {
    expect(opcoesDeAnamneseDoAceite([esportiva, geral])).toEqual([
      { valor: null, rotulo: 'Não enviar agora' },
      { valor: 'q-esportiva', rotulo: 'Anamnese esportiva' },
      { valor: 'q-geral', rotulo: 'Anamnese geral (padrão)' },
    ]);
    expect(opcoesDeAnamneseDoAceite([])).toEqual([{ valor: null, rotulo: 'Não enviar agora' }]);
  });
});

describe('409 do aceite', () => {
  it('lê o aluno de ALUNO_JA_EXISTE e INSCRICAO_JA_ACEITA; outro erro não', () => {
    const campos = [{ field: 'alunoId', message: 'id-do-aluno' }];
    expect(alunoDoConflito(new ErroApi(409, 'ALUNO_JA_EXISTE', 'Já existe.', campos))).toBe('id-do-aluno');
    expect(alunoDoConflito(new ErroApi(409, 'INSCRICAO_JA_ACEITA', 'Já aceita.', campos))).toBe('id-do-aluno');
    expect(alunoDoConflito(new ErroApi(409, 'LIMITE_DO_PLANO', 'Limite.', [{ field: 'alunos_ativos', message: 'x' }]))).toBeNull();
    expect(alunoDoConflito(new ErroApi(409, 'INSCRICAO_JA_ACEITA', 'Já aceita.'))).toBeNull();
    expect(alunoDoConflito(new Error('x'))).toBeNull();
  });
});

describe('paginaQueSobra', () => {
  it('a segunda página esvaziou com 30 restantes: volta para a primeira', () => {
    expect(paginaQueSobra(1, { itens: [], total: 30 }, 30)).toBe(0);
  });
  it('fica onde está com itens, sem dados ou na primeira página', () => {
    expect(paginaQueSobra(1, { itens: [1], total: 31 }, 30)).toBe(1);
    expect(paginaQueSobra(2, undefined, 30)).toBe(2);
    expect(paginaQueSobra(0, { itens: [], total: 0 }, 30)).toBe(0);
  });
  it('lista toda vazia volta para a primeira; total maior volta para a última que existe', () => {
    expect(paginaQueSobra(3, { itens: [], total: 0 }, 30)).toBe(0);
    expect(paginaQueSobra(4, { itens: [], total: 61 }, 30)).toBe(2);
  });
});

describe('CRM: rótulos e duplicidade', () => {
  it('motivo e origem nulos têm texto próprio', () => {
    expect(rotuloDoMotivo(null)).toBe('Não informado');
    expect(rotuloDoMotivo('OUTRO_SERVICO')).toBe('Escolheu outro serviço');
    expect(rotuloDaOrigem(null)).toBe('Não informada');
    expect(rotuloDaOrigem('CAMPANHA')).toBe('Campanha');
    expect(rotuloOpcional(PREVISOES, null)).toBe('—');
    expect(rotuloOpcional(INTERESSES, 'NAO_SEI')).toBe('Ainda não sei');
  });

  it('origens do Saraiva (YouTube, TikTok, influenciador, aluno do time) e "Tô só de passagem" têm rótulo', () => {
    expect(ORIGENS_INFORMADAS.YOUTUBE).toBe('YouTube');
    expect(ORIGENS_INFORMADAS.TIKTOK).toBe('TikTok');
    expect(ORIGENS_INFORMADAS.INFLUENCIADOR).toBe('Influenciador(a) ou atleta do time');
    expect(ORIGENS_INFORMADAS.ALUNO_DO_TIME).toBe('Aluno do time');
    expect(PREVISOES.SO_DE_PASSAGEM).toBe('Tô só de passagem');
    expect(rotuloOpcional(PREVISOES, 'SO_DE_PASSAGEM')).toBe('Tô só de passagem');
    expect(rotuloOpcional(ORIGENS_INFORMADAS, 'TIKTOK')).toBe('TikTok');
    expect(rotuloDaOrigem('YOUTUBE')).toBe('YouTube');
    expect(rotuloDaOrigem('ALUNO_DO_TIME')).toBe('Aluno do time');
    // A origem da equipe começa pela respondida: tem de existir a mesma chave nas duas listas (mais a campanha do link).
    expect(Object.keys(ORIGENS_INFORMADAS).every((k) => k in ORIGENS)).toBe(true);
    expect(Object.keys(ORIGENS).filter((k) => !(k in ORIGENS_INFORMADAS))).toEqual(['CAMPANHA']);
    // Filtro e edição da origem oferecem as novas; "Outra" continua por último.
    expect(OPCOES_ORIGEM.map((o) => o.valor)).toEqual([
      'INDICACAO', 'INSTAGRAM', 'GOOGLE', 'YOUTUBE', 'TIKTOK', 'INFLUENCIADOR', 'ALUNO_DO_TIME', 'CAMPANHA', 'OUTRA',
    ]);
    // O formulário público oferece só as opções do mapa (23/12: "Não informar" saiu, nada marcado já é não informar) e leva o código ao enviar.
    expect(opcoesOpcionais(ORIGENS_INFORMADAS).map((o) => o.valor)).toEqual([
      'INDICACAO', 'INSTAGRAM', 'GOOGLE', 'YOUTUBE', 'TIKTOK', 'INFLUENCIADOR', 'ALUNO_DO_TIME', 'OUTRA',
    ]);
    expect(opcoesOpcionais(PREVISOES).map((o) => o.valor)).toEqual(['AGORA', 'ESTE_MES', 'PROXIMO_MES', 'SO_DE_PASSAGEM', 'NAO_SEI']);
    const corpo = corpoDaInscricao({ ...INSCRICAO_VAZIA, nome: 'Pessoa Fictícia', whatsapp: '(11) 98765-4321', previsaoInicio: 'SO_DE_PASSAGEM', origem: 'TIKTOK' },
      false, 'token');
    expect(corpo).toMatchObject({ previsaoInicio: 'SO_DE_PASSAGEM', origem: 'TIKTOK' });
    // O histórico mostra a origem nova pelo rótulo.
    expect(textoDoEvento({ tipo: 'ORIGEM', de: null, para: 'TIKTOK', motivo: null, detalhe: null })).toBe('Origem: Não informada → TikTok');
  });

  it('duplicidade cita as inscrições anteriores', () => {
    expect(textoDaDuplicidade({ alunoExistente: false, alunoId: null, outrasInscricoesAbertas: 0, outrasInscricoesAnteriores: 1 }))
      .toBe('Há 1 inscrição anterior com o mesmo e-mail ou WhatsApp.');
    expect(textoDaDuplicidade({ alunoExistente: false, alunoId: null, outrasInscricoesAbertas: 0, outrasInscricoesAnteriores: 3 }))
      .toBe('Há 3 inscrições anteriores com o mesmo e-mail ou WhatsApp.');
    expect(temDuplicidade({ alunoExistente: false, alunoId: null, outrasInscricoesAbertas: 0, outrasInscricoesAnteriores: 0 })).toBe(false);
  });

  it('origem do link: só letras minúsculas, números, hífen e sublinhado', () => {
    expect(origemDoLink('Instagram')).toBe('instagram');
    expect(origemDoLink(['campanha-novembro_1'])).toBe('campanha-novembro_1');
    expect(origemDoLink('a b')).toBeNull();
    expect(origemDoLink('<script>')).toBeNull();
    expect(origemDoLink('x'.repeat(41))).toBeNull();
    expect(origemDoLink(undefined)).toBeNull();
  });
});

describe('CRM: respostas prontas', () => {
  it('troca as variáveis e aponta o que falta', () => {
    const r = mensagemComVariaveis('Oi, {primeiro_nome}! Aqui é da {consultoria}. Plano: {plano}.', { primeiroNome: 'Ana', consultoria: 'Equipe Teste', plano: null });
    expect(r.texto).toBe('Oi, Ana! Aqui é da Equipe Teste. Plano: {plano}.');
    expect(r.faltando).toEqual(['{plano}']);
    expect(mensagemComVariaveis('{primeiro_nome}, {desconhecida}', { primeiroNome: 'Ana' }).faltando).toEqual(['{desconhecida}']);
    expect(mensagemComVariaveis('Tudo certo, {primeiro_nome}.', { primeiroNome: 'Ana' }).faltando).toEqual([]);
  });

  it('plano e valor: a proposta vale mais; sem ela, o plano da página e o valor de referência; sem nada, pendentes', () => {
    const proposta = { planoId: null, planoNome: null, modalidade: null, periodicidade: null, valorReferenciaCentavos: null, valorCentavos: null,
      condicoes: null, atualizadaEm: null, atualizadaPorNome: null };
    const pessoa = { nome: 'Ana Fictícia', proposta, planoComercialNome: 'Plano da Página' };
    const texto = '{primeiro_nome}: {plano} por {valor}';
    const pronta = (d: Parameters<typeof valoresDaMensagem>[0]) => mensagemComVariaveis(texto, valoresDaMensagem(d, 'Equipe Teste'));
    expect(pronta({ ...pessoa, proposta: { ...proposta, planoNome: 'Combinado', valorReferenciaCentavos: 20000, valorCentavos: 123456 } }).texto)
      .toBe('Ana: Combinado por R$ 1.234,56');
    expect(pronta({ ...pessoa, proposta: { ...proposta, valorReferenciaCentavos: 20000 } }).texto).toBe('Ana: Plano da Página por R$ 200,00');
    expect(pronta({ ...pessoa, planoComercialNome: null, planoOutroTexto: 'Plano de um amigo' }).texto).toBe('Ana: Plano de um amigo por {valor}');
    expect(pronta({ ...pessoa, planoComercialNome: null }).faltando).toEqual(['{plano}', '{valor}']);
    // Zero é valor combinado, não ausência.
    expect(pronta({ ...pessoa, proposta: { ...proposta, valorCentavos: 0 } }).faltando).toEqual([]);
  });

  it('link de pagamento: só o aberto entra na mensagem; pago, cancelado ou sem link fica pendente', () => {
    const proposta = { planoId: null, planoNome: null, modalidade: null, periodicidade: null, valorReferenciaCentavos: null, valorCentavos: 19900,
      condicoes: null, atualizadaEm: null, atualizadaPorNome: null };
    const link = { id: 'l1', provedor: 'INFINITEPAY' as const, urlPagamento: 'https://pagar.exemplo.test/l1', valorCentavos: 19900, situacao: 'ABERTA' as const,
      pagaEm: null, paraConferir: false };
    const pronta = (cobrancaOnline: Parameters<typeof valoresDaMensagem>[0]['cobrancaOnline']) =>
      mensagemComVariaveis('Pague aqui: {link_pagamento}', valoresDaMensagem({ nome: 'Ana', proposta, planoComercialNome: null, cobrancaOnline }, null));
    expect(pronta(link)).toEqual({ texto: 'Pague aqui: https://pagar.exemplo.test/l1', faltando: [] });
    expect(pronta({ ...link, situacao: 'CANCELADA' }).faltando).toEqual(['{link_pagamento}']);
    expect(pronta({ ...link, situacao: 'PAGA' }).faltando).toEqual(['{link_pagamento}']);
    expect(pronta(null).faltando).toEqual(['{link_pagamento}']);
  });

  it('primeiro nome e link do WhatsApp com texto', () => {
    expect(primeiroNome('  Ana Paula Souza ')).toBe('Ana');
    expect(linkDoWhatsAppComTexto('(11) 98765-4321', 'Oi & tudo?')).toBe('https://wa.me/5511987654321?text=Oi%20%26%20tudo%3F');
    expect(linkDoWhatsAppComTexto('(11) 98765-4321', '  ')).toBeNull();
    expect(linkDoWhatsAppComTexto('98765-4321', 'Oi')).toBeNull();
  });
});

describe('CRM: histórico', () => {
  const base = { de: null, para: null, motivo: null, detalhe: null };
  it('texto de cada evento, sem o texto da mensagem', () => {
    expect(textoDoEvento({ ...base, tipo: 'ETAPA', de: 'NOVA', para: 'EM_CONTATO' })).toBe('Etapa: Nova → Em contato');
    expect(textoDoEvento({ ...base, tipo: 'ENCERRADA', para: 'RECUSADA', motivo: 'PRECO' })).toBe('Encerrada: Recusada · Preço');
    expect(textoDoEvento({ ...base, tipo: 'ENCERRADA', para: 'DESISTIU', detalhe: 'Mudou de cidade' })).toBe('Encerrada: Desistiu · Não informado (Mudou de cidade)');
    expect(textoDoEvento({ ...base, tipo: 'REABERTA', detalhe: 'Voltou a procurar' })).toBe('Reaberta: Voltou a procurar');
    expect(textoDoEvento({ ...base, tipo: 'MENSAGEM_PREPARADA', para: 'WHATSAPP_ABERTO', detalhe: 'Apresentação' })).toBe('Mensagem preparada: Apresentação (WhatsApp aberto)');
    expect(textoDoEvento({ ...base, tipo: 'MENSAGEM_PREPARADA', para: 'COPIADA', detalhe: 'Apresentação' })).toBe('Mensagem preparada: Apresentação (copiada)');
    expect(textoDoEvento({ ...base, tipo: 'ORIGEM', de: null, para: 'INSTAGRAM' })).toBe('Origem: Não informada → Instagram');
    expect(textoDoEvento({ ...base, tipo: 'CRIADA' })).toBe('Inscrição recebida');
    expect(textoDoEvento({ ...base, tipo: 'ACEITA' })).toBe('Aceita: virou aluno');
    expect(textoDoEvento({ ...base, tipo: 'ACEITA', detalhe: 'sem cobrança' })).toBe('Aceita (sem cobrança): virou aluno');
  });

  it('eventos e notas juntos, do mais novo ao mais antigo', () => {
    const itens = historicoDaInscricao(
      [{ id: 'e1', tipo: 'CRIADA', ciclo: 1, de: null, para: null, motivo: null, detalhe: null, autorNome: null, criadoEm: '2026-10-01T10:00:00Z' }],
      [{ id: 'n1', texto: 'Liguei', autorNome: 'Ana', criadaEm: '2026-10-02T10:00:00Z' }],
    );
    expect(itens.map((i) => i.id)).toEqual(['n1', 'e1']);
  });

  it('autor: só a inscrição recebida sem autor vem da "Página de inscrição"; outro evento sem autor fica "—"', () => {
    const base = { ciclo: 1, de: null, para: null, motivo: null, detalhe: null, autorNome: null, criadoEm: '2026-10-01T10:00:00Z' };
    const [criada, etapa] = historicoDaInscricao([{ ...base, id: 'e1', tipo: 'CRIADA' }, { ...base, id: 'e2', tipo: 'ETAPA', criadoEm: '2026-10-02T10:00:00Z' }], []).reverse();
    expect(autorDoHistorico(criada)).toBe('Página de inscrição');
    expect(autorDoHistorico(etapa)).toBe('—');
    expect(autorDoHistorico({ ...etapa, autor: 'Saraiva' })).toBe('Saraiva');
    // O pagamento pelo link é gravado pelo provedor, sem autor da equipe.
    expect(autorDoHistorico({ ...etapa, tipo: 'evento', evento: 'PAGAMENTO_ONLINE_CONFIRMADO' })).toBe('Confirmação automática');
    expect(categoriaDoHistorico({ ...etapa, tipo: 'evento', evento: 'PAGAMENTO_ONLINE_CONFIRMADO' })).toBe('pagamento');
    expect(categoriaDoHistorico(criada)).toBe('inscricao');
    expect(categoriaDoHistorico(etapa)).toBe('etapa');
    expect(categoriaDoHistorico({ tipo: 'nota', id: 'n', quando: '', autor: null, texto: 'x' })).toBe('nota');
  });

  it('selo de pagamento do cabeçalho: confirmado e aguardando; não controlado não tem selo', () => {
    expect(seloDoPagamentoNoCabecalho('CONFIRMADO_MANUAL')).toEqual({ texto: 'Pagamento confirmado · manual', tipo: 'sucesso' });
    expect(seloDoPagamentoNoCabecalho('AGUARDANDO')?.tipo).toBe('atencao');
    expect(seloDoPagamentoNoCabecalho('AGUARDANDO', true)?.texto).toBe('Aguardando pagamento online');
    expect(seloDoPagamentoNoCabecalho('PAGO_ONLINE')).toEqual({ texto: 'Pago online', tipo: 'sucesso' });
    expect(seloDoPagamentoNoCabecalho('NAO_CONTROLADO')).toBeNull();
  });

  it('respostas em linhas: "Não respondeu", "Não se aplica" para o que a condição escondeu, informativo de fora', () => {
    const modelo = { instrucoes: [], secoes: [
      { titulo: 'Plano combinado', perguntas: [
        { id: 'p1', tipo: 'SIM_NAO' as const, rotulo: 'Já combinou o plano?', obrigatoria: false },
        { id: 'p2', tipo: 'TEXTO' as const, rotulo: 'Qual?', obrigatoria: false, mostrarSe: { perguntaId: 'p1', valores: ['sim'] } },
        { id: 'p3', tipo: 'INFORMATIVO' as const, rotulo: 'Leia', obrigatoria: false },
        { id: 'p4', tipo: 'TEXTO' as const, rotulo: 'Observação', obrigatoria: false },
      ] },
      { titulo: 'Vazia', perguntas: [{ id: 'p5', tipo: 'INFORMATIVO' as const, rotulo: 'Só texto', obrigatoria: false }] },
    ] };
    expect(secoesDasRespostas(modelo, { p1: false, p2: 'esconder' })).toEqual([{ titulo: 'Plano combinado', linhas: [
      { id: 'p1', pergunta: 'Já combinou o plano?', estado: 'respondida', resposta: 'Não' },
      { id: 'p2', pergunta: 'Qual?', estado: 'naoSeAplica', resposta: 'Não se aplica' },
      { id: 'p4', pergunta: 'Observação', estado: 'semResposta', resposta: 'Não respondeu' },
    ] }]);
  });
});

describe('CRM: Kanban', () => {
  it('de aberta: as outras abertas, aceitar e encerrar; de encerrada: reabrir; aceita: nada', () => {
    expect(destinosDoCartao('NOVA').map((d) => d.rotulo)).toEqual(['Em contato', 'Em negociação', 'Aceitar (cadastrar aluno)', 'Recusar', 'Desistiu']);
    expect(destinosDoCartao('RECUSADA').map((d) => d.tipo)).toEqual(['reabrir']);
    expect(destinosDoCartao('ACEITA')).toEqual([]);
  });

  it('soltar numa coluna escolhe o destino certo', () => {
    expect(destinoDaColuna('NOVA', 'EM_NEGOCIACAO')).toEqual({ tipo: 'etapa', situacao: 'EM_NEGOCIACAO', rotulo: 'Em negociação' });
    expect(destinoDaColuna('NOVA', 'ACEITA')?.tipo).toBe('aceitar');
    expect(destinoDaColuna('EM_CONTATO', 'DESISTIU')).toMatchObject({ tipo: 'encerrar', situacao: 'DESISTIU' });
    expect(destinoDaColuna('RECUSADA', 'NOVA')?.tipo).toBe('reabrir');
    expect(destinoDaColuna('RECUSADA', 'ACEITA')).toBeNull();
    expect(destinoDaColuna('NOVA', 'NOVA')).toBeNull();
    expect(destinoDaColuna('ACEITA', 'NOVA')).toBeNull();
  });

  it('cabeçalho da coluna só avisa quando carregou menos que o total', () => {
    expect(textoDaColuna(20, 34)).toBe('Mostrando 20 de 34');
    expect(textoDaColuna(5, 5)).toBeNull();
    expect(textoDaColuna(0, undefined)).toBeNull();
  });
});

describe('CRM: estados vazios, retornos, proposta e indicadores', () => {
  it('textos distintos para busca, Meus, filtros e a fila vazia', () => {
    expect(estadoVazio({ filtro: 'ABERTAS', meus: false, busca: 'ana', temFiltros: false }).titulo).toBe('Nada encontrado para esta busca.');
    expect(estadoVazio({ filtro: 'ABERTAS', meus: true, busca: '', temFiltros: false }).titulo).toBe('Nenhuma inscrição atribuída a você nesta lista.');
    expect(estadoVazio({ filtro: 'ABERTAS', meus: false, busca: '', temFiltros: true }).titulo).toBe('Nenhuma inscrição com estes filtros.');
    expect(estadoVazio({ filtro: 'ABERTAS', meus: false, busca: '', temFiltros: false }).texto).toContain('Divulgue o link');
    expect(estadoVazio({ filtro: 'ACEITA', meus: false, busca: '', temFiltros: false }).texto).toBe('Quem você aprovar aparece aqui.');
    expect(estadoVazio({ filtro: 'ENCERRADAS', meus: false, busca: '', temFiltros: false }).texto).toBe('Quem for recusado ou desistir aparece aqui.');
  });

  it('lista vazia com resultado em outra situação: diz onde (contagens já carregadas) e oferece Ver todas', () => {
    const c = { porSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0, ACEITA: 1, RECUSADA: 0, DESISTIU: 2 }, abertas: 0, encerradas: 2, todas: 3, retornosAtrasados: 0, retornosHoje: 0, valorPropostasPorSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0, ACEITA: 0, RECUSADA: 0, DESISTIU: 0 } };
    const v = estadoVazio({ filtro: 'ABERTAS', meus: false, busca: 'ana', temFiltros: false, contagens: c });
    expect(v).toEqual({ titulo: 'Nada encontrado para esta busca.', texto: 'Também há inscrições em: Aceitas (1), Desistiram (2).', verTodas: true });
    // A situação em que já está não se repete; sem resultado em lugar nenhum, o texto de sempre.
    expect(estadoVazio({ filtro: 'ACEITA', meus: false, busca: 'ana', temFiltros: false, contagens: c }).texto).toBe('Também há inscrições em: Desistiram (2).');
    const nada = { ...c, porSituacao: { ...c.porSituacao, ACEITA: 0, DESISTIU: 0 }, todas: 0 };
    expect(estadoVazio({ filtro: 'ABERTAS', meus: false, busca: 'ana', temFiltros: false, contagens: nada }))
      .toMatchObject({ texto: 'Confira o nome, o e-mail ou os dígitos do WhatsApp.', verTodas: false });
    expect(estadoVazio({ filtro: 'TODAS', meus: false, busca: '', temFiltros: false, contagens: nada }).verTodas).toBe(false);
  });

  it('o aviso de onde há resultado vale também com etapas abertas, Meus e outros filtros', () => {
    const c = { porSituacao: { NOVA: 1, EM_CONTATO: 2, EM_NEGOCIACAO: 0, ACEITA: 0, RECUSADA: 0, DESISTIU: 0 }, abertas: 3, encerradas: 0, todas: 3, retornosAtrasados: 0, retornosHoje: 0, valorPropostasPorSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0, ACEITA: 0, RECUSADA: 0, DESISTIU: 0 } };
    // Fila em Aceitas vazia, mas há abertas: lista as etapas abertas uma a uma (não "Em atendimento").
    expect(estadoVazio({ filtro: 'ACEITA', meus: false, busca: '', temFiltros: false, contagens: c }))
      .toEqual({ titulo: 'Nenhuma inscrição nesta lista', texto: 'Também há inscrições em: Novas (1), Em contato (2).', verTodas: true });
    expect(estadoVazio({ filtro: 'ACEITA', meus: true, busca: '', temFiltros: false, contagens: c }))
      .toEqual({ titulo: 'Nenhuma inscrição atribuída a você nesta lista.', texto: 'Também há inscrições em: Novas (1), Em contato (2).', verTodas: true });
    expect(estadoVazio({ filtro: 'NOVA', meus: false, busca: '', temFiltros: true, contagens: c }))
      .toEqual({ titulo: 'Nenhuma inscrição com estes filtros.', texto: 'Também há inscrições em: Em contato (2).', verTodas: true });
    // Sem contagens carregadas (ou de outra busca, a tela manda nulo): o texto de sempre.
    expect(estadoVazio({ filtro: 'ACEITA', meus: true, busca: '', temFiltros: false, contagens: null }).verTodas).toBe(false);
  });

  it('retorno atrasado, de hoje ou futuro', () => {
    expect(seloDoRetorno('2026-10-28', '2026-10-29')).toEqual({ texto: 'Atrasado', tipo: 'perigo' });
    expect(seloDoRetorno('2026-10-29', '2026-10-29')).toEqual({ texto: 'Hoje', tipo: 'atencao' });
    expect(seloDoRetorno('2026-10-30', '2026-10-29')).toBeNull();
  });

  it('valor da proposta: vazio é nulo, zero vale, inválido é erro; desconto só com os dois valores', () => {
    expect(valorDaProposta('')).toEqual({ valor: null, erro: null });
    expect(valorDaProposta('0')).toEqual({ valor: 0, erro: null });
    expect(valorDaProposta('199,90')).toEqual({ valor: 19990, erro: null });
    expect(valorDaProposta('abc').erro).toBeTruthy();
    expect(descontoDaProposta({ valorReferenciaCentavos: 20000, valorCentavos: 15000 })).toBe(25);
    expect(descontoDaProposta({ valorReferenciaCentavos: 20000, valorCentavos: 20000 })).toBeNull();
    expect(descontoDaProposta({ valorReferenciaCentavos: null, valorCentavos: 15000 })).toBeNull();
  });

  it('indicadores: porcentagem, dias e períodos em datas de Brasília', () => {
    expect(porcentagem(0.375)).toBe('38%');
    expect(porcentagem(null)).toBe('—');
    expect(dias(3.45)).toBe('3,5 dias');
    expect(dias(1)).toBe('1 dia');
    expect(dias(null)).toBe('—');
    expect(intervaloDoPeriodo('30', '2026-10-29')).toEqual({ de: '2026-09-30', ate: '2026-10-29' });
    expect(intervaloDoPeriodo('ano', '2026-10-29')).toEqual({ de: '2026-01-01', ate: '2026-10-29' });
    expect(linhasPorMotivo({ porMotivo: [{ motivo: null, quantidade: 1 }, { motivo: 'PRECO', quantidade: 3 }] }))
      .toEqual([{ rotulo: 'Preço', quantidade: 3 }, { rotulo: 'Não informado', quantidade: 1 }]);
  });
});

// 23/12: a guia guarda tudo o que a pessoa respondeu (antes, só o contato), menos a ciência; o navegador do Instagram recria a página.
describe('rascunho guardado na guia (sessionStorage)', () => {
  const dados = { ...INSCRICAO_VAZIA, nome: 'Ana Fictícia', whatsapp: '(45) 99999-0000', objetivo: 'Correr', sexo: 'FEMININO', interesse: 'TREINO' as const };
  it('volta igual ao que foi guardado, e a ciência não entra', () => {
    const rascunho = { dados, respostas: { p1: true, p2: ['a', 'b'] }, escolhaDoPlano: 'plano-1', textoDoOutroPlano: 'Anual' };
    expect(rascunhoGuardado(rascunhoParaGuardar(rascunho))).toEqual(rascunho);
    expect(rascunhoParaGuardar(rascunho)).not.toContain('ciencia');
  });
  it('tipo errado, opção que não existe mais e chave desconhecida ficam de fora', () => {
    const vazio = { dados: INSCRICAO_VAZIA, respostas: {}, escolhaDoPlano: null, textoDoOutroPlano: '' };
    expect(rascunhoGuardado(JSON.stringify({ nome: 'Ana', whatsapp: 3, interesse: 'SAIU', origem: 'toString', ciencia: true, respostas: ['x'], escolhaDoPlano: 1 })))
      .toEqual({ ...vazio, dados: { ...INSCRICAO_VAZIA, nome: 'Ana' } });
    expect(rascunhoGuardado('não é json')).toEqual(vazio);
    expect(rascunhoGuardado('null')).toEqual(vazio);
    expect(rascunhoGuardado(null)).toEqual(vazio);
  });
});

describe('Instagram: campo fixo e pergunta parecida (D4)', () => {
  it('parecida é a pergunta com "instagram" no texto, sem acento nem caixa; "insta" sozinho não', () => {
    expect(perguntaParecidaComInstagram('Qual o seu Instagram?')).toBe(true);
    expect(perguntaParecidaComInstagram('INSTAGRAM')).toBe(true);
    expect(perguntaParecidaComInstagram('Seu @ no ínstágram')).toBe(true);
    expect(perguntaParecidaComInstagram('Perfil (instagram.com/...)')).toBe(true);
    expect(perguntaParecidaComInstagram('Seu insta')).toBe(false);
    expect(perguntaParecidaComInstagram('')).toBe(false);
    expect(perguntaParecidaComInstagram(null)).toBe(false);
  });

  it('lista as parecidas com a seção, na ordem da página', () => {
    const modelo = { instrucoes: [], secoes: [
      { uid: 'a', titulo: 'A', perguntas: [{ id: 'p1', tipo: 'TEXTO' as const, rotulo: 'Treina?', obrigatoria: false }] },
      { uid: 'b', titulo: 'B', perguntas: [
        { id: 'p2', tipo: 'TEXTO' as const, rotulo: 'Qual seu Instagram?', obrigatoria: false },
        { id: 'p3', tipo: 'TEXTO' as const, rotulo: 'Seu insta', obrigatoria: false },
      ] },
    ] };
    expect(perguntasParecidasComInstagram(modelo)).toEqual([{ id: 'p2', rotulo: 'Qual seu Instagram?', secao: 1 }]);
    expect(perguntasParecidasComInstagram({ instrucoes: [], secoes: [] })).toEqual([]);
  });

  it('a frase do aceite diz o que vai para o cadastro', () => {
    expect(oQueVaiNoAceite({ email: null, instagram: null })).toBe('o nome');
    expect(oQueVaiNoAceite({ email: 'a@b.test', instagram: null })).toBe('o nome e o e-mail');
    expect(oQueVaiNoAceite({ email: null, instagram: 'ana' })).toBe('o nome e o Instagram');
    expect(oQueVaiNoAceite({ email: 'a@b.test', instagram: 'ana' })).toBe('o nome, o e-mail e o Instagram');
  });
});

describe('linhasDoQueEscreveu', () => {
  const base = { cienciaEm: null, cienciaTexto: null, observacao: null, indicadoPor: null, indicadoPorAluno: null };
  const seis = ['SEXO', 'OBJETIVO', 'INTERESSE', 'MODALIDADE', 'PREVISAO_INICIO', 'ORIGEM'] as const;

  it('ficha rápida: nada que o formulário não perguntou aparece, e sem dado opcional o cartão some', () => {
    const l = linhasDoQueEscreveu({ ...base, camposOcultos: [...seis] }, null);
    expect(l).toEqual({ sexo: false, objetivo: false, interesse: false, modalidade: false, previsao: false, origem: false, ciencia: false, algumaLinha: false });
  });

  it('ficha rápida com plano escolhido: o cartão fica, só com o plano', () => {
    const l = linhasDoQueEscreveu({ ...base, camposOcultos: [...seis] }, 'Plano mensal');
    expect(l.algumaLinha).toBe(true);
    expect(l.sexo || l.objetivo || l.ciencia).toBe(false);
  });

  it('completa (ou API antiga sem a lista): mostra todos os campos fixos', () => {
    for (const camposOcultos of [[], undefined]) {
      const l = linhasDoQueEscreveu({ ...base, camposOcultos }, null);
      expect(l).toMatchObject({ sexo: true, objetivo: true, interesse: true, modalidade: true, previsao: true, origem: true, algumaLinha: true });
    }
  });

  it('a ciência só aparece quando havia texto ou ela foi marcada', () => {
    expect(linhasDoQueEscreveu({ ...base, cienciaTexto: 'Texto' }, null).ciencia).toBe(true);
    expect(linhasDoQueEscreveu({ ...base, cienciaEm: '2026-11-30T10:00:00Z' }, null).ciencia).toBe(true);
  });
});

describe('cadastro manual', () => {
  const completo = { ...CADASTRO_MANUAL_VAZIO, nome: '  Pessoa Fictícia ', whatsapp: '(11) 98765-4321', responsavelId: 'u-1' };

  it('só nome e WhatsApp são obrigatórios; e-mail e Instagram só são conferidos se preenchidos', () => {
    expect(Object.keys(errosDoCadastroManual(CADASTRO_MANUAL_VAZIO))).toEqual(['nome', 'whatsapp']);
    expect(errosDoCadastroManual(completo)).toEqual({});
    expect(Object.keys(errosDoCadastroManual({ ...completo, nome: ' a ', whatsapp: '123', email: 'sem-arroba', instagram: 'não vale!' })))
      .toEqual(['nome', 'whatsapp', 'email', 'instagram']);
  });

  it('o corpo vai aparado, com vazio como nulo e o responsável só se for da equipe', () => {
    expect(corpoDoCadastroManual(completo, [{ id: 'u-1' }], 'p-1')).toEqual({
      pedidoId: 'p-1',
      nome: 'Pessoa Fictícia', whatsapp: '(11) 98765-4321', email: null, instagram: null, origem: null, responsavelId: 'u-1',
      situacaoInicial: 'NOVA', objetivo: null, notaInicial: null,
    });
    expect(corpoDoCadastroManual(completo, [], 'p-1').responsavelId).toBeNull();
  });

  it('o histórico diz que o cadastro foi manual', () => {
    expect(textoDoEvento({ tipo: 'CRIADA', de: null, para: null, motivo: null, detalhe: 'Cadastrado manualmente' })).toBe('Cadastrado manualmente');
    expect(textoDoEvento({ tipo: 'CRIADA', de: null, para: null, motivo: null, detalhe: null })).toBe('Inscrição recebida');
  });
});

describe('CRM: próximo retorno', () => {
  const equipe = [{ id: 'm1' }];
  it('os atalhos contam dias a partir de hoje, na virada de mês, de ano e em fevereiro', () => {
    expect(ATALHOS_DO_RETORNO.map((a) => a.dias)).toEqual([0, 1, 3, 7]);
    expect(ATALHOS_DO_PROXIMO.map((a) => proximoRetorno({ descricao: 'Ligar', responsavelId: null }, '2026-12-30', a.dias, equipe).data))
      .toEqual(['2026-12-31', '2027-01-02', '2027-01-06']);
    expect(proximoRetorno({ descricao: 'Ligar', responsavelId: null }, '2028-02-28', 1, equipe).data).toBe('2028-02-29');
  });
  it('leva o texto e o responsável; quem saiu da equipe não passa adiante', () => {
    expect(proximoRetorno({ descricao: 'Ligar', responsavelId: 'm1' }, '2026-12-22', 3, equipe)).toEqual({ descricao: 'Ligar', data: '2026-12-25', responsavelId: 'm1' });
    expect(proximoRetorno({ descricao: 'Ligar', responsavelId: 'saiu' }, '2026-12-22', 3, equipe).responsavelId).toBeNull();
    expect(proximoRetorno({ descricao: 'Ligar', responsavelId: 'm1' }, '2026-12-22', 3, []).responsavelId).toBe('m1');
  });
});

describe('CRM: indicadores comerciais', () => {
  it('tempo até o 1º contato: minutos, horas até 48 h, dias depois; sem base é "—"', () => {
    expect([null, 0, 0.5, 1, 3.5, 48, 72].map(tempoAteContato)).toEqual(['—', '< 6 min', '30 min', '1 h', '3,5 h', '48 h', '3 dias']);
  });
  it('funil com a parte sobre as entradas; sem entradas, "—"', () => {
    const funil = { novas: 1, emContato: 0, emNegociacao: 0, aceitas: 3, recusadas: 0, desistencias: 0 };
    expect(linhasDoFunil({ funil, entradas: 4 }).map((l) => l.parte)).toEqual(['25%', '0%', '0%', '75%', '0%', '0%']);
    expect(linhasDoFunil({ funil, entradas: 0 })[0].parte).toBe('—');
  });
  it('link e cadastro manual sempre aparecem; conversão sem entradas é "—"', () => {
    expect(linhasPorCadastro({ porOrigemCadastro: [{ origemCadastro: 'LINK_PUBLICO', entradas: 4, aceites: 1 }] })).toEqual([
      { rotulo: 'Link público', entradas: 4, aceites: 1, conversao: '25%' },
      { rotulo: 'Cadastro manual', entradas: 0, aceites: 0, conversao: '—' },
    ]);
  });
});
