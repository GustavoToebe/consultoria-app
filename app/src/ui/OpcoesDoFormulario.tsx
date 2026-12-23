import { Check } from 'lucide-react-native';
import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { disposicaoDasOpcoes, VAO_DAS_OPCOES } from '../dominio/opcoesDoFormulario';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, LARGURA_FORMULARIO, RAIO_CONTROLE } from '../tema/tokens';
import { MensagemDeErro, useAnunciarErro } from './Campo';
import { coresDaOpcao, useCorDoFormulario } from './corDoFormulario';
import { sobre } from './sobre';
import { Texto } from './Texto';

type Focavel = { focus: () => void };

interface Props<T extends string> {
  opcoes: readonly { valor: T; rotulo: string }[];
  marcadas: readonly T[];
  /** A opção tocada. Quem chama decide marcar, trocar ou desmarcar (`dominio`). */
  aoTocar: (valor: T) => void;
  /** Várias escolhas: caixinha em cada opção em vez do círculo. */
  multipla?: boolean;
  rotulo?: string;
  /** Nome lido pelo leitor de tela quando o título já está na tela, fora daqui. */
  descricao?: string;
  ajuda?: string;
  erro?: string | null;
  /** Leva o foco à opção marcada ou à primeira (o que falta responder). */
  ref?: Ref<Focavel | null>;
}

/** Alvo de cada opção: 48 px (pedido de 23/12), acima dos 44 do app. */
const ALTURA_DA_OPCAO = 48;
/** Recuo da página e do cartão no celular, só para a primeira pintura, antes de medir a caixa. */
const RECUO_ESTIMADO = 66;

/**
 * Opções de uma pergunta do formulário público de inscrição (23/12; `docs/planos/inscricao-cor-e-layout-23-12.md`): textos longos em
 * lista, um quadro por opção com o círculo à esquerda; curtos numa grade de colunas iguais, e o que não cabe na coluna ocupa a
 * linha toda (`dominio/opcoesDoFormulario`). A escolhida é cheia na cor da marca (`ui/corDoFormulario`) e sempre leva o ✓: com marca
 * vermelha, é ele que separa "escolhido" de erro, que tem ícone e texto. Uma escolha: `radiogroup` da APG (um item no Tab, setas movem
 * foco e escolha); várias: cada caixa no Tab. O Espaço escolhe também (na web o `Pressable` só trata Enter).
 */
export function OpcoesDoFormulario<T extends string>({ opcoes, marcadas, aoTocar, multipla, rotulo, descricao, ajuda, erro, ref }: Props<T>) {
  const { cores, fatorTexto } = useTema();
  const peca = useCorDoFormulario()?.peca ?? null;
  const { width } = useWindowDimensions();
  const [medida, setMedida] = useState(0);
  const refs = useRef<(Focavel | null)[]>([]);
  const largura = medida || Math.min(width, LARGURA_FORMULARIO) - RECUO_ESTIMADO;
  const disposicao = disposicaoDasOpcoes(opcoes.map((o) => o.rotulo), largura, fatorTexto);
  const lista = disposicao.forma === 'lista';
  const marcada = opcoes.findIndex((o) => marcadas.includes(o.valor));
  const noTab = Math.max(0, marcada);
  const nome = rotulo ?? descricao ?? '';
  useAnunciarErro(erro, nome);
  useImperativeHandle(ref, () => ({ focus: () => refs.current[noTab]?.focus() }), [noTab]);

  const mover = (de: number, passo: number) => {
    const proximo = (de + passo + opcoes.length) % opcoes.length;
    if (!marcadas.includes(opcoes[proximo].valor)) aoTocar(opcoes[proximo].valor);
    refs.current[proximo]?.focus();
  };
  const teclado = (i: number) => (Platform.OS !== 'web' ? null : {
    onKeyDown: (e: { key: string; repeat?: boolean; preventDefault: () => void }) => {
      const passo = multipla ? 0 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (passo) mover(i, passo);
      else if (e.key === ' ') { if (!e.repeat) aoTocar(opcoes[i].valor); } else return;
      e.preventDefault();
    },
  }) as object | null;

  return (
    <View style={estilos.campo}>
      {rotulo ? <Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto> : null}
      {ajuda ? <Texto variante="pequeno">{ajuda}</Texto> : null}
      <View role={multipla ? 'group' : 'radiogroup'} accessibilityLabel={nome} accessibilityHint={erro ?? undefined} aria-invalid={!!erro}
        onLayout={(e) => setMedida(Math.floor(e.nativeEvent.layout.width))} style={[estilos.opcoes, lista ? null : estilos.grade]}>
        {opcoes.map((o, i) => {
          const ativa = marcadas.includes(o.valor);
          const papel = multipla ? 'checkbox' : 'radio';
          // Na grade de uma escolha só a marcada tem o ✓; na lista e nas várias escolhas o círculo ou a caixinha está sempre lá.
          const comMarcador = lista || !!multipla;
          const letra = coresDaOpcao(cores, peca, { marcada: ativa }).texto;
          return (
            <Pressable key={o.valor} ref={(no) => { refs.current[i] = no as Focavel | null; }}
              accessibilityRole={papel} accessibilityLabel={o.rotulo} accessibilityState={{ checked: ativa }} aria-checked={ativa}
              tabIndex={multipla || i === noTab ? 0 : -1} onPress={() => aoTocar(o.valor)} {...teclado(i)}
              style={(estado) => {
                const c = coresDaOpcao(cores, peca, { marcada: ativa, realce: sobre(estado) || estado.pressed, erro: !!erro });
                return [estilos.opcao, comMarcador ? null : estilos.centrada,
                  disposicao.forma === 'lista' || disposicao.inteiras[i] ? estilos.inteira : { width: disposicao.larguraDaColuna },
                  { backgroundColor: c.fundo, borderColor: c.borda }];
              }}>
              {comMarcador ? (
                <View aria-hidden style={[estilos.marcador, multipla ? estilos.caixinha : null, { borderColor: ativa ? letra : cores.bordaCampo }]}>
                  {ativa ? <Check size={14} color={letra} strokeWidth={3} /> : null}
                </View>
              ) : ativa ? <Check size={16} color={letra} strokeWidth={3} /> : null}
              <Texto cor={letra} style={[lista ? estilos.textoDaLista : estilos.textoDaGrade, ativa ? estilos.textoMarcado : null]}>{o.rotulo}</Texto>
            </Pressable>
          );
        })}
      </View>
      {erro ? <MensagemDeErro erro={erro} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espaco(1) },
  opcoes: { gap: VAO_DAS_OPCOES, alignSelf: 'stretch' },
  grade: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch' },
  opcao: { minHeight: ALTURA_DA_OPCAO, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), paddingVertical: espaco(0.75), paddingHorizontal: espaco(1.25), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  centrada: { justifyContent: 'center' },
  inteira: { width: '100%' },
  marcador: { width: 22, height: 22, borderWidth: 2, borderRadius: 11, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  caixinha: { borderRadius: 4 },
  textoDaLista: { flex: 1, minWidth: 0 },
  textoDaGrade: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontFamily: fontes.medio },
  textoMarcado: { fontFamily: fontes.semi },
});
