import { Eye, FileDown, Loader, Save, Send } from 'lucide-react-native';
import { useState, type ComponentProps } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { baixarFotoDePerfilDoAluno } from '../../api/rotas';
import type { ConteudoTreino, ResultadoValidacao } from '../../api/tipos';
import { periodoDoPlano, seloDoEditor, visibilidadeDoPlano } from '../../dominio/barraDoEditor';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_EXPANDIDO, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { FotoDePerfil } from '../../ui/FotoDePerfil';
import { IconeBotao } from '../../ui/IconeBotao';
import { NoPlano } from '../../ui/NoPlano';
import { Permitido } from '../../ui/Permitido';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { BotaoDesfazer, desfazerDoEditor } from '../plano/BotaoDesfazer';
import { useDuasColunas } from '../plano/ColunasDoEditor';
import { FolhaVerComoAluno, type PreviaDoPlano } from '../plano/FolhaVerComoAluno';
import { useAcoesDoPlano } from '../plano/TopoPlano';
import type { usePlanoEditor } from '../plano/usePlanoEditor';
import { BotaoDaValidacao, type PropsDoEstado } from './ContadoresDoTreino';

interface Props {
  editor: ReturnType<typeof usePlanoEditor<ConteudoTreino>>;
  aoProblemas: (r: ResultadoValidacao | null) => void;
  /** O estado das pendências (o mesmo do selo das Sessões), para o botão da validação. */
  pendencias: PropsDoEstado;
  nomeDoAluno: string | null;
  /**
   * Com ele (web a partir de 768 px, cabeçalho grudado): trilha, título e ações numa faixa só, com a faixa de estado embaixo.
   * Sem ele (celular): a barra fixa de sempre, com a faixa de estado e as ações; o cabeçalho rola à parte.
   */
  cabecalho?: ComponentProps<typeof Cabecalho>;
}

/** Largura do cabeçalho a partir da qual "Ver como o aluno" e "PDF" cabem com o rótulo na linha do título (320 do título + ações). */
const CABEM_OS_ROTULOS = 1260;

/**
 * Topo do editor de treino do aluno (pedido de 09/12): na linha do título, à direita, "Ver como o aluno" e o PDF discretos
 * (só o ícone quando o rótulo não cabe), o botão da validação, "Salvar rascunho" e "Publicar treino" (o único primário);
 * embaixo, a faixa de estado numa linha de texto pequeno. Os motivos dos botões desabilitados vão na `DicaDoBotao` (escrito
 * embaixo quebraria a linha). Mesmo estado e ações da `BarraDoPlano` (`useAcoesDoPlano`); só o arranjo muda.
 */
