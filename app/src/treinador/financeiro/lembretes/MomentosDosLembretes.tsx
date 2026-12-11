import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Switch } from '../../../components/ui/switch';
import type { TipoDeLembrete } from '../../../api/financeiroTipos';
import { colunasDosMomentos, FOLGA_DO_CARTAO, VAO_DAS_COLUNAS } from '../../../dominio/colunasDosLembretes';
import { DIAS_ANTES_MAXIMO, DIAS_DEPOIS_MAXIMO } from '../../../dominio/lembretesDeCobranca';
import { envioLigado, estadoDoMomento, quandoSai, type DiasDosLembretes, type DiasLembrados } from '../../../dominio/telaDosLembretes';
import { espaco } from '../../../tema/tokens';
import { EscolhaSuspensa } from '../../../ui/EscolhaSuspensa';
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

/** O "Quando mandar" do "No dia": só leitura, para as três colunas terem as mesmas linhas (o dia não se escolhe). */
const DIA_DO_VENCIMENTO = [{ valor: 0, rotulo: 'No dia do vencimento' }];
const nada = () => undefined;

/**
 * Os três momentos do lembrete (11/12, pedido do Gustavo): uma coluna por momento, cada ajuste num lugar só. Em cada uma, o
 * interruptor do momento (desligar = 0 dias ou o dia desligado, o mesmo valor gravado de antes), os dias logo abaixo (de 1
 * ao máximo da API; com o momento desligado, apagados com os dias que ele volta a ter) e a prévia do e-mail daquele
 * momento, com o selo do estado (`estadoDoMomento`): com os lembretes desligados, nada aqui se mexe e o momento ligado diz
 * "Ligado quando ativar". 3 colunas iguais quando cabem (`colunasDosMomentos`), senão uma embaixo da outra; os três papéis
 * terminam na mesma base. Em colunas, as 4 linhas (título, "Quando mandar", "Prévia do e-mail" e o e-mail) ficam na mesma
 * altura nas três (`useLinhasIguais`; o "No dia" mostra o campo de leitura "No dia do vencimento").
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
  const colunas = colunasDosMomentos(area.largura - FOLGA_DO_CARTAO);
  const linha = useLinhasIguais(colunas > 1);
  // A caixa do "No dia" nunca é forçada: é a referência de altura das outras duas.
  const [alturaDoDia, setAlturaDoDia] = useState(0);
  return (
    <ColunasIguais colunas={colunas} gap={VAO_DAS_COLUNAS}>
      {MOMENTOS.map((m, i) => {
        const ligado = envioLigado(dias, m.tipo);
        const estado = estadoDoMomento(geralLigado, ligado);
        const d = m.dias;
        // Os dias à vista: os da tela com o momento ligado; desligado, os que ele volta a ter.
        const diasAVista = d ? (ligado ? dias[d.chave] : lembrados[d.lembrado]) : 0;
        return (
          <View key={m.tipo} testID={`momento-${m.tipo}`} style={estilos.coluna}>
            <Linha {...linha(0, i)}>
              <View style={estilos.cabecalho}>
                <Texto variante="secao" nivel={3} style={estilos.nome}>{m.nome}</Texto>
                <Switch checked={ligado} onCheckedChange={() => aoAlternar(m.tipo)} disabled={desabilitado}
                  accessibilityLabel={m.nomeDoInterruptor} accessibilityHint={desabilitado ? motivo : undefined} />
              </View>
            </Linha>
            <Linha {...linha(1, i)}>
              {d ? (
                <CampoDeDias rotulo={d.rotulo} titulo={d.titulo} tipo={m.tipo === 'ANTES' ? 'ANTES' : 'DEPOIS'} maximo={d.maximo}
                  valor={diasAVista}
                  desabilitado={desabilitado || !ligado} motivo={desabilitado ? motivo : `Ligue "${m.nome}" para escolher os dias.`}
                  aoMudar={(n) => aoMudarDias(d.chave, n)} erro={erros[d.chave] ?? null} alturaMinima={colunas > 1 ? alturaDoDia : undefined} />
              ) : (
                <View style={estilos.campoDoDia} onLayout={(e) => setAlturaDoDia(e.nativeEvent.layout.height)}>
                  <EscolhaSuspensa<number> rotulo="Quando mandar" valor={0} opcoes={DIA_DO_VENCIMENTO} aoMudar={nada} desabilitado linhasDoValor={2}
                    motivo="O lembrete do dia sai sempre no dia do vencimento." />
                </View>
              )}
            </Linha>
            <View style={estilos.previa}>
              <Linha {...linha(2, i)}>
                <View style={estilos.linhaDaPrevia}>
                  <Texto variante="pequeno">{`Prévia do e-mail · ${quandoSai(m.tipo, diasAVista)}`}</Texto>
                  <Selo texto={estado} pilula />
                </View>
              </Linha>
              {/* A prévia que não sai fica no cinza do desabilitado (sem opacidade); o selo ao lado diz o estado em texto. */}
              <EmailDeExemplo tipo={m.tipo} remetente={remetente} testID={`previa-do-email-${m.tipo}`} esticar apagado={estado !== 'Ligado'} />
            </View>
          </View>
        );
      })}
    </ColunasIguais>
  );
}

/**
 * As linhas compartilhadas das colunas (o `subgrid` do CSS, que o StyleSheet não tem): cada coluna mede o conteúdo de cada
 * linha e todas reservam a altura da maior, com o conteúdo no topo. Mede o conteúdo por dentro da reserva, para a linha
 * voltar a encolher quando a coluna alarga. Uma coluna só (celular): sem reserva.
 */
function useLinhasIguais(ativo: boolean) {
  const [alturas, setAlturas] = useState<Record<string, number>>({});
  return (linha: number, coluna: number) => {
    const chave = `${linha}-${coluna}`;
    return {
      reserva: ativo ? Math.max(0, ...Object.entries(alturas).filter(([k]) => k.startsWith(`${linha}-`)).map(([, h]) => h)) : 0,
      aoMedir: (e: LayoutChangeEvent) => {
        const h = e.nativeEvent.layout.height;
        setAlturas((a) => (a[chave] === h ? a : { ...a, [chave]: h }));
      },
    };
  };
}

function Linha({ reserva, aoMedir, children }: { reserva: number; aoMedir: (e: LayoutChangeEvent) => void; children: ReactNode }) {
  return <View style={reserva ? { minHeight: reserva } : null}><View onLayout={aoMedir}>{children}</View></View>;
}

const estilos = StyleSheet.create({
  // A coluna enche a célula esticada da linha: a prévia cresce até a base e as três terminam juntas.
  coluna: { flexGrow: 1, gap: espaco(2) },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), minHeight: 44 },
  nome: { flexShrink: 1 },
  // O mesmo limite do `CampoDeDias`: o campo de leitura do "No dia" com o tamanho dos outros dois.
  campoDoDia: { maxWidth: 280 },
  previa: { flexGrow: 1, gap: espaco(1) },
  linhaDaPrevia: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: espaco(1) },
});
