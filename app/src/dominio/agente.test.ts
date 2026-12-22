import type { AlteracaoDoAgente, RespostaDoAgente, SaldoDoAgente } from '../api/tipos';
import {
  assistenteVisivel, buscarPreferencias, contextoDaRota, contextoDoPedido, conversaRelida, creditosParaTela, erroDaPreferencia, erroDoNomeDoAgente, falhaDoEnvio, comArtigo,
  lerMudanca, linhasDaAlteracao, modoDaConversa, pedidoChegou, podeDesfazer, saldoDepoisDaResposta, SEM_RESPOSTA, sugestoes, tirarPedeConversaNova, trocaDaResposta,
} from './agente';

const saldo = (p: Partial<SaldoDoAgente> = {}): SaldoDoAgente => ({
  franquiaMensal: 200, usadosNoCiclo: 70, disponivelMensal: 130, saldoAvulso: 50, disponivelTotal: 180, percentualDisponivel: 72, renovaEm: '2027-01-01', ...p,
});
const alteracao = (id: string, p: Partial<AlteracaoDoAgente> = {}): AlteracaoDoAgente => ({
  id, tipo: 'TREINO', planoId: 'p1', alunoId: 'a1', descricoes: ['Trocou um exercício'], desfeita: false, ...p,
});
const resposta = (p: Partial<RespostaDoAgente> = {}): RespostaDoAgente => ({
  mensagemId: 'm1', resposta: 'Pronto.', etapas: [], alteracoes: [], preferenciaSalva: null,
  creditos: { consumidos: 3, disponivelTotal: 177, disponivelMensal: 127, saldoAvulso: 50, percentualDisponivel: 71 }, ...p,
});

it('aparece só com a chave e a permissão', () => {
  expect(assistenteVisivel(true, (c) => c === 'AGENTE_USAR')).toBe(true);
  expect(assistenteVisivel(false, () => true)).toBe(false);
  expect(assistenteVisivel(true, () => false)).toBe(false);
});

