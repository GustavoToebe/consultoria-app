import { Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import type { TagLayout } from '../../dominio/tagsDeLayout';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { sobre } from '../sobre';
import { Texto } from '../Texto';

export interface PainelDeTagsProps {
  tags: readonly TagLayout[];
  aoEscolher: (codigo: string) => void;
  titulo?: string;
  dica?: string;
  desabilitado?: boolean;
}

function normalizarBusca(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function PainelDeTags({
  tags,
  aoEscolher,
  titulo = 'Tags disponíveis',
  dica = 'Toque numa tag para inserir na posição do cursor.',
  desabilitado = false,
}: PainelDeTagsProps) {
  const { cores } = useTema();
  const [busca, setBusca] = useState('');

  const grupos = useMemo(() => {
    const termo = normalizarBusca(busca);
    const filtradas = termo
      ? tags.filter(
          (t) =>
            normalizarBusca(t.codigo).includes(termo) ||
            normalizarBusca(t.descricao).includes(termo) ||
            normalizarBusca(t.grupo ?? '').includes(termo),
        )
      : tags;

    const temGrupo = filtradas.some((t) => Boolean(t.grupo));
    if (!temGrupo) {
      return filtradas.length > 0 ? [{ nome: null as string | null, itens: filtradas }] : [];
    }

    const mapa = new Map<string, TagLayout[]>();
    for (const tag of filtradas) {
      const chave = tag.grupo?.trim() || 'Gerais';
      const lista = mapa.get(chave);
      if (lista) lista.push(tag);
      else mapa.set(chave, [tag]);
    }
    return Array.from(mapa.entries()).map(([nome, itens]) => ({ nome: nome as string | null, itens }));
  }, [busca, tags]);

  return (
    <View
      style={[
        estilos.painel,
        { backgroundColor: cores.superficie, borderColor: cores.divisor },
      ]}>
      <View style={estilos.cabecalho}>
        <Texto variante="secao" nivel={3} style={{ color: cores.texto }}>
          {titulo}
        </Texto>
        {dica ? <Texto variante="pequeno">{dica}</Texto> : null}
      </View>

      <View
        style={[
          estilos.caixaBusca,
          { backgroundColor: cores.campo, borderColor: cores.bordaCampo },
        ]}>
        <Search size={16} color={cores.textoSuave} strokeWidth={2} />
        <TextInput
          value={busca}
          onChangeText={setBusca}
          placeholder="Filtrar tags..."
          placeholderTextColor={cores.textoSuave}
          accessibilityLabel="Filtrar tags"
          editable={!desabilitado}
          style={[estilos.entradaBusca, { color: cores.texto }]}
        />
      </View>

      <ScrollView
        style={estilos.lista}
        contentContainerStyle={estilos.listaConteudo}
        keyboardShouldPersistTaps="handled">
        {grupos.length === 0 ? (
          <View style={estilos.vazio}>
            <Texto variante="pequeno">Nenhuma tag encontrada para &ldquo;{busca}&rdquo;.</Texto>
          </View>
        ) : (
          grupos.map((grupo, idx) => (
            <View key={grupo.nome ?? `grupo-${idx}`} style={estilos.grupo}>
              {grupo.nome ? (
                <Texto variante="pequeno" style={[estilos.tituloGrupo, { color: cores.textoSuave }]}>
                  {grupo.nome}
                </Texto>
              ) : null}
              <View style={estilos.itensGrupo}>
                {grupo.itens.map((tag) => (
                  <Pressable
                    key={tag.codigo}
                    accessibilityRole="button"
                    accessibilityLabel={`Inserir tag ${tag.codigo}: ${tag.descricao}`}
                    accessibilityState={{ disabled: desabilitado }}
                    disabled={desabilitado}
                    onPress={() => aoEscolher(tag.codigo)}
                    style={(estado) => [
                      estilos.itemTag,
                      {
                        borderColor: cores.divisor,
                        backgroundColor:
                          sobre(estado) && !desabilitado ? cores.sobre : cores.superficie2,
                        opacity: desabilitado ? 0.5 : 1,
                      },
                    ]}>
                    <Texto style={[estilos.codigoTag, { color: cores.acao }]}>{tag.codigo}</Texto>
                    <Texto variante="pequeno" style={estilos.descricaoTag}>
                      {tag.descricao}
                    </Texto>
                  </Pressable>
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  painel: {
    borderWidth: 1,
    borderRadius: RAIO,
    padding: espaco(2),
    gap: espaco(1.5),
  },
  cabecalho: {
    gap: espaco(0.5),
  },
  caixaBusca: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
    minHeight: ALVO_TOQUE,
    borderWidth: 1,
    borderRadius: RAIO_CONTROLE,
    paddingHorizontal: espaco(1.5),
  },
  entradaBusca: {
    flex: 1,
    fontFamily: fontes.normal,
    fontSize: 15,
    paddingVertical: espaco(1),
  },
  lista: {
    maxHeight: 460,
  },
  listaConteudo: {
    gap: espaco(2),
  },
  grupo: {
    gap: espaco(0.75),
  },
  tituloGrupo: {
    fontFamily: fontes.semi,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  itensGrupo: {
    gap: espaco(0.75),
  },
  itemTag: {
    minHeight: ALVO_TOQUE,
    borderWidth: 1,
    borderRadius: RAIO_CONTROLE,
    paddingHorizontal: espaco(1.25),
    paddingVertical: espaco(1),
    justifyContent: 'center',
    gap: 2,
  },
  codigoTag: {
    fontFamily: fontes.monoSemi,
    fontSize: 13,
    lineHeight: 18,
  },
  descricaoTag: {
    lineHeight: 16,
  },
  vazio: {
    paddingVertical: espaco(2),
    alignItems: 'center',
  },
});
