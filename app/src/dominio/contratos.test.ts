import type { ContratacaoResponse } from '../api/financeiroTipos';
import {
  acoesDoContrato, camposDesconhecidos, CAMPOS_DO_CONTRATO, contratacoesParaEscolher, erroDosCamposDesconhecidos, GRUPOS_DOS_CAMPOS,
  erroDoPdfEscolhido, htmlDoTextoFormatado, inserirCampo, instanteDeBrasilia, linhasDeEvidencia, modalidadeDaContratacao, notaDasFaltas,
  PADRAO_DA_TAG, podeCompletarOCadastro, rotuloDaContratacao, seloDoContrato, seloDoContratoDoAluno, TEXTO_DA_NOTA_DAS_FALTAS,
  CLAUSULA_DE_ACEITE_ELETRONICO, faixaDoMenor, podeCompletarOResponsavel, rotuloDoSignatario, TEXTO_DE_EXEMPLO_DO_MODELO,
  impedimentosDasFaltas, modeloPadraoDeContrato, quemAssinaNaFicha, textoDoPrazoParaAssinar,
  motivoDaTagDesconhecida, temTagDesconhecida, textoDoUso, TEXTO_DO_MENOR_SEM_FINANCEIRO,
} from './contratos';

const CODIGOS_OFICIAIS = [
  '#ALUNO.NOME#', '#ALUNO.CPF#', '#ALUNO.ENDERECO#', '#ALUNO.EMAIL#', '#ALUNO.TELEFONE#',
  '#RESPONSAVEL.NOME#', '#RESPONSAVEL.CPF#',
  '#CONTRATACAO.PLANO#', '#CONTRATACAO.MODALIDADE#', '#CONTRATACAO.VALOR_TOTAL#',
  '#CONTRATACAO.ENTRADA_VALOR#', '#CONTRATACAO.ENTRADA_DATA#', '#CONTRATACAO.PARCELAS#',
  '#CONTRATACAO.PARCELA_VALOR#', '#CONTRATACAO.DIA_VENCIMENTO#',
  '#CONTRATACAO.VIGENCIA_INICIO#', '#CONTRATACAO.VIGENCIA_FIM#',
  '#CONSULTORIA.NOME#', '#DATA.GERACAO#',
];

describe('catálogo de tags #TAG# do contrato', () => {
  it('os 19 códigos oficiais #CONTEXTO.CAMPO#', () => {
    expect(CAMPOS_DO_CONTRATO.map((c) => c.codigo)).toEqual(CODIGOS_OFICIAIS);
    expect(new Set(CAMPOS_DO_CONTRATO.map((c) => c.codigo)).size).toBe(19);
  });

  it('todo campo tem rótulo, segue PADRAO_DA_TAG e os grupos cobrem todos', () => {
    expect(CAMPOS_DO_CONTRATO.every((c) => c.rotulo.length > 0 && GRUPOS_DOS_CAMPOS.includes(c.grupo))).toBe(true);
    expect(CAMPOS_DO_CONTRATO.every((c) => new RegExp(`^${PADRAO_DA_TAG.source}$`).test(c.codigo))).toBe(true);
  });
});

describe('camposDesconhecidos', () => {
  it('aceita tanto #TAG# oficial quanto aliases legados {codigo} e acusa desconhecidos na ordem', () => {
    expect(camposDesconhecidos('#ALUNO.NOME# {aluno_nome} #FOO.BAR# {x} #FOO.BAR# {data}')).toEqual(['#FOO.BAR#', 'x']);
  });
  it('chave com outro conteúdo é texto, não campo', () => {
    expect(camposDesconhecidos('{ aluno } {a-b} {} {{z}')).toEqual(['z']);
  });
  it('mensagem fixa para a tela; sem desconhecido, nada', () => {
    expect(erroDosCamposDesconhecidos('#FOO.BAR# e {y}')).toBe('Campos desconhecidos: #FOO.BAR#, {y}. Use só os da lista.');
    expect(erroDosCamposDesconhecidos('#ALUNO.NOME# e {aluno_nome}')).toBeNull();
  });
});

