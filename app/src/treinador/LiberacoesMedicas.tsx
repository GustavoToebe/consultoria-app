import { Camera, FileText, FileUp, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../aluno/useDiaDeHoje';
import { corpoDosArquivos } from '../api/exames';
import { baixarAnexoDaLiberacao, excluirLiberacao, listarLiberacoes, registrarLiberacao } from '../api/rotas';
import type { LiberacaoMedica } from '../api/tipos';
import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import { hojeEmBrasilia } from '../dominio/agendaPresencial';
import { tamanhoParaTela } from '../dominio/assistenteDaImportacao';
import { analisarLiberacao, seloDaLiberacao } from '../dominio/cuidados';
import { ANEXO_DO_EXAME, type RegraDoAnexo } from '../dominio/exames';
import { dataParaTela } from '../dominio/formatos';
import { novoUid } from '../dominio/uid';
import { baixarOriginal } from '../exames/baixarOriginal';
import { candidatoDoFile, escolherArquivos, escolherFotosDoAparelho, prepararArquivo, type ArquivoEscolhido, type Candidato } from '../exames/escolherArquivoDoExame';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../tema/tokens';
import { AreaDeEnvio } from '../ui/AreaDeEnvio';
import { AtalhoDeData } from '../ui/AtalhoDeData';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { CampoData } from '../ui/Campos';
import { DicaDoBotao } from '../ui/DicaDoBotao';
import { Divisor } from '../ui/Divisor';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { IconeBotao } from '../ui/IconeBotao';
import { codigoApi, separarErros, textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { ComRotulo } from './financeiro/CampoDaConta';
import { useCarregarDaFicha } from './cacheDaFicha';

/** O arquivo enviado e o baixado levam nome fixo, nunca o do aluno nem o original. O teto é o mesmo dos exames (10 MB). */
const ANEXO_DA_LIBERACAO: RegraDoAnexo = { bytes: ANEXO_DO_EXAME.bytes, documento: 'documento', arquivo: 'liberacao-medica' };

const tituloDaLiberacao = (l: LiberacaoMedica): string => (l.data ? `Liberação de ${dataParaTela(l.data)}` : 'Liberação sem data');

/**
 * Liberações médicas do aluno (A1 dos cuidados de saúde), no pé do cartão "Cuidados de saúde": data ou anexo, com validade. É só
 * registro: o selo fala do prazo do documento, nunca que o aluno está liberado. Carrega e falha à parte dos cuidados.
 */
export function LiberacoesMedicas({ alunoId, podeAlterar }: { alunoId: string; podeAlterar: boolean }) {
  const { avisar } = useAviso();
  const { cores } = useTema();
  const { dados, erro, carregando, recarregar } = useCarregarDaFicha(`liberacoes:${alunoId}`, () => listarLiberacoes(alunoId));
  const [registrando, setRegistrando] = useState(false);
  const [excluir, setExcluir] = useState<LiberacaoMedica | null>(null);
  const [baixando, setBaixando] = useState<string | null>(null);
  const [erroDaAcao, setErroDaAcao] = useState<unknown>(null);
  const hoje = useHojeEmBrasilia();

  const baixar = (l: LiberacaoMedica) => {
    if (!l.arquivoTipo) return;
    setErroDaAcao(null);
    setBaixando(l.id);
    baixarOriginal(() => baixarAnexoDaLiberacao(alunoId, l.id), l.arquivoTipo, ANEXO_DA_LIBERACAO.arquivo).then(
      () => setBaixando(null),
      (e: unknown) => { setBaixando(null); setErroDaAcao(e); },
    );
  };
  const confirmarExclusao = () => {
    const alvo = excluir;
    setExcluir(null);
    if (!alvo) return;
    excluirLiberacao(alunoId, alvo.id).then(() => { avisar('Liberação excluída.', 'sucesso'); recarregar(); }, (e: unknown) => setErroDaAcao(e));
  };

  return (
    <View style={estilos.secao}>
      <View style={estilos.topo}>
        <View style={estilos.titulo}>
          <Texto variante="subtitulo" nivel={3}>Liberação médica</Texto>
          <Texto variante="suave">Só o registro do documento e da validade.</Texto>
        </View>
        {podeAlterar && dados ? <Botao rotulo="Registrar liberação" tipo="secundario" tamanho="pequeno" aoTocar={() => setRegistrando(true)} /> : null}
      </View>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {erroDaAcao ? <MensagemErro texto={textoDoErro(erroDaAcao)} /> : null}
      {!dados && carregando ? <Esqueleto cartoes={1} texto="Carregando liberações médicas" /> : null}
      {dados && dados.liberacoes.length === 0 ? <Texto variante="suave">Nenhuma liberação registrada.</Texto> : null}
      {dados && dados.liberacoes.length > 0 ? (
        <View role="list" aria-label="Liberações médicas">
          {dados.liberacoes.map((l, i) => {
            const selo = seloDaLiberacao(l.validade, hoje);
            const titulo = tituloDaLiberacao(l);
            const registro = [l.registradoPor ? `Registrada por ${l.registradoPor}` : null, l.arquivoTipo ? null : 'sem anexo'].filter(Boolean).join(' · ');
            return (
              <View key={l.id} role="listitem">
                {i > 0 ? <Divisor /> : null}
                <View style={estilos.linha}>
                  <View style={estilos.textos}>
                    <View style={estilos.nomeESelo}>
                      <Texto numerico>{titulo}</Texto>
                      {selo ? <Selo texto={selo.texto} tipo={selo.tipo} /> : <Texto variante="suave">Sem validade informada</Texto>}
                    </View>
                    {registro ? <Texto variante="pequeno">{registro}</Texto> : null}
                  </View>
                  <View style={estilos.acoes}>
                    {l.arquivoTipo ? (
                      <Botao rotulo={`Baixar ${l.arquivoTipo === 'PDF' ? 'PDF' : 'foto'}`} rotuloAcessivel={`Baixar ${l.arquivoTipo === 'PDF' ? 'PDF' : 'foto'}: ${titulo}`}
                        tipo="secundario" tamanho="pequeno" carregando={baixando === l.id} aoTocar={() => baixar(l)} />
                    ) : null}
                    {podeAlterar ? (
                      <IconeBotao Icone={Trash2} rotulo={`Excluir: ${titulo}`} cor={cores.textoSuave} aoTocar={() => { setErroDaAcao(null); setExcluir(l); }} />
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      {registrando && dados ? (
        <FolhaDaLiberacao alunoId={alunoId} arquivoHabilitado={dados.arquivoHabilitado} aoFechar={() => setRegistrando(false)}
          aoSalvar={() => { setRegistrando(false); avisar('Liberação registrada.', 'sucesso'); recarregar(); }}
          aoRecarregar={() => { setRegistrando(false); recarregar(); }} />
      ) : null}
      <PainelConfirmacao visivel={excluir !== null} titulo="Excluir esta liberação?" perigo rotuloConfirmar="Excluir liberação"
        mensagem={excluir ? `${tituloDaLiberacao(excluir)}. ${excluir.arquivoTipo ? 'O registro e o anexo são apagados.' : 'O registro é apagado.'} Isso não tem volta.` : undefined}
        aoConfirmar={confirmarExclusao} aoCancelar={() => setExcluir(null)} />
    </View>
  );
}

/** Registrar liberação: data, validade e um anexo (PDF ou foto, preparado no aparelho). Sem anexo ligado na instalação, só as datas. */
function FolhaDaLiberacao({ alunoId, arquivoHabilitado, aoFechar, aoSalvar, aoRecarregar }: {
  alunoId: string; arquivoHabilitado: boolean; aoFechar: () => void; aoSalvar: () => void; aoRecarregar: () => void;
}) {
  const { cores } = useTema();
  // A chave do registro: a mesma enquanto a folha estiver aberta, para o reenvio não duplicar.
  const [pedidoId] = useState(novoUid);
  // O arquivo pode ficar pronto depois de a folha fechar: aí a cópia é descartada na chegada.
  const montada = useRef(true);
  useEffect(() => { montada.current = true; return () => { montada.current = false; }; }, []);
  const [data, setData] = useState('');
  const [validade, setValidade] = useState('');
  const [anexo, setAnexo] = useState<ArquivoEscolhido | null>(null);
  const [lendo, setLendo] = useState(false);
  const [erroDoAnexo, setErroDoAnexo] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  // A cópia temporária do celular não fica no aparelho: sai ao tirar, ao fechar e depois de enviar.
  const soltar = () => { void anexo?.descartar(); };
  const { fechar, aviso } = useFecharComAviso(true, !!(data || validade || anexo), () => { soltar(); aoFechar(); });
  const analise = analisarLiberacao(data, validade, anexo !== null);
  const motivo = !arquivoHabilitado && !data ? 'Informe a data' : analise.motivo;
  const daApi = erro ? separarErros(erro, ['data', 'validade']) : { campos: {} as Record<string, string>, geral: null };

  const receber = (obter: () => Promise<Candidato[]>) => {
    if (lendo || salvando) return;
    setErroDoAnexo(null);
    setErro(null);
    setLendo(true);
    obter().then(([c]) => (c ? prepararArquivo(c, ANEXO_DA_LIBERACAO) : null)).then(
      (pronto) => {
        if (!montada.current) {
          if (pronto && !('erro' in pronto)) void pronto.descartar();
          return;
        }
        setLendo(false);
        if (!pronto) return;
        if ('erro' in pronto) setErroDoAnexo(pronto.erro);
        else setAnexo(pronto);
      },
      (e: unknown) => { setLendo(false); setErroDoAnexo(e instanceof Error ? e.message : textoDoErro(e)); },
    );
  };
  const salvar = () => {
    const { corpo } = analise;
    if (!corpo || motivo) return;
    setSalvando(true);
    setErro(null);
    corpoDosArquivos(anexo ? [anexo.arquivo] : [])
      .then((dados) => {
        // Só o que existe: `append` de nulo enviaria o texto "null".
        if (corpo.data) dados.append('data', corpo.data);
        if (corpo.validade) dados.append('validade', corpo.validade);
        dados.append('pedidoId', pedidoId);
        return registrarLiberacao(alunoId, dados);
      })
      .then(() => { soltar(); aoSalvar(); }, (e: unknown) => { setSalvando(false); setErro(e); });
  };

  return (
    <Folha visivel titulo="Registrar liberação médica" aoFechar={fechar} telaCheiaNoCelular
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
          <DicaDoBotao rotulo="Salvar" acima motivo={salvando ? undefined : motivo ?? undefined}>
            {(motivoNoBotao) => <Botao rotulo="Salvar" aoTocar={salvar} carregando={salvando} desabilitado={motivo !== null || lendo} motivo={motivoNoBotao ?? (lendo ? 'Aguarde o arquivo' : undefined)} />}
          </DicaDoBotao>
        </>
      }>
      <View style={estilos.datas}>
        <View style={estilos.data}>
          <CampoData rotulo={arquivoHabilitado ? 'Data (opcional com anexo)' : 'Data'} nome="Data da liberação" regra="REGISTRO" valor={data} aoMudar={(v) => { setErro(null); setData(v); }} erro={daApi.campos.data}
            acaoExtra={<AtalhoDeData rotulo="Usar hoje" rotuloAcessivel="Usar hoje na Data" aoTocar={() => { setErro(null); setData(dataParaTela(hojeEmBrasilia())); }} />} />
        </View>
        <View style={estilos.data}>
          <CampoData rotulo="Validade (opcional)" nome="Validade da liberação" regra="DATA_COM_FUTURO" valor={validade} aoMudar={(v) => { setErro(null); setValidade(v); }} erro={daApi.campos.validade} />
        </View>
      </View>
      {arquivoHabilitado ? (
        <ComRotulo rotulo="Anexo">
          {anexo ? (
            <View style={[estilos.anexo, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
              <FileText size={22} color={cores.textoSuave} strokeWidth={1.75} aria-hidden />
              <View style={estilos.nomeDoAnexo}>
                <Texto numberOfLines={1}>{anexo.nome}</Texto>
                <Texto variante="pequeno">{[tamanhoParaTela(anexo.tamanho), 'enviado ao salvar'].filter(Boolean).join(' · ')}</Texto>
              </View>
              <Botao rotulo="Tirar" rotuloAcessivel="Tirar o anexo escolhido" tipo="secundario" tamanho="pequeno" desabilitado={salvando} aoTocar={() => { soltar(); setAnexo(null); }} />
            </View>
          ) : (
            <AreaDeEnvio testID="area-da-liberacao" Icone={FileUp} oQue="o documento" botao="Escolher arquivo" formatos="PDF ou foto" limite="até 10 MB"
              aoEscolher={() => receber(() => escolherArquivos(false))} aoSoltar={(arquivos) => receber(async () => arquivos.map(candidatoDoFile))}
              carregando={lendo} desabilitada={salvando} motivo="Aguarde a liberação terminar de salvar." erros={erroDoAnexo ? [{ motivo: erroDoAnexo }] : []}
              acoes={Platform.OS === 'web' ? undefined : (
                <Botao rotulo="Câmera" rotuloAcessivel="Câmera: fotografar o documento" tipo="secundario" Icone={Camera} desabilitado={salvando || lendo} motivo="Aguarde o arquivo."
                  aoTocar={() => receber(() => escolherFotosDoAparelho('camera', 1))} />
              )} />
          )}
        </ComRotulo>
      ) : <Texto variante="suave">O envio de anexo está desligado agora. Registre pela data.</Texto>}
      {daApi.geral ? <MensagemErro texto={daApi.geral}
        acao={codigoApi(erro) === 'PEDIDO_JA_USADO' ? { rotulo: 'Descartar e recarregar', aoTocar: () => { soltar(); aoRecarregar(); } } : undefined} /> : null}
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  secao: { gap: espaco(1.5) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  titulo: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0 },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(2), rowGap: espaco(0.5), paddingVertical: espaco(1) },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0, gap: espaco(0.25) },
  nomeESelo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  datas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(1.5) },
  data: { flexGrow: 1, flexShrink: 1, flexBasis: 232, minWidth: 0 },
  anexo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), padding: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  nomeDoAnexo: { flex: 1, minWidth: 140, gap: espaco(0.25) },
});
