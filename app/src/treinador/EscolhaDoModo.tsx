import { Check } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { modoDoEditorEfetivo, type ModoDoEditor } from '../dominio/preferencias';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO } from '../tema/tokens';
import { Interruptor } from '../ui/Campos';
import { Esqueleto } from '../ui/Esqueleto';
import { Selo } from '../ui/Selo';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { usePadraoDoEditor } from '../ui/usePadraoDoEditor';

/** "Novo treino" e "Nova semana de treino" no PC (02/12): os dois cartões do modo cabem lado a lado. */
export const LARGURA_NOVO_TREINO = 680;

const MODOS: { valor: ModoDoEditor; titulo: string; descricao: string; publico: string }[] = [
  { valor: 'SIMPLES', titulo: 'Simples', descricao: 'Uma linha por exercício: séries, repetições e descanso', publico: 'Para a maioria dos alunos.' },
  { valor: 'AVANCADO', titulo: 'Avançado', descricao: 'Tabela completa: aquecimento, feeder, back off, técnicas e % de carga', publico: 'Para periodização e atletas.' },
];

/**
 * Estado da escolha do modo ao criar um treino (P2 de `docs/planos/modo-simples-padrao-e-conta.md`): pré-marca o modo em que o
 * editor abriria (a preferência da conta, senão o padrão da consultoria, senão o Avançado) e o selo "Recomendado" do Simples
 * só aparece quando o padrão da consultoria é o Simples. `ativo` falso (dieta, mobilidade, renomear) não busca nada.
 */
export function useEscolhaDoModo(ativo: boolean) {
  const { preferencias, escolherPreferencia } = useTema();
  const escolhido = preferencias.modoDoEditor;
  const padrao = usePadraoDoEditor(ativo);
  const [modo, setModo] = useState<ModoDoEditor | null>(null);
  const [lembrar, setLembrar] = useState(escolhido != null);
  // Sem preferência na conta, espera o padrão (esqueleto) em vez de marcar o Avançado e trocar em seguida.
  const pendente = ativo && modo === null && escolhido === null && padrao === undefined;
  const marcado = modo ?? modoDoEditorEfetivo({ conta: escolhido, consultoria: padrao });
  return {
    ativo, padrao, marcado, pendente, lembrar, setModo, setLembrar,
    /** Com o treino criado: grava a preferência se marcada (desligado, fica como estava) e devolve o `?modo=` do editor (D16). */
    aoCriar: (): 'simples' | 'avancado' => {
      if (lembrar) escolherPreferencia({ modoDoEditor: marcado });
      return marcado === 'SIMPLES' ? 'simples' : 'avancado';
    },
  };
}

export type EscolhaDoModoDoTreino = ReturnType<typeof useEscolhaDoModo>;

/** Os dois cartões do modo e o interruptor "Usar este modo nos próximos treinos" (ou o esqueleto enquanto o padrão carrega). */
export function CamposDoModo({ escolha }: { escolha: EscolhaDoModoDoTreino }) {
  return (
    <>
      {escolha.pendente ? <Esqueleto texto="Carregando o modo do editor" cartoes={1} /> : (
        <EscolhaDoModo valor={escolha.marcado} aoMudar={escolha.setModo} recomendarSimples={escolha.padrao === 'SIMPLES'} />
      )}
      <Interruptor rotulo="Usar este modo nos próximos treinos" valor={escolha.lembrar} aoMudar={escolha.setLembrar} ajuda="Dá para mudar em Aparência e preferências." />
    </>
  );
}

/**
 * "Como você quer montar" em dois cartões (02/12): lado a lado no PC, empilhados no celular (cada um com no mínimo 240 px).
 * Seleção neutra do `OpcaoCartao` (superfície `sobre`, contorno `bordaCampo` de 2 px e ✓); o `OpcaoCartao` não tem o canto
 * para o selo "Recomendado" nem as setas, por isso a composição local. Teclado: `radiogroup` da APG (só o escolhido no Tab,
 * setas movem foco e escolha, Espaço escolhe), como o `EscolhaEmCartoes`.
 */
function EscolhaDoModo({ valor, aoMudar, recomendarSimples }: { valor: ModoDoEditor; aoMudar: (m: ModoDoEditor) => void; recomendarSimples: boolean }) {
  const { cores } = useTema();
  const radios = useRef<({ focus: () => void } | null)[]>([]);
  const escolher = (i: number, focar: boolean) => {
    const opcao = MODOS[i];
    if (opcao.valor !== valor) aoMudar(opcao.valor);
    if (focar) radios.current[i]?.focus();
  };
  const aoTeclar = (i: number) => (e: { key: string; repeat?: boolean; preventDefault: () => void }) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') escolher((i + 1) % MODOS.length, true);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') escolher((i - 1 + MODOS.length) % MODOS.length, true);
    else if (e.key === ' ') { if (!e.repeat) escolher(i, false); }
    else return;
    e.preventDefault();
  };
  return (
    <View style={estilos.modo}>
      <Texto variante="rotulo" cor={cores.texto}>Como você quer montar</Texto>
      <View role="radiogroup" aria-label="Como você quer montar" style={estilos.cartoesDoModo}>
        {MODOS.map((m, i) => {
          const escolhido = m.valor === valor;
          const recomendado = recomendarSimples && m.valor === 'SIMPLES';
          return (
            <Pressable
              key={m.valor}
              ref={(no) => { radios.current[i] = no as { focus: () => void } | null; }}
              accessibilityRole="radio"
              accessibilityState={{ checked: escolhido }}
              // Na web o `accessibilityState` não vira `aria-checked`.
              aria-checked={escolhido}
              accessibilityLabel={`${m.titulo}${recomendado ? ', recomendado' : ''}. ${m.descricao}. ${m.publico}`}
              tabIndex={escolhido ? 0 : -1}
              onPress={() => escolher(i, false)}
              {...({ onKeyDown: aoTeclar(i) } as object)}
              style={(estado) => [estilos.cartaoDoModo, {
                backgroundColor: escolhido ? cores.sobre : sobre(estado) ? cores.superficie2 : cores.superficie,
                borderColor: escolhido ? cores.bordaCampo : cores.divisor,
                // A borda cresce 1 px para dentro: o conteúdo não pula ao escolher.
                borderWidth: escolhido ? 2 : 1,
                padding: espaco(1.5) - (escolhido ? 1 : 0),
              }]}>
              <View style={estilos.topoDoModo}>
                <Texto variante="bloco" style={estilos.tituloDoModo}>{m.titulo}</Texto>
                {recomendado ? <Selo texto="Recomendado" /> : null}
                {escolhido ? <Check size={20} color={cores.texto} strokeWidth={3} /> : null}
              </View>
              <Texto variante="suave">{m.descricao}</Texto>
              <Texto variante="pequeno">{m.publico}</Texto>
            </Pressable>
          );
        })}
      </View>
      <Texto variante="pequeno">Dá para abrir um treino simples no avançado depois, sem perder nada.</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  modo: { gap: espaco(0.75) },
  cartoesDoModo: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  cartaoDoModo: { flexGrow: 1, flexShrink: 1, flexBasis: 240, minHeight: ALVO_TOQUE, borderRadius: RAIO, gap: 2 },
  topoDoModo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  tituloDoModo: { flex: 1 },
});
