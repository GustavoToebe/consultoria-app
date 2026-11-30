import type { ItemErgogenico, Suplemento } from '../api/tipos';
import { abaDoProblema, complementosNoIndice, escolhaValida } from './indiceDaDieta';

const sup = (uid: string, nome: string, dose: string): Suplemento => ({ uid, nome, dose, horario: '', observacao: '', link: null, cupom: null });
const erg = (uid: string, nome: string): ItemErgogenico => ({ uid, nome, principioAtivo: '', concentracao: '', dose: '', horario: '', observacao: '', prescricao: '' });
const vazio = { orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: [] };

describe('complementosNoIndice', () => {
  it('vazio: contagens no singular de "nenhum" e sem pendência; Outros só com a permissão', () => {
    expect(complementosNoIndice(vazio, false)).toEqual([
      { aba: 'orientacoes', titulo: 'Orientações', meta: 'Nenhuma ainda', pendencia: null },
      { aba: 'observacoes', titulo: 'Observações', meta: 'Sem texto', pendencia: null },
      { aba: 'suplementacao', titulo: 'Suplementação', meta: 'Nenhum ainda', pendencia: null },
    ]);
    expect(complementosNoIndice(vazio, true).map((i) => i.aba)).toEqual(['orientacoes', 'observacoes', 'suplementacao', 'outros']);
  });

  it('contagens no singular e no plural', () => {
    const c = { ...vazio, orientacoes: [{ titulo: 'A', texto: '' }], observacoes: ' x ', suplementacao: [sup('1', 'Creatina', '3 g'), sup('2', 'Whey', '30 g')], ergogenicos: [erg('e', 'Item')] };
    const [o, ob, s, out] = complementosNoIndice(c, true);
    expect(o.meta).toBe('1 orientação');
    expect(ob.meta).toBe('Com texto');
    expect(s.meta).toBe('2 suplementos');
    expect(out.meta).toBe('1 item');
  });

  it('suplementação: diz o que falta (uma, várias sem dose, misto) e "Corrigir" com link inválido', () => {
    const s = (lista: Suplemento[]) => complementosNoIndice({ ...vazio, suplementacao: lista }, false)[2].pendencia;
    expect(s([sup('1', 'Creatina', '')])).toEqual({ texto: 'Falta a dose', tipo: 'atencao' });
    expect(s([sup('1', 'Creatina', ''), sup('2', 'Whey', '')])).toEqual({ texto: '2 sem dose', tipo: 'atencao' });
    expect(s([sup('1', '', ''), sup('2', '', '')])).toEqual({ texto: '2 sem nome', tipo: 'atencao' });
    expect(s([sup('1', '', ''), sup('2', 'Whey', '')])).toEqual({ texto: '2 incompletos', tipo: 'atencao' });
    expect(s([{ ...sup('1', 'Creatina', '3 g'), link: 'http://inseguro' }])).toEqual({ texto: 'Corrigir', tipo: 'perigo' });
  });

  it('orientação acima do limite e Outros sem nome pedem correção; orientação sem título não', () => {
    const c = { ...vazio, orientacoes: [{ titulo: '', texto: 'x'.repeat(2001) }], ergogenicos: [erg('e', '')].map((e) => ({ ...e, dose: '1' })) };
    const itens = complementosNoIndice(c, true);
    expect(itens[0].pendencia).toEqual({ texto: 'Corrigir', tipo: 'perigo' });
    expect(itens[3].pendencia).toEqual({ texto: 'Corrigir', tipo: 'perigo' });
    expect(complementosNoIndice({ ...vazio, orientacoes: [{ titulo: '', texto: 'ok' }] }, false)[0].pendencia).toBeNull();
  });
});

describe('abaDoProblema', () => {
  const c = { ...vazio, suplementacao: [sup('s1', 'A', '1')], ergogenicos: [erg('e1', 'B')] };
  it('suplemento vai à Suplementação; Outros só com a permissão; o resto, nenhuma', () => {
    expect(abaDoProblema(c, ['s1'], false)).toBe('suplementacao');
    expect(abaDoProblema(c, ['e1'], true)).toBe('outros');
    expect(abaDoProblema(c, ['e1'], false)).toBeNull();
    expect(abaDoProblema(c, ['refeicao-1'], true)).toBeNull();
  });
});

describe('escolhaValida', () => {
  it('refeição que existe fica; que saiu cai na primeira; sem refeição, Orientações', () => {
    expect(escolhaValida({ tipo: 'refeicao', uid: 'b' }, ['a', 'b'], false)).toEqual({ tipo: 'refeicao', uid: 'b' });
    expect(escolhaValida({ tipo: 'refeicao', uid: 'x' }, ['a', 'b'], false)).toEqual({ tipo: 'refeicao', uid: 'a' });
    expect(escolhaValida(null, ['a'], false)).toEqual({ tipo: 'refeicao', uid: 'a' });
    expect(escolhaValida(null, [], false)).toEqual({ tipo: 'complemento', aba: 'orientacoes' });
  });

  it('complemento fica mesmo sem refeições (é da raiz); Outros sem permissão vira Orientações', () => {
    expect(escolhaValida({ tipo: 'complemento', aba: 'suplementacao' }, [], false)).toEqual({ tipo: 'complemento', aba: 'suplementacao' });
    expect(escolhaValida({ tipo: 'complemento', aba: 'outros' }, ['a'], false)).toEqual({ tipo: 'complemento', aba: 'orientacoes' });
    expect(escolhaValida({ tipo: 'complemento', aba: 'outros' }, ['a'], true)).toEqual({ tipo: 'complemento', aba: 'outros' });
  });
});
