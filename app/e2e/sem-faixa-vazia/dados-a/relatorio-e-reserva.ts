import type { ConfiguracaoDaReserva } from '../../../src/api/reserva';
import { dia, relatorio, serie, sessao, trecho } from '../../../src/dominio/relatorioDoAluno.apoioTeste';
import { CONSULTORIA, type RespostasApi } from '../../api-falsa';
import { apiDaFicha, ID_DA_FICHA } from './ficha';

/** Relatório do aluno e Reserva online. Relógio em 19/10/2026; só dados fictícios. */
const ABC = [sessao('a', 'Treino A', 1), sessao('b', 'Treino B', 3), sessao('c', 'Treino C', 5)];
const EXERCICIOS = ['Agachamento livre com barra', 'Supino reto', 'Remada curvada', 'Levantamento terra romeno', 'Desenvolvimento com halteres', 'Puxada alta'];
const DIAS = ['2026-09-21', '2026-09-23', '2026-09-25', '2026-09-28', '2026-09-30', '2026-10-05', '2026-10-07', '2026-10-09', '2026-10-12', '2026-10-14']
  .map((data, i) => ({
    data,
    sessoes: EXERCICIOS.map((nome, k) => dia(data, 'abc'[i % 3], [serie(20 + k * 10 + i, 10), serie(20 + k * 10 + i, 8)], nome).sessoes[0]),
  }));

export const API_DO_RELATORIO: RespostasApi = {
  ...apiDaFicha(),
  // A ficha responde `marca: null`, que a API não devolve; a prévia do PDF precisa da marca.
  'GET /consultoria': { corpo: CONSULTORIA },
  [`GET /alunos/${ID_DA_FICHA}/relatorio`]: {
    corpo: relatorio({
      de: '2026-09-20', ate: '2026-10-19', geradoEm: '2026-10-19T15:00:00Z', pausasConhecidasDesde: '2025-10-19', dias: DIAS,
      programacao: [trecho('2026-09-21', '2026-10-19', ABC, { titulo: 'Força' })],
      recordes: EXERCICIOS.map((exercicio, i) => ({
        data: '2026-10-12', exercicioId: exercicio, exercicio, recordes: [{ tipo: 'MAIOR_CARGA' as const, carga: 30 + i * 10, repeticoes: 10, valor: 30 + i * 10 }],
      })),
      pesos: [{ data: '2026-09-21', pesoKg: 70 }, { data: '2026-10-17', pesoKg: 68.4 }],
    }),
  },
};

const CONFIGURACAO: ConfiguracaoDaReserva = {
  envioDisponivel: true,
  disponibilidade: {
    fuso: 'America/Sao_Paulo', versao: 1,
    janelas: [1, 2, 3, 4, 5].map((d) => ({ dia: d, inicio: '08:00:00', fim: '12:00:00' })),
    excecoes: [{ de: '2026-11-02', ate: '2026-11-02' }, { de: '2026-12-21', ate: '2027-01-04' }],
  },
  links: ['Avaliação inicial', 'Retorno', 'Consulta on-line'].map((nome, i) => ({
    id: `10000000-0000-4000-8000-00000000000${i}`, codigo: `reservaFicticia_000${i}`, nome, duracaoMinutos: 60, intervaloMinutos: 10,
    antecedenciaHoras: 12, diasAFrente: 14, local: 'Sala 1', revogado: false, versao: 1,
  })),
};

export const API_DA_RESERVA: RespostasApi = { 'GET /agenda/reservas': { corpo: CONFIGURACAO } };
