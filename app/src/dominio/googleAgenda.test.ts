import type { Compromisso } from '../api/agendaTipos';
import type { MudancaGoogleAgenda } from '../api/tipos';
import { podeArrastar } from './agendaArraste';
import { itemDeCompromisso } from './agendaCalendario';
import {
  aplicacaoDaMudanca, avisoAoAplicar, cartaoDaSituacao, falhaDasOutras, limiteDasOutras, linhasDaMudanca, marcarDoGoogle, outrasLigadas, retornoDoGoogle, situacaoNaAgenda, textoDasPendencias, VOLTOU_SEM_RESPOSTA,
} from './googleAgenda';

const HOJE = '2026-12-29';
const AGORA = new Date('2026-12-29T12:00:00Z');

const COMPROMISSO: Compromisso = {
  id: 'c1', tipo: 'CONSULTA', responsavelId: 'r1', responsavelNome: 'Treinador Fictício', inicio: '2027-01-08T12:00:00Z', fim: '2027-01-08T13:00:00Z',
  data: '2027-01-08', hora: '09:00', horaFim: '10:00', duracaoMinutos: 60, local: 'Sala 1', observacao: 'Observação fictícia', linkChamada: 'https://exemplo.test/sala',
  lembretesMinutos: [30, 1440], participantes: [{ id: 'a1', nome: 'Ana Fictícia', situacao: 'AGENDADO' }], serieId: null, ordemNaSerie: null, totalNaSerie: null,
  cancelado: false, versao: 7,
} as unknown as Compromisso;

const mudanca = (x: Partial<MudancaGoogleAgenda> = {}): MudancaGoogleAgenda => ({
  id: 'c1', origem: 'COMPROMISSO', tipo: 'CONSULTA', apagado: false,
  antes: { data: '2027-01-08', hora: '09:00', duracaoMinutos: 60, local: 'Sala 1' },
  depois: { data: '2027-01-09', hora: '10:30', duracaoMinutos: 45, local: 'Sala 1' }, ...x,
});

describe('cartaoDaSituacao', () => {
  it('só quem está conectado desconecta; quem parou de sincronizar é chamado a conectar de novo', () => {
    expect(cartaoDaSituacao('CONECTADA')).toMatchObject({ acao: 'desconectar', tipo: 'sucesso' });
    expect(cartaoDaSituacao('DESCONECTADA')).toMatchObject({ acao: 'conectar', tipo: 'neutro', rotulo: 'Conectar ao Google' });
    for (const s of ['REVOGADO', 'AGENDA_APAGADA'] as const) {
      expect(cartaoDaSituacao(s)).toMatchObject({ acao: 'conectar', tipo: 'atencao', selo: 'Parou de sincronizar' });
    }
    expect(cartaoDaSituacao('AGENDA_APAGADA').rotulo).toBe('Criar de novo');
    expect(cartaoDaSituacao('NAO_TERMINOU')).toMatchObject({ acao: 'conectar', tipo: 'atencao', selo: 'A conexão não terminou', rotulo: 'Conectar de novo' });
  });

  it('desligando não oferece ação; com falha no envio avisa e deixa desconectar', () => {
    expect(cartaoDaSituacao('DESCONECTANDO')).toMatchObject({ acao: null, selo: 'Desconectando' });
    expect(cartaoDaSituacao('FALHA_NO_ENVIO')).toMatchObject({ acao: 'desconectar', tipo: 'atencao' });
  });
});

