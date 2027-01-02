import { formularioDaMontagem, type Aparelho, type MontagemDoAparelho, type SuporteDeAnilhas } from './aparelho';
import {
  aoLigarLadosIguais, comAnilhaNaPilha, comUnidadeNoPino, contaDoPino, contaDosLados, daUltimaVez, erroDoNovoAjuste, ladosIguais, maquinaNova, maquinasDoExercicio, mesmosLados,
  montagemDaFolha, partesDaFolha, registroParaRepetir, resumoDaLinha, resumoDosAjustes, rodapeDaFolha, soOsAjustes, usaSuportes,
} from './cargaEAjustes';
import { cargaDigitada } from './cargaDigitada';
import { serie } from './exemplosDeTreino.apoioTeste';
import { situacaoDaPreenchida } from './preenchidas';
import { aplicarRascunho, type RascunhosDeSerie } from './rascunhoDaSerie';
import { repeticaoDaAnterior, repeticaoDaUltimaVez } from './repetirSerie';
import type { CargaExtra } from './unidadeDeCarga';

const nb = (t: string | null) => t?.replace(/\u00a0/g, ' ') ?? null;
const lado = (...anilhas: [number, number][]): SuporteDeAnilhas[] => [{ nome: 'Suporte 1', anilhas: anilhas.map(([kg, quantidade]) => ({ kg, quantidade })) }];
const montagem = (extra: Partial<MontagemDoAparelho> = {}): MontagemDoAparelho => ({
  aparelhoId: 'a1', apelido: 'Máquina 1', ajustes: [{ nome: 'Banco', posicao: 4, limite: null }, { nome: 'Encosto', posicao: 2, limite: null }],
  esquerdo: [], direito: [], ...extra,
});
const extra: CargaExtra = { base: { valor: 50, unidade: 'kg' }, adicional: { valor: 7.5, unidade: 'kg' }, anilhas: [{ kg: 5, quantidade: 1 }, { kg: 2.5, quantidade: 1 }] };
const emLb: CargaExtra = { base: { valor: 100, unidade: 'lb' }, adicional: { valor: 5, unidade: 'lb' } };

it('alavanca de um registro antigo: nem o cartão nem o "Repetir" levam a posição para a série nova', () => {
  const antiga = montagem({ perfil: { id: 'p5', rotulo: '5' } });
  const registro = { carga: 57.5, cargaExtra: extra, montagem: antiga, concluida: true };
  const base = { mesmaPrescricao: true, guardada: null, aparelhos: [] };
  expect(registroParaRepetir({ ...base, hoje: registro, ultima: null })!.montagem).toEqual(montagem());
  expect(registroParaRepetir({ ...base, hoje: null, ultima: registro })!.montagem).toEqual(montagem());
  const s = serie('a');
  expect(repeticaoDaAnterior(s, { ...s, uid: 'b' }, { carga: 40, repeticoes: 6, montagem: antiga }, false)!.montagem).toEqual(montagem());
  expect(repeticaoDaUltimaVez({ tipo: '', ordem: 1, carga: 40, repeticoes: 6, etapas: null, montagem: antiga }, false, null)!.montagem).toEqual(montagem());
});

it('só os ajustes: as anilhas da última vez não vêm junto do peso digitado; sem ajuste anotado, nada', () => {
  const m = soOsAjustes(montagem({ esquerdo: lado([20, 1]), direito: lado([20, 1]) }));
  expect(m).toEqual(montagem());
  expect(resumoDosAjustes(m!.ajustes)).toBe('Banco 4 · Encosto 2');
  expect(soOsAjustes(montagem({ ajustes: [], esquerdo: lado([20, 1]) }))).toBeNull();
  expect(soOsAjustes(null)).toBeNull();
});

