import { CalendarDays } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type TextInput } from 'react-native';

import { configuracaoComecaAberta, textoDoPeriodoDaPasta } from '../../dominio/cabecalhoDoEditor';
import type { ChipDaConfiguracao } from '../../dominio/resumoDaConfiguracao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CampoData } from '../../ui/Campos';
import { ParDeDatas } from '../../ui/CamposEmLinha';
import { Cartao } from '../../ui/Cartao';
import { elementoDaWeb } from '../../ui/FaixaRolavel';
import { propsDeLink } from '../../ui/propsDeLink';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { BlocosDaConfiguracao, type BlocoDaConfiguracao } from './BlocosDaConfiguracao';
import { ICONE_DO_CHIP } from './iconesDaConfiguracao';
import { useEstadoDaAba } from './sessaoDaPasta';
import type { usePlanoEditor } from './usePlanoEditor';
import { useVoltarParaAPasta } from './VoltarParaAPasta';

type Editor<C> = ReturnType<typeof usePlanoEditor<C>>;

interface Props<C> {
  editor: Editor<C>;
  /** Plano de modelo: o nome fica no topo do modelo, sem período. */
  modelo?: boolean;
  /**
   * Aberta pela pendência de um campo dela (quem monta remonta por `key` para abrir). Sem isto ela nasce recolhida
   * (11/12, `configuracaoComecaAberta`), menos no plano recém-criado sem o Título.
   */
  aberta?: boolean;
  /** Caminho do problema que a abriu (`titulo`, `aguaPorDia`…): o campo dele recebe o foco (web). */
  focar?: string | null;
  /** O que o plano diz de si com o cartão recolhido, em chips à direita do título; aberto, somem (os campos já o dizem). */
  resumo: readonly ChipDaConfiguracao[];
  /** Campos do tipo no bloco "Plano", depois do Título (objetivo, metodologia, profissional). */
  children?: ReactNode;
  /** Os outros blocos do tipo ("O que o aluno vê", "Dias da semana", "Orientações"), na ordem. */
  blocos?: readonly BlocoDaConfiguracao[];
  /** Visualização (o editor em leitura, 14/12): o Título e o Período como valores, sem campos; o resto já vem em leitura. */
  leitura?: boolean;
}

/**
 * "Configuração do plano" (22/12: em blocos lado a lado, `BlocosDaConfiguracao`), a mesma peça no treino, na dieta e na
 * mobilidade: o bloco "Plano" (título, os campos do tipo e o período da pasta num chip só leitura, com "Editar pasta") e os do
 * tipo. Em todos os editores (aluno e modelos) ela nasce recolhida ao abrir e ao trocar de plano (11/12): expandir vale só
 * enquanto a pessoa está na tela, nada é lembrado. Recolhida, o resumo fica à vista em chips. Abre sozinha só pela pendência de
 * um campo dela (e o foca) ou no plano recém-criado sem o Título.
 */
