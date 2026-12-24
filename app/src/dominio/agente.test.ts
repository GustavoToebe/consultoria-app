import type { AcaoDoAgente, AlteracaoDoAgente, RespostaDoAgente, SaldoDoAgente } from '../api/tipos';
import {
  acaoFoiRecusada, alvoDoCaminho, assistenteVisivel, buscarPreferencias, comPlanoPublicado, alunoEmFoco, alunoFixado, ALUNO_DA_CONVERSA, contextoDaRota, conversaRelida, creditosParaTela, erroDaPreferencia, falhaDoEnvio, gruposDePedidos, botoesDoGuia, ALUNO_DESTA_TELA,
  lerMudanca, linhasDaAlteracao, modoDaConversa, nomeDigitadoConfere, nomeNoAlvo, pedidoChegou, passosForaDosCartoes, podeDesfazer, quandoDaConversa, respostaPendente, saldoDepoisDaResposta, semOPlano, situacaoDaPublicacao, situacaoNaTela, SEM_RESPOSTA, trocaDaResposta,
  podeAlterarPreferencias, podeVerPreferencias, CONVERSA_INDISPONIVEL, PEDIDO_OCULTO, RESPOSTA_OCULTA, tituloDaConversa,
} from './agente';

const saldo = (p: Partial<SaldoDoAgente> = {}): SaldoDoAgente => ({
  franquiaMensal: 200, usadosNoCiclo: 70, disponivelMensal: 130, saldoAvulso: 50, disponivelTotal: 180, percentualDisponivel: 72, renovaEm: '2027-01-01', ...p,
});
const alteracao = (id: string, p: Partial<AlteracaoDoAgente> = {}): AlteracaoDoAgente => ({
  id, tipo: 'TREINO', planoId: 'p1', alunoId: 'a1', descricoes: ['Trocou um exercício'], desfeita: false, aPublicar: true, ...p,
});
const resposta = (p: Partial<RespostaDoAgente> = {}): RespostaDoAgente => ({
  mensagemId: 'm1', resposta: 'Pronto.', etapas: [], alteracoes: [], publicacoes: [], acoes: [], preferenciaSalva: null,
  creditos: { consumidos: 3, disponivelTotal: 177, disponivelMensal: 127, saldoAvulso: 50, percentualDisponivel: 71 }, ...p,
});

it('aparece só com a chave e a permissão', () => {
  expect(assistenteVisivel(true, (c) => c === 'AGENTE_USAR')).toBe(true);
  expect(assistenteVisivel(false, () => true)).toBe(false);
  expect(assistenteVisivel(true, () => false)).toBe(false);
});

