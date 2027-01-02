import { useRouter } from 'expo-router';
import { Camera, FileText, FileUp, Images } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { FORMATOS_DA_IMPORTACAO, FORMATOS_DA_IMPORTACAO_COM_IMAGEM, IMAGENS_POR_LOTE, LIMITES_DA_IMPORTACAO, MENSAGEM_SEM_CAMERA } from '../../dominio/importacaoAssistida';
import type { Trazer } from '../../dominio/importacaoDaFicha';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { AreaDeEnvio } from '../../ui/AreaDeEnvio';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { AvisoDePrivacidade } from './AvisoDePrivacidade';
import { arquivoSolto } from './escolherArquivoDoEditor';
import { escolherDocumentos } from './escolherDocumentos';
import { deixarEntrada, type ArquivoEscolhido } from './formularioDaImportacao';
import { escolherDaGaleria, tirarFoto } from './imagensDoLote';

const TRAZER: readonly { valor: Trazer; rotulo: string }[] = [
  { valor: 'alunos', rotulo: 'Alunos e fichas' },
  { valor: 'treinos', rotulo: 'Só treinos' },
  { valor: 'avaliacoes', rotulo: 'Só avaliações' },
];
const ESPERE = 'Espere os arquivos abrirem.';

/**
 * A entrada da migração (3A): o que trazer e de onde (câmera e galeria no celular com a leitura por imagem, arquivo ou
 * texto colado). O que for escolhido vai na memória para a conferência (`/treinador/importacao/assistida`), que envia.
 */
export function EntradaDaImportacao() {
  const { importacaoPorImagemHabilitada } = useSessao();
  const router = useRouter();
  const [trazer, setTrazer] = useState<Trazer>('alunos');
  const [erro, setErro] = useState<string | null>(null);
  const [escolhendo, setEscolhendo] = useState(false);
  const comImagem = Platform.OS !== 'web' && importacaoPorImagemHabilitada;

  const abrir = (entrada?: 'texto') =>
    router.push({ pathname: '/treinador/importacao/assistida', params: { trazer, ...(entrada ? { entrada } : {}) } });

  /** `emLote` (a câmera): a foto espera no lote, para juntar as outras páginas antes de enviar. */
  const escolher = async (pegar: () => Promise<ArquivoEscolhido[] | null>, daGaleria = false, emLote = false) => {
    if (escolhendo) return;
    setEscolhendo(true);
    setErro(null);
    try {
      const arquivos = await pegar();
      if (!arquivos) setErro(MENSAGEM_SEM_CAMERA);
      else if (arquivos.length) {
        deixarEntrada({ arquivos, daGaleria, emLote });
        abrir();
      }
    } catch {
      setErro('Não foi possível abrir os arquivos. Tente de novo.');
    } finally {
      setEscolhendo(false);
    }
  };

  return (
    <Cartao titulo="Trazer alunos, treinos e avaliações" descricao="De fotos, arquivos ou texto. Você confere tudo antes de gravar.">
      <View style={estilos.blocos}>
        <ChipsDeUmaOpcao rotulo="O que trazer" opcoes={TRAZER} valor={trazer} aoMudar={setTrazer} />
        <AreaDeEnvio testID="area-da-entrada" Icone={FileUp} oQue="os arquivos" botao="Escolher arquivos" varios
          formatos={importacaoPorImagemHabilitada ? FORMATOS_DA_IMPORTACAO_COM_IMAGEM : FORMATOS_DA_IMPORTACAO} limite={LIMITES_DA_IMPORTACAO}
          desabilitada={escolhendo} motivo={ESPERE} erros={erro ? [{ motivo: erro }] : []}
          aoEscolher={() => void escolher(escolherDocumentos)} aoSoltar={(arquivos) => void escolher(async () => arquivos.map(arquivoSolto))}
          acoes={<>
            {comImagem ? <Botao rotulo="Tirar foto" tipo="secundario" Icone={Camera} desabilitado={escolhendo} motivo={ESPERE} aoTocar={() => void escolher(tirarFoto, true, true)} /> : null}
            {comImagem ? <Botao rotulo="Galeria" rotuloAcessivel="Escolher da galeria" tipo="secundario" Icone={Images} desabilitado={escolhendo} motivo={ESPERE}
              aoTocar={() => void escolher(() => escolherDaGaleria(IMAGENS_POR_LOTE), true)} /> : null}
            <Botao rotulo="Colar texto" tipo="secundario" Icone={FileText} desabilitado={escolhendo} motivo={ESPERE} aoTocar={() => abrir('texto')} />
          </>}>
          {importacaoPorImagemHabilitada ? <AvisoDePrivacidade /> : null}
        </AreaDeEnvio>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(1.5) },
});
