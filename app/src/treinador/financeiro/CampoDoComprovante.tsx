import { Camera, FileText, FileUp } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { linkDoComprovante } from '../../api/rotas';
import { ANEXO_DO_COMPROVANTE } from '../../dominio/movimentacoes';
import { tamanhoParaTela } from '../../dominio/assistenteDaImportacao';
import { candidatoDoFile, escolherArquivos, escolherFotosDoAparelho, prepararArquivo, type ArquivoEscolhido, type Candidato } from '../../exames/escolherArquivoDoExame';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { abrirPagamento } from '../../ui/abrirPagamento';
import { AreaDeEnvio } from '../../ui/AreaDeEnvio';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { ComRotulo } from './CampoDaConta';

/** O que muda no comprovante ao salvar: um arquivo novo, tirar o que está lá, ou nada. */
export type MudancaDoComprovante = ArquivoEscolhido | 'REMOVER' | null;

/** "Ver": pede o endereço curto no toque e abre fora do app, sem token. */
export function VerComprovante({ lancamentoId }: { lancamentoId: string }) {
  const { avisar } = useAviso();
  const [abrindo, setAbrindo] = useState(false);
  const ver = () => {
    setAbrindo(true);
    abrirPagamento(() => linkDoComprovante(lancamentoId), { titulo: 'Comprovante', texto: 'Abrindo o comprovante...' }).then(
      (r) => {
        setAbrindo(false);
        if (r === 'bloqueada') avisar('O navegador bloqueou a nova aba. Libere os pop-ups deste site e toque em Ver de novo.', 'atencao');
        else if (r !== 'aberta') avisar('Não foi possível abrir o comprovante. Tente de novo.', 'perigo');
      },
      (e: unknown) => { setAbrindo(false); avisar(textoDoErro(e), 'perigo'); },
    );
  };
  return <Botao rotulo="Ver" rotuloAcessivel="Ver o comprovante" tipo="secundario" tamanho="pequeno" aoTocar={ver} carregando={abrindo} />;
}

/** Comprovante do lançamento (PDF ou foto): um só, conferido e reduzido no aparelho; a mudança só vale ao salvar. */
export function CampoDoComprovante({ lancamentoId, tem, mudanca, aoMudar, desabilitado }: {
  lancamentoId: string | null;
  tem: boolean;
  mudanca: MudancaDoComprovante;
  aoMudar: (m: MudancaDoComprovante) => void;
  desabilitado: boolean;
}) {
  const { cores } = useTema();
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const receber = (obter: () => Promise<Candidato[]>) => {
    if (lendo || desabilitado) return;
    setErro(null);
    setLendo(true);
    obter().then(([c]) => (c ? prepararArquivo(c, ANEXO_DO_COMPROVANTE) : null)).then(
      (pronto) => {
        setLendo(false);
        if (!pronto) return;
        if ('erro' in pronto) setErro(pronto.erro);
        else aoMudar(pronto);
      },
      (e: unknown) => { setLendo(false); setErro(e instanceof Error ? e.message : textoDoErro(e)); },
    );
  };
  const escolher = () => receber(() => escolherArquivos(false));
  const novo = mudanca !== null && mudanca !== 'REMOVER' ? mudanca : null;
  const trocar = <Botao rotulo="Trocar" rotuloAcessivel="Trocar o comprovante" tipo="secundario" tamanho="pequeno" aoTocar={escolher} desabilitado={desabilitado} carregando={lendo} />;
  const linha = novo ? { nome: novo.nome, detalhe: [tamanhoParaTela(novo.tamanho), 'enviado ao salvar'].filter(Boolean).join(' · ') }
    : tem ? { nome: mudanca === 'REMOVER' ? 'O comprovante sai ao salvar' : 'Comprovante anexado', detalhe: null } : null;
  return (
    <ComRotulo rotulo="Comprovante (opcional)">
      {linha ? (
        <View style={[estilos.linha, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
          <FileText size={22} color={cores.textoSuave} strokeWidth={1.75} aria-hidden />
          <View style={estilos.textos}>
            <Texto numberOfLines={1}>{linha.nome}</Texto>
            {linha.detalhe ? <Texto variante="pequeno">{linha.detalhe}</Texto> : null}
          </View>
          <View style={estilos.acoes}>
            {novo || mudanca === 'REMOVER' ? (
              <>
                {novo ? trocar : null}
                <Botao rotulo={novo ? 'Tirar' : 'Manter'} rotuloAcessivel={novo ? 'Tirar o comprovante escolhido' : 'Manter o comprovante'} tipo="secundario" tamanho="pequeno" aoTocar={() => aoMudar(null)} desabilitado={desabilitado} />
              </>
            ) : (
              <>
                {lancamentoId ? <VerComprovante lancamentoId={lancamentoId} /> : null}
                {trocar}
                <Botao rotulo="Remover" rotuloAcessivel="Remover o comprovante" tipo="perigoTexto" tamanho="pequeno" aoTocar={() => aoMudar('REMOVER')} desabilitado={desabilitado} />
              </>
            )}
          </View>
        </View>
      ) : (
        <AreaDeEnvio testID="area-do-comprovante" Icone={FileUp} oQue="o comprovante" botao="Escolher arquivo" formatos="PDF ou foto" limite="até 5 MB"
          aoEscolher={escolher} aoSoltar={(arquivos) => receber(async () => arquivos.map(candidatoDoFile))} carregando={lendo} desabilitada={desabilitado}
          motivo="Aguarde o lançamento terminar de salvar." erros={erro ? [{ motivo: erro }] : []}
          acoes={Platform.OS === 'web' ? undefined : (
            <Botao rotulo="Câmera" rotuloAcessivel="Câmera: fotografar o comprovante" tipo="secundario" Icone={Camera} desabilitado={desabilitado || lendo} motivo="Aguarde o arquivo." aoTocar={() => receber(() => escolherFotosDoAparelho('camera', 1))} />
          )} />
      )}
      {erro && linha ? <MensagemErro texto={erro} /> : null}
    </ComRotulo>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), padding: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textos: { flex: 1, minWidth: 140, gap: espaco(0.25) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