describe('inserirCampo', () => {
  it('insere #TAG# no cursor sem duplicar chaves', () => {
    expect(inserirCampo('Olá , bem-vindo', { inicio: 4, fim: 4 }, '#ALUNO.NOME#')).toEqual({ texto: 'Olá #ALUNO.NOME#, bem-vindo', cursor: 16 });
  });
  it('mantém compatibilidade com código legado sem #', () => {
    expect(inserirCampo('Olá XXX!', { inicio: 4, fim: 7 }, 'data')).toEqual({ texto: 'Olá {data}!', cursor: 10 });
  });
  it('seleção invertida ou fora do texto é ajustada', () => {
    expect(inserirCampo('ab', { inicio: 99, fim: 99 }, 'data')).toEqual({ texto: 'ab{data}', cursor: 8 });
    expect(inserirCampo('abcd', { inicio: 3, fim: 1 }, 'data')).toEqual({ texto: 'a{data}d', cursor: 7 });
    expect(inserirCampo('', { inicio: 0, fim: 0 }, 'data')).toEqual({ texto: '{data}', cursor: 6 });
  });
});

describe('selos', () => {
  // 2026-11-30T02:59:59Z é 29/11 em Brasília (o prazo é o fim do dia de lá).
  const prazo = '2026-11-30T02:59:59Z';
  it('equipe', () => {
    expect(seloDoContrato({ situacao: 'PENDENTE', prazoAte: prazo, vencido: true })).toEqual({ texto: 'Prazo vencido', tipo: 'perigo' });
    expect(seloDoContrato({ situacao: 'PENDENTE', prazoAte: prazo, vencido: false })).toEqual({ texto: 'Pendente · até 29/11', tipo: 'atencao' });
    expect(seloDoContrato({ situacao: 'PENDENTE', prazoAte: null, vencido: false })).toEqual({ texto: 'Pendente', tipo: 'atencao' });
    expect(seloDoContrato({ situacao: 'ASSINADO', prazoAte: prazo, vencido: false })).toEqual({ texto: 'Assinado', tipo: 'sucesso' });
    expect(seloDoContrato({ situacao: 'CANCELADO', vencido: false })).toEqual({ texto: 'Cancelado', tipo: 'neutro' });
  });
  it('aluno', () => {
    expect(seloDoContratoDoAluno({ situacao: 'PENDENTE', prazoAte: prazo, vencido: true })).toEqual({ texto: 'Prazo terminou', tipo: 'perigo' });
    expect(seloDoContratoDoAluno({ situacao: 'PENDENTE', prazoAte: prazo, vencido: false })).toEqual({ texto: 'Assine até 29/11', tipo: 'atencao' });
    expect(seloDoContratoDoAluno({ situacao: 'PENDENTE', prazoAte: null, vencido: false })).toEqual({ texto: 'Para assinar', tipo: 'atencao' });
    expect(seloDoContratoDoAluno({ situacao: 'ASSINADO', vencido: false })).toEqual({ texto: 'Assinado', tipo: 'sucesso' });
  });
});

describe('acoesDoContrato', () => {
  const tudo = () => true;
  const soLer = (p: string) => p === 'CONTRATO_LER';
  const nada = () => false;
  it('assinado: só o comprovante, com CONTRATO_LER', () => {
    expect(acoesDoContrato({ situacao: 'ASSINADO' }, tudo)).toEqual([{ id: 'comprovante', rotulo: 'Baixar comprovante' }]);
    expect(acoesDoContrato({ situacao: 'ASSINADO' }, nada)).toEqual([]);
  });
  it('assinado apagado pela guarda não tem comprovante', () => {
    expect(acoesDoContrato({ situacao: 'ASSINADO', apagadoEm: '2026-12-01T06:40:00Z' }, tudo)).toEqual([]);
  });
  it('pendente com prazo: prorrogar e cancelar (perigo), só com CONTRATO_ALTERAR', () => {
    expect(acoesDoContrato({ situacao: 'PENDENTE', prazoAte: '2026-12-01T02:59:59Z' }, tudo)).toEqual([
      { id: 'prorrogar', rotulo: 'Prorrogar prazo' }, { id: 'cancelar', rotulo: 'Cancelar contrato', perigo: true },
    ]);
    expect(acoesDoContrato({ situacao: 'PENDENTE', prazoAte: '2026-12-01T02:59:59Z' }, soLer)).toEqual([]);
  });
  it('pendente sem prazo não prorroga', () => {
    expect(acoesDoContrato({ situacao: 'PENDENTE', prazoAte: null }, tudo).map((a) => a.id)).toEqual(['cancelar']);
  });
  it('cancelado não tem ação', () => {
    expect(acoesDoContrato({ situacao: 'CANCELADO' }, tudo)).toEqual([]);
  });
});

