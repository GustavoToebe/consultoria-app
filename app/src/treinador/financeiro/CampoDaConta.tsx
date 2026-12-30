import { useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ContaFinanceira, FormaDePagamento } from '../../api/financeiroTipos';
import { contasDoFinanceiro } from '../../api/rotas';
import { contaDaBaixa, contasParaEscolher, ROTULO_DO_TIPO_DE_CONTA } from '../../dominio/movimentacoes';
import { podeChamarApi } from '../../dominio/permissoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { OPCOES_PARA_BUSCAR } from '../../ui/EscolhaEmFolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** Rótulo em cima do campo, como no `Campo`: a escolha suspensa fica alinhada com os campos de texto ao lado. */
export function ComRotulo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  const { cores } = useTema();
  return <View style={estilos.campo}><Texto aria-hidden variante="rotulo" cor={cores.texto}>{rotulo}</Texto>{children}</View>;
}

/** Escolha de uma conta. `semConta` nulo tira a opção vazia (transferência, "Definir conta"); a arquivada só aparece se já é a do registro. */
export function CampoDaConta({ ref, rotulo, contas, valor, aoMudar, semConta = 'Sem conta', erro, desabilitado, ajuda }: {
  ref?: Ref<{ focus: () => void } | null>;
  rotulo: string;
  contas: readonly ContaFinanceira[];
  valor: string | null;
  aoMudar: (id: string | null) => void;
  semConta?: string | null;
  erro?: string | null;
  desabilitado?: boolean;
  ajuda?: string;
}) {
  const opcoes = contasParaEscolher(contas, valor).map((c) => ({
    valor: c.id as string | null, rotulo: c.nome, detalhe: c.arquivada ? 'Arquivada' : ROTULO_DO_TIPO_DE_CONTA[c.tipo],
  }));
  // As contas ainda não chegaram (ou falharam): a do registro continua escolhida, sem virar "Sem conta".
  const conhecida = valor === null || opcoes.some((o) => o.valor === valor);
  return (
    <ComRotulo rotulo={rotulo}>
      <EscolhaSuspensa<string | null> ref={ref} rotulo={rotulo} rotuloFora valor={valor} aoMudar={aoMudar} erro={erro} desabilitado={desabilitado}
        opcoes={[...(semConta ? [{ valor: null, rotulo: semConta }] : []), ...(conhecida ? [] : [{ valor, rotulo: 'Conta atual' }]), ...opcoes]}
        semBusca={opcoes.length <= OPCOES_PARA_BUSCAR} rotuloDaBusca="Buscar conta" textoVazio="Nenhuma conta encontrada." semEscolha="Escolher" />
      {ajuda ? <Texto variante="pequeno">{ajuda}</Texto> : null}
    </ComRotulo>
  );
}

/**
 * "Entrou na conta" da baixa manual (uma ou em lote): começa na conta padrão da forma e acompanha a troca de forma até a pessoa
 * escolher outra. "Sem conta" só existe quando a forma não tem padrão, porque a API usaria o padrão no lugar. Sem conta
 * cadastrada, com a trava "só os próprios alunos" ou se as contas não carregarem, o campo não aparece e nada vai no pedido.
 */
export function useContaDaBaixa(forma: FormaDePagamento | null): { noPedido: { contaId?: string | null }; campo: ReactNode } {
  const { soAlunosProprios } = useSessao();
  const contas = useCarregar(podeChamarApi('/financeiro/contas', soAlunosProprios) ? 'contas-da-baixa' : null, () => contasDoFinanceiro());
  const [escolha, setEscolha] = useState<{ forma: FormaDePagamento | null; contaId: string | null } | null>(null);
  if (contas.erro) {
    return { noPedido: {}, campo: <Texto variante="pequeno">Não foi possível carregar as contas. O pagamento entra na conta escolhida para esta forma, se houver.</Texto> };
  }
  const ativas = contasParaEscolher(contas.dados?.contas ?? []);
  if (ativas.length === 0) return { noPedido: {}, campo: null };
  const padrao = forma ? contaDaBaixa(forma, contas.dados) : null;
  const contaId = escolha && escolha.forma === forma ? escolha.contaId : padrao;
  return {
    noPedido: { contaId },
    campo: <CampoDaConta rotulo="Entrou na conta" contas={ativas} valor={contaId} semConta={padrao ? null : 'Sem conta'} aoMudar={(id) => setEscolha({ forma, contaId: id })} />,
  };
}

const estilos = StyleSheet.create({ campo: { gap: espaco(0.5) } });
