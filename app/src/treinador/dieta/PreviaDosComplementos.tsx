import { useId, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConteudoDieta, ItemErgogenico, Suplemento } from '../../api/tipos';
import { orientacoesNaPrevia, previaVazia } from '../../dominio/complementosDaDieta';
import { ergogenicosPreenchidos } from '../../dominio/ergogenicos';
import type { LugarDaPrevia } from '../../dominio/lugarDaPrevia';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../../tema/tokens';
import { CartoesDosComplementos } from '../../aluno/CartoesDosComplementos';
import { Cartao } from '../../ui/Cartao';
import { coresDaEdicao } from '../../ui/selecao';
import { Texto } from '../../ui/Texto';
import { TextoFormatado } from '../../ui/TextoFormatado';
import { BotaoDaPreviaDaSerie } from '../treino/BotaoDaPreviaDaSerie';

type Orientacao = ConteudoDieta['orientacoes'][number];

const NADA = 'Nada para mostrar ainda';

/**
 * "Como o aluno vê" (27/11): a região nomeada ao lado do editor dos Complementos. Um poço no fundo da página do app
 * (`fundo`), com o cartão da dieta do aluno dentro, para ler como a tela dele e não como mais um campo do editor. Só
 * mostra: nada aqui edita. `acao`: o "Minimizar prévia", à direita do título (30/11, `ComPrevia`).
 */
function PreviaParaOAluno({ children, acao }: { children: ReactNode; acao?: ReactNode }) {
  const { cores } = useTema();
  return (
    <View role="region" aria-label="Como o aluno vê" style={estilos.previa}>
      <View style={estilos.tituloDaPrevia}>
        <Texto variante="rotulo" nivel={3}>Como o aluno vê</Texto>
        {acao}
      </View>
      <View style={[estilos.poco, { backgroundColor: cores.fundo, borderColor: cores.divisor }]}>{children}</View>
    </View>
  );
}

/**
 * Orientações como na dieta do aluno (`aluno/DietaDoAluno`: cartão "Orientações", título em semi e o texto suave), aberto
 * (no aluno ele nasce recolhido) e com o formato do treinador aplicado (`ui/TextoFormatado`). A que está no editor fica
 * marcada (`aria-current` e o fundo de edição), para achar onde ela cai no meio das outras.
 */
export function PreviaDasOrientacoes({ orientacoes, selecionada, acao }: { orientacoes: Orientacao[]; selecionada: number | null; acao?: ReactNode }) {
  const { cores } = useTema();
  const itens = orientacoesNaPrevia(orientacoes);
  return (
    <PreviaParaOAluno acao={acao}>
      {itens.length === 0 ? <Texto variante="suave">{NADA}</Texto> : (
        <Cartao titulo="Orientações" nivel={3}>
          {itens.map(({ orientacao: o, indice }) => {
            const atual = indice === selecionada;
            return (
              <View key={indice} aria-current={atual ? true : undefined}
                style={[estilos.orientacao, atual ? { backgroundColor: coresDaEdicao(cores).fundoDoBloco, borderLeftColor: cores.acao } : null]}>
                {o.titulo.trim() ? <Texto numerico style={estilos.forte}>{o.titulo}</Texto> : null}
                <TextoFormatado texto={o.texto} variante="suave" />
              </View>
            );
          })}
        </Cartao>
      )}
    </PreviaParaOAluno>
  );
}

/** Observações como na dieta do aluno (cartão "Observações", texto normal), com o formato aplicado. */
export function PreviaDasObservacoes({ texto, acao }: { texto: string; acao?: ReactNode }) {
  return (
    <PreviaParaOAluno acao={acao}>
      {previaVazia(texto) ? <Texto variante="suave">{NADA}</Texto> : (
        <Cartao titulo="Observações" nivel={3}><TextoFormatado texto={texto} /></Cartao>
      )}
    </PreviaParaOAluno>
  );
}

/**
 * Suplementação e Outros (30/11) com os cartões do aluno (`aluno/CartoesDosComplementos`: agrupados pelo horário, a dose
 * na pílula). "Ver produto" e "Copiar cupom" funcionam como no "Ver como o aluno". Item de Outros todo em branco não
 * aparece (a API o ignora, `ergogenicosPreenchidos`).
 */
export function PreviaDosSuplementos({ suplementacao = [], ergogenicos = [], acao }: { suplementacao?: Suplemento[]; ergogenicos?: ItemErgogenico[]; acao?: ReactNode }) {
  const preenchidos = ergogenicosPreenchidos(ergogenicos);
  return (
    <PreviaParaOAluno acao={acao}>
      {suplementacao.length === 0 && preenchidos.length === 0 ? <Texto variante="suave">{NADA}</Texto>
        : <CartoesDosComplementos suplementacao={suplementacao} ergogenicos={preenchidos} />}
    </PreviaParaOAluno>
  );
}

