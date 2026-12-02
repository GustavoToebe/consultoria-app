import { CalendarDays, Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Sessao } from '../api/tipos';
import { dataCurta } from '../dominio/formatos';
import { nomeComDia, podeRegistrarEm } from '../dominio/semana';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { Texto } from '../ui/Texto';

const POR_LINHA = 3;

/**
 * Grade com as datas da divisão no período (até 6), 3 por linha e todos os botões do mesmo tamanho (hotfix 02/12, também
 * em 360 px), na tela do dia: é por aqui que o aluno registra um treino de outro dia (até 60 dias para trás ou para frente).
 * Hoje com borda forte e "Hoje" escrito embaixo da data (a cor da marca fica só no cartão Hoje), dia com série registrada
 * com ✓, dia fora da janela apagado, a data aberta marcada. Sem seta: o botão inteiro já é o toque.
 */
export function DatasDaDivisao({
  sessao,
  datas,
  hoje,
  atual,
  treinouEm,
  aoAbrir,
}: {
  sessao: Sessao;
  datas: string[];
  hoje: string;
  /** A data que a tela está mostrando. */
  atual: string;
  treinouEm: (data: string) => boolean;
  aoAbrir: (data: string) => void;
}) {
  const titulo = nomeComDia(sessao);
  // Linhas montadas aqui (e não `flexWrap` com largura medida): a grade já nasce em 3 colunas, sem pular no primeiro quadro.
  const linhas = Array.from({ length: Math.ceil(datas.length / POR_LINHA) }, (_, i) => datas.slice(i * POR_LINHA, (i + 1) * POR_LINHA));
  return (
    <View style={estilos.grade}>
      {linhas.map((linha) => (
        <View key={linha[0]} style={estilos.linha}>
          {linha.map((d) => (
            // A célula sem borda nem respiro reparte a linha em partes iguais; a borda de 2 do "Hoje" não alarga o botão dele.
            <View key={d} style={estilos.celula}>
              <ChipData
                data={dataCurta(d)}
                descricao={`${titulo}, ${dataCurta(d)}`}
                hoje={d === hoje}
                atual={d === atual}
                feito={treinouEm(d)}
                ativo={podeRegistrarEm(d, hoje)}
                aoTocar={() => aoAbrir(d)}
              />
            </View>
          ))}
          {/* A última linha incompleta guarda o lugar das que faltam: as células ficam da largura das de cima. */}
          {Array.from({ length: POR_LINHA - linha.length }, (_, i) => <View key={`vazio-${i}`} style={estilos.celula} />)}
        </View>
      ))}
    </View>
  );
}

function ChipData({
  data,
  descricao,
  hoje,
  atual,
  feito,
  ativo,
  aoTocar,
}: {
  data: string;
  descricao: string;
  hoje: boolean;
  atual: boolean;
  feito: boolean;
  ativo: boolean;
  aoTocar: () => void;
}) {
  const { cores } = useTema();
  const fundo = cores.superficie2;
  const Icone = feito ? Check : CalendarDays;
  const corIcone = feito ? cores.texto : cores.textoSuave;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${descricao}${hoje ? ', hoje' : ''}${feito ? ', com registro' : ''}${atual ? ', aberta agora' : ''}${ativo ? '' : ', fora do período aceito'}`}
      accessibilityState={{ disabled: !ativo || atual, selected: atual }}
      disabled={!ativo || atual}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.chip,
        {
          backgroundColor: fundo,
          borderColor: hoje || atual ? cores.texto : cores.divisor,
          borderWidth: hoje || atual ? 2 : 1,
          opacity: !ativo ? 0.45 : pressed ? 0.75 : 1,
        },
      ]}>
      <View style={estilos.data}>
        <Icone size={16} color={corIcone} strokeWidth={2.5} />
        <Texto numerico style={[estilos.chipTexto, { color: cores.texto }]}>{data}</Texto>
      </View>
      {hoje ? <Texto variante="pequeno" style={[estilos.hoje, { color: cores.texto }]}>Hoje</Texto> : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  grade: { gap: espaco(1) },
  linha: { flexDirection: 'row', gap: espaco(1) },
  celula: { flexBasis: 0, flexGrow: 1, minWidth: 0 },
  // Altura fixa para caber "Hoje" embaixo da data sem que o botão de hoje fique maior que os outros.
  chip: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: ALVO_TOQUE + espaco(1.5),
    paddingHorizontal: espaco(1),
    borderRadius: RAIO,
    borderWidth: 1,
  },
  data: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  chipTexto: { fontFamily: fontes.semi, fontSize: 15 },
  hoje: { fontFamily: fontes.semi, lineHeight: 16 },
});
