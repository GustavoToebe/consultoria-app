import { BookPlus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Configuracao } from '../../api/tipos';
import { nomesCurtosDosTipos, type ResumoDaSessaoPorContagem } from '../../dominio/inspetorDoTreino';
import { textoDosPontos, type PontoParaRevisar } from '../../dominio/pontosParaRevisar';
import { SEM_GRUPO, type CardioDoResumo } from '../../dominio/volumeDoTreino';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Alerta } from '../../ui/Estados';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { LinhaDeContagens } from '../plano/SeloContagem';
import { contagensDaSessao } from './ContadoresDoTreino';
import { BlocoDoCardio, SeriesPorGrupo, SeriesPorTipo } from './PecasDoResumo';

/** Quantos pontos aparecem listados; o resto vira "e mais N" (a lista inteira está no selo das Sessões). */
const PONTOS_VISIVEIS = 5;

interface Props {
  /** Com `cardio` (o `resumoDoTreino` da sessão, 11/12), o bloco "Cardio" quando a sessão tem cardio; sem cardio, ele não aparece. */
  resumo: ResumoDaSessaoPorContagem & { cardio?: CardioDoResumo };
  /** Pontos para revisar da sessão (`pontosDaSessao`): "Agachamento livre · Série 5 sem descanso". Vazio, o bloco some. */
  pontos?: readonly PontoParaRevisar[];
  /** Tocar num ponto abre a série dele (o editor seleciona o exercício e a aba do bloco). Sem ele, os pontos são só texto. */
  aoAbrirPonto?: (ponto: PontoParaRevisar) => void;
  /**
   * Abaixo de 1600 px (SERIE-ABERTA 0.5): faixa acima das duas colunas, com os pontos à vista (os totais ficam no cabeçalho
   * da sessão) e o detalhe por tipo e grupo recolhido. Sem ele, o desenho da coluna fixa da direita (tudo aberto, tipos em 2 × 2).
   */
  compacto?: boolean;
  /** Modo Simples: sem "Séries por tipo" (lá toda série é de trabalho); fica só o volume por grupo. */
  semTipos?: boolean;
  /** Simples com a sessão toda simples (`sessaoTodaSimples`): toda série é de trabalho, então nada de "de trabalho". */
  semTrabalho?: boolean;
  /**
   * "Adicionar à biblioteca" ao lado de "Séries por grupo" quando há "Sem grupo" (D6), como no Resumo da semana: o editor
   * abre a `FolhaAdicionarNaBiblioteca`. Quem chama só passa com permissão, escrita liberada e algum exercício fora dela.
   */
  aoAdicionarNaBiblioteca?: () => void;
  /** A metodologia do plano: a cor que o treinador deu a cada tipo (`TipoDeSerie.cor`) nos ladrilhos de "Séries por tipo". */
  config?: Configuracao | null;
}

/**
 * Resumo da sessão: totais, pontos para revisar, séries por tipo em ladrilhos com o número grande, pintados na cor do tipo
 * (cartão de indicador pintado, 23/11, `ui/superficiePintada`; ficam fora do `CartaoDeIndicador` porque são ladrilhos
 * menores que a célula da `GradeDeIndicadores`; tipo sem cor fica neutro), e séries de trabalho por grupo muscular em
 * barras. Só contagens de `resumoDaSessaoPorContagem`: nada de meta, média, percentual ou cor de bom/ruim (a barra é da
 * cor de identificação, não de situação); lista vazia é "—". Sessão sem exercício não mostra nada.
 */
export function ResumoDaSessao({ resumo, pontos = [], aoAbrirPonto, compacto, semTipos, semTrabalho, aoAdicionarNaBiblioteca, config }: Props) {
  const { cores, preferencias } = useTema();
  if (resumo.exercicios === 0) return null;
  const detalhe = <Detalhe resumo={resumo} config={config} coluna={!compacto} semTipos={semTipos} semTrabalho={semTrabalho} aoAdicionar={aoAdicionarNaBiblioteca} />;
  const curtos = nomesCurtosDosTipos(resumo.porTipo.map((t) => t.nome || t.codigo));
  const resumoRecolhido = semTipos
    ? resumo.porGrupoMuscular.map((g) => `${g.seriesDeTrabalho} ${g.grupo}`).join(', ')
    : resumo.porTipo.map((t, i) => `${t.quantidade} ${curtos[i]}`).join(', ');
  return (
    <View style={estilos.resumo}>
      {/* Na faixa compacta os totais já estão no cabeçalho da sessão (`CartaoSessao`). Na coluna, uma faixa de colunas iguais
          (12/12: os selos quebravam o "de trabalho" sozinho na linha de baixo). */}
      {compacto ? null : <LinhaDeContagens forma="colunas" rotulo="Totais no resumo da sessão" contagens={contagensDaSessao(resumo, semTrabalho, config, preferencias)} />}
      {pontos.length ? <PontosParaRevisar pontos={pontos} aoAbrir={aoAbrirPonto} /> : null}
      {compacto ? (
        <SecaoRecolhivel titulo={semTipos ? 'Séries por grupo' : 'Séries por tipo e por grupo'} nivel={4} resumo={resumoRecolhido || undefined}>
          {detalhe}
        </SecaoRecolhivel>
      ) : detalhe}
      {/* Cardio (11/12): fora do recolhível da faixa, à vista como os pontos; só com cardio na sessão. */}
      {resumo.cardio?.sessoes ? (
        <View style={[estilos.cardio, { borderTopColor: cores.divisor }]}><BlocoDoCardio cardio={resumo.cardio} /></View>
      ) : null}
    </View>
  );
}

