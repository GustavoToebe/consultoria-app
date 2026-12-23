import type { AreaDaPergunta } from '../api/satisfacao';
import {
  AVISO_POUCAS_RESPOSTAS, DESTINO_DA_PESQUISA, NAO_SE_APLICA, corpoDaResposta, destinoDoToqueNaPesquisa, erroDoPasso, escolherProblema, faixaDaNota, faixasDoNps,
  linkDoWhatsAppDaResposta, linhaDaTaxa, passosDaPesquisa, periodoDaChave, rascunhoVazio, rotuloDaNota, rotuloDoPasso,
  textoDaMedia, textoDaTaxa, textoDoNps, rotuloDaFaixaDoNps, textoDoPedido, lerEnderecoDaSatisfacao, PERIODO_PADRAO,
  estadoDaTelaDeSatisfacao, passosDaSatisfacao, textoDaPesquisaSalva, linhasDaPreviaDoPedido, motivoDeEnviarOPedido,
  motivoDeQuemPede, MOTIVO_DA_TRAVA, MOTIVO_SEM_PERMISSAO, motivoDeAlterarConfiguracao, MOTIVO_DA_TRAVA_NA_CONFIGURACAO, ligarNaoEnvia, LIGAR_NAO_ENVIA,
  arranjoDoPassoAPasso, COMO_FUNCIONA_A_SATISFACAO, PASSOS_LADO_A_LADO_A_PARTIR_DE, PREVIA_MAXIMA, PREVIA_MINIMA, textoDoSalvoNoPasso,
} from './satisfacao';

const AREAS: AreaDaPergunta[] = [
  { codigo: 'DIETA', nome: 'Dieta e alimentação' },
  { codigo: 'APLICATIVO', nome: 'Uso do aplicativo' },
];

describe('passos', () => {
  it('sem áreas ligadas o passo das áreas some e o indicador diz "de 2"', () => {
    expect(passosDaPesquisa([])).toEqual(['NPS', 'PROBLEMA']);
    expect(rotuloDoPasso(passosDaPesquisa([]), 'PROBLEMA')).toBe('Passo 2 de 2');
    expect(rotuloDoPasso(passosDaPesquisa(AREAS), 'PROBLEMA')).toBe('Passo 3 de 3');
  });

  it('passo 1 exige nota e a escolha de contato; o motivo é opcional', () => {
    const r = rascunhoVazio();
    expect(erroDoPasso('NPS', r, AREAS)).toMatch(/nota/);
    expect(erroDoPasso('NPS', { ...r, nota: 0 }, AREAS)).toMatch(/contato/);
    expect(erroDoPasso('NPS', { ...r, nota: 0, autorizaContato: false }, AREAS)).toBeNull();
    expect(erroDoPasso('NPS', { ...r, nota: 7, autorizaContato: true, motivo: 'x'.repeat(1001) }, AREAS)).toMatch(/1000/);
  });

  it('passo 2 exige todas as áreas, com nota ou Não se aplica (0 vale)', () => {
    const r = { ...rascunhoVazio(), areas: { DIETA: 0 as const } };
    expect(erroDoPasso('AREAS', r, AREAS)).toMatch(/todas/);
    expect(erroDoPasso('AREAS', { ...r, areas: { DIETA: 0, APLICATIVO: NAO_SE_APLICA } }, AREAS)).toBeNull();
  });

  it('passo 3: voltar para Não limpa o relato', () => {
    const sim = escolherProblema({ ...rascunhoVazio(), relato: '' }, true);
    const comRelato = { ...sim, relato: 'Demorou' };
    expect(escolherProblema(comRelato, false)).toMatchObject({ teveProblema: false, relato: '' });
    expect(erroDoPasso('PROBLEMA', rascunhoVazio(), AREAS)).toMatch(/problema/);
  });
});

