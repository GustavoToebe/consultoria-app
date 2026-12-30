import * as Clipboard from 'expo-clipboard';
import { Copy, Link2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeIso } from '../../aluno/useDiaDeHoje';
import type { AvaliacaoFisica, ColetaDeAvaliacao } from '../../api/avaliacaoFisicaTipos';
import {
  baixarFotoDeAvaliacao, cancelarColetaDeAvaliacao, gerarConviteDeColeta, incorporarColetaDeAvaliacao, recusarColetaDeAvaliacao,
} from '../../api/rotas';
import {
  cmParaTela, FAIXA_DA_UNIDADE, MEDIDAS, origemDa, unidadeDa, valorAnterior,
} from '../../dominio/avaliacaoFisica';
import { dataDaTela, dataParaTela, hojeIso, SEM_DADO } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_FOLHA_LARGA, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CampoData } from '../../ui/Campos';
import { EspacosDeFoto } from '../../ui/EspacosDeFoto';
import { MensagemErro } from '../../ui/Estados';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

interface Props {
  alunoId: string;
  coleta: ColetaDeAvaliacao;
  avaliacoes: readonly AvaliacaoFisica[];
  podeGravar: boolean;
  /** Algo mudou (cancelada, recusada, incorporada): quem chama busca coletas e avaliações de novo. */
  aoMudar: () => void;
}

/** O pedido aberto do aluno, no alto do cartão: aguardando, programado ou para revisar. */
export function ColetaDaFicha({ alunoId, coleta, avaliacoes, podeGravar, aoMudar }: Props) {
  const hoje = useHojeIso();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [link, setLink] = useState<{ link: string; expiraEm: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const programada = coleta.disponivelEm > hoje;
  const enviada = coleta.situacao === 'ENVIADA';

  const falhou = (e: unknown) => {
    avisar(textoDoErro(e), 'perigo');
    aoMudar();
  };
  const convidar = () => {
    setOcupado(true);
    // Gerar o convite muda a versão da coleta: busca de novo, com o link ainda na tela (senão "Cancelar pedido" dá conflito).
    gerarConviteDeColeta(coleta.id).then((novo) => { setLink(novo); aoMudar(); }, falhou).finally(() => setOcupado(false));
  };
  // Recebe o texto: `link!.link` aqui dentro o React Compiler leva para o render, com `link` nulo (tela branca).
  const copiar = (texto: string) => {
    const recusada = () => avisar('Não deu para copiar. Selecione o link e copie.', 'perigo');
    Clipboard.setStringAsync(texto).then((ok) => (ok === false ? recusada() : avisar('Link copiado.', 'sucesso')), recusada);
  };

  return (
    <View style={[estilos.painel, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie2 }]}>
      <View style={estilos.topo}>
        <View style={estilos.textos}>
          <Texto variante="subtitulo" nivel={3}>
            {enviada ? 'O aluno enviou a coleta' : programada ? `Reavaliação programada para ${dataParaTela(coleta.disponivelEm)}` : 'Coleta pedida ao aluno'}
          </Texto>
          <Texto variante="suave">
            {enviada ? 'Revise antes de incorporar ao histórico.' : programada ? 'O aluno vê o pedido a partir do dia.' : 'O aluno preenche no app. Sem acesso ao app, envie um convite.'}
          </Texto>
        </View>
        {enviada ? <Selo texto="Para revisar" tipo="atencao" pilula /> : null}
      </View>
      {podeGravar ? (
        <View style={estilos.acoes}>
          {enviada ? <Botao rotulo="Revisar" aoTocar={() => setRevisando(true)} /> : (
            <>
              {programada ? null : <Botao rotulo={link ? 'Gerar outro convite' : 'Gerar convite externo'} tipo="secundario" Icone={Link2} carregando={ocupado} aoTocar={convidar} />}
              <Botao rotulo="Cancelar pedido" tipo="fantasma" aoTocar={() => setCancelando(true)} />
            </>
          )}
        </View>
      ) : null}
      {link && !enviada ? (
        <View style={estilos.convite}>
          <Texto selectable numberOfLines={2} variante="pequeno">{link.link}</Texto>
          <Botao rotulo="Copiar link" tipo="secundario" tamanho="pequeno" Icone={Copy} style={estilos.aoComeco} aoTocar={() => copiar(link.link)} />
          <Texto variante="pequeno">
            {`Vale uma vez, até ${dataParaTela(link.expiraEm.slice(0, 10))}. Quem abrir confirma a identidade e não vê o histórico. O link só aparece agora.`}
          </Texto>
        </View>
      ) : null}
      {revisando ? (
        <FolhaRevisarColeta alunoId={alunoId} coleta={coleta} avaliacoes={avaliacoes} aoFechar={() => setRevisando(false)}
          aoResolver={(mensagem) => { setRevisando(false); avisar(mensagem, 'sucesso'); aoMudar(); }} />
      ) : null}
      <PainelConfirmacao
        visivel={cancelando}
        titulo="Cancelar este pedido?"
        mensagem="O aluno deixa de ver o pedido, o convite deixa de valer e as fotos já enviadas nele são apagadas."
        rotuloConfirmar="Cancelar pedido"
        rotuloCancelar="Manter"
        perigo
        aoCancelar={() => setCancelando(false)}
        aoConfirmar={() => {
          setCancelando(false);
          cancelarColetaDeAvaliacao(coleta.id, coleta.versao).then(aoMudar, falhou);
        }}
      />
    </View>
  );
}

