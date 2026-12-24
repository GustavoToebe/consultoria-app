import { PATENTES_DA_TEMPORADA, regrasDaEquipe } from '../../e2e/regrasDaGamificacao';
import {
  alunosDaPatente, colunasDosAlunos, falaDoAluno, filtrarAlunosDaPatente, maisPertoDaPatente, ordensNaPatente, type FiltroNaPatente,
} from './alunosDaPatente';

const SEM_FILTRO: FiltroNaPatente = { divisao: null, busca: '', ordem: 'SUBIR' };
const aluno = (nome: string, xp: number) => ({ id: nome, nome, xp });
// Ferro começa em 0, 80 e 160; Bronze em 250; Lenda em 12.000 (`explicacaoDaGamificacao.test.ts` confere com o Java).
const { patentes } = regrasDaEquipe({
  FERRO: [aluno('Bruno Fictício', 68), aluno('Ana Fictícia', 68), aluno('Zeca Fictício', 0), aluno('Érica Fictícia', 80), aluno('Caio Fictício', 245)],
  LENDA: [aluno('Davi Fictício', 12000), aluno('Lia Fictícia', 15340), aluno('Beto Fictício', 12000)],
});
const ferro = alunosDaPatente(patentes, 'FERRO');
const lenda = alunosDaPatente(patentes, 'LENDA');
const de = (nome: string) => [...ferro, ...lenda].find((a) => a.nome.startsWith(nome))!;
const nomes = (f: Partial<FiltroNaPatente>, lista = ferro) => filtrarAlunosDaPatente(lista, { ...SEM_FILTRO, ...f }).map((a) => a.nome.split(' ')[0]);

describe('alunos da patente', () => {
  it('acha a divisão, o progresso e quanto falta para a próxima', () => {
    expect(de('Zeca')).toMatchObject({ degrau: { divisao: 3, inicio: 0 }, feito: 0, total: 80, faltam: 80, progresso: 'Faltam 80 XP para Ferro II', quaseLa: false });
    expect(de('Ana')).toMatchObject({ degrau: { divisao: 3 }, feito: 68, total: 80, faltam: 12, progresso: 'Faltam 12 XP para Ferro II', quaseLa: true });
    expect(de('Érica')).toMatchObject({ degrau: { divisao: 2, inicio: 80 }, feito: 0, total: 80, faltam: 80, progresso: 'Faltam 80 XP para Ferro I' });
  });

  it('na última divisão, falta para a próxima patente', () => {
    expect(de('Caio')).toMatchObject({ degrau: { divisao: 1, inicio: 160 }, feito: 85, total: 90, faltam: 5, progresso: 'Faltam 5 XP para Bronze III' });
  });

  it('na Lenda não falta nada: só o XP', () => {
    expect(de('Lia')).toMatchObject({ faltam: null, progresso: '15.340 XP', quaseLa: false });
    expect(falaDoAluno(de('Lia'))).toBe('Lia Fictícia, Lenda, 15.340 XP. Abrir ficha.');
  });

  it('o "Quase lá" vale até 20 XP', () => {
    const { patentes: p } = regrasDaEquipe({ FERRO: [aluno('Vinte', 60), aluno('Vinte e um', 59)] });
    expect(alunosDaPatente(p, 'FERRO').map((a) => a.quaseLa)).toEqual([true, false]);
  });

  it('na temporada, usa os inícios da temporada', () => {
    const p = PATENTES_DA_TEMPORADA.map((x) => ({ ...x, alunos: x.codigo === 'BRONZE' ? [aluno('Ana', 200)] : [] }));
    expect(alunosDaPatente(p, 'BRONZE')[0]).toMatchObject({ degrau: { divisao: 3, inicio: 150 }, feito: 50, total: 58, progresso: 'Faltam 8 XP para Bronze II' });
  });

  it('fala a linha inteira', () => {
    expect(falaDoAluno({ ...de('Ana'), nome: 'Lucas' })).toBe('Lucas, Ferro III, faltam 12 XP para Ferro II. Abrir ficha.');
  });

  it('ordena por quem está mais perto de subir, com o empate pelo nome', () => {
    expect(nomes({})).toEqual(['Caio', 'Ana', 'Bruno', 'Érica', 'Zeca']);
    expect(nomes({ ordem: 'NOME' })).toEqual(['Ana', 'Bruno', 'Caio', 'Érica', 'Zeca']);
    expect(nomes({}, lenda)).toEqual(['Lia', 'Beto', 'Davi']);
    expect(ordensNaPatente(true)[0].rotulo).toBe('Mais perto de subir');
    expect(ordensNaPatente(false)[0].rotulo).toBe('Mais XP');
  });

  it('filtra pela divisão e pelo nome, sem ligar para acento', () => {
    expect(nomes({ divisao: 0 })).toEqual(['Ana', 'Bruno', 'Zeca']);
    expect(nomes({ busca: ' erica ' })).toEqual(['Érica']);
    expect(nomes({ divisao: 0, busca: 'erica' })).toEqual([]);
  });

  it('na patente vazia, o mais perto vem das de baixo', () => {
    expect(maisPertoDaPatente(patentes, 'BRONZE')).toEqual({ id: 'Caio Fictício', primeiroNome: 'Caio', faltam: '5 XP' });
    expect(maisPertoDaPatente(patentes, 'PRATA')?.faltam).toBe('505 XP');
    expect(maisPertoDaPatente(patentes, 'FERRO')).toBeNull();
    expect(maisPertoDaPatente(regrasDaEquipe().patentes, 'LENDA')).toBeNull();
    // Sem permissão de ver aluno a API manda `alunos` nulo.
    expect(alunosDaPatente(patentes.map((p) => ({ ...p, alunos: null })), 'FERRO')).toEqual([]);
  });

  it('abre colunas pela largura do cartão', () => {
    expect([294, 599, 616, 899, 936, 1199, 1344, 2400].map(colunasDosAlunos)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });
});
