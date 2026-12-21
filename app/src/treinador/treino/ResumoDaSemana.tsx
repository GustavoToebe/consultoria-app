import { BookPlus, CalendarDays } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Configuracao } from '../../api/tipos';
import type { Preferencias } from '../../dominio/preferencias';
import { SEM_GRUPO, type ResumoDoTreino } from '../../dominio/volumeDoTreino';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Texto } from '../../ui/Texto';
import { usePainelRecolhivel } from '../plano/PainelRecolhivel';
import { LinhaDeContagens, type Contagem } from '../plano/SeloContagem';
import { contagensDaSessao } from './ContadoresDoTreino';
import { BlocoDoCardio, SeriesPorGrupo, SeriesPorTipo } from './PecasDoResumo';

/** Chave do corpo do cartão na preferência `paineisRecolhidos` (por aparelho; padrão expandido). */
export const PAINEL_DA_SEMANA = 'editor:resumo-da-semana';

const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "3 sessões de treino" e, depois, os mesmos selos da sessão (exercícios, séries, de trabalho, cardio), somando a semana. */
function contagensDaSemana(r: ResumoDoTreino, semTrabalho: boolean, config: Configuracao | null | undefined, preferencias: Preferencias): Contagem[] {
  return [{ texto: contar(r.sessoesDeTreino, 'sessão de treino', 'sessões de treino'), Icone: CalendarDays, cor: 'AZUL' }, ...contagensDaSessao(r, semTrabalho, config, preferencias)];
}

interface Props {
  /** `resumoDoTreino(todas as sessões, …, 'volume')`: cada sessão uma vez, grupos do maior para o menor. */
  resumo: ResumoDoTreino;
  /** Modo Simples: sem "Séries por tipo" (lá toda série é de trabalho), como no Resumo da sessão. */
  semTipos?: boolean;
  /** Simples com todas as sessões simples: sem o "de trabalho". */
  semTrabalho?: boolean;
  /**
   * "Adicionar à biblioteca" ao lado de "Séries por grupo" quando há "Sem grupo" (D6): o editor abre a
   * `FolhaAdicionarNaBiblioteca` com os de fora. Quem chama só passa com `BIBLIOTECA_ALTERAR`, escrita liberada e algum
   * exercício fora da biblioteca (`exerciciosForaDaBiblioteca`); sem ele (leitura), nada.
   */
  aoAdicionarNaBiblioteca?: () => void;
  /** A metodologia do plano: a cor que o treinador deu a cada tipo (`TipoDeSerie.cor`) nos ladrilhos de "Séries por tipo". */
  config?: Configuracao | null;
}

/**
 * "Resumo da semana" (11/12, pedido do Saraiva), entre a Configuração do plano e as Sessões do treino do aluno e do modelo
 * de semana: os totais em selos sempre à vista e, no corpo que recolhe (lembrado neste aparelho, padrão expandido), três
 * blocos da mesma altura lado a lado (empilham no estreito): séries de trabalho por grupo com a frequência, séries por
 * tipo e cardio. Só leitura e soma do que está no plano; atualiza a cada edição porque quem chama recalcula no render.
 */
export function ResumoDaSemana({ resumo, semTipos, semTrabalho = false, aoAdicionarNaBiblioteca, config }: Props) {
  const { cores, preferencias } = useTema();
  const painel = usePainelRecolhivel(PAINEL_DA_SEMANA, true);
  const aoAdicionar = resumo.porGrupoMuscular.some((g) => g.grupo === SEM_GRUPO) ? aoAdicionarNaBiblioteca : undefined;
  // 12/12: recolhe pela barra inteira, com o chevron colado ao título, como a "Configuração do plano" (`Cartao recolhivel`);
  // os selos ficam na faixa, à vista também recolhido. O estado continua lembrado no aparelho.
  return (
    <Cartao faixa titulo="Resumo da semana" recolhivel recolhido={painel.recolhido} aoAlternar={painel.alternar}
      aoLadoDoTitulo={resumo.semDiaFixo ? <DicaDeTexto rotulo="Como a semana é contada" texto="Considera cada sessão uma vez na semana." /> : undefined}
      resumo={<LinhaDeContagens rotulo="Totais da semana" contagens={contagensDaSemana(resumo, semTrabalho, config, preferencias)} />}>
      <View style={estilos.blocos}>
        <View style={[estilos.bloco, { borderColor: cores.divisor }]}>
          <View style={[estilos.tituloDoBloco, aoAdicionar ? estilos.comBotao : null]}>
            <Texto variante="rotulo" cor="suave" style={estilos.flexivel}>{semTrabalho ? 'Séries por grupo' : 'Séries de trabalho por grupo'}</Texto>
            {aoAdicionar ? <Botao rotulo="Adicionar à biblioteca" rotuloAcessivel="Adicionar à biblioteca: exercícios fora da biblioteca da semana"tipo="secundario" tamanho="pequeno" Icone={BookPlus} aoTocar={aoAdicionar} /> : null}
          </View>
          <SeriesPorGrupo grupos={resumo.porGrupoMuscular} coluna naSemana />
        </View>
        {semTipos ? null : (
          <View style={[estilos.bloco, { borderColor: cores.divisor }]}>
            <Texto variante="rotulo" cor="suave">Séries por tipo</Texto>
            <SeriesPorTipo porTipo={resumo.porTipo} config={config} coluna />
          </View>
        )}
        <View style={[estilos.bloco, { borderColor: cores.divisor }]}>
          <BlocoDoCardio cardio={resumo.cardio} naSemana />
        </View>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  // Lado a lado com a mesma altura (`stretch` da linha); abaixo de ~3 × 280 px quebram e empilham.
  blocos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: espaco(2) },
  bloco: { flexGrow: 1, flexBasis: 280, minWidth: 0, borderWidth: 1, borderRadius: 12, padding: espaco(2), gap: espaco(1) },
  tituloDoBloco: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espaco(1) },
  // O botão pequeno tem o alvo de 44 em 32 de desenho: a margem negativa tira parte da sobra, a linha quase não cresce.
  comBotao: { marginVertical: -espaco(1) },
  flexivel: { flexShrink: 1 },
});