describe('total e conta', () => {
  it('pino com e sem anilha; sem dado é "—"', () => {
    const com = contaDoPino(cargaDigitada(57.5, extra, 'kg'), 'kg');
    expect([com.numero, nb(com.total), nb(com.conta)]).toEqual(['57,5', '57,5 kg', '50 no pino + 7,5 de anilhas']);
    expect(com.mudanca).toEqual({ carga: 57.5, cargaExtra: extra, placas: null });
    expect(nb(contaDoPino(cargaDigitada(50, null, 'kg'), 'kg').conta)).toBe('50 no pino');
    expect(contaDoPino(cargaDigitada(null, null, 'kg'), 'kg')).toMatchObject({ numero: '—', total: null, conta: null, mudanca: null });
  });

  it('adicional antigo em lb fica em lb, sem conversão', () => {
    const c = cargaDigitada(47.63, emLb, 'kg');
    expect(c.adicional).toEqual({ valor: 5, unidade: 'lb' });
    expect(nb(contaDoPino(c, 'kg').conta)).toBe('100 lb no pino + 5 lb de anilhas');
    expect(contaDoPino(c, 'kg').mudanca?.cargaExtra).toEqual(emLb);
    // Trocar o kg/lb do pino não relê o número do adicional; a grade espera o valor em lb ser apagado.
    expect(comUnidadeNoPino(c, 'kg').adicional).toEqual({ valor: 5, unidade: 'lb' });
    expect(comAnilhaNaPilha(c, 2.5, 1)).toBeNull();
  });

  it('a grade: adicional digitado em kg vira um peso da lista, com o mesmo total; tirar tudo limpa', () => {
    const digitado = cargaDigitada(55, { base: { valor: 50, unidade: 'kg' }, adicional: { valor: 5, unidade: 'kg' } }, 'kg');
    const mais = comAnilhaNaPilha(digitado, 2.5, 1)!;
    expect(mais.anilhas).toEqual([{ kg: 5, quantidade: 1 }, { kg: 2.5, quantidade: 1 }]);
    expect(contaDoPino(mais, 'kg').totalKg).toBe(57.5);
    const sem = comAnilhaNaPilha(comAnilhaNaPilha(mais, 2.5, -1)!, 5, -1)!;
    expect([sem.anilhas, sem.adicional.valor, contaDoPino(sem, 'kg').totalKg]).toEqual([null, null, 50]);
    // Adicional que não é peso de anilha: a lista ficaria inválida, e o servidor recusaria.
    for (const valor of [1200, 2.275]) expect(comAnilhaNaPilha({ ...digitado, adicional: { valor, unidade: 'kg' } }, 2.5, 1)).toBeNull();
  });

  it('placas: o campo é o número de placas', () => {
    const c = contaDoPino(comAnilhaNaPilha(cargaDigitada(6, null, 'kg', 5), 2.5, 1)!, 'kg', 5);
    expect([c.totalKg, nb(c.total), nb(c.conta)]).toEqual([32.5, '6 placas + 2,5 kg', '6 placas no pino + 2,5 kg de anilhas']);
    expect(c.mudanca?.placas).toBe(6);
  });

  it('lados iguais, diferentes e um lado só', () => {
    const iguais = contaDosLados({ esquerdo: lado([20, 2]), direito: lado([20, 2]), unidade: 'kg', tipo: null });
    expect([iguais.numero, nb(iguais.conta), iguais.mudanca?.carga]).toEqual(['80', '40 de cada lado, sem contar a máquina', 80]);
    expect(nb(contaDosLados({ esquerdo: lado([20, 1]), direito: lado([15, 1]), unidade: 'kg', tipo: 'BARRA' }).conta))
      .toBe('20 à esquerda + 15 à direita, sem contar a barra');
    const um = contaDosLados({ esquerdo: lado([20, 1]), direito: [], unidade: 'kg', tipo: null });
    expect(um).toMatchObject({ numero: '—', total: null, mudanca: null });
    expect(contaDosLados({ esquerdo: lado([20, 1]), direito: [], unidade: 'kg', tipo: null, atual: { carga: 57.5, cargaExtra: extra, montagem: null } }).mudanca)
      .toEqual({ carga: 57.5, cargaExtra: null, placas: null });
  });

  it('tirar um lado de 20 + 20 tira os 40 kg da série; o peso que não veio dos lados fica', () => {
    const tirou = (carga: number, daSerie: MontagemDoAparelho | null) =>
      contaDosLados({ esquerdo: lado([20, 1]), direito: [], unidade: 'kg', tipo: null, atual: { carga, cargaExtra: null, montagem: daSerie } }).mudanca;
    expect(tirou(40, montagem({ esquerdo: lado([20, 1]), direito: lado([20, 1]) }))).toEqual({ carga: null, cargaExtra: null, placas: null });
    expect(tirou(40, montagem())).toBeNull();
    expect(tirou(45, montagem({ esquerdo: lado([20, 1]) }))).toBeNull();
    // Limpar o único lado não apaga os 45 kg que o aluno digitou.
    const limpou = contaDosLados({ esquerdo: [], direito: [], unidade: 'kg', tipo: null, atual: { carga: 45, cargaExtra: null, montagem: montagem({ esquerdo: lado([20, 1]) }) } });
    expect(rodapeDaFolha({ conta: limpou, mexeuNaCarga: true, mexeuNosAjustes: false, numero: 1 }).mudanca).toBeNull();
  });

  it('suporte vazio ou renomeado não apaga os 60 kg da série; tirar as anilhas da abertura, sim', () => {
    const vazios = { esquerdo: [{ nome: 'Suporte 1', anilhas: [] }], direito: [{ nome: 'Suporte 1', anilhas: [] }] };
    const renomeados = { esquerdo: [{ nome: 'Inferior', anilhas: [] }, { nome: 'Suporte 2', anilhas: [] }], direito: [] };
    const rodape = (antes: Pick<MontagemDoAparelho, 'esquerdo' | 'direito'>) => rodapeDaFolha({
      conta: contaDosLados({ ...renomeados, unidade: 'kg', tipo: 'BARRA', atual: { carga: 60, cargaExtra: null, montagem: null } }),
      mexeuNaCarga: !mesmosLados(renomeados, antes), mexeuNosAjustes: false, numero: 1,
    }).mudanca;
    expect(rodape(vazios)).toBeNull();
    expect(rodape({ esquerdo: lado([20, 1]), direito: lado([20, 1]) })).toEqual({ carga: null, cargaExtra: null, placas: null });
    // Com anilhas, o nome do suporte é mudança.
    expect(mesmosLados({ esquerdo: lado([20, 1]), direito: [] }, { esquerdo: [{ ...lado([20, 1])[0]!, nome: 'Inferior' }], direito: [] })).toBe(false);
  });

  it('a chave dos dois lados: nova ligada; diferente ou um lado só desligada', () => {
    expect(ladosIguais(null)).toBe(true);
    expect(ladosIguais(montagem())).toBe(true);
    expect(ladosIguais(montagem({ esquerdo: lado([20, 1]), direito: lado([20, 1]) }))).toBe(true);
    expect(ladosIguais(montagem({ esquerdo: lado([20, 1]), direito: lado([10, 2]) }))).toBe(false);
    expect(ladosIguais(montagem({ esquerdo: lado([20, 1]) }))).toBe(false);
    expect(aoLigarLadosIguais([], lado([10, 1]))).toEqual({ esquerdo: lado([10, 1]), direito: lado([10, 1]) });
    expect(usaSuportes(montagem({ esquerdo: lado([20, 1]) }))).toBe(false);
    expect(usaSuportes(montagem({ esquerdo: [{ nome: 'Inferior', anilhas: [] }] }))).toBe(true);
  });
});

