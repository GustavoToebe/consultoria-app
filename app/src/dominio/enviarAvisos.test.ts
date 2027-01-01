import type { EntregaDeAutomacao } from '../api/automacoes';
import { conferirComAFila, enviarUmPorUm, lerFilaInteira, porMotivo, resultadoVazio, separarParaEnviar, textoDosEnviados, type AvisoParaEnviar } from './enviarAvisos';

const entrega = (id: string, parte: Partial<EntregaDeAutomacao> = {}): EntregaDeAutomacao => ({
  id, alunoId: `a-${id}`, aluno: `Aluno ${id}`, telefone: null, regra: 'Aluno sem treinar', evento: 'SEM_TREINO', situacao: 'PENDENTE', motivo: null,
  texto: `Oi, ${id}!`, criadaEm: '2026-10-18T12:00:00Z', enviadaEm: null, aguardaEquipe: false, respostas: [], ...parte,
});
const aviso = (id: string): AvisoParaEnviar => ({ id, aluno: `Aluno ${id}`, regra: 'Aluno sem treinar', texto: `Oi, ${id}!`, doServidor: `Oi, ${id}!` });
const erro = (status: number, codigo = 'X') => ({ status, codigo });

describe('separar quem vai e quem fica de fora', () => {
  it('ficam de fora, com o motivo, a resposta do aluno, o que já foi aberto no WhatsApp e a mensagem em branco', () => {
    const r = separarParaEnviar([
      entrega('1'), entrega('2', { situacao: 'ENVIADA', aguardaEquipe: true }), entrega('3'), entrega('4'),
    ], ['3'], new Map([['4', { doServidor: 'Oi, 4!', texto: '  ' }]]));
    expect(r.vao.map((a) => a.id)).toEqual(['1']);
    expect(r.fora.map((f) => [f.aluno, f.motivo])).toEqual([
      ['Aluno 2', 'Resposta do aluno: responda na conversa.'],
      ['Aluno 3', 'Você já abriu este aviso no WhatsApp.'],
      ['Aluno 4', 'A mensagem está em branco.'],
    ]);
  });

  it('leva o texto que o treinador editou no cartão, mas não a edição de um texto que o servidor já trocou', () => {
    const editados = new Map([['1', { doServidor: 'Oi, 1!', texto: ' Oi, mudei! ' }], ['2', { doServidor: 'texto antigo', texto: 'edição antiga' }]]);
    const { vao } = separarParaEnviar([entrega('1'), entrega('2')], [], editados);
    expect(vao.map((a) => [a.texto, a.doServidor])).toEqual([['Oi, mudei!', 'Oi, 1!'], ['Oi, 2!', 'Oi, 2!']]);
  });
});

describe('ler a fila inteira', () => {
  const paginar = (itens: EntregaDeAutomacao[], tamanho: number) => (p: number) => Promise.resolve({ itens: itens.slice(p * tamanho, (p + 1) * tamanho), total: itens.length });

  it('junta todas as páginas', async () => {
    const itens = Array.from({ length: 7 }, (_, i) => entrega(String(i)));
    expect(await lerFilaInteira(paginar(itens, 3))).toHaveLength(7);
    expect(await lerFilaInteira(paginar([], 3))).toEqual([]);
  });

  it('a fila que anda no meio da leitura é lida de novo, sem repetir nem perder aviso', async () => {
    const antes = Array.from({ length: 4 }, (_, i) => entrega(String(i)));
    const depois = [entrega('novo'), ...antes];
    let leituras = 0;
    const lida = await lerFilaInteira((p) => paginar(leituras++ === 0 ? antes : depois, 2)(p));
    expect(lida.map((e) => e.id).sort()).toEqual(['0', '1', '2', '3', 'novo']);
  });
  it('o aviso que sai no meio da leitura não faz pular o seguinte, mesmo com o total batendo no fim', async () => {
    const antes = Array.from({ length: 5 }, (_, i) => entrega(String(i)));
    let pedidos = 0;
    const lida = await lerFilaInteira((p) => paginar(pedidos++ === 0 ? antes : antes.slice(1), 2)(p));
    expect(lida.map((e) => e.id).sort()).toEqual(['1', '2', '3', '4']);
  });
});