/** O que o aluno informou, ao lado da última medida do profissional na mesma unidade. Nada entra sem "Incorporar". */
function FolhaRevisarColeta({ alunoId, coleta, avaliacoes, aoFechar, aoResolver }: {
  alunoId: string; coleta: ColetaDeAvaliacao; avaliacoes: readonly AvaliacaoFisica[]; aoFechar: () => void; aoResolver: (mensagem: string) => void;
}) {
  const { cores } = useTema();
  const [data, setData] = useState(dataParaTela(coleta.data ?? hojeIso()));
  const [ocupado, setOcupado] = useState(false);
  const [recusando, setRecusando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const unidade = FAIXA_DA_UNIDADE[coleta.unidade].rotulo;
  const dataIso = dataDaTela(data);
  const doProfissional = avaliacoes.filter((a) => origemDa(a) === 'PROFISSIONAL' && unidadeDa(a) === coleta.unidade);
  const informadas = MEDIDAS.filter(({ campo }) => coleta.medidas.includes(campo));
  const erros = errosPorCampo(erro);

  const resolver = (acao: Promise<void>, mensagem: string) => {
    setOcupado(true);
    setErro(null);
    acao.then(() => aoResolver(mensagem), (e: unknown) => {
      setOcupado(false);
      setErro(e);
    });
  };

  return (
    <Folha visivel largura={LARGURA_FOLHA_LARGA} titulo="Revisar o que o aluno informou" aoFechar={aoFechar}
      rodape={<>
        <Botao rotulo="Recusar" tipo="perigoTexto" aoTocar={() => setRecusando(true)} desabilitado={ocupado} />
        <Botao rotulo="Incorporar" carregando={ocupado} desabilitado={!dataIso}
          aoTocar={() => resolver(incorporarColetaDeAvaliacao(coleta.id, coleta.versao, dataIso ?? null), 'Incorporada ao histórico.')} />
      </>}>
      <View style={estilos.data}>
        <CampoData rotulo="Data" nome="Data da avaliação" regra="REGISTRO" valor={data} aoMudar={setData} erro={erros.data} />
      </View>
      {informadas.length ? (
        <View role="table" accessibilityLabel="Medidas informadas pelo aluno" style={[estilos.tabela, { borderColor: cores.divisor }]}>
          <View role="row" style={[estilos.linha, { borderBottomWidth: 1, borderColor: cores.bordaCampo }]}>
            <View role="columnheader" style={estilos.nome}><Texto variante="secao">Medida</Texto></View>
            <View role="columnheader" style={estilos.numero}><Texto variante="secao">Aluno</Texto></View>
            <View role="columnheader" style={estilos.numero}><Texto variante="secao">Profissional</Texto></View>
          </View>
          {informadas.map(({ campo, rotulo }) => {
            const v = coleta.valores[campo] ?? null;
            const anterior = valorAnterior(doProfissional, campo, '9999-12-31');
            return (
              <View key={campo} role="row" style={estilos.linha}>
                <View role="rowheader" style={estilos.nome}><Texto>{rotulo}</Texto></View>
                <View role="cell" style={estilos.numero}><Texto numerico style={estilos.forte}>{v === null ? SEM_DADO : `${cmParaTela(v)} ${unidade}`}</Texto></View>
                <View role="cell" style={estilos.numero}><Texto numerico cor={cores.textoSuave}>{anterior === null ? SEM_DADO : `${cmParaTela(anterior)} ${unidade}`}</Texto></View>
              </View>
            );
          })}
        </View>
      ) : null}
      <Texto variante="pequeno">“Profissional” é a última medida registrada pela equipe nesta unidade, só para conferir. Entra no histórico como informado pelo aluno.</Texto>
      {coleta.fotos.length ? (
        <EspacosDeFoto vistas={coleta.vistas} fotos={coleta.fotos} carregar={(id) => baixarFotoDeAvaliacao(alunoId, id)} />
      ) : coleta.vistas.length ? <Texto variante="suave">O aluno não enviou fotos.</Texto> : null}
      {coleta.observacao ? (
        <View style={estilos.observacao}>
          <Texto variante="rotulo">Observação do aluno</Texto>
          <Texto>{coleta.observacao}</Texto>
        </View>
      ) : null}
      {erro && !erros.data ? <MensagemErro texto={textoDoErro(erro)} /> : null}
      <PainelConfirmacao
        visivel={recusando}
        titulo="Recusar o que o aluno enviou?"
        mensagem="Nada entra no histórico e as fotos deste envio são apagadas. Para tentar de novo, peça outra coleta."
        rotuloConfirmar="Recusar"
        perigo
        aoCancelar={() => setRecusando(false)}
        aoConfirmar={() => {
          setRecusando(false);
          resolver(recusarColetaDeAvaliacao(coleta.id, coleta.versao), 'Envio recusado.');
        }}
      />
    </Folha>
  );
}

const estilos = StyleSheet.create({
  painel: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1.5) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(1) },
  textos: { flexGrow: 1, flexBasis: 220, minWidth: 0, gap: espaco(0.25) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  convite: { gap: espaco(0.75) },
  aoComeco: { alignSelf: 'flex-start' },
  data: { width: 200, maxWidth: '100%' },
  tabela: { borderTopWidth: 1, borderBottomWidth: 1 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(1), minHeight: 44 },
  nome: { flex: 1.3, minWidth: 0 },
  numero: { flex: 1, minWidth: 0, alignItems: 'flex-end' },
  forte: { fontFamily: fontes.semi },
  observacao: { gap: espaco(0.25) },
});
