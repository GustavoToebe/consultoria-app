import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Emblema as EmblemaDaApi } from '../api/gamificacaoTipos';
import { NOME_DA_RARIDADE, textoDoXp } from '../dominio/gamificacao';
import { dataParaTela } from '../dominio/formatos';
import { hojeEmBrasilia } from '../dominio/financeiro';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { BarraProgresso } from '../ui/BarraProgresso';
import { Emblema } from '../ui/Emblema';
import { Texto } from '../ui/Texto';

/**
 * Um emblema em linha: desenho, nome, raridade escrita e, conforme o caso, a data em que veio ou o quanto falta. Secreto
 * ainda não ganho vem com `alvo` zero e não revela nada.
 */
export function LinhaDoEmblema({ emblema: e, novo = false, style }: { emblema: EmblemaDaApi; novo?: boolean; style?: StyleProp<ViewStyle> }) {
  const { cores } = useTema();
  const ganho = !!e.conquistadoEm;
  const oculto = !ganho && e.alvo === 0;
  const detalhe = [NOME_DA_RARIDADE[e.raridade], e.xp > 0 ? textoDoXp(e.xp) : null].filter(Boolean).join(' · ');
  const situacao = ganho ? `Conquistado em ${dataParaTela(hojeEmBrasilia(new Date(e.conquistadoEm!)))}` : null;
  return (
    <View testID={`emblema-${e.tipo}`} style={[estilos.linha, { backgroundColor: cores.superficie2 }, style]}>
      <Emblema face={e} tamanho={56} bloqueado={!ganho} oculto={oculto} />
      <View style={estilos.textos}>
        <Texto style={estilos.titulo}>{e.titulo}</Texto>
        {oculto ? <Texto variante="pequeno">Aparece quando você conquistar.</Texto> : (
          <>
            <Texto variante="pequeno">{novo ? `Novo · ${detalhe}` : detalhe}</Texto>
            <Texto variante="pequeno">{e.descricao}</Texto>
          </>
        )}
        {situacao ? <Texto variante="pequeno" numerico>{situacao}</Texto> : null}
        {!ganho && !oculto ? (
          <View style={estilos.progresso}>
            <BarraProgresso feitas={e.atual} total={e.alvo} cor={cores.conquista} trilho={cores.faixaForte}
              rotulo={`Progresso de ${e.titulo}`} valorEmTexto={`${e.atual} de ${e.alvo}`} />
            <Texto variante="pequeno" numerico>{`${e.atual} de ${e.alvo}`}</Texto>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Os emblemas lado a lado quando cabem (mínimo de 260 cada), um por linha no celular. */
export function ListaDeEmblemas({ itens, novos }: { itens: readonly EmblemaDaApi[]; novos?: ReadonlySet<string> }) {
  return (
    <View style={estilos.lista}>
      {itens.map((e) => <LinhaDoEmblema key={e.tipo} emblema={e} novo={novos?.has(e.tipo)} style={estilos.item} />)}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  item: { flexGrow: 1, flexShrink: 1, flexBasis: 260 },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), padding: espaco(1.5), borderRadius: RAIO_CONTROLE },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  titulo: { fontFamily: fontes.semi },
  progresso: { gap: espaco(0.5), paddingTop: espaco(0.5) },
});