export function TopoDoTreino({ editor, aoProblemas, pendencias, nomeDoAluno, cabecalho }: Props) {
  const a = useAcoesDoPlano({ tipo: 'treino', editor, aoProblemas });
  const janela = useWindowDimensions().width;
  const estreito = janela < LARGURA_MENU_LATERAL;
  // Até medir, a janela menos o menu aberto e o recuo (a mesma estimativa da `TelaDoEditor`).
  const [largura, setLargura] = useState<number | null>(null);
  const [previa, setPrevia] = useState<PreviaDoPlano | null>(null);
  if (!a) return null;
  const e = a.estado;
  const comRotulos = !estreito && (largura ?? janela - (janela >= LARGURA_MENU_EXPANDIDO ? 240 : 88) - 32) >= CABEM_OS_ROTULOS;
  const rotuloDoPdf = e.plano.versaoPublicada ? `PDF da versão ${e.plano.versaoPublicada}` : 'PDF do rascunho';

  const acoes = (
    <View style={estilos.acoes} accessibilityRole="toolbar" accessibilityLabel="Ações do editor">
      {comRotulos
        ? <Botao rotulo="Ver como o aluno" tipo="fantasma" Icone={Eye} aoTocar={() => setPrevia(a.verComoAluno())} />
        : <IconeBotao Icone={Eye} rotulo="Ver como o aluno" aoTocar={() => setPrevia(a.verComoAluno())} />}
      <NoPlano funcionalidade="PDF">
        {comRotulos
          ? <Botao rotulo={e.plano.versaoPublicada ? `PDF v${e.plano.versaoPublicada}` : 'PDF (rascunho)'} tipo="fantasma" Icone={FileDown} carregando={a.gerandoPdf} aoTocar={() => void a.pdf()} />
          : <IconeBotao Icone={a.gerandoPdf ? Loader : FileDown} rotulo={rotuloDoPdf} desabilitado={a.gerandoPdf} aoTocar={() => void a.pdf()} />}
      </NoPlano>
      {a.escritaLiberada ? (
        <>
          <BotaoDaValidacao {...pendencias} aoValidar={a.validar} validando={a.validando} />
          <DicaDoBotao rotulo="Salvar rascunho" motivo={a.semSalvar ? a.motivoSemSalvar : undefined}>
            {(m) => (
              <Botao rotulo={estreito ? 'Salvar' : 'Salvar rascunho'} rotuloAcessivel="Salvar rascunho" tipo="secundario" Icone={Save}
                carregando={a.situacao === 'salvando'} desabilitado={a.semSalvar} motivo={m} aoTocar={a.salvar} />
            )}
          </DicaDoBotao>
          <Permitido codigo={a.permissaoPublicar}>
            {/* Só é o principal quando há versão para publicar; publicar abre a Folha com quando o aluno vê (bloco E). */}
            <DicaDoBotao rotulo={a.rotuloPublicar} motivo={a.semPublicar}>
              {(m) => <Botao rotulo={a.rotuloPublicar} tipo={a.semPublicar ? 'secundario' : 'primario'} Icone={Send} desabilitado={!!a.semPublicar} motivo={m} aoTocar={a.abrirComData} />}
            </DicaDoBotao>
          </Permitido>
        </>
      ) : null}
    </View>
  );

  const faixa = (
    <FaixaDoEstado editor={editor} nomeDoAluno={nomeDoAluno} visibilidade={visibilidadeDoPlano({
      versao: e.plano.versaoPublicada, alterado: e.plano.rascunhoAlteradoDepoisDePublicar, publicadoEm: a.ultima?.publicadoEm ?? e.plano.publicadoEm, agendado: a.agendado,
    })} periodo={periodoDoPlano({ inicio: e.inicio, fim: e.fim, daPasta: !!e.plano.pastaId })} />
  );

  return (
    <>
      {cabecalho ? (
        <View style={estilos.topo} onLayout={(ev) => setLargura(ev.nativeEvent.layout.width)}>
          <Cabecalho {...cabecalho} setaNaTrilha acoesNaLinha acoes={acoes} />
          {faixa}
        </View>
      ) : (
        <View style={estilos.barra}>
          {faixa}
          {acoes}
        </View>
      )}
      {previa ? <FolhaVerComoAluno previa={previa} aoFechar={() => setPrevia(null)} /> : null}
      {a.paineis}
    </>
  );
}

/**
 * A faixa fina de estado (09/12): foto do aluno (só em duas colunas), o salvamento com o ponto na cor dele ("Alterações não
 * salvas" em âmbar, pedido do Gustavo), o "Desfazer · <alteração>" em link, o período e o selo do que o aluno vê. Tudo no
 * texto pequeno e centrado na linha; a falha ao salvar fica à vista, em vermelho, para ninguém fechar a aba sem saber.
 */
function FaixaDoEstado({ editor, nomeDoAluno, periodo, visibilidade }: {
  editor: Props['editor'];
  nomeDoAluno: string | null;
  periodo: string;
  visibilidade: { texto: string; tipo: 'sucesso' | 'neutro' };
}) {
  const { cores } = useTema();
  const duas = useDuasColunas();
  const e = editor.estado;
  if (!e) return null;
  const salvamento = seloDoEditor(editor.situacao, editor.salvoAs, null);
  const corDoPonto = salvamento.naoSalvo ? cores.atencao : salvamento.tipo === 'neutro' ? cores.textoSuave : cores[salvamento.tipo];
  const perigo = salvamento.tipo === 'perigo';
  return (
    <View style={estilos.faixa} testID="faixa-do-estado">
      {duas ? <FotoDePerfil chave={`perfil:${e.plano.alunoId}`} carregar={() => baixarFotoDePerfilDoAluno(e.plano.alunoId)} nome={nomeDoAluno} tamanho={24} /> : null}
      <View style={estilos.salvamento} accessibilityRole="text">
        <View aria-hidden style={[estilos.ponto, { backgroundColor: corDoPonto }]} />
        <Texto variante="pequeno" cor={perigo ? cores.perigo : cores.texto}>{salvamento.texto}</Texto>
      </View>
      {editor.situacao === 'erro' && editor.mensagemDeErro ? <Texto variante="pequeno" cor={cores.perigo} style={estilos.encolhe}>{editor.mensagemDeErro}</Texto> : null}
      <BotaoDesfazer desfazer={desfazerDoEditor(editor)} discreto />
      {periodo ? <Texto variante="pequeno" numerico>{periodo}</Texto> : null}
      <Selo texto={visibilidade.texto} tipo={visibilidade.tipo} pilula />
    </View>
  );
}

const estilos = StyleSheet.create({
  topo: { gap: espaco(0.5) },
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1), marginLeft: 'auto', maxWidth: '100%' },
  faixa: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: 0, minHeight: 32, flexShrink: 1 },
  salvamento: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  encolhe: { flexShrink: 1 },
});
