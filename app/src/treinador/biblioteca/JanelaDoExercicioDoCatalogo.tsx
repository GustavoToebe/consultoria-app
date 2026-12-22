import { BookOpen, Check, ChevronLeft, ChevronRight, Download } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { CatalogoExercicio } from '../../api/tipos';
import { equipamentoDoCatalogo, passosDasInstrucoes } from '../../dominio/catalogo';
import { detalheDoExercicio, nomeDaModalidade } from '../../dominio/exerciciosDaBiblioteca';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_DUAS_COLUNAS, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { DemonstracaoDoExercicio } from '../../ui/DemonstracaoDoExercicio';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';

/** Com foto, o corpo tem sempre a mesma altura no PC: Anterior e Próximo não fogem do mouse. Sem foto, só a do texto (nada de área vazia). */
const ALTURA_DO_CORPO = 420;
/** O que a folha ocupa fora do corpo (faixa do título, rodapé e margens), para o corpo caber nos 90% da janela baixa. */
const FORA_DO_CORPO = 190;
const FOTO_AO_LADO = 480;
/** Sem instruções não há segunda coluna: a foto fica maior, com a frase embaixo. */
const FOTO_SOZINHA = 560;
/** As fotos do catálogo são deitadas (3:2). */
const PROPORCAO = 2 / 3;

/**
 * O exercício do catálogo numa janela (21/12; junta as instruções que abriam dentro do cartão e a foto ampliada): fotos à
 * esquerda e passos à direita no PC, um embaixo do outro no celular; só o corpo rola. Anterior e Próximo (e ← →) andam pela
 * lista à vista, que já é a da busca e dos filtros; a `Folha` fica montada e o foco vai ao título a cada exercício.
 */
