import { ChevronDown, ChevronUp, Eye, ListPlus, Undo2 } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ehRecusaDaLeitura } from '../../../dominio/arquivoNoEditor';
import { BYTES_POR_ARQUIVO } from '../../../dominio/importacaoAssistida';
import { erroForaDoTeste } from '../../../dominio/recursoForaDoTeste';
import { formatosDoArquivo, LIMITE_DO_TEXTO_COLADO, type AbaDaOrigem } from '../../../dominio/trazerPronto';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../../tema/tokens';
import { AvisoForaDoTeste } from '../../../ui/AvisoForaDoTeste';
import { Botao } from '../../../ui/Botao';
import { Campo } from '../../../ui/Campo';
import { textoDoErro } from '../../../ui/erros';
import { Escolha } from '../../../ui/Escolha';
import { Alerta, MensagemErro } from '../../../ui/Estados';
import { type ItemComIcone, ListaComIcones } from '../../../ui/ListaComIcones';
import { Texto } from '../../../ui/Texto';
import { AreaDeSoltarArquivos } from '../AreaDeSoltarArquivos';
import { AvisoDePrivacidade } from '../AvisoDePrivacidade';

export type EstadoDoArquivo = { estado: 'parado' } | { estado: 'lendo'; nome: string } | { estado: 'lido'; nome: string } | { estado: 'erro'; erro: unknown };

const ABAS: { valor: AbaDaOrigem; rotulo: string }[] = [{ valor: 'arquivo', rotulo: 'Arquivo' }, { valor: 'texto', rotulo: 'Colar texto' }];

/** As mesmas frases em todos os editores: o que acontece antes, onde entra e como voltar atrás. */
const COMO_FUNCIONA: ItemComIcone[] = [
  { icone: Eye, texto: 'Mostramos o que foi achado antes de trazer.' },
  { icone: ListPlus, texto: 'Entra no fim do que já existe. Com o editor vazio, vira o conteúdo.' },
  { icone: Undo2, texto: 'Dá para desfazer.' },
];

/** Passo 1 do "Trazer pronto": o arquivo ou o texto colado. Só mostra e chama de volta; ler é da `FolhaTrazerPronto`. */
export function PassoOrigem({ comArquivo, semIA, aba, aoMudarAba, texto, aoMudarTexto, rotuloDoTexto, exemplo, erroDoTexto, avisoDaBiblioteca, arquivo, espera, comImagem, textoTravado, oferta, aoEscolher, aoSoltar }: {
  comArquivo: boolean;
  semIA: boolean;
  aba: AbaDaOrigem;
  aoMudarAba: (aba: AbaDaOrigem) => void;
  texto: string;
  aoMudarTexto: (texto: string) => void;
  rotuloDoTexto: string;
  exemplo: string;
  erroDoTexto: string | null;
  avisoDaBiblioteca: string | null;
  arquivo: EstadoDoArquivo;
  espera: string | null;
  comImagem: boolean;
  /** A IA está lendo o texto: mudar agora jogaria fora uma leitura já cobrada. */
  textoTravado: boolean;
  /** "Interpretar com o assistente", quando o leitor do app não entendeu o texto. */
  oferta: ReactNode;
  aoEscolher: () => void;
  aoSoltar: (arquivos: File[]) => void;
}) {
  const { cores } = useTema();
  const { emTeste } = useSessao();
  const [comExemplo, setComExemplo] = useState(false);
  const erro = arquivo.estado === 'erro' ? arquivo.erro : null;
  const foraDoTeste = emTeste || erroForaDoTeste(erro);
  const noArquivo = aba === 'arquivo';
  return (
    <>
      {comArquivo ? <Escolha descricao="De onde vem" opcoes={ABAS} valor={aba} aoMudar={aoMudarAba} segmentosIguais distribuida /> : null}
      {noArquivo ? (
        <>
          {foraDoTeste ? <AvisoForaDoTeste /> : null}
          <AreaDeSoltarArquivos aoEscolher={aoEscolher} aoSoltar={aoSoltar} enviando={arquivo.estado === 'lendo'} ocupado={arquivo.estado === 'lendo' || espera !== null}
            espera={espera} bloqueada={foraDoTeste} umSo={`${formatosDoArquivo(comImagem)}${semIA ? ' com texto selecionável' : ''} · até ${Math.round(BYTES_POR_ARQUIVO / 1024)} KB`} />
          <View aria-live="polite" accessibilityLiveRegion="polite">
            {arquivo.estado === 'lendo' ? <Texto variante="suave">{`Lendo “${arquivo.nome}”…${semIA ? '' : ' Pode levar até um minuto e meio.'}`}</Texto>
              : arquivo.estado === 'lido' ? <Texto variante="suave">{`“${arquivo.nome}” já foi lido. Confira ou escolha outro.`}</Texto> : null}
          </View>
          {erro && !foraDoTeste ? <MensagemErro texto={ehRecusaDaLeitura(erro) ? erro.message : textoDoErro(erro)} /> : null}
        </>
      ) : (
        <View style={estilos.texto}>
          <Campo rotulo={rotuloDoTexto} valor={texto} aoMudar={aoMudarTexto} linhas={10} maxLength={LIMITE_DO_TEXTO_COLADO} erro={erroDoTexto}
            ajuda="Copie do PDF, Google Docs, Word ou WhatsApp. Um item por linha." autoCapitalize="none" autoCorrect={false} editable={!textoTravado} />
          {oferta}
          <View style={estilos.exemplo}>
            <Botao rotulo={comExemplo ? 'Esconder exemplo' : 'Ver exemplo'} tipo="fantasma" tamanho="pequeno" Icone={comExemplo ? ChevronUp : ChevronDown}
              aoTocar={() => setComExemplo(!comExemplo)} />
            {comExemplo ? (
              <View style={[estilos.caixa, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
                <Texto variante="suave" cor={cores.texto} selectable>{exemplo}</Texto>
              </View>
            ) : null}
          </View>
        </View>
      )}
      {avisoDaBiblioteca ? <Alerta tom="atencao" texto={avisoDaBiblioteca} /> : null}
      <View style={estilos.regras}>
        <ListaComIcones itens={COMO_FUNCIONA} compacta />
        {noArquivo && !semIA ? <AvisoDePrivacidade naLista /> : null}
      </View>
    </>
  );
}

const estilos = StyleSheet.create({
  texto: { gap: espaco(0.5) },
  exemplo: { alignItems: 'flex-start', gap: espaco(0.5) },
  caixa: { alignSelf: 'stretch', borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5) },
  regras: { gap: espaco(1) },
});