describe('créditos', () => {
  it('texto e tom pelo que resta', () => {
    expect(creditosParaTela(saldo(), '2026-12-21')).toEqual({ tom: 'sucesso', fracao: 0.72, numero: '180', resumo: '72% disponível', detalhe: '180 de 250 · Renova em 01/01/2027' });
  });
  it('verde da metade para cima, amarelo até 20%, vermelho abaixo; o arco é o que resta, e nunca 100% depois de usar', () => {
    const mil = (disponivelTotal: number) => creditosParaTela(saldo({ franquiaMensal: 1000, saldoAvulso: 0, disponivelTotal, percentualDisponivel: 100 }), '2026-12-21');
    expect(mil(1000)).toMatchObject({ tom: 'sucesso', fracao: 1, numero: '1.000', resumo: '100% disponível', detalhe: '1.000 de 1.000 · Renova em 01/01/2027' });
    expect(mil(999)).toMatchObject({ tom: 'sucesso', fracao: 0.999, numero: '999', resumo: '99% disponível' });
    expect(mil(500)).toMatchObject({ tom: 'sucesso', fracao: 0.5, resumo: '50% disponível' });
    expect(mil(499)).toMatchObject({ tom: 'atencao', fracao: 0.499, resumo: '49% disponível' });
    expect(mil(290).resumo).toBe('29% disponível');
    expect(mil(200)).toMatchObject({ tom: 'atencao', fracao: 0.2, resumo: '20% disponível' });
    expect(mil(199)).toMatchObject({ tom: 'perigo', fracao: 0.199, resumo: '19% disponível' });
    expect(mil(1)).toMatchObject({ tom: 'perigo', fracao: 0.001, numero: '1', resumo: 'Menos de 1% disponível' });
    expect(mil(0)).toMatchObject({ tom: 'perigo', fracao: 0, numero: '0', resumo: 'Sem créditos' });
  });
  it('esgotado, quase esgotado, sem franquia e só avulso', () => {
    expect(creditosParaTela(saldo({ disponivelTotal: 0, percentualDisponivel: 0 }), '2026-12-21')).toMatchObject({ tom: 'perigo', resumo: 'Sem créditos' });
    expect(creditosParaTela(saldo({ disponivelTotal: 1, percentualDisponivel: 0 }), '2026-12-21')).toMatchObject({ tom: 'perigo', resumo: 'Menos de 1% disponível' });
    expect(creditosParaTela(saldo({ franquiaMensal: 0, saldoAvulso: 0, disponivelTotal: 0 }), '2026-12-21').detalhe).toBe('A consultoria ainda não tem créditos do assistente');
    expect(creditosParaTela(saldo({ franquiaMensal: 0, saldoAvulso: 1200, disponivelTotal: 1200, percentualDisponivel: 100 }), '2026-12-21').detalhe).toBe('1.200 de 1.200');
  });
  it('a resposta atualiza o que sobrou e mantém franquia e renovação', () => {
    expect(saldoDepoisDaResposta(saldo(), resposta().creditos)).toEqual(saldo({ usadosNoCiclo: 73, disponivelMensal: 127, disponivelTotal: 177, percentualDisponivel: 71 }));
  });
});

describe('contexto', () => {
  it('sai da rota da ficha e dos planos', () => {
    expect(contextoDaRota('/treinador/alunos/a1')).toEqual({ alunoId: 'a1' });
    expect(contextoDaRota('/treinador/alunos/novo')).toBeNull();
    expect(contextoDaRota('/treinador/alunos/tags')).toBeNull();
    expect(contextoDaRota('/treinador/alunos')).toBeNull();
    expect(contextoDaRota('/treinador/treinos/p1/editar')).toEqual({ tipo: 'treino', planoId: 'p1' });
    expect(contextoDaRota('/treinador/dietas/p2')).toEqual({ tipo: 'dieta', planoId: 'p2' });
    expect(contextoDaRota('/treinador')).toBeNull();
  });
  const ana = { id: 'a1', nome: 'Ana' };
  const beto = { id: 'b1', nome: 'Beto' };
  it('antes da conversa: a tela aberta, senão o escolhido; o que foi tirado não volta', () => {
    expect(alunoEmFoco(null, ana, beto, null)).toBe(ana);
    expect(alunoEmFoco(null, null, beto, null)).toBe(beto);
    expect(alunoEmFoco(null, ana, null, 'a1')).toBeNull();
    expect(alunoEmFoco(null, ana, beto, 'a1')).toBe(beto);
  });
  it('a conversa começada é do aluno dela em qualquer tela, e a geral segue geral', () => {
    expect(alunoEmFoco({ aluno: ana }, beto, null, null)).toBe(ana);
    expect(alunoEmFoco({ aluno: null }, beto, beto, null)).toBeNull();
    const semNome = alunoFixado({ id: 'a1', nome: ALUNO_DESTA_TELA });
    expect(semNome).toEqual({ id: 'a1', nome: ALUNO_DA_CONVERSA });
    // O nome que faltava chega pela tela dele; a de outro aluno não o troca.
    expect(alunoEmFoco({ aluno: semNome }, ana, null, null)).toBe(ana);
    expect(alunoEmFoco({ aluno: semNome }, beto, null, null)).toBe(semNome);
  });
});

