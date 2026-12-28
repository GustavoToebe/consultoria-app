import { router } from 'expo-router';
import { Eye, Save, UserPlus } from 'lucide-react-native';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Receita } from '../../api/tipos';
import { espaco, LARGURA_MENU_EXPANDIDO, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { seloDoEditor, type SituacaoDoEditor } from '../../dominio/barraDoEditor';
import { LIMITE_DESCRICAO_DO_MODELO, podeAplicarModelo } from '../../dominio/modelos';
import { mensagemCopiaCriada } from '../../dominio/planoDoAluno';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { IconeBotao } from '../../ui/IconeBotao';
import { SobreOModelo } from '../mobilidade/SobreAMobilidade';
import { AplicarAoAluno } from '../planejamento/AplicarAoAluno';
import { usoDoModelo } from '../planejamento/modelos';
import { BarraDoEditor } from './BarraDoEditor';
import { BotaoDesfazer, desfazerDoEditor, type AcaoDeDesfazer } from './BotaoDesfazer';
import { BotaoVerComoAluno, FolhaVerComoAluno, type PreviaDoPlano } from './FolhaVerComoAluno';
import { GrupoDesfazer } from './GrupoDesfazer';
import { IndicadorDeSalvamento } from './IndicadorDeSalvamento';
import type { usePlanoEditor } from './usePlanoEditor';

interface PropsDaBarra {
  situacao: SituacaoDoEditor;
  salvoAs: Date | null;
  mensagemDeErro?: string | null;
  salvando: boolean;
  /** Não dá para salvar (nome vazio, mobilidade incompleta…): `motivo` diz por quê. */
  desabilitado?: boolean;
  motivo?: string;
  aoSalvar: () => void;
  aoRecarregar: () => void;
  /** O modelo como está no servidor: com ele, semanas, dietas, pacotes e mobilidades ganham "Aplicar ao aluno". */
  receita?: Receita | null;
  /**
   * Com ela, "Ver como o aluno" antes do "Aplicar ao aluno" (D7 de 01/12: semana, dia e receita de séries; a dieta passa a
   * dela): a cópia do que está na tela na hora do toque, salvo ou não. Sem ela, nada (mobilidade, metodologia, pacote).
   */
  previa?: () => PreviaDoPlano;
  /** O desfazer do editor (séries, semana e dia de treino): "Desfazer: <rótulo>" ao lado do selo. */
  desfazer?: AcaoDeDesfazer;
}

/**
 * Barra fixa de **todo** editor de modelo (semana, dia, dieta, refeição, séries, metodologia, mobilidade, pacote):
 * selo de estado e "Salvar modelo" sempre no mesmo lugar (antes ficava no topo em uns, no fim da página em outros e
 * dentro do cartão da metodologia). "Aplicar ao aluno" (secundário) só para o que se aplica e depois de salvo.
 */
export function BarraDoModelo({ situacao, salvoAs, mensagemDeErro, salvando, desabilitado, motivo, aoSalvar, aoRecarregar, receita, previa, desfazer }: PropsDaBarra) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const [aplicando, setAplicando] = useState(false);
  const aplicavel = !!receita && usoDoModelo(receita.tipo).aplicavel && podeAplicarModelo(receita.tipo, pode);
  const pendente = situacao !== 'salvo';
  // Com o olho, as três ações cabem numa linha no celular encurtando o "Aplicar" (o nome acessível segue inteiro), como o
  // "Salvar" da barra do plano do aluno.
  const { width } = useWindowDimensions();
  const curto = !!previa && width < LARGURA_MENU_LATERAL;
  return (
    <>
      <BarraDoEditor selo={seloDoEditor(situacao, salvoAs, null)} erro={situacao === 'erro' ? mensagemDeErro : null}
        aoLadoDoSelo={desfazer ? <BotaoDesfazer desfazer={desfazer} /> : null}>
        {previa ? <BotaoVerComoAluno previa={previa} /> : null}
        {aplicavel ? (
          <Botao rotulo={curto ? 'Aplicar' : 'Aplicar ao aluno'} rotuloAcessivel="Aplicar ao aluno" tipo="secundario" Icone={UserPlus} desabilitado={pendente} motivo="Salve o modelo antes."
            aoTocar={() => setAplicando(true)} />
        ) : null}
        {situacao === 'conflito'
          ? <Botao rotulo="Recarregar modelo" aoTocar={aoRecarregar} />
          : <Botao rotulo="Salvar modelo" Icone={Save} carregando={situacao === 'salvando' || salvando} desabilitado={desabilitado} motivo={motivo} aoTocar={aoSalvar} />}
      </BarraDoEditor>
      {aplicando && receita ? (
        <AplicarAoAluno modelo={receita} aoFechar={() => setAplicando(false)} aoAplicar={(id, nome) => {
          setAplicando(false);
          avisar(mensagemCopiaCriada(nome), 'sucesso');
          router.push(`/treinador/alunos/${id}`);
        }} />
      ) : null}
    </>
  );
}

