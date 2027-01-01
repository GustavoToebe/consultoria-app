import { Ban, LayoutList, MessageCircle, Plus, Tag, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { caberNoItem, GRUPOS_DO_APRENDIZADO, type GrupoDoAprendizado, type GruposDoAprendizado as Grupos } from '../../dominio/aprenderComPosts';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { elementoDaWeb } from '../../ui/Balao';
import { Botao } from '../../ui/Botao';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';

const ICONES: Record<GrupoDoAprendizado, LucideIcon> = { jeitoDeFalar: MessageCircle, assuntos: Tag, formatos: LayoutList, evitar: Ban };

/** Os quatro grupos do que o Over achou, uma frase por campo. Campo em branco não é guardado. */
export function GruposDoAprendizado({ grupos, erro, travado, aoMudar }: {
  grupos: Grupos;
  erro: { grupo: GrupoDoAprendizado; indice: number; texto: string } | null;
  travado: boolean;
  aoMudar: (grupos: Grupos) => void;
}) {
  const { cores } = useTema();
  const caixa = useRef<View>(null);
  // A API recusou uma linha: a pessoa já volta a ela (cada tentativa traz um erro novo).
  useEffect(() => { if (erro) elementoDaWeb(caixa.current)?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [erro]);
  return (
    <View ref={caixa} style={estilos.grupos}>
      {GRUPOS_DO_APRENDIZADO.map(({ grupo, titulo }) => {
        const itens = grupos[grupo];
        const trocar = (novos: string[]) => aoMudar({ ...grupos, [grupo]: novos });
        const Icone = ICONES[grupo];
        return (
          <View key={grupo} role="group" aria-label={titulo} style={estilos.grupo}>
            <View style={estilos.topo}>
              <Icone size={18} color={cores.textoSuave} aria-hidden />
              <Texto variante="bloco" nivel={3} style={estilos.titulo}>{titulo}</Texto>
              <Botao rotulo="Adicionar" rotuloAcessivel={`Adicionar em ${titulo}`} tipo="secundario" tamanho="pequeno" Icone={Plus} desabilitado={travado} aoTocar={() => trocar([...itens, ''])} />
            </View>
            {itens.length ? itens.map((item, i) => (
              // O campo que nasce vazio é o do "Adicionar": já recebe o foco.
              <CampoQueCresce key={i} rotulo={titulo} rotuloOculto rotuloAcessivel={`${titulo}, item ${i + 1}`} valor={item} linhas={1} maximoDeLinhas={6} maxLength={caberNoItem(grupo)} autoFocus={!item} editable={!travado}
                erro={erro?.grupo === grupo && erro.indice === i ? erro.texto : null} aoMudar={(t) => trocar(itens.map((x, j) => (j === i ? t : x)))}
                acao={travado ? undefined : <IconeBotao Icone={X} rotulo={`Tirar o item ${i + 1} de ${titulo}`} aoTocar={() => trocar(itens.filter((_, j) => j !== i))} />} />
            )) : <Texto variante="suave">Nada aqui.</Texto>}
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  grupos: { gap: espaco(3) },
  grupo: { gap: espaco(1) },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  titulo: { flex: 1, minWidth: 0 },
});