describe('cartão da alteração', () => {
  it('parte a troca em antes e depois só sem dúvida', () => {
    expect(lerMudanca('Trocou Supino reto por Supino inclinado')).toEqual({ antes: 'Supino reto', depois: 'Supino inclinado' });
    expect(lerMudanca('Trocou Desenvolvimento por trás por Arnold')).toEqual({ texto: 'Trocou Desenvolvimento por trás por Arnold' });
    expect(lerMudanca('Trocou um exercício')).toEqual({ texto: 'Trocou um exercício' });
  });
  it('usa os nomes das etapas só quando são com certeza desta alteração', () => {
    const a = alteracao('x');
    expect(linhasDaAlteracao({ etapas: ['Trocou A por B', 'Guardou uma preferência da consultoria'], alteracoes: [a] }, a)).toEqual([{ antes: 'A', depois: 'B' }]);
    expect(linhasDaAlteracao({ etapas: ['Trocou A por B', 'Removeu C'], alteracoes: [a, alteracao('y', { tipo: 'DIETA' })] }, a)).toEqual([{ texto: 'Trocou um exercício' }]);
    expect(linhasDaAlteracao({ etapas: [], alteracoes: [a] }, a)).toEqual([{ texto: 'Trocou um exercício' }]);
  });
  it('o que nenhum cartão mostra continua listado na resposta', () => {
    const a = alteracao('x');
    expect(passosForaDosCartoes({ etapas: ['Trocou A por B', 'Guardou uma preferência da consultoria'], alteracoes: [a] })).toEqual([]);
    expect(passosForaDosCartoes({ etapas: ['Trocou A por B', 'Alterou as tags da ficha'], alteracoes: [a] })).toEqual(['Trocou A por B', 'Alterou as tags da ficha']);
    expect(passosForaDosCartoes({ etapas: ['Aplicou o modelo Base (em rascunho)'], alteracoes: [] })).toEqual(['Aplicou o modelo Base (em rascunho)']);
  });
  it('publicado por aqui, a publicar, ou nada a publicar; o que vem depois do clique volta a oferecer', () => {
    const publicacao = { tipo: 'TREINO' as const, planoId: 'p1', alunoId: 'a1', titulo: 'Treino A', versao: 3, aPublicar: true };
    const antes = trocaDaResposta('Publique', resposta({ alteracoes: [alteracao('x'), alteracao('y', { planoId: 'p2' })], publicacoes: [publicacao] }));
    const depois = [...comPlanoPublicado(antes, 'p1'), ...trocaDaResposta('Troque', resposta({ mensagemId: 'm2', alteracoes: [alteracao('z')] }))];
    expect(situacaoDaPublicacao(antes[1], publicacao)).toBe('aPublicar');
    expect(situacaoDaPublicacao(depois[1], publicacao)).toBe('publicado');
    expect(depois[1].alteracoes.map((a) => situacaoDaPublicacao(depois[1], a))).toEqual(['publicado', 'aPublicar']);
    expect(situacaoDaPublicacao(depois[3], depois[3].alteracoes[0])).toBe('aPublicar');
    expect(situacaoDaPublicacao(antes[1], { ...publicacao, aPublicar: false })).toBe('nada');
  });
  it('plano excluído por uma ação confirmada: os cartões dele não oferecem mais publicar; os dos outros planos, sim', () => {
    const publicacao = { tipo: 'TREINO' as const, planoId: 'p1', alunoId: 'a1', titulo: 'Treino A', versao: 3, aPublicar: true };
    const antes = trocaDaResposta('Ajuste', resposta({ alteracoes: [alteracao('x'), alteracao('y', { planoId: 'p2' })], publicacoes: [publicacao] }));
    const m = semOPlano(antes, 'p1')[1];
    expect([...m.alteracoes, ...m.publicacoes].map((x) => situacaoDaPublicacao(m, x))).toEqual(['nada', 'aPublicar', 'nada']);
  });
  it('desfaz só a última de cada plano', () => {
    const m = (alteracoes: AlteracaoDoAgente[]) => ({ alteracoes });
    const [x, y, z] = [alteracao('x'), alteracao('y'), alteracao('z', { tipo: 'DIETA', planoId: 'p2' })];
    const conversa = [m([x]), m([y, z])];
    expect([x, y, z].map((a) => podeDesfazer(conversa, a))).toEqual([false, true, true]);
    const desfeita = { ...y, desfeita: true };
    expect([x, desfeita].map((a) => podeDesfazer([m([x]), m([desfeita])], a))).toEqual([false, false]);
  });
});

