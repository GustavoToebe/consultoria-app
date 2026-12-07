import type { ItemDeImportacao } from '../../../src/api/tipos';
import type { ApelidoDto, SessaoListaItem } from '../../../src/servicos/importacaoAssistida';
import type { RespostasApi } from '../../api-falsa';

/** Importação do grupo B: histórico de 20 importações, sessões assistidas em aberto e o dicionário. Só dados fictícios. */
const dois = (n: number) => String(n).padStart(2, '0');
const DESTINOS = ['ALUNOS', 'PESOS', 'EXERCICIOS', 'ALIMENTOS', 'COBRANCAS'];

const HISTORICO: ItemDeImportacao[] = Array.from({ length: 20 }, (_, i) => ({
  id: `h0000000-0000-4000-8000-0000000b${dois(i + 1)}00`, destino: DESTINOS[i % DESTINOS.length], nomeArquivo: `planilha-ficticia-${dois(i + 1)}.xlsx`,
  criadoEm: `2026-10-${dois((i % 18) + 1)}T14:00:00Z`, linhas: 40 + i * 3, novos: 20 + i, atualizados: 10, ignorados: 2, comErro: i % 4, situacao: i % 4 ? 'CONCLUIDA_COM_ERROS' : 'CONCLUIDA',
}));

const SESSOES: SessaoListaItem[] = Array.from({ length: 3 }, (_, i) => ({
  id: `s0000000-0000-4000-8000-0000000b${dois(i + 1)}00`, estado: 'REVISANDO', revisao: 1, totalArquivos: 2 + i, totalGrupos: 3 + i, duvidasAbertas: i,
  criadoEm: `2026-10-1${i}T14:00:00Z`, expiraEm: '2026-12-31T14:00:00Z',
}));

const APELIDOS: ApelidoDto[] = Array.from({ length: 16 }, (_, i) => ({
  id: `l0000000-0000-4000-8000-0000000b${dois(i + 1)}00`, tipo: i % 2 ? 'ALIMENTO' : 'EXERCICIO', termoOriginal: `Termo fictício ${dois(i + 1)}`,
  valorMapeado: i % 2 ? `Alimento fictício ${dois(i + 1)}` : `Exercício fictício ${dois(i + 1)}`, referenciaId: null, criadoEm: `2026-10-${dois((i % 18) + 1)}T14:00:00Z`,
}));

export const ROTAS_IMPORTACAO: RespostasApi = {
  'GET /importacoes': { corpo: { itens: HISTORICO, total: HISTORICO.length, pagina: 0 } },
  'GET /importacoes/assistidas/sessoes': { corpo: SESSOES },
  'GET /importacoes/assistidas/apelidos': { corpo: APELIDOS },
  'GET /exercicios': { corpo: [{ id: 'e1', nome: 'Supino reto com halteres', grupoMuscular: 'Peito' }] },
};