export function JanelaDoExercicioDoCatalogo({ exercicio: e, posicao, total, jaTem, podeImportar, importando, aoIr, aoImportar, aoAbrirNaBiblioteca, aoFechar }: {
  exercicio: CatalogoExercicio;
  /** Posição na lista à vista, de 0. */
  posicao: number;
  total: number;
  jaTem: boolean;
  podeImportar: boolean;
  importando: boolean;
  aoIr: (posicao: number) => void;
  aoImportar: () => void;
  aoAbrirNaBiblioteca: () => void;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const { width, height } = useWindowDimensions();
  const largo = width >= LARGURA_MENU_LATERAL;
  const corpo = Math.min(largo ? LARGURA_DUAS_COLUNAS : width, width - (largo ? espaco(4) : 0)) - espaco(4) - 2;
  const passos = passosDasInstrucoes(e.instrucoes);
  const temFoto = e.imagens.length > 0;
  const aoLado = largo && temFoto && passos.length > 0;
  const altura = Math.min(ALTURA_DO_CORPO, height * 0.9 - FORA_DO_CORPO);
  const larguraDaFoto = Math.min(corpo, aoLado ? Math.min(FOTO_AO_LADO, corpo / 2) : FOTO_SOZINHA);
  const temAnterior = posicao > 0;
  const temProximo = posicao < total - 1;
  const ancora = useRef<View>(null);

  // Como no `ModalDaCobranca`: o foco vai ao título ao abrir, a cada exercício (o botão que chega à
  // ponta desabilita e o perderia) e ao importar (o botão também desabilita enquanto envia).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const titulo = dialogoDe(ancora.current)?.querySelector<HTMLElement>('[role="heading"]');
    if (!titulo) return;
    titulo.tabIndex = -1;
    titulo.focus();
  }, [e.id, importando]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const aoTeclar = (tecla: KeyboardEvent) => {
      if ((tecla.key !== 'ArrowLeft' && tecla.key !== 'ArrowRight') || tecla.defaultPrevented || tecla.altKey || tecla.ctrlKey || tecla.metaKey || tecla.shiftKey) return;
      if (!(tecla.target instanceof Node) || !dialogoDe(ancora.current)?.contains(tecla.target)) return;
      const destino = tecla.key === 'ArrowLeft' ? (temAnterior ? posicao - 1 : null) : temProximo ? posicao + 1 : null;
      if (destino === null) return;
      tecla.preventDefault();
      aoIr(destino);
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [posicao, temAnterior, temProximo, aoIr]);

  const passo = (rotulo: 'Anterior' | 'Próximo', existe: boolean, destino: number, motivo: string) => {
    const Icone = rotulo === 'Anterior' ? ChevronLeft : ChevronRight;
    if (!largo) return <IconeBotao Icone={Icone} moldura rotulo={rotulo} aoTocar={() => aoIr(destino)} desabilitado={!existe} motivo={motivo} />;
    return (
      <DicaDoBotao rotulo={rotulo} motivo={existe ? undefined : motivo} acima>
        {(escrito) => <Botao rotulo={rotulo} Icone={Icone} tipo="secundario" cheio={false} desabilitado={!existe} motivo={escrito} aoTocar={() => aoIr(destino)} />}
      </DicaDoBotao>
    );
  };

  const outros = detalheDoExercicio({ modalidade: e.modalidade, grupoMuscular: e.grupoMuscular, equipamento: equipamentoDoCatalogo(e.modalidade, e.equipamento) });
  return (
    <Folha visivel titulo={e.nome} subtitulo={[nomeDaModalidade(e.modalidade), outros].filter(Boolean).join(' · ')} largura={LARGURA_DUAS_COLUNAS}
      telaCheiaNoCelular corpoQuePreenche aoFechar={aoFechar}
      statusDoRodape={(
        <View style={estilos.navegar}>
          {passo('Anterior', temAnterior, posicao - 1, 'Este é o primeiro da lista.')}
          {passo('Próximo', temProximo, posicao + 1, 'Este é o último da lista.')}
          <Texto variante="pequeno" numerico>{`${posicao + 1} de ${total}`}</Texto>
          {jaTem ? (
            <View style={estilos.jaTem}>
              <Check size={16} color={cores.textoSuave} strokeWidth={2.5} aria-hidden />
              <Texto variante="pequeno" cor={cores.texto} accessibilityLiveRegion="polite">Já na sua biblioteca</Texto>
            </View>
          ) : null}
        </View>
      )}
      rodape={jaTem || podeImportar ? (
        <Botao rotulo={jaTem ? 'Abrir na Biblioteca' : 'Importar este exercício'} Icone={jaTem ? BookOpen : Download} tipo={jaTem ? 'secundario' : 'primario'}
          carregando={importando} aoTocar={jaTem ? aoAbrirNaBiblioteca : aoImportar} />
      ) : undefined}>
      <View ref={ancora} collapsable={false} style={!largo ? estilos.preenche : temFoto ? { height: altura } : null}>
        {/* A chave volta a rolagem ao começo a cada exercício. */}
        <ScrollView key={e.id} style={largo && !temFoto ? { maxHeight: altura, flexGrow: 0 } : estilos.preenche} contentContainerStyle={[estilos.conteudo, aoLado && estilos.emLinha]}>
          {temFoto ? (
            <View style={aoLado ? null : estilos.fotoSozinha}>
              <DemonstracaoDoExercicio exercicioId={null} nome={e.nome} imagens={e.imagens} papel="EQUIPE" largura={larguraDaFoto} altura={larguraDaFoto * PROPORCAO} />
            </View>
          ) : null}
          {passos.length ? (
            <View role="region" aria-label={`Instruções de execução de ${e.nome}`} style={[estilos.instrucoes, aoLado && estilos.preenche]}>
              <Texto variante="subtitulo" nivel={3}>Instruções de execução</Texto>
              <View role="list" style={estilos.passos}>
                {passos.map((p, i) => (
                  <View key={i} role="listitem" style={estilos.passo}>
                    {/* A fonte não numera os passos (um por linha): o número é a ordem e fica na coluna própria. */}
                    <Texto variante="pequeno" numerico style={estilos.numero}>{`${i + 1}.`}</Texto>
                    <Texto style={estilos.textoDoPasso}>{p}</Texto>
                  </View>
                ))}
              </View>
            </View>
          ) : <Texto variante="suave" style={temFoto ? estilos.semInstrucoes : null}>Sem instruções no catálogo</Texto>}
        </ScrollView>
      </View>
    </Folha>
  );
}

/** O diálogo da `Folha` em volta de um nó (web). */
function dialogoDe(no: View | null): HTMLElement | null {
  return (no as unknown as HTMLElement | null)?.closest?.<HTMLElement>('[role="dialog"]') ?? null;
}

/** Cerca de 70 caracteres em 15 px: a linha longa cansa a leitura no PC. */
const LARGURA_DE_LEITURA = 640;

const estilos = StyleSheet.create({
  navegar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  jaTem: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: ALVO_TOQUE },
  preenche: { flex: 1, minWidth: 0 },
  conteudo: { gap: espaco(2) },
  emLinha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  fotoSozinha: { alignItems: 'center' },
  semInstrucoes: { textAlign: 'center' },
  instrucoes: { gap: espaco(1.5) },
  passos: { gap: espaco(1.25), maxWidth: LARGURA_DE_LEITURA },
  passo: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1) },
  // Coluna fixa, número à direita: "9." e "10." terminam no mesmo ponto. `minWidth`: com o texto ampliado o número cresce em vez de cortar.
  numero: { minWidth: espaco(3), flexShrink: 0, textAlign: 'right' },
  textoDoPasso: { flex: 1 },
});
