import { StyleSheet, View } from 'react-native';

import type { PontoDaDivisao } from '../api/tipos';
import { temAnilhas, textoDosPontos, type MontagemDoAparelho } from '../dominio/aparelho';
import { resumoDosAjustes } from '../dominio/cargaEAjustes';
import { textoDoPerfil } from '../dominio/perfilDeResistencia';
import type { BackoffPorPonto } from '../dominio/pesoPorPonto';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';

/** Uma linha da faixa: o que é, o peso de cada ponto e, se houver, a ação dela. */
interface Linha { rotulo: string; textos: string[]; acao?: { rotulo: string; acessivel: string; aoTocar: () => void } }

/**
 * A faixa da série na máquina de três pontos (perfil de resistência): o que o aluno lançou de cada lado; no back-off ainda não
 * lançado, a conta exata do percentual da WS e, embaixo, a mais próxima que dá para montar; sem nenhum dos dois, o pedido do
 * treinador em % e o da última vez.
 */
export function FaixaDosPontos({ numero, divisao, backoff, montagem, anterior, aoAbrir, aoUsarMontavel }: {
  numero: number;
  divisao: readonly PontoDaDivisao[];
  /** Nulo quando a série não é % da WS lançada nestes pontos, ou o aluno já pôs outro peso. */
  backoff: BackoffPorPonto | null;
  /** A gravada na série; sem anilhas, só a máquina e os ajustes. */
  montagem: MontagemDoAparelho | null;
  /** A da última vez (ou da série anterior), quando foi lançada nestes pontos. */
  anterior: { titulo: string; montagem: MontagemDoAparelho; aoUsar: () => void } | null;
  aoAbrir: () => void;
  aoUsarMontavel: (m: MontagemDoAparelho) => void;
}) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const lb = unidade === 'lb' ? ' (lb)' : '';
  const pontos = (lado: MontagemDoAparelho['esquerdo']) => textoDosPontos(lado, unidade) ?? 'sem peso';
  /** Um texto quando os dois lados são iguais; senão, um por lado. */
  const lados = (m: MontagemDoAparelho) => {
    const [e, d] = [pontos(m.esquerdo), pontos(m.direito)];
    return e === d ? [e] : [`Esquerdo: ${e}`, `Direito: ${d}`];
  };
  const usar = (m: MontagemDoAparelho, aoTocar: () => void): Linha['acao'] => ({ rotulo: 'Usar', acessivel: `Usar ${lados(m).join('. ')} na série ${numero}`, aoTocar });
  const mudar: Linha['acao'] = { rotulo: 'Mudar', acessivel: `Mudar o peso de cada ponto da série ${numero}`, aoTocar: aoAbrir };
  const doPedido = textoDoPerfil({ divisao: [...divisao] });
  const montavel = backoff?.montavel;
  const linhas: Linha[] = montagem && temAnilhas(montagem) ? [{ rotulo: `Cada lado${lb}`, textos: lados(montagem), acao: mudar }]
    : backoff ? [
      { rotulo: `${backoff.percentual}% da WS, cada lado${lb}`, textos: lados(backoff.exata), acao: mudar },
      ...(montavel ? [{ rotulo: 'Dá para montar com as suas anilhas', textos: lados(montavel), acao: usar(montavel, () => aoUsarMontavel(montavel)) }] : []),
    ] : [
      { rotulo: 'Pedido do treinador', textos: [doPedido ?? 'Peso em cada ponto'], acao: { rotulo: 'Lançar peso', acessivel: `Lançar peso de cada ponto da série ${numero}`, aoTocar: aoAbrir } },
      ...(anterior ? [{ rotulo: `${anterior.titulo}, cada lado${lb}`, textos: lados(anterior.montagem), acao: usar(anterior.montagem, anterior.aoUsar) }] : []),
    ];
  const ajustes = montagem && (montagem.ajustes.length || montagem.perfil) ? resumoDosAjustes(montagem.ajustes, montagem.perfil) : null;
  return (
    <View style={[estilos.faixa, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      {linhas.map((l, i) => (
        <View key={l.rotulo} style={[estilos.linha, i > 0 && { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
          <View style={estilos.textos}>
            <Texto variante="pequeno">{l.rotulo}</Texto>
            {l.textos.map((t) => <Texto key={t} style={estilos.pesos}>{t}</Texto>)}
            {i === 0 && ajustes ? <Texto variante="pequeno">{ajustes}</Texto> : null}
          </View>
          {l.acao ? <Botao rotulo={l.acao.rotulo} rotuloAcessivel={l.acao.acessivel} tipo="secundario" aoTocar={l.acao.aoTocar} /> : null}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  faixa: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(1) },
  textos: { flex: 1, minWidth: 0 },
  pesos: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
});
