import type { ConteudoDieta, ConteudoTreino } from './tipos';
import { requisicao } from './cliente';

/**
 * A leitura única da API (`POST /leituras`; o exame usa o mesmo motor por rotas próprias, em `./exames`): o pedido responde na
 * hora com um id e a tela pergunta pela etapa até ficar pronta (`servicos/leitura`).
 */

export type EtapaDaLeitura = 'TEXTO' | 'IA' | 'CODIGO';

export interface LeituraDto<R> {
  id: string;
  alvo: 'TREINO' | 'DIETA' | 'MOBILIDADE' | 'EXAME';
  estado: 'NA_FILA' | 'LENDO' | 'PRONTA' | 'FALHOU';
  etapa: EtapaDaLeitura | null;
  erro: string | null;
  mensagem: string | null;
  resultado: R | null;
  criadaEm: string;
}

export interface RotasDaLeitura<R> {
  buscar: (id: string) => Promise<LeituraDto<R>>;
  cancelar: (id: string) => Promise<void>;
}

/** Os editores que usam a leitura única. */
export type AlvoDoPlano = 'TREINO' | 'DIETA' | 'MOBILIDADE';

/**
 * A proposta de um editor: o conteúdo vem só quando a IA leu (ou o formato é conhecido); sem isso, `texto` é o que saiu do
 * arquivo, para o leitor do app. Nada é gravado.
 */
export interface PropostaDoPlano {
  treino: ConteudoTreino | null;
  dieta: ConteudoDieta | null;
  mobilidade: unknown;
  texto: string | null;
  lidoComIa: boolean;
  aviso: string | null;
  avisos: string[];
}

const seg = encodeURIComponent;

export function rotasDaLeitura<R>(base: string): RotasDaLeitura<R> {
  return {
    buscar: (id) => requisicao<LeituraDto<R>>(`${base}/${seg(id)}`),
    cancelar: (id) => requisicao<void>(`${base}/${seg(id)}`, { metodo: 'DELETE' }),
  };
}

/** `dados`: `alvo` e o `texto` ou o `arquivo`. Sem repetir: o conteúdo vai ao provedor uma vez por toque. */
export const iniciarLeituraDoPlano = (dados: FormData) =>
  requisicao<LeituraDto<PropostaDoPlano>>('/leituras', { metodo: 'POST', corpoBruto: dados, limiteMs: 120_000, semRepetir: true });

export const leiturasDoPlano = rotasDaLeitura<PropostaDoPlano>('/leituras');
