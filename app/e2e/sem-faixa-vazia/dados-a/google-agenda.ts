import type { Compromisso } from '../../../src/api/agendaTipos';
import type { ConexaoGoogleAgenda, MudancaGoogleAgenda } from '../../../src/api/tipos';
import { TREINADOR, type RespostasApi } from '../../api-falsa';

/** A tela do Google Agenda antes de conectar, conectada e com duas mudanças à espera de decisão. Só dados fictícios. */
const DESCONECTADA: ConexaoGoogleAgenda = { situacao: 'DESCONECTADA', conectadoEm: null, sincronizadoEm: null, mostrarTitulo: true, sincronizaDeVolta: false, mudancas: 0, falha: null };
const CONECTADA: ConexaoGoogleAgenda = { ...DESCONECTADA, situacao: 'CONECTADA', conectadoEm: '2026-10-05T12:00:00Z', sincronizadoEm: '2026-10-19T14:57:00Z', sincronizaDeVolta: true, mudancas: 2 };

const compromisso = (id: string, nome: string, data: string): Compromisso => ({
  id, responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome, participantes: [{ id: `aluno-${id}`, nome, situacao: 'AGENDADO' }], cancelado: false,
  serieId: null, tipo: 'CONSULTA', ocorrenciaDaSerie: null, totalDaSerie: null, inicio: `${data}T12:00:00Z`, fim: `${data}T13:00:00Z`,
  data, hora: '09:00', horaFim: '10:00', duracaoMinutos: 60, local: 'Sala 2', observacao: null, versao: 1, lembretesMinutos: [],
});
const mudanca = (id: string, data: string): MudancaGoogleAgenda => {
  const antes = { data, hora: '09:00', duracaoMinutos: 60, local: 'Sala 2' };
  return { id, origem: 'COMPROMISSO', tipo: 'CONSULTA', apagado: false, antes, depois: { ...antes, hora: '10:30' } };
};
const [ANA, BRUNO] = [compromisso('k1', 'Ana Fictícia', '2026-10-20'), compromisso('k2', 'Bruno Exemplo', '2026-10-21')];

export const GOOGLE_DESCONECTADO: RespostasApi = { 'GET /agenda/google': { corpo: DESCONECTADA } };
export const GOOGLE_CONECTADO: RespostasApi = { 'GET /agenda/google': { corpo: { ...CONECTADA, mudancas: 0 } }, 'GET /agenda/google/mudancas': { corpo: [] } };
export const GOOGLE_COM_MUDANCAS: RespostasApi = {
  'GET /agenda/google': { corpo: CONECTADA },
  'GET /agenda/google/mudancas': { corpo: [mudanca('k1', ANA.data), mudanca('k2', BRUNO.data)] },
  'GET /agenda/compromissos/k1': { corpo: ANA },
  'GET /agenda/compromissos/k2': { corpo: BRUNO },
};
