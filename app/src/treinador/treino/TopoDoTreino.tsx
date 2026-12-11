import { CheckCircle2, Eye, FileDown, Loader, Save, Send } from 'lucide-react-native';
import { useState, type ComponentProps } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { baixarFotoDePerfilDoAluno } from '../../api/rotas';
import type { ConteudoTreino, ResultadoValidacao } from '../../api/tipos';
import { visibilidadeDoPlano } from '../../dominio/barraDoEditor';
import { espaco, LARGURA_MENU_EXPANDIDO, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { FotoDePerfil } from '../../ui/FotoDePerfil';
import { IconeBotao } from '../../ui/IconeBotao';
import { NoPlano } from '../../ui/NoPlano';
import { Permitido } from '../../ui/Permitido';
import { desfazerDoEditor } from '../plano/BotaoDesfazer';
import { useDuasColunas } from '../plano/ColunasDoEditor';
import { FolhaVerComoAluno, type PreviaDoPlano } from '../plano/FolhaVerComoAluno';
import { GrupoDesfazer } from '../plano/GrupoDesfazer';
import { IndicadorDeSalvamento } from '../plano/IndicadorDeSalvamento';
import { SeletorDePlanosDaPasta } from '../plano/SeletorDePlanosDaPasta';
import { SeloDeVisibilidade } from '../plano/SeloDeVisibilidade';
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
   * Com ele (web a partir de 768 px): trilha, título com o selo do que o aluno vê e as ações numa faixa só, que rola com a
   * página (`TelaDoEditor cabecalhoRola`). Sem ele (celular): a barra fixa de sempre, com o estado e as ações.
   */
  cabecalho?: ComponentProps<typeof Cabecalho>;
}

/**
 * Largura do cabeçalho a partir da qual "Ver como o aluno" e "PDF" cabem com o rótulo na linha do título: 320 do título
 * mais as ações, que ganharam o estado do salvamento e o Desfazer/Refazer (10/12, cerca de 280 px a mais).
 */
const CABEM_OS_ROTULOS = 1540;

/**
 * Topo do editor de treino do aluno (09/12, faixa de estado desfeita em 10/12): na linha do título, o selo do que o aluno
 * vê logo depois do ⓘ e a foto do aluno antes do título (só em duas colunas); à direita, "Ver como o aluno" e o PDF
 * discretos (só o ícone quando o rótulo não cabe), a validação, o salvamento ("● Salvo às 14:32"), Desfazer e
 * Refazer, "Salvar rascunho" e "Publicar treino" (o único primário). O período mora na dica do Título da configuração.
 * Os motivos dos botões desabilitados vão na `DicaDoBotao`. Mesmo estado e ações da `BarraDoPlano` (`useAcoesDoPlano`);
 * só o arranjo muda. A validação (10/12, como na dieta): "Validar" simples até o primeiro resultado nesta abertura; depois, o
 * botão de estado (`BotaoDaValidacao`, "Pronto para publicar" / "N problemas para publicar", que leva à primeira pendência).
 */
export function TopoDoTreino({ editor, aoProblemas, pendencias, nomeDoAluno, cabecalho }: Props) {
  const a = useAcoesDoPlano({ tipo: 'treino', editor, aoProblemas: (r) => { if (r) setValidou(true); aoProblemas(r); } });
  const duas = useDuasColunas();
  const janela = useWindowDimensions().width;
  const estreito = janela < LARGURA_MENU_LATERAL;
  // Até medir, a janela menos o menu aberto e o recuo (a mesma estimativa da `TelaDoEditor`).
  const [largura, setLargura] = useState<number | null>(null);
  const [previa, setPrevia] = useState<PreviaDoPlano | null>(null);
  // Liga com o primeiro resultado do servidor (Validar, ou Publicar recusado); salvar que falha não liga, como na dieta.
  const [validou, setValidou] = useState(false);
  if (!a) return null;
  const e = a.estado;
  const comRotulos = !estreito && (largura ?? janela - (janela >= LARGURA_MENU_EXPANDIDO ? 240 : 88) - 32) >= CABEM_OS_ROTULOS;
  const rotuloDoPdf = e.plano.versaoPublicada ? `PDF da versão ${e.plano.versaoPublicada}` : 'PDF do rascunho';
  const visibilidade = visibilidadeDoPlano({
    versao: e.plano.versaoPublicada, alterado: e.plano.rascunhoAlteradoDepoisDePublicar, publicadoEm: a.ultima?.publicadoEm ?? e.plano.publicadoEm, agendado: a.agendado,
  });
  const salvamento = <IndicadorDeSalvamento situacao={editor.situacao} salvoAs={editor.salvoAs} mensagemDeErro={editor.mensagemDeErro} />;
  const desfazer = <GrupoDesfazer desfazer={desfazerDoEditor(editor)} />;
  // Plano de uma pasta: "Treino · Dieta · Mobilidade" da mesma pasta (11/12), no meio da linha do título ou, no celular, na barra.
  const seletor = e.plano.pastaId ? <SeletorDePlanosDaPasta tipo="treino" plano={e.plano} editor={editor} compacto={!cabecalho} /> : undefined;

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
          {validou ? <BotaoDaValidacao {...pendencias} aoValidar={a.validar} validando={a.validando} /> : (comRotulos || !estreito
            ? <Botao rotulo="Validar" tipo="fantasma" Icone={CheckCircle2} carregando={a.validando} aoTocar={a.validar} />
            : <IconeBotao Icone={a.validando ? Loader : CheckCircle2} rotulo="Validar" desabilitado={a.validando} aoTocar={a.validar} />)}
          {cabecalho ? <>{salvamento}{desfazer}</> : null}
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
      ) : cabecalho ? salvamento : null}
    </View>
  );

  return (
    <>
      {cabecalho ? (
        // Sobe de camada (o ⓘ abre o balão por cima da configuração, que vem depois na página).
        <View style={estilos.topo} onLayout={(ev) => setLargura(ev.nativeEvent.layout.width)}>
          <Cabecalho {...cabecalho} setaNaTrilha acoesNaLinha acoes={acoes} meio={seletor}
            antesDoTitulo={duas ? (
              <View style={estilos.foto}>
                <FotoDePerfil chave={`perfil:${e.plano.alunoId}`} carregar={() => baixarFotoDePerfilDoAluno(e.plano.alunoId)} nome={nomeDoAluno} tamanho={24} />
              </View>
            ) : undefined}
            depoisDaAjuda={<SeloDeVisibilidade visibilidade={visibilidade} />} />
        </View>
      ) : (
        <View style={estilos.barra}>
          {seletor ? <View style={estilos.linhaDoSeletor}>{seletor}</View> : null}
          {/* Celular: o salvamento, Desfazer/Refazer e o que o aluno vê numa linha; as ações na de baixo. */}
          <View style={estilos.estado} testID="estado-do-editor">
            {salvamento}
            {a.escritaLiberada ? desfazer : null}
            <SeloDeVisibilidade visibilidade={visibilidade} />
          </View>
          {acoes}
        </View>
      )}
      {previa ? <FolhaVerComoAluno previa={previa} aoFechar={() => setPrevia(null)} /> : null}
      {a.paineis}
    </>
  );
}

const estilos = StyleSheet.create({
  topo: { zIndex: 2 },
  // A foto (24 px) no meio da primeira linha do título (32 px).
  foto: { marginTop: espaco(0.5) },
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  linhaDoSeletor: { flexBasis: '100%' },
  estado: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), flexShrink: 1 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1), marginLeft: 'auto', maxWidth: '100%' },
});
