import { Eye, FlaskConical, Link2, ShieldCheck, Smartphone, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ConteudoDoMeuPlano } from '../../aluno/financeiro/CartaoMeuPlano';
import { ConteudoDoAcessoPausado } from '../../aluno/financeiro/ConteudoDoAcessoPausado';
import { pagamentoDoAluno } from '../../aluno/financeiro/pagamentoDoAluno';
import { BlocoDaConta, SecaoDaConta } from '../../aluno/conta/SecaoDaConta';
import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import {
  comInfinitePayDeExemplo, FALTA_SALVAR_A_INFINITETAG, faltaSalvarAInfiniteTag, financeiroDeExemplo, oQueFaltaNaPrevia, podeCompararComInfinitePay, resumoDaPrevia,
  SITUACOES_DA_PREVIA, WHATSAPP_DE_EXEMPLO, type FormasNaTela, type SituacaoDaPrevia,
} from '../../dominio/previaDoRecebimento';
import { AVISO_DADOS_DE_EXEMPLO, AVISO_DO_LINK_PROPRIO, AVISO_SEM_DINHEIRO, avisoDoCelular, LARGURA_DO_CELULAR } from '../../dominio/recebimento';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Alerta } from '../../ui/Estados';
import { Esqueleto } from '../../ui/Esqueleto';
import { ProvedorDaPrevia } from '../../ui/emPrevia';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { Inerte } from '../marca/Escala';

const TITULO = 'O que o aluno vê';
const nada = () => undefined;

/**
 * "O que o aluno vê" (pedido do Gustavo, 28/11; refeita em 22/12): as peças REAIS do aluno, o "Meu plano" da Conta
 * (`ConteudoDoMeuPlano`) e a tela de acesso pausado (`ConteudoDoAcessoPausado`), sobre dados de exemplo
 * (`financeiroDeExemplo`) com as formas que estão na tela, salvas ou não. Mudou no app, muda aqui. O segmento troca a situação da
 * cobrança; a moldura tem a altura do conteúdo. O desenho fica fora do toque, do Tab e do leitor de tela (`Inerte`, que lê o
 * resumo), e em `ProvedorDaPrevia` os botões de pagar, copiar e falar não fazem nada. Web, iPhone e Android mostram a mesma
 * coisa; com a chave de uma loja desligada, `avisoDoCelular` diz a diferença numa linha.
 */
