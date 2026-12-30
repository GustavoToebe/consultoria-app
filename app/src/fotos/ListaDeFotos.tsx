import { Ellipsis, Pencil, Plus, Weight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useHojeIso } from '../aluno/useDiaDeHoje';
import type { FotoDaLinha } from '../api/tipos';
import { blocosDeFotos, haQuantoTempoDaFoto, type BlocoDeFotos } from '../dominio/blocosDeFotos';
import { dataParaTela } from '../dominio/formatos';
import { pesoComCasas } from '../dominio/variacaoDoPeso';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { IconeBotao } from '../ui/IconeBotao';
import { ImagemProtegida } from '../ui/ImagemProtegida';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';

const VAO = espaco(1);
/** Entre um bloco e outro (e entre as duas colunas): o quádruplo do vão de dentro. */
const ENTRE_BLOCOS = espaco(4);
const LARGURA_DA_FOTO = 180;
const PROPORCAO = 3 / 4;
/** Duas colunas quando cada uma mostra pelo menos três fotos na largura cheia. */
const MINIMO_DA_COLUNA = 3 * LARGURA_DA_FOTO + 2 * VAO;

/** O que a equipe pode fazer com o peso de cada data; sem isto (aluno, revisão, sem permissão) o peso é só leitura. */
export interface PesoNasFotos {
  podeEditar: (data: string) => boolean;
  aoEditar: (data: string) => void;
}

/** Um bloco por data, da mais recente à mais antiga: data, há quanto tempo, peso, diferença, origem e as fotos com a posição. */
export function ListaDeFotos({ fotos, todas, baixar, aoAbrir, aoAbrirMenu, peso }: {
  fotos: readonly FotoDaLinha[];
  /** Sem filtro: a diferença de peso é para a data anterior de verdade, mesmo que ela esteja escondida. */
  todas: readonly FotoDaLinha[];
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  aoAbrir: (foto: FotoDaLinha) => void;
  /** Só com permissão: o "…" aparece nas fotos que a equipe adicionou (origem `HISTORICO`). */
  aoAbrirMenu?: (foto: FotoDaLinha) => void;
  peso?: PesoNasFotos;
}) {
  const { cores } = useTema();
  const [largura, setLargura] = useState(0);
  const colunas = largura >= 2 * MINIMO_DA_COLUNA + ENTRE_BLOCOS ? 2 : 1;
  const daColuna = (largura - ENTRE_BLOCOS * (colunas - 1)) / colunas;
  // Duas por linha no celular; daí para cima, quantas couberem na largura cheia.
  const porLinha = Math.max(2, Math.floor((daColuna + VAO) / (LARGURA_DA_FOTO + VAO)));
  const tamanho = Math.min(LARGURA_DA_FOTO, Math.floor((daColuna - VAO * (porLinha - 1)) / porLinha));
  const diferencas = new Map(blocosDeFotos(todas).map((b) => [b.data, b.diferenca]));
  const blocos = blocosDeFotos(fotos);
  const linhas = Array.from({ length: Math.ceil(blocos.length / colunas) }, (_, i) => blocos.slice(i * colunas, (i + 1) * colunas));
  return (
    <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={estilos.lista}>
      {largura > 0 ? linhas.map((linha, i) => (
        <View key={linha[0].data} style={[estilos.linha, i > 0 ? [estilos.divisoria, { borderTopColor: cores.divisor }] : null]}>
          {linha.map((b) => (
            <View key={b.data} role="group" aria-label={`Fotos de ${dataParaTela(b.data)}`} testID="bloco-de-fotos" style={[estilos.bloco, { width: daColuna }]}>
              <Cabecalho bloco={b} diferenca={diferencas.get(b.data) ?? null} peso={peso} />
              <View style={estilos.fotos}>
                {b.fotos.map((f) => (
                  <View key={f.fotoId} style={{ width: tamanho }}>
                    {/* Botão próprio: o `imagebutton` da `ImagemProtegida` não vira papel nenhum na web. */}
                    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir foto: ${f.posicao || 'Foto'}, ${dataParaTela(f.data)}`} onPress={() => aoAbrir(f)} style={estilos.foto}>
                      <ImagemProtegida chave={`lista:${f.fotoId}`} carregar={() => baixar(f)} descricao={f.posicao} tamanho={tamanho} altura={Math.round(tamanho / PROPORCAO)} dentroDeBotao />
                    </Pressable>
                    <View style={estilos.legenda}>
                      <Texto variante="pequeno" cor={cores.texto} numberOfLines={2} style={estilos.posicao}>{f.posicao || 'Foto'}</Texto>
                      {aoAbrirMenu && f.origem === 'HISTORICO'
                        ? <IconeBotao compacto Icone={Ellipsis} rotulo={`Mais ações da foto: ${f.posicao || 'Foto'}, ${dataParaTela(f.data)}`} aoTocar={() => aoAbrirMenu(f)} /> : null}
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      )) : null}
    </View>
  );
}

function Cabecalho({ bloco: b, diferenca, peso }: { bloco: BlocoDeFotos; diferenca: string | null; peso?: PesoNasFotos }) {
  const hoje = useHojeIso();
  const { cores } = useTema();
  const data = dataParaTela(b.data);
  const editavel = peso?.podeEditar(b.data);
  return (
    <View style={estilos.cabecalho}>
      <Texto variante="bloco" nivel={3} numerico>{data}</Texto>
      <Texto variante="suave">{haQuantoTempoDaFoto(b.data, hoje)}</Texto>
      {b.pesoKg !== null ? (
        <View style={estilos.peso}>
          {/* O selo se alinha ao topo sozinho: a caixa em volta o põe no meio da linha. */}
          <View><Selo pilula Icone={Weight} texto={`${pesoComCasas(b.pesoKg)} kg`} /></View>
          {/* Neutra: subir ou descer de peso só tem sentido com a meta. */}
          {diferenca ? <Texto variante="pequeno" numerico cor={cores.texto} accessibilityLabel={`${diferenca} desde a data anterior com peso`}>{diferenca}</Texto> : null}
          {editavel ? <IconeBotao compacto Icone={Pencil} rotulo={`Editar o peso de ${data}`} cor={cores.textoSuave} aoTocar={() => peso?.aoEditar(b.data)} /> : null}
        </View>
      ) : editavel ? <Botao rotulo="Peso" rotuloAcessivel={`Peso: adicionar em ${data}`} Icone={Plus} tipo="secundario" tamanho="pequeno" aoTocar={() => peso?.aoEditar(b.data)} /> : null}
      {b.origens.map((o) => <View key={o}><Selo texto={o} pilula /></View>)}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: ENTRE_BLOCOS },
  linha: { flexDirection: 'row', gap: ENTRE_BLOCOS },
  divisoria: { borderTopWidth: 1, paddingTop: ENTRE_BLOCOS },
  bloco: { gap: espaco(1.5) },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(0.5), minHeight: 44 },
  peso: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  fotos: { flexDirection: 'row', flexWrap: 'wrap', columnGap: VAO, rowGap: espaco(1.5) },
  foto: { borderRadius: RAIO },
  legenda: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32, gap: espaco(0.5) },
  posicao: { flexShrink: 1 },
});
