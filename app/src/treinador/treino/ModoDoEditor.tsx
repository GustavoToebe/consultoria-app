import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { consultoria } from '../../api/rotas';
import type { Configuracao, ConteudoTreino } from '../../api/tipos';
import { rotuloDaSessao } from '../../dominio/editorTreino';
import { avancadosDoPlano, type ExercicioAvancado } from '../../dominio/modoSimples';
import { modoDoEditorEfetivo, type ModoDoEditor } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Escolha } from '../../ui/Escolha';
import { Folha } from '../../ui/Folha';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/**
 * Modo do editor de treino (`docs/planos/modo-simples-padrao-e-conta.md`): só a forma de ver, nada vai ao treino. Regra em
 * `modoDoEditorEfetivo`: a URL (`?modo=simples|avancado`, mantida para recarregar no mesmo modo), depois a preferência da
 * conta (a cópia local, que a sincronização mantém), depois o padrão da consultoria (`GET /consultoria`, buscado só quando
 * nem a URL nem a conta decidem), depois o Avançado. Enquanto o padrão carrega, ou se falhar, fica o Avançado: nunca mostra
 * o Simples antes de saber. Trocar não grava preferência, não altera o conteúdo nem entra no Desfazer.
 */
export function useModoDoEditor(): { modo: ModoDoEditor; mudar: (m: ModoDoEditor) => void } {
  const { modo: url } = useLocalSearchParams<{ modo?: string }>();
  const { preferencias, preferenciasLidas } = useTema();
  const decidido = url === 'simples' || url === 'avancado' || preferencias.modoDoEditor !== null;
  // Antes de ler a cópia local, o nulo é o padrão e não "segue a consultoria": não busca, para não mostrar o padrão errado.
  const padrao = useCarregar(decidido || !preferenciasLidas ? null : 'consultoria:modo-do-editor', () => consultoria().then((c) => c.modoDoEditor ?? null)).dados;
  const modo = modoDoEditorEfetivo({ url, conta: preferencias.modoDoEditor, consultoria: padrao });
  return { modo, mudar: (m) => router.setParams({ modo: m === 'SIMPLES' ? 'simples' : 'avancado' }) };
}

const OPCOES: { valor: ModoDoEditor; rotulo: string }[] = [
  { valor: 'SIMPLES', rotulo: 'Simples' },
  { valor: 'AVANCADO', rotulo: 'Avançado' },
];

export const SOBRE_OS_MODOS = 'Simples: uma linha por exercício, com séries, repetições e descanso; a carga e o RIR, quando iguais em todas as séries, aparecem na mesma linha. Avançado: a tabela de séries completa (aquecimento, técnicas, carga em %, RPE, observação da série e RIR diferente entre as séries). O exercício que usa algum desses recursos aparece com o selo “Avançado” no Simples, só para ver. O treino é o mesmo nos dois e o aluno vê igual.';

/** Painel do aviso no PC (02/12): cabe o nome e os recursos na mesma linha. No celular a folha ocupa a tela. */
const LARGURA_DO_AVISO = 680;

/** "3 exercícios usam recursos do Avançado. Eles continuam…": a frase do topo do aviso, no singular com um só. */
export function resumoDoAvisoDeVoltar(n: number): string {
  return n === 1
    ? '1 exercício usa recursos do Avançado. Ele continua no treino, igual, com o selo Avançado; para editar, volte ao Avançado.'
    : `${n} exercícios usam recursos do Avançado. Eles continuam no treino, iguais, com o selo Avançado; para editar, volte ao Avançado.`;
}

/**
 * Segmentado Simples · Avançado (D14: o `Escolha compacta` de seleção neutra, como Faixa · Exata · AMRAP) com o ⓘ ao lado.
 * Do Avançado para o Simples com exercícios que o Simples não edita, o painel lista quais e por quê antes de trocar; sem
 * nenhum, e do Simples para o Avançado, troca direto. A conta (`avancadosDoPlano`) só roda no clique. O aviso é uma `Folha`
 * (02/12): lista inteira rolando no corpo, título e botões fixos; fechar (X, Esc, fora) é o mesmo que continuar no Avançado.
 */