it('a conversa relida mantém as etapas já vistas e diz quando não houve resposta', () => {
  const antes = trocaDaResposta('Troque', resposta({ etapas: ['Trocou A por B'] }));
  const c = {
    id: 'c1', alunoContextoId: null, mensagens: [
      { id: 'u1', papel: 'USUARIO' as const, texto: 'Troque', criadoEm: '', alteracoes: [], publicacoes: [], acoes: [] },
      { id: 'm1', papel: 'ASSISTENTE' as const, texto: 'Pronto.', criadoEm: '', alteracoes: [], publicacoes: [], acoes: [] },
      { id: 'u2', papel: 'USUARIO' as const, texto: 'E agora?', criadoEm: '', alteracoes: [], publicacoes: [], acoes: [] },
      { id: 'm2', papel: 'ASSISTENTE' as const, texto: '', criadoEm: '', alteracoes: [], publicacoes: [], acoes: [] },
    ],
  };
  const relida = conversaRelida(c, antes);
  expect(relida[1].etapas).toEqual(['Trocou A por B']);
  expect(conversaRelida(c, [], { id: 'a1', nome: 'Ana' })[1].aluno).toEqual({ id: 'a1', nome: 'Ana' });
  expect(relida[3].texto).toBe(SEM_RESPOSTA);
  expect(pedidoChegou(c, ' E agora? ')).toBe(true);
  expect(pedidoChegou(c, 'Troque')).toBe(false);
});

it('o que o acesso não permite mais vira uma frase neutra, sem o que já estava na tela e sem parecer em andamento', () => {
  const nada = { criadoEm: '2026-12-22T12:00:00Z', alteracoes: [], publicacoes: [], acoes: [], oculta: true, texto: null };
  const c = { id: 'c1', alunoContextoId: null, mensagens: [{ id: 'pedido:m1', papel: 'USUARIO' as const, ...nada }, { id: 'm1', papel: 'ASSISTENTE' as const, ...nada }] };
  const relida = conversaRelida(c, trocaDaResposta('Ver', resposta({ etapas: ['Leu o exame'], preferenciaSalva: { id: 'f1', texto: 'x' } })));
  expect(relida.map((m) => m.texto)).toEqual([PEDIDO_OCULTO, RESPOSTA_OCULTA]);
  expect(relida[1]).toMatchObject({ etapas: [], preferencia: null });
  expect(respostaPendente(c, Date.parse(nada.criadoEm) + 1000)).toBe(false);
  expect(pedidoChegou(c, 'Ver')).toBe(false);
  expect([tituloDaConversa({ titulo: null, oculta: true }), tituloDaConversa({ titulo: 'Resuma' })]).toEqual([CONVERSA_INDISPONIVEL, 'Resuma']);
});

it('preferências: três permissões veem; só a marca com o assistente altera', () => {
  const so = (...codigos: string[]) => (c: string) => codigos.includes(c);
  expect([so('TREINO_ALTERAR'), so('DIETA_ALTERAR'), so('MARCA_ALTERAR'), so('AGENTE_USAR')].map(podeVerPreferencias)).toEqual([true, true, true, false]);
  expect([so('MARCA_ALTERAR', 'AGENTE_USAR'), so('MARCA_ALTERAR'), so('TREINO_ALTERAR', 'AGENTE_USAR')].map(podeAlterarPreferencias)).toEqual([true, false, false]);
});