/**
 * Barra de modelo para os editores de treino e dieta (que usam o `usePlanoEditor`); `previa` como na `BarraDoModelo`.
 * `comDesfazer`: o botão "Desfazer: <rótulo>" do histórico do editor (o treino passa; a dieta tem o desfazer dela).
 */
export function BarraDoModeloDoEditor<C>({ editor, receita, previa, comDesfazer = false }: { editor: ReturnType<typeof usePlanoEditor<C>>; receita?: Receita | null; previa?: () => PreviaDoPlano; comDesfazer?: boolean }) {
  const { avisar } = useAviso();
  const e = editor.estado;
  if (!e) return null;
  return (
    <BarraDoModelo situacao={editor.situacao} salvoAs={editor.salvoAs} mensagemDeErro={editor.mensagemDeErro} salvando={false}
      desabilitado={!e.titulo.trim()} motivo="Informe o nome do modelo." aoRecarregar={editor.recarregar} receita={receita} previa={previa}
      desfazer={comDesfazer ? desfazerDoEditor(editor) : undefined}
      aoSalvar={() => void editor.salvar().then((ok) => avisar(ok ? 'Modelo salvo.' : (editor.falhaAoSalvar() ?? 'Não foi possível salvar o modelo.'), ok ? 'sucesso' : 'perigo'))} />
  );
}

/**
 * Largura do cabeçalho a partir da qual "Ver como o aluno" cabe com o rótulo na linha do título: 320 do título mais as ações
 * (Aplicar, validação, salvamento, Desfazer/Refazer e Salvar modelo). Abaixo, só o ícone (o nome acessível segue inteiro).
 */
const CABE_O_ROTULO_DA_PREVIA = 1300;

interface PropsDoTopo extends PropsDaBarra {
  /** O botão de estado da validação ("Sem pendências" / "N pendências", `BotaoDeEstadoDaValidacao`), antes do salvamento. */
  validacao?: ReactNode;
  /**
   * Com ele (web a partir de 768 px, `TelaDoEditor cabecalhoRola`): trilha, título e as ações numa faixa só, que rola com a
   * página. Sem ele (celular): a barra fixa, com o salvamento e Desfazer/Refazer numa linha e as ações na de baixo.
   */
  cabecalho?: ComponentProps<typeof Cabecalho>;
}

/**
 * Topo dos editores de modelo no arranjo do editor de treino do aluno (10/12): "Ver como o aluno", "Aplicar ao aluno"
 * (secundário, depois de salvo), o botão da validação, o salvamento ("● Salvo às 14:32", "● Alterações não salvas"),
 * Desfazer/Refazer e "Salvar modelo" (o primário, na ponta). Sem a faixa fina de estado da `BarraDoEditor` e sem selo do que
 * o aluno vê (modelo não chega ao aluno). Motivo de botão desabilitado na `DicaDoBotao` (no celular, escrito embaixo).
 * Mesmo comportamento da `BarraDoModelo`; só o arranjo muda.
 */
export function TopoDoModelo({ cabecalho, validacao, situacao, salvoAs, mensagemDeErro, salvando, desabilitado, motivo, aoSalvar, aoRecarregar, receita, previa, desfazer }: PropsDoTopo) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const [aplicando, setAplicando] = useState(false);
  const [aberta, setAberta] = useState<PreviaDoPlano | null>(null);
  const janela = useWindowDimensions().width;
  const estreito = janela < LARGURA_MENU_LATERAL;
  // Até medir, a janela menos o menu aberto e o recuo (a mesma estimativa do `TopoDoPlano`).
  const [largura, setLargura] = useState<number | null>(null);
  const comRotulo = !estreito && (largura ?? janela - (janela >= LARGURA_MENU_EXPANDIDO ? 240 : 88) - 32) >= CABE_O_ROTULO_DA_PREVIA;
  const aplicavel = !!receita && usoDoModelo(receita.tipo).aplicavel && podeAplicarModelo(receita.tipo, pode);
  const pendente = situacao !== 'salvo';
  const salvamento = <IndicadorDeSalvamento situacao={situacao} salvoAs={salvoAs} mensagemDeErro={mensagemDeErro} />;
  const grupoDesfazer = desfazer ? <GrupoDesfazer desfazer={desfazer} /> : null;
  const abrirPrevia = () => { if (previa) setAberta(previa()); };

  const acoes = (
    <View style={estilos.acoes} accessibilityRole="toolbar" accessibilityLabel="Ações do editor">
      {previa ? (comRotulo
        ? <Botao rotulo="Ver como o aluno" tipo="fantasma" Icone={Eye} aoTocar={abrirPrevia} />
        : <IconeBotao Icone={Eye} rotulo="Ver como o aluno" aoTocar={abrirPrevia} />) : null}
      {aplicavel ? (
        <DicaDoBotao rotulo="Aplicar ao aluno" motivo={pendente ? 'Salve o modelo antes.' : undefined}>
          {(m) => (
            <Botao rotulo={estreito && previa ? 'Aplicar' : 'Aplicar ao aluno'} rotuloAcessivel="Aplicar ao aluno" tipo="secundario" Icone={UserPlus}
              desabilitado={pendente} motivo={m} aoTocar={() => setAplicando(true)} />
          )}
        </DicaDoBotao>
      ) : null}
      {validacao}
      {cabecalho ? <>{salvamento}{grupoDesfazer}</> : null}
      {situacao === 'conflito'
        ? <Botao rotulo="Recarregar modelo" aoTocar={aoRecarregar} />
        : (
          <DicaDoBotao rotulo="Salvar modelo" motivo={desabilitado ? motivo : undefined}>
            {(m) => <Botao rotulo="Salvar modelo" Icone={Save} carregando={situacao === 'salvando' || salvando} desabilitado={desabilitado} motivo={m} aoTocar={aoSalvar} />}
          </DicaDoBotao>
        )}
    </View>
  );

  return (
    <>
      {cabecalho ? (
        // Sobe de camada (o ⓘ abre o balão por cima da configuração, que vem depois na página).
        <View style={estilos.topo} onLayout={(ev) => setLargura(ev.nativeEvent.layout.width)}>
          <Cabecalho {...cabecalho} setaNaTrilha acoesNaLinha acoes={acoes} />
        </View>
      ) : (
        <View style={estilos.barra}>
          {/* Celular: o salvamento e Desfazer/Refazer numa linha; as ações na de baixo. */}
          <View style={estilos.estado} testID="estado-do-editor">
            {salvamento}
            {grupoDesfazer}
          </View>
          {acoes}
        </View>
      )}
      {aberta ? <FolhaVerComoAluno previa={aberta} aoFechar={() => setAberta(null)} /> : null}
      {aplicando && receita ? (
        <AplicarAoAluno modelo={receita} aoFechar={() => setAplicando(false)} aoAplicar={(id, nome) => {
          setAplicando(false);
          avisar(mensagemCopiaCriada(nome), 'sucesso');
          router.push(`/treinador/alunos/${id}`);
        }} />
      ) : null}
    </>
  );
}

