import { Pencil } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { ConteudoDieta } from '../../api/tipos';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { IconeBotao } from '../../ui/IconeBotao';
import type { usePlanoEditor } from '../plano/usePlanoEditor';

/**
 * Nome do modelo de dieta (30/11, cópia do `treino/NomeDoModeloDeTreino`): o nome é o título da tela e se edita pelo
 * "Editar nome" do cabeçalho. Sem nome (modelo novo, ou apagado) o campo fica aberto com o erro, porque o "Salvar modelo"
 * depende dele. Substitui o cartão "Sobre o modelo" (que só tinha o nome).
 */
export function NomeDoModeloDeDieta({ editor, aberto, aoConcluir }: {
  editor: ReturnType<typeof usePlanoEditor<ConteudoDieta>>;
  aberto: boolean;
  aoConcluir: () => void;
}) {
  const e = editor.estado;
  if (!e) return null;
  const vazio = !e.titulo.trim();
  if (!aberto && !vazio) return null;
  return (
    <View style={estilos.linha}>
      <View style={estilos.campo}>
        <Campo rotulo="Nome do modelo" valor={e.titulo} aoMudar={(titulo) => editor.alterar(() => ({ titulo }))} maxLength={120}
          erro={vazio ? 'Informe o nome do modelo.' : null} autoFocus={aberto} />
      </View>
      {vazio ? null : <Botao rotulo="Concluir" tipo="secundario" aoTocar={aoConcluir} />}
    </View>
  );
}

/** Altura da primeira linha do título do `Cabecalho` (a do `AjudaDoCabecalho`). */
const LINHA_DO_TITULO = 32;

/**
 * O lápis "Editar nome" ao lado do título (cópia do da `EditorDeTreino`): o alvo de 44 centrado na primeira linha do título
 * com margens negativas, para não descer nem alongar a linha do título.
 */
export function LapisDoNome({ aoTocar }: { aoTocar: () => void }) {
  const { fatorTexto } = useTema();
  return (
    <View style={{ marginVertical: (escalar(LINHA_DO_TITULO, fatorTexto) - ALVO_TOQUE) / 2 }}>
      <IconeBotao moldura Icone={Pencil} rotulo="Editar nome" aoTocar={aoTocar} />
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: espaco(1) },
  campo: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0 },
});
