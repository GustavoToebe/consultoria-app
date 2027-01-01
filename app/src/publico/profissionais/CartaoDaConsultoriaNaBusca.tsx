import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { urlDaApi } from '../../api/cliente';
import { caminhoDaCapaDaConsultoria, type CartaoDaConsultoria } from '../../api/paginaDaConsultoria';
import { alunosDaPagina, caminhoDaConsultoria, contagemDeAvaliacoes, notaEmTexto, notaParaTela } from '../../dominio/paginaDaConsultoria';
import { coresDaMarcaNaPagina } from '../../dominio/paginaDoProfissional';
import { ondeAtende } from '../../dominio/profissionais';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { LogoDaConsultoria } from '../../ui/EntrarComo';
import { EstrelaCheia } from '../../ui/Estrelas';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** Uma consultoria na busca, no mesmo formato do cartão do profissional: o cartão inteiro é o link para a página dela. */
export function CartaoDaConsultoriaNaBusca({ consultoria: c }: { consultoria: CartaoDaConsultoria }) {
  const { cores } = useTema();
  const [semCapa, setSemCapa] = useState(!c.temCapa);
  const caminho = caminhoDaConsultoria(c.codigo);
  const onde = ondeAtende(c);
  const alunos = alunosDaPagina(c.alunos);
  return (
    <View role="listitem" style={estilos.cresce}>
      <Pressable testID={`consultoria-${c.codigo}`} accessibilityRole="link"
        accessibilityLabel={[`Ver página de ${c.marca.nome}`, c.nota ? notaEmTexto(c.nota) : null, onde, alunos, c.especialidades].filter(Boolean).join('. ')}
        {...propsDeLink(caminho, () => router.push(caminho as never))}
        style={(estado) => [estilos.cartao, { backgroundColor: cores.superficie, borderColor: sobre(estado) ? cores.bordaCampo : cores.divisor, boxShadow: cores.sombra }]}>
        <View style={[estilos.capa, { backgroundColor: coresDaMarcaNaPagina(c.marca.corPrimaria, cores).capa.fundo }]}>
          {semCapa ? null : (
            <Image source={{ uri: urlDaApi(caminhoDaCapaDaConsultoria(c.codigo, c.capaAtualizadaEm, 480)) }} style={StyleSheet.absoluteFill}
              loading="lazy" contentFit="cover" onError={() => setSemCapa(true)} />
          )}
          <LogoDaConsultoria nome={c.marca.nome} logoUrl={c.marca.logoUrl} lado={64} />
        </View>
        <View style={estilos.textos}>
          <Texto variante="bloco" nivel={2} numberOfLines={3}>{c.marca.nome}</Texto>
          {c.nota ? (
            <View style={estilos.nota}>
              <EstrelaCheia />
              <Texto numerico style={estilos.media}>{notaParaTela(c.nota.media)}</Texto>
              <Texto variante="suave">{contagemDeAvaliacoes(c.nota.total)}</Texto>
            </View>
          ) : null}
          {onde ? <Texto variante="suave">{onde}</Texto> : null}
          {alunos ? <Texto variante="suave">{alunos}</Texto> : null}
          {c.especialidades ? <Texto variante="suave" numberOfLines={2}>{c.especialidades}</Texto> : null}
        </View>
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  cresce: { flexGrow: 1 },
  cartao: { flexGrow: 1, flexDirection: 'row', borderWidth: 1, borderRadius: RAIO, overflow: 'hidden', minHeight: 144 },
  capa: { width: 120, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.5), alignItems: 'flex-start', padding: espaco(1.5) },
  nota: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.5) },
  media: { fontFamily: fontes.semi },
});
