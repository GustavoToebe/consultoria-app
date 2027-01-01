import { useState, type ReactNode, type Ref, type RefObject } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import type { ContaFinanceira, FormaDePagamento } from '../../api/financeiroTipos';
import { contasDoFinanceiro } from '../../api/rotas';
import { contaDaBaixa, contasParaEscolher, ROTULO_DO_TIPO_DE_CONTA } from '../../dominio/movimentacoes';
import { podeChamarApi } from '../../dominio/permissoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { OPCOES_PARA_BUSCAR } from '../../ui/EscolhaEmFolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDaConta } from './FolhaDaConta';

/** Rótulo em cima do campo, como no `Campo`: a escolha suspensa fica alinhada com os campos de texto ao lado. */
export function ComRotulo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  const { cores } = useTema();
  return <View style={estilos.campo}><Texto aria-hidden variante="rotulo" cor={cores.texto}>{rotulo}</Texto>{children}</View>;
}

/** Quem lança mas não pode cadastrar conta vê isto no lugar do botão. */
export const SO_QUEM_ALTERA = 'Só quem pode alterar o Financeiro cadastra contas.';
const NOVA = 'nova-conta';

/**
 * "+ Cadastrar conta" no meio de um formulário: abre a `FolhaDaConta` por cima, sem mexer no que foi digitado. A conta criada entra
 * na lista na hora (sem esperar a recarga), vai para `criou` e o foco volta ao `campo`.
 */
export function useContaNova<C extends readonly ContaFinanceira[] | undefined>(contas: C, aoMudar: () => void) {
  const { suporte } = useSessao();
  const [criadas, setCriadas] = useState<ContaFinanceira[]>([]);
  const [pedido, setPedido] = useState<{ campo: RefObject<{ focus: () => void } | null>; criou?: (id: string) => void } | null>(null);
  const todas = (contas && [...contas, ...criadas.filter((n) => !contas.some((c) => c.id === n.id))]) as C | ContaFinanceira[];
  return {
    contas: todas,
    /** Ausente na sessão de suporte da Central: a API não a deixa criar conta. */
    cadastrar: suporte ? undefined : (campo: RefObject<{ focus: () => void } | null>, criou?: (id: string) => void) => setPedido({ campo, criou }),
    folha: pedido ? (
      <FolhaDaConta conta={null} contas={todas} aoFechar={() => setPedido(null)} aoMudar={(nova) => {
        aoMudar();
        if (!nova) return;
        setCriadas((a) => [...a, nova]);
        pedido.criou?.(nova.id);
        // Depois de a folha sair: o botão que a abriu pode ter dado lugar ao campo, e o foco se perderia.
        setTimeout(() => pedido.campo.current?.focus(), DEPOIS_DA_FOLHA);
      }} />
    ) : null,
  };
}
/** A folha ou lista que fecha devolve o foco antes de outra abrir; no celular, uma no lugar da outra no mesmo commit falha no iOS. */
const DEPOIS_DA_FOLHA = Platform.OS === 'web' ? 60 : 350;

/**
 * Escolha de uma conta. `semConta` nulo tira a opção vazia (transferência, "Definir conta"); a arquivada só aparece se já é a do
 * registro. `aoCadastrar` põe "+ Cadastrar conta" no fim da lista e, sem nenhuma conta, troca o campo pelo botão.
 */
export function CampoDaConta({ ref, rotulo, contas, valor, aoMudar, semConta = 'Sem conta', erro, desabilitado, ajuda, aoCadastrar }: {
  ref?: Ref<{ focus: () => void } | null>;
  rotulo: string;
  contas: readonly ContaFinanceira[];
  valor: string | null;
  aoMudar: (id: string | null) => void;
  semConta?: string | null;
  erro?: string | null;
  desabilitado?: boolean;
  ajuda?: string;
  aoCadastrar?: () => void;
}) {
  const opcoes = contasParaEscolher(contas, valor).map((c) => ({
    valor: c.id as string | null, rotulo: c.nome, detalhe: c.arquivada ? 'Arquivada' : ROTULO_DO_TIPO_DE_CONTA[c.tipo],
  }));
  // As contas ainda não chegaram (ou falharam): a do registro continua escolhida, sem virar "Sem conta".
  const conhecida = valor === null || opcoes.some((o) => o.valor === valor);
  if (aoCadastrar && opcoes.length === 0 && conhecida) {
    return <ComRotulo rotulo={rotulo}><Botao cheio rotulo="Cadastrar conta (opcional)" tipo="secundario" aoTocar={aoCadastrar} /></ComRotulo>;
  }
  return (
    <ComRotulo rotulo={rotulo}>
      <EscolhaSuspensa<string | null> ref={ref} rotulo={rotulo} rotuloFora valor={valor} erro={erro} desabilitado={desabilitado}
        aoMudar={(v) => { if (v === NOVA && aoCadastrar) setTimeout(aoCadastrar, DEPOIS_DA_FOLHA); else aoMudar(v); }}
        digitado={aoCadastrar ? { opcao: () => ({ valor: NOVA, rotulo: '+ Cadastrar conta' }) } : undefined}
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
