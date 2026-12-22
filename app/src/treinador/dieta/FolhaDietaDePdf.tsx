import { Droplet, FileCheck, FileUp, Pin, Replace, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import type { ConteudoDieta } from '../../api/tipos';
import { dietaDoArquivo, ehRecusaDaLeitura, RecusaDaLeitura } from '../../dominio/arquivoNoEditor';
import { AJUDA_DA_DIETA_DE_PDF, resumoDaDietaLida, textoDoResumoDaDietaLida } from '../../dominio/dietaDePdf';
import { erroForaDoTeste, MENSAGEM_FORA_DO_TESTE } from '../../dominio/recursoForaDoTeste';
import { lerArquivoParaOEditor } from '../../servicos/arquivoNoEditor';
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
import { AvisoDePrivacidade } from '../importacao/AvisoDePrivacidade';
import { escolherArquivoDoEditor } from '../importacao/escolherArquivoDoEditor';

const AVISOS_MOSTRADOS = 6;

const COMO_FUNCIONA: ItemComIcone[] = [
  { icone: FileCheck, texto: AJUDA_DA_DIETA_DE_PDF },
  { icone: Replace, tom: 'aviso', texto: 'As refeições do plano, e as variações por dia, serão trocadas pelas do PDF.' },
  { icone: Droplet, texto: 'O objetivo e a água só entram se o plano ainda não tiver.' },
  { icone: Pin, texto: 'As orientações, as observações e a suplementação ficam.' },
  { icone: Undo2, texto: 'Dá para desfazer.' },
];

/**
 * "Trazer dieta de arquivo" do editor de dieta: o PDF de formato conhecido a API lê sem IA e sem guardar o arquivo; qualquer
 * outro (PDF de outro formato, Word, foto) passa pela leitura da importação assistida numa sessão descartável (A3 do bloco 7:
 * `servicos/arquivoNoEditor`, que sempre cancela a sessão). A folha mostra o que foi lido antes de trazer. Nada muda no plano
 * até "Trazer para o editor"; ali o editor oferece Desfazer.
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
      const escolhido = await escolherArquivoDoEditor();
      if (!escolhido) return;
      setLendo(true);
      setLida(null);
      if (escolhido.ehPdf) {
        try {
          setLida(await lerDietaDePdf(escolhido.dados));
          return;
        } catch (e: unknown) {
          // Só o formato não reconhecido cai na leitura geral; qualquer outro erro (teste grátis, PDF ruim) aparece como é.
          if ((e as { codigo?: unknown } | null)?.codigo !== 'FORMATO_NAO_RECONHECIDO') throw e;
        }
      }
      const leitura = dietaDoArquivo(await lerArquivoParaOEditor(escolhido.dados));
      if (!leitura.ok) throw new RecusaDaLeitura(leitura.mensagem);
      setLida({ dieta: leitura.conteudo, avisos: leitura.avisos });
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
      titulo="Trazer dieta de arquivo"
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo="Trazer para o editor" aoTocar={() => lida && aoTrazer(lida.dieta)} desabilitado={!lida} motivo={lida ? undefined : 'Escolha um arquivo primeiro.'} />
        </>
      }>
      <ListaComIcones itens={COMO_FUNCIONA} />
      {foraDoTeste ? <AvisoForaDoTeste /> : null}
      <AvisoDePrivacidade />
      <View>
        <Botao
          rotulo={lida ? 'Escolher outro arquivo' : 'Escolher o arquivo'}
          tipo="secundario"
          Icone={FileUp}
          aoTocar={() => void escolher()}
          carregando={lendo}
          desabilitado={foraDoTeste}
          motivo={foraDoTeste ? MENSAGEM_FORA_DO_TESTE : undefined}
        />
      </View>
      {erro && !foraDoTeste ? <MensagemErro texto={ehRecusaDaLeitura(erro) ? erro.message : textoDoErro(erro)} /> : null}
      {lida ? (
        <View accessibilityRole="summary" accessibilityLabel="O que foi lido do arquivo" style={{ gap: espaco(1) }}>
          {textoDoResumoDaDietaLida(resumoDaDietaLida(lida.dieta)).map((linha) => <Texto key={linha} variante="bloco">{linha}</Texto>)}
          {lida.avisos.slice(0, AVISOS_MOSTRADOS).map((aviso) => <Texto key={aviso} variante="suave">{aviso}</Texto>)}
          {lida.avisos.length > AVISOS_MOSTRADOS ? <Texto variante="suave">{`E mais ${lida.avisos.length - AVISOS_MOSTRADOS} aviso(s) da leitura.`}</Texto> : null}
        </View>
      ) : null}
    </Folha>
  );
}
