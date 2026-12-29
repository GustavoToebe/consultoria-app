import { CalendarRange } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { gravarRegistroDeCiclo } from '../../api/rotas';
import type { DiaDeCicloApi } from '../../api/tipos';
import { LARGURA_DA_GRADE, LARGURA_MINIMA_DO_LADO } from '../../dominio/arranjoDoInicioLargo';
import {
  diasDeMenstruacaoRegistrada, diaTemMarca, diferencaEmDias, ehCicloNatural, faseNaData, janelasPrevistas, PREVISAO_DA_MENSTRUACAO, ROTULO_DA_FASE,
  type ConfigDoCiclo, type FaseDoCiclo, type RegistroDeCiclo,
} from '../../dominio/cicloMenstrual';
import { dataCurta, somarDias } from '../../dominio/formatos';
import { MOTIVO_DO_DIA_FUTURO, motivoParaNaoSalvarPeriodo, periodoSelecionado, tocarNoPeriodo } from '../../dominio/registroDoDiaDoCiclo';
import { novoUid } from '../../dominio/uid';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE, textoSobre } from '../../tema/tokens';
import { anunciar } from '../../ui/arrasteNaWeb';
import { Botao } from '../../ui/Botao';
import { mesSeguinte, rotuloDoMes } from '../../ui/CalendarioDoCiclo';
import { Cartao } from '../../ui/Cartao';
import { corDaFase } from '../../ui/FaixaDoCiclo';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { foraDoTab, MesEmGrade } from '../../ui/MesEmGrade';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

interface Dia {
  data: string;
  futuro: boolean;
  registrada: boolean;
  previsto: boolean;
  fase: FaseDoCiclo | null;
  marca: boolean;
}

/** Semanas de segunda a domingo do mês de `mes` (AAAA-MM-01). */
function semanasDoMes(mes: string): (string | null)[][] {
  const vazias = (new Date(`${mes}T00:00:00Z`).getUTCDay() + 6) % 7;
  const quantos = diferencaEmDias(mes, mesSeguinte(mes, 1));
  const casas = Array.from({ length: Math.ceil((vazias + quantos) / 7) * 7 }, (_, i) => (i < vazias || i >= vazias + quantos ? null : somarDias(mes, i - vazias)));
  return Array.from({ length: casas.length / 7 }, (_, i) => casas.slice(i * 7, i * 7 + 7));
}

const rotuloDoDia = (d: Dia, hoje: string) => [
  `${Number(d.data.slice(8))} de ${rotuloDoMes(d.data)}`, d.data === hoje ? 'hoje' : null, d.registrada ? 'menstruação' : null,
  d.previsto ? PREVISAO_DA_MENSTRUACAO.toLowerCase() : null, d.fase && !d.registrada ? `${ROTULO_DA_FASE[d.fase]}, estimativa` : null,
  d.marca ? 'com registro' : null, d.futuro ? MOTIVO_DO_DIA_FUTURO : null,
].filter(Boolean).join(', ');

/**
 * O mês da aluna: menstruação cheia, previsão tracejada, a fase numa linha embaixo do dia e um ponto no dia com registro. Tocar num dia
 * troca o registro ao lado. "Marcar período" grava uma menstruação já terminada: por toque (primeiro e último dia) ou arrastando.
 */