/** Caixa âmbar com os pontos: aviso, não erro (não trava publicar). Cada ponto é um botão que abre a série. */
function PontosParaRevisar({ pontos, aoAbrir }: { pontos: readonly PontoParaRevisar[]; aoAbrir?: (p: PontoParaRevisar) => void }) {
  const { cores } = useTema();
  const resto = pontos.length - PONTOS_VISIVEIS;
  return (
    <Alerta tom="atencao" titulo={textoDosPontos(pontos.length)}>
      <View>
        {pontos.slice(0, PONTOS_VISIVEIS).map((p) => (aoAbrir ? (
          <Pressable key={`${p.exercicioUid}-${p.bloco}`} accessibilityRole="button" accessibilityLabel={`Abrir: ${p.texto}`} onPress={() => aoAbrir(p)}
            style={(s) => [estilos.ponto, { backgroundColor: sobre(s) ? cores.sobre : 'transparent' }]}>
            <Texto variante="pequeno" cor={cores.texto}>{p.texto}</Texto>
          </Pressable>
        ) : <Texto key={`${p.exercicioUid}-${p.bloco}`} variante="pequeno" cor={cores.texto}>{p.texto}</Texto>))}
        {resto > 0 ? <Texto variante="pequeno" cor={cores.texto}>{`e mais ${resto}`}</Texto> : null}
      </View>
    </Alerta>
  );
}

function Detalhe({ resumo, config, coluna, semTipos, semTrabalho, aoAdicionar: aoAdicionarSemGrupo }: {
  resumo: ResumoDaSessaoPorContagem; config?: Configuracao | null; coluna: boolean; semTipos?: boolean; semTrabalho?: boolean; aoAdicionar?: () => void;
}) {
  const { cores } = useTema();
  const aoAdicionar = resumo.porGrupoMuscular.some((g) => g.grupo === SEM_GRUPO) ? aoAdicionarSemGrupo : undefined;
  return (
    <View style={[estilos.bloco, coluna ? estilos.blocoEmColuna : null, { borderTopColor: cores.divisor }]}>
      {semTipos ? null : <View style={[estilos.parte, coluna ? estilos.parteEmColuna : null]}>
        <Texto variante="rotulo" cor="suave">Séries por tipo</Texto>
        <SeriesPorTipo porTipo={resumo.porTipo} config={config} coluna={coluna} />
      </View>}
      <View style={[estilos.parte, coluna ? estilos.parteEmColuna : null]}>
        <View style={[estilos.tituloDaParte, aoAdicionar ? estilos.comBotao : null]}>
          <Texto variante="rotulo" cor="suave" style={estilos.flexivel}>{semTrabalho ? 'Séries por grupo' : 'Séries de trabalho por grupo'}</Texto>
          {aoAdicionar ? <Botao rotulo="Adicionar à biblioteca" rotuloAcessivel="Adicionar à biblioteca: exercícios fora da biblioteca desta sessão"tipo="secundario" tamanho="pequeno" Icone={BookPlus} aoTocar={aoAdicionar} /> : null}
        </View>
        <SeriesPorGrupo grupos={resumo.porGrupoMuscular} coluna={coluna} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  resumo: { gap: espaco(1.5) },
  cardio: { borderTopWidth: 1, paddingTop: espaco(1.5) },
  // Faixa: tipo e grupo lado a lado quando cabem, um embaixo do outro no celular. Coluna (320 px): sempre empilhados.
  bloco: { borderTopWidth: 1, paddingTop: espaco(1.5), flexDirection: 'row', flexWrap: 'wrap', gap: espaco(3) },
  blocoEmColuna: { flexDirection: 'column', flexWrap: 'nowrap' },
  parte: { flexGrow: 1, flexBasis: 300, minWidth: 0, gap: espaco(1) },
  // Empilhadas, a base de 300 viraria altura (um vão de ~100 px sob os ladrilhos e a coluna fixa mais alta que a janela).
  parteEmColuna: { flexGrow: 0, flexBasis: 'auto' },
  tituloDaParte: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espaco(1) },
  // O botão pequeno tem o alvo de 44 em 32 de desenho: a margem negativa tira parte da sobra, a linha quase não cresce.
  comBotao: { marginVertical: -espaco(1) },
  flexivel: { flexShrink: 1 },
  // Alvo de 44 px (WCAG 2.5.8 pede 24; o projeto usa 44); recuo negativo para o texto alinhar com o título do alerta.
  ponto: { minHeight: ALVO_TOQUE, justifyContent: 'center', borderRadius: 8, paddingHorizontal: espaco(0.75), marginHorizontal: -espaco(0.75) },
});