/** O `TopoDoModelo` para os editores que usam o `usePlanoEditor` (treino), no molde da `BarraDoModeloDoEditor`. */
export function TopoDoModeloDoEditor<C>({ editor, receita, previa, comDesfazer = false, validacao, cabecalho }: {
  editor: ReturnType<typeof usePlanoEditor<C>>; receita?: Receita | null; previa?: () => PreviaDoPlano; comDesfazer?: boolean;
  validacao?: ReactNode; cabecalho?: ComponentProps<typeof Cabecalho>;
}) {
  const { avisar } = useAviso();
  const e = editor.estado;
  if (!e) return null;
  return (
    <TopoDoModelo situacao={editor.situacao} salvoAs={editor.salvoAs} mensagemDeErro={editor.mensagemDeErro} salvando={false}
      desabilitado={!e.titulo.trim()} motivo="Informe o nome do modelo." aoRecarregar={editor.recarregar}
      // `receita` é a da abertura: "Aplicar ao aluno" mostra o nome e a descrição já salvos aqui.
      receita={receita ? { ...receita, nome: e.titulo, descricao: e.descricao } : receita} previa={previa}
      desfazer={comDesfazer ? desfazerDoEditor(editor) : undefined} validacao={validacao} cabecalho={cabecalho}
      aoSalvar={() => void editor.salvar().then((ok) => avisar(ok ? 'Modelo salvo.' : (editor.falhaAoSalvar() ?? 'Não foi possível salvar o modelo.'), ok ? 'sucesso' : 'perigo'))} />
  );
}

const estilos = StyleSheet.create({
  topo: { zIndex: 2 },
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  estado: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), flexShrink: 1 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1), marginLeft: 'auto', maxWidth: '100%' },
});

/**
 * Nome e descrição do modelo de treino e de dieta: o nome é o título da tela e os dois se editam pelo lápis do cabeçalho.
 * Sem nome (modelo novo, ou apagado) o cartão fica aberto com o erro, porque o "Salvar modelo" depende dele.
 */
export function SobreOModeloDoEditor<C>({ editor, aberto, aoConcluir }: { editor: ReturnType<typeof usePlanoEditor<C>>; aberto: boolean; aoConcluir: () => void }) {
  const e = editor.estado;
  if (!e) return null;
  const vazio = !e.titulo.trim();
  // A descrição antiga (até 400) só precisa caber no limite se for mudada; longa demais, o cartão fica aberto com o erro.
  const longa = e.descricao !== e.salvo.descricao && e.descricao.trim().length > LIMITE_DESCRICAO_DO_MODELO;
  if (!aberto && !vazio && !longa) return null;
  return (
    <SobreOModelo nome={e.titulo} descricao={e.descricao} maximoDaDescricao={LIMITE_DESCRICAO_DO_MODELO} focarNome={aberto}
      erroDoNome={vazio ? 'Informe o nome do modelo.' : null} erroDaDescricao={longa ? `Use até ${LIMITE_DESCRICAO_DO_MODELO} caracteres.` : null}
      aoMudarNome={(titulo) => editor.alterar(() => ({ titulo }))} aoMudarDescricao={(descricao) => editor.alterar(() => ({ descricao }))}
      acoes={vazio ? undefined : <Botao rotulo="Concluir" tipo="secundario" aoTocar={aoConcluir} />} />
  );
}