export function PreviaDoRecebimento({ formas, naoSalvo, aoIrParaATag }: {
  /** `null` enquanto as formas carregam. */
  formas: FormasNaTela | null;
  /** O que está na tela ainda não foi salvo. */
  naoSalvo: boolean;
  /** Leva ao campo da InfiniteTag; ausente para quem só lê (não há campo, nem o que configurar). */
  aoIrParaATag?: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { cores, bordas } = useTema();
  const { pagarNoIos, pagarNoAndroid } = useSessao();
  const [situacao, setSituacao] = useState<SituacaoDaPrevia>('A_VENCER');
  const [verExemplo, setVerExemplo] = useState(false);
  if (!formas) return <Cartao titulo={TITULO}><Esqueleto /></Cartao>;

  const comparar = !!aoIrParaATag && podeCompararComInfinitePay(formas);
  // Configurou de verdade com o exemplo aberto: a prévia volta sozinha ao que está na tela.
  const exemplo = comparar && verExemplo;
  const mostradas = exemplo ? comInfinitePayDeExemplo(formas) : formas;
  const dados = financeiroDeExemplo(situacao, mostradas, hoje);
  const pagamento = pagamentoDoAluno(dados, 'web', {});
  const resumo = resumoDaPrevia(situacao, dados.abertas.flatMap((c) => pagamento.acoesDaCobranca(c)));
  const celular = avisoDoCelular({ pagarNoIos, pagarNoAndroid });
  const avisos: ItemComIcone[] = [
    { icone: FlaskConical, texto: AVISO_DADOS_DE_EXEMPLO },
    ...(mostradas.estado.linkProprio ? [{ icone: Link2, texto: AVISO_DO_LINK_PROPRIO }] : []),
    ...(celular ? [{ icone: Smartphone, texto: celular }] : []),
    { icone: ShieldCheck, texto: AVISO_SEM_DINHEIRO },
  ];
  const alternarExemplo = () => {
    // Na "Paga" não há botão de pagar para mostrar.
    if (!exemplo && situacao === 'PAGA') setSituacao('A_VENCER');
    setVerExemplo(!exemplo);
  };

  return (
    <Cartao titulo={TITULO} descricao="Muda junto com o que você configura ao lado.">
      <Escolha rotulo="Situação da cobrança" compacta distribuida valor={situacao} aoMudar={setSituacao} opcoes={SITUACOES_DA_PREVIA.map((o) => ({ ...o }))} />
      <View style={estilos.corpo}>
        <View style={[estilos.celular, { borderColor: cores.bordaCampo, backgroundColor: cores.painel }]}>
          <View accessibilityLiveRegion="polite" aria-live="polite" style={[estilos.topo, { borderBottomColor: cores.divisor, borderBottomWidth: bordas.item }]}>
            <Selo texto="Prévia · nada é enviado" pilula Icone={Eye} />
            {exemplo ? <Selo texto="Exemplo com a InfinitePay" pilula /> : naoSalvo ? <Selo texto="Ainda não salvo" tipo="atencao" /> : null}
          </View>
          <View role="img" aria-label={resumo} accessible accessibilityLabel={resumo}>
            <Inerte>
              <ProvedorDaPrevia value>
                <View testID="tela-da-previa" style={estilos.tela}>
                  {situacao === 'PAUSADO' ? (
                    <ConteudoDoAcessoPausado dados={dados} podePagar acoesDaCobranca={pagamento.acoesDaCobranca} whatsapp={WHATSAPP_DE_EXEMPLO} email={null}
                      aoVerificar={nada} aoMudar={nada} aoAbrirCheckout={nada} aoSair={nada} />
                  ) : (
                    <SecaoDaConta chave="previa-do-plano" titulo="Meu plano">
                      <BlocoDaConta><ConteudoDoMeuPlano dados={dados} pagamento={pagamento} aoMudar={nada} aoAbrirCheckout={nada} /></BlocoDaConta>
                    </SecaoDaConta>
                  )}
                </View>
              </ProvedorDaPrevia>
            </Inerte>
          </View>
        </View>

        <View style={estilos.apoio}>
          {faltaSalvarAInfiniteTag(formas) ? (
            <Alerta tom="atencao" texto={FALTA_SALVAR_A_INFINITETAG}>
              {aoIrParaATag ? (
                <Pressable accessibilityRole="link" onPress={aoIrParaATag} style={estilos.link}>
                  <Texto style={[estilos.textoDoLink, { color: cores.texto }]}>Ir para a InfiniteTag</Texto>
                </Pressable>
              ) : null}
            </Alerta>
          ) : null}
          {oQueFaltaNaPrevia(formas).map((f) => <Alerta key={f} tom="atencao" texto={f} />)}
          {comparar ? (
            <View style={estilos.comparacao}>
              <Texto>Com a InfinitePay, o aluno paga direto por aqui</Texto>
              <Botao rotulo={exemplo ? 'Voltar ao que está configurado' : 'Ver como ficaria'} tipo="secundario" Icone={exemplo ? Undo2 : Eye} aoTocar={alternarExemplo} />
            </View>
          ) : null}
          <ListaComIcones itens={avisos} compacta />
        </View>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  // O apoio sempre embaixo do celular (pedido do Gustavo): ao lado, a coluna dele acabaria centenas de px antes da moldura.
  corpo: { gap: espaco(2) },
  celular: { width: '100%', maxWidth: LARGURA_DO_CELULAR, borderWidth: 1, borderRadius: RAIO + 8, overflow: 'hidden' },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(1), paddingHorizontal: espaco(1.5) },
  tela: { padding: espaco(1.5), gap: espaco(3) },
  apoio: { gap: espaco(2) },
  comparacao: { gap: espaco(1) },
  link: { alignSelf: 'flex-start', minHeight: ALVO_TOQUE, justifyContent: 'center' },
  textoDoLink: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
});