describe('faltas da prévia', () => {
  const faltas = [{ campo: 'plano', mensagem: 'x' }];
  it('a nota só com falta do Financeiro e sem FINANCEIRO_LER', () => {
    expect(notaDasFaltas(faltas, false)).toBe(TEXTO_DA_NOTA_DAS_FALTAS);
    expect(notaDasFaltas(faltas, true)).toBeNull();
    expect(notaDasFaltas([{ campo: 'aluno_cpf', mensagem: 'x' }], false)).toBeNull();
    expect(notaDasFaltas([], false)).toBeNull();
  });
  it('completar o cadastro: falta de CPF ou endereço e ALUNO_SENSIVEL_ALTERAR', () => {
    const pode = (p: string) => p === 'ALUNO_SENSIVEL_ALTERAR';
    expect(podeCompletarOCadastro([{ campo: 'aluno_endereco', mensagem: 'x' }], pode)).toBe(true);
    expect(podeCompletarOCadastro([{ campo: 'aluno_cpf', mensagem: 'x' }], () => false)).toBe(false);
    expect(podeCompletarOCadastro(faltas, pode)).toBe(false);
  });
});

describe('contratação', () => {
  const c = (parcial: Partial<ContratacaoResponse>) => ({
    id: 'c', alunoId: 'a', planoComercialId: 'p', planoNome: 'Plano Mensal', periodicidade: 'MENSAL', valorCentavos: 30000, motivoValor: null,
    inicio: '2026-10-05', diaVencimento: 5, situacao: 'ATIVA', encerradaEm: null, criadoEm: '', versao: 1, minimoAte: null, ...parcial,
  }) as ContratacaoResponse;

  it('rótulo com plano, periodicidade, valor e início; pausada avisa', () => {
    expect(rotuloDaContratacao(c({}))).toBe('Plano Mensal · Mensal · R$\u00a0300,00 · desde 05/10/2026');
    expect(rotuloDaContratacao(c({ situacao: 'PAUSADA' }))).toBe('Plano Mensal · Mensal · R$\u00a0300,00 · desde 05/10/2026 · pausada');
    expect(rotuloDaContratacao(c({ planoNome: null }))).toContain('Plano · ');
  });

  it('só ATIVA e PAUSADA; o padrão é a única ATIVA', () => {
    const lista = [c({ id: 'enc', situacao: 'ENCERRADA' }), c({ id: 'pau', situacao: 'PAUSADA' }), c({ id: 'ati' })];
    expect(contratacoesParaEscolher(lista)).toMatchObject({ padraoId: 'ati' });
    expect(contratacoesParaEscolher(lista).opcoes.map((x) => x.id)).toEqual(['ati', 'pau']);
  });
  it('duas ATIVAS, só PAUSADA ou lista ausente: sem padrão', () => {
    expect(contratacoesParaEscolher([c({ id: 'a1' }), c({ id: 'a2' })]).padraoId).toBeNull();
    expect(contratacoesParaEscolher([c({ id: 'p', situacao: 'PAUSADA' })])).toMatchObject({ padraoId: null });
    expect(contratacoesParaEscolher(null)).toEqual({ opcoes: [], padraoId: null });
  });
  it('modalidade sugerida por tipo de contratação', () => {
    expect(modalidadeDaContratacao(c({ periodicidade: 'MENSAL' }))).toBe('RECORRENTE');
    expect(modalidadeDaContratacao(c({ periodicidade: 'PARCELA_UNICA' }))).toBe('AVISTA');
    expect(modalidadeDaContratacao(c({ contrato: { modo: 'PARCELADO_FIXO' } as ContratacaoResponse['contrato'] }))).toBe('PARCELADO_FIXO');
    expect(modalidadeDaContratacao(c({ contrato: { modo: 'SALDO_ABERTO' } as ContratacaoResponse['contrato'] }))).toBe('SALDO_ABERTO');
  });
});

