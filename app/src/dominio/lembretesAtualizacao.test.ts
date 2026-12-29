import type { Atualizacao } from '../api/tipos';
import { lembretesDaAtualizacao } from './lembretesAtualizacao';
const base={dataAtualizacao:'2026-10-10',atrasoAte:null,fase:'ABERTA'} as Atualizacao;
it('agenda os três dias às 9h sem conteúdo sensível',()=>{
  const lembretes=lembretesDaAtualizacao(base,new Date(2026,9,1));
  expect(lembretes.map(l=>[l.data.getDate(),l.data.getHours()])).toEqual([[7,9],[10,9],[11,9]]);
  expect(lembretes.every(l=>!l.texto.includes('80.5'))).toBe(true);
});
it('usa o novo prazo, descarta horários passados e cancela depois do envio',()=>{
  const adiados=lembretesDaAtualizacao({...base,atrasoAte:'2026-10-15'},new Date(2026,9,12,10));
  expect(adiados.map(l=>l.data.getDate())).toEqual([15,16]);
  expect(lembretesDaAtualizacao({...base,fase:'ENVIADA'})).toEqual([]);
  expect(lembretesDaAtualizacao({...base,fase:'REVISADA'})).toEqual([]);
  expect(lembretesDaAtualizacao(null)).toEqual([]);
});
it('o lembrete do dia não pede fotos nem jejum (envio de fotos não existe)',()=>{
  const dia=lembretesDaAtualizacao(base,new Date(2026,9,1)).find(l=>l.chave==='dia');
  expect(dia?.texto).toBe('Hoje é dia da sua atualização.');
});
it('com a principal já enviada ou revisada, lembra a próxima de `outras` (a mesma data do Início)',()=>{
  const outras=[{id:'n1',data:'2026-10-20',atrasoAte:null,fase:'NENHUMA' as const,tipo:'FIM' as const,semanas:null}];
  for(const fase of ['ENVIADA','REVISADA'] as const){
    expect(lembretesDaAtualizacao({...base,fase,outras},new Date(2026,9,1)).map(l=>l.data.getDate())).toEqual([17,20,21]);
  }
});
