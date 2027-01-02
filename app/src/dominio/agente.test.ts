import type { PropostaDoPlano, RespostaDoAgente, SaldoDoAgente } from '../api/tipos';
import {
  assistenteVisivel, alunoEmFoco, alunoFixado, ALUNO_DA_CONVERSA, contextoDaRota, conversaRelida, creditosParaTela, falhaDoEnvio, gruposDePedidos, botoesDoGuia, ALUNO_DESTA_TELA,
  modoDaConversa, pedidoChegou, quandoDaConversa, respostaPendente, saldoDepoisDaResposta, situacaoDaProposta, SEM_RESPOSTA, creditosDaResposta, distincaoDoAluno, distincoesDaLista, podePedirMudanca, TONS_DO_AGENTE, trocaDaResposta,
  podeAlterarPreferencias, podeVerPreferencias, FORCAS_DO_OVER, rotuloDaForca, semCreditoNaForca, CONVERSA_INDISPONIVEL, PEDIDO_OCULTO, RESPOSTA_OCULTA, tituloDaConversa,
  pedidoDoEnvio, podeAvaliar, TEXTO_PARADA,
} from './agente';

const saldo = (p: Partial<SaldoDoAgente> = {}): SaldoDoAgente => ({
  franquiaMensal: 200, usadosNoCiclo: 70, disponivelMensal: 130, saldoAvulso: 50, disponivelTotal: 180, percentualDisponivel: 72, renovaEm: '2027-01-01', ...p,
});
const proposta = (p: Partial<PropostaDoPlano> = {}): PropostaDoPlano => ({
  id: 'r1', tipo: 'TREINO', planoId: 'p1', alunoId: 'a1', aluno: 'Aluno Fictício', plano: 'Treino A', diferencas: [{ onde: 'A · Supino', antes: 'Séries: 3', depois: 'Séries: 4' }],
  situacao: 'ABERTA', expiraEm: '2026-12-22T15:00:00Z', alteracaoId: null, desfeita: false, ...p,
});
const resposta = (p: Partial<RespostaDoAgente> = {}): RespostaDoAgente => ({
  mensagemId: 'm1', resposta: 'Pronto.', citacoes: [], proposta: null,
  creditos: { consumidos: 3, disponivelTotal: 177, disponivelMensal: 127, saldoAvulso: 50, percentualDisponivel: 71 }, ...p,
});

it('a oferta de continuar na conversa do aluno leva o pedido e sobrevive à releitura', () => {
  const alunos = [{ id: 'a1', nome: 'Aluno Fictício', planoAtivo: null, ultimoRegistro: null, telefone: null }];
  const destino = { tela: 'COBRANCAS' as const, alunoId: null, aluno: null };
  const troca = trocaDaResposta('Ajuste o treino', resposta({ alunosSugeridos: alunos, destino }));
  expect([troca[0].oferta, troca[0].destino, troca[0].creditos]).toEqual([undefined, undefined, undefined]);
  expect(troca[1]).toMatchObject({ oferta: { alunos, pedido: 'Ajuste o treino' }, destino, creditos: 3 });
  const vazia = trocaDaResposta('Oi', resposta({ alunosSugeridos: [], destino: null, creditos: { ...resposta().creditos, consumidos: 0 } }))[1];
  expect([vazia.oferta, vazia.destino, vazia.creditos]).toEqual([undefined, undefined, undefined]);
  const c = { id: 'c1', alunoContextoId: null, forca: null, mensagens: troca.map((m) => ({ id: m.id, papel: m.papel, texto: m.texto, criadoEm: '2026-12-24T12:00:00Z', citacoes: [], proposta: null })) };
  expect(conversaRelida(c, troca)[1]).toMatchObject({ oferta: troca[1].oferta, destino });
  expect(conversaRelida({ ...c, mensagens: c.mensagens.map((m) => ({ ...m, creditos: 38 })) }, [])[1].creditos).toBe(38);
});