describe('o que a folha mostra', () => {
  const nada = { montagem: null, extra: null };
  const base = { modalidade: 'MAQUINA', salva: nada, ultima: nada, temAparelho: true, emPlacas: false, podeExtra: true };
  const comLados = { montagem: montagem({ esquerdo: lado([20, 1]), direito: lado([20, 1]) }), extra: null };
  const comPino = { montagem: montagem(), extra };

  it('o equipamento diz onde fica o peso', () => {
    expect(partesDaFolha({ ...base, tipo: 'PILHA' })).toEqual({ aba: 'pino', equipamento: 'PILHA', pergunta: false, anilhasNaPilha: true, ajustes: true });
    expect(partesDaFolha({ ...base, tipo: 'PILHA_COM_AUXILIARES' })).toMatchObject({ aba: 'pino', equipamento: 'PILHA_COM_AUXILIARES' });
    expect(partesDaFolha({ ...base, tipo: 'BARRA', modalidade: 'LIVRE', podeExtra: false })).toMatchObject({ aba: 'anilhas', equipamento: 'BARRA', anilhasNaPilha: false });
    expect(partesDaFolha({ ...base, tipo: 'PLACAS_POR_LADO' })).toMatchObject({ aba: 'anilhas', equipamento: 'PLACAS_POR_LADO' });
    expect(partesDaFolha({ ...base, tipo: 'HALTER' })).toMatchObject({ aba: null, equipamento: 'HALTER', pergunta: false, ajustes: true });
  });

  it('sem tipo conhecido, a última vez responde; sem ela, pergunta; peso do corpo não pergunta', () => {
    expect(partesDaFolha({ ...base, tipo: null })).toMatchObject({ aba: null, equipamento: null, pergunta: true });
    expect(partesDaFolha({ ...base, tipo: null, ultima: comLados })).toMatchObject({ aba: 'anilhas', equipamento: 'PLACAS_POR_LADO', pergunta: false });
    expect(partesDaFolha({ ...base, tipo: null, ultima: comPino })).toMatchObject({ aba: 'pino', equipamento: 'PILHA', pergunta: false });
    expect(partesDaFolha({ ...base, tipo: null, modalidade: 'PESO_CORPORAL' })).toMatchObject({ aba: null, equipamento: null, pergunta: false });
  });

  it('o que está na série manda no equipamento; o da última vez não', () => {
    expect(partesDaFolha({ ...base, tipo: 'PILHA', salva: comLados })).toMatchObject({ aba: 'anilhas', equipamento: 'PLACAS_POR_LADO' });
    expect(partesDaFolha({ ...base, tipo: 'BARRA', salva: comLados })).toMatchObject({ aba: 'anilhas', equipamento: 'BARRA' });
    expect(partesDaFolha({ ...base, tipo: 'HALTER', salva: comLados }).aba).toBe('anilhas');
    expect(partesDaFolha({ ...base, tipo: 'BARRA', salva: comPino })).toMatchObject({ aba: 'pino', equipamento: 'PILHA' });
    expect(partesDaFolha({ ...base, tipo: 'PILHA_COM_AUXILIARES', salva: comPino }).equipamento).toBe('PILHA_COM_AUXILIARES');
    expect(partesDaFolha({ ...base, tipo: 'PILHA', ultima: comLados })).toMatchObject({ aba: 'pino', equipamento: 'PILHA' });
  });

  it('em placas ou sem memória de máquina: só o campo do peso, sem equipamento para trocar', () => {
    expect(partesDaFolha({ ...base, tipo: 'PILHA', emPlacas: true })).toMatchObject({ aba: 'pino', equipamento: null });
    expect(partesDaFolha({ ...base, tipo: 'BARRA', temAparelho: false })).toMatchObject({ aba: 'pino', equipamento: null, ajustes: false });
    expect(partesDaFolha({ ...base, tipo: null, temAparelho: false }).pergunta).toBe(false);
  });
});

