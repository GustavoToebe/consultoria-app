import type { DiaDeTreino, TreinoAtual } from '../api/tipos';
import type { RegistroLocal } from '../offline/repositorioLocal';
import { novaSessao, novoExercicio, novaSerie, normalizarTreino } from './editorTreino';
import { periodoDaSemana, progressoSemana, semanaCompleta } from './progressoSemana';
let mockUid=0;
jest.mock('./uid',()=>({novoUid:()=>String(++mockUid)}));
const segunda={...novaSessao(1),uid:'seg',exercicios:[{...novoExercicio(),series:[{...novaSerie(null),uid:'s'}]}]};
const sexta={...novaSessao(5),uid:'sex',exercicios:segunda.exercicios};
const plano:TreinoAtual={planoId:'p',versaoId:'v',numero:1,titulo:'Teste',inicio:null,fim:null,publicadoEm:'',conteudo:{...normalizarTreino(null),sessoes:[segunda,sexta,{...novaSessao(2),tipo:'DESCANSO'},{...novaSessao(3),tipo:'ACESSORIOS'}]}};
const registro:RegistroLocal={id:'r',planoVersaoId:'v',sessaoUid:'seg',exercicioUid:'e',serieUid:'s',exercicioId:null,trabalho:true,data:'2026-10-05',carga:null,repeticoes:null,concluida:true,observacao:null,etapas:null,referenciaCarga:null,referenciaOrigem:null,alteradoEm:'',situacao:'LOCAL',motivo:null};
it('segunda a domingo: conta só treinos e a série da data correta',()=>{
 expect(periodoDaSemana('2026-10-11')).toEqual({inicio:'2026-10-05',fim:'2026-10-11'});
 expect(progressoSemana(plano,'2026-10-08',[registro,{...registro,id:'2',data:'2026-09-28'},{...registro,id:'3',planoVersaoId:'antiga'}])).toEqual({feitas:1,total:2});
});
it('respeita o período do plano, versões, futuro e ausência de plano',()=>{
 expect(progressoSemana({...plano,inicio:'2026-10-06'},'2026-10-08',[registro])).toEqual({feitas:0,total:1});
 expect(progressoSemana({...plano,fim:'2026-10-06'},'2026-10-08',[registro])).toEqual({feitas:1,total:1});
 expect(progressoSemana(plano,'2026-10-08',[{...registro,sessaoUid:'sex',data:'2026-10-09'}])).toEqual({feitas:0,total:2});
 expect(progressoSemana(null,'2026-10-08',[])).toBeNull();
});
it('junta histórico e locais, e desmarcar no aparelho prevalece',()=>{
 const historico:DiaDeTreino[]=[{data:'2026-10-05',sessoes:[{sessaoUid:'seg',sessao:'Segunda',planoVersaoId:'v',exercicios:[{exercicioUid:'e',exercicioId:null,nome:'Teste',series:[{id:'r',serieUid:'s',tipo:'WS',trabalho:true,carga:null,unidade:null,repeticoes:null,concluida:true,observacao:null}]}]}]}];
 expect(progressoSemana(plano,'2026-10-08',[],historico)).toEqual({feitas:1,total:2});
 expect(progressoSemana(plano,'2026-10-08',[{...registro,concluida:false}],historico)).toEqual({feitas:0,total:2});
 expect(progressoSemana(plano,'2026-10-08',[registro,registro],historico)).toEqual({feitas:1,total:2});
});

it('treino por semanas: vale a semana com mais feitas; sem nada feito, a sugerida pela data', () => {
 const w2 = [{...segunda,uid:'seg2'},{...novaSessao(3),uid:'qua2',exercicios:segunda.exercicios},{...novaSessao(6),uid:'sab2',exercicios:segunda.exercicios}];
 const porSemanas:TreinoAtual={...plano,conteudo:{...plano.conteudo,sessoes:[],semanas:[{sessoes:plano.conteudo.sessoes},{sessoes:w2}]}};
 // Nada feito e sem início: a Semana 1 (seg e sex).
 expect(progressoSemana(porSemanas,'2026-10-08',[])).toEqual({feitas:0,total:2});
 // Feito na Semana 2: ela vale (3 previstos).
 expect(progressoSemana(porSemanas,'2026-10-08',[{...registro,sessaoUid:'seg2'}])).toEqual({feitas:1,total:3});
 // Empate (nada feito): a sugerida pela data; 10 dias desde o início = Semana 2.
 expect(progressoSemana({...porSemanas,inicio:'2026-09-28'},'2026-10-08',[])).toEqual({feitas:0,total:3});
});

describe('semana completa (Engajamento 0.6)', () => {
 it('todos os treinos com dia fixo feitos; plano sem dia fixo (nada previsto) não comemora', () => {
  expect(semanaCompleta({ feitas: 3, total: 3 })).toBe(true);
  expect(semanaCompleta({ feitas: 2, total: 3 })).toBe(false);
  expect(semanaCompleta({ feitas: 0, total: 0 })).toBe(false);
  expect(semanaCompleta(null)).toBe(false);
 });
 it('treino em andamento hoje segura a comemoração; sem andamento vale a conta de sempre', () => {
  expect(semanaCompleta({ feitas: 3, total: 3 }, true)).toBe(false);
  expect(semanaCompleta({ feitas: 3, total: 3 }, false)).toBe(true);
  expect(semanaCompleta({ feitas: 2, total: 3 }, true)).toBe(false);
  expect(semanaCompleta({ feitas: 0, total: 0 }, true)).toBe(false);
 });
});

it('plano sem dia fixo: conta os treinos que o aluno fez na semana (um por sessão e dia)', () => {
 const livre={...segunda,uid:'livre',diaSemana:null};
 const semDia:TreinoAtual={...plano,conteudo:{...plano.conteudo,sessoes:[livre]}};
 const feito={...registro,sessaoUid:'livre'};
 expect(progressoSemana(semDia,'2026-10-08',[])).toEqual({feitas:0,total:0});
 expect(progressoSemana(semDia,'2026-10-08',[feito,{...feito,id:'2',serieUid:'s2'},{...feito,id:'3',data:'2026-10-07'},
  {...feito,id:'4',data:'2026-09-30'},{...feito,id:'5',data:'2026-10-09'},{...feito,id:'6',data:'2026-10-06',concluida:false},
  {...feito,id:'7',planoVersaoId:'antiga'}])).toEqual({feitas:2,total:0});
});