describe('evidências', () => {
  it('instante de Brasília com segundos', () => {
    expect(instanteDeBrasilia('2026-11-26T17:03:09.123456Z')).toBe('26/11/2026 às 14:03:09');
    expect(instanteDeBrasilia('2026-11-27T01:00:00Z')).toBe('26/11/2026 às 22:00:00');
    expect(instanteDeBrasilia('lixo')).toBe('');
    expect(instanteDeBrasilia(null)).toBe('');
  });

  const hash = 'a'.repeat(64);
  const base = { nome: 'Maria Aluna', assinadoEm: '2026-11-26T17:03:09Z', sha256: hash };

  it('versão do aluno: sem IP, aparelho e quem gerou', () => {
    expect(linhasDeEvidencia(base)).toEqual([
      { rotulo: 'Assinado por', valor: 'Maria Aluna' },
      { rotulo: 'Data e hora', valor: '26/11/2026 às 14:03:09 (horário de Brasília)' },
      { rotulo: 'Código de verificação (SHA-256)', valor: hash },
    ]);
  });
  it('versão da equipe: IP, aparelho e quem gerou; vazio diz "Não registrado"', () => {
    const l = linhasDeEvidencia({ ...base, ip: '203.0.113.7', agente: '', geradoPorNome: 'Treinador' });
    expect(l.map((x) => x.rotulo)).toEqual(['Assinado por', 'Data e hora', 'IP', 'Aparelho', 'Gerado por', 'Código de verificação (SHA-256)']);
    expect(l.find((x) => x.rotulo === 'IP')?.valor).toBe('203.0.113.7');
    expect(l.find((x) => x.rotulo === 'Aparelho')?.valor).toBe('Não registrado');
  });
  it('ausente (nulo) some; o código de verificação sai inteiro, sem ser recalculado', () => {
    const l = linhasDeEvidencia({ ...base, ip: null, agente: undefined, geradoPorNome: null });
    expect(l.map((x) => x.rotulo)).toEqual(['Assinado por', 'Data e hora', 'Código de verificação (SHA-256)']);
    expect(l[2].valor).toBe(hash);
  });
});

describe('htmlDoTextoFormatado', () => {
  it('negrito, sublinhado, linhas e parágrafos', () => {
    expect(htmlDoTextoFormatado('**Cláusula 1**\nTexto __importante__ aqui\n\nSegundo')).toBe(
      '<p><strong>Cláusula 1</strong><br>Texto <u>importante</u> aqui</p><p>Segundo</p>',
    );
  });
  it('tudo escapado: texto não vira marcação', () => {
    const html = htmlDoTextoFormatado('**<img src=x onerror=alert(1)>** & "a"');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('&amp;');
    expect(html).toContain('&quot;a&quot;');
  });
  it('preserva HTML rico sanitizado e remove scripts/tags inseguras', () => {
    const html = htmlDoTextoFormatado('<h1>Título</h1><p><strong>Cláusula 1</strong></p><script>alert(1)</script><img src=x onerror=alert(1)>');
    expect(html).toBe('<h1>Título</h1><p><strong>Cláusula 1</strong></p>');
  });
  it('vazio ou nulo, nada', () => {
    expect(htmlDoTextoFormatado('')).toBe('');
    expect(htmlDoTextoFormatado(null)).toBe('');
  });
});