it('o cartão "Guardar isso?" e o que a pessoa decidiu sobrevivem à releitura', () => {
  const combinado = { secao: 'VOLUME' as const, texto: '3 séries nos isolados' };
  const troca = trocaDaResposta('Nos isolados são 3 séries', resposta({ combinado }));
  expect(troca[0].combinado).toBeUndefined();
  expect(troca[1].combinado).toEqual(combinado);
  expect(trocaDaResposta('Oi', resposta({ combinado: null }))[1].combinado).toBeUndefined();
  const c = { id: 'c1', alunoContextoId: null, forca: null, mensagens: troca.map((m) => ({ id: m.id, papel: m.papel, texto: m.texto, criadoEm: '2026-12-24T12:00:00Z', citacoes: [], proposta: null })) };
  const guardada = troca.map((m) => (m.combinado ? { ...m, combinado: { ...m.combinado, situacao: 'GUARDADO' as const } } : m));
  expect(conversaRelida(c, guardada)[1].combinado).toEqual({ ...combinado, situacao: 'GUARDADO' });
  expect(conversaRelida(c, [])[1].combinado).toBeUndefined();
});

it('o mesmo texto na mesma conversa, sem resposta, repete o id do pedido', () => {
  let n = 0;
  const novo = () => `p${++n}`;
  const primeiro = pedidoDoEnvio(null, 'c1', 'Oi', novo);
  expect(pedidoDoEnvio(primeiro, 'c1', 'Oi', novo)).toBe(primeiro);
  expect(pedidoDoEnvio(primeiro, 'c1', 'Outra', novo).pedidoId).toBe('p2');
  expect(pedidoDoEnvio(primeiro, 'c2', 'Oi', novo).pedidoId).toBe('p3');
  expect(pedidoDoEnvio(null, 'c1', 'Oi', novo).pedidoId).toBe('p4');
});

it('só se avalia o que o assistente disse, e a avaliação volta na releitura', () => {
  expect(podeAvaliar({ papel: 'ASSISTENTE', texto: 'São 3 séries' })).toBe(true);
  for (const texto of [SEM_RESPOSTA, RESPOSTA_OCULTA, TEXTO_PARADA]) expect(podeAvaliar({ papel: 'ASSISTENTE', texto })).toBe(false);
  expect(podeAvaliar({ papel: 'USUARIO', texto: 'Oi' })).toBe(false);
  const criadoEm = '2027-01-02T12:00:00Z';
  const c = { id: 'c1', alunoContextoId: null, forca: null, mensagens: [{ id: 'm1', papel: 'ASSISTENTE' as const, texto: 'Pronto.', citacoes: [], criadoEm, proposta: null, ajudou: false }] };
  expect(conversaRelida(c, [])[0].ajudou).toBe(false);
  expect(conversaRelida({ ...c, mensagens: [{ ...c.mensagens[0], ajudou: null }] }, [])[0].ajudou).toBeUndefined();
});

it('com o provedor em pausa, fica a frase do servidor e dá para repetir', () => {
  const frase = 'O Over está fora do ar. As telas funcionam normalmente.';
  expect(falhaDoEnvio({ status: 503, codigo: 'AGENTE_FORA_DO_AR' }, frase)).toEqual({ tipo: 'erro', mensagem: frase, repetir: true });
});

it('aparece só com a chave e a permissão', () => {
  expect(assistenteVisivel(true, (c) => c === 'AGENTE_USAR')).toBe(true);
  expect(assistenteVisivel(false, () => true)).toBe(false);
  expect(assistenteVisivel(true, () => false)).toBe(false);
});