describe('créditos', () => {
  it('texto e tom pelo que resta', () => {
    expect(creditosParaTela(saldo(), '2026-12-21')).toEqual({ tom: 'neutro', numero: '180', resumo: '72% disponível', detalhe: '180 de 250 · Renova em 01/01/2027' });
  });
  it('âmbar abaixo de 10%, e nunca 100% depois de usar', () => {
    const mil = (disponivelTotal: number) => creditosParaTela(saldo({ franquiaMensal: 1000, saldoAvulso: 0, disponivelTotal, percentualDisponivel: 100 }), '2026-12-21');
    expect(mil(1000)).toMatchObject({ tom: 'neutro', numero: '1.000', resumo: '100% disponível', detalhe: '1.000 de 1.000 · Renova em 01/01/2027' });
    expect(mil(999)).toMatchObject({ tom: 'neutro', numero: '999', resumo: '99% disponível' });
    expect(mil(100).tom).toBe('neutro');
    expect(mil(90)).toMatchObject({ tom: 'atencao', numero: '90', resumo: '9% disponível' });
    expect(mil(0)).toMatchObject({ tom: 'perigo', numero: '0', resumo: 'Sem créditos' });
  });
  it('esgotado, quase esgotado, sem franquia e só avulso', () => {
    expect(creditosParaTela(saldo({ disponivelTotal: 0, percentualDisponivel: 0 }), '2026-12-21')).toMatchObject({ tom: 'perigo', resumo: 'Sem créditos' });
    expect(creditosParaTela(saldo({ disponivelTotal: 1, percentualDisponivel: 0 }), '2026-12-21')).toMatchObject({ tom: 'atencao', resumo: 'Menos de 1% disponível' });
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
  it('a tela aberta manda; sem ela, o da conversa; o que foi tirado não volta', () => {
    const ana = { id: 'a1', nome: 'Ana' };
    const beto = { id: 'b1', nome: 'Beto' };
    expect(contextoDoPedido(ana, beto, null)).toBe(ana);
    expect(contextoDoPedido(null, beto, null)).toBe(beto);
    expect(contextoDoPedido(ana, null, 'a1')).toBeNull();
    expect(contextoDoPedido(ana, beto, 'a1')).toBe(beto);
    expect(tirarPedeConversaNova('a1', ana)).toBe(true);
    expect(tirarPedeConversaNova('a1', beto)).toBe(false);
    expect(tirarPedeConversaNova('a1', null)).toBe(false);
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
      { id: 'u1', papel: 'USUARIO' as const, texto: 'Troque', criadoEm: '', alteracoes: [] },
      { id: 'm1', papel: 'ASSISTENTE' as const, texto: 'Pronto.', criadoEm: '', alteracoes: [] },
      { id: 'u2', papel: 'USUARIO' as const, texto: 'E agora?', criadoEm: '', alteracoes: [] },
      { id: 'm2', papel: 'ASSISTENTE' as const, texto: '', criadoEm: '', alteracoes: [] },
    ],
  };
  const relida = conversaRelida(c, antes);
  expect(relida[1].etapas).toEqual(['Trocou A por B']);
  expect(relida[3].texto).toBe(SEM_RESPOSTA);
  expect(pedidoChegou(c, ' E agora? ')).toBe(true);
  expect(pedidoChegou(c, 'Troque')).toBe(false);
});

it('sugestões só do que o perfil pode ver', () => {
  const ana = { id: 'a1', nome: 'Ana Souza' };
  expect(sugestoes(null, null, () => false)).toEqual([]);
  expect(sugestoes(null, null, () => true)).toHaveLength(4);
  expect(sugestoes(ana, null, () => true)).toHaveLength(4);
  expect(sugestoes(ana, null, (c) => c === 'TREINO_LER').map((s) => s.rotulo)).toEqual(['Revisar o rascunho do treino']);
  expect(sugestoes(ana, 'treino', () => true).every((s) => !/dieta|alimento/i.test(s.rotulo))).toBe(true);
  expect(sugestoes(ana, 'dieta', () => true).every((s) => !/treino|exercício/i.test(s.rotulo))).toBe(true);
});

it('a conversa flutua, vira coluna expandida e ocupa a tela onde não cabe', () => {
  const modo = (largura: number, expandida: boolean, altura = 900) => modoDaConversa({ largura, altura }, expandida);
  expect([modo(390, false), modo(390, true), modo(767, false)]).toEqual(['folha', 'folha', 'folha']);
  expect([modo(768, false), modo(1280, false), modo(3440, false)]).toEqual(['flutuante', 'flutuante', 'flutuante']);
  expect([modo(1279, true), modo(1280, true)]).toEqual(['folha', 'coluna']);
  expect([modo(1280, false, 499), modo(1280, true, 499)]).toEqual(['folha', 'coluna']);
});

it('identidade: nome, artigo e preferência', () => {
  expect(erroDoNomeDoAgente(' ')).toBe('Dê um nome ao assistente.');
  expect(erroDoNomeDoAgente('x'.repeat(31))).toContain('até 30');
  expect(erroDoNomeDoAgente('Over!')).toContain('Use só letras');
  expect(erroDoNomeDoAgente("Zé D'Ávila-2.0")).toBeNull();
  expect([comArtigo('Over'), comArtigo('Ana')]).toEqual(['o Over', 'Ana']);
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
});

it('a busca das preferências olha o texto e o assunto, sem acento', () => {
  const lista = [{ id: '1', categoria: 'TREINO' as const, texto: 'Uso 3 séries' }, { id: '2', categoria: 'DIETA' as const, texto: 'Sem lactose' }];
  expect(buscarPreferencias(lista, 'SERIES').map((p) => p.id)).toEqual(['1']);
  expect(buscarPreferencias(lista, 'dieta').map((p) => p.id)).toEqual(['2']);
  expect(buscarPreferencias(lista, '')).toHaveLength(2);
});
