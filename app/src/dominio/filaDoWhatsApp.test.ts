import type { LembretesDaCobranca } from '../api/financeiroTipos';
import { MOTIVO_SEM_MENSAGEM, passoDaFila, progressoDaFila } from './filaDoWhatsApp';
import { MOTIVO_ALUNO_INATIVO, MOTIVO_SEM_TELEFONE } from './lembretesDeCobranca';

const base: LembretesDaCobranca = { itens: [], whatsapp: null, motivoSemWhatsapp: null, alunoDesligou: false, paraResponsavel: false };

describe('fila do WhatsApp em lote', () => {
  it('com telefone e mensagem da API: o link wa.me com o texto dela, sem inventar nada', () => {
    const passo = passoDaFila({ ...base, whatsapp: { telefone: '(45) 99999-8888', mensagem: 'Olá, sua mensalidade venceu.' } });
    expect(passo).toEqual({ link: `https://wa.me/5545999998888?text=${encodeURIComponent('Olá, sua mensalidade venceu.')}` });
  });

  it('pula com o motivo: sem telefone, aluno inativo e cobrança sem mensagem', () => {
    expect(passoDaFila({ ...base, whatsapp: { telefone: null, mensagem: 'x' } })).toEqual({ motivo: MOTIVO_SEM_TELEFONE });
    expect(passoDaFila({ ...base, motivoSemWhatsapp: 'ALUNO_INATIVO' })).toEqual({ motivo: MOTIVO_ALUNO_INATIVO });
    expect(passoDaFila({ ...base, motivoSemWhatsapp: 'COBRANCA_NAO_ABERTA' })).toEqual({ motivo: MOTIVO_SEM_MENSAGEM });
    expect(passoDaFila({ ...base, motivoSemWhatsapp: 'ALUNO_ANONIMIZADO' })).toEqual({ motivo: MOTIVO_SEM_MENSAGEM });
  });

  it('progresso', () => {
    expect(progressoDaFila(0, 0, 3)).toBe('Abertos: 0 de 3');
    expect(progressoDaFila(2, 1, 3)).toBe('Abertos: 2 de 3 · Pulados: 1');
  });
});
