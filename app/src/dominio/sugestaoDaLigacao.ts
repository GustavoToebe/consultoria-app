import { resolverDicionario, type ApelidoEnsinado } from './dicionarioDoColar';
import { chaveDeNome } from './importarTreinoDeTexto';
import { sugerir } from './sugestaoDoPronto';
import { ehSegura } from './trazerPronto';

/**
 * Sugestão para um nome digitado no treino sem ligação (item 52): dicionário da consultoria, depois a biblioteca e, só se
 * ela não tiver sugestão segura, o catálogo padrão (a tela marca "Do catálogo padrão"). Nada é ligado sozinho.
 */
export interface SugestaoDaLigacao {
  origem: 'dicionario' | 'biblioteca' | 'catalogo';
  /** Na origem `catalogo` é o `catalogoId` do pedido; nas outras, o `exercicioId`. */
  id: string;
  nome: string;
  nota: number;
  segura: boolean;
}

interface NaBiblioteca { id: string; nome: string; modalidade?: string | null }
interface NoCatalogo { id: string; nome: string; cardio: boolean }

export function sugestorDaLigacao({ biblioteca, catalogo, apelidos }: {
  biblioteca: readonly NaBiblioteca[];
  catalogo: readonly NoCatalogo[];
  apelidos?: readonly ApelidoEnsinado[] | null;
}): (nome: string, cardio: boolean) => SugestaoDaLigacao | null {
  // As listas por tipo são montadas uma vez: `sugerir` guarda o preparo por lista.
  const doTipo = (cardio: boolean) => {
    const daCasa = biblioteca.filter((e) => (e.modalidade === 'CARDIO') === cardio);
    const ensinado = resolverDicionario(apelidos, 'EXERCICIO', chaveDeNome, (n) => {
      const iguais = daCasa.filter((e) => chaveDeNome(e.nome) === chaveDeNome(n));
      return iguais.length === 1 ? iguais[0] : undefined;
    });
    return { daCasa, ensinado, doCatalogo: catalogo.filter((e) => e.cardio === cardio) };
  };
  const listas = [doTipo(false), doTipo(true)] as const;
  return (nome, cardio) => {
    const { daCasa, ensinado, doCatalogo } = listas[cardio ? 1 : 0];
    const monta = (origem: SugestaoDaLigacao['origem'], item: { id: string; nome: string }, nota: number): SugestaoDaLigacao =>
      ({ origem, id: item.id, nome: item.nome, nota, segura: ehSegura(nota) });
    const doDicionario = ensinado.get(chaveDeNome(nome));
    if (doDicionario) return monta('dicionario', doDicionario, 1);
    const casa = sugerir(nome, daCasa, 'EXERCICIO');
    if (casa && ehSegura(casa.nota)) return monta('biblioteca', casa.item, casa.nota);
    const padrao = sugerir(nome, doCatalogo, 'EXERCICIO');
    if (padrao && ehSegura(padrao.nota)) return monta('catalogo', padrao.item, padrao.nota);
    return casa ? monta('biblioteca', casa.item, casa.nota) : null;
  };
}