describe('erroDoPdfEscolhido', () => {
  const pdf = new TextEncoder().encode('%PDF-1.4');
  it('aceita PDF pelo tipo ou pela extensão, até 900 KB inclusive', () => {
    expect(erroDoPdfEscolhido({ nome: 'contrato.pdf', tipo: 'application/pdf', tamanho: 921_600, inicio: pdf })).toBeNull();
    expect(erroDoPdfEscolhido({ nome: 'CONTRATO.PDF', tipo: 'application/octet-stream', tamanho: 10 })).toBeNull();
    expect(erroDoPdfEscolhido({ nome: 'sem-extensao', tipo: 'application/pdf' })).toBeNull();
  });
  it('recusa outro tipo, PDF falso e vazio', () => {
    expect(erroDoPdfEscolhido({ nome: 'contrato.docx', tipo: 'application/msword', tamanho: 10 })).toBe('Envie um arquivo PDF.');
    expect(erroDoPdfEscolhido({ nome: 'falso.pdf', tipo: 'application/pdf', tamanho: 10, inicio: new TextEncoder().encode('<html') })).toBe('Envie um arquivo PDF.');
    expect(erroDoPdfEscolhido({ nome: 'vazio.pdf', tipo: 'application/pdf', tamanho: 0, inicio: new Uint8Array() })).toBe('Envie um arquivo PDF.');
  });
  it('recusa acima de 921.600 bytes', () => {
    expect(erroDoPdfEscolhido({ nome: 'grande.pdf', tipo: 'application/pdf', tamanho: 921_601, inicio: pdf })).toBe('O PDF passa de 900 KB.');
  });
});

describe('passo 4: responsável', () => {
  const tudo = () => true;
  it('"Gerar novo link do responsável" só no RESPONSAVEL pendente, com CONTRATO_ALTERAR, antes do cancelar', () => {
    expect(acoesDoContrato({ situacao: 'PENDENTE', signatario: 'RESPONSAVEL' }, tudo).map((a) => a.id)).toEqual(['novoLink', 'cancelar']);
    expect(acoesDoContrato({ situacao: 'PENDENTE', signatario: 'ALUNO' }, tudo).map((a) => a.id)).toEqual(['cancelar']);
    expect(acoesDoContrato({ situacao: 'ASSINADO', signatario: 'RESPONSAVEL' }, tudo).map((a) => a.id)).toEqual(['comprovante']);
    expect(acoesDoContrato({ situacao: 'PENDENTE', signatario: 'RESPONSAVEL' }, (p) => p === 'CONTRATO_LER')).toEqual([]);
  });

  it('rótulo do signatário', () => {
    expect(rotuloDoSignatario('ALUNO')).toBe('Assina: aluno');
    expect(rotuloDoSignatario('RESPONSAVEL')).toBe('Assina: responsável');
  });

  it('faixa do menor na data de Brasília, aniversário no próprio dia já conta', () => {
    expect(faixaDoMenor('2010-11-26', '2026-11-26')).toBe('DE_16_A_17');
    expect(faixaDoMenor('2010-11-27', '2026-11-26')).toBe('MENOR_DE_16');
    expect(faixaDoMenor('2008-11-26', '2026-11-26')).toBeNull();
    expect(faixaDoMenor('2008-11-27', '2026-11-26')).toBe('DE_16_A_17');
    expect(faixaDoMenor(null, '2026-11-26')).toBeNull();
    expect(faixaDoMenor('26/11/2010', '2026-11-26')).toBeNull();
    expect(faixaDoMenor('2030-01-01', '2026-11-26')).toBeNull();
  });

  it('completar o responsável: FINANCEIRO_ALTERAR, e o CPF também com ALUNO_SENSIVEL_LER', () => {
    const cpf = [{ campo: 'responsavel_cpf', mensagem: 'Falta o CPF do responsável.' }];
    expect(podeCompletarOResponsavel(cpf, tudo)).toBe(true);
    expect(podeCompletarOResponsavel(cpf, (p) => p === 'FINANCEIRO_ALTERAR')).toBe(false);
    expect(podeCompletarOResponsavel([{ campo: 'responsavel_nome', mensagem: 'x' }], (p) => p === 'FINANCEIRO_ALTERAR')).toBe(true);
    expect(podeCompletarOResponsavel([{ campo: 'aluno_cpf', mensagem: 'x' }], tudo)).toBe(false);
  });

  it('a declaração de responsável legal entra nas evidências depois do nome', () => {
    const linhas = linhasDeEvidencia({ nome: 'Maria Souza', assinadoEm: '2026-11-26T17:03:09Z', sha256: 'abc', responsavelLegal: true });
    expect(linhas.map((l) => l.rotulo)).toEqual(['Assinado por', 'Declaração', 'Data e hora', 'Código de verificação (SHA-256)']);
    expect(linhas[1].valor).toBe('Declarou ser o responsável legal do aluno.');
  });
});