describe('a máquina', () => {
  const aparelho = (id: string, apelido: string, exercicioId = 'x1', arquivado = false): Aparelho => ({
    id, apelido, arquivado, ultimas: { [exercicioId]: { montagem: montagem({ aparelhoId: id, apelido }), data: '2026-12-21', em: '2026-12-21T10:00:00Z' } },
  });

  it('a primeira do exercício tem o id padrao-; as outras não, contando arquivadas', () => {
    expect(maquinaNova([], 'x1', 'uid')).toEqual({ id: 'padrao-x1', apelido: 'Máquina 1' });
    expect(maquinaNova([aparelho('a9', 'Hammer', 'x2')], 'x1', 'uid')).toEqual({ id: 'padrao-x1', apelido: 'Máquina 1' });
    expect(maquinaNova([aparelho('padrao-x1', 'Máquina 1', 'x1', true)], 'x1', 'uid')).toEqual({ id: 'uid', apelido: 'Máquina 2' });
    expect(maquinaNova([aparelho('a1', 'Máquina 2')], 'x1', 'uid')).toEqual({ id: 'uid', apelido: 'Máquina 3' });
    // Escolhida que este celular ainda não conhece (veio do servidor): a nova é a segunda.
    expect(maquinaNova([], 'x1', 'uid', 'do-servidor')).toEqual({ id: 'uid', apelido: 'Máquina 2' });
    // A que só ganhou os pesos nesta folha conta: a próxima não repete o nome.
    expect(maquinaNova([{ id: 'so-pesos', apelido: 'Máquina 2', arquivado: false, ultimas: {} }], 'x1', 'uid', null, ['so-pesos'])).toEqual({ id: 'uid', apelido: 'Máquina 3' });
    expect(maquinasDoExercicio([aparelho('a1', 'A'), aparelho('a2', 'B', 'x2'), aparelho('a3', 'C', 'x1', true)], 'x1').map((a) => a.id)).toEqual(['a1']);
  });

  it('só ajuste, sem nome e sem carga, vira montagem com o nome automático; nada anotado não vira', () => {
    const nova = maquinaNova([], 'x1', 'uid');
    const vazia = formularioDaMontagem(null);
    expect(montagemDaFolha(vazia, 'pino', nova)).toEqual({ montagem: null, erros: {} });
    expect(montagemDaFolha(vazia, 'anilhas', nova)).toEqual({ montagem: null, erros: {} });
    const banco = { ...vazia, ajustes: [{ nome: 'Banco', posicao: 4, limite: null }] };
    expect(montagemDaFolha(banco, 'anilhas', nova).montagem).toEqual({
      aparelhoId: 'padrao-x1', apelido: 'Máquina 1', ajustes: [{ nome: 'Banco', posicao: 4, limite: null }], esquerdo: [], direito: [],
    });
  });
});

