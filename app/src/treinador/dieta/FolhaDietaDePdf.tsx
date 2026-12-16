import * as DocumentPicker from 'expo-document-picker';
import { Droplet, FileCheck, FileUp, Pin, Replace, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import type { ConteudoDieta } from '../../api/tipos';
import { AJUDA_DA_DIETA_DE_PDF, resumoDaDietaLida, textoDoResumoDaDietaLida } from '../../dominio/dietaDePdf';
import { erroForaDoTeste, MENSAGEM_FORA_DO_TESTE } from '../../dominio/recursoForaDoTeste';
import { lerDietaDePdf, type DietaLidaDoPdf } from '../../servicos/importacaoAssistida';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { AvisoForaDoTeste } from '../../ui/AvisoForaDoTeste';
import { Botao } from '../../ui/Botao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { type ItemComIcone, ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { formulario } from '../importacao/formularioDaImportacao';

const AVISOS_MOSTRADOS = 6;

const COMO_FUNCIONA: ItemComIcone[] = [
  { icone: FileCheck, texto: AJUDA_DA_DIETA_DE_PDF },
  { icone: Replace, tom: 'aviso', texto: 'As refeições do plano, e as variações por dia, serão trocadas pelas do PDF.' },
  { icone: Droplet, texto: 'O objetivo e a água só entram se o plano ainda não tiver.' },
  { icone: Pin, texto: 'As orientações, as observações e a suplementação ficam.' },
  { icone: Undo2, texto: 'Dá para desfazer.' },
];

/**
 * "Trazer dieta de PDF" do editor de dieta: escolhe o PDF, a API lê o formato conhecido (sem IA, sem guardar o arquivo) e a
 * folha mostra o que foi lido antes de trazer. Nada muda no plano até "Trazer para o editor"; ali o editor oferece Desfazer.
 */
export function FolhaDietaDePdf({ aoTrazer, aoFechar }: { aoTrazer: (dieta: ConteudoDieta) => void; aoFechar: () => void }) {
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [lida, setLida] = useState<DietaLidaDoPdf | null>(null);
  // Teste grátis: a leitura do PDF fica para depois da assinatura (o `/eu` avisa antes; o 403 da API também).
  const { emTeste } = useSessao();
  const foraDoTeste = emTeste || erroForaDoTeste(erro);

  const escolher = async () => {
    setErro(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', multiple: false, copyToCacheDirectory: true });
      const asset = res.canceled ? null : res.assets?.[0];
      if (!asset) return;
      setLendo(true);
      const parte = Platform.OS === 'web' && asset.file ? asset.file : { uri: asset.uri, name: asset.name, type: asset.mimeType ?? 'application/pdf' };
      setLida(await lerDietaDePdf(await formulario({ nome: asset.name, tamanho: asset.size, parte })));
    } catch (e: unknown) {
      setLida(null);
      setErro(e);
    } finally {
      setLendo(false);
    }
  };

  return (
    <Folha
      visivel
      titulo="Trazer dieta de PDF"
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo="Trazer para o editor" aoTocar={() => lida && aoTrazer(lida.dieta)} desabilitado={!lida} motivo={lida ? undefined : 'Escolha um PDF primeiro.'} />
        </>
      }>
      <ListaComIcones itens={COMO_FUNCIONA} />
      {foraDoTeste ? <AvisoForaDoTeste /> : null}
      <View>
        <Botao
          rotulo={lida ? 'Escolher outro PDF' : 'Escolher o PDF'}
          tipo="secundario"
          Icone={FileUp}
          aoTocar={() => void escolher()}
          carregando={lendo}
          desabilitado={foraDoTeste}
          motivo={foraDoTeste ? MENSAGEM_FORA_DO_TESTE : undefined}
        />
      </View>
      {erro && !foraDoTeste ? <MensagemErro texto={textoDoErro(erro)} /> : null}
      {lida ? (
        <View accessibilityRole="summary" accessibilityLabel="O que foi lido do PDF" style={{ gap: espaco(1) }}>
          {textoDoResumoDaDietaLida(resumoDaDietaLida(lida.dieta)).map((linha) => <Texto key={linha} variante="bloco">{linha}</Texto>)}
          {lida.avisos.slice(0, AVISOS_MOSTRADOS).map((aviso) => <Texto key={aviso} variante="suave">{aviso}</Texto>)}
          {lida.avisos.length > AVISOS_MOSTRADOS ? <Texto variante="suave">{`E mais ${lida.avisos.length - AVISOS_MOSTRADOS} aviso(s) da leitura.`}</Texto> : null}
        </View>
      ) : null}
    </Folha>
  );
}
