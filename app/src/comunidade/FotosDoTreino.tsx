import { Image } from 'expo-image';
import { Check, Eye } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AVISO_DAS_FOTOS_DO_TREINO } from '../dominio/fotosDaPublicacao';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { coresDoDesabilitado } from '../ui/desabilitado';
import { MensagemErro } from '../ui/Estados';
import { coresDaSelecao } from '../ui/selecao';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { type AnexosDoTreino, type FotoDoTreino, fotosDoTreino } from './anexosDoTreino';

const LADO = 88;

/** O treino tem foto em algum lugar (aparelho ou servidor)? Sem nenhuma, a seção nem aparece (e nada é buscado). */
export const treinoTemFoto = (a: AnexosDoTreino) => a.noServidor || a.locais.some((m) => m.tipo === 'FOTO');

/**
 * "Fotos do treino" na Nova publicação: as fotos que o aluno pôs no treino (privadas: só ele e o treinador veem), todas
 * DESMARCADAS, com o aviso "Todos da comunidade vão ver" antes delas. Marcar envia uma cópia ao mural (quem marca é a
 * folha); a foto do treino não muda. Seleção neutra (superfície de seleção + contorno forte + ✓), nunca a cor da marca.
 */
export function FotosDoTreino({ anexos, online, marcadas, enviando, podeMarcar, motivo, aoAlternar }: {
  anexos: AnexosDoTreino;
  online: boolean;
  marcadas: ReadonlySet<string>;
  /** A foto do treino cuja cópia está subindo agora (uma por vez). */
  enviando: string | null;
  podeMarcar: (id: string) => boolean;
  /** Por que não dá para marcar mais (sem vaga ou sem internet): vai no leitor de tela da foto apagada; na tela, o mesmo
   * motivo já aparece uma vez, sob o "Adicionar foto" logo acima. */
  motivo: string | null;
  aoAlternar: (foto: FotoDoTreino) => void;
}) {
  const { cores } = useTema();
  const cinza = coresDoDesabilitado(cores);
  const lista = useCarregar(treinoTemFoto(anexos) ? `fotos-do-treino:${anexos.sessaoId}` : null, () => fotosDoTreino(anexos, online));
  if (!treinoTemFoto(anexos) || (lista.dados && !lista.dados.length)) return null;

  const fotos = lista.dados ?? [];
  return (
    <View style={estilos.bloco}>
      <Texto variante="rotulo">Fotos do treino</Texto>
      <View style={estilos.aviso}>
        <Eye size={16} color={cores.textoSuave} aria-hidden />
        <Texto variante="suave">{AVISO_DAS_FOTOS_DO_TREINO}</Texto>
      </View>
      {lista.erro ? (
        <MensagemErro texto="Não foi possível carregar as fotos do treino." erro={lista.erro} tentarDeNovo={lista.recarregar} />
      ) : !lista.dados ? (
        <View accessibilityRole="progressbar" accessibilityLabel="Carregando as fotos do treino" style={estilos.grade}>
          <View style={[estilos.foto, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]} />
        </View>
      ) : (
        <View style={estilos.grade}>
          {fotos.map((f, i) => {
            const marcada = marcadas.has(f.id);
            const subindo = enviando === f.id;
            const apagada = !podeMarcar(f.id) || (!!enviando && !subindo);
            const sel = coresDaSelecao(cores, marcada);
            return (
              <Pressable
                key={f.id}
                accessibilityRole="checkbox"
                accessibilityLabel={`Foto ${i + 1} do treino`}
                accessibilityState={{ checked: marcada, disabled: apagada, busy: subindo }}
                aria-checked={marcada}
                aria-disabled={apagada}
                aria-busy={subindo}
                accessibilityHint={apagada && motivo ? motivo : undefined}
                disabled={apagada}
                onPress={() => aoAlternar(f)}
                style={({ pressed }) => [estilos.foto, {
                  borderColor: marcada ? sel.borda : cores.divisor,
                  borderWidth: marcada ? 2 : 1,
                  backgroundColor: pressed ? cores.sobre : cores.superficie2,
                  opacity: apagada && !marcada ? 0.55 : 1,
                }]}>
                <Image source={{ uri: f.uri }} cachePolicy="none" contentFit="cover" style={estilos.imagem} aria-hidden />
                <View style={[estilos.marca, {
                  backgroundColor: marcada ? cores.texto : cores.campo,
                  borderColor: marcada ? cores.texto : apagada ? cinza.borda : cores.bordaCampo,
                }]}>
                  {subindo ? <ActivityIndicator size="small" color={cores.fundo} /> : marcada ? <Check size={16} color={cores.fundo} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Outro grupo dentro das fotos: o dobro do vão de dentro do grupo.
  bloco: { gap: espaco(1), marginTop: espaco(1) },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  foto: { width: LADO, height: LADO, borderRadius: RAIO, overflow: 'hidden' },
  imagem: { width: '100%', height: '100%' },
  // A caixa do ✓ no canto, como a `CaixaSelecao` (24 px), sobre a foto.
  marca: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderWidth: 1, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
});