describe('textos', () => {
  it('a linha e os ajustes', () => {
    expect(nb(resumoDaLinha({ montagem: montagem(), cargaExtra: extra, carga: 57.5 }))).toBe('50 + 7,5 kg · Banco 4 · Encosto 2');
    expect(nb(resumoDaLinha({ montagem: montagem({ ajustes: [], esquerdo: lado([20, 2]), direito: lado([20, 2]) }), cargaExtra: null, carga: 80 })))
      .toBe('40 kg por lado');
    expect(resumoDaLinha({ montagem: null, cargaExtra: null, carga: null })).toBeNull();
    expect(resumoDosAjustes([])).toBe('Nenhum anotado');
    expect(resumoDosAjustes(montagem().ajustes, { id: 'p', rotulo: '5' })).toBe('Banco 4 · Encosto 2 · Perfil 5');
  });

  it('o rodapé: "Salvar ajustes" não grava a sugestão; "Usar" leva o número do botão', () => {
    const sugerida = contaDoPino(cargaDigitada(57.5, null, 'kg'), 'kg');
    const r = (mexeuNaCarga: boolean, mexeuNosAjustes: boolean, conta = sugerida) => rodapeDaFolha({ conta, mexeuNaCarga, mexeuNosAjustes, numero: 1 });
    expect(r(false, true)).toEqual({ rotulo: 'Salvar ajustes', mudanca: null, bloqueado: false });
    expect([nb(r(false, false).rotulo), r(false, false).mudanca?.carga]).toEqual(['Usar 57,5 kg na série 1', 57.5]);
    expect(nb(r(true, true).rotulo)).toBe('Usar 57,5 kg na série 1');
    const um = contaDosLados({ esquerdo: lado([20, 1]), direito: [], unidade: 'kg', tipo: null });
    expect(r(true, false, um)).toEqual({ rotulo: 'Usar na série 1', mudanca: null, bloqueado: false });
    expect(r(true, false, contaDoPino(cargaDigitada(null, null, 'kg'), 'kg')).mudanca).toEqual({ carga: null, cargaExtra: null, placas: null });
    const semBase = contaDoPino(comAnilhaNaPilha(cargaDigitada(null, null, 'kg'), 5, 1)!, 'kg');
    expect(r(true, false, semBase)).toMatchObject({ mudanca: null, bloqueado: true });
    expect(rodapeDaFolha({ conta: null, mexeuNaCarga: false, mexeuNosAjustes: false, numero: 1 }).rotulo).toBe('Salvar ajustes');
  });
});

