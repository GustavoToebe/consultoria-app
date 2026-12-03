import { Check, ListChecks, Table2, type LucideIcon } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { modoDoEditorEfetivo, type ModoDoEditor } from '../dominio/preferencias';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO } from '../tema/tokens';
import { Interruptor } from '../ui/Campos';
import { Esqueleto } from '../ui/Esqueleto';
import { Selo } from '../ui/Selo';
import { coresDaEdicao } from '../ui/selecao';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { usePadraoDoEditor } from '../ui/usePadraoDoEditor';

/** "Novo treino" e "Nova semana de treino" no PC (02/12): os dois cartões do modo cabem lado a lado. */
export const LARGURA_NOVO_TREINO = 680;

/** Tópicos tirados do que cada modo faz hoje (`docs/planos/modo-simples-do-editor.md`); não prometer recurso que não existe. */
const MODOS: { valor: ModoDoEditor; titulo: string; Icone: LucideIcon; topicos: string[] }[] = [
  {
    valor: 'SIMPLES', titulo: 'Simples', Icone: ListChecks,
    topicos: [
      'Uma linha por exercício: séries, repetições e descanso.',
      'Carga e RIR entram na mesma linha quando são iguais em todas as séries.',
      'Para a maioria dos alunos.',
    ],
  },
  {
    valor: 'AVANCADO', titulo: 'Avançado', Icone: Table2,
    topicos: [
      'Tabela completa: aquecimento, feeder, back off, técnicas e % de carga.',
      'Cada série configurada à parte, com RPE e observação da série.',
      'Para periodização e atletas.',
    ],
  },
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
 * "Como você quer montar" em dois cartões, no desenho da "Nova importação" (`FolhaNovaImportacao`, 02/12): ícone à esquerda,
 * marca de rádio à direita (vazia, ou cheia com ✓ na escolhida), título e tópicos; seleção com o fundo, a borda e o halo da
 * edição (`coresDaEdicao`). Lado a lado no PC, empilhados no celular (cada um com no mínimo 240 px). O selo "Recomendado" fica
 * ao lado do título. Teclado: `radiogroup` da APG (só o escolhido no Tab, setas movem foco e escolha, Espaço escolhe).
 */
function EscolhaDoModo({ valor, aoMudar, recomendarSimples }: { valor: ModoDoEditor; aoMudar: (m: ModoDoEditor) => void; recomendarSimples: boolean }) {
  const { cores } = useTema();
  const edicao = coresDaEdicao(cores);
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
              accessibilityLabel={`${m.titulo}${recomendado ? ', recomendado' : ''}. ${m.topicos.join(' ')}`}
              tabIndex={escolhido ? 0 : -1}
              onPress={() => escolher(i, false)}
              {...({ onKeyDown: aoTeclar(i) } as object)}
              style={(estado) => [estilos.cartaoDoModo, {
                backgroundColor: escolhido ? edicao.fundo : sobre(estado) ? cores.sobre : cores.superficie,
                borderColor: escolhido ? edicao.borda : cores.divisor,
                // A borda cresce 1 px para dentro: o conteúdo não pula ao escolher.
                borderWidth: escolhido ? 2 : 1,
                padding: espaco(2) - (escolhido ? 1 : 0),
                boxShadow: escolhido ? edicao.halo : undefined,
              }]}>
              <View style={estilos.topoDoModo}>
                <View style={[estilos.icone, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
                  <m.Icone size={20} color={cores.texto} strokeWidth={2} />
                </View>
                {/* Marca de rádio: a escolha não depende só da cor. */}
                <View style={[estilos.marca, escolhido ? { backgroundColor: edicao.borda, borderColor: edicao.borda } : { borderColor: cores.bordaCampo }]}>
                  {escolhido ? <Check size={14} color={cores.superficie} strokeWidth={3} /> : null}
                </View>
              </View>
              <View style={estilos.tituloDoModo}>
                <Texto variante="bloco">{m.titulo}</Texto>
                {recomendado ? <Selo texto="Recomendado" /> : null}
              </View>
              <View style={estilos.topicos}>
                {m.topicos.map((t) => (
                  <View key={t} style={estilos.topico}>
                    {/* Marcador em texto: acompanha a linha também com o texto Extra. */}
                    <Texto variante="suave" aria-hidden>•</Texto>
                    <Texto variante="suave" style={estilos.textoDoTopico}>{t}</Texto>
                  </View>
                ))}
              </View>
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
  cartoesDoModo: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  cartaoDoModo: { flexGrow: 1, flexShrink: 1, flexBasis: 240, minHeight: ALVO_TOQUE, borderRadius: RAIO, gap: espaco(1) },
  topoDoModo: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  icone: { width: 36, height: 36, borderRadius: RAIO, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  marca: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tituloDoModo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  topicos: { gap: espaco(0.75) },
  topico: { flexDirection: 'row', gap: espaco(1), alignItems: 'flex-start' },
  textoDoTopico: { flex: 1 },
});
