import { StyleSheet, View } from 'react-native';

import { Switch } from '../../../components/ui/switch';
import type { TipoDeLembrete } from '../../../api/financeiroTipos';
import { colunasDosMomentos, FOLGA_DO_CARTAO, VAO_DAS_COLUNAS } from '../../../dominio/colunasDosLembretes';
import { DIAS_ANTES_MAXIMO, DIAS_DEPOIS_MAXIMO } from '../../../dominio/lembretesDeCobranca';
import { envioLigado, estadoDoMomento, quandoSai, type DiasDosLembretes, type DiasLembrados } from '../../../dominio/telaDosLembretes';
import { espaco } from '../../../tema/tokens';
import { useAreaDaTela } from '../../../ui/useAreaDaTela';
import { Selo } from '../../../ui/Selo';
import { Texto } from '../../../ui/Texto';
import { CampoDeDias } from './CampoDeDias';
import { ColunasIguais } from './ColunasIguais';
import { EmailDeExemplo } from './PreviaDoEmail';

interface Momento {
  tipo: TipoDeLembrete;
  nome: string;
  /** Nome do interruptor: começa pelo texto visível (WCAG 2.5.3) e diz de que dia se trata. */
  nomeDoInterruptor: string;
  dias?: { chave: 'diasAntes' | 'diasDepois'; lembrado: keyof DiasLembrados; rotulo: string; titulo: string; maximo: number };
}

const MOMENTOS: Momento[] = [
  { tipo: 'ANTES', nome: 'Antes do vencimento', nomeDoInterruptor: 'Antes do vencimento',
    dias: { chave: 'diasAntes', lembrado: 'antes', rotulo: 'Quando mandar', titulo: 'Dias antes do vencimento', maximo: DIAS_ANTES_MAXIMO } },
  { tipo: 'NO_DIA', nome: 'No dia', nomeDoInterruptor: 'No dia do vencimento' },
  { tipo: 'DEPOIS', nome: 'Depois do vencimento', nomeDoInterruptor: 'Depois do vencimento',
    dias: { chave: 'diasDepois', lembrado: 'depois', rotulo: 'Quando mandar', titulo: 'Dias depois do vencimento', maximo: DIAS_DEPOIS_MAXIMO } },
];

/**
 * Os três momentos do lembrete (11/12, pedido do Gustavo): uma coluna por momento, cada ajuste num lugar só. Em cada uma, o
 * interruptor do momento (desligar = 0 dias ou o dia desligado, o mesmo valor gravado de antes), os dias logo abaixo (de 1
 * ao máximo da API; com o momento desligado, apagados com os dias que ele volta a ter) e a prévia do e-mail daquele
 * momento, com o selo do estado (`estadoDoMomento`): com os lembretes desligados, nada aqui se mexe e o momento ligado diz
 * "Ligado quando ativar". 3 colunas iguais quando cabem (`colunasDosMomentos`), senão uma embaixo da outra; os três papéis
 * terminam na mesma base.
 */
export function MomentosDosLembretes({ geralLigado, dias, lembrados, remetente, desabilitado, motivo, aoAlternar, aoMudarDias, erros }: {
  geralLigado: boolean;
  dias: DiasDosLembretes;
  lembrados: DiasLembrados;
  remetente: string;
  /** Lembretes desligados ou sem `FINANCEIRO_ALTERAR`: tudo no cinza do desabilitado, fora do Tab. */
  desabilitado: boolean;
  motivo?: string;
  aoAlternar: (tipo: TipoDeLembrete) => void;
  aoMudarDias: (chave: 'diasAntes' | 'diasDepois', n: number) => void;
  erros: { diasAntes?: string | null; diasDepois?: string | null };
}) {
  const area = useAreaDaTela();
  return (
    <ColunasIguais colunas={colunasDosMomentos(area.largura - FOLGA_DO_CARTAO)} gap={VAO_DAS_COLUNAS}>
      {MOMENTOS.map((m) => {
        const ligado = envioLigado(dias, m.tipo);
        const estado = estadoDoMomento(geralLigado, ligado);
        const d = m.dias;
        // Os dias à vista: os da tela com o momento ligado; desligado, os que ele volta a ter.
        const diasAVista = d ? (ligado ? dias[d.chave] : lembrados[d.lembrado]) : 0;
        return (
          <View key={m.tipo} testID={`momento-${m.tipo}`} style={estilos.coluna}>
            <View style={estilos.cabecalho}>
              <Texto variante="secao" nivel={3} style={estilos.nome}>{m.nome}</Texto>
              <Switch checked={ligado} onCheckedChange={() => aoAlternar(m.tipo)} disabled={desabilitado}
                accessibilityLabel={m.nomeDoInterruptor} accessibilityHint={desabilitado ? motivo : undefined} />
            </View>
            {d ? (
              <CampoDeDias rotulo={d.rotulo} titulo={d.titulo} tipo={m.tipo === 'ANTES' ? 'ANTES' : 'DEPOIS'} maximo={d.maximo}
                valor={diasAVista}
                desabilitado={desabilitado || !ligado} motivo={desabilitado ? motivo : `Ligue "${m.nome}" para escolher os dias.`}
                aoMudar={(n) => aoMudarDias(d.chave, n)} erro={erros[d.chave] ?? null} />
            ) : null}
            <View style={estilos.previa}>
              <View style={estilos.linhaDaPrevia}>
                <Texto variante="pequeno">{`Prévia do e-mail · ${quandoSai(m.tipo, diasAVista)}`}</Texto>
                <Selo texto={estado} pilula />
              </View>
              {/* A prévia que não sai fica no cinza do desabilitado (sem opacidade); o selo ao lado diz o estado em texto. */}
              <EmailDeExemplo tipo={m.tipo} remetente={remetente} testID={`previa-do-email-${m.tipo}`} esticar apagado={estado !== 'Ligado'} />
            </View>
          </View>
        );
      })}
    </ColunasIguais>
  );
}

const estilos = StyleSheet.create({
  // A coluna enche a célula esticada da linha: a prévia cresce até a base e as três terminam juntas.
  coluna: { flexGrow: 1, gap: espaco(2) },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), minHeight: 44 },
  nome: { flexShrink: 1 },
  previa: { flexGrow: 1, gap: espaco(1) },
  linhaDaPrevia: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: espaco(1) },
});