export function ConfiguracaoDoPlano<C>({ editor, modelo = false, aberta = false, focar, resumo, children, blocos = [], leitura = false }: Props<C>) {
  const e = editor.estado;
  // Decidido na montagem: apagar o Título depois não a abre de novo. No editor da pasta, trocar de aba e voltar mantém o
  // que a pessoa deixou (18/12); uma pendência (`aberta`) abre de qualquer jeito.
  const [guardada, guardar] = useEstadoDaAba<boolean | null>('configuracao', null);
  const [aberto, setAberto] = useState(() => (aberta ? true : guardada ?? configuracaoComecaAberta({ pendencia: aberta, modelo, titulo: e?.titulo ?? '' })));
  const alternar = () => {
    setAberto(!aberto);
    guardar(!aberto);
  };
  const raiz = useRef<View>(null);
  const titulo = useRef<TextInput>(null);
  useEffect(() => {
    if (!aberta || Platform.OS !== 'web') return;
    // Depois de abrir: o campo do problema (o Título pelo caminho; os outros, o primeiro marcado com erro) no meio da tela.
    const relogio = setTimeout(() => {
      const area = raiz.current as unknown as HTMLElement | null;
      const campo = focar?.startsWith('titulo') ? (titulo.current as unknown as HTMLElement | null)
        : area?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? null;
      if (!campo) return;
      campo.focus({ preventScroll: true });
      campo.scrollIntoView({ block: 'center' });
    }, ESPERA_DO_FOCO);
    return () => clearTimeout(relogio);
  }, [aberta, focar]);
  if (!e) return null;
  const doPlano = (
    <>
      {modelo ? null : leitura ? (
        <CampoLeitura rotulo="Título" valor={e.titulo.trim()} />
      ) : (
        <Campo
          ref={titulo}
          rotulo="Título"
          valor={e.titulo}
          aoMudar={(novo) => editor.alterar(() => ({ titulo: novo }))}
          maxLength={120}
          erro={e.titulo.trim() ? null : 'Informe o título.'}
        />
      )}
      {children}
      {modelo ? null : leitura ? (
        <CampoLeitura rotulo="Período" numerico valor={e.inicio || e.fim ? `${e.inicio || '—'} a ${e.fim || '—'}` : null} />
      ) : e.plano.pastaId ? (
        <PeriodoDaPasta alunoId={e.plano.alunoId} pastaId={e.plano.pastaId} texto={textoDoPeriodoDaPasta(e.inicio, e.fim)} />
      ) : (
        <ParDeDatas>
          <CampoData rotulo="Início" nome="Início do plano" regra="PLANEJAMENTO" valor={e.inicio} aoMudar={(inicio) => editor.alterar(() => ({ inicio }))} />
          <CampoData rotulo="Fim" nome="Fim do plano" regra="PLANEJAMENTO" valor={e.fim} aoMudar={(fim) => editor.alterar(() => ({ fim }))} />
        </ParDeDatas>
      )}
    </>
  );
  return (
    <View ref={raiz}>
      <Cartao faixa titulo="Configuração do plano" recolhivel recolhido={!aberto} aoAlternar={alternar}
        acoes={aberto || resumo.length === 0 ? undefined : (
          <View role="group" aria-label="Resumo da configuração" testID="resumo-da-configuracao" style={estilos.chips}>
            {resumo.map((c) => <Chip key={c.tipo} {...c} />)}
          </View>
        )}>
        <BlocosDaConfiguracao blocos={[{ titulo: 'Plano', conteudo: doPlano }, ...blocos]} />
      </Cartao>
    </View>
  );
}

/** Um chip do resumo: neutro (só diz o que está escolhido); âmbar só no dia sem dieta, que pede uma decisão. */
function Chip({ tipo, texto, nome }: ChipDaConfiguracao) {
  const selo = <Selo texto={texto} Icone={ICONE_DO_CHIP[tipo]} tipo={tipo === 'semDieta' ? 'atencao' : 'neutro'} pilula />;
  if (!nome) return selo;
  return <View role="img" aria-label={nome} ref={(no) => { elementoDaWeb(no)?.setAttribute('title', nome); }}>{selo}</View>;
}

/** O período vem da pasta e só muda nela: chip só leitura e o link que abre a pasta na ficha (passa pela guarda de saída). */
function PeriodoDaPasta({ alunoId, pastaId, texto }: { alunoId: string; pastaId: string; texto: string }) {
  const { cores } = useTema();
  const pasta = useVoltarParaAPasta(alunoId, pastaId);
  return (
    <View style={estilos.periodo}>
      {/* O `View` centra o selo com o link (o selo sozinho sobe para o topo da linha). */}
      <View><Selo texto={texto} Icone={CalendarDays} pilula naAlturaDoBotao /></View>
      {pasta ? (
        <Pressable accessibilityRole="link" accessibilityLabel="Editar pasta" accessibilityHint="Abre a pasta na ficha do aluno, onde o período muda."
          {...propsDeLink(pasta.href, pasta.voltar)} style={estilos.link}>
          <Texto style={[estilos.textoDoLink, { color: cores.texto }]}>Editar pasta</Texto>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Espera para focar: o cartão abre e a rolagem acomoda antes (a mesma espera da seleção do treino). */
const ESPERA_DO_FOCO = 150;

const estilos = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75), maxWidth: '100%' },
  periodo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5) },
  link: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  textoDoLink: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20, textDecorationLine: 'underline' },
});