describe('outras agendas (só leitura)', () => {
  it('só está ligada com a conta em pé: ausente, desligada ou conta caída não pedem nada', () => {
    expect(outrasLigadas({ situacao: 'CONECTADA', outrasAgendas: { ligadas: true } })).toBe(true);
    expect(outrasLigadas({ situacao: 'FALHA_NO_ENVIO', outrasAgendas: { ligadas: true } })).toBe(true);
    expect(outrasLigadas({ situacao: 'CONECTADA', outrasAgendas: { ligadas: false } })).toBe(false);
    expect(outrasLigadas({ situacao: 'CONECTADA', outrasAgendas: null })).toBe(false);
    expect(outrasLigadas({ situacao: 'CONECTADA' })).toBe(false);
    expect(outrasLigadas({ situacao: 'REVOGADO', outrasAgendas: { ligadas: true } })).toBe(false);
    expect(outrasLigadas(undefined)).toBe(false);
  });

  it.each([
    [VOLTOU_SEM_RESPOSTA, 'A autorização no Google não foi concluída.'],
    ['access_denied', 'Você não autorizou no Google.'],
    ['GOOGLE_AGENDA_OUTRAS_SEM_PERMISSAO', 'Faltou marcar uma permissão no Google.'],
    ['GOOGLE_AGENDA_OUTRAS_OUTRA_CONTA', 'Você escolheu outra conta do Google.'],
    ['GOOGLE_AGENDA_OUTRAS_SEM_RESPOSTA', 'O Google não respondeu.'],
    ['GOOGLE_AGENDA_OUTRAS_DESLIGADAS', 'A opção foi desligada enquanto o Google respondia.'],
    ['LOGIN_LIMITADO', 'Muitas consultas às suas outras agendas em pouco tempo.'],
    ['GOOGLE_AGENDA_RECUSADO', 'O Google não confirmou o acesso às outras agendas.'],
    ['GOOGLE_AGENDA_PEDIDO_VENCIDO', 'O pedido ao Google venceu.'],
    ['server_error', 'Não deu para ligar a opção.'],
    ['toString', 'Não deu para ligar a opção.'],
    [null, 'Não deu para ligar a opção.'],
  ])('%s: diz o que houve, que a opção está desligada e que a conexão continua, sem mandar conectar de novo', (motivo, mensagem) => {
    const f = falhaDasOutras(motivo);
    expect(f.mensagem).toBe(mensagem);
    expect(f.oQueFazer).toContain('A opção está desligada e a agenda “Overtraining” continua conectada.');
    expect(`${f.mensagem} ${f.oQueFazer}`).not.toMatch(/conect\w+ de novo/i);
  });

  it('já estava ligada e a nova autorização falhou: diz que continua ligada, sem mandar ligar de novo', () => {
    expect(falhaDasOutras('GOOGLE_AGENDA_RECUSADO', true)).toEqual({
      mensagem: 'O Google não confirmou o acesso às outras agendas.', oQueFazer: 'A opção continua ligada como estava e a agenda “Overtraining” continua conectada.',
    });
  });

  it('limite de pedidos: fala das agendas, não de "tentativas de acesso", e diz a espera quando a API manda', () => {
    expect(limiteDasOutras('LOGIN_LIMITADO', '300')).toBe('Muitas consultas às suas outras agendas em pouco tempo. Tente de novo em 5 minutos.');
    expect(limiteDasOutras('LOGIN_LIMITADO', null)).toBe('Muitas consultas às suas outras agendas em pouco tempo. Espere um pouco e tente de novo.');
    expect(limiteDasOutras('ERRO_INTERNO', '300')).toBeNull();
    expect(limiteDasOutras(undefined, null)).toBeNull();
  });

  it('acesso retirado no Google: não promete que a outra conexão continua', () => {
    const f = falhaDasOutras('GOOGLE_AGENDA_OUTRAS_REVOGADO');
    expect(f.oQueFazer).toBe('A opção foi desligada. Para voltar a ver os compromissos, ligue de novo.');
  });
});

describe('situacaoNaAgenda', () => {
  it('diz Conectar ou Conectado; todo erro de conexão pede para reconectar; sem resposta não diz nada', () => {
    expect(situacaoNaAgenda('DESCONECTADA')).toEqual({ texto: 'Conectar', tipo: 'neutro' });
    expect(situacaoNaAgenda('CONECTADA')).toEqual({ texto: 'Conectado', tipo: 'sucesso' });
    for (const s of ['REVOGADO', 'AGENDA_APAGADA', 'FALHA_NO_ENVIO'] as const) expect(situacaoNaAgenda(s)).toEqual({ texto: 'Precisa reconectar', tipo: 'atencao' });
    expect(situacaoNaAgenda('DESCONECTANDO')).toEqual({ texto: 'Desconectando', tipo: 'neutro' });
    expect(situacaoNaAgenda('NAO_TERMINOU')).toEqual({ texto: 'A conexão não terminou', tipo: 'atencao' });
    expect(situacaoNaAgenda(undefined)).toBeNull();
  });
});

describe('retornoDoGoogle', () => {
  it('lê o código e o state, o motivo da recusa ou nada', () => {
    expect(retornoDoGoogle({ code: 'c', state: 'e' })).toEqual({ codigo: 'c', estado: 'e' });
    expect(retornoDoGoogle({ code: ['c'], state: ['e'] })).toEqual({ codigo: 'c', estado: 'e' });
    expect(retornoDoGoogle({ error: 'access_denied', state: 'e' })).toEqual({ recusa: 'access_denied' });
    expect(retornoDoGoogle({ error: '<b>x</b>' })).toEqual({ recusa: 'desconhecido' });
    expect(retornoDoGoogle({ code: 'c' })).toBeNull();
    expect(retornoDoGoogle({})).toBeNull();
  });
});

