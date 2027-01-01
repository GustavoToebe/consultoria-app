import { ChevronDown, ChevronUp, Eye, ListPlus, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View, type TextInput } from 'react-native';

import { ehRecusaDaLeitura } from '../../../dominio/arquivoNoEditor';
import { tamanhoParaTela } from '../../../dominio/assistenteDaImportacao';
import { BYTES_POR_ARQUIVO } from '../../../dominio/importacaoAssistida';
import { erroForaDoTeste } from '../../../dominio/recursoForaDoTeste';
import { formatosDoArquivo, LIMITE_DO_TEXTO_COLADO, type AbaDaOrigem } from '../../../dominio/trazerPronto';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../../tema/tokens';
import { AvisoForaDoTeste } from '../../../ui/AvisoForaDoTeste';
import { Botao } from '../../../ui/Botao';
import { Campo } from '../../../ui/Campo';
import { textoDoErro } from '../../../ui/erros';
import { Escolha } from '../../../ui/Escolha';
import { Alerta } from '../../../ui/Estados';
import { type ItemComIcone, ListaComIcones } from '../../../ui/ListaComIcones';
import { Texto } from '../../../ui/Texto';
import { AreaDeSoltarArquivos } from '../AreaDeSoltarArquivos';
import { AvisoDePrivacidade } from '../AvisoDePrivacidade';

export type EstadoDoArquivo = { estado: 'parado' } | { estado: 'lendo' | 'lido'; nome: string; tamanho?: number | null } | { estado: 'erro'; erro: unknown; nome?: string };

const ABAS: { valor: AbaDaOrigem; rotulo: string }[] = [{ valor: 'arquivo', rotulo: 'Arquivo' }, { valor: 'texto', rotulo: 'Colar texto' }];

/** As mesmas frases em todos os editores: o que acontece antes, onde entra e como voltar atrás. */
const COMO_FUNCIONA: ItemComIcone[] = [
  { icone: Eye, texto: 'Mostramos o que foi achado antes de trazer.' },
  { icone: ListPlus, texto: 'Entra no fim do que já existe. Com o editor vazio, vira o conteúdo.' },
  { icone: Undo2, texto: 'Dá para desfazer.' },
];

/**
 * A entrada (rótulo, caixa, ajuda e "Ver exemplo", ou a área de soltar) tem a mesma altura nas duas abas: a lista de baixo
 * começa sempre no mesmo lugar. No celular, esta; o que não cabe rola no miolo.
 */
const ALTURA_DA_ENTRADA = 336;
/**
 * Na janela do PC, a altura da área de enviar: a lista vem logo embaixo dela, sem vão (23/12), e a sobra da janela fica no fim.
 * Com o erro dentro, a área cresce e a lista desce junto.
 */
const MINIMO_DA_ENTRADA = 200;

/** A caixa já ocupa o espaço dela: sem a alça de redimensionar do navegador, que mudaria a altura da janela. */
const semAlca = (no: TextInput | null) => {
  if (Platform.OS === 'web' && no) (no as unknown as HTMLElement).style.resize = 'none';
};

