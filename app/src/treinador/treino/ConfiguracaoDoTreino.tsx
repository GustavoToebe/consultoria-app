import { ChevronDown } from 'lucide-react-native';
import { useId, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ConteudoTreino } from '../../api/tipos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { ConfiguracaoDoPlano } from '../plano/ConfiguracaoDoPlano';
import type { usePlanoEditor } from '../plano/usePlanoEditor';

/** Abaixo disto (largura do próprio bloco), Metodologia e Objetivo empilham: lado a lado o Objetivo ficaria com menos de ~350 px. */
const LARGURA_LADO_A_LADO = 900;
const DICA_DA_METODOLOGIA = 'Orienta as novas séries; as que já existem continuam editáveis.';
const LIMITE_DAS_ORIENTACOES = 8000;
/** Orientações: nascem com 4 linhas e crescem com o texto até ~60% da janela; dali, rolam por dentro. */
const LINHAS_MINIMAS_DAS_ORIENTACOES = 4;
const ALTURA_DA_LINHA = 22;

/**
 * "Configuração do plano" do treino (arranjo de 10/12): Título na largura toda, com o período da pasta na dica; embaixo,
 * Metodologia (cerca de 1/3, a dica dela abaixo do seletor) e Objetivo (uma linha, o resto); por fim, Orientações gerais
 * na largura toda, que crescem com o texto e mostram o contador. Abaixo de 900 px do bloco, tudo empilha. A metodologia
 * mora só aqui, em qualquer largura (o exercício não a repete).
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
  const [largura, setLargura] = useState(0);
  const janela = useWindowDimensions().height;
  const estado = editor.estado;
  if (!estado) return null;
  const c = estado.conteudo;
  const ladoALado = largura >= LARGURA_LADO_A_LADO;
  const maximoDeLinhas = Math.max(LINHAS_MINIMAS_DAS_ORIENTACOES, Math.floor((0.6 * janela) / ALTURA_DA_LINHA));
  const orientacoes = c.orientacoes ?? '';
  if (leitura) {
    return (
      <ConfiguracaoDoPlano editor={editor} modelo={modelo} leitura resumo={resumoDaConfiguracao(c)}>
        <View onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))} style={[estilos.textos, ladoALado ? estilos.ladoALado : null]}>
          <View style={ladoALado ? estilos.metodologiaAoLado : null}><CampoLeitura rotulo="Metodologia" valor={c.metodologia?.nome ?? 'Nenhuma vinculada'} /></View>
          <View style={ladoALado ? estilos.objetivo : null}><CampoLeitura rotulo="Objetivo" valor={c.objetivo?.trim()} /></View>
        </View>
        <View style={estilos.largura}><CampoLeitura rotulo="Orientações gerais" valor={orientacoes.trim()} /></View>
      </ConfiguracaoDoPlano>
    );
  }
  return (
    <ConfiguracaoDoPlano
      editor={editor}
      modelo={modelo}
      periodoNaDica
      aberta={aberta}
      focar={focar}
      resumo={resumoDaConfiguracao(c, simples)}>
      <View onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))} style={[estilos.textos, ladoALado ? estilos.ladoALado : null]}>
        {simples ? null : (
          <View style={ladoALado ? estilos.metodologiaAoLado : null}>
            <SeletorDeMetodologia nome={c.metodologia?.nome ?? null} aoTocar={aoTrocarMetodologia} />
          </View>
        )}
        <View style={ladoALado ? estilos.objetivo : null}>
          <Campo
            rotulo="Objetivo (opcional)"
            placeholder="Ex.: ganho de força com boa técnica"
            valor={c.objetivo ?? ''}
            // O objetivo é uma linha (vai no resumo da faixa): a quebra colada vira espaço.
            aoMudar={(t) => editor.alterarConteudo((a) => ({ ...a, objetivo: t.replace(/\n/g, ' ') || null }))}
            maxLength={200}
          />
        </View>
      </View>
      <View style={estilos.largura}>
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
      </View>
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
      <Texto variante="rotulo" accessible={false}>Metodologia</Texto>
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

/** Resumo na faixa, à vista também recolhida (10/11): "Objetivo: hipertrofia · Metodologia: Padrão"; no Simples, só o objetivo. */
export function resumoDaConfiguracao(c: Pick<ConteudoTreino, 'objetivo' | 'metodologia'>, simples = false): string {
  const objetivo = c.objetivo ? `Objetivo: ${c.objetivo}` : 'Sem objetivo';
  if (simples) return objetivo;
  return [objetivo, c.metodologia ? `Metodologia: ${c.metodologia.nome}` : 'Sem metodologia'].join(' · ');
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
  // Sem teto (11/12): Metodologia + Objetivo e as Orientações vão até a borda do cartão em qualquer tela ("sem faixa vazia").
  textos: { width: '100%', gap: espaco(2) },
  largura: { width: '100%' },
  ladoALado: { flexDirection: 'row', alignItems: 'flex-start' },
  metodologiaAoLado: { flex: 1, minWidth: 0 },
  objetivo: { flex: 2, minWidth: 0 },
});