describe('linhasDaMudanca', () => {
  it('mostra só o que mudou, com o horário falado por extenso', () => {
    expect(linhasDaMudanca(mudanca(), HOJE)).toEqual([{
      rotulo: 'Horário', antes: 'Sexta-feira, 08/01/2027 · 09:00 – 10:00', depois: 'Sábado, 09/01/2027 · 10:30 – 11:15',
      falado: 'De sexta-feira, 08/01/2027, das 9h às 10h para sábado, 09/01/2027, das 10h30 às 11h15',
    }]);
    const soLocal = linhasDaMudanca(mudanca({ depois: { data: '2027-01-08', hora: '09:00', duracaoMinutos: 60, local: null } }), HOJE);
    expect(soLocal).toMatchObject([{ rotulo: 'Local', antes: 'Sala 1', depois: 'Sem local' }]);
  });

  it('retorno muda só o dia; virar dia inteiro é dito; apagado não tem linhas', () => {
    const dia = (data: string) => ({ data, hora: null, duracaoMinutos: null, local: null });
    expect(linhasDaMudanca(mudanca({ origem: 'RETORNO', tipo: 'RETORNO', antes: dia('2026-12-29'), depois: dia('2026-12-30') }), HOJE))
      .toMatchObject([{ rotulo: 'Dia', antes: 'Hoje, 29/12', depois: 'Amanhã, 30/12' }]);
    expect(linhasDaMudanca(mudanca({ depois: { ...dia('2027-01-08'), local: 'Sala 1' } }), HOJE)[0].depois).toContain('Dia inteiro');
    expect(linhasDaMudanca(mudanca({ apagado: true, depois: null }), HOJE)).toEqual([]);
  });
});

describe('aplicacaoDaMudanca', () => {
  it('troca só data, hora, duração e local: o resto vai como está gravado, sem repetição nem link', () => {
    const { pedido } = aplicacaoDaMudanca(COMPROMISSO, { data: '2027-01-09', hora: '10:30', duracaoMinutos: 45, local: null }, true);
    expect(pedido).toEqual({
      tipo: 'CONSULTA', alunoIds: ['a1'], responsavelId: 'r1', data: '2027-01-09', hora: '10:30', duracaoMinutos: 45, local: null,
      observacao: 'Observação fictícia', lembretesMinutos: [30, 1440], versao: 7,
    });
  });

  it('dia inteiro e duração fora do limite não se aplicam, com o motivo', () => {
    expect(aplicacaoDaMudanca(COMPROMISSO, { data: '2027-01-09', hora: null, duracaoMinutos: null, local: null }, true)).toMatchObject({ pedido: null, motivo: expect.stringContaining('dia inteiro') });
    expect(aplicacaoDaMudanca(COMPROMISSO, { data: '2027-01-09', hora: '08:00', duracaoMinutos: 700, local: null }, true)).toMatchObject({ pedido: null, motivo: expect.stringContaining('duração') });
  });
});

describe('avisoAoAplicar', () => {
  it('diz quem recebe aviso, o horário que já passou, a troca só do local e a série', () => {
    expect(avisoAoAplicar(COMPROMISSO, mudanca(), AGORA)).toBe('Ao aplicar, o aluno recebe o aviso da remarcação.');
    expect(avisoAoAplicar({ ...COMPROMISSO, serieId: 's1' }, mudanca(), AGORA)).toContain('Os outros da série ficam como estão.');
    expect(avisoAoAplicar(COMPROMISSO, mudanca(), new Date('2027-02-01T12:00:00Z'))).toContain('já passou');
    expect(avisoAoAplicar(COMPROMISSO, mudanca({ depois: { data: '2027-01-08', hora: '09:00', duracaoMinutos: 60, local: 'Sala 2' } }), AGORA)).toBe('Só o local muda: ninguém recebe aviso.');
  });
});

describe('marcarDoGoogle', () => {
  const item = itemDeCompromisso(COMPROMISSO);
  it('marca pelo id do item; o que só se edita no Google não se arrasta', () => {
    expect(marcarDoGoogle([item], undefined)).toEqual([item]);
    expect(marcarDoGoogle([item], { sincronizados: ['outro'], somenteNoGoogle: [] })[0].google).toBeUndefined();
    const [junto] = marcarDoGoogle([item], { sincronizados: ['c1'], somenteNoGoogle: [] });
    const [soLa] = marcarDoGoogle([item], { sincronizados: [], somenteNoGoogle: ['c1'] });
    expect([junto.google, podeArrastar(junto)]).toEqual(['SINCRONIZADO', true]);
    expect([soLa.google, podeArrastar(soLa)]).toEqual(['SO_LA', false]);
  });
});

it('textoDasPendencias concorda com o número', () => {
  expect(textoDasPendencias(1)).toBe('1 mudança feita no Google espera a sua decisão.');
  expect(textoDasPendencias(3)).toBe('3 mudanças feitas no Google esperam a sua decisão.');
});