/** O par "Minimizar prévia" / "Prévia" de uma prévia, com o id da caixa que controlam e o foco passando de um ao outro. */
export interface BotoesDaPrevia { id: string; botao: (aberta: boolean) => ReactNode }

/**
 * Os botões da prévia (`BotaoDaPreviaDaSerie`): quem monta pode pôr o "Prévia" (minimizada) fora do `ComPrevia`, no
 * cabeçalho do cartão, e passar o mesmo par a ele (`ComplementoNoEditor`), para o foco ir de um ao outro.
 */
export function useBotoesDaPrevia(aoAlternar: (abrir: boolean) => void): BotoesDaPrevia {
  const id = `previa-do-complemento-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [focarEm, setFocarEm] = useState<'minimizar' | 'mostrar' | null>(null);
  return {
    id,
    botao: (aberta: boolean) => (
      <BotaoDaPreviaDaSerie aberta={aberta} controla={id} focar={focarEm === (aberta ? 'minimizar' : 'mostrar')} aoFocar={() => setFocarEm(null)}
        aoTocar={() => { setFocarEm(aberta ? 'mostrar' : 'minimizar'); aoAlternar(!aberta); }} />
    ),
  };
}

/**
 * O editor de um complemento com a prévia do aluno ao lado, embaixo ou minimizada (30/11), pela mesma preferência e régua
 * do editor de séries (`previaNoEditor`, `dominio/lugarDaPrevia`, medida na coluna do editor), o mesmo par de botões
 * (`BotaoDaPreviaDaSerie`, com o foco passando de um ao outro) e a caixa sempre montada (o `aria-controls` sempre a acha).
 * `previa` recebe o "Minimizar prévia" para o título dela. Com `botoes` de fora, o "Prévia" da minimizada mora com quem
 * os passou (no cabeçalho do cartão: aqui ele abria uma linha só para ele, 45 px acima do conteúdo).
 */
export function ComPrevia({ lugar, aoAlternar, botoes, previa, children }: {
  lugar: LugarDaPrevia;
  aoAlternar: (abrir: boolean) => void;
  botoes?: BotoesDaPrevia;
  previa: (acao: ReactNode) => ReactNode;
  children: ReactNode;
}) {
  const proprios = useBotoesDaPrevia(aoAlternar);
  const { id, botao } = botoes ?? proprios;
  const minimizada = lugar === 'minimizada';
  const lado = lugar === 'lado';
  return (
    <View style={estilos.comPrevia}>
      {minimizada && !botoes ? <View style={estilos.linhaDoMostrar}>{botao(false)}</View> : null}
      <View style={lado ? estilos.lado : estilos.empilhado}>
        <View style={lado ? estilos.editor : null}>{children}</View>
        <View nativeID={id} style={minimizada ? estilos.oculta : lado ? estilos.previaAoLado : estilos.previaEmbaixo}>
          {minimizada ? null : previa(<View style={estilos.minimizar}>{botao(true)}</View>)}
        </View>
      </View>
    </View>
  );
}

/** O desenho do botão (32) encosta na borda direita da prévia: o alvo de 44 passa 6 px dela. */
const SOBRA_DO_ALVO = (ALVO_TOQUE - 32) / 2;

const estilos = StyleSheet.create({
  previa: { gap: espaco(1), minWidth: 0 },
  tituloDaPrevia: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), minHeight: ALVO_TOQUE },
  poco: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
  // A marcada leva o fundo de edição e a barra de ação à esquerda (a moldura inteira fica só na lista, um nível por vez);
  // o recuo e a barra transparente existem em todas, para a marcada não empurrar o texto das outras.
  orientacao: { gap: 2, marginHorizontal: -espaco(1), paddingRight: espaco(1), paddingLeft: espaco(1) - 3, paddingVertical: espaco(0.75), borderRadius: 8, borderLeftWidth: 3, borderLeftColor: 'transparent' },
  forte: { fontFamily: fontes.semi },
  comPrevia: { gap: espaco(1) },
  linhaDoMostrar: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: -espaco(1), marginRight: -SOBRA_DO_ALVO },
  // Editor (flexível) e prévia lado a lado, com o vão de um grupo para o outro; embaixo, a prévia desce.
  lado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  empilhado: { gap: espaco(3) },
  editor: { flex: 1, minWidth: 0 },
  // A largura de um celular (a do aluno): 360 de base, até 420, como a prévia da série.
  previaAoLado: { flexBasis: 360, flexShrink: 0, minWidth: 340, maxWidth: 420 },
  previaEmbaixo: { width: '100%', maxWidth: 420, alignSelf: 'flex-end' },
  oculta: { display: 'none' },
  minimizar: { marginRight: -SOBRA_DO_ALVO },
});
