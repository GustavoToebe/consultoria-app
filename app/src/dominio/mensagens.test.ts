import type { ConversaResumo, MensagemDaConversa } from '../api/tipos';
import {
  autorDaMensagem, conexaoNaTela, devolverAoRascunho, filtrosDasConversas, juntarMensagens, juntarPrimeiraPagina, juntarProximaPagina, linhaDaPessoa,
  linhasDaConversa, linkParaOCelular, motivoDoEnvio, nomeDaConversa, nomeNoCirculo, previaDaConversa, quandoFoi, respostaLivreAte, temNumeroConectado,
  trocarNaLista,
} from './mensagens';

const HOJE = '2026-12-29';
const conversa = (id: string, em: string, extra: Partial<ConversaResumo> = {}): ConversaResumo => ({
  id, nome: `Pessoa ${id}`, telefone: '5545900001234', vinculo: 'ALUNO', alunoId: null, inscricaoId: null, previa: null, ultimaMensagemEm: em, naoLidas: 0, arquivada: false, respostaLivreAte: null, sugestoes: [], ...extra,
});
const msg = (id: string, em: string, extra: Partial<MensagemDaConversa> = {}): MensagemDaConversa => ({
  id, idDoAparelho: null, origem: 'CONTATO', tipo: 'TEXTO', situacao: 'RECEBIDA', motivo: null, texto: id, autorId: null, autorNome: null, respondeA: null, importada: false,
  enviadaEm: em, editadaEm: null, apagadaEm: null, ...extra,
});
const ids = (l: { id: string }[]) => l.map((x) => x.id).join('');

describe('a lista', () => {
  const a = conversa('a', '2026-12-29T15:00:00Z');
  const b = conversa('b', '2026-12-29T14:00:00Z');
  const c = conversa('c', '2026-12-29T13:00:00Z');
  const d = conversa('d', '2026-12-29T12:00:00Z');

  it('a primeira página relida troca o começo e mantém as páginas mais antigas já abertas, com o cursor delas', () => {
    const aberta = juntarProximaPagina(juntarPrimeiraPagina(null, { conversas: [a, b], proximoCursor: 'p2' }, null), { conversas: [c, d], proximoCursor: 'p3' });
    expect(ids(aberta.conversas)).toBe('abcd');
    const c2 = { ...c, ultimaMensagemEm: '2026-12-29T16:00:00Z' };
    const relida = juntarPrimeiraPagina(aberta, { conversas: [c2, a], proximoCursor: 'x' }, null);
    expect(ids(relida.conversas)).toBe('cabd');
    expect(relida.cursor).toBe('p3');
  });

  it('o que saiu do filtro some, menos a conversa aberta', () => {
    const atual = { conversas: [a, b, c], cursor: null };
    expect(ids(juntarPrimeiraPagina(atual, { conversas: [b], proximoCursor: null }, null).conversas)).toBe('b');
    expect(ids(juntarPrimeiraPagina(atual, { conversas: [b], proximoCursor: null }, 'a').conversas)).toBe('ab');
    expect(ids(juntarPrimeiraPagina(atual, { conversas: [], proximoCursor: null }, 'c').conversas)).toBe('c');
  });

  it('a conversa trocada muda de lugar; a que não está na lista não entra', () => {
    const lista = { conversas: [a, b], cursor: null };
    expect(ids(trocarNaLista(lista, { ...b, ultimaMensagemEm: '2026-12-29T18:00:00Z' }).conversas)).toBe('ba');
    expect(trocarNaLista(lista, c)).toBe(lista);
  });

  it('nome, telefone, prévia e hora', () => {
    expect(nomeDaConversa(a)).toBe('Pessoa a');
    expect(nomeDaConversa({ nome: null, telefone: '5545900001234' })).toBe('(45) 90000-1234');
    expect(nomeDaConversa({ nome: ' ', telefone: null })).toBe('Pessoa sem nome');
    expect([nomeNoCirculo(a), nomeNoCirculo({ nome: null, telefone: '5545900001234' }), nomeNoCirculo({ nome: null, telefone: '351912345678' })]).toEqual(['Pessoa a', '4 5', null]);
    expect(linhaDaPessoa(a)).toBe('Aluno · (45) 90000-1234');
    expect(linhaDaPessoa({ ...a, nome: null, vinculo: 'SEM_CADASTRO' })).toBe('Sem cadastro');
    expect(linkParaOCelular(a)).toBe('https://wa.me/5545900001234');
    expect(linkParaOCelular({ telefone: '351912345678' })).toBe('https://wa.me/351912345678');
    expect(linkParaOCelular({ telefone: null })).toBeNull();
    const previa = (p: Partial<NonNullable<ConversaResumo['previa']>>) => previaDaConversa({ previa: { tipo: 'TEXTO', texto: 'oi\ntudo?', daConsultoria: false, apagada: false, ...p } });
    expect(previa({})).toBe('oi tudo?');
    expect(previa({ daConsultoria: true })).toBe('Você: oi tudo?');
    expect(previa({ tipo: 'AUDIO', texto: null })).toBe('Áudio');
    expect(previa({ tipo: 'IMAGEM', texto: 'almoço' })).toBe('Foto: almoço');
    expect(previa({ apagada: true, texto: null })).toBe('Mensagem apagada');
    // 02:30 UTC ainda é o dia anterior em Brasília.
    expect(quandoFoi('2026-12-29T11:42:00Z', HOJE)).toBe('08:42');
    expect(quandoFoi('2026-12-29T02:30:00Z', HOJE)).toBe('Ontem');
    expect(quandoFoi('2026-12-20T12:00:00Z', HOJE)).toBe('20/12');
    expect(quandoFoi('2025-12-20T12:00:00Z', HOJE)).toBe('20/12/2025');
  });

  it('o filtro Interessados só existe para quem vê inscrições', () => {
    expect(filtrosDasConversas(false).map((f) => f.valor)).toEqual(['TODAS', 'NAO_LIDAS', 'ALUNOS', 'SEM_CADASTRO']);
    expect(filtrosDasConversas(true).map((f) => f.valor)).toContain('INTERESSADOS');
  });

  it('o filtro Escondidas só existe para quem responde (é quem esconde e traz de volta)', () => {
    expect(filtrosDasConversas(true).map((f) => f.valor)).not.toContain('ESCONDIDAS');
    expect(filtrosDasConversas(false, true).map((f) => f.valor).at(-1)).toBe('ESCONDIDAS');
  });

  it('a conexão normal é só o selo; o que pede ação vira aviso', () => {
    expect(conexaoNaTela('CONECTADA')).toEqual({ selo: { texto: 'Conectado', tipo: 'sucesso' } });
    expect(conexaoNaTela('DESCONECTADA').aviso?.tom).toBe('perigo');
    expect(conexaoNaTela('ATENCAO').aviso?.tom).toBe('atencao');
    expect(conexaoNaTela('SUSPENSA').selo).toBeUndefined();
    expect(conexaoNaTela('SUSPENSA').aviso?.titulo).toBe('Conta suspensa');
    expect(conexaoNaTela(undefined)).toEqual({});
  });
});