describe('da última vez', () => {
  const anterior = { montagem: montagem(), cargaExtra: extra, carga: 57.5 };

  it('mostra e devolve a carga como digitada: sobre o "Repetir" ou do zero, com as repetições salva sozinha', () => {
    const d = daUltimaVez({ anterior, unidade: 'kg', podeExtra: true })!;
    expect(nb(d.texto)).toBe('50 + 7,5 kg · Banco 4 · Encosto 2');
    expect(d.mudanca).toEqual({ carga: 57.5, cargaExtra: extra, placas: null });
    // É o que a tela manda ao rascunho no "Usar".
    const usar = (antes: RascunhosDeSerie) => aplicarRascunho(antes, 'k', { montagem: d.montagem, ...d.mudanca }, '2026-12-28T10:00:00Z');
    const repetida: RascunhosDeSerie = { k: { carga: 40, repeticoes: 8, repetido: true, em: '2026-12-28T09:00:00Z' } };
    expect(situacaoDaPreenchida(repetida.k!)).toBe('REPETIDA');
    expect(situacaoDaPreenchida(usar(repetida).k!)).toBe('COMPLETA');
    const doZero = aplicarRascunho(usar({}), 'k', { repeticoes: 8 }, '2026-12-28T10:01:00Z');
    expect([situacaoDaPreenchida(doZero.k!), doZero.k!.carga, doZero.k!.cargaExtra]).toEqual(['COMPLETA', 57.5, extra]);
  });

  it('pino simples leva o peso, com ou sem máquina anotada; sem nada, sem cartão', () => {
    const d = daUltimaVez({ anterior: { montagem: montagem(), cargaExtra: null, carga: 50 }, unidade: 'kg', podeExtra: true })!;
    expect([nb(d.texto), d.mudanca?.carga]).toEqual(['50 kg · Banco 4 · Encosto 2', 50]);
    expect(nb(daUltimaVez({ anterior: { montagem: null, cargaExtra: null, carga: 50 }, unidade: 'kg', podeExtra: true })!.texto)).toBe('50 kg');
    expect(daUltimaVez({ anterior: { montagem: null, cargaExtra: null, carga: null }, unidade: 'kg', podeExtra: true })).toBeNull();
  });

  it('lados completos levam o total; um lado só leva a carga anterior', () => {
    const dois = montagem({ ajustes: [], esquerdo: lado([20, 1]), direito: lado([20, 1]) });
    expect(daUltimaVez({ anterior: { montagem: dois, cargaExtra: null, carga: 40 }, unidade: 'kg', podeExtra: true })!.mudanca?.carga).toBe(40);
    const um = montagem({ ajustes: [], esquerdo: lado([20, 1]) });
    expect(daUltimaVez({ anterior: { montagem: um, cargaExtra: null, carga: 45 }, unidade: 'kg', podeExtra: true })!.mudanca?.carga).toBe(45);
  });

  it('em placas vale o peso em kg nas placas de agora; o que não fecha não vira carga', () => {
    const em = (montagemAnterior: MontagemDoAparelho, cargaExtra: CargaExtra | null, carga: number, pesoDaPlacaKg: number) =>
      daUltimaVez({ anterior: { montagem: montagemAnterior, cargaExtra, carga }, unidade: 'kg', pesoDaPlacaKg, podeExtra: true })!;
    // 30 kg foram 6 placas de 5 kg; com a placa de 10 kg hoje são 3, não 6.
    expect(em(montagem(), null, 30, 10).mudanca).toEqual({ carga: 30, cargaExtra: null, placas: 3 });
    expect(em(montagem(), null, 30, 20).mudanca).toBeNull();
    expect(nb(em(montagem(), extra, 57.5, 20).texto)).toBe('Banco 4 · Encosto 2');
    const dois = montagem({ ajustes: [], esquerdo: lado([20, 1]), direito: lado([20, 1]) });
    expect(daUltimaVez({ anterior: { montagem: dois, cargaExtra: null, carga: 40 }, unidade: 'kg', pesoDaPlacaKg: 5, podeExtra: true })).toBeNull();
  });
});

