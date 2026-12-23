import { ErroApi } from '@plataforma/web';

import type { ConfirmacaoResultado, DuvidaImportacao, GrupoImportavel, SessaoDetalhe } from '../servicos/importacaoAssistida';
import {
  situacaoPendente,
  ehDuvidaDeSituacao,
  alunosDaSituacao,
  resumoDaSituacao,
  campoDoErroDoTexto,
  contagensDaSessaoEmAberto,
  duvidasVisiveis,
  etapaAtual,
  faltaDoAluno,
  resumoDaBarraDeGravacao,
  resumoDaLeitura,
  chipsDoArquivo,
  resumoDosArquivosEmChips,
  textoDosChips,
  seloDoAluno,
  situacaoDasEtapas,
  prazoDaSessao,
  seloDaSessao,
  focoAoEntrar,
  gerarChaveIdempotencia,
  grupoResumido,
  idsComErro,
  idsParaGravar,
  idsSelecionaveisProntos,
  lidoSemIa,
  linhasDoGrupo,
  motivoDoErroDoArquivo,
  motivoDoErroDoGrupo,
  motivoParaNaoConfirmar,
  opcoesDoDestino,
  pedidoDoDestino,
  recarregarDepoisDoErro,
  resumoDaCoberturaDoArquivo,
  resumoDoModoProcessamento,
  duvidasComSugestaoSegura,
  textoDaLeitura,
  resumoDoResultado,
  rotuloDaDuvida,
  seloDoGrupo,
  sessaoPodeCancelar,
  sessaoRetomavel,
  textoDoErroDaImportacao,
  textoDoEstadoDaSessao,
  tituloDoGrupoResumido,
  trechoDaDuvida,
  valorDoDestino,
  atalhosDoAlunoGravado,
  AVISO_DA_LEITURA_POR_IMAGEM,
  AVISO_LEITURA_NAO_TERMINOU,
  cadastroDoGrupo,
  FORMATOS_DA_IMPORTACAO,
  LIMITES_DA_IMPORTACAO,
  errosDoCadastro,
  FALHAS_ATE_AVISAR,
  escolhaDoTermo,
  gravadoNoDestino,
  grupoMuscularInferido,
  termosNaOrdemDaTabela,
  melhorSugestao,
  rotuloDoAceitarSeguras,
  termosDeVariosArquivos,
  motivosAntesDeEnviar,
  moverNoLote,
  nomeEmJpg,
  precisaConverter,
  MENSAGEM_IMAGEM_NAO_CONVERTIDA,
  MENSAGEM_LOTE_CHEIO,
  mudancasDoCadastro,
  resumoDaGravacao,
  rotuloDoLer,
  filtrarDicionario,
  rotuloDoTipoDoApelido,
  sessaoAceitaArquivos,
  sessaoPodeLer,
  tetoDaEsperaMs,
  textoDoEnvio,
  textoDoModoDoArquivo,
} from './importacaoAssistida';

const ERROS = {
  LIMITE_DE_ARQUIVOS: 'Esta importação já tem arquivos demais. Leia estes e comece outra para o resto.',
  LIMITE_DE_VOLUME: 'Esta importação já passou do volume máximo. Leia estes e comece outra para o resto.',
};