describe('a conversa', () => {
  const m1 = msg('1', '2026-12-28T12:00:00Z');
  // O instante sem fração vem depois do que tem fração quando comparado como texto.
  const m2 = msg('2', '2026-12-29T12:00:00.5Z');
  const m3 = msg('3', '2026-12-29T12:00:01Z');

  it('junta pelo id, em ordem, e troca a que mudou', () => {
    expect(ids(juntarMensagens([m1, m3], [m2]))).toBe('123');
    expect(juntarMensagens([m1, m2], [{ ...m2, texto: 'editada' }])[1].texto).toBe('editada');
  });

  it('mensagem antiga que só mudou de situação não abre buraco no histórico', () => {
    expect(ids(juntarMensagens([m2, m3], [m1], true))).toBe('23');
    expect(ids(juntarMensagens([m2, m3], [m1]))).toBe('123');
  });

  it('separa os dias, põe os envios sem resposta no fim e não repete o que o servidor já confirmou', () => {
    const envio = { idDoAparelho: 'u1', texto: 'saindo', criadoEm: '2026-12-29T13:00:00Z', falhou: false };
    const linhas = linhasDaConversa([m1, m2], [envio], HOJE);
    expect(linhas.map((l) => (l.tipo === 'dia' ? l.rotulo : l.mensagem.texto))).toEqual(['Ontem', '1', 'Hoje', '2', 'saindo']);
    expect(linhas.at(-1)).toMatchObject({ chave: 'u1', noAparelho: true, mensagem: { situacao: 'ENVIANDO' } });
    const confirmada = msg('9', '2026-12-29T13:00:00Z', { origem: 'APP', idDoAparelho: 'u1', situacao: 'ENVIADA', texto: 'saindo' });
    const depois = linhasDaConversa([m1, m2, confirmada], [envio], HOJE);
    expect(depois).toHaveLength(linhas.length);
    expect(depois.at(-1)).toMatchObject({ chave: 'u1', noAparelho: false });
    expect(linhasDaConversa([], [{ ...envio, falhou: true }], HOJE).at(-1)).toMatchObject({ mensagem: { situacao: 'NAO_ENVIADA', motivo: 'SEM_RESPOSTA' } });
  });

  it('a reação vai no balão dela, a última vale, sem emoji sai; sem o balão na tela vira linha', () => {
    const reacao = (id: string, texto: string | null, respondeA: string) => msg(id, `2026-12-29T14:00:0${id}Z`, { tipo: 'REACAO', texto, respondeA });
    const balao = (l: ReturnType<typeof linhasDaConversa>) => l.filter((x) => x.tipo === 'mensagem');
    expect(balao(linhasDaConversa([m2, reacao('5', '👍', '2'), reacao('6', '🙏', '2')], [], HOJE))).toMatchObject([{ reacoes: ['🙏'] }]);
    expect(balao(linhasDaConversa([m2, reacao('5', '👍', '2'), reacao('6', null, '2')], [], HOJE))).toMatchObject([{ reacoes: [] }]);
    expect(balao(linhasDaConversa([m2, reacao('5', '👍', 'x')], [], HOJE))).toHaveLength(2);
  });

  it('a citação mostra o que foi respondido', () => {
    const linhas = linhasDaConversa([m2, msg('3', '2026-12-29T12:00:01Z', { respondeA: '2' })], [], HOJE);
    expect(linhas.at(-1)).toMatchObject({ citada: '2' });
  });

  it('o motivo do envio nunca mostra o código da Meta', () => {
    expect(motivoDoEnvio({ situacao: 'NAO_ENVIADA', motivo: 'META_131047' })).toBe('O WhatsApp recusou o envio.');
    expect(motivoDoEnvio({ situacao: 'NAO_ENVIADA', motivo: 'DEMOROU' })).toBe('Demorou demais na fila e não saiu.');
    expect(motivoDoEnvio({ situacao: 'NAO_ENVIADA', motivo: 'SUSPENSA' })).toBe('A conta da consultoria está suspensa.');
    expect(motivoDoEnvio({ situacao: 'CONFERIR', motivo: null })).toContain('Pode ter chegado');
    expect(motivoDoEnvio({ situacao: 'LIDA', motivo: null })).toBeNull();
  });

  it('quem escreveu só aparece quando não é quem está lendo', () => {
    const app = { origem: 'APP' as const, autorId: 'u1', autorNome: 'Carla' };
    expect(autorDaMensagem(app, 'u1')).toBeNull();
    expect(autorDaMensagem(app, 'u2')).toBe('Carla');
    expect(autorDaMensagem({ ...app, origem: 'CELULAR' }, 'u1')).toBe('Pelo celular');
    expect(autorDaMensagem({ ...app, origem: 'AVISO' }, 'u1')).toBe('Aviso automático');
  });

  it('a resposta livre vence com a tela aberta', () => {
    const agora = Date.parse('2026-12-29T12:00:00Z');
    expect(respostaLivreAte('2026-12-29T21:42:00Z', agora)).toBe('hoje, 18:42');
    expect(respostaLivreAte('2026-12-30T11:42:00Z', agora)).toBe('amanhã, 08:42');
    expect(respostaLivreAte('2026-12-29T12:00:00Z', agora)).toBeNull();
    expect(respostaLivreAte(null, agora)).toBeNull();
  });

  it('o texto recusado volta sem apagar o que foi digitado depois', () => {
    expect(devolverAoRascunho('oi', '')).toBe('oi');
    expect(devolverAoRascunho('oi', 'tudo?')).toBe('oi\ntudo?');
  });
});

test('só há número conectado com a conexão de pé; sem saber, não há', () => {
  for (const s of ['CONECTADA', 'TRAZENDO', 'ATENCAO'] as const) expect(temNumeroConectado(s)).toBe(true);
  for (const s of ['NAO_CONECTADA', 'CONECTANDO', 'DESCONECTADA', 'ERRO', 'SUSPENSA', undefined] as const) expect(temNumeroConectado(s)).toBe(false);
});