describe('conferir com a fila na hora de enviar', () => {
  it('o que saiu e o que voltou com o mesmo id e outro texto não vão; o novo que chegou não entra', () => {
    const r = conferirComAFila([aviso('1'), aviso('2'), aviso('3')], [entrega('1'), entrega('3', { texto: 'Outro texto' }), entrega('4')], new Set());
    expect(r.enviar.map((a) => a.id)).toEqual(['1']);
    expect(r.fora.map((f) => [f.id, f.motivo])).toEqual([
      ['2', 'Saiu da fila enquanto a lista estava aberta.'],
      ['3', 'A mensagem mudou enquanto a lista estava aberta. Revise a nova na fila.'],
    ]);
  });

  it('o que ficou sem resposta e saiu da fila pode ter chegado: diz isso em vez de falhar', () => {
    const r = conferirComAFila([aviso('1')], [], new Set(['1']));
    expect(r.fora[0].motivo).toBe('Saiu da fila: pode ter sido enviado na primeira tentativa. Confira no Histórico.');
  });
});

describe('enviar um por um', () => {
  const rodar = async (respostas: Record<string, unknown>, ids: string[], parar = () => false, semResposta = new Set<string>()) => {
    const pedidos: string[] = [];
    const r = await enviarUmPorUm(ids.map(aviso), {
      enviar: (a) => { pedidos.push(a.id); return respostas[a.id] ? Promise.reject(respostas[a.id]) : Promise.resolve(); },
      parar, semResposta, aoAndar: () => undefined,
    });
    return { r, pedidos };
  };

  it('um erro do servidor não segura os outros; só a falha pode ser tentada de novo', async () => {
    const { r, pedidos } = await rodar({ 2: erro(500), 3: erro(409, 'AVISO_NAO_VALE_MAIS'), 4: erro(409, 'AVISO_RESOLVIDO'), 5: erro(404) }, ['1', '2', '3', '4', '5', '6']);
    expect(pedidos).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(r.enviados).toBe(2);
    expect(r.falhas.map((f) => f.aviso.id)).toEqual(['2']);
    expect(r.fora.map((f) => f.motivo)).toEqual([
      'Não vale mais: o aluno voltou a treinar, saiu do público ou está sem acesso ao app.', 'Já tinha sido resolvido antes deste envio.', 'Saiu da fila enquanto a lista estava aberta.',
    ]);
  });

  it.each([[0], [401], [403], [429], [502], [503], [504]])('status %s interrompe: o resto não é pedido e fica para tentar de novo', async (status) => {
    const { r, pedidos } = await rodar({ 2: erro(status) }, ['1', '2', '3']);
    expect(pedidos).toEqual(['1', '2']);
    expect(r.enviados).toBe(1);
    expect(r.falhas.map((f) => f.aviso.id)).toEqual(['2', '3']);
    expect(r.falhas[1].motivo).toBe('Não chegou a ser enviado.');
  });

  it('marca como sem resposta só o que pode ter chegado ao servidor', async () => {
    const { r } = await rodar({ 1: erro(500), 2: erro(403) }, ['1', '2', '3']);
    expect([...r.semResposta]).toEqual(['1']);
    const caiu = await rodar({ 1: erro(0) }, ['1', '2']);
    expect([...caiu.r.semResposta]).toEqual(['1']);
  });

  it('na nova tentativa, "já resolvido" depois de ficar sem resposta não é culpa de outra pessoa', async () => {
    const { r } = await rodar({ 1: erro(409, 'AVISO_RESOLVIDO') }, ['1'], undefined, new Set(['1']));
    expect(r.fora[0].motivo).toMatch(/pode ter sido enviado na primeira tentativa/);
    expect(r.falhas).toEqual([]);
  });

  it('a dúvida da tentativa anterior continua no que nem foi pedido de novo', async () => {
    const { r } = await rodar({ 1: erro(0) }, ['1', '2', '3'], undefined, new Set(['3']));
    expect([...r.semResposta]).toEqual(['1', '3']);
  });

  it('parar deixa o que falta para tentar de novo', async () => {
    let n = 0;
    const { r, pedidos } = await rodar({}, ['1', '2', '3'], () => n++ >= 1);
    expect(pedidos).toEqual(['1']);
    expect(r.falhas.map((f) => f.aviso.id)).toEqual(['2', '3']);
  });
});

it('diz quantos foram', () => {
  expect(textoDosEnviados(0)).toBe('Nenhum aviso foi enviado.');
  expect(textoDosEnviados(1)).toBe('1 aviso enviado.');
  expect(textoDosEnviados(8)).toBe('8 avisos enviados.');
  expect(resultadoVazio().falhas).toEqual([]);
});

it('junta os alunos do mesmo motivo', () => {
  expect(porMotivo([{ aluno: 'Ana', motivo: 'x' }, { aluno: 'Bia', motivo: 'y' }, { aluno: 'Caio', motivo: 'x' }])).toEqual([{ motivo: 'x', alunos: ['Ana', 'Caio'] }, { motivo: 'y', alunos: ['Bia'] }]);
});
