import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { TagLayout } from '../../dominio/tagsDeLayout';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { Campo } from '../Campo';
import { sobre } from '../sobre';
import { Texto } from '../Texto';

export interface PainelDeTagsProps {
  tags: readonly TagLayout[];
  aoEscolher: (codigo: string) => void;
  titulo?: string;
  dica?: string;
  desabilitado?: boolean;
  /**
   * `coluna` (Editar layout, 11/12): o painel ocupa a altura do pai, a lista rola por dentro só quando passa dela e cada grupo
   * abre e fecha pelo cabeçalho (com filtro, todos ficam abertos). `compacta` (padrão): lista com altura máxima e grupos fixos.
   */
  variante?: 'compacta' | 'coluna';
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
  variante = 'compacta',
}: PainelDeTagsProps) {
  const { cores } = useTema();
  const [busca, setBusca] = useState('');
  const [fechados, setFechados] = useState<ReadonlySet<string>>(new Set());
  const coluna = variante === 'coluna';
  const alternar = (nome: string) => setFechados((atual) => {
    const proximo = new Set(atual);
    if (!proximo.delete(nome)) proximo.add(nome);
    return proximo;
  });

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
        coluna ? estilos.cresce : null,
        { backgroundColor: cores.superficie, borderColor: cores.divisor },
      ]}>
      <View style={estilos.cabecalho}>
        <Texto variante="secao" nivel={3} style={{ color: cores.texto }}>
          {titulo}
        </Texto>
        {dica ? <Texto variante="pequeno">{dica}</Texto> : null}
      </View>

      <Campo
        rotulo="Filtrar tags"
        rotuloOculto
        valor={busca}
        aoMudar={setBusca}
        placeholder="Filtrar tags"
        editable={!desabilitado}
        autoCorrect={false}
        autoCapitalize="none"
      />

      <ScrollView
        style={coluna ? estilos.cresce : estilos.lista}
        contentContainerStyle={estilos.listaConteudo}
        keyboardShouldPersistTaps="handled">
        {grupos.length === 0 ? (
          <View style={estilos.vazio}>
            <Texto variante="pequeno">Nenhuma tag encontrada para &ldquo;{busca}&rdquo;.</Texto>
          </View>
        ) : (
          grupos.map((grupo, idx) => {
            const recolhivel = coluna && !!grupo.nome && !busca.trim();
            const aberto = !recolhivel || !fechados.has(grupo.nome ?? '');
            const Seta = aberto ? ChevronDown : ChevronRight;
            return (
            <View key={grupo.nome ?? `grupo-${idx}`} style={estilos.grupo}>
              {recolhivel ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${grupo.nome}, ${grupo.itens.length} ${grupo.itens.length === 1 ? 'tag' : 'tags'}`}
                  accessibilityState={{ expanded: aberto }}
                  onPress={() => alternar(grupo.nome ?? '')}
                  style={(estado) => [estilos.cabecalhoGrupo, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
                  <Seta size={16} color={cores.textoSuave} strokeWidth={2} />
                  <Texto variante="pequeno" style={[estilos.tituloGrupo, estilos.encolhe, { color: cores.textoSuave }]}>
                    {grupo.nome}
                  </Texto>
                  <Texto variante="pequeno" numerico aria-hidden style={{ color: cores.textoSuave }}>{grupo.itens.length}</Texto>
                </Pressable>
              ) : grupo.nome ? (
                <Texto variante="pequeno" style={[estilos.tituloGrupo, { color: cores.textoSuave }]}>
                  {grupo.nome}
                </Texto>
              ) : null}
              {aberto ? <View style={estilos.itensGrupo}>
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
                    <Texto style={[estilos.codigoTag, { color: cores.texto }]}>{tag.codigo}</Texto>
                    <Texto variante="pequeno" style={estilos.descricaoTag}>
                      {tag.descricao}
                    </Texto>
                  </Pressable>
                ))}
              </View> : null}
            </View>
            );
          })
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
  lista: {
    maxHeight: 460,
  },
  cresce: { flex: 1, minHeight: 0 },
  encolhe: { flex: 1 },
  cabecalhoGrupo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(0.75),
    minHeight: ALVO_TOQUE,
    paddingHorizontal: espaco(0.5),
    borderRadius: RAIO_CONTROLE,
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