it('conversa reaberta: a resposta em branco de agora há pouco ainda está a caminho', () => {
  const c = (texto: string, papel: 'USUARIO' | 'ASSISTENTE' = 'ASSISTENTE') => ({ id: 'c1', alunoContextoId: null, mensagens: [{ id: 'm', papel, texto, criadoEm: '2026-12-22T12:00:00Z', alteracoes: [], publicacoes: [], acoes: [] }] });
  const depois = (s: number) => Date.parse('2026-12-22T12:00:00Z') + s * 1000;
  expect([respostaPendente(c(''), depois(30)), respostaPendente(c(''), depois(101)), respostaPendente(c('Pronto.'), depois(30)), respostaPendente(c('Oi', 'USUARIO'), depois(30))]).toEqual([true, false, false, false]);
  expect([quandoDaConversa('2026-12-22T17:05:00Z', '2026-12-22'), quandoDaConversa('2026-12-22T01:00:00Z', '2026-12-22'), quandoDaConversa('2026-11-02T12:00:00Z', '2026-12-22')])
    .toEqual(['Hoje, 14:05', 'Ontem, 22:00', '02/11/2026, 09:00']);
});

describe('grupos de pedidos da tela inicial', () => {
  const tudo = () => true;
  const chaves = (plano: 'treino' | 'dieta' | 'mobilidade' | null, pode: (c: string) => boolean) => gruposDePedidos(plano, pode).map((g) => g.chave);
  const rotulos = (pode: (c: string) => boolean) => gruposDePedidos(null, pode).flatMap((g) => g.pedidos.map((p) => p.rotulo));

  it('com tudo liberado são os quatro, cada um com 2 ou 3 pedidos, e nenhum pede alteração', () => {
    const grupos = gruposDePedidos(null, tudo);
    expect(grupos.map((g) => g.titulo)).toEqual(['Treino', 'Dieta', 'Biblioteca', 'Dúvidas do app']);
    expect(grupos.every((g) => g.frase && g.pedidos.length >= 2 && g.pedidos.length <= 3)).toBe(true);
    for (const p of grupos.flatMap((g) => g.pedidos)) {
      expect(p.exige.every((c) => c.endsWith('_LER'))).toBe(true);
      expect(p.texto('Ana Souza')).toMatch(/^(Resuma|Revise|Quais|Como|Onde|O que) /);
    }
  });
  it('no treino e na dieta, o grupo daquele plano vem primeiro e os outros ficam na ordem', () => {
    expect(chaves('treino', tudo)).toEqual(['treino', 'dieta', 'biblioteca', 'duvidas']);
    expect(chaves('dieta', tudo)).toEqual(['dieta', 'treino', 'biblioteca', 'duvidas']);
    expect(chaves('mobilidade', tudo)).toEqual(chaves(null, tudo));
    // Sem poder ver a dieta, estar na dieta não traz o grupo de volta.
    expect(chaves('dieta', (c) => c !== 'DIETA_LER')).toEqual(['treino', 'biblioteca', 'duvidas']);
  });
  it('sem permissão, o pedido some e o grupo sem pedido também', () => {
    // A Ajuda não pede permissão: a dúvida do app sobra sempre.
    expect(chaves(null, () => false)).toEqual(['duvidas']);
    const so = (...codigos: string[]) => (c: string) => codigos.includes(c);
    expect(chaves(null, so('ALUNO_LER', 'TREINO_LER'))).toEqual(['treino', 'duvidas']);
    // Sem ler aluno não há de quem falar.
    expect(chaves(null, (c) => c !== 'ALUNO_LER')).toEqual(['biblioteca', 'duvidas']);
    expect(rotulos(so('BIBLIOTECA_LER')).slice(0, 2)).toEqual(['Procurar um exercício', 'Ver os macros de um alimento']);
  });
  it('com aluno, o nome dele vai na frase; o da biblioteca não fala de aluno; nenhuma frase fica pela metade', () => {
    const pedidos = gruposDePedidos(null, tudo).flatMap((g) => g.pedidos);
    for (const p of pedidos) {
      const texto = p.texto('Ana Souza');
      expect(texto.includes('Ana Souza')).toBe(p.deAluno);
      expect(texto).toBe(texto.trim());
      expect(texto).not.toMatch(/[:,]$|\b(de|do|da|por|no|na)$/);
      expect(p.texto(ALUNO_DESTA_TELA)).not.toContain(ALUNO_DESTA_TELA);
    }
    expect(pedidos.find((p) => p.rotulo === 'Resumir o treino')?.texto('Ana Souza')).toBe('Resuma o treino de Ana Souza');
    expect(pedidos.find((p) => p.rotulo === 'Resumir o treino')?.texto(ALUNO_DESTA_TELA)).toBe('Resuma o treino deste aluno');
  });
});