export function SegmentoDoModo({ modo, aoMudar, conteudo, config }: {
  modo: ModoDoEditor;
  aoMudar: (m: ModoDoEditor) => void;
  conteudo: Pick<ConteudoTreino, 'sessoes'>;
  config: Configuracao | null | undefined;
}) {
  const [pendentes, setPendentes] = useState<ExercicioAvancado[] | null>(null);
  // Com o balão do ⓘ aberto a linha sobe de camada: os blocos que vêm depois no DOM pintariam por cima (web).
  const [dicaAberta, setDicaAberta] = useState(false);
  const escolher = (m: ModoDoEditor) => {
    if (m === modo) return;
    if (m === 'AVANCADO') { aoMudar(m); return; }
    const lista = avancadosDoPlano(conteudo, config);
    if (lista.length === 0) aoMudar(m);
    else setPendentes(lista);
  };
  return (
    <View style={[estilos.linha, dicaAberta ? estilos.porCima : null]}>
      <Escolha descricao="Modo do editor" compacta opcoes={OPCOES} valor={modo} aoMudar={escolher} />
      <DicaDeTexto rotulo="Sobre os modos" texto={SOBRE_OS_MODOS} aoMudar={setDicaAberta} />
      {pendentes ? (
        <Folha
          visivel
          titulo="Mudar para o modo Simples?"
          largura={LARGURA_DO_AVISO}
          telaCheiaNoCelular
          aoFechar={() => setPendentes(null)}
          rodape={
            <>
              <Botao rotulo="Continuar no Avançado" tipo="secundario" aoTocar={() => setPendentes(null)} />
              {/* A Folha ocupa uma entrada do histórico (web): o `?modo=` só é gravado depois que ela a devolve, senão o
                  fechar voltaria para a URL antiga. */}
              <Botao rotulo="Mudar para o Simples" aoTocar={() => { setPendentes(null); depoisDeFecharAsFolhas(() => aoMudar('SIMPLES')); }} />
            </>
          }>
          <Texto>{resumoDoAvisoDeVoltar(pendentes.length)}</Texto>
          <ListaDoAviso lista={pendentes} conteudo={conteudo} />
        </Folha>
      ) : null}
    </View>
  );
}

/**
 * Todos os exercícios avançados, agrupados pela sessão (na ordem do plano), num cartão com divisórias finas por sessão: o
 * nome à esquerda e os recursos em texto suave à direita (no celular, embaixo do nome), separados por " · " como no "Este
 * exercício usa" do editor. Com uma sessão só, sem o rótulo dela.
 */
function ListaDoAviso({ lista, conteudo }: { lista: ExercicioAvancado[]; conteudo: Pick<ConteudoTreino, 'sessoes'> }) {
  const { cores } = useTema();
  const emLinha = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const comRotulo = conteudo.sessoes.length > 1;
  const grupos = conteudo.sessoes
    .map((s, i) => ({ uid: s.uid, rotulo: rotuloDaSessao(s, i), exercicios: lista.filter((e) => e.sessaoUid === s.uid) }))
    .filter((g) => g.exercicios.length > 0);
  return (
    <View style={estilos.grupos}>
      {grupos.map((g) => (
        <View key={g.uid} style={estilos.grupo}>
          {comRotulo ? <Texto variante="rotulo" cor={cores.texto}>{g.rotulo}</Texto> : null}
          <View role="list" aria-label={comRotulo ? g.rotulo : 'Exercícios com recursos do Avançado'} style={[estilos.cartao, { borderColor: cores.borda }]}>
            {g.exercicios.map((e, i) => (
              <View key={e.exercicioUid} role="listitem"
                style={[estilos.item, emLinha ? estilos.itemEmLinha : null, i > 0 ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
                <Texto style={estilos.nome}>{e.nome.trim() || 'Exercício sem nome'}</Texto>
                <Texto variante="pequeno" style={emLinha ? estilos.recursosEmLinha : null}>{e.motivos.join(' · ')}</Texto>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), alignSelf: 'flex-start' },
  porCima: { zIndex: 10 },
  grupos: { gap: espaco(2) },
  grupo: { gap: espaco(0.75) },
  cartao: { borderWidth: 1, borderRadius: RAIO },
  item: { paddingHorizontal: espaco(1.5), paddingVertical: espaco(1), gap: 2 },
  // No PC o nome e os recursos dividem a linha; recurso longo quebra à direita, nunca corta.
  itemEmLinha: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: espaco(2) },
  nome: { flexShrink: 1 },
  recursosEmLinha: { flexShrink: 1, maxWidth: '60%', textAlign: 'right' },
});
