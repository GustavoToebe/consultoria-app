import { router, useLocalSearchParams } from 'expo-router';
import { CircleCheck, Clock, Download, Hash, List, TriangleAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { painelFinanceiro } from '../../api/rotas';
import { abaAoAbrir, type AbaDoFinanceiro } from '../../dominio/abasDoFinanceiro';
import { REGRAS_DOS_SEGMENTOS } from '../../dominio/atalhosDeCobrancas';
import { periodoDoMes } from '../../dominio/financeiro';
import { podeChamarApi } from '../../dominio/permissoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_LISTA } from '../../tema/tokens';
import { type Responsabilidade } from '../../treinador/EscolhaResponsabilidade';
import { AbaCobrancas } from '../../treinador/financeiro/AbaCobrancas';
import { AbaLembretes } from '../../treinador/financeiro/AbaLembretes';
import { AbaMovimentacoes } from '../../treinador/financeiro/AbaMovimentacoes';
import { AbaPlanos } from '../../treinador/financeiro/AbaPlanos';
import { AbaRecebimentoOnline } from '../../treinador/financeiro/AbaRecebimentoOnline';
import { FolhaDeExportacao } from '../../treinador/financeiro/FolhaDeExportacao';
import { VisaoGeral } from '../../treinador/financeiro/VisaoGeral';
import { Abas } from '../../ui/Abas';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { comIcones } from '../../ui/ListaComIcones';
import { Tela } from '../../ui/Tela';
import { useCarregar } from '../../ui/useCarregar';

const ABAS: { valor: AbaDoFinanceiro; rotulo: string }[] = [
  { valor: 'visao', rotulo: 'Visão geral' },
  { valor: 'cobrancas', rotulo: 'Cobranças' },
  { valor: 'planos', rotulo: 'Planos' },
  // Extrato, A pagar, Contas e Resultado. O valor no endereço é o antigo: os links que já circulam continuam valendo.
  { valor: 'lancamentos', rotulo: 'Movimentações' },
  { valor: 'lembretes', rotulo: 'Lembretes' },
  // Formas de recebimento (Pix, link próprio, Manual) e, com o módulo da InfinitePay ligado, a conta InfinitePay.
  { valor: 'recebimento', rotulo: 'Recebimento' },
];

/** Um ícone por regra do ⓘ em Cobranças. */
const ICONES_DOS_SEGMENTOS = [Clock, TriangleAlert, CircleCheck, List, Hash] as const;

/**
 * Financeiro: o que os alunos pagam ao treinador (planos comerciais, cobranças, painel e lançamentos avulsos). Só com
 * `FINANCEIRO_LER` e o módulo de pagamentos ligado para a consultoria (a guarda é `podeAcessarTela`); `FINANCEIRO_ALTERAR`
 * liberta os botões que mudam algo. Só online: nada do financeiro fica guardado no aparelho. Não confundir com a
 * assinatura da consultoria, que fica em Assinatura e faturas.
 */
export default function FinanceiroDoTreinador() {
  const hoje = useHojeEmBrasilia();
  const { pode, soAlunosProprios } = useSessao();
  // A aba mora no endereço (`?aba=`): tocar numa aba é um passo do histórico, então o voltar a desfaz. Os filtros das
  // Cobranças e das Movimentações moram no endereço também (cada aba lê os seus); os mini-cartões do Início trazem o ponto
  // de partida das Cobranças (`?situacao=VENCIDA`, ou `ABERTA&vencimento=PROXIMOS_7_DIAS`) e o `?meus=true` de lá.
  const { aba: abaPedida, meus } = useLocalSearchParams<{ aba?: string; meus?: string }>();
  // Com "só os próprios alunos" a API fecha Movimentações: a aba some, e o endereço digitado cai na Visão geral.
  const abas = ABAS.filter((a) => a.valor !== 'lancamentos' || podeChamarApi('/financeiro/lancamentos', soAlunosProprios));
  const { preferencias, preferenciasLidas, escolherPreferencia } = useTema();
  const ultima = preferencias.ultimaAbaDoFinanceiro;
  const aba = abaAoAbrir({ pedida: abaPedida, meus: meus === 'true', ultima, permitidas: abas.map((a) => a.valor) });
  // Sem aba no endereço, ele passa a dizer a última usada (troca, não empilha): o voltar entre abas continua certo. Com aba, ela vira a última.
  const semEndereco = !abaPedida && meus !== 'true';
  useEffect(() => {
    if (!preferenciasLidas) return;
    if (semEndereco) router.setParams({ aba });
    else if (aba === abaPedida && aba !== ultima) escolherPreferencia({ ultimaAbaDoFinanceiro: aba });
  }, [aba, abaPedida, escolherPreferencia, preferenciasLidas, semEndereco, ultima]);
  // Com alteração não salva (Lembretes, Recebimento), trocar de aba pergunta antes: a rota é a mesma, então o `beforeRemove`
  // da guarda não dispara sozinho (lembretes e recebimento, 19/11).
  const { confirmar } = useSaidaGuardada();
  const setAba = (valor: AbaDoFinanceiro) => { if (valor !== aba) confirmar(() => router.push({ pathname: '/treinador/financeiro', params: { aba: valor } })); };
  const [escopo, setEscopo] = useState<Responsabilidade>(meus === 'true' ? 'meus' : 'todos');
  const [exportando, setExportando] = useState(false);
  const podeAlterar = pode('FINANCEIRO_ALTERAR');
  // O painel do mês, uma busca por visita à tela: serve à explicação da exportação
  // (`historicoFinanceiroParcial` só vem no `/financeiro/painel`). As abas não mostram mais a ressalva do histórico parcial nem
  // a frase dos registros disponíveis (25/11, pedido do Gustavo); o campo continua vindo da API. Falha aqui não esconde lista
  // nem bloqueia aba.
  const mes = periodoDoMes(hoje);
  const painelDoMes = useCarregar(`financeiro-painel-do-mes|${mes.de}`, () => painelFinanceiro({ ...mes, meus: false }));

  return (
    <Tela largura={LARGURA_LISTA} bordas={['top']}>
      <Cabecalho titulo="Financeiro" mostrarMarca="celular"
        descricao="O que os seus alunos pagam a você: planos, cobranças e recebimentos. O aluno vê o plano e as cobranças na Conta dele. O app não recebe nem guarda dinheiro."
        // Em Cobranças o ⓘ diz a regra de cada segmento, e o "Exportar CSV" mora na linha dos filtros (exporta o filtrado; 21/12).
        descricaoEmLista={aba === 'cobrancas' ? comIcones(REGRAS_DOS_SEGMENTOS, ICONES_DOS_SEGMENTOS) : undefined}
        acoes={aba !== 'cobrancas' && pode('FINANCEIRO_LER') && podeChamarApi('/financeiro/exportacao', soAlunosProprios) ? <Botao rotulo="Exportar" tipo="secundario" Icone={Download} aoTocar={() => setExportando(true)} /> : undefined} />
      {/* Ativação manual, como na ficha do aluno: com a pergunta de saída, a aba que recebe o foco de volta (Continuar editando)
          não pode trocar sozinha e perguntar de novo. */}
      <Abas abas={abas} ativa={aba} aoMudar={setAba} ativacao="manual" vao={espaco(3)}>
      <View style={{ gap: espaco(2) }}>
        {/* Ainda sem saber a última usada, nenhuma aba é montada: a Visão geral piscaria. */}
        {aba === 'visao' && (preferenciasLidas || !semEndereco) ? <VisaoGeral escopo={escopo} aoMudarEscopo={setEscopo} /> : null}
        {aba === 'cobrancas' ? <AbaCobrancas podeAlterar={podeAlterar} /> : null}
        {aba === 'planos' ? <AbaPlanos podeAlterar={podeAlterar} /> : null}
        {aba === 'lancamentos' ? <AbaMovimentacoes podeAlterar={podeAlterar} /> : null}
        {aba === 'lembretes' ? <AbaLembretes podeAlterar={podeAlterar} /> : null}
        {aba === 'recebimento' ? <AbaRecebimentoOnline podeAlterar={podeAlterar} /> : null}
      </View>
      </Abas>
      {exportando ? <FolhaDeExportacao aoFechar={() => setExportando(false)} painel={painelDoMes.dados} /> : null}
    </Tela>
  );
}
