import { Pressable, StyleSheet, View } from 'react-native';

import type { PontoDaDivisao } from '../api/tipos';
import { temAnilhas, textoDosPontos, type MontagemDoAparelho } from '../dominio/aparelho';
import { resumoDosAjustes } from '../dominio/cargaEAjustes';
import { textoDoPerfil } from '../dominio/perfilDeResistencia';
import type { SugestaoPorPonto } from '../dominio/pesoPorPonto';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';

/** O peso de um lado: "Cada lado" quando os dois são iguais; senão, um por lado. */
interface Lado { nome: string; pesos: string }
/** Uma linha da faixa: de onde veio, o peso de cada ponto (ou o pedido em %), a nota embaixo e a ação. */
interface Linha { titulo?: string; texto?: string; lados?: Lado[]; nota?: string | null; abre?: boolean; acao: { rotulo: string; acessivel: string; aoTocar: () => void } }

/**
 * A faixa da série na máquina com pontos de anilha (perfil de resistência): o que o aluno lançou de cada lado; ainda sem lançar e com a
 * carga de hoje conhecida, uma sugestão só (`pesoPorPontoDaSerie`), com um "Usar"; sem nenhum dos dois, o pedido do treinador em %
 * e o da última vez.
 * Com mais de três pontos, um por linha e a ação embaixo: lado a lado não cabe no celular.
 * Tocar no texto de uma sugestão abre a folha com ela, como no cartão "Da última vez".
 */
export function FaixaDosPontos({ numero, divisao, sugestao, montagem, anterior, aoAbrir, aoUsarSugestao }: {
  numero: number;
  divisao: readonly PontoDaDivisao[];
  /** Nulo quando não há carga de hoje de onde partir, ou o aluno já pôs outro peso na série. */
  sugestao: SugestaoPorPonto | null;
  /** A gravada na série; sem anilhas, só a máquina e os ajustes. */
  montagem: MontagemDoAparelho | null;
  /** A da última vez (ou da série anterior), quando foi lançada nestes pontos. */
  anterior: { titulo: string; montagem: MontagemDoAparelho; aoUsar: () => void } | null;
  aoAbrir: () => void;
  aoUsarSugestao: () => void;
}) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const lados = (m: MontagemDoAparelho): Lado[] => {
    const [e, d] = [m.esquerdo, m.direito].map((l) => textoDosPontos(l, unidade) ?? 'sem peso') as [string, string];
    return e === d ? [{ nome: 'Cada lado', pesos: e }] : [{ nome: 'Lado esquerdo', pesos: e }, { nome: 'Lado direito', pesos: d }];
  };
  const muitos = divisao.length > 3;
  const umPorLinha = (t: string) => (muitos ? t.replaceAll(' · ', '\n') : t);
  const emTexto = (l: Lado[] | undefined) => l?.map((x) => `${x.nome}: ${x.pesos}`).join('. ') ?? '';
  const usar = (l: Lado[], aoTocar: () => void): Linha['acao'] => ({ rotulo: 'Usar', acessivel: `Usar na série ${numero}. ${emTexto(l)}`, aoTocar });
  const deOndeVeio = (o: SugestaoPorPonto) => (o.origem === 'PERCENTUAL' ? `${o.percentual}% da WS` : o.origem === 'WS_ANTERIOR' ? 'Igual à WS anterior'
    : `Pedido do treinador: ${textoDoPerfil({ divisao: [...divisao] })}`);
  const ajustes = montagem && (montagem.ajustes.length || montagem.perfil) ? resumoDosAjustes(montagem.ajustes, montagem.perfil) : null;
  const paraUsar = (m: MontagemDoAparelho, aoTocar: () => void): Linha => { const l = lados(m); return { lados: l, abre: true, acao: usar(l, aoTocar) }; };
  const linhas: Linha[] = montagem && temAnilhas(montagem)
    ? [{ lados: lados(montagem), nota: ajustes, acao: { rotulo: 'Mudar', acessivel: `Mudar o peso de cada ponto da série ${numero}`, aoTocar: aoAbrir } }]
    : sugestao ? [{ ...paraUsar(sugestao.montagem, aoUsarSugestao), nota: [deOndeVeio(sugestao), ajustes].filter(Boolean).join(' · ') }]
      : [
        {
          titulo: 'Pedido do treinador', texto: textoDoPerfil({ divisao: [...divisao] }) ?? 'Peso em cada ponto', nota: ajustes,
          acao: { rotulo: 'Lançar peso', acessivel: `Lançar peso de cada ponto da série ${numero}`, aoTocar: aoAbrir },
        },
        ...(anterior ? [{ ...paraUsar(anterior.montagem, anterior.aoUsar), titulo: anterior.titulo }] : []),
      ];
  return (
    <View style={[estilos.faixa, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      {linhas.map((l, i) => {
        const conteudo = (
          <>
            {l.titulo ? <Texto variante="pequeno">{l.titulo}</Texto> : null}
            {l.texto ? <Texto style={estilos.forte}>{umPorLinha(l.texto)}</Texto> : null}
            {l.lados?.map((x) => (
              <View key={x.nome}>
                <Texto style={estilos.forte}>{x.nome}</Texto>
                <Texto numerico style={estilos.pesos}>{umPorLinha(x.pesos)}</Texto>
              </View>
            ))}
            {l.nota ? <Texto numerico variante="pequeno">{l.nota}</Texto> : null}
          </>
        );
        return (
          <View key={i} style={[estilos.linha, muitos && estilos.coluna, i > 0 && { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
            {l.abre ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`${[l.titulo, emTexto(l.lados), l.nota].filter(Boolean).join('. ')}. Mudar antes de usar na série ${numero}`} onPress={aoAbrir}
                style={(estado) => [muitos ? null : estilos.textos, estilos.abrir, sobre(estado) && { backgroundColor: cores.sobre }]}>
                {conteudo}
              </Pressable>
            ) : <View style={muitos ? null : estilos.textos}>{conteudo}</View>}
            <Botao rotulo={l.acao.rotulo} rotuloAcessivel={l.acao.acessivel} tipo="secundario" aoTocar={l.acao.aoTocar} />
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  faixa: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(1) },
  coluna: { flexDirection: 'column', alignItems: 'stretch' },
  textos: { flex: 1, minWidth: 0 },
  abrir: { minHeight: ALVO_TOQUE, justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  forte: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  pesos: { fontSize: 14, lineHeight: 20 },
});
