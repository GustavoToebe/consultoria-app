import { ChevronDown } from 'lucide-react-native';
import { useId } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ConteudoTreino } from '../../api/tipos';
import { resumoDoTreino } from '../../dominio/resumoDaConfiguracao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { ConfiguracaoDoPlano } from '../plano/ConfiguracaoDoPlano';
import type { usePlanoEditor } from '../plano/usePlanoEditor';

const DICA_DA_METODOLOGIA = 'Orienta as novas séries; as que já existem continuam editáveis.';
const LIMITE_DAS_ORIENTACOES = 8000;
/** Orientações: nascem com 4 linhas e crescem com o texto até ~60% da janela; dali, rolam por dentro. */
const LINHAS_MINIMAS_DAS_ORIENTACOES = 4;
const ALTURA_DA_LINHA = 22;

/**
 * "Configuração do plano" do treino, no arranjo comum dos três editores (22/12, `BlocosDaConfiguracao`): o bloco Plano (Título,
 * Metodologia com a dica embaixo, Objetivo e o período da pasta) e, ao lado, as Orientações gerais, que ocupam a sobra, crescem
 * com o texto e mostram o contador. A metodologia mora só aqui, em qualquer largura (o exercício não a repete).
 */
export function ConfiguracaoDoTreino({ editor, modelo, aberta = false, focar, simples = false, aoTrocarMetodologia, leitura = false }: {
  editor: ReturnType<typeof usePlanoEditor<ConteudoTreino>>;
  modelo: boolean;
  /** Abre na montagem (o editor remonta por `key` para abrir no "Ir à primeira pendência" de um campo daqui). */
  aberta?: boolean;
  /** Caminho do problema que a abriu: o campo dele recebe o foco. */
  focar?: string | null;
  /**
   * Modo Simples (`docs/planos/modo-simples-lista-unica.md`): sem a Metodologia (o Simples só grava séries de trabalho),
   * só Objetivo e Orientações gerais. Recolhido como nos outros modos (11/12, `configuracaoComecaAberta`).
   */
  simples?: boolean;
  aoTrocarMetodologia: () => void;
  /** Visualização (o editor em leitura, 14/12): Metodologia, Objetivo e Orientações como valores, sem campos. */
  leitura?: boolean;
}) {
  const janela = useWindowDimensions().height;
  const estado = editor.estado;
  if (!estado) return null;
  const c = estado.conteudo;
  const maximoDeLinhas = Math.max(LINHAS_MINIMAS_DAS_ORIENTACOES, Math.floor((0.6 * janela) / ALTURA_DA_LINHA));
  const orientacoes = c.orientacoes ?? '';
  if (leitura) {
    return (
      <ConfiguracaoDoPlano editor={editor} modelo={modelo} leitura resumo={resumoDoTreino(c)}
        blocos={[{ titulo: 'Orientações', largo: true, conteudo: <CampoLeitura rotulo="Orientações gerais" valor={orientacoes.trim()} /> }]}>
        <CampoLeitura rotulo="Metodologia" valor={c.metodologia?.nome ?? 'Nenhuma vinculada'} />
        <CampoLeitura rotulo="Objetivo" valor={c.objetivo?.trim()} />
      </ConfiguracaoDoPlano>
    );
  }
  return (
    <ConfiguracaoDoPlano editor={editor} modelo={modelo} aberta={aberta} focar={focar} resumo={resumoDoTreino(c, simples)} blocos={[{
      titulo: 'Orientações',
      largo: true,
      conteudo: (
        <CampoQueCresce
          rotulo="Orientações gerais (opcional)"
          placeholder="Ex.: beba água durante o treino e anote como se sentiu"
          valor={orientacoes}
          aoMudar={(t) => editor.alterarConteudo((a) => ({ ...a, orientacoes: t || null }))}
          ajuda={`${orientacoes.length.toLocaleString('pt-BR')} / ${LIMITE_DAS_ORIENTACOES.toLocaleString('pt-BR')} caracteres`}
          linhas={LINHAS_MINIMAS_DAS_ORIENTACOES}
          maximoDeLinhas={maximoDeLinhas}
          maxLength={LIMITE_DAS_ORIENTACOES}
        />
      ),
    }]}>
      {simples ? null : <SeletorDeMetodologia nome={c.metodologia?.nome ?? null} aoTocar={aoTrocarMetodologia} />}
      <Campo
        rotulo="Objetivo (opcional)"
        placeholder="Ex.: ganho de força com boa técnica"
        valor={c.objetivo ?? ''}
        // O objetivo é uma linha (vai no resumo da faixa): a quebra colada vira espaço.
        aoMudar={(t) => editor.alterarConteudo((a) => ({ ...a, objetivo: t.replace(/\n/g, ' ') || null }))}
        maxLength={200}
      />
    </ConfiguracaoDoPlano>
  );
}

/**
 * Parece um seletor (rótulo dentro, valor, seta), mas abre a folha "Vincular metodologia" do editor: a escolha precisa da
 * lista de receitas e da prévia de lá. shortcut: copia o botão do `ui/EscolhaSuspensa` (que sempre abre a própria lista);
 * se outra tela pedir um "campo que abre folha", vira peça do `ui/`.
 */
function SeletorDeMetodologia({ nome, aoTocar }: { nome: string | null; aoTocar: () => void }) {
  const { cores } = useTema();
  const idDaDica = `dica-metodologia-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const valor = nome ?? 'Nenhuma vinculada';
  // O rótulo em cima e a dica embaixo, como os campos vizinhos (Carbon): a caixa alinha com a do Objetivo ao lado.
  return (
    <View style={estilos.metodologia}>
      <Texto variante="rotulo" cor={cores.texto} accessible={false}>Metodologia</Texto>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Metodologia: ${valor}. ${nome ? 'Trocar' : 'Vincular'}.`}
        accessibilityHint={DICA_DA_METODOLOGIA}
        aria-haspopup="dialog"
        // O RN não tipa `aria-describedby`; o react-native-web o leva ao botão.
        {...({ 'aria-describedby': idDaDica } as object)}
        onPress={aoTocar}
        style={(estado) => [estilos.seletor, { borderColor: cores.bordaCampo, backgroundColor: sobre(estado) ? cores.sobre : cores.campo }]}>
        <Texto style={[estilos.valor, estilos.valores]} numberOfLines={1}>{valor}</Texto>
        <ChevronDown size={18} color={cores.textoSuave} strokeWidth={2} />
      </Pressable>
      <Texto variante="pequeno" nativeID={idDaDica}>{DICA_DA_METODOLOGIA}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  metodologia: { gap: espaco(0.5) },
  seletor: {
    width: '100%',
    minHeight: ALVO_TOQUE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
    paddingHorizontal: espaco(1.5),
    paddingVertical: espaco(0.5),
    borderWidth: 1,
    borderRadius: RAIO_CONTROLE,
  },
  valores: { flex: 1 },
  valor: { fontFamily: fontes.semi, fontSize: 15 },
});
