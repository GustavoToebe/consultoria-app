import { Check } from 'lucide-react-native';
import { useEffect, useImperativeHandle, useRef, type Ref, type RefObject } from 'react';
import { Platform, Pressable, StyleSheet, View, type TextInput } from 'react-native';

import type { PlanoDaPagina } from '../../api/inscricoesTipos';
import { AJUDA_DO_TEXTO_DO_OUTRO, PLANO_OUTRO, precoDoPlano, ROTULO_DO_OUTRO, ROTULO_DO_TEXTO_DO_OUTRO, textoDoPeriodo } from '../../dominio/planosDaInscricao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { coresDaOpcao, pecaDoFormulario } from '../../ui/corDoFormulario';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

type Focavel = { focus: () => void };
interface Opcao { valor: string; titulo: string; periodo: string | null; preco: string | null }

/**
 * "Qual plano combinou?" em cartões de escolha única (27/11): um por plano comercial ativo (nome, período e, só com a opção
 * do link ligada, o preço) e, por último, "Outro / ainda não sei", que abre o campo "Qual plano?" logo abaixo (sempre
 * opcional desde 04/12) e, quando a pessoa toca o cartão, leva o foco até ele (as setas não: o foco
 * fica no grupo, como manda a APG). Cartões na largura da coluna, 44 px de altura mínima; o escolhido fica cheio na cor da
 * marca da consultoria, com ✓ (23/12, como as outras opções do formulário: `ui/corDoFormulario`). Tocar de novo no escolhido
 * desmarca; o plano único continua marcado (`escolhaEfetiva`).
 * Teclado: o `radiogroup` da APG (um cartão no Tab, setas movem foco e escolha).
 */
export function EscolhaDoPlano({ rotulo, planos, mostrarPreco, valor, aoMudar, cor, outro, refDoOutro, erro, ref }: {
  rotulo: string;
  planos: readonly PlanoDaPagina[];
  mostrarPreco: boolean;
  /** A escolha efetiva (`escolhaEfetiva`): id do plano, `PLANO_OUTRO` ou `null`. */
  valor: string | null;
  /** `null` = desmarcou. */
  aoMudar: (valor: string | null) => void;
  /** Cor da marca, como veio da consultoria. */
  cor: string | null;
  /** Texto de "Outro" (opcional): a resposta da pergunta do plano (Ficha rápida) ou o `planoOutroTexto` (página completa). */
  outro: { valor: string; aoMudar: (t: string) => void; erro?: string; maxLength: number };
  refDoOutro?: RefObject<TextInput | null>;
  erro?: string;
  ref?: Ref<Focavel | null>;
}) {
  const { cores } = useTema();
  const refs = useRef<(Focavel | null)[]>([]);
  const opcoes: Opcao[] = [
    ...planos.map((p) => ({ valor: p.id, titulo: p.nome, periodo: textoDoPeriodo(p.periodicidade), preco: precoDoPlano(p, mostrarPreco) })),
    { valor: PLANO_OUTRO, titulo: ROTULO_DO_OUTRO, periodo: null, preco: null },
  ];
  const marcada = opcoes.findIndex((o) => o.valor === valor);
  // Sem nada marcado, o primeiro cartão recebe o Tab (APG).
  const noTab = marcada >= 0 ? marcada : 0;
  useImperativeHandle(ref, () => ({ focus: () => refs.current[noTab]?.focus() }), [noTab]);
  const peca = pecaDoFormulario(cor, cores);
  // O toque em "Outro" leva o foco ao campo que aparece; a escolha pelas setas (ou o "Outro" que já vinha marcado) não.
  const focarOutro = useRef(false);
  useEffect(() => {
    if (valor !== PLANO_OUTRO || !focarOutro.current) return;
    focarOutro.current = false;
    refDoOutro?.current?.focus();
  }, [valor, refDoOutro]);

  const mover = (passo: number) => {
    const n = opcoes.length;
    const proximo = ((marcada >= 0 ? marcada : passo > 0 ? -1 : 0) + passo + n) % n;
    aoMudar(opcoes[proximo].valor);
    refs.current[proximo]?.focus();
  };
  const aoTeclar = (e: { key: string; preventDefault: () => void }) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') mover(1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') mover(-1);
    else return;
    e.preventDefault();
  };
  const teclado = Platform.OS === 'web' ? { onKeyDown: aoTeclar } : {};

  return (
    <View style={estilos.grupo}>
      <Texto variante="rotulo" cor={cores.texto} nativeID="rotulo-do-plano">{`${rotulo} (opcional)`}</Texto>
      <View role="radiogroup" aria-labelledby="rotulo-do-plano" accessibilityLabel={`${rotulo} (opcional)`} aria-invalid={!!erro}
        style={estilos.lista} {...teclado}>
        {opcoes.map((o, i) => {
          const escolhida = i === marcada;
          const letra = coresDaOpcao(cores, peca, { marcada: escolhida }).texto;
          const descricao = [o.periodo, o.preco].filter(Boolean).join('. ');
          return (
            <Pressable
              key={o.valor}
              ref={(no) => { refs.current[i] = no as Focavel | null; }}
              accessibilityRole="radio"
              accessibilityState={{ checked: escolhida }}
              aria-checked={escolhida}
              accessibilityLabel={descricao ? `${o.titulo}. ${descricao}` : o.titulo}
              tabIndex={i === noTab ? 0 : -1}
              onPress={() => {
                focarOutro.current = !escolhida && o.valor === PLANO_OUTRO;
                aoMudar(escolhida ? null : o.valor);
              }}
              style={(estado) => {
                const c = coresDaOpcao(cores, peca, { marcada: escolhida, realce: sobre(estado), erro: !!erro });
                return [estilos.cartao, { backgroundColor: c.fundo, borderColor: c.borda }];
              }}>
              <View aria-hidden style={[estilos.radio, { borderColor: escolhida ? letra : cores.bordaCampo }]}>
                {escolhida ? <Check size={14} color={letra} strokeWidth={3} /> : null}
              </View>
              <View style={estilos.textos}>
                <View style={estilos.linhaDoNome}>
                  <Texto variante="bloco" cor={letra} style={estilos.nome}>{o.titulo}</Texto>
                  {o.preco ? <Texto variante="rotulo" numerico cor={letra}>{o.preco}</Texto> : null}
                </View>
                {o.periodo ? <Texto variante="suave" cor={escolhida ? letra : undefined}>{o.periodo}</Texto> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {erro ? <MensagemDeErro erro={erro} /> : null}
      {valor === PLANO_OUTRO ? (
        <Campo ref={refDoOutro} rotulo={`${ROTULO_DO_TEXTO_DO_OUTRO} (opcional)`}
          rotuloAcessivel={`${ROTULO_DO_TEXTO_DO_OUTRO} (opcional) Escreva o plano que você escolheu.`}
          valor={outro.valor} aoMudar={outro.aoMudar} erro={outro.erro} maxLength={outro.maxLength} ajuda={AJUDA_DO_TEXTO_DO_OUTRO} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1) },
  lista: { gap: espaco(1) },
  cartao: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE, alignSelf: 'stretch' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  linhaDoNome: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: espaco(1.5), rowGap: 2 },
  nome: { flexShrink: 1 },
});