it('o guia só explica o botão que existe naquele tamanho de tela', () => {
  expect(botoesDoGuia('folha', false, false)).toEqual(['creditos', 'novaConversa', 'mais', 'fechar', 'contexto', 'enviar']);
  expect(botoesDoGuia('flutuante', true, false)).toEqual(['creditos', 'novaConversa', 'mais', 'expandir', 'minimizar', 'contexto', 'enviar']);
  expect(botoesDoGuia('coluna', true, true)).toContain('recolher');
});

it('a conversa flutua, vira coluna expandida e ocupa a tela onde não cabe', () => {
  const modo = (largura: number, expandida: boolean, altura = 900) => modoDaConversa({ largura, altura }, expandida);
  expect([modo(390, false), modo(390, true), modo(767, false)]).toEqual(['folha', 'folha', 'folha']);
  expect([modo(768, false), modo(1280, false), modo(3440, false)]).toEqual(['flutuante', 'flutuante', 'flutuante']);
  expect([modo(1279, true), modo(1280, true)]).toEqual(['folha', 'coluna']);
  expect([modo(1280, false, 499), modo(1280, true, 499)]).toEqual(['folha', 'coluna']);
});

it('preferência: vazia e longa demais', () => {
  expect(erroDaPreferencia('  ')).toBe('Escreva a preferência.');
  expect(erroDaPreferencia('a'.repeat(241))).toContain('241');
  expect(erroDaPreferencia('ok')).toBeNull();
});

it('falha do envio: desligado some, rede caída não repete, o resto diz o que houve', () => {
  expect(falhaDoEnvio({ status: 503, codigo: 'AGENTE_INDISPONIVEL' }, 'x')).toEqual({ tipo: 'desligado' });
  expect(falhaDoEnvio({ status: 0 }, 'x')).toEqual({ tipo: 'incerto' });
  expect(falhaDoEnvio({ status: 504, codigo: null }, 'x')).toEqual({ tipo: 'incerto' });
  expect(falhaDoEnvio({ status: 503, codigo: 'AGENTE_PROVEDOR_INDISPONIVEL' }, 'x')).toMatchObject({ tipo: 'erro' });
  expect(falhaDoEnvio({ status: 409, codigo: 'CREDITOS_IA_ESGOTADOS' }, 'x')).toMatchObject({ mensagem: 'Os créditos do assistente acabaram.', repetir: false });
  expect(falhaDoEnvio({ status: 429, codigo: null }, 'Muitas mensagens.')).toEqual({ tipo: 'erro', mensagem: 'Muitas mensagens.', repetir: true });
  expect(falhaDoEnvio({ status: 409, codigo: 'AGENTE_EM_ANDAMENTO' }, 'Espere a resposta.')).toEqual({ tipo: 'erro', mensagem: 'Espere a resposta.', repetir: true });
});

it('a busca das preferências olha o texto e o assunto, sem acento', () => {
  const lista = [{ id: '1', categoria: 'TREINO' as const, texto: 'Uso 3 séries' }, { id: '2', categoria: 'DIETA' as const, texto: 'Sem lactose' }];
  expect(buscarPreferencias(lista, 'SERIES').map((p) => p.id)).toEqual(['1']);
  expect(buscarPreferencias(lista, 'dieta').map((p) => p.id)).toEqual(['2']);
  expect(buscarPreferencias(lista, '')).toHaveLength(2);
});

