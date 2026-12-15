import type { ConteudoQuestionario } from '../api/tipos';
import { linhaDoEnvioNoModal, marcosDaAnamnese, resumoDoQueFoiEnviado } from './modalDaAnamnese';

const base = {
  situacao: 'PENDENTE' as const, atribuidaEm: '2026-12-05T19:55:00Z', atribuidaPorNome: 'Gustavo Toebe', enviadaEm: null, revisadaEm: null,
  revisadaPorNome: null, dispensadaEm: null, dispensadaPorNome: null, dispensaMotivo: null,
};

describe('modal da anamnese', () => {
  it('linha de quem enviou, com a hora e há quanto tempo', () => {
    expect(linhaDoEnvioNoModal(base, '2026-12-15')).toMatch(/^Enviada em 05\/12\/2026 às \d{2}:55 por Gustavo Toebe · há 10 dias$/);
    expect(linhaDoEnvioNoModal({ ...base, atribuidaPorNome: null }, '2026-12-05')).toMatch(/^Enviada em 05\/12\/2026 às \d{2}:55 · hoje$/);
  });
  it('o que foi enviado: seções com perguntas e obrigatórias, sem as instruções; informativo não conta como obrigatória', () => {
    const modelo: ConteudoQuestionario = {
      formato: 2, instrucoes: ['Leia'], secoes: [
        { uid: 'a', titulo: 'Histórico', perguntas: [
          { id: 'p1', tipo: 'TEXTO', rotulo: 'Objetivo?', obrigatoria: true },
          { id: 'p2', tipo: 'SIM_NAO', rotulo: 'Lesão?', obrigatoria: false },
        ] },
        { uid: 'b', titulo: '', perguntas: [{ id: 'p3', tipo: 'TEXTO', rotulo: 'Rotina?', obrigatoria: true }] },
      ],
    };
    expect(resumoDoQueFoiEnviado(modelo)).toEqual({
      total: '2 seções · 3 perguntas · 2 obrigatórias',
      secoes: [
        { titulo: 'Histórico', meta: '2 perguntas · 1 obrigatória', perguntas: ['Objetivo?', 'Lesão?'] },
        { titulo: 'Seção 2', meta: '1 pergunta · 1 obrigatória', perguntas: ['Rotina?'] },
      ],
    });
  });
  it('linha do tempo: enviada → respondida (pendente); respondida → revisada; dispensada com o motivo', () => {
    expect(marcosDaAnamnese(base).map((m) => [m.chave, m.feito])).toEqual([['enviada', true], ['respondida', false]]);
    expect(marcosDaAnamnese(base)[1].texto).toBe('Aguardando o aluno');
    const respondida = marcosDaAnamnese({ ...base, situacao: 'ENVIADA', enviadaEm: '2026-12-06T12:00:00Z' });
    expect(respondida.map((m) => [m.chave, m.feito])).toEqual([['enviada', true], ['respondida', true], ['revisada', false]]);
    expect(respondida[1].texto).toMatch(/^Respondida pelo aluno em 06\/12\/2026/);
    const dispensada = marcosDaAnamnese({ ...base, situacao: 'DISPENSADA', dispensadaEm: '2026-12-07T12:00:00Z', dispensaMotivo: 'Repetida' });
    expect(dispensada.map((m) => m.chave)).toEqual(['enviada', 'dispensada']);
    expect(dispensada[1].texto).toMatch(/Motivo: Repetida$/);
  });
});