export function CalendarioDaAluna({ registros, dias, config, dia, aoEscolherDia, aoSalvarPeriodo }: {
  registros: readonly RegistroDeCiclo[];
  dias: readonly DiaDeCicloApi[];
  config: ConfigDoCiclo;
  /** O dia aberto no registro. */
  dia: string;
  /** `tocou`: escolheu; sem ele, só passou pelo dia com as setas do teclado. */
  aoEscolherDia: (data: string, tocou?: boolean) => void;
  /** Devolve se salvou; a mensagem de erro é de quem chama. */
  aoSalvarPeriodo: (pedido: Promise<unknown>) => Promise<boolean>;
}) {
  const { cores } = useTema();
  const { hoje } = config;
  const [mes, setMes] = useState(`${dia.slice(0, 8)}01`);
  // Nulo = fora do modo. O id nasce com a marcação: tentar de novo não cria outro período.
  const [periodo, setPeriodo] = useState<{ id: string; dias: { primeiro: string; ultimo: string | null } | null } | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  // O dia mudou lá fora ("Voltar para hoje", virada do dia): o mês e as setas acompanham. Sem `key`, que perderia o foco e o período.
  const [diaVisto, setDiaVisto] = useState(dia);
  if (dia !== diaVisto) {
    setDiaVisto(dia);
    setMes(`${dia.slice(0, 8)}01`);
    setCursor(dia);
  }
  const [salvando, setSalvando] = useState(false);
  const [largura, setLargura] = useState(0);

  const registrados = diasDeMenstruacaoRegistrada(registros, hoje);
  const janelas = janelasPrevistas(registros, config);
  const porData = new Map(dias.map((d) => [d.data, d]));
  const ler = (data: string): Dia => {
    const registrada = registrados.has(data);
    return {
      data, registrada, futuro: data > hoje, fase: faseNaData(registros, config, data).fase, marca: diaTemMarca(porData.get(data)),
      previsto: !registrada && janelas.some((j) => data >= j.de && data <= j.ate),
    };
  };
  const semanas = semanasDoMes(mes).map((s) => s.map((d) => (d ? ler(d) : null)));
  const vistos = semanas.flat().filter((d): d is Dia => d !== null);
  const fases = (['FOLICULAR', 'OVULATORIA', 'LUTEA'] as const).filter((f) => vistos.some((d) => d.fase === f && !d.previsto));
  const escolhidos = periodo?.dias ? periodoSelecionado(periodo.dias.primeiro, periodo.dias.ultimo ?? periodo.dias.primeiro) : null;
  const completo = escolhidos && periodo?.dias?.ultimo ? escolhidos : null;
  const motivo = completo ? motivoParaNaoSalvarPeriodo(completo, registros, config) : null;
  const lado = largura >= LARGURA_DA_GRADE + espaco(3) + LARGURA_MINIMA_DO_LADO;

  const tocar = (data: string) => {
    setCursor(data);
    if (periodo) setPeriodo({ ...periodo, dias: tocarNoPeriodo(periodo.dias, data) });
    else aoEscolherDia(data, true);
  };
  // As setas do teclado passam da borda do mês, sem passar de hoje.
  const andar = (salto: number) => {
    const alvo = somarDias(cursor ?? dia, salto);
    if (alvo > hoje) return;
    setCursor(alvo);
    setMes(`${alvo.slice(0, 8)}01`);
    anunciar(rotuloDoDia(ler(alvo), hoje));
    if (!periodo) aoEscolherDia(alvo);
  };
  const salvar = () => {
    if (!periodo || !completo || motivo) return;
    setSalvando(true);
    void aoSalvarPeriodo(gravarRegistroDeCiclo(periodo.id, completo.inicio, completo.fim)).then((ok) => { setSalvando(false); if (ok) setPeriodo(null); });
  };

  const desenhar = (d: Dia) => {
    const marcado = periodo ? !!escolhidos && d.data >= escolhidos.inicio && d.data <= escolhidos.fim : d.data === dia;
    const cheio = d.registrada ? cores.fase1 : undefined;
    const linha = d.fase && !d.registrada && !d.previsto ? corDaFase(cores, d.fase) : 'transparent';
    return (
      <Pressable {...foraDoTab(marcado)} accessibilityRole="button" accessibilityLabel={rotuloDoDia(d, hoje)}
        accessibilityState={{ selected: marcado, disabled: d.futuro }} {...({ 'aria-pressed': marcado } as object)} disabled={d.futuro} onPress={() => tocar(d.data)} style={estilos.celula}>
        {(estado) => (
          <>
            <View style={[estilos.fundo, marcado ? { backgroundColor: cores.sobre, borderColor: cores.bordaCampo } : sobre(estado) && !d.futuro ? { backgroundColor: cores.sobre } : null,
              periodo && cursor === d.data ? { borderColor: cores.anelFoco } : null]} />
            <View style={[estilos.circulo, cheio ? { backgroundColor: cheio } : null, d.previsto ? { borderColor: cores.fase1, borderStyle: 'dashed' } : null,
              d.data === hoje ? { borderColor: cores.texto, borderStyle: 'solid', borderWidth: 2 } : null]}>
              <Texto numerico style={[estilos.numero, { color: cheio ? textoSobre(cheio) : d.futuro ? cores.textoSuave : cores.texto }]}>{Number(d.data.slice(8))}</Texto>
            </View>
            {d.marca ? <View style={[estilos.ponto, { backgroundColor: cores.texto }]} /> : null}
            <View style={[estilos.linhaDaFase, { backgroundColor: linha }]} />
          </>
        )}
      </Pressable>
    );
  };

  return (
    <Cartao titulo="Calendário">
      <View style={lado ? estilos.lado : estilos.corpo} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
        <View style={[estilos.calendario, lado ? { width: LARGURA_DA_GRADE } : null]}>
          <MesEmGrade titulo={rotuloDoMes(mes).replace(' de ', ' ')} rotulo={`Calendário do ciclo: ${rotuloDoMes(mes)}`} semanas={semanas} desenharDia={desenhar}
            aoAnterior={() => setMes(mesSeguinte(mes, -1))} aoProximo={() => setMes(mesSeguinte(mes, 1))} aoAndar={andar} aoEscolher={() => { if (cursor) tocar(cursor); }}
            aoArrastar={(primeiro, ultimo) => setPeriodo((p) => ({ id: p?.id ?? novoUid(), dias: { primeiro, ultimo } }))} />
        </View>
        <View style={[estilos.apoio, lado ? estilos.aoLado : null]}>
          <View style={estilos.legenda}>
            <ItemDaLegenda texto="Menstruação" amostra={<View style={[estilos.bolinha, { backgroundColor: cores.fase1, borderColor: cores.fase1 }]} />} />
            {ehCicloNatural(config.momentos, hoje) ? <ItemDaLegenda texto="Previsão" amostra={<View style={[estilos.bolinha, { borderColor: cores.fase1, borderStyle: 'dashed' }]} />} /> : null}
            {fases.map((f) => <ItemDaLegenda key={f} texto={ROTULO_DA_FASE[f]} amostra={<View style={[estilos.traco, { backgroundColor: corDaFase(cores, f) }]} />} />)}
            <ItemDaLegenda texto="Com registro" amostra={<View style={[estilos.pontoDaLegenda, { backgroundColor: cores.texto }]} />} />
          </View>
          {periodo ? (
            <View style={estilos.marcando}>
              <Texto accessibilityLiveRegion="polite" numerico>
                {completo ? `${dataCurta(completo.inicio)} a ${dataCurta(completo.fim)} · ${duracao(completo)}`
                  : periodo.dias ? `Começou em ${dataCurta(periodo.dias.primeiro)}. Toque no último dia.` : 'Toque no primeiro dia da menstruação.'}
              </Texto>
              <LinhaDeAcoes>
                <Botao rotulo="Cancelar" tipo="secundario" aoTocar={() => setPeriodo(null)} />
                <Botao rotulo="Salvar período" desabilitado={!completo || !!motivo} motivo={motivo ?? undefined} carregando={salvando} aoTocar={salvar} />
              </LinhaDeAcoes>
            </View>
          ) : (
            <View style={estilos.marcar}>
              <Botao rotulo="Marcar período" Icone={CalendarRange} tipo="secundario" aoTocar={() => setPeriodo({ id: novoUid(), dias: null })} />
              <Texto variante="pequeno">ou segure um dia e arraste</Texto>
            </View>
          )}
        </View>
      </View>
    </Cartao>
  );
}