describe('registroParaRepetir', () => {
  const aparelho = (id: string, arquivado = false): Aparelho => ({ id, apelido: id, arquivado, ultimas: {} });
  const extra: CargaExtra = { base: { valor: 50, unidade: 'kg' }, adicional: { valor: 7.5, unidade: 'kg' } };
  const ultima = { carga: 57.5, cargaExtra: extra, montagem: montagem() };

  it('montagem, extra e carga saem do mesmo registro', () => {
    const hoje = { carga: 60, montagem: montagem({ aparelhoId: 'a2' }), concluida: true };
    const r = registroParaRepetir({ hoje, mesmaPrescricao: true, ultima, guardada: null, aparelhos: [] })!;
    expect([r.montagem?.aparelhoId, r.cargaExtra, r.carga, r.deHoje]).toEqual(['a2', null, 60, true]);
  });

  it('aquecimento de 20 kg ou série não concluída não vira carga: vale a última vez; sem ela, só máquina e ajustes', () => {
    const lados = { esquerdo: lado([10, 1]), direito: lado([10, 1]) };
    const hoje = { carga: 20, montagem: montagem({ aparelhoId: 'a2', ...lados }), concluida: true };
    const guardada = montagem({ aparelhoId: 'a2', ...lados });
    for (const caso of [{ hoje, mesmaPrescricao: false }, { hoje: { ...hoje, concluida: false }, mesmaPrescricao: true }]) {
      expect(registroParaRepetir({ ...caso, ultima, guardada, aparelhos: [] })).toEqual({ montagem: montagem(), cargaExtra: extra, carga: 57.5, deHoje: false });
      for (const daMemoria of [guardada, null]) {
        expect(registroParaRepetir({ ...caso, ultima: { carga: 70 }, guardada: daMemoria, aparelhos: [] })).toEqual({ montagem: montagem({ aparelhoId: 'a2' }), cargaExtra: null, carga: null, deHoje: false });
      }
    }
  });

  it('peso simples de hoje não passa na frente da última vez; sem montagem nela, vale a guardada, sem carga', () => {
    expect(registroParaRepetir({ hoje: { carga: 60, concluida: true }, mesmaPrescricao: true, ultima, guardada: null, aparelhos: [] })).toMatchObject({ carga: 57.5, deHoje: false });
    expect(registroParaRepetir({ hoje: null, mesmaPrescricao: false, ultima: { carga: 70 }, guardada: montagem(), aparelhos: [] })).toMatchObject({ montagem: { aparelhoId: 'a1' }, carga: null });
    expect(registroParaRepetir({ hoje: null, mesmaPrescricao: false, ultima: { carga: 70 }, guardada: null, aparelhos: [] })).toMatchObject({ montagem: null, carga: 70 });
    expect(registroParaRepetir({ hoje: null, mesmaPrescricao: false, ultima: { carga: 70, etapas: [] }, guardada: null, aparelhos: [] })).toBeNull();
  });

  it('máquina arquivada não volta, nem pela série anterior de hoje', () => {
    const r = registroParaRepetir({ hoje: { carga: 60, montagem: montagem(), concluida: true }, mesmaPrescricao: true, ultima: { carga: 70, montagem: montagem() }, guardada: null, aparelhos: [aparelho('a1', true)] });
    expect(r).toEqual({ montagem: null, cargaExtra: null, carga: 70, deHoje: false });
  });
});

it('"Outro ajuste" só entra com nome e posição, até o teto de ajustes da máquina', () => {
  expect(erroDoNovoAjuste({ nome: '  ', posicao: 3 }, 0)?.campo).toBe('nome');
  expect(erroDoNovoAjuste({ nome: 'Rolo do pé', posicao: null }, 0)?.campo).toBe('posicao');
  expect(erroDoNovoAjuste({ nome: 'Rolo do pé', posicao: 0 }, 5)).toBeNull();
  expect(erroDoNovoAjuste({ nome: 'Rolo do pé', posicao: 3 }, 6)?.erro).toBe('Cada máquina guarda até 6 ajustes. Remova um antes.');
});
