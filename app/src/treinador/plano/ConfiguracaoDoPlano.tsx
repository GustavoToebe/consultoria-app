import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type TextInput } from 'react-native';

import { espaco } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CampoData } from '../../ui/Campos';
import { ParDeDatas } from '../../ui/CamposEmLinha';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';
import { configuracaoComecaAberta, dicaDoPeriodo } from '../../dominio/cabecalhoDoEditor';
import type { usePlanoEditor } from './usePlanoEditor';
import { useEstadoDaAba } from './sessaoDaPasta';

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
  descricao?: string;
  /**
   * Resumo que fica à vista também recolhido ("Objetivo: X · Metodologia: Y"), na faixa ao lado do título.
   * shortcut: vai nas `acoes` do `Cartao` porque a `descricao` dele some quando fechado; trocar por uma prop do `Cartao`.
   */
  resumo?: string;
  /** Campos próprios do tipo de plano (metodologia, objetivo, orientações...). */
  children?: ReactNode;
  /**
   * Plano de pasta (treino, 10/12): o período vai na dica do Título ("Período da pasta: 02/11 a 29/11. Para mudar…"), sem a
   * linha solta de "Período: …". Sem ele, a linha de sempre (dieta e mobilidade).
   */
  periodoNaDica?: boolean;
  /** Visualização (o editor em leitura, 14/12): o Título e o Período como valores, sem campos; os `children` já vêm em leitura. */
  leitura?: boolean;
}

/**
 * "Configuração do plano": título, período (quando não vem da pasta) e os campos do tipo. Recolhível: o treinador mexe
 * pouco aqui depois de montado o plano. Os campos preenchem a largura do cartão. Em todos os editores (aluno e modelos)
 * ela nasce recolhida ao abrir e ao trocar de plano (11/12): expandir vale só enquanto a pessoa está na tela, nada é
 * lembrado. O resumo segue à vista na faixa. Abre sozinha só pela pendência de um campo dela (e o foca) ou no plano
 * recém-criado sem o Título.
 */
export function ConfiguracaoDoPlano<C>({ editor, modelo = false, aberta = false, focar, descricao, resumo, children, periodoNaDica, leitura = false }: Props<C>) {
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
  const dicaDoTitulo = periodoNaDica && e.plano.pastaId ? dicaDoPeriodo(e.inicio, e.fim) : undefined;
  return (
    <View ref={raiz}>
    <Cartao faixa titulo="Configuração do plano" descricao={descricao} recolhivel recolhido={!aberto} aoAlternar={alternar}
      acoes={resumo ? <Texto variante="suave" style={estilos.resumo}>{resumo}</Texto> : undefined}>
      <View style={estilos.medida}>
        {leitura ? (modelo ? null : <>
          <CampoLeitura rotulo="Título" valor={e.titulo.trim()} />
          <CampoLeitura rotulo="Período" numerico valor={e.inicio || e.fim ? `${e.inicio || '—'} a ${e.fim || '—'}` : null} />
        </>) : modelo ? null : (
          <Campo
            ref={titulo}
            rotulo="Título"
            valor={e.titulo}
            aoMudar={(titulo) => editor.alterar(() => ({ titulo }))}
            maxLength={120}
            erro={e.titulo.trim() ? null : 'Informe o título.'}
            ajuda={dicaDoTitulo}
          />
        )}
        {leitura || modelo || dicaDoTitulo ? null : e.plano.pastaId ? (
          <Texto variante="suave">
            Período: {e.inicio || e.fim ? `${e.inicio || '—'} a ${e.fim || '—'}` : '—'}. Vem da pasta; para mudar, edite a pasta na ficha do aluno.
          </Texto>
        ) : (
          <ParDeDatas>
            <CampoData rotulo="Início" nome="Início do plano" regra="PLANEJAMENTO" valor={e.inicio} aoMudar={(inicio) => editor.alterar(() => ({ inicio }))} />
            <CampoData rotulo="Fim" nome="Fim do plano" regra="PLANEJAMENTO" valor={e.fim} aoMudar={(fim) => editor.alterar(() => ({ fim }))} />
          </ParDeDatas>
        )}
        {children}
      </View>
    </Cartao>
    </View>
  );
}

/** Espera para focar: o cartão abre e a rolagem acomoda antes (a mesma espera da seleção do treino). */
const ESPERA_DO_FOCO = 150;

const estilos = StyleSheet.create({
  medida: { width: '100%', gap: espaco(2) },
  resumo: { flexShrink: 1 },
});
