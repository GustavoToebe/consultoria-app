import { Check, ExternalLink } from 'lucide-react-native';
import { useId, useRef } from 'react';
import { Platform, Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import type { PerfilEquipe } from '../../api/equipeTipos';
import { resumoDoPerfil } from '../../dominio/perfilEquipe';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../../tema/tokens';
import { Grade } from '../../ui/Grade';
import { coresDaEdicao } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

type Focavel = { focus: () => void };
/** `hrefAttrs` é do react-native-web (vira `target`/`rel` do `<a>`); o tipo do React Native não o conhece. */
type PropsDeAncora = PressableProps & { href: string; hrefAttrs: { target: string; rel: string } };

const web = Platform.OS === 'web';
/** Largura mínima de um cartão: abaixo de duas disto, um por linha. */
const MINIMO_DO_CARTAO = 240;
const VAO = espaco(1);

/**
 * Perfil do membro em cartões de escolha (Editar membro, 14/12; `docs/planos/editar-membro-14-12.md`, D2 a D5): um cartão por
 * perfil da lista real (os personalizados inclusive), com o nome e o resumo (`resumoDoPerfil`). Duas colunas quando cabem e,
 * com número ímpar, o último ocupa a linha toda (`Grade ultimaLinha="esticar"`: sem buraco). Escolhido: borda de 2 px na cor
 * de ação, fundo tingido e ✓ (a exceção tonal da 4.1, a mesma do `EscolhaEmCartoes`). Teclado do `radiogroup` da APG (só o
 * escolhido no Tab, setas movem foco e escolha). "Ver permissões" fica fora do rádio (link dentro de rádio não funciona no
 * leitor de tela), só na web (outra aba) e só para o perfil que a página do perfil mostra (`comPermissoes`).
 */
export function EscolhaDoPerfil({ rotulo, perfis, valor, aoMudar, comPermissoes }: {
  rotulo: string;
  perfis: readonly PerfilEquipe[];
  valor: string;
  aoMudar: (id: string) => void;
  comPermissoes: (p: PerfilEquipe) => boolean;
}) {
  const { cores } = useTema();
  const id = useId();
  const radios = useRef<(Focavel | null)[]>([]);
  const marcada = perfis.findIndex((p) => p.id === valor);
  const noTab = marcada >= 0 ? marcada : 0;
  const tingido = coresDaEdicao(cores).fundoDoBloco;

  const escolher = (i: number, focar: boolean) => {
    const p = perfis[i];
    if (!p) return;
    if (p.id !== valor) aoMudar(p.id);
    if (focar) radios.current[i]?.focus();
  };
  const aoTeclar = (i: number) => (e: { key: string; repeat?: boolean; preventDefault: () => void }) => {
    const n = perfis.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') escolher((i + 1) % n, true);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') escolher((i - 1 + n) % n, true);
    else if (e.key === ' ') { if (!e.repeat) escolher(i, false); }
    else return;
    e.preventDefault();
  };

  return (
    <View style={estilos.grupo}>
      <Texto variante="rotulo" cor={cores.texto} aria-hidden>{rotulo}</Texto>
      <View role="radiogroup" aria-label={rotulo}>
        <Grade gap={VAO} colunas={(largura) => (largura >= 2 * MINIMO_DO_CARTAO + VAO ? 2 : 1)} ultimaLinha="esticar">
          {perfis.map((p, i) => {
            const escolhido = i === marcada;
            const idDoResumo = `${id}-${i}`;
            const resumo = resumoDoPerfil(p);
            // A borda cresce 1 px para dentro: o conteúdo não pula ao escolher.
            const recuo = espaco(1.5) - (escolhido ? 1 : 0);
            const link: PropsDeAncora | null = web && comPermissoes(p) ? {
              href: `/treinador/equipe/perfis/${encodeURIComponent(p.id)}`,
              hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' },
              accessibilityRole: 'link',
              accessibilityLabel: `Ver permissões de ${p.nome} em outra aba`,
              style: estilos.link,
            } : null;
            return (
              <View key={p.id} testID="cartao-do-perfil"
                style={[estilos.cartao, escolhido
                  ? { borderColor: cores.acao, borderWidth: 2, backgroundColor: tingido }
                  : { borderColor: cores.bordaCampo, borderWidth: 1, backgroundColor: cores.superficie }]}>
                <Pressable
                  ref={(no) => { radios.current[i] = no as Focavel | null; }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: escolhido }}
                  aria-checked={escolhido}
                  accessibilityLabel={p.nome}
                  accessibilityHint={web ? undefined : resumo}
                  aria-describedby={web ? idDoResumo : undefined}
                  tabIndex={i === noTab ? 0 : -1}
                  onPress={() => escolher(i, false)}
                  {...({ onKeyDown: aoTeclar(i) } as object)}
                  style={(estado) => [estilos.radio, { padding: recuo, backgroundColor: !escolhido && sobre(estado) ? cores.superficie2 : 'transparent' }]}>
                  <View style={estilos.textos}>
                    <Texto variante="bloco">{p.nome}</Texto>
                    <Texto variante="suave" nativeID={idDoResumo}>{resumo}</Texto>
                  </View>
                  <View aria-hidden style={[estilos.marca, escolhido ? { backgroundColor: cores.acao } : { borderColor: cores.bordaCampo, borderWidth: 2 }]}>
                    {escolhido ? <Check size={14} color={cores.sobreAcao} strokeWidth={3} /> : null}
                  </View>
                </Pressable>
                {link ? (
                  <View style={{ paddingHorizontal: recuo, paddingBottom: espaco(0.5) }}>
                    <Pressable {...link}>
                      <Texto style={[estilos.textoDoLink, { color: cores.texto }]}>Ver permissões</Texto>
                      <ExternalLink size={14} color={cores.texto} strokeWidth={2} aria-hidden />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </Grade>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1) },
  cartao: { flexGrow: 1, borderRadius: RAIO },
  // Os cantos do rádio seguem os do cartão: o anel de foco (`:focus-visible`) acompanha a curva.
  radio: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), borderRadius: RAIO - 1 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  marca: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  link: { alignSelf: 'flex-start', minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  textoDoLink: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
});
