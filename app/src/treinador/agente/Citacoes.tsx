import { BookOpen, FileX } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Href } from 'expo-router';

import { ErroApi } from '../../api/cliente';
import { detalheDaFonte } from '../../api/rotas';
import type { CitacaoDoAgente } from '../../api/tipos';
import { citacaoAbre, FONTE_EXCLUIDA, lugarDaCitacao, nomeDaCitacao } from '../../dominio/respostaDoAgente';
import { caminhoDoItem } from '../../dominio/rotasDasConfiguracoes';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useAgente } from './agente';
import { QUEBRA } from './fontes/CartaoDaFonte';
import { useIrPara } from './useIrPara';

type AoAbrir = (c: CitacaoDoAgente) => void;

/** O número da citação; na explicação das Fontes é só desenho. */
export function Disco({ citacao, passando }: { citacao: CitacaoDoAgente; passando?: boolean }) {
  const { cores } = useTema();
  const abre = citacaoAbre(citacao);
  return (
    <View style={[estilos.disco, { backgroundColor: !abre ? 'transparent' : passando ? cores.sobre : cores.superficie, borderColor: abre ? cores.bordaCampo : cores.divisor }]}>
      <Texto style={estilos.numero} cor={abre ? cores.texto : cores.textoSuave}>{citacao.numero}</Texto>
    </View>
  );
}

/**
 * O alvo de 44 px cresce para a direita e para baixo do número: ali ele nunca cobre outro número, porque o que vem depois no
 * texto fica por cima. `hitSlop` faz o mesmo no aparelho.
 */
const FOLGA = { top: 2, left: 2, right: 24, bottom: 24 };

/** O número no ponto da frase que saiu de um trecho. */
export function NumeroDaCitacao({ citacao, aoAbrir }: { citacao: CitacaoDoAgente; aoAbrir: AoAbrir }) {
  const nome = `Fonte ${citacao.numero}: ${nomeDaCitacao(citacao)}`;
  if (!citacaoAbre(citacao)) return <View role="img" aria-label={nome} style={estilos.noTexto}><Disco citacao={citacao} /></View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={nome} onPress={() => aoAbrir(citacao)} hitSlop={FOLGA} style={estilos.noTexto}>
      {(estado) => <><View style={estilos.alvo} /><Disco citacao={citacao} passando={sobre(estado)} /></>}
    </Pressable>
  );
}

/** Passando de quatro, três ficam à vista e as outras atrás do "Ver mais". */
const FONTES_A_VISTA = 3;

/** As fontes da resposta abaixo dela, com nome e lugar: no celular é mais fácil tocar aqui do que no número. */
export function FontesDaResposta({ citacoes, aoAbrir }: { citacoes: readonly CitacaoDoAgente[]; aoAbrir: AoAbrir }) {
  const { cores } = useTema();
  const [todas, setTodas] = useState(false);
  const visiveis = todas || citacoes.length === FONTES_A_VISTA + 1 ? citacoes : citacoes.slice(0, FONTES_A_VISTA);
  const resto = citacoes.length - visiveis.length;
  return (
    <View style={[estilos.fontes, { borderTopColor: cores.divisor }]}>
      <Texto variante="rotulo">Fontes</Texto>
      <View role="list" aria-label="Fontes da resposta">
        {visiveis.map((c) => {
          const lugar = lugarDaCitacao(c);
          const textos = (
            <View style={estilos.textos}>
              <Texto variante="suave" cor={citacaoAbre(c) ? cores.texto : undefined} numberOfLines={1}>{nomeDaCitacao(c)}</Texto>
              {lugar ? <Texto variante="pequeno" numberOfLines={1}>{lugar}</Texto> : null}
            </View>
          );
          return (
            <View key={c.numero} role="listitem">
              {citacaoAbre(c) ? (
                <Pressable accessibilityRole="button" accessibilityLabel={[`Abrir o trecho da fonte ${c.numero}: ${nomeDaCitacao(c)}`, lugar].filter(Boolean).join(', ')} onPress={() => aoAbrir(c)}
                  style={(estado) => [estilos.linha, sobre(estado) && { backgroundColor: cores.sobre }]}>
                  <Disco citacao={c} />{textos}
                </Pressable>
              ) : <View style={estilos.linha}><Disco citacao={c} />{textos}</View>}
            </View>
          );
        })}
      </View>
      {resto > 0 ? <Botao rotulo={`Ver mais ${resto}`} rotuloAcessivel={`Ver mais ${resto} fontes`} tipo="fantasma" tamanho="pequeno" cheio={false} style={estilos.verMais} aoTocar={() => setTodas(true)} /> : null}
    </View>
  );
}