const duracao = (p: { inicio: string; fim: string }) => {
  const n = diferencaEmDias(p.inicio, p.fim) + 1;
  return n === 1 ? '1 dia' : `${n} dias`;
};

function ItemDaLegenda({ texto, amostra }: { texto: string; amostra: ReactNode }) {
  return <View style={estilos.item}><View aria-hidden>{amostra}</View><Texto variante="pequeno">{texto}</Texto></View>;
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  lado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  calendario: { gap: espaco(1), maxWidth: LARGURA_DA_GRADE, width: '100%', alignSelf: 'center' },
  apoio: { gap: espaco(2) },
  aoLado: { flex: 1, minWidth: 0, paddingTop: espaco(1) },
  celula: { flex: 1, minWidth: 0, height: ALVO_TOQUE, alignItems: 'center', paddingTop: 3 },
  // A seleção fica por trás, recuada: a linha da fase passa inteira de um dia ao outro.
  fundo: { position: 'absolute', top: 0, bottom: 6, left: 1, right: 1, borderRadius: RAIO_CONTROLE, borderWidth: 1, borderColor: 'transparent' },
  circulo: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  numero: { fontSize: 14, lineHeight: 18 },
  ponto: { position: 'absolute', top: 2, left: '50%', marginLeft: 13, width: 6, height: 6, borderRadius: 3 },
  linhaDaFase: { position: 'absolute', left: 0, right: 0, bottom: 1, height: 3 },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(0.5) },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  bolinha: { width: 14, height: 14, borderRadius: 7, borderWidth: 1 },
  traco: { width: 16, height: 3, borderRadius: 2 },
  pontoDaLegenda: { width: 6, height: 6, borderRadius: 3 },
  marcar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1.5), rowGap: espaco(0.5) },
  marcando: { gap: espaco(1) },
});
