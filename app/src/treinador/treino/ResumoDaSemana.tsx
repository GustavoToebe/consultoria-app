import { CalendarDays } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ResumoDoTreino } from '../../dominio/volumeDoTreino';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Texto } from '../../ui/Texto';
import { PainelRecolhivel, usePainelRecolhivel } from '../plano/PainelRecolhivel';
import { LinhaDeContagens, type Contagem } from '../plano/SeloContagem';
import { contagensDaSessao } from './ContadoresDoTreino';
import { BlocoDoCardio, SeriesPorGrupo, SeriesPorTipo } from './PecasDoResumo';

/** Chave do corpo do cartão na preferência `paineisRecolhidos` (por aparelho; padrão expandido). */
export const PAINEL_DA_SEMANA = 'editor:resumo-da-semana';

const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "3 sessões de treino" e, depois, os mesmos selos da sessão (exercícios, séries, de trabalho, cardio), somando a semana. */
function contagensDaSemana(r: ResumoDoTreino, semTrabalho: boolean): Contagem[] {
  return [{ texto: contar(r.sessoesDeTreino, 'sessão de treino', 'sessões de treino'), Icone: CalendarDays, cor: 'AZUL' }, ...contagensDaSessao(r, semTrabalho)];
}

interface Props {
  /** `resumoDoTreino(todas as sessões, …, 'volume')`: cada sessão uma vez, grupos do maior para o menor. */
  resumo: ResumoDoTreino;
  /** Modo Simples: sem "Séries por tipo" (lá toda série é de trabalho), como no Resumo da sessão. */
  semTipos?: boolean;
  /** Simples com todas as sessões simples: sem o "de trabalho". */
  semTrabalho?: boolean;
}

/**
 * "Resumo da semana" (11/12, pedido do Saraiva), entre a Configuração do plano e as Sessões do treino do aluno e do modelo
 * de semana: os totais em selos sempre à vista e, no corpo que recolhe (lembrado neste aparelho, padrão expandido), três
 * blocos da mesma altura lado a lado (empilham no estreito): séries de trabalho por grupo com a frequência, séries por
 * tipo e cardio. Só leitura e soma do que está no plano; atualiza a cada edição porque quem chama recalcula no render.
 */
export function ResumoDaSemana({ resumo, semTipos, semTrabalho = false }: Props) {
  const { cores } = useTema();
  const painel = usePainelRecolhivel(PAINEL_DA_SEMANA, true);
  const cartao = (botao: ReactNode, corpo?: ReactNode) => (
    <Cartao faixa titulo="Resumo da semana" acoes={botao}
      aoLadoDoTitulo={resumo.semDiaFixo ? <DicaDeTexto rotulo="Como a semana é contada" texto="Considera cada sessão uma vez na semana." /> : undefined}>
      <LinhaDeContagens rotulo="Totais da semana" contagens={contagensDaSemana(resumo, semTrabalho)} />
      {corpo}
    </Cartao>
  );
  return (
    <PainelRecolhivel painel={painel} nome="resumo da semana" lado="vertical" trilho={(expandir) => cartao(expandir)}>
      {(recolher) => cartao(recolher, (
        <View style={estilos.blocos}>
          <View style={[estilos.bloco, { borderColor: cores.divisor }]}>
            <Texto variante="rotulo" cor="suave">{semTrabalho ? 'Séries por grupo' : 'Séries de trabalho por grupo'}</Texto>
            <SeriesPorGrupo grupos={resumo.porGrupoMuscular} coluna naSemana />
          </View>
          {semTipos ? null : (
            <View style={[estilos.bloco, { borderColor: cores.divisor }]}>
              <Texto variante="rotulo" cor="suave">Séries por tipo</Texto>
              <SeriesPorTipo porTipo={resumo.porTipo} coluna />
            </View>
          )}
          <View style={[estilos.bloco, { borderColor: cores.divisor }]}>
            <BlocoDoCardio cardio={resumo.cardio} naSemana />
          </View>
        </View>
      ))}
    </PainelRecolhivel>
  );
}

const estilos = StyleSheet.create({
  // Lado a lado com a mesma altura (`stretch` da linha); abaixo de ~3 × 280 px quebram e empilham.
  blocos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: espaco(2) },
  bloco: { flexGrow: 1, flexBasis: 280, minWidth: 0, borderWidth: 1, borderRadius: 12, padding: espaco(2), gap: espaco(1) },
});