describe('créditos', () => {
  it('texto e tom pelo que resta', () => {
    expect(creditosParaTela(saldo())).toEqual({ tom: 'sucesso', fracao: 0.72, numero: '180', resumo: '72% disponível', restam: 'Restam 180 de 250 créditos', renovam: 'Renovam em 01/01' });
  });
  it('verde da metade para cima, amarelo até 20%, vermelho abaixo; o arco é o que resta, e nunca 100% depois de usar', () => {
    const mil = (disponivelTotal: number) => creditosParaTela(saldo({ franquiaMensal: 1000, saldoAvulso: 0, disponivelTotal, percentualDisponivel: 100 }));
    expect(mil(1000)).toMatchObject({ tom: 'sucesso', fracao: 1, numero: '1.000', resumo: '100% disponível', restam: 'Restam 1.000 de 1.000 créditos' });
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
    expect(creditosParaTela(saldo({ disponivelTotal: 0, percentualDisponivel: 0 }))).toMatchObject({ tom: 'perigo', resumo: 'Sem créditos' });
    expect(creditosParaTela(saldo({ disponivelTotal: 1, percentualDisponivel: 0 }))).toMatchObject({ tom: 'perigo', resumo: 'Menos de 1% disponível' });
    expect(creditosParaTela(saldo({ franquiaMensal: 0, saldoAvulso: 0, disponivelTotal: 0 })).restam).toBe('A consultoria ainda não tem créditos do assistente');
    expect(creditosParaTela(saldo({ franquiaMensal: 0, saldoAvulso: 1200, disponivelTotal: 1200, percentualDisponivel: 100 }))).toMatchObject({ restam: 'Restam 1.200 de 1.200 créditos', renovam: null });
    expect([creditosDaResposta(1), creditosDaResposta(1038)]).toEqual(['1 crédito', '1.038 créditos']);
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

it('a conversa relida mantém o aluno já visto e diz quando não houve resposta', () => {
  const antes = trocaDaResposta('Troque', resposta(), { id: 'a2', nome: 'Bia' });
  const c = {
    id: 'c1', alunoContextoId: null, forca: null, mensagens: [
      { id: 'u1', papel: 'USUARIO' as const, texto: 'Troque', criadoEm: '', citacoes: [], proposta: null },
      { id: 'm1', papel: 'ASSISTENTE' as const, texto: 'Pronto.', criadoEm: '', citacoes: [], proposta: null },
      { id: 'u2', papel: 'USUARIO' as const, texto: 'E agora?', criadoEm: '', citacoes: [], proposta: null },
      { id: 'm2', papel: 'ASSISTENTE' as const, texto: '', criadoEm: '', citacoes: [], proposta: null },
    ],
  };
  const relida = conversaRelida(c, antes);
  expect(relida[1].aluno).toEqual({ id: 'a2', nome: 'Bia' });
  expect(conversaRelida(c, [], { id: 'a1', nome: 'Ana' })[1].aluno).toEqual({ id: 'a1', nome: 'Ana' });
  expect(relida[3].texto).toBe(SEM_RESPOSTA);
  expect(pedidoChegou(c, ' E agora? ')).toBe(true);
  expect(pedidoChegou(c, 'Troque')).toBe(false);
});

it('o que o acesso não permite mais vira uma frase neutra, sem o que já estava na tela e sem parecer em andamento', () => {
  const nada = { criadoEm: '2026-12-22T12:00:00Z', citacoes: [], proposta: null, oculta: true, texto: null };
  const c = { id: 'c1', alunoContextoId: null, forca: null, mensagens: [{ id: 'pedido:m1', papel: 'USUARIO' as const, ...nada }, { id: 'm1', papel: 'ASSISTENTE' as const, ...nada }] };
  const relida = conversaRelida(c, trocaDaResposta('Ver', resposta({ proposta: proposta() })));
  expect(relida.map((m) => m.texto)).toEqual([PEDIDO_OCULTO, RESPOSTA_OCULTA]);
  expect(relida[1]).toMatchObject({ proposta: null });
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
  const c = (texto: string, papel: 'USUARIO' | 'ASSISTENTE' = 'ASSISTENTE') => ({ id: 'c1', alunoContextoId: null, forca: null, mensagens: [{ id: 'm', papel, texto, criadoEm: '2026-12-22T12:00:00Z', citacoes: [], proposta: null }] });
  const depois = (s: number) => Date.parse('2026-12-22T12:00:00Z') + s * 1000;
  expect([respostaPendente(c(''), depois(30)), respostaPendente(c(''), depois(101)), respostaPendente(c('Pronto.'), depois(30)), respostaPendente(c('Oi', 'USUARIO'), depois(30))]).toEqual([true, false, false, false]);
  expect([quandoDaConversa('2026-12-22T17:05:00Z', '2026-12-22'), quandoDaConversa('2026-12-22T01:00:00Z', '2026-12-22'), quandoDaConversa('2026-11-02T12:00:00Z', '2026-12-22')])
    .toEqual(['Hoje, 14:05', 'Ontem, 22:00', '02/11/2026, 09:00']);
});

describe('grupos de pedidos da tela inicial', () => {
  const tudo = () => true;
  const chaves = (plano: 'treino' | 'dieta' | 'mobilidade' | null, pode: (c: string) => boolean) => gruposDePedidos(plano, pode).map((g) => g.chave);
  const rotulos = (pode: (c: string) => boolean) => gruposDePedidos(null, pode).flatMap((g) => g.pedidos.map((p) => p.rotulo));

  it('com tudo liberado são os seis, cada um com 2 ou 3 pedidos; só os de mudar exigem alterar', () => {
    const grupos = gruposDePedidos(null, tudo);
    expect(grupos.map((g) => g.titulo)).toEqual(['Treino', 'Dieta', 'Mudar o treino', 'Mudar a dieta', 'Biblioteca', 'Dúvidas do app']);
    expect(grupos.every((g) => g.frase && g.pedidos.length >= 2 && g.pedidos.length <= 3)).toBe(true);
    for (const g of grupos) {
      const altera = { mudarTreino: 'TREINO_ALTERAR', mudarDieta: 'DIETA_ALTERAR' }[g.chave as string];
      for (const p of g.pedidos) {
        expect(p.exige.filter((c) => !c.endsWith('_LER'))).toEqual(altera ? [altera] : []);
        expect(p.texto('Ana Souza')).toMatch(altera ? /^(Quero (trocar|ajustar)|Monte) / : /^(Resuma|Revise|Quais|Como|Onde|O que) /);
      }
    }
  });
  it('mudar o treino e a dieta: só para quem altera aquele plano', () => {
    const sem = (...codigos: string[]) => (c: string) => !codigos.includes(c);
    expect(chaves(null, sem('TREINO_ALTERAR'))).toEqual(['treino', 'dieta', 'mudarDieta', 'biblioteca', 'duvidas']);
    expect(chaves(null, sem('DIETA_ALTERAR'))).toEqual(['treino', 'dieta', 'mudarTreino', 'biblioteca', 'duvidas']);
    // Sem a biblioteca não há exercício para pôr no lugar: sobra só o ajuste.
    expect(gruposDePedidos(null, sem('BIBLIOTECA_LER')).find((g) => g.chave === 'mudarTreino')?.pedidos.map((p) => p.rotulo)).toEqual(['Ajustar séries e repetições']);
    expect([tudo, sem('TREINO_ALTERAR', 'DIETA_ALTERAR')].map(podePedirMudanca)).toEqual([true, false]);
  });
  it('no treino e na dieta, os grupos daquele plano vêm primeiro e os outros ficam na ordem', () => {
    expect(chaves('treino', tudo)).toEqual(['treino', 'mudarTreino', 'dieta', 'mudarDieta', 'biblioteca', 'duvidas']);
    expect(chaves('dieta', tudo)).toEqual(['dieta', 'mudarDieta', 'treino', 'mudarTreino', 'biblioteca', 'duvidas']);
    expect(chaves('mobilidade', tudo)).toEqual(chaves(null, tudo));
    // Sem poder ver a dieta, estar na dieta não traz o grupo de volta.
    expect(chaves('dieta', (c) => c !== 'DIETA_LER')).toEqual(['treino', 'mudarTreino', 'biblioteca', 'duvidas']);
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
  expect(botoesDoGuia('folha', false, false)).toEqual(['forca', 'fechar', 'creditos', 'novaConversa', 'mais', 'contexto', 'enviar']);
  expect(botoesDoGuia('flutuante', true, false)).toEqual(['forca', 'minimizar', 'creditos', 'novaConversa', 'mais', 'expandir', 'contexto', 'enviar']);
  expect(botoesDoGuia('coluna', true, true)).toContain('recolher');
});

it('a conversa flutua, vira coluna expandida e ocupa a tela onde não cabe', () => {
  const modo = (largura: number, expandida: boolean, altura = 900) => modoDaConversa({ largura, altura }, expandida);
  expect([modo(390, false), modo(390, true), modo(767, false)]).toEqual(['folha', 'folha', 'folha']);
  expect([modo(768, false), modo(1280, false), modo(3440, false)]).toEqual(['flutuante', 'flutuante', 'flutuante']);
  expect([modo(1279, true), modo(1280, true)]).toEqual(['folha', 'coluna']);
  expect([modo(1280, false, 499), modo(1280, true, 499)]).toEqual(['folha', 'coluna']);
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

describe('proposta de alteração', () => {
  it('a aberta vence no prazo; o que o servidor já decidiu não muda', () => {
    const prazo = Date.parse('2026-12-22T15:00:00Z');
    expect([prazo - 1, prazo].map((t) => situacaoDaProposta(proposta(), t))).toEqual(['ABERTA', 'VENCIDA']);
    expect((['APLICADA', 'RECUSADA', 'CONFLITO'] as const).map((situacao) => situacaoDaProposta(proposta({ situacao }), prazo))).toEqual(['APLICADA', 'RECUSADA', 'CONFLITO']);
  });
  it('vem na resposta e, reaberta, a conversa mostra a do servidor', () => {
    const [, daResposta] = trocaDaResposta('Mude', resposta({ proposta: proposta() }));
    const c = { id: 'c1', alunoContextoId: null, forca: null, mensagens: [{ id: 'm1', papel: 'ASSISTENTE' as const, texto: 'Veja a proposta.', criadoEm: '', citacoes: [], proposta: proposta({ situacao: 'APLICADA' }) }] };
    expect(daResposta.proposta).toEqual(proposta());
    expect(conversaRelida(c, [daResposta])[0].proposta?.situacao).toBe('APLICADA');
  });
});

describe('alunos com o mesmo nome', () => {
  const nada = { planoAtivo: null, ultimoRegistro: null, telefone: null };
  it('mostra o que separa um do outro, e do telefone só o final', () => {
    expect(distincaoDoAluno({ planoAtivo: 'Hipertrofia', ultimoRegistro: '2026-12-30', telefone: '(11) 90000-1234' }, '2027-01-01')).toBe('Em uso: Hipertrofia · Último registro em 30/12/2026 · Telefone com final 1234');
    expect(distincaoDoAluno(nada, '2027-01-01')).toBe('Sem treino em uso, registro ou telefone para mostrar');
  });
  it('na lista, só o nome repetido ganha a linha, sem contar acento, maiúscula nem espaço', () => {
    const aluno = (id: string, nome: string, telefone: string) => ({ id, nome, planoAtivo: null, ultimoRegistro: null, telefone });
    const linhas = distincoesDaLista([aluno('1', 'José Fictício', '11900000001'), aluno('2', 'jose  ficticio', '11900000002'), aluno('3', 'José', '11900000003')], '2027-01-01');
    expect([...linhas]).toEqual([['1', 'Telefone com final 0001'], ['2', 'Telefone com final 0002']]);
  });
});

describe('força do Over', () => {
  it('cada força diz o gasto à parte, e o jeito não fala de força', () => {
    expect(FORCAS_DO_OVER.map((f) => f.gasto)).toEqual(['Gasta menos créditos', 'Recomendado', 'Gasta bem mais créditos']);
    expect(TONS_DO_AGENTE.map((t) => t.rotulo)).toEqual(['Direto', 'Detalhista', 'Parceiro']);
  });
  it('três forças, sem nome de modelo na tela', () => {
    expect(FORCAS_DO_OVER.map((f) => f.rotulo)).toEqual(['Rápido', 'Equilibrado', 'Forte']);
    expect(rotuloDaForca('EQUILIBRADO')).toBe('Equilibrado');
    expect(JSON.stringify(FORCAS_DO_OVER)).not.toMatch(/haiku|sonnet|opus|claude/i);
  });
  it('sem créditos, oferece uma força menor; no Rápido não há menor', () => {
    expect(semCreditoNaForca('FORTE')).toBe('Os créditos não dão para o Forte. Escolha uma força menor ou peça menos páginas.');
    expect(semCreditoNaForca('EQUILIBRADO')).toContain('Equilibrado');
    expect(semCreditoNaForca('FORTE', 'Escolha uma força menor.')).toBe('Os créditos não dão para o Forte. Escolha uma força menor.');
    expect(semCreditoNaForca('RAPIDO')).toBeNull();
  });
});