describe('corpoDaResposta', () => {
  const completo = {
    nota: 9, motivo: '  ótimo  ', autorizaContato: true, teveProblema: false, relato: 'sobra',
    areas: { DIETA: 8 as const, APLICATIVO: NAO_SE_APLICA },
  };

  it('monta o corpo: texto sem espaços, N/A vira nota nula e o relato só vai com problema', () => {
    expect(corpoDaResposta(completo, AREAS)).toEqual({
      notaGeral: 9, motivo: 'ótimo', autorizaContato: true, teveProblema: false, relatoProblema: null,
      areas: [{ codigo: 'DIETA', nota: 8 }, { codigo: 'APLICATIVO', nota: null }],
    });
    expect(corpoDaResposta({ ...completo, teveProblema: true, relato: ' Atrasou ' }, AREAS)?.relatoProblema).toBe('Atrasou');
  });

  it('incompleto não gera corpo; sem áreas ligadas o corpo vai sem áreas', () => {
    expect(corpoDaResposta({ ...completo, areas: { DIETA: 8 } }, AREAS)).toBeNull();
    expect(corpoDaResposta({ ...completo, areas: {} }, [])?.areas).toEqual([]);
  });
});

describe('régua', () => {
  it('rótulos acessíveis e as 5 faixas de cor', () => {
    expect(rotuloDaNota(8)).toBe('Nota 8 de 10');
    expect(rotuloDaNota(NAO_SE_APLICA)).toBe('Não se aplica');
    expect([0, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(faixaDaNota)).toEqual([
      'muito-baixa', 'muito-baixa', 'baixa', 'baixa', 'media', 'media', 'boa', 'boa', 'otima', 'otima',
    ]);
  });
});

describe('treinador', () => {
  it('NPS com sinal e sem base é "—", nunca 0', () => {
    expect([72, 0, -10, null].map(textoDoNps)).toEqual(['+72', '0', '-10', '—']);
    expect([0.42, 1, 0, null].map(textoDaTaxa)).toEqual(['42%', '100%', '0%', '—']);
    expect([7.4, 10, null].map(textoDaMedia)).toEqual(['7,4', '10,0', '—']);
  });

  it('linha da taxa e faixas', () => {
    expect(linhaDaTaxa({ respondidos: 0, convidados: 0 })).toBe('Nenhum convite no período.');
    expect(linhaDaTaxa({ respondidos: 3, convidados: 10 })).toBe('3 de 10 convites respondidos');
    expect(faixasDoNps({ promotores: 2, neutros: 1, detratores: 2 }).map((f) => f.total)).toEqual([2, 1, 2]);
    expect(AVISO_POUCAS_RESPOSTAS).toMatch(/Poucas respostas/);
  });

  it('período em dias de Brasília: o dia de hoje conta; todo o período não manda datas', () => {
    expect(periodoDaChave('30', '2026-12-07')).toEqual({ de: '2026-11-08', ate: '2026-12-07' });
    expect(periodoDaChave('365', '2026-12-07')).toEqual({ de: '2025-12-08', ate: '2026-12-07' });
    expect(periodoDaChave('TUDO', '2026-12-07')).toEqual({});
  });

  it('WhatsApp só com autorização e telefone', () => {
    const base = { alunoNome: 'Ana Souza', telefoneContato: '(11) 91234-5678' };
    expect(linkDoWhatsAppDaResposta({ ...base, autorizaContato: true })).toMatch(/^https:\/\/wa\.me\/5511912345678\?text=/);
    expect(linkDoWhatsAppDaResposta({ ...base, autorizaContato: false })).toBeNull();
    expect(linkDoWhatsAppDaResposta({ ...base, autorizaContato: true, telefoneContato: null })).toBeNull();
  });
});

describe('toque no push do convite', () => {
  const PADRAO = 'expo.modules.notifications.actions.DEFAULT';
  it('só o corpo de um push `satisfacao` abre a pesquisa', () => {
    expect(destinoDoToqueNaPesquisa({ tipo: 'satisfacao' }, PADRAO, PADRAO)).toBe(DESTINO_DA_PESQUISA);
    expect(DESTINO_DA_PESQUISA).toBe('/aluno/satisfacao');
    expect(destinoDoToqueNaPesquisa({ tipo: 'conquistas' }, PADRAO, PADRAO)).toBe('/aluno/conquistas');
    expect(destinoDoToqueNaPesquisa({ tipo: 'satisfacao' }, 'outra', PADRAO)).toBeNull();
    expect(destinoDoToqueNaPesquisa({ tipo: 'compromisso' }, PADRAO, PADRAO)).toBeNull();
    expect(destinoDoToqueNaPesquisa({ tipo: 'mensagem' }, PADRAO, PADRAO)).toBe('/aluno/mensagens');
    expect(destinoDoToqueNaPesquisa(null, PADRAO, PADRAO)).toBeNull();
    expect(destinoDoToqueNaPesquisa('satisfacao', PADRAO, PADRAO)).toBeNull();
  });
});

describe('tela do treinador: faixa, pedido e endereço', () => {
  it('diz a faixa da nota', () => {
    expect([0, 6, 7, 8, 9, 10].map(rotuloDaFaixaDoNps)).toEqual(['Detrator', 'Detrator', 'Neutro', 'Neutro', 'Promotor', 'Promotor']);
  });
  it('resume o pedido com singular, plural e o caso sem ninguém', () => {
    expect(textoDoPedido({ convidados: 12, ignorados: 3 })).toBe('12 alunos convidados · 3 já tinham convite recente.');
    expect(textoDoPedido({ convidados: 1, ignorados: 1 })).toBe('1 aluno convidado · 1 já tinha convite recente.');
    expect(textoDoPedido({ convidados: 5, ignorados: 0 })).toBe('5 alunos convidados.');
    expect(textoDoPedido({ convidados: 0, ignorados: 4 })).toBe('Nenhum aluno convidado · 4 já tinham convite recente.');
    expect(textoDoPedido({ convidados: 0, ignorados: 0 })).toBe('Nenhum aluno ativo com o app para convidar.');
  });
  it('lê o endereço e volta ao padrão no que não conhece', () => {
    expect(lerEnderecoDaSatisfacao({})).toEqual({ periodo: PERIODO_PADRAO, filtro: 'TODAS', pagina: 1 });
    expect(lerEnderecoDaSatisfacao({ periodo: 'TUDO', filtro: 'CONTATO', pagina: '3' })).toEqual({ periodo: 'TUDO', filtro: 'CONTATO', pagina: 3 });
    expect(lerEnderecoDaSatisfacao({ periodo: '7', filtro: 'x', pagina: '0' })).toEqual({ periodo: PERIODO_PADRAO, filtro: 'TODAS', pagina: 1 });
    expect(lerEnderecoDaSatisfacao({ periodo: ['365'], pagina: '2.5' })).toEqual({ periodo: '365', filtro: 'TODAS', pagina: 1 });
  });
});

describe('passo a passo da tela do treinador (14/12)', () => {
  const estado = (o: Partial<Parameters<typeof estadoDaTelaDeSatisfacao>[0]>) =>
    estadoDaTelaDeSatisfacao({
      ligada: false, respostasNoHistorico: 0, respostasNoPeriodo: 0, noPassoAPasso: false, soAlunosProprios: false, jaSalva: false, ...o,
    });

  it('desligada e sem nenhuma resposta no histórico: passo a passo; resposta antiga fora do período não volta a ele', () => {
    expect(estado({})).toBe('nao-configurada');
    expect(estado({ respostasNoHistorico: 3 })).toBe('desligada-com-respostas');
    expect(estado({ respostasNoHistorico: 3, respostasNoPeriodo: 3 })).toBe('desligada-com-respostas');
  });

  it('ligada: com ou sem respostas no período', () => {
    expect(estado({ ligada: true })).toBe('configurada-sem-respostas');
    expect(estado({ ligada: true, respostasNoHistorico: 5 })).toBe('configurada-sem-respostas');
    expect(estado({ ligada: true, respostasNoHistorico: 5, respostasNoPeriodo: 2 })).toBe('com-respostas');
  });

  it('o passo a passo fica aberto depois de salvar ligada, até o primeiro pedido', () => {
    expect(estado({ ligada: true, noPassoAPasso: true })).toBe('nao-configurada');
  });

  it('trava "Só os próprios alunos" com a pesquisa já salva na consultoria: nunca o passo a passo', () => {
    expect(estado({ soAlunosProprios: true, jaSalva: true })).toBe('desligada-com-respostas');
    expect(estado({ soAlunosProprios: true, jaSalva: true, noPassoAPasso: true })).toBe('desligada-com-respostas');
    expect(estado({ soAlunosProprios: true, jaSalva: true, ligada: true, noPassoAPasso: true })).toBe('configurada-sem-respostas');
    // Nunca salva: o travado também vê o passo a passo (o passo 3 fica travado com o motivo); sem a trava, salva e desligada sem resposta também.
    expect(estado({ soAlunosProprios: true })).toBe('nao-configurada');
    expect(estado({ jaSalva: true })).toBe('nao-configurada');
  });

  const passos = (o: Partial<Parameters<typeof passosDaSatisfacao>[0]>) =>
    passosDaSatisfacao({ jaSalvou: false, areasMudaram: false, ligadaSalva: false, ligadaMudou: false, pediu: false, ...o });

  it('nunca salva: passo 1 atual, os outros depois, e o pedido travado com o motivo', () => {
    expect(passos({})).toEqual({ passos: ['atual', 'pendente', 'pendente'], motivoDoPedido: 'Ligue a pesquisa e salve antes de pedir.' });
  });

  it('rascunho por salvar segura o pedido e o passo mexido volta a atual', () => {
    expect(passos({ ligadaMudou: true })).toEqual({ passos: ['atual', 'pendente', 'pendente'], motivoDoPedido: 'Salve a pesquisa antes de pedir.' });
    expect(passos({ jaSalvou: true, ligadaSalva: true, areasMudaram: true })).toEqual({ passos: ['atual', 'feito', 'pendente'], motivoDoPedido: 'Salve a pesquisa antes de pedir.' });
  });

  it('salva desligada: passo 2 atual; salva ligada: passo 3 atual e o pedido liberado', () => {
    expect(passos({ jaSalvou: true })).toEqual({ passos: ['feito', 'atual', 'pendente'], motivoDoPedido: 'Ligue a pesquisa e salve antes de pedir.' });
    expect(passos({ jaSalvou: true, ligadaSalva: true })).toEqual({ passos: ['feito', 'feito', 'atual'], motivoDoPedido: null });
    expect(passos({ jaSalvou: true, ligadaSalva: true, pediu: true }).passos).toEqual(['feito', 'feito', 'feito']);
  });

  it('sem pendência a barra diz "Tudo salvo" e o que falta com a pesquisa desligada ou nunca salva', () => {
    expect(textoDaPesquisaSalva({ ligada: false, versao: null })).toMatch(/Ainda não salva/);
    expect(textoDaPesquisaSalva({ ligada: false, versao: 2 })).toBe('Tudo salvo. A pesquisa está desligada.');
    expect(textoDaPesquisaSalva({ ligada: true, versao: 2 })).toBe('Tudo salvo');
  });

  it('o passo 2 diz "Salvo" só depois de salvar (ligada ou não); nunca salva, o que falta', () => {
    expect(textoDoSalvoNoPasso({ ligada: false, versao: null })).toMatch(/Ainda não salva/);
    expect(textoDoSalvoNoPasso({ ligada: false, versao: 2 })).toBe('Salvo');
    expect(textoDoSalvoNoPasso({ ligada: true, versao: 2 })).toBe('Salvo');
  });

  it('arranjo do passo a passo: uma coluna no celular, prévia ao lado e passos empilhados até ~1500, lado a lado depois', () => {
    expect(arranjoDoPassoAPasso(358)).toMatchObject({ emColunas: false, passosLadoALado: false, areasEmDuasColunas: false });
    // 1280 e 1366 (menu aberto ou recolhido): prévia de 380 ao lado, passos empilhados com as áreas em 2 colunas.
    for (const area of [992, 1078, 1270]) {
      const a = arranjoDoPassoAPasso(area);
      expect(a).toMatchObject({ emColunas: true, larguraDaPrevia: PREVIA_MINIMA, passosLadoALado: false, areasEmDuasColunas: true });
      expect(a.larguraDosPassos + a.larguraDaPrevia + 24).toBe(area);
    }
    // 1920, 2560 e 3440: os três lado a lado, com as áreas em 2 colunas no passo 1; a prévia cresce até 720.
    for (const area of [1624, 2264, 3088]) {
      expect(arranjoDoPassoAPasso(area)).toMatchObject({ emColunas: true, passosLadoALado: true, areasEmDuasColunas: true });
    }
    expect(arranjoDoPassoAPasso(3088).larguraDaPrevia).toBe(PREVIA_MAXIMA);
    expect(arranjoDoPassoAPasso(2264).larguraDaPrevia).toBe(560);
    // Na quebra, o passo 1 ainda cabe as áreas em 2 colunas.
    const quebra = PASSOS_LADO_A_LADO_A_PARTIR_DE + 24 + PREVIA_MINIMA;
    expect(arranjoDoPassoAPasso(quebra)).toMatchObject({ passosLadoALado: true, areasEmDuasColunas: true });
    expect(arranjoDoPassoAPasso(quebra - 1).passosLadoALado).toBe(false);
  });

  it('"Como funciona" tem a linha de quem vê as respostas como item da lista', () => {
    expect(COMO_FUNCIONA_A_SATISFACAO).toHaveLength(6);
    expect(COMO_FUNCIONA_A_SATISFACAO[5]).toMatch(/nome do aluno/);
  });

  it('o diálogo do pedido diz quem recebe e quem fica de fora; com ninguém para receber, "Enviar" não vale', () => {
    expect(linhasDaPreviaDoPedido({ receberao: 12, foraPorConviteRecente: 3, foraSemApp: 1 })).toEqual([
      '12 alunos vão receber', '3 ficam de fora: já convidados nos últimos 30 dias', '1 fica de fora: não têm o app',
    ]);
    expect(linhasDaPreviaDoPedido({ receberao: 1, foraPorConviteRecente: 0, foraSemApp: 2 })[0]).toBe('1 aluno vai receber');
    expect(motivoDeEnviarOPedido({ receberao: 0 })).toMatch(/Ninguém para receber/);
    expect(motivoDeEnviarOPedido({ receberao: 1 })).toBeNull();
  });

  it('quem pede: sem a permissão vem antes da trava "Só os próprios alunos"; os dois liberados, nada', () => {
    expect(motivoDeQuemPede({ podeAlterar: false, soAlunosProprios: true })).toBe(MOTIVO_SEM_PERMISSAO);
    expect(motivoDeQuemPede({ podeAlterar: true, soAlunosProprios: true })).toBe(MOTIVO_DA_TRAVA);
    expect(motivoDeQuemPede({ podeAlterar: true, soAlunosProprios: false })).toBeNull();
  });

  it('quem muda a configuração: a trava também fecha (a API nega o PUT); sem a permissão vem antes; os dois liberados, nada', () => {
    expect(motivoDeAlterarConfiguracao({ podeAlterar: false, soAlunosProprios: true })).toBe(MOTIVO_SEM_PERMISSAO);
    expect(motivoDeAlterarConfiguracao({ podeAlterar: true, soAlunosProprios: true })).toBe(MOTIVO_DA_TRAVA_NA_CONFIGURACAO);
    expect(motivoDeAlterarConfiguracao({ podeAlterar: true, soAlunosProprios: false })).toBeNull();
    // Quem não muda a pesquisa não ouve "você clica em Pedir avaliação".
    expect(ligarNaoEnvia(true)).toBe(LIGAR_NAO_ENVIA);
    expect(ligarNaoEnvia(false)).not.toMatch(/você/);
  });
});