describe('texto de exemplo do modelo (D27)', () => {
  it('leva a cláusula de aceite eletrônico inteira', () => {
    expect(TEXTO_DE_EXEMPLO_DO_MODELO).toContain(CLAUSULA_DE_ACEITE_ELETRONICO);
    expect(CLAUSULA_DE_ACEITE_ELETRONICO).toContain('art. 10, § 2º, da Medida Provisória nº 2.200-2/2001 e da Lei nº 14.063/2020.');
  });

  it('só usa campos da lista fechada, e só os que todo aluno tem (campo sem valor impede gerar)', () => {
    expect(camposDesconhecidos(TEXTO_DE_EXEMPLO_DO_MODELO)).toEqual([]);
    const usados = [...TEXTO_DE_EXEMPLO_DO_MODELO.matchAll(PADRAO_DA_TAG)].map((m) => `#${m[1]}#`);
    expect([...new Set(usados)].sort()).toEqual(['#ALUNO.NOME#', '#CONSULTORIA.NOME#', '#DATA.GERACAO#']);
    expect(TEXTO_DE_EXEMPLO_DO_MODELO.length).toBeLessThanOrEqual(50_000);
  });
});

describe('modelo com tag desconhecida, uso e o menor sem o Financeiro (15/12)', () => {
  it('tag desconhecida: só quando a lista tem algo; o motivo cita as tags', () => {
    expect(temTagDesconhecida({})).toBe(false);
    expect(temTagDesconhecida({ tagsDesconhecidas: [] })).toBe(false);
    expect(temTagDesconhecida({ tagsDesconhecidas: ['#CONTRATO.MULTA#'] })).toBe(true);
    expect(motivoDaTagDesconhecida(['#CONTRATO.MULTA#'])).toBe('Este modelo tem uma tag desconhecida: #CONTRATO.MULTA#. Corrija o modelo para gerar o contrato.');
    expect(motivoDaTagDesconhecida(['#A.B#', '{x}'])).toBe('Este modelo tem tags desconhecidas: #A.B#, {x}. Corrija o modelo para gerar o contrato.');
  });

  it('uso do modelo: singular, plural, zero e sem dado', () => {
    expect(textoDoUso(undefined)).toBeNull();
    expect(textoDoUso(null)).toBeNull();
    expect(textoDoUso(0)).toBe('Ainda não usado');
    expect(textoDoUso(1)).toBe('Usado em 1 contrato');
    expect(textoDoUso(12)).toBe('Usado em 12 contratos');
  });

  it('o texto do menor sem o Financeiro é o do Gustavo', () => {
    expect(TEXTO_DO_MENOR_SEM_FINANCEIRO).toBe('Para aluno menor, o contrato usa dados do responsável no Financeiro. Peça a alguém com esse acesso.');
  });
});