/** Passo 1 do "Trazer pronto": o arquivo ou o texto colado. Só mostra e chama de volta; ler é da `FolhaTrazerPronto`. */
export function PassoOrigem({ comArquivo, aba, aoMudarAba, texto, aoMudarTexto, rotuloDoTexto, exemplo, erroDoTexto, avisoDaBiblioteca, arquivo, espera, comImagem, comIa, preencher, aoEscolher, aoRemover, aoSoltar, daPlanilha }: {
  comArquivo: boolean;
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
  /** O texto com sobra vai à IA: a aba de texto avisa. */
  comIa: boolean;
  /** Na janela do PC a entrada é baixa (a altura da área de enviar); no celular a folha rola e ela tem a altura de sempre. */
  preencher: boolean;
  aoEscolher: () => void;
  aoRemover: () => void;
  aoSoltar: (arquivos: File[]) => void;
  /** Os alimentos da biblioteca: planilha lida pelo importador, sem IA e liberada no teste grátis, como a Importação. */
  daPlanilha?: { formatos: string; ajuda: string; regras: ItemComIcone[] };
}) {
  const { cores } = useTema();
  const { emTeste } = useSessao();
  const [comExemplo, setComExemplo] = useState(false);
  const erro = arquivo.estado === 'erro' ? arquivo.erro : null;
  const foraDoTeste = (emTeste && !daPlanilha) || erroForaDoTeste(erro);
  const erros = arquivo.estado === 'erro' && !foraDoTeste ? [{ nome: arquivo.nome, motivo: ehRecusaDaLeitura(erro) ? erro.message : textoDoErro(erro) }] : [];
  const noArquivo = aba === 'arquivo';
  const lendo = arquivo.estado === 'lendo';
  const entrada = [estilos.entrada, preencher ? estilos.entradaQuePreenche : null];
  return (
    <>
      {comArquivo ? <Escolha descricao="De onde vem" opcoes={ABAS} valor={aba} aoMudar={aoMudarAba} segmentosIguais distribuida /> : null}
      {noArquivo ? (
        <View testID="entrada-do-trazer" style={entrada}>
          {foraDoTeste ? <AvisoForaDoTeste /> : null}
          <AreaDeSoltarArquivos aoEscolher={aoEscolher} aoSoltar={aoSoltar} enviando={lendo} ocupado={lendo || espera !== null}
            escolhido={arquivo.estado === 'lendo' || arquivo.estado === 'lido' ? {
              nome: arquivo.nome, tamanho: tamanhoParaTela(arquivo.tamanho), aoRemover,
              situacao: !lendo ? 'Já foi lido. Confira ou escolha outro.' : daPlanilha ? 'Lendo a planilha…' : 'Lendo o arquivo… Pode levar alguns minutos; dá para fechar e voltar.',
            } : undefined}
            espera={espera} bloqueada={foraDoTeste} erros={erros}
            umSo={{ formatos: daPlanilha?.formatos ?? formatosDoArquivo(comImagem), limite: `até ${Math.round(BYTES_POR_ARQUIVO / 1024)} KB` }} />
        </View>
      ) : (
        <>
        <View testID="entrada-do-trazer" style={[entrada, estilos.texto]}>
          <Campo ref={semAlca} rotulo={rotuloDoTexto} valor={texto} aoMudar={aoMudarTexto} linhas={4} preencher maxLength={LIMITE_DO_TEXTO_COLADO} erro={erroDoTexto}
            ajuda={daPlanilha?.ajuda ?? 'Copie do PDF, Google Docs, Word ou WhatsApp. Um item por linha.'} autoCapitalize="none" autoCorrect={false} />
          <Botao rotulo={comExemplo ? 'Esconder exemplo' : 'Ver exemplo'} tipo="fantasma" tamanho="pequeno" Icone={comExemplo ? ChevronUp : ChevronDown}
            style={estilos.verExemplo} aoTocar={() => setComExemplo(!comExemplo)} />
        </View>
        {comExemplo ? (
          <View style={[estilos.caixa, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
            <Texto variante="suave" cor={cores.texto} selectable>{exemplo}</Texto>
          </View>
        ) : null}
        </>
      )}
      {avisoDaBiblioteca ? <Alerta tom="atencao" texto={avisoDaBiblioteca} /> : null}
      <View style={estilos.regras}>
        <ListaComIcones itens={daPlanilha?.regras ?? COMO_FUNCIONA} compacta />
        {/* O lugar do aviso existe nas duas abas (cada uma com o seu): trocar de aba não muda a altura de nada. */}
        {comArquivo && !daPlanilha ? <View style={estilos.lugarDoAviso}>{noArquivo || comIa ? <AvisoDePrivacidade key={aba} naLista doTexto={!noArquivo} /> : null}</View> : null}
      </View>
    </>
  );
}

const estilos = StyleSheet.create({
  entrada: { minHeight: ALTURA_DA_ENTRADA, gap: espaco(1.5) },
  entradaQuePreenche: { minHeight: MINIMO_DA_ENTRADA },
  texto: { gap: espaco(0.5) },
  verExemplo: { alignSelf: 'flex-start' },
  lugarDoAviso: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  caixa: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5) },
  regras: { gap: espaco(1) },
});
