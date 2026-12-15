import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { adiarPesquisa, pesquisaPendente, type PesquisaPendente } from '../../api/satisfacao';
import { contornoDoCartao } from '../../dominio/preferencias';
import { DESTINO_DA_PESQUISA } from '../../dominio/satisfacao';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { useEmPrevia } from '../../ui/emPrevia';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

const TITULO = 'Como está sendo sua experiência?';
const NADA: PesquisaPendente = { disponivel: false, conviteId: null, expiraEm: null, areas: [] };

/**
 * Convite da pesquisa de satisfação no topo do Início, no desenho do `AvisoDePlanoNovo` mas neutro (cartão comum, sem
 * pintura). Só online e só com `GET /aluno/satisfacao/pendente` dizendo `disponivel`; carregando, com erro ou sem internet não
 * aparece (nada na cara do aluno). "Avaliar" (secundário: o primário da tela é o do Hoje) abre a pesquisa; "Agora não" some
 * na hora e pede ao servidor para esconder por 3 dias (falha é ignorada: o cartão volta na próxima abertura). Nada fica no aparelho.
 */
export function CartaoSatisfacao() {
  const { usuario } = useSessao();
  const { online } = useAluno();
  const chave = online && usuario ? `satisfacao-pendente:${usuario.id}` : null;
  const pendente = useCarregar(chave, () => pesquisaPendente());
  if (!chave || pendente.carregando || pendente.erro || !pendente.dados?.disponivel) return null;

  const adiar = () => {
    pendente.definir(NADA, chave);
    adiarPesquisa().catch(() => undefined);
  };
  return <ConviteDaSatisfacao aoAdiar={adiar} aoAvaliar={() => router.push(DESTINO_DA_PESQUISA)} />;
}

const MOTIVO_DA_PREVIA = 'Prévia: nada é enviado.';

/**
 * O desenho do convite, sem dado nem efeito: o `CartaoSatisfacao` do Início e a prévia do treinador ("Como o aluno vê", com
 * `ProvedorDaPrevia`: os dois botões ficam inertes; o motivo vai uma vez só, no "Avaliar", e a moldura da prévia já diz que nada é enviado).
 */
export function ConviteDaSatisfacao({ aoAdiar, aoAvaliar }: { aoAdiar: () => void; aoAvaliar: () => void }) {
  const { cores, bordas, preferencias } = useTema();
  const emPrevia = useEmPrevia();
  return (
    <View testID="cartao-satisfacao" role="region" aria-label={TITULO}
      style={[estilos.cartao, { backgroundColor: cores.superficie, borderWidth: bordas.bloco, borderColor: contornoDoCartao(cores, preferencias.contraste), boxShadow: cores.sombra }]}>
      <View style={estilos.textos}>
        <Texto variante="bloco" nivel={2}>{TITULO}</Texto>
        <Texto variante="suave">Avalie a sua consultoria. Leva menos de 1 minuto.</Texto>
      </View>
      <View style={estilos.acoes}>
        <Botao rotulo="Agora não" rotuloAcessivel="Agora não: lembrar depois" tipo="fantasma" aoTocar={aoAdiar} desabilitado={emPrevia} />
        <Botao rotulo="Avaliar" rotuloAcessivel="Avaliar a consultoria" tipo="secundario" aoTocar={aoAvaliar} desabilitado={emPrevia} motivo={MOTIVO_DA_PREVIA} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5), borderRadius: RAIO, paddingVertical: espaco(1.5), paddingHorizontal: espaco(2) },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 2 },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), marginLeft: 'auto' },
});
