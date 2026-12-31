import type { ItemParaFazer, RetornoInscricao } from '../api/inscricoesTipos';
import {
  chamarDeNovoDaTela, detalheDoParaFazer, motivoDeChamarDeNovo, ofertasDaResposta, retornoDoContato, seloDosPrimeirosPassos, textoDeTentativas,
} from './atendimentoDoDia';
import { textoDoEvento } from './inscricoes';

const HOJE = '2026-10-19';
const AGORA = new Date('2026-10-19T15:00:00Z');
const item = (extra: Partial<ItemParaFazer>): ItemParaFazer => ({
  inscricaoId: 'i1', nome: 'Pessoa Fictícia', whatsapp: '(11) 98765-4321', situacao: 'NOVA', versao: 1, motivo: 'NOVA_SEM_CONTATO', acao: 'ABRIR_WHATSAPP',
  ultimaAtividadeEm: '2026-10-19T12:00:00Z', retornoId: null, retornoData: null, retornoDescricao: null, responsavelId: null, responsavelNome: null,
  motivoEncerramento: null, chamarDeNovoEm: null, ...extra,
});
const retorno = (id: string, data: string, extra: Partial<RetornoInscricao> = {}): RetornoInscricao => ({
  id, descricao: 'Ligar', data, responsavelId: null, responsavelNome: null, concluidoEm: null, concluidoPorNome: null, criadoEm: '2026-10-01T12:00:00Z', versao: 1, ...extra,
});

test('a frase da fila diz o combinado, a última atividade ou por que tinha desistido', () => {
  expect(detalheDoParaFazer(item({ motivo: 'RETORNO_ATRASADO', retornoData: '2026-10-16', retornoDescricao: 'Ligar' }), HOJE, AGORA)).toBe('Há 3 dias: Ligar');
  expect(detalheDoParaFazer(item({ motivo: 'RETORNO_HOJE', retornoData: HOJE, retornoDescricao: 'Ligar' }), HOJE, AGORA)).toBe('Hoje: Ligar');
  expect(detalheDoParaFazer(item({}), HOJE, AGORA)).toMatch(/^Última atividade: Hoje, \d\d:00$/);
  expect(detalheDoParaFazer(item({ motivo: 'CHAMAR_DE_NOVO', motivoEncerramento: 'PRECO' }), HOJE, AGORA)).toBe('Tinha desistido: Preço');
});

test('tentativas: singular, plural e nada em zero', () => {
  expect([0, 1, 2].map(textoDeTentativas)).toEqual([null, '1 tentativa sem resposta', '2 tentativas sem resposta']);
});

test('depois do contato: vale o retorno pendente mais antigo até hoje; concluído e futuro não', () => {
  const retornos = [retorno('futuro', '2026-10-20'), retorno('hoje', HOJE), retorno('velho', '2026-10-10'), retorno('feito', '2026-10-01', { concluidoEm: '2026-10-02T12:00:00Z' })];
  expect(retornoDoContato(retornos, HOJE)?.id).toBe('velho');
  expect(retornoDoContato([retornos[0], retornos[3]], HOJE)).toBeNull();
  expect(ofertasDaResposta({ situacao: 'NOVA', retornos: [] }, HOJE)).toEqual({ emContato: true, retorno: null });
  expect(ofertasDaResposta({ situacao: 'EM_CONTATO', retornos }, HOJE)).toMatchObject({ emContato: false, retorno: { id: 'velho' } });
});

test('primeiros passos: só o próximo que falta; sem dado ou sem passo que se aplique, nada', () => {
  expect(seloDosPrimeirosPassos(null)).toBeNull();
  expect(seloDosPrimeirosPassos({ passos: [], proximo: null })).toBeNull();
  expect(seloDosPrimeirosPassos({ passos: [{ passo: 'ANAMNESE_RESPONDIDA', feito: false }], proximo: 'ANAMNESE_RESPONDIDA' })).toEqual({ texto: 'Falta a anamnese', tipo: 'atencao' });
  expect(seloDosPrimeirosPassos({ passos: [{ passo: 'PRIMEIRO_TREINO', feito: true }], proximo: null })).toEqual({ texto: 'Tudo pronto', tipo: 'sucesso' });
});

test('chamar de novo em: opcional, de amanhã até 179 dias', () => {
  expect(chamarDeNovoDaTela('', HOJE)).toEqual({ data: null, erro: null });
  expect(chamarDeNovoDaTela('20/10/2026', HOJE)).toEqual({ data: '2026-10-20', erro: null });
  expect(chamarDeNovoDaTela('16/04/2027', HOJE)).toEqual({ data: '2027-04-16', erro: null });
  const fora = 'Use uma data entre 20/10/2026 e 16/04/2027.';
  expect(chamarDeNovoDaTela('19/10/2026', HOJE)).toEqual({ data: null, erro: fora });
  expect(chamarDeNovoDaTela('17/04/2027', HOJE)).toEqual({ data: null, erro: fora });
  expect(chamarDeNovoDaTela('31/02/2027', HOJE)).toEqual({ data: null, erro: 'Data inválida.' });
  expect(motivoDeChamarDeNovo('2026-10-19')).toBe('Combinado chamar de novo em 19/10/2026');
});

test('o contato vira uma linha do histórico, com o canal e o resultado', () => {
  const base = { tipo: 'CONTATO' as const, motivo: null, detalhe: null };
  expect(textoDoEvento({ ...base, de: 'WHATSAPP', para: 'NAO_RESPONDEU' })).toBe('WhatsApp: não respondeu');
  expect(textoDoEvento({ ...base, de: 'PRESENCIAL', para: 'RESPONDEU' })).toBe('Conversa presencial: respondeu');
});
