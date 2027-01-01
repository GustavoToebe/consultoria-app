import type { TipoPlano } from '../api/tipos';
import { TIPOS_DA_PASTA, type PlanosDaPasta } from './publicarPasta';

/**
 * Botões Treino, Dieta e Mobilidade do Resumo da ficha (31/12): um toque até o plano da pasta em uso, sem passar pela Folha da
 * pasta. Só navegação; sem React e sem HTTP.
 */
export type AcaoDoAtalhoDoPlano =
  /** Um plano só, ou o que o aluno usa: abre direto. */
  | { tipo: 'abrir'; planoId: string; edita: boolean }
  /** Vários e nenhum em uso, ou a lista falhou: abre a pasta, sem escolher (nem oferecer criar) por conta própria. */
  | { tipo: 'pasta' }
  | { tipo: 'criar' }
  | { tipo: 'carregando' };

export interface AtalhoDoPlano {
  tipo: TipoPlano;
  /** "Treino" ou, sem plano na pasta, "Criar treino". */
  rotulo: string;
  /** Nome para o leitor de tela; começa pelo texto do botão. */
  nome: string;
  acao: AcaoDoAtalhoDoPlano;
}

const ROTULO: Record<TipoPlano, string> = { treino: 'Treino', dieta: 'Dieta', mobilidade: 'Mobilidade' };
const CRIAR: Record<TipoPlano, string> = { treino: 'Criar treino', dieta: 'Criar dieta', mobilidade: 'Criar mobilidade' };

export function atalhosDosPlanos({ planos, le, altera, podeCriar, falhou }: {
  /** Planos da pasta por tipo (`planosDaPasta`); `null` = lista a caminho ou que falhou. */
  planos: PlanosDaPasta;
  le: (tipo: TipoPlano) => boolean;
  altera: (tipo: TipoPlano) => boolean;
  podeCriar: (tipo: TipoPlano) => boolean;
  falhou: Partial<Record<TipoPlano, boolean>>;
}): AtalhoDoPlano[] {
  return TIPOS_DA_PASTA.filter(le).flatMap((tipo): AtalhoDoPlano[] => {
    const rotulo = ROTULO[tipo];
    const lista = planos[tipo];
    if (!lista) {
      return [falhou[tipo] ? { tipo, rotulo, nome: `${rotulo}: abrir a pasta`, acao: { tipo: 'pasta' } } : { tipo, rotulo, nome: rotulo, acao: { tipo: 'carregando' } }];
    }
    if (!lista.length) return podeCriar(tipo) ? [{ tipo, rotulo: CRIAR[tipo], nome: `${CRIAR[tipo]} na pasta`, acao: { tipo: 'criar' } }] : [];
    const plano = lista.length === 1 ? lista[0] : lista.find((p) => p.ativo);
    if (!plano) return [{ tipo, rotulo, nome: `${rotulo}: ver os ${lista.length} planos da pasta`, acao: { tipo: 'pasta' } }];
    const edita = altera(tipo);
    return [{ tipo, rotulo, nome: `${rotulo}: ${edita ? 'editar' : 'ver'} “${plano.titulo}”`, acao: { tipo: 'abrir', planoId: plano.id, edita } }];
  });
}