/** O trecho citado, lido na hora do toque. É dado: aparece como texto puro, sem link nem marcação. */
export function FolhaDaCitacao({ citacao, aoFechar }: { citacao: CitacaoDoAgente; aoFechar: () => void }) {
  const agente = useAgente()!;
  const irPara = useIrPara();
  const { dados, erro, recarregar } = useCarregar(citacao.fonteId, (id) => detalheDaFonte(id).catch((e: unknown) => {
    if (codigoApi(e) === 'AGENTE_INDISPONIVEL') agente.desligado();
    throw e;
  }));
  const trecho = dados?.trechos.find((t) => t.id === citacao.trechoId);
  const excluida = erro instanceof ErroApi && erro.status === 404;
  const { titulo, pagina } = trecho ?? citacao;
  const abrirFonte = () => {
    aoFechar();
    depoisDeFecharAsFolhas(() => irPara(`${caminhoDoItem('assistente-de-ia')}?fonte=${citacao.fonteId}` as Href));
  };
  return (
    <Folha visivel titulo={dados?.fonte.nome ?? nomeDaCitacao(citacao)} subtitulo={[`Fonte ${citacao.numero}`, pagina ? `Página ${pagina}` : null].filter(Boolean).join(' · ')} aoFechar={aoFechar}
      rodape={excluida ? undefined : <Botao rotulo="Abrir em Fontes" tipo="secundario" Icone={BookOpen} aoTocar={abrirFonte} />}>
      {excluida ? <Vazio Icone={FileX} nivel={3} titulo={FONTE_EXCLUIDA} texto="Alguém excluiu esta fonte depois da resposta. O texto dela não existe mais." />
        : erro ? <MensagemErro texto={`Não deu para carregar o trecho. ${textoDoErro(erro)}`} erro={erro} tentarDeNovo={recarregar} />
          : !dados ? <Esqueleto texto="Carregando o trecho" cartoes={1} />
            : !trecho ? <Vazio Icone={FileX} nivel={3} titulo="Trecho não encontrado" texto="A fonte mudou depois da resposta. Abra a fonte para ler o texto de agora." />
              : (
                <View testID="trecho-citado" style={estilos.trecho}>
                  {titulo ? <Texto variante="subtitulo" nivel={3} style={QUEBRA}>{titulo}</Texto> : null}
                  <Texto selectable style={QUEBRA}>{trecho.texto}</Texto>
                </View>
              )}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  noTexto: { marginLeft: espaco(0.5) },
  alvo: { position: 'absolute', top: -FOLGA.top, left: -FOLGA.left, right: -FOLGA.right, bottom: -FOLGA.bottom },
  disco: { minWidth: 18, alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: espaco(0.5) },
  numero: { fontFamily: fontes.semi, fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'] },
  fontes: { borderTopWidth: 1, paddingTop: espaco(1) },
  // O realce passa do texto; a borda esquerda continua a da resposta.
  linha: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1), marginHorizontal: -espaco(1), paddingHorizontal: espaco(1), borderRadius: RAIO_CONTROLE },
  textos: { flexShrink: 1, minWidth: 0 },
  // O rótulo na mesma borda das linhas: o botão só texto tem recuo próprio.
  verMais: { marginLeft: -espaco(1.5) },
  trecho: { gap: espaco(1) },
});