describe('estado vazio da ficha (22/12)', () => {
  const HOJE = '2026-12-22';
  const quem = (dataNascimento: string | null, comResponsavel = true) => quemAssinaNaFicha({ nome: 'Ananda Exemplo', dataNascimento, comResponsavel }, HOJE);

  it('só o que vale para este aluno, com a virada no dia do aniversário', () => {
    expect(quem('2008-12-22')).toEqual({ quem: 'ALUNO', texto: 'Ananda assina pelo app, na aba Contratos.' });
    expect(quem('2008-12-23')).toEqual({ quem: 'PAR', texto: 'O aluno e o responsável assinam, cada um o seu.' });
    expect(quem('2010-12-22').quem).toBe('PAR');
    expect(quem('2010-12-23')).toEqual({ quem: 'RESPONSAVEL', texto: 'O responsável assina por um link, sem conta no app.' });
    expect(quem(null)).toEqual({ quem: 'SEM_DATA', texto: 'Falta a data de nascimento para saber quem assina' });
  });
  it('sem o Financeiro só o aluno assina: a data não importa e não é cobrada', () => {
    expect(quem(null, false).quem).toBe('ALUNO');
    expect(quem('2015-01-01', false).quem).toBe('ALUNO');
  });
  it('prazo: o valor da consultoria, no singular e sem prazo', () => {
    expect(textoDoPrazoParaAssinar(7)).toBe('Prazo para assinar: 7 dias');
    expect(textoDoPrazoParaAssinar(1)).toBe('Prazo para assinar: 1 dia');
    expect(textoDoPrazoParaAssinar(null)).toBe('Sem prazo: fica só como pendência.');
  });
  it('modelo padrão: a modalidade da contratação, depois o mais usado, depois o nome; nunca o que não gera', () => {
    const m = (nome: string, p: object = {}) => ({ nome, arquivadoEm: null, ...p });
    expect(modeloPadraoDeContrato([], null)).toBeNull();
    expect(modeloPadraoDeContrato([m('B'), m('A')], null)?.nome).toBe('A');
    expect(modeloPadraoDeContrato([m('A', { usadoEm: 1 }), m('B', { usadoEm: 3 })], null)?.nome).toBe('B');
    expect(modeloPadraoDeContrato([m('A', { usadoEm: 9 }), m('B', { modalidadeSugerida: 'AVISTA' })], 'AVISTA')?.nome).toBe('B');
    expect(modeloPadraoDeContrato([m('A', { usadoEm: 9 })], 'AVISTA')?.nome).toBe('A');
    expect(modeloPadraoDeContrato([m('A', { arquivadoEm: '2026-12-01T00:00:00Z' }), m('B', { tagsDesconhecidas: ['#X.Y#'] })], null)).toBeNull();
  });
  it('impedimentos: uma linha por lugar de resolver', () => {
    const f = (campo: string, mensagem: string) => ({ campo, mensagem });
    expect(impedimentosDasFaltas([], true)).toEqual([]);
    expect(impedimentosDasFaltas([f('#ALUNO.CPF#', 'Falta o CPF do aluno.'), f('#ALUNO.ENDERECO#', 'Falta o endereço do aluno.'), f('responsavel_cpf', 'Falta o CPF do responsável.')], true)).toEqual([
      { onde: 'CADASTRO', texto: 'Falta o CPF do aluno. Falta o endereço do aluno' },
      { onde: 'RESPONSAVEL', texto: 'Falta o CPF do responsável' },
    ]);
    const daContratacao = [f('plano', 'Falta o plano: escolha uma contratação.'), f('parcelas', 'Faltam as parcelas.'), f('valor_total', 'Falta o valor total.')];
    expect(impedimentosDasFaltas(daContratacao.slice(0, 1), true)).toEqual([{ onde: 'CONTRATACAO', texto: 'Falta o plano: escolha uma contratação' }]);
    expect(impedimentosDasFaltas(daContratacao, true)).toEqual([{ onde: 'CONTRATACAO', texto: 'Faltam os dados da contratação do aluno' }]);
    // Sem FINANCEIRO_LER a prévia acusa a falta mesmo com o dado: a frase é a do perfil.
    expect(impedimentosDasFaltas(daContratacao, false).map((i) => i.onde)).toEqual(['PERFIL']);
  });
});
