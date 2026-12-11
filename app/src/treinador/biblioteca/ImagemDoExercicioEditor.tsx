import { ImagePlus, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { enviarImagemDoExercicio, removerImagemDoExercicio } from '../../api/rotas';
import type { Exercicio } from '../../api/tipos';
import { TEXTOS_IMAGEM_EXERCICIO } from '../../dominio/demonstracaoExercicio';
import { dataHoraParaTela } from '../../dominio/formatos';
import { FotoRecusada } from '../../aluno/atualizacao/fotos/prepararFoto';
import { useTema } from '../../tema/TemaProvider';
import { RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { DemonstracaoDoExercicio } from '../../ui/DemonstracaoDoExercicio';
import { textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import {
  anexarImagemDoExercicio, descartarImagemEscolhida, escolherImagemDoExercicio, imagemDoArquivoSolto, type ImagemDoExercicioEscolhida,
} from './imagemDoExercicio';
import { estilosDaMidia, type PecasDaMidia } from './ColunasDeMidia';

interface Props {
  /** Nulo no exercício novo: a imagem só pode ser enviada depois de salvar. */
  exercicio: Exercicio | null;
  /** `BIBLIOTECA_ALTERAR`: sem ela só mostra. */
  podeAlterar: boolean;
  /** A API devolve o exercício já com a nova data da imagem. */
  aoMudar: (exercicio: Exercicio) => void;
}

/**
 * "Imagem ou GIF" na folha do exercício da biblioteca, nas três linhas do bloco "Vídeo e imagem" (`ColunasDeMidia`), mais a
 * confirmação de remover (`painel`, fora das linhas). Mídia 16:9: com imagem própria ou fotos do catálogo, a prévia
 * (inteira, `contain`); sem nenhuma, a área tracejada que se toca para escolher. Na web, soltar o arquivo na área ou na
 * prévia também envia (com o destaque de "solte aqui"). Ação: "Escolher imagem ou GIF", ou "Trocar" e "Remover imagem"
 * (com confirmação) com imagem própria. Dicas: de onde vem a imagem (catálogo ou a data do envio) e os formatos. O nome e
 * o tamanho do arquivo não aparecem: o envio usa um nome fixo (o original não sai do aparelho) e a API só guarda a data.
 * Exercício novo ou sem permissão: a área vazia, sem ação, e o porquê nas dicas.
 */
export function usePecasDaImagem({ exercicio, podeAlterar, aoMudar }: Props): PecasDaMidia & { painel: ReactNode } {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [enviando, setEnviando] = useState(false);
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  // A medida da área 16:9 (a mesma do vídeo ao lado): a prévia ocupa ela inteira, sem arredondar.
  const [medida, setMedida] = useState<{ width: number; height: number } | null>(null);
  const temPropria = !!exercicio && exercicio.imagemPropriaEm !== null;
  const temCatalogo = !!exercicio && exercicio.imagens.length > 0;

  const enviar = async (obter: () => Promise<ImagemDoExercicioEscolhida | null>) => {
    if (enviando || !exercicio) return;
    let escolhida: ImagemDoExercicioEscolhida | null = null;
    setEnviando(true);
    try {
      escolhida = await obter();
      if (!escolhida) return;
      const dados = new FormData();
      await anexarImagemDoExercicio(dados, escolhida);
      aoMudar(await enviarImagemDoExercicio(exercicio.id, dados));
      avisar('Imagem salva.', 'sucesso');
    } catch (erro) {
      avisar(erro instanceof FotoRecusada ? erro.message : textoDoErro(erro), 'perigo');
    } finally {
      await descartarImagemEscolhida(escolhida);
      setEnviando(false);
    }
  };
  const escolher = () => void enviar(escolherImagemDoExercicio);
  const { alvo, arrastando } = useSoltarArquivo(podeAlterar && !enviando, (arquivo) => void enviar(() => imagemDoArquivoSolto(arquivo)));

  const remover = () => {
    if (!exercicio) return;
    setRemovendo(true);
    removerImagemDoExercicio(exercicio.id).then(
      (atualizado) => {
        setRemovendo(false);
        setConfirmarRemocao(false);
        aoMudar(atualizado);
        avisar('Imagem removida.', 'sucesso');
      },
      (erro: unknown) => {
        setRemovendo(false);
        setConfirmarRemocao(false);
        avisar(textoDoErro(erro), 'perigo');
      },
    );
  };

  const destaqueDoArraste = arrastando ? { borderColor: cores.texto, backgroundColor: cores.sobre } : null;
  const dica = podeAlterar ? (
    <Texto variante="pequeno">{Platform.OS === 'web' ? `${TEXTOS_IMAGEM_EXERCICIO.dica} ${TEXTOS_IMAGEM_EXERCICIO.soltar}` : TEXTOS_IMAGEM_EXERCICIO.dica}</Texto>
  ) : null;
  const icone = (
    <View aria-hidden style={[estilosDaMidia.icone, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie }]}>
      <ImagePlus size={18} color={cores.textoSuave} />
    </View>
  );

  let midia: ReactNode;
  let acao: ReactNode = null;
  let dicas: ReactNode;
  if (exercicio && (temPropria || temCatalogo)) {
    midia = (
      <View ref={alvo} onLayout={(e) => setMedida(e.nativeEvent.layout)}
        style={[estilos.previa, destaqueDoArraste && [estilos.previaArrastando, destaqueDoArraste]]}>
        {medida ? (
          <DemonstracaoDoExercicio exercicioId={exercicio.id} nome={exercicio.nome} imagens={exercicio.imagens}
            imagemPropriaEm={exercicio.imagemPropriaEm} papel="EQUIPE" largura={medida.width} altura={medida.height} />
        ) : null}
      </View>
    );
    if (podeAlterar) {
      acao = (
        <LinhaDeAcoes>
          {temPropria ? (
            <>
              <Botao rotulo={TEXTOS_IMAGEM_EXERCICIO.trocar} rotuloAcessivel={TEXTOS_IMAGEM_EXERCICIO.trocarPorExtenso} tipo="secundario" Icone={ImagePlus}
                carregando={enviando} aoTocar={escolher} />
              <Botao rotulo={TEXTOS_IMAGEM_EXERCICIO.remover} tipo="perigo" Icone={Trash2} desabilitado={enviando}
                motivo={enviando ? 'Aguarde o envio terminar.' : undefined} aoTocar={() => setConfirmarRemocao(true)} />
            </>
          ) : (
            <Botao rotulo={TEXTOS_IMAGEM_EXERCICIO.enviar} tipo="acao" Icone={ImagePlus} carregando={enviando} aoTocar={escolher} />
          )}
        </LinhaDeAcoes>
      );
    }
    dicas = (
      <>
        <Texto variante="suave">
          {temPropria ? `Imagem própria, enviada em ${dataHoraParaTela(exercicio.imagemPropriaEm)}` : TEXTOS_IMAGEM_EXERCICIO.catalogo}
        </Texto>
        {dica}
      </>
    );
  } else if (exercicio && podeAlterar) {
    // A área toda escolhe o arquivo com o mouse ou o toque; o teclado e o leitor de tela usam o botão da linha de ação (um
    // alvo só no leitor).
    midia = (
      <Pressable ref={alvo} accessible={false} focusable={false} onPress={escolher} disabled={enviando}
        style={(e) => [estilosDaMidia.vazia, { borderColor: cores.bordaCampo, backgroundColor: sobre(e) ? cores.sobre : cores.superficie2 }, destaqueDoArraste]}>
        {icone}
      </Pressable>
    );
    acao = <Botao rotulo={TEXTOS_IMAGEM_EXERCICIO.enviar} tipo="acao" Icone={ImagePlus} carregando={enviando} aoTocar={escolher} />;
    dicas = dica;
  } else {
    // Exercício novo (a imagem vai para um exercício que já existe) ou sem permissão: a mesma área, o porquê nas dicas.
    midia = <View style={[estilosDaMidia.vazia, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie2 }]}>{icone}</View>;
    dicas = (
      <Texto variante="suave">
        {exercicio ? 'Sem imagem.' : 'Depois de salvar, você pode enviar uma imagem ou GIF deste exercício.'}
      </Texto>
    );
  }

  return {
    rotulo: TEXTOS_IMAGEM_EXERCICIO.titulo,
    midia,
    acao,
    dicas,
    painel: (
      <PainelConfirmacao
        visivel={confirmarRemocao}
        titulo="Remover a imagem?"
        mensagem={TEXTOS_IMAGEM_EXERCICIO.confirmarRemocao}
        rotuloConfirmar="Remover"
        perigo
        carregando={removendo}
        aoConfirmar={remover}
        aoCancelar={() => setConfirmarRemocao(false)}
      />
    ),
  };
}

/**
 * Soltar um arquivo na área (só na web: o nó do react-native-web é o próprio elemento). Fora da web, ou desligado, não liga
 * nada. `arrastando` acende a área enquanto um arquivo passa por cima dela. O nó vem por ref de estado: quando ele muda (a
 * área vazia vira a prévia, ou as colunas empilham e a mídia monta de novo), os eventos são religados no nó novo.
 */
function useSoltarArquivo(ligado: boolean, aoSoltar: (arquivo: File) => void) {
  const [el, alvo] = useState<View | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const soltar = useRef(aoSoltar);
  useEffect(() => { soltar.current = aoSoltar; });
  useEffect(() => {
    if (!ligado || typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement)) return;
    const temArquivo = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    const sobreA = (e: DragEvent) => {
      if (!temArquivo(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      setArrastando(true);
    };
    const saiu = (e: DragEvent) => {
      if (!(e.relatedTarget instanceof Node) || !el.contains(e.relatedTarget)) setArrastando(false);
    };
    const solto = (e: DragEvent) => {
      if (!temArquivo(e)) return;
      e.preventDefault();
      setArrastando(false);
      const arquivo = e.dataTransfer?.files[0];
      if (arquivo) soltar.current(arquivo);
    };
    el.addEventListener('dragenter', sobreA);
    el.addEventListener('dragover', sobreA);
    el.addEventListener('dragleave', saiu);
    el.addEventListener('drop', solto);
    return () => {
      el.removeEventListener('dragenter', sobreA);
      el.removeEventListener('dragover', sobreA);
      el.removeEventListener('dragleave', saiu);
      el.removeEventListener('drop', solto);
      setArrastando(false);
    };
  }, [ligado, el]);
  return { alvo, arrastando };
}

const estilos = StyleSheet.create({
  previa: { width: '100%', aspectRatio: 16 / 9, borderRadius: RAIO },
  previaArrastando: { borderWidth: 2, borderStyle: 'dashed' },
});