describe('ações sensíveis', () => {
  const acao = (p: Partial<AcaoDoAgente> = {}): AcaoDoAgente => ({
    id: 'p1', acao: 'TREINO_EXCLUIR', area: 'EXCLUSAO', alunoId: 'a1', titulo: 'Excluir um treino nunca publicado', alvo: 'Zé Ávila · treino "A · B"', efeito: [], exigeNome: true,
    situacao: 'PROPOSTA', expiraEm: '2026-12-22T15:00:00Z', ...p,
  });
  const antes = Date.parse('2026-12-22T14:59:59Z');
  const depois = Date.parse('2026-12-22T15:00:00Z');

  it('no prazo vale o que o servidor disse; depois dele, aberta venceu e a que executava ninguém sabe', () => {
    const vista = (situacao: AcaoDoAgente['situacao'], agora: number) => situacaoNaTela(acao({ situacao }), agora);
    expect((['PROPOSTA', 'CONFIRMADA', 'LIBERADA', 'EXECUTANDO'] as const).map((s) => vista(s, antes))).toEqual(['PROPOSTA', 'CONFIRMADA', 'LIBERADA', 'EXECUTANDO']);
    expect((['PROPOSTA', 'CONFIRMADA', 'LIBERADA'] as const).map((s) => vista(s, depois))).toEqual(['EXPIRADA', 'EXPIRADA', 'EXPIRADA']);
    expect(vista('EXECUTANDO', depois)).toBe('INCERTA');
    expect((['EXECUTADA', 'FALHOU', 'RECUSADA'] as const).map((s) => vista(s, depois))).toEqual(['EXECUTADA', 'FALHOU', 'RECUSADA']);
  });

  it('o nome digitado é o do aluno, inteiro, sem acento nem maiúscula', () => {
    const alvo = acao().alvo!;
    expect(nomeNoAlvo(alvo)).toBe('Zé Ávila');
    expect(['Zé Ávila', ' ze avila '].map((n) => nomeDigitadoConfere(alvo, n))).toEqual([true, true]);
    expect(['', '  ', 'Zé', 'sim', 'Zé Ávila Junior', 'treino "A'].map((n) => nomeDigitadoConfere(alvo, n))).toEqual([false, false, false, false, false, false]);
  });

  it('só diz que não foi feito quando a rota recusou; rede, 5xx e confirmação já usada são dúvida', () => {
    const recusada = (status: number, codigo: string | null = null) => acaoFoiRecusada({ status, codigo });
    expect([recusada(403), recusada(404), recusada(409, 'CONFLITO_EDICAO'), recusada(409, 'PROPOSTA_INVALIDA'), recusada(503, 'AGENTE_INDISPONIVEL')]).toEqual([true, true, true, true, true]);
    expect([recusada(0), recusada(500), recusada(504), recusada(409, 'PROPOSTA_JA_USADA')]).toEqual([false, false, false, false]);
  });

  it('acha a cobrança ou o plano no caminho', () => {
    expect(['/cobrancas/c1/vencimento', '/planos-treino/t1?versao=3', '/planos-dieta/d1?versao=0', '/alunos/a1/acesso/desativar'].map(alvoDoCaminho)).toEqual(['c1', 't1', 'd1', null]);
  });

  it('reler a conversa traz a situação do servidor e não perde a cobrança mudada por aqui', () => {
    const m = (acoes: AcaoDoAgente[]) => ({ id: 'c1', alunoContextoId: null, mensagens: [{ id: 'm1', papel: 'ASSISTENTE' as const, texto: 'Veja o cartão.', criadoEm: '', alteracoes: [], publicacoes: [], acoes }] });
    const [, daResposta] = trocaDaResposta('Mude', resposta({ acoes: [acao()] }));
    expect(daResposta.acoes).toEqual([acao()]);
    const relida = conversaRelida(m([acao({ situacao: 'EXECUTADA' })]), [{ ...daResposta, acoes: [{ ...acao(), cobrancaId: 'c1' }] }]);
    expect(relida[0].acoes[0]).toMatchObject({ situacao: 'EXECUTADA', cobrancaId: 'c1' });
  });
});