const TUDO = ['ALUNO_SENSIVEL_LER', 'ALUNO_SENSIVEL_ALTERAR', 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR', 'PASTA_ALTERAR', 'MODELO_ALTERAR'];
const com = (lista: string[]) => (p: string) => lista.includes(p);

const grupo = (extra: Partial<GrupoImportavel> = {}): GrupoImportavel => ({
  id: 'g1', identificadorOrigem: 'g1', nomeDetectado: 'Aluna Fictícia', destino: 'CRIAR_ALUNO', arquivosOrigem: ['a.txt'],
  cadastro: { nome: 'Aluna Fictícia', email: 'aluna@exemplo.test' }, pesos: [], treino: null, dieta: null, pendenciasIds: [],
  estado: 'PRONTO', ...extra,
});

test('estado e dúvida em português; código desconhecido não quebra', () => {
  expect(textoDoEstadoDaSessao('RECEBENDO')).toBe('Recebendo arquivos');
  expect(textoDoEstadoDaSessao('OUTRO')).toBe('OUTRO');
  expect(rotuloDaDuvida('ALIMENTO_NAO_RECONHECIDO')).toBe('Alimento não reconhecido');
  expect(rotuloDaDuvida('NOVO_TIPO')).toBe('Termo ambíguo');
});

test('selo do grupo: âmbar só para dúvida, vermelho para erro, neutro para ignorado', () => {
  expect(seloDoGrupo('PRONTO').tipo).toBe('sucesso');
  expect(seloDoGrupo('IMPORTADO')).toEqual({ texto: 'Importado', tipo: 'sucesso' });
  expect(seloDoGrupo('IGNORADO')).toEqual({ texto: 'Ignorado', tipo: 'neutro' });
  expect(seloDoGrupo('COM_DUVIDAS')).toEqual({ texto: 'Com dúvidas', tipo: 'atencao' });
  expect(seloDoGrupo('ERRO').tipo).toBe('perigo');
});

test('importado e ignorado viram linha resumida; erro continua editável; o esqueleto ganha título pelo destino', () => {
  expect(grupoResumido({ estado: 'PRONTO' })).toBe(false);
  expect(grupoResumido({ estado: 'IMPORTADO' })).toBe(true);
  expect(grupoResumido({ estado: 'ERRO' })).toBe(false);
  expect(tituloDoGrupoResumido({ estado: 'IMPORTADO', destino: 'CRIAR_ALUNO', nomeDetectado: 'Importado' })).toBe('Aluno novo criado');
  expect(tituloDoGrupoResumido({ estado: 'IMPORTADO', destino: 'VINCULAR_EXISTENTE', nomeDetectado: 'Importado' })).toBe('Gravado num aluno já cadastrado');
  expect(tituloDoGrupoResumido({ estado: 'IMPORTADO', destino: 'MODELO_BIBLIOTECA', nomeDetectado: 'Importado' })).toBe('Salvo como modelo');
  expect(tituloDoGrupoResumido({ estado: 'IGNORADO', destino: 'CRIAR_ALUNO', nomeDetectado: 'Importado' })).toBe('Não gravado');
});

test('motivo do erro do grupo é legível; código desconhecido tem texto padrão', () => {
  expect(motivoDoErroDoGrupo('ALUNO_JA_EXISTE')).toBe('Já existe um aluno com este e-mail.');
  expect(motivoDoErroDoGrupo('SEM_PERMISSAO')).toMatch(/perfil/);
  expect(motivoDoErroDoGrupo('OUTRO_CODIGO')).toBe('Não foi possível gravar este aluno.');
  expect(motivoDoErroDoGrupo(null)).toBe('Não foi possível gravar este aluno.');
});

test('erros da API em português: código, 403 do confirmar, 429 e 503', () => {
  const erro = (status: number, codigo: string | null, msg = 'mensagem da API') => new ErroApi(status, codigo, msg);
  expect(textoDoErroDaImportacao(erro(400, 'FORMATO_NAO_SUPORTADO'))).toBe('Formato não aceito. Envie PDF, DOCX, XLSX ou CSV.');
  expect(textoDoErroDaImportacao(erro(409, 'LIMITE_DE_SESSOES'))).toMatch(/importações demais/);
  expect(textoDoErroDaImportacao(erro(403, 'PERMISSAO_NEGADA'), 'confirmar')).toMatch(/Nada foi gravado/);
  expect(textoDoErroDaImportacao(erro(403, 'PERMISSAO_NEGADA'))).toBe('Seu perfil não permite esta ação.');
  expect(textoDoErroDaImportacao(erro(429, 'LOGIN_LIMITADO', 'Muitas tentativas de acesso.'))).toMatch(/^Muitas ações na importação/);
  expect(textoDoErroDaImportacao(erro(503, 'MIGRACAO_INDISPONIVEL'))).toBe('A importação assistida está desligada no momento.');
  expect(textoDoErroDaImportacao(erro(400, 'CODIGO_NOVO', 'Texto da API.'))).toBe('Texto da API.');
  expect(recarregarDepoisDoErro(erro(409, 'CONFLITO_EDICAO'))).toBe(true);
  expect(recarregarDepoisDoErro(erro(409, 'ALUNO_INATIVO'))).toBe(false);
  expect(campoDoErroDoTexto(erro(400, 'TITULO_GRANDE_DEMAIS'))).toBe('titulo');
  expect(campoDoErroDoTexto(erro(400, 'TEXTO_VAZIO'))).toBe('conteudo');
  expect(campoDoErroDoTexto(erro(409, 'LIMITE_DE_VOLUME'))).toBeNull();
});

test('sem a permissão de ler, peso, treino e dieta aparecem como "—", nunca zero', () => {
  const g = grupo({ pesos: [{ data: '2026-10-01', kg: 70 }], treino: { sessoes: [{}, {}] }, dieta: { refeicoes: [{}] } });
  const valor = (lista: string[], rotulo: string) => linhasDoGrupo(g, com(lista)).find((l) => l.rotulo === rotulo)?.valor;
  expect(valor(TUDO, 'Peso')).toBe('1 pesagem');
  expect(valor(TUDO, 'Treino')).toBe('2 divisões');
  expect(valor(TUDO, 'Dieta')).toBe('1 refeição');
  expect(valor([], 'Peso')).toBe('—');
  expect(valor([], 'Treino')).toBe('—');
  expect(valor(TUDO, 'WhatsApp')).toBeUndefined();
  // Com a permissão, o que não veio é "nenhum" (a API mandaria); sem ela, "—" (pode existir e a tela não vê).
  expect(linhasDoGrupo(grupo(), com(TUDO)).map((l) => l.valor)).toEqual(['nenhum', 'nenhum', 'nenhum']);
  expect(linhasDoGrupo(grupo(), com([])).map((l) => l.valor)).toEqual(['—', '—', '—']);
});

test('dieta resume suplementos e medicação só em contagem; medicação só com ERGOGENICO_LER; zero não aparece', () => {
  const g = grupo({ dieta: { refeicoes: [{}], suplementacao: [{ nome: 'Segredo', dose: '5 g' }, {}], ergogenicos: [{ nome: 'Reservado' }] } });
  expect(linhasDoGrupo(g, com(TUDO)).find((l) => l.rotulo === 'Dieta')?.valor).toBe('1 refeição · 2 suplementos');
  const valor = linhasDoGrupo(g, com([...TUDO, 'ERGOGENICO_LER'])).find((l) => l.rotulo === 'Dieta')?.valor;
  expect(valor).toBe('1 refeição · 2 suplementos · 1 item de medicação e ergogênicos');
  expect(valor).not.toMatch(/Segredo|Reservado|5 g/);
  const vazio = grupo({ dieta: { refeicoes: [{}], suplementacao: [], ergogenicos: [] } });
  expect(linhasDoGrupo(vazio, com([...TUDO, 'ERGOGENICO_LER'])).find((l) => l.rotulo === 'Dieta')?.valor).toBe('1 refeição');
});

test('candidatos e "Criar aluno novo" numa escolha só; sem permissão, a opção fica desabilitada com o motivo', () => {
  const g = grupo({ treino: { sessoes: [{}] }, candidatos: [{ alunoId: 'a1', nome: 'Aluna Cadastrada', motivo: 'NOME' }] });
  const opcoes = opcoesDoDestino(g, com(TUDO));
  expect(opcoes.map((o) => o.rotulo)).toEqual(['É o aluno Aluna Cadastrada (já cadastrado)', 'Criar aluno novo', 'Salvar como modelo', 'Ignorar']);
  // Cada cartão explica o que faz; o candidato diz o porquê da semelhança e quem é (o link da ficha).
  expect(opcoes[0]).toMatchObject({ alunoId: 'a1', descricao: 'Parecido pelo mesmo nome' });
  expect(opcoes.every((o) => o.descricao.length > 0)).toBe(true);
  expect(opcoes.every((o) => !o.desabilitada)).toBe(true);
  const porEmail = opcoesDoDestino(grupo({ candidatos: [{ alunoId: 'a2', nome: 'Outra', motivo: 'EMAIL' }] }), com(TUDO));
  expect(porEmail[0].descricao).toMatch(/mesmo e-mail/);

  const restritas = opcoesDoDestino(g, com([]));
  expect(restritas.find((o) => o.valor === 'NOVO')).toMatchObject({ desabilitada: true, motivo: 'Seu perfil não permite gravar treino e pasta.' });
  expect(restritas.find((o) => o.valor === 'MODELO_BIBLIOTECA')?.desabilitada).toBe(true);
  expect(restritas.find((o) => o.valor === 'IGNORAR')?.desabilitada).toBeUndefined();
});

test('"O que vai ser gravado" em cada destino, pela mesma regra da barra da gravação; o vazio não aparece', () => {
  const soTreino = grupo({ treino: { sessoes: [{}, {}, {}, {}] }, candidatos: [{ alunoId: 'a1', nome: 'Aluna', motivo: 'NOME' }] });
  const tudo = grupo({ id: 'g2', treino: { sessoes: [{}, {}] }, dieta: { refeicoes: [{}] }, pesos: [{ data: '2026-12-01', kg: 70 }, { data: '2026-12-08', kg: 69 }, { data: '', kg: 68 }] });
  const pode = com(TUDO);
  const gravado = (g: GrupoImportavel) => Object.fromEntries(opcoesDoDestino(g, pode).map((o) => [o.valor, o.gravado]));
  expect(gravado(soTreino)).toEqual({
    'aluno:a1': 'A ficha dele recebe: treino (4 divisões)',
    NOVO: 'Aluno novo com: treino (4 divisões)',
    MODELO_BIBLIOTECA: 'Vai para o Planejamento: 1 semana de treino',
    IGNORAR: 'Nada será gravado deste aluno.',
  });
  expect(gravado(tudo)).toMatchObject({
    // O peso sem data não é gravado: 2 pesagens, não 3.
    NOVO: 'Aluno novo com: treino (2 divisões), dieta e peso (2 pesagens)',
    MODELO_BIBLIOTECA: 'Vai para o Planejamento: 1 semana de treino e 1 modelo de dieta',
  });
  expect(gravadoNoDestino(grupo(), 'NOVO', pode)).toBe('Aluno novo, só com o cadastro.');
  // A barra da gravação conta pela mesma regra: 2 treinos, 1 dieta.
  expect(resumoDaBarraDeGravacao([soTreino, tudo], new Set(['g1', 'g2']), pode)).toBe('2 alunos selecionados · 2 treinos · 1 dieta');
});

test('com candidato e destino "criar", nada vem marcado até o treinador responder', () => {
  const g = grupo({ candidatos: [{ alunoId: 'a1', nome: 'Aluna Cadastrada', motivo: 'NOME' }] });
  expect(valorDoDestino(g, new Set())).toBeNull();
  expect(valorDoDestino(g, new Set(['g1']))).toBe('NOVO');
  expect(valorDoDestino(grupo(), new Set())).toBe('NOVO');
  expect(valorDoDestino(grupo({ destino: 'VINCULAR_EXISTENTE', alunoExistenteId: 'a1' }), new Set())).toBe('aluno:a1');
  expect(motivoParaNaoConfirmar([g], com(TUDO))).toBe('Escolha o destino de Aluna Fictícia.');
  expect(motivoParaNaoConfirmar([g], com(TUDO), new Set(['g1']))).toBeNull();
});

test('pedido do destino: candidato vincula com o id; o resto só troca o destino', () => {
  expect(pedidoDoDestino('aluno:a1')).toEqual({ destino: 'VINCULAR_EXISTENTE', alunoExistenteId: 'a1' });
  expect(pedidoDoDestino('NOVO')).toEqual({ destino: 'CRIAR_ALUNO' });
  expect(pedidoDoDestino('IGNORAR')).toEqual({ destino: 'IGNORAR' });
});

test('gravar manda os pendentes; tentar de novo, só os com erro; nunca os importados nem os ignorados', () => {
  const grupos = [
    grupo({ id: 'a' }),
    grupo({ id: 'b', destino: 'IGNORAR' }),
    grupo({ id: 'c', estado: 'ERRO', erroCodigo: 'ERRO_AO_GRAVAR' }),
    grupo({ id: 'd', estado: 'IMPORTADO' }),
  ];
  expect(idsParaGravar(grupos)).toEqual(['a']);
  expect(idsComErro(grupos)).toEqual(['c']);
});

test('confirmar precisa de um grupo pendente e da permissão do que ele traz', () => {
  expect(motivoParaNaoConfirmar([], com(TUDO))).toBe('Escolha o destino de pelo menos um aluno.');
  expect(motivoParaNaoConfirmar([grupo({ destino: 'IGNORAR' })], com(TUDO))).not.toBeNull();
  expect(motivoParaNaoConfirmar([grupo({ destino: 'IGNORAR' }), grupo({ id: 'g2' })], com(TUDO))).toBeNull();
  expect(motivoParaNaoConfirmar([grupo({ pesos: [{ data: '2026-10-01', kg: 70 }] })], com([]))).toBe(
    'Seu perfil não permite gravar dados sensíveis (peso, objetivo, observações). Escolha outro destino para Aluna Fictícia.');
  expect(motivoParaNaoConfirmar([grupo({ destino: 'MODELO_BIBLIOTECA', treino: { sessoes: [] } })], com([]))).toMatch(/modelos/);
});

test('resumo do resultado: só as contagens que aconteceram, peso ignorado explicado e alerta pela situação', () => {
  const base: ConfirmacaoResultado = {
    id: 's1', situacao: 'CONCLUIDA', gruposImportados: 2, alunosCriados: 1, alunosVinculados: 1, treinosCriados: 1,
    dietasCriadas: 0, modelosCriados: 0, gruposComErro: 0, pesosGravados: 3, pesosIgnorados: 1,
  };
  const ok = resumoDoResultado(base);
  expect(ok.titulo).toBe('Importação concluída');
  expect(ok.alerta).toBeNull();
  expect(ok.linhas).toContain('3 pesos gravados');
  expect(ok.linhas).toContain('1 peso não gravado: sem data legível, fora da faixa ou já registrado nessa data');
  expect(ok.linhas.some((l) => l.includes('dieta'))).toBe(false);

  expect(resumoDoResultado({ ...base, situacao: 'CONCLUIDA_COM_ERROS', gruposComErro: 1 }).alerta?.tom).toBe('atencao');
  const falhou = resumoDoResultado({ ...base, situacao: 'FALHOU', gruposImportados: 0, gruposComErro: 2 });
  expect(falhou.alerta?.tom).toBe('perigo');
  expect(falhou.descricao).toBeNull();
});

test('novos erros, estados, retomada e cancelamento da importação assistida', () => {
  const erro = (status: number, codigo: string) => new ErroApi(status, codigo, 'msg');
  expect(textoDoEstadoDaSessao('RASCUNHO')).toBe('Rascunho');
  expect(textoDoEstadoDaSessao('CANCELADA')).toBe('Cancelada');
  expect(textoDoEstadoDaSessao('EXPIRADA')).toBe('Expirada');
  expect(textoDoErroDaImportacao(erro(400, 'SELECAO_VAZIA'))).toMatch(/Selecione pelo menos um/);
  expect(textoDoErroDaImportacao(erro(409, 'PREVIA_DESATUALIZADA'))).toMatch(/prévia mudou/i);
  expect(textoDoErroDaImportacao(erro(409, 'IDEMPOTENCIA_CONFLITANTE'))).toMatch(/outra seleção/);
  expect(textoDoErroDaImportacao(erro(409, 'SESSAO_CANCELADA'))).toMatch(/cancelada/);
  expect(textoDoErroDaImportacao(erro(409, 'SESSAO_EXPIRADA'))).toMatch(/expirou/);
  expect(textoDoErroDaImportacao(erro(409, 'SESSAO_PROCESSANDO'))).toMatch(/processada/);
  expect(textoDoErroDaImportacao(erro(404, 'CONTEUDO_INDISPONIVEL'))).toMatch(/conteúdo original/i);
  expect(recarregarDepoisDoErro(erro(409, 'PREVIA_DESATUALIZADA'))).toBe(true);
  expect(recarregarDepoisDoErro(erro(400, 'SELECAO_INVALIDA'))).toBe(true);
  expect(motivoDoErroDoArquivo('PDF_PROTEGIDO_POR_SENHA')).toMatch(/senha/);

  expect(sessaoRetomavel({ estado: 'RASCUNHO', totalArquivos: 1 })).toBe(true);
  expect(sessaoRetomavel({ estado: 'PROCESSANDO', totalArquivos: 1 })).toBe(true);
  expect(sessaoRetomavel({ estado: 'REVISANDO', totalArquivos: 2 })).toBe(true);
  expect(sessaoRetomavel({ estado: 'ERRO', totalArquivos: 2 })).toBe(true);
  expect(sessaoRetomavel({ estado: 'CONCLUIDA', totalArquivos: 1 })).toBe(false);
  expect(sessaoRetomavel({ estado: 'CANCELADA', totalArquivos: 1 })).toBe(false);
  // Sessão sem arquivo nenhum não tem o que retomar (2.1).
  expect(sessaoRetomavel({ estado: 'RASCUNHO', totalArquivos: 0 })).toBe(false);
  expect(sessaoPodeCancelar('REVISANDO')).toBe(true);
  expect(sessaoPodeCancelar('CONCLUIDA')).toBe(false);
});

test('resumo do modo de processamento e cobertura de leitura dos arquivos', () => {
  const ia = resumoDoModoProcessamento({ modoEfetivo: 'IA', provedorConfigurado: 'GEMINI', fallbackParaRegras: false });
  expect(ia.titulo).toMatch(/IA/);
  expect(ia.alertaFallback).toBeNull();

  const fallback = resumoDoModoProcessamento({
    modoEfetivo: 'REGRAS',
    provedorConfigurado: 'GEMINI',
    fallbackParaRegras: true,
    motivoFallback: 'TIMEOUT',
  });
  expect(fallback.titulo).toBe('Lido sem IA');
  expect(fallback.alertaFallback).toBe('A IA não pôde ler e foi lido sem IA. Confira os termos e os alunos com atenção.');

  const cortada = resumoDoModoProcessamento({ modoEfetivo: 'REGRAS', fallbackParaRegras: true, motivoFallback: 'RESPOSTA_CORTADA' });
  expect(cortada.alertaFallback).toBe('O documento era grande demais para a IA e foi lido sem IA. Confira os termos e os alunos com atenção.');
  // Uma frase, sem falar de servidor, chave nem provedor (2.8).
  for (const r of [ia, fallback, cortada, resumoDoModoProcessamento(null)]) {
    expect(`${r.descricao} ${r.alertaFallback ?? ''}`).not.toMatch(/servidor|chave|provedor|serviço/i);
  }

  expect(lidoSemIa({ modoEfetivo: 'REGRAS', fallbackParaRegras: false })).toBe(true);
  expect(lidoSemIa({ modoEfetivo: 'REGRAS', fallbackParaRegras: true })).toBe(true);
  expect(lidoSemIa({ modoEfetivo: 'IA', fallbackParaRegras: false })).toBe(false);
  expect(lidoSemIa(null)).toBe(false);

  expect(resumoDaCoberturaDoArquivo({ status: 'SEM_TEXTO', paginasTotal: 4, paginasLidas: 0, paginasSemTexto: 4 })).toEqual({
    texto: 'Nenhuma página legível (0 de 4)',
    tom: 'perigo',
  });
  expect(resumoDaCoberturaDoArquivo({
    status: 'PARCIAL',
    paginasTotal: 10,
    paginasLidas: 8,
    paginasSemTexto: 2,
    truncado: true,
  })).toEqual({
    texto: '8 de 10 páginas lidas · 2 sem texto · conteúdo truncado',
    tom: 'atencao',
  });
  expect(resumoDaCoberturaDoArquivo({ status: 'COMPLETA', blocos: 5, truncado: false })).toEqual({
    texto: '5 blocos lidos',
    tom: 'sucesso',
  });
});

test('seleção explícita de grupos e trava de hashPrevia na confirmação', () => {
  const g1 = grupo({ id: 'g1', estado: 'PRONTO' });
  const g2 = grupo({ id: 'g2', estado: 'COM_DUVIDAS' });
  const g3 = grupo({ id: 'g3', destino: 'IGNORAR' });
  // `COM_DUVIDAS` (termo aberto) também grava e entra nos prontos; o ignorado, não.
  expect(idsSelecionaveisProntos([g1, g2, g3], com(TUDO))).toEqual(['g1', 'g2']);

  expect(motivoParaNaoConfirmar([g1, g2], com(TUDO), new Set(), new Set(), 'hash-1')).toBe('Selecione pelo menos um aluno para gravar.');
  expect(motivoParaNaoConfirmar([g1, g2], com(TUDO), new Set(), new Set(['g1']), null)).toMatch(/prévia/i);
  expect(motivoParaNaoConfirmar([g1, g2], com(TUDO), new Set(), new Set(['g1']), 'hash-1')).toBeNull();

  const c1 = gerarChaveIdempotencia();
  const c2 = gerarChaveIdempotencia();
  expect(c1.length).toBeGreaterThan(8);
  expect(c1).not.toBe(c2);
});

describe('termos para conferir e resumo da sessão', () => {
  const duvida = (id: string, termo: string, extra: Partial<DuvidaImportacao> = {}): DuvidaImportacao => ({
    id, tipo: 'EXERCICIO_NAO_RECONHECIDO', termoOriginal: termo, trechoOriginal: `${termo} 4x10`, arquivoOrigem: 'Arquivo',
    ocorrencias: 1, sugestoes: [], resolvida: false, ...extra,
  });

  it('esconde o termo em branco ou só pontuação e mantém o resto', () => {
    const lista = [duvida('a', ''), duvida('b', '   '), duvida('c', '"" .;'), duvida('d', 'sup inc'), duvida('e', 'açaí'), duvida('f', '3x')];
    expect(duvidasVisiveis(lista).map((d) => d.id)).toEqual(['d', 'e', 'f']);
    expect(duvidasVisiveis(undefined)).toEqual([]);
  });

  it('trecho em branco vira "—"', () => {
    expect(trechoDaDuvida({ trechoOriginal: '' })).toBe('—');
    expect(trechoDaDuvida({ trechoOriginal: '  ' })).toBe('—');
    expect(trechoDaDuvida({ trechoOriginal: ' sup inc 4x10 ' })).toBe('sup inc 4x10');
  });

  const g = (id: string, extra: Partial<GrupoImportavel> = {}): GrupoImportavel => ({
    id, identificadorOrigem: id, nomeDetectado: id, destino: 'CRIAR_ALUNO', arquivosOrigem: [], pesos: [], pendenciasIds: [],
    estado: 'PRONTO', ...extra,
  });
  const arquivo = (id: string, erroCodigo: string | null = null) => ({
    id, nomeOriginal: id, formato: 'PDF', tamanhoBytes: 1, estado: 'LIDO', criadoEm: '', erroCodigo,
  });
  const sessao: Pick<SessaoDetalhe, 'estado' | 'arquivos' | 'grupos' | 'duvidas'> = {
    estado: 'REVISANDO',
    arquivos: [arquivo('a'), arquivo('b', 'ARQUIVO_ILEGIVEL'), arquivo('c')],
    grupos: [g('1', { treino: {} }), g('2', { treino: {}, dieta: {} }), g('3')],
    duvidas: [duvida('x', 'sup'), duvida('y', 'rosca', { resolvida: true }), duvida('z', '')],
  };

  describe('situação das etapas (10/12)', () => {
    const estados = (x: Parameters<typeof situacaoDasEtapas>[0], conferidos: ReadonlySet<string> = new Set()) =>
      situacaoDasEtapas(x, () => true, conferidos).map((e) => e.estado);
    const resolvidas = { ...sessao, duvidas: [duvida('y', 'rosca', { resolvida: true }), duvida('z', '')] };
    it.each([
      ['sem sessão', null, ['atual', 'pendente', 'pendente', 'pendente', 'pendente']],
      ['sessão sem arquivo', { ...sessao, estado: 'RASCUNHO' as const, arquivos: [] }, ['atual', 'pendente', 'pendente', 'pendente', 'pendente']],
      ['recebendo', { ...sessao, estado: 'RECEBENDO' as const, grupos: [], duvidas: [] }, ['concluida', 'atual', 'pendente', 'pendente', 'pendente']],
      ['lendo', { ...sessao, estado: 'PROCESSANDO' as const, grupos: [], duvidas: [] }, ['concluida', 'atual', 'pendente', 'pendente', 'pendente']],
      ['erro de leitura', { ...sessao, estado: 'ERRO' as const }, ['concluida', 'atual', 'pendente', 'pendente', 'pendente']],
      ['lida sem aluno nem termo', { ...sessao, grupos: [], duvidas: [] }, ['concluida', 'atual', 'pendente', 'pendente', 'pendente']],
      ['termo aberto: a 3 é a atual e a 4 fica pendente', sessao, ['concluida', 'concluida', 'atual', 'pendente', 'pendente']],
      ['termos resolvidos: a 4 é a atual', resolvidas, ['concluida', 'concluida', 'concluida', 'atual', 'pendente']],
      ['arquivo acrescentado na revisão espera a leitura', { ...resolvidas, arquivos: [...resolvidas.arquivos, { ...arquivo('d'), estado: 'RECEBIDO' }] },
        ['concluida', 'atual', 'concluida', 'pendente', 'pendente']],
      ['todos gravados ou ignorados', { ...resolvidas, grupos: [g('1', { estado: 'IMPORTADO' }), g('2', { estado: 'IGNORADO' })] },
        ['concluida', 'concluida', 'concluida', 'concluida', 'concluida']],
      ['concluída', { ...sessao, estado: 'CONCLUIDA' as const, duvidas: [] }, ['concluida', 'concluida', 'concluida', 'concluida', 'concluida']],
    ])('%s', (_nome, x, esperado) => {
      expect(estados(x)).toEqual(esperado);
    });

    it('etapa atual: a primeira não concluída; tudo concluído, a 5', () => {
      expect(etapaAtual(situacaoDasEtapas(null, () => true))).toBe(1);
      expect(etapaAtual(situacaoDasEtapas(sessao, () => true))).toBe(3);
      expect(etapaAtual(situacaoDasEtapas({ ...sessao, estado: 'CONCLUIDA', duvidas: [] }, () => true))).toBe(5);
    });

    it('pendências: termos abertos na 3; na 4, alunos com "Falta: …" ou com erro, nunca o que só tem termo aberto', () => {
      const comAluno = {
        ...sessao,
        grupos: [
          g('1'),
          g('2', { candidatos: [{ alunoId: 'a1', nome: 'Parecido', motivo: 'NOME' as const }] }),
          g('3', { estado: 'ERRO', erroCodigo: 'ERRO_AO_GRAVAR' }),
          g('4', { estado: 'COM_DUVIDAS' }),
        ],
      };
      expect(situacaoDasEtapas(comAluno, () => true).map((e) => e.pendencias)).toEqual([0, 0, 1, 2, 0]);
      // Respondido o aluno parecido, sobra só o erro.
      expect(situacaoDasEtapas(comAluno, () => true, new Set(['2']))[3].pendencias).toBe(1);
      // Antes de ler nada é pendência.
      expect(situacaoDasEtapas({ ...comAluno, estado: 'RECEBENDO' }, () => true).map((e) => e.pendencias)).toEqual([0, 0, 0, 0, 0]);
    });
  });

  it('etapa 1 em chips (15/12): o resumo sem nome de arquivo; o cartão com páginas e modo', () => {
    const lido = { ...arquivo('plano.pdf'), modo: 'IA' as const, cobertura: { status: 'COMPLETA' as const, paginasTotal: 6, paginasLidas: 6 } };
    const parcial = { ...arquivo('scan.pdf'), modo: 'REGRAS' as const, motivoFallback: 'ENVIO_DESLIGADO', cobertura: { status: 'PARCIAL' as const, paginasTotal: 6, paginasLidas: 4, paginasSemTexto: 2 } };
    expect(textoDosChips(resumoDosArquivosEmChips([lido]))).toBe('1 arquivo · 6/6 páginas · Lido com IA');
    expect(textoDosChips(resumoDosArquivosEmChips([lido]))).not.toMatch(/plano/);
    expect(textoDosChips(resumoDosArquivosEmChips([arquivo('mensagens')]))).toBe('1 arquivo · Enviado');
    expect(textoDosChips(resumoDosArquivosEmChips([arquivo('ruim.pdf', 'ARQUIVO_ILEGIVEL')]))).toBe('1 arquivo · 1 não lido');
    const varios = resumoDosArquivosEmChips([lido, parcial, arquivo('b.pdf', 'ARQUIVO_ILEGIVEL')]);
    expect(textoDosChips(varios)).toBe('3 arquivos · 10/12 páginas · Lido com e sem IA · 1 não lido');
    expect(varios[1].tipo).toBe('atencao');

    expect(chipsDoArquivo(lido)).toEqual([{ texto: '6/6 páginas', tipo: 'sucesso' }, { texto: 'Lido com IA', tipo: 'neutro' }]);
    // Leu menos páginas: âmbar, com o porquê na dica.
    expect(chipsDoArquivo(parcial)[0]).toEqual({ texto: '4/6 páginas', tipo: 'atencao', dica: '4 de 6 páginas lidas · 2 sem texto' });
    expect(chipsDoArquivo(parcial)[1].texto).toBe('Lido sem IA');
    expect(chipsDoArquivo(arquivo('ruim.pdf', 'ARQUIVO_ILEGIVEL'))).toEqual([{ texto: 'Não lido', tipo: 'perigo' }]);
    expect(chipsDoArquivo(arquivo('mensagens'))).toEqual([{ texto: 'Enviado', tipo: 'neutro' }]);
  });

  it('linha da etapa 2 e barra da gravação: treino e dieta só com a permissão de ler, nunca zero falso', () => {
    const lida = { grupos: sessao.grupos, modoProcessamento: { modoEfetivo: 'IA' as const, fallbackParaRegras: false } };
    expect(resumoDaLeitura(lida, () => true)).toBe('Lido com IA · 3 alunos · 2 treinos · 1 dieta');
    expect(resumoDaLeitura(lida, () => false)).toBe('Lido com IA · 3 alunos');
    expect(resumoDaBarraDeGravacao(sessao.grupos, new Set(['1', '3']), () => true)).toBe('2 alunos selecionados · 1 treino · 0 dietas');
    expect(resumoDaBarraDeGravacao(sessao.grupos, new Set(['2']), com(['TREINO_LER']))).toBe('1 aluno selecionado · 1 treino');
  });
});

describe('situação do aluno lida em dúvida (15/12)', () => {
  const pausado = (id: string, ativo: boolean | null, extra: Partial<GrupoImportavel> = {}) =>
    grupo({ id, estado: ativo === null ? 'COM_DUVIDAS' : 'PRONTO', cadastro: { nome: id, ativo, situacao: 'Pausado' }, ...extra });

  it('sem a escolha o aluno novo fica "Falta: definir situação", fora do Selecionar prontos e do Gravar', () => {
    expect(situacaoPendente(pausado('a', null))).toBe(true);
    expect(situacaoPendente(pausado('a', false))).toBe(false);
    expect(situacaoPendente(pausado('a', null, { destino: 'VINCULAR_EXISTENTE', alunoExistenteId: 'x' }))).toBe(false);
    // Cadastro sem o campo (sessão antiga) não trava: só o nulo explícito da API.
    expect(situacaoPendente(grupo())).toBe(false);
    expect(faltaDoAluno(pausado('a', null), com(TUDO))).toBe('Falta: definir situação');
    expect(faltaDoAluno(pausado('a', true), com(TUDO))).toBeNull();
    expect(idsSelecionaveisProntos([pausado('a', null), pausado('b', false)], com(TUDO))).toEqual(['b']);
    expect(motivoParaNaoConfirmar([pausado('a', null)], com(TUDO)))
      .toBe('Defina se Aluna Fictícia entra como Ativo ou Inativo, em "Conferir termos e dúvidas".');
  });

  it('a linha da dúvida conta os alunos e resume a escolha', () => {
    const d: DuvidaImportacao = {
      id: 's1', tipo: 'SITUACAO_DO_ALUNO', termoOriginal: 'Pausado', trechoOriginal: '', arquivoOrigem: 'a.txt', ocorrencias: 4,
      sugestoes: [], resolvida: true, respostaEscolhida: 'INATIVO', ocorrenciaIds: ['g1', 'g2', 'g3', 'g4'],
    };
    expect(ehDuvidaDeSituacao(d)).toBe(true);
    expect(rotuloDaDuvida(d.tipo)).toBe('Situação do aluno');
    expect(alunosDaSituacao(d)).toBe('4 alunos');
    expect(resumoDaSituacao(d)).toBe('Entram como Inativo');
    expect(resumoDaSituacao({ ...d, respostaEscolhida: 'ATIVO', ocorrenciaIds: ['g1'] })).toBe('Entra como Ativo');
    // Não é termo de exercício nem de alimento: o "Aceitar sugestões seguras" não a pega.
    expect(duvidasComSugestaoSegura([{ ...d, resolvida: false }], com(TUDO))).toEqual([]);
  });
});

describe('o que falta em cada aluno (selo do cartão)', () => {
  const termo = (id: string, arquivoOrigem: string, resolvida = false): DuvidaImportacao => ({
    id, tipo: 'EXERCICIO_NAO_RECONHECIDO', termoOriginal: id, trechoOriginal: '', arquivoOrigem, ocorrencias: 1, sugestoes: [], resolvida,
  });
  const parecido = { candidatos: [{ alunoId: 'a1', nome: 'Aluna Cadastrada', motivo: 'NOME' as const }] };

  it('diz exatamente o que impede gravar; termo aberto não impede', () => {
    expect(faltaDoAluno(grupo(parecido), com(TUDO))).toBe('Falta: escolher destino');
    expect(faltaDoAluno(grupo(parecido), com(TUDO), new Set(['g1']))).toBeNull();
    expect(faltaDoAluno(grupo({ origemDoNome: 'AUSENTE' }), com(TUDO))).toBe('Falta: informar o nome');
    expect(faltaDoAluno(grupo({ destino: 'VINCULAR_EXISTENTE', alunoExistenteId: null }), com(TUDO))).toBe('Falta: escolher o aluno');
    expect(faltaDoAluno(grupo({ treino: { sessoes: [] } }), com([]))).toBe('Falta: escolher outro destino');
    expect(faltaDoAluno(grupo({ estado: 'COM_DUVIDAS' }), com(TUDO))).toBeNull();
    expect(faltaDoAluno(grupo({ destino: 'IGNORAR' }), com(TUDO))).toBeNull();
  });

  it('"Pronto" e "Selecionar prontos" saem da mesma regra: todo pronto selecionável tem o selo Pronto', () => {
    const grupos = [
      grupo({ id: 'a' }),
      grupo({ id: 'b', ...parecido }),
      grupo({ id: 'c', estado: 'COM_DUVIDAS', arquivosOrigem: ['c.pdf'] }),
      grupo({ id: 'd', origemDoNome: 'AUSENTE' }),
      grupo({ id: 'e', destino: 'IGNORAR' }),
      grupo({ id: 'f', estado: 'ERRO', erroCodigo: 'ERRO_AO_GRAVAR' }),
    ];
    const duvidas = [termo('t1', 'c.pdf'), termo('t2', 'c.pdf'), termo('t3', 'c.pdf', true)];
    const selos = (id: string) => seloDoAluno(grupos.find((x) => x.id === id)!, grupos, duvidas, com(TUDO));
    const prontos = idsSelecionaveisProntos(grupos, com(TUDO));
    expect(prontos).toEqual(['a', 'c']);
    for (const id of prontos) expect(selos(id)[0]).toEqual({ texto: 'Pronto', tipo: 'sucesso' });
    // Termo aberto do arquivo, só dele: a contagem; o selo do que falta não aparece.
    expect(selos('c')).toEqual([{ texto: 'Pronto', tipo: 'sucesso' }, { texto: '2 termos a conferir', tipo: 'atencao' }]);
    expect(selos('b')).toEqual([{ texto: 'Falta: escolher destino', tipo: 'atencao' }]);
    expect(selos('d')).toEqual([{ texto: 'Falta: informar o nome', tipo: 'atencao' }]);
    expect(selos('e')).toEqual([{ texto: 'Vai ser ignorado', tipo: 'neutro' }]);
    expect(selos('f')).toEqual([{ texto: 'Com erro', tipo: 'perigo' }]);
  });

  it('arquivo com mais de um aluno: "Termos a conferir", sem número que a tela não tem', () => {
    const grupos = [grupo({ id: 'a', estado: 'COM_DUVIDAS', arquivosOrigem: ['x.pdf'] }), grupo({ id: 'b', arquivosOrigem: ['x.pdf'] })];
    expect(seloDoAluno(grupos[0], grupos, [termo('t1', 'x.pdf')], com(TUDO))[1]).toEqual({ texto: 'Termos a conferir', tipo: 'atencao' });
  });
});

describe('importações em aberto', () => {
  it('selo: âmbar onde o treinador age, vermelho no erro, neutro lendo', () => {
    expect(seloDaSessao('REVISANDO')).toEqual({ texto: 'Em revisão', tipo: 'atencao' });
    expect(seloDaSessao('RECEBENDO')).toEqual({ texto: 'Recebendo arquivos', tipo: 'atencao' });
    expect(seloDaSessao('ERRO')).toEqual({ texto: 'Com erro', tipo: 'perigo' });
    expect(seloDaSessao('PROCESSANDO')).toEqual({ texto: 'Processando', tipo: 'neutro' });
    expect(seloDaSessao('RASCUNHO').tipo).toBe('neutro');
  });

  it('contagens: alunos e dúvidas só depois de ler, singular e plural', () => {
    const item = { estado: 'REVISANDO' as const, totalArquivos: 2, totalGrupos: 16, duvidasAbertas: 26 };
    expect(contagensDaSessaoEmAberto(item)).toBe('2 arquivos · 16 alunos · 26 dúvidas');
    expect(contagensDaSessaoEmAberto({ ...item, totalArquivos: 1, totalGrupos: 1, duvidasAbertas: 1 })).toBe('1 arquivo · 1 aluno · 1 dúvida');
    expect(contagensDaSessaoEmAberto({ ...item, duvidasAbertas: 0 })).toBe('2 arquivos · 16 alunos · 0 dúvidas');
    expect(contagensDaSessaoEmAberto({ ...item, estado: 'RECEBENDO', totalGrupos: 0, duvidasAbertas: 0 })).toBe('2 arquivos');
    expect(contagensDaSessaoEmAberto({ ...item, estado: 'ERRO' })).toBe('2 arquivos');
  });

  it('prazo pelas datas de Brasília: hoje, 1 dia, N dias; vencida ou sem data some', () => {
    const agora = new Date('2026-11-26T15:00:00Z'); // 12h em Brasília
    expect(prazoDaSessao('2026-11-27T02:00:00Z', agora)).toBe('expira hoje'); // 23h do mesmo dia
    expect(prazoDaSessao('2026-11-27T03:30:00Z', agora)).toBe('expira em 1 dia'); // 0h30 do dia seguinte
    expect(prazoDaSessao('2026-12-03T15:00:00Z', agora)).toBe('expira em 7 dias');
    expect(prazoDaSessao('2026-11-26T14:00:00Z', agora)).toBeNull();
    expect(prazoDaSessao(null, agora)).toBeNull();
    expect(prazoDaSessao('não é data', agora)).toBeNull();
  });

  it('o 413 do corpo vira arquivo grande demais com o limite', () => {
    expect(textoDoErroDaImportacao(new ErroApi(413, 'CORPO_EXCEDIDO', 'x'))).toMatch(/900 KB/);
  });
});

describe('foco ao entrar na tela', () => {
  const termo = (id: string, termoOriginal: string, resolvida = false): DuvidaImportacao => ({
    id, tipo: 'EXERCICIO_NAO_RECONHECIDO', termoOriginal, trechoOriginal: '', arquivoOrigem: 'Arquivo', ocorrencias: 1,
    sugestoes: [], resolvida,
  });
  const parecido = grupo({ id: 'g2', candidatos: [{ alunoId: 'a1', nome: 'Aluno Fictício', motivo: 'NOME' }] });
  const base: Pick<SessaoDetalhe, 'estado' | 'duvidas' | 'grupos'> = { estado: 'REVISANDO', duvidas: [], grupos: [] };

  it('sem sessão vai ao título', () => {
    expect(focoAoEntrar(null)).toEqual({ tipo: 'titulo' });
  });

  it('antes de ler e depois de uma leitura que não terminou, o botão de ler', () => {
    expect(focoAoEntrar({ ...base, estado: 'RECEBENDO' })).toEqual({ tipo: 'ler' });
    expect(focoAoEntrar({ ...base, estado: 'RASCUNHO' })).toEqual({ tipo: 'ler' });
    expect(focoAoEntrar({ ...base, estado: 'ERRO' })).toEqual({ tipo: 'ler' });
  });

  it('o primeiro termo pendente visível vem antes do aluno parecido', () => {
    const duvidas = [termo('a', ''), termo('b', 'rosca', true), termo('c', 'sup inc'), termo('d', 'leg')];
    expect(focoAoEntrar({ ...base, duvidas, grupos: [parecido] })).toEqual({ tipo: 'termo', duvidaId: 'c' });
  });

  it('sem termo pendente, o primeiro aluno parecido sem resposta', () => {
    expect(focoAoEntrar({ ...base, duvidas: [termo('b', 'rosca', true)], grupos: [grupo(), parecido] })).toEqual({ tipo: 'aluno', grupoId: 'g2' });
  });

  it('nada pendente (lendo ou só gravar) fica no título', () => {
    expect(focoAoEntrar({ ...base, estado: 'PROCESSANDO' })).toEqual({ tipo: 'titulo' });
    expect(focoAoEntrar({ ...base, grupos: [grupo(), { ...parecido, destino: 'VINCULAR_EXISTENTE', alunoExistenteId: 'a1' }] })).toEqual({ tipo: 'titulo' });
  });
});

test('motivo da contingência dito com clareza e contagem da leitura em andamento', () => {
  const semChave = resumoDoModoProcessamento({ modoEfetivo: 'REGRAS', fallbackParaRegras: true, motivoFallback: 'CHAVE_AUSENTE' });
  expect(semChave.alertaFallback).toMatch(/^A leitura com IA não está disponível agora/);
  const falhou = resumoDoModoProcessamento({ modoEfetivo: 'REGRAS', fallbackParaRegras: true, motivoFallback: 'ERRO_PROVEDOR' });
  expect(falhou.alertaFallback).toMatch(/segunda tentativa/);
  expect(falhou.alertaFallback).toMatch(/Confira/);
  // Erro definitivo: uma tentativa só, então o texto não promete a segunda; o APK antigo (motivo desconhecido) cai no geral.
  const definitivo = resumoDoModoProcessamento({ modoEfetivo: 'REGRAS', fallbackParaRegras: true, motivoFallback: 'ERRO_DEFINITIVO' });
  expect(definitivo.alertaFallback).toBe('A IA não conseguiu ler este documento, então foi lido sem IA. Confira os termos e os alunos com atenção.');
  expect(definitivo.alertaFallback).not.toMatch(/segunda tentativa|servidor|chave|provedor|serviço/i);
  expect(textoDoModoDoArquivo({ modo: 'REGRAS', motivoFallback: 'ERRO_DEFINITIVO' })).toEqual({ texto: 'A IA não conseguiu ler este documento, então foi lido sem IA.', atencao: true });
  const antigo = resumoDoModoProcessamento({ modoEfetivo: 'REGRAS', fallbackParaRegras: true, motivoFallback: 'MOTIVO_QUE_O_APP_NAO_CONHECE' });
  expect(antigo.alertaFallback).toBe('A IA não pôde ler e foi lido sem IA. Confira os termos e os alunos com atenção.');
  // PDF no formato conhecido: lido por regra fixa de propósito, sem âmbar nem alerta de falha.
  expect(textoDoModoDoArquivo({ modo: 'REGRAS', motivoFallback: 'FORMATO_CONHECIDO' })).toEqual({ texto: 'Lido por formato conhecido', atencao: false });
  const conhecido = resumoDoModoProcessamento({ modoEfetivo: 'REGRAS', fallbackParaRegras: false, motivoFallback: 'FORMATO_CONHECIDO' });
  expect(conhecido.titulo).toBe('Lido por formato conhecido');
  expect(conhecido.alertaFallback).toBeNull();
  const desligado = resumoDoModoProcessamento({ modoEfetivo: 'REGRAS', fallbackParaRegras: false, motivoFallback: 'ENVIO_DESLIGADO' });
  expect(desligado.alertaFallback).toBeNull();
  expect(desligado.descricao).toBe('Lido sem IA, por regras fixas. Confira os termos antes de gravar.');

  expect(textoDaLeitura({ lidos: 2, total: 5 })).toBe('Lendo 2 de 5 arquivos');
  expect(textoDaLeitura({ lidos: 0, total: 1 })).toBe('Lendo 0 de 1 arquivo');
  expect(textoDaLeitura({ lidos: 9, total: 5 })).toBe('Lendo 5 de 5 arquivos');
  expect(textoDaLeitura(null)).toBeNull();
  expect(textoDaLeitura({ lidos: 0, total: 0 })).toBeNull();
  // Na fila da consultoria: sem contagem falsa; ao começar volta ao "Lendo X de N".
  expect(textoDaLeitura({ lidos: 0, total: 3, aguardando: true })).toBe('Na fila: aguardando outra leitura terminar');
  expect(textoDaLeitura({ lidos: 0, total: 3, aguardando: false })).toBe('Lendo 0 de 3 arquivos');
});

test('só a sugestão única e segura da biblioteca entra no "Aceitar N sugestões seguras"', () => {
  const duvida = (id: string, tipo: string, sugestoes: { termo: string; referenciaId?: string | null; nota?: number | null }[], resolvida = false) => ({
    id, tipo, termoOriginal: id, trechoOriginal: '', arquivoOrigem: 'a.txt', ocorrencias: 1, resolvida,
    sugestoes: sugestoes.map((s) => ({ nota: 0.9, ...s, origem: s.referenciaId ? 'BIBLIOTECA' : 'IA' })),
  }) as DuvidaImportacao;
  const lista = [
    duvida('a', 'EXERCICIO_NAO_RECONHECIDO', [{ termo: 'Supino', referenciaId: 'r1' }]),
    duvida('b', 'ALIMENTO_NAO_RECONHECIDO', [{ termo: 'Arroz', referenciaId: 'r2' }]),
    duvida('c', 'EXERCICIO_NAO_RECONHECIDO', [{ termo: 'X', referenciaId: 'r3' }, { termo: 'Y', referenciaId: 'r4' }]),
    duvida('d', 'EXERCICIO_NAO_RECONHECIDO', [{ termo: 'Só IA', referenciaId: null }]),
    duvida('e', 'EXERCICIO_NAO_RECONHECIDO', [{ termo: 'Feita', referenciaId: 'r5' }], true),
    duvida('f', 'OUTRO_TERMO', [{ termo: 'Z', referenciaId: 'r6' }]),
    // Abaixo da nota segura (ou sessão antiga, sem nota): não entra.
    duvida('g', 'EXERCICIO_NAO_RECONHECIDO', [{ termo: 'Remada curvada', referenciaId: 'r7', nota: 0.7 }]),
    duvida('h', 'ALIMENTO_NAO_RECONHECIDO', [{ termo: 'Iogurte', referenciaId: 'r8', nota: null }]),
  ];
  expect(duvidasComSugestaoSegura(lista, () => true).map((d) => d.id)).toEqual(['a', 'b']);
  // Como o servidor: quem não lê treino não aceita exercício; quem não lê dieta não aceita alimento.
  expect(duvidasComSugestaoSegura(lista, (p) => p === 'DIETA_LER').map((d) => d.id)).toEqual(['b']);
  expect(duvidasComSugestaoSegura(lista, (p) => p === 'TREINO_LER').map((d) => d.id)).toEqual(['a']);
  expect(rotuloDoAceitarSeguras(1)).toBe('Aceitar 1 sugestão segura');
  expect(rotuloDoAceitarSeguras(3)).toBe('Aceitar 3 sugestões seguras');
});

test('planilha .xls antiga pede para salvar como .xlsx', () => {
  const erro = new ErroApi(422, 'FORMATO_XLS_ANTIGO', 'texto do servidor');
  expect(textoDoErroDaImportacao(erro)).toBe('Salve como .xlsx no Excel e envie de novo.');
});

describe('revisão de 28/11', () => {
  it('0.3: a leitura que falhou oferece "Tentar ler de novo"', () => {
    expect(sessaoPodeLer('ERRO')).toBe(true);
    expect(sessaoPodeLer('RECEBENDO')).toBe(true);
    expect(sessaoPodeLer('REVISANDO')).toBe(false);
    expect(sessaoPodeLer('REVISANDO', [{ estado: 'PROCESSADO' }, { estado: 'RECEBIDO' }])).toBe(true);
    expect(sessaoPodeLer('REVISANDO', [{ estado: 'PROCESSADO' }])).toBe(false);
    expect(sessaoPodeLer('PROCESSANDO')).toBe(false);
    expect(rotuloDoLer('ERRO')).toBe('Tentar ler de novo');
    expect(rotuloDoLer('RECEBENDO')).toBe('Ler os arquivos');
    expect(AVISO_LEITURA_NAO_TERMINOU).toBe('A leitura não terminou. Seus arquivos continuam aqui.');
  });

  it('2.1: acrescentar arquivos com a sessão aberta, menos lendo ou encerrada', () => {
    expect(sessaoAceitaArquivos('REVISANDO')).toBe(true);
    expect(sessaoAceitaArquivos('ERRO')).toBe(true);
    expect(sessaoAceitaArquivos('PROCESSANDO')).toBe(false);
    expect(sessaoAceitaArquivos('CONCLUIDA')).toBe(false);
  });

  it('2.1: confere extensão, 900 KB, 20 arquivos e 8 MB antes de subir, contando o que a sessão já tem', () => {
    const KB = 1024;
    const motivos = motivosAntesDeEnviar([
      { nome: 'treino.PDF', tamanho: 100 * KB },
      { nome: 'foto.png', tamanho: 10 },
      { nome: 'antiga.xls', tamanho: 10 },
      { nome: 'grande.docx', tamanho: 901 * KB },
      { nome: 'vazio.csv', tamanho: 0 },
      { nome: 'sem-tamanho.xlsx' },
      { nome: 'semextensao' },
    ], { quantos: 0, bytes: 0 });
    expect(motivos).toEqual([
      null,
      'Formato não aceito. Envie PDF, DOCX, XLSX ou CSV.',
      'Salve como .xlsx no Excel e envie de novo.',
      'Passa do tamanho máximo de 900 KB. Divida em partes menores.',
      'O arquivo está vazio.',
      null,
      'Formato não aceito. Envie PDF, DOCX, XLSX ou CSV.',
    ]);
    // 19 na sessão: o primeiro aceito ocupa a vaga e o seguinte passa de 20.
    expect(motivosAntesDeEnviar([{ nome: 'a.pdf', tamanho: 1 }, { nome: 'b.pdf', tamanho: 1 }], { quantos: 19, bytes: 0 }))
      .toEqual([null, ERROS.LIMITE_DE_ARQUIVOS]);
    // O recusado não conta: o volume e a vaga ficam para o próximo.
    expect(motivosAntesDeEnviar([{ nome: 'x.png' }, { nome: 'a.pdf', tamanho: 500 * KB }], { quantos: 19, bytes: 8 * 1024 * KB - 600 * KB }))
      .toEqual(['Formato não aceito. Envie PDF, DOCX, XLSX ou CSV.', null]);
    expect(motivosAntesDeEnviar([{ nome: 'a.pdf', tamanho: 800 * KB }], { quantos: 3, bytes: 8 * 1024 * KB - 100 * KB }))
      .toEqual([ERROS.LIMITE_DE_VOLUME]);
    expect(textoDoEnvio({ nome: 'a.pdf', motivo: null })).toBe('Enviado');
    expect(textoDoEnvio({ nome: 'x.png', motivo: 'Formato não aceito.' })).toBe('Recusado: Formato não aceito.');
  });

  it('lote de prints: até 10 imagens, a falha da conversão é o motivo, ordem e o que converte no aparelho', () => {
    const prints = Array.from({ length: 11 }, (_, i) => ({ nome: `print-${i}.png`, tamanho: 10 }));
    const motivos = motivosAntesDeEnviar([...prints, { nome: 'a.pdf', tamanho: 10 }, { nome: 'x.heic', falha: MENSAGEM_IMAGEM_NAO_CONVERTIDA }], { quantos: 0, bytes: 0 }, true);
    expect(motivos.slice(0, 10)).toEqual(Array(10).fill(null));
    expect(motivos.slice(10)).toEqual([MENSAGEM_LOTE_CHEIO, null, MENSAGEM_IMAGEM_NAO_CONVERTIDA]);
    expect(moverNoLote(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moverNoLote(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    const grande = { nome: 'print.png', tamanho: 901 * 1024 };
    expect([precisaConverter({ nome: 'a.HEIC' }), precisaConverter({ nome: 'a.webp' }), precisaConverter(grande), precisaConverter(grande, true)])
      .toEqual([true, true, false, true]);
    expect(precisaConverter({ nome: 'print.png', tamanho: 10 }, true)).toBe(false);
    expect(nomeEmJpg('foto.de.teste.HEIC')).toBe('foto.de.teste.jpg');
  });

  it('4.2: com a leitura por imagem ligada, JPG e PNG passam no mesmo 900 KB; desligada, nada muda', () => {
    const KB = 1024;
    const lista = [
      { nome: 'print.PNG', tamanho: 300 * KB },
      { nome: 'foto.jpeg', tamanho: 900 * KB },
      { nome: 'foto.jpg', tamanho: 901 * KB },
      { nome: 'anim.gif', tamanho: 10 },
    ];
    expect(motivosAntesDeEnviar(lista, { quantos: 0, bytes: 0 }, true)).toEqual([
      null,
      null,
      'Passa do tamanho máximo de 900 KB. Divida em partes menores.',
      'Formato não aceito. Envie PDF, DOCX, XLSX, CSV, JPG ou PNG.',
    ]);
    expect(motivosAntesDeEnviar(lista, { quantos: 0, bytes: 0 })).toEqual(Array(4).fill('Formato não aceito. Envie PDF, DOCX, XLSX ou CSV.'));
    // Imagem conta na vaga e no volume como qualquer arquivo.
    expect(motivosAntesDeEnviar([{ nome: 'a.png', tamanho: 1 }, { nome: 'b.jpg', tamanho: 1 }], { quantos: 19, bytes: 0 }, true))
      .toEqual([null, ERROS.LIMITE_DE_ARQUIVOS]);
    expect(`${FORMATOS_DA_IMPORTACAO} · ${LIMITES_DA_IMPORTACAO}`).toBe('PDF, DOCX, XLSX ou CSV · até 20 arquivos, 900 KB cada e 8 MB no total');
    expect(AVISO_DA_LEITURA_POR_IMAGEM).toMatch(/enviados inteiros ao provedor de IA/);
    expect(AVISO_DA_LEITURA_POR_IMAGEM).toMatch(/não envie fotos de corpo/);
  });

  it('4.2: lido pela imagem do documento, sem a cobertura do texto extraído', () => {
    expect(textoDoModoDoArquivo({ modo: 'IA', enviadoComoArquivo: true })).toEqual({ texto: 'Lido pela imagem do documento', atencao: false });
    expect(textoDoModoDoArquivo({ modo: 'IA', enviadoComoArquivo: false })).toEqual({ texto: 'Lido com IA', atencao: false });
    expect(resumoDaCoberturaDoArquivo({ status: 'SEM_TEXTO', paginasTotal: 2, paginasLidas: 0 }, true)).toBeNull();
    expect(resumoDaCoberturaDoArquivo({ status: 'SEM_TEXTO' }, false)?.tom).toBe('perigo');
  });

  it('2.2: cadastro editável valida nome, e-mail e WhatsApp e manda só o que mudou', () => {
    const antes = cadastroDoGrupo(grupo({ cadastro: { nome: 'Aluna Fictícia', email: 'aluna@exemplo.test', telefone: null } }));
    expect(antes).toEqual({ nome: 'Aluna Fictícia', email: 'aluna@exemplo.test', telefone: '' });
    expect(errosDoCadastro(antes)).toEqual({});
    expect(errosDoCadastro({ nome: ' ', email: 'sem-arroba', telefone: '123' })).toEqual({
      nome: 'Informe o nome do aluno.',
      email: 'Informe um e-mail válido, como nome@exemplo.com.',
      telefone: 'Telefone inválido. Informe o DDD e o número.',
    });
    expect(mudancasDoCadastro(antes, { ...antes })).toBeNull();
    expect(mudancasDoCadastro(antes, { ...antes, email: '', telefone: '(11) 98765-4321' })).toEqual({ email: '', telefone: '(11) 98765-4321' });
  });

  it('2.4: a melhor sugestão é a segura da biblioteca de maior nota; sem segura, nenhuma', () => {
    const sug = (termo: string, referenciaId: string | null, nota: number | null) => ({ termo, referenciaId, origem: 'X', nota });
    expect(melhorSugestao({ sugestoes: [sug('Só IA', null, 0.99), sug('Supino reto', 'r1', 0.85), sug('Supino', 'r2', 0.9)] })?.termo).toBe('Supino');
    expect(melhorSugestao({ sugestoes: [sug('Só IA', null, 0.5)] })).toBeNull();
    expect(melhorSugestao({ sugestoes: [sug('Do catálogo', null, 0.9)] })?.termo).toBe('Do catálogo');
    expect(melhorSugestao({ sugestoes: [sug('Remada curvada', 'r1', 0.7), sug('Antiga', 'r2', null)] })).toBeNull();
    expect(melhorSugestao({ sugestoes: [] })).toBeNull();
  });

  it('2.7: frase do que a gravação vai fazer, pelo destino dos marcados', () => {
    const lista = [grupo({ id: 'a' }), grupo({ id: 'b' }), grupo({ id: 'c', destino: 'VINCULAR_EXISTENTE', alunoExistenteId: 'x' }), grupo({ id: 'd', destino: 'MODELO_BIBLIOTECA' })];
    expect(resumoDaGravacao(lista, new Set(['a', 'b']))).toBe('Vai criar 2 alunos novos.');
    expect(resumoDaGravacao(lista, new Set(['a', 'c', 'd']))).toBe('Vai criar 1 aluno novo, gravar em 1 aluno já cadastrado e salvar 1 modelo.');
    expect(resumoDaGravacao(lista, new Set())).toBeNull();
  });

  it('2.6: o teto da espera cresce a cada 3 arquivos', () => {
    expect(tetoDaEsperaMs(0)).toBe(12 * 60_000);
    expect(tetoDaEsperaMs(3)).toBe(12 * 60_000);
    expect(tetoDaEsperaMs(4)).toBe(24 * 60_000);
    expect(FALHAS_ATE_AVISAR).toBe(5);
  });

  it('2.5: atalhos por aluno gravado: ficha sempre, rascunhos só os criados', () => {
    expect(atalhosDoAlunoGravado({ alunoId: 'a1', nome: 'Aluna Fictícia', criado: true, treinoId: 't1', dietaId: null }).map((a) => [a.rotulo, a.href])).toEqual([
      ['Abrir ficha', '/treinador/alunos/a1'],
      // O rascunho abre direto no editor (`…/editar`, Frente 4): quem chega aqui quer editar.
      ['Abrir rascunho do treino', '/treinador/treinos/t1/editar'],
    ]);
    expect(atalhosDoAlunoGravado({ alunoId: 'a2', nome: 'Aluno Fictício', criado: false }).map((a) => a.rotulo)).toEqual(['Abrir ficha']);
  });

  it('2.8: textos sem "grupo" e modo por arquivo', () => {
    expect(textoDoModoDoArquivo({ modo: 'IA' })).toEqual({ texto: 'Lido com IA', atencao: false });
    expect(textoDoModoDoArquivo({ modo: 'REGRAS', motivoFallback: 'ENVIO_DESLIGADO' })).toEqual({ texto: 'Lido sem IA, por regras fixas', atencao: false });
    expect(textoDoModoDoArquivo({ modo: 'REGRAS', motivoFallback: 'RESPOSTA_CORTADA' })).toEqual({ texto: 'O documento era grande demais para a IA e foi lido sem IA.', atencao: true });
    expect(textoDoModoDoArquivo({ modo: null })).toBeNull();
    expect(textoDoModoDoArquivo({ modo: 'IA', motivoFallback: 'RESPOSTA_CORTADA' })).toEqual({ texto: 'Lido pela IA; uma parte caiu nas regras', atencao: true });
    const emParte = resumoDoModoProcessamento({ modoEfetivo: 'IA', fallbackParaRegras: true, motivoFallback: 'RESPOSTA_CORTADA' });
    expect(emParte.titulo).toBe('Lido pela IA; uma parte caiu nas regras');
    expect(emParte.alertaFallback).toMatch(/^Uma parte do documento foi lida sem IA/);
    // Tempo da IA esgotado: o aviso fixo da API, sem um segundo "Confira".
    const tempo = 'O tempo de leitura com IA acabou: parte do documento foi lida pelas regras fixas. Confira com atenção.';
    expect(textoDoModoDoArquivo({ modo: 'REGRAS', motivoFallback: 'TEMPO_ESGOTADO' })).toEqual({ texto: tempo, atencao: true });
    expect(textoDoModoDoArquivo({ modo: 'IA', motivoFallback: 'TEMPO_ESGOTADO' })).toEqual({ texto: 'Lido pela IA; uma parte caiu nas regras', atencao: true });
    const semTempo = resumoDoModoProcessamento({ modoEfetivo: 'REGRAS', fallbackParaRegras: true, motivoFallback: 'TEMPO_ESGOTADO' });
    expect(semTempo).toEqual({ titulo: 'Lido sem IA', descricao: 'Lido sem IA, por regras fixas.', alertaFallback: tempo });
    const emParteSemTempo = resumoDoModoProcessamento({ modoEfetivo: 'IA', fallbackParaRegras: true, motivoFallback: 'TEMPO_ESGOTADO' });
    expect(emParteSemTempo.titulo).toBe('Lido pela IA; uma parte caiu nas regras');
    expect(emParteSemTempo.alertaFallback).toBe(tempo);
    expect(textoDoErroDaImportacao(new ErroApi(409, 'GRUPO_JA_IMPORTADO', 'x'))).not.toMatch(/grupo/i);
    expect(rotuloDoTipoDoApelido('EXERCICIO_NAO_RECONHECIDO')).toBe('Exercício');
    expect(rotuloDoTipoDoApelido('ALIMENTO')).toBe('Alimento');
  });
});

describe('coluna Arquivo dos termos', () => {
  it('só com termos de mais de um arquivo; um arquivo só, ou nenhum informado, não mostra', () => {
    expect(termosDeVariosArquivos([])).toBe(false);
    expect(termosDeVariosArquivos([{ arquivoOrigem: 'a.pdf' }, { arquivoOrigem: ' a.pdf ' }])).toBe(false);
    expect(termosDeVariosArquivos([{ arquivoOrigem: '  ' }, { arquivoOrigem: '' }])).toBe(false);
    expect(termosDeVariosArquivos([{ arquivoOrigem: 'a.pdf' }, { arquivoOrigem: 'b.pdf' }])).toBe(true);
    expect(termosDeVariosArquivos([{ arquivoOrigem: 'a.pdf' }, { arquivoOrigem: '' }])).toBe(true);
  });
});

test('termos (15/12): pendentes primeiro na ordem do documento; resumo da escolha; grupo inferido só se existe', () => {
  const t = (id: string, resolvida: boolean) => ({ id, resolvida });
  expect(termosNaOrdemDaTabela([t('a', true), t('b', false), t('c', true), t('d', false)]).map((d) => d.id)).toEqual(['b', 'd', 'a', 'c']);
  const base = { termoOriginal: 'sup inc', sugestoes: [{ termo: 'Supino inclinado', referenciaId: 'r1', origem: 'BIBLIOTECA', nota: 0.9 }] };
  expect(escolhaDoTermo({ ...base, resolvida: false, respostaEscolhida: null })).toBeNull();
  expect(escolhaDoTermo({ ...base, resolvida: true, respostaEscolhida: 'Supino inclinado' })).toBe('usar');
  expect(escolhaDoTermo({ ...base, resolvida: true, respostaEscolhida: 'sup inc' })).toBe('manter');
  expect(escolhaDoTermo({ ...base, resolvida: true, respostaEscolhida: 'Supino reto' })).toBe('corrigir');
  const grupos = ['Costas', 'Peito', 'Bíceps', 'Tríceps', 'Glúteos'];
  expect(grupoMuscularInferido('Remada baixa na polia', grupos)).toBe('Costas');
  expect(grupoMuscularInferido('Bíceps no banco scott', grupos)).toBe('Bíceps');
  expect(grupoMuscularInferido('Rosca testa', grupos)).toBe('Tríceps');
  expect(grupoMuscularInferido('Abdução de quadril', grupos)).toBe('Glúteos');
  // Sem o grupo na biblioteca, ou sem movimento conhecido: sem filtro.
  expect(grupoMuscularInferido('Agachamento livre', grupos)).toBeNull();
  expect(grupoMuscularInferido('Exercício X', grupos)).toBeNull();
});

it('o Dicionário filtra por tipo e busca sem acento no termo e no que ele vira', () => {
  const termos = [
    { tipo: 'EXERCICIO', termoOriginal: 'Supino máq.', valorMapeado: 'Supino na máquina' },
    { tipo: 'MARCADOR', termoOriginal: 'TGO', valorMapeado: 'AST' },
  ];
  expect(filtrarDicionario(termos, 'maq', null)).toEqual([termos[0]]);
  expect(filtrarDicionario(termos, 'ast', 'MARCADOR')).toEqual([termos[1]]);
  expect(filtrarDicionario(termos, '', 'ALIMENTO')).toEqual([]);
});
