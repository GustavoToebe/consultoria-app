import { Check, Contrast } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LARGURA_DA_GRADE, LARGURA_MINIMA_DO_LADO } from '../dominio/arranjoDoInicioLargo';
import { somarDias } from '../dominio/formatos';
import {
  detalheDoDia, montarMes, outroMes, resumoDoMes, rotuloDoDia, tituloDoMes, type DiaDoMes, type DiasPrevistos, type TreinoDoDia,
} from '../dominio/mapaDeTreinos';
import { useTema } from '../tema/TemaProvider';
import { espaco, type Cores } from '../tema/tokens';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { LinkTexto } from '../ui/LinkTexto';
import { DiaDaGrade, MesEmGrade } from '../ui/MesEmGrade';
import { Texto } from '../ui/Texto';
import { coresDoMapa } from './coresDoMapa';
import { useMapaDeTreinos } from './useMapaDeTreinos';

const VAO = espaco(3);
const DICA = 'Toque num dia para ver o treino e o resultado.';

/**
 * Dias de treino do aluno (plano `calendario-do-mes-18-12`; trocou o mapa anual, que confundia): o calendário de um mês,
 * segunda a domingo como o "Sua semana", com "‹ Dezembro 2026 ›" para andar entre os meses (também deslizando), do primeiro
 * mês com treino até o de hoje. Cada dia diz o estado pelo desenho e pelo sinal, não só pela cor (`coresDoMapa`): "Fiz tudo"
 * = fundo verde com ✓; "Fiz em parte" = contorno verde com ◐; sem treino = só o número; hoje = anel; futuro = número
 * suave e sem toque; dia previsto no plano (dia fixo) = ponto embaixo do número. Tocar num dia (ou andar pelas setas com a
 * grade em foco, na web) mostra o treino abaixo, com "Ver no Histórico". A grade não passa de `LARGURA_DA_GRADE`; com o
 * cartão largo, legenda e dia tocado vão para a coluna ao lado. Sem props: usa o hook por dentro e some com o retorno
 * desligado (também no topo do perfil do aluno na Comunidade).
 */
export function MapaDeTreinos() {
  const dados = useMapaDeTreinos();
  if (!dados.visivel) return null;
  if (dados.carregando) return <Esqueleto texto="Carregando seus dias de treino" cartoes={1} />;
  return <CalendarioDoMes {...dados} />;
}

function CalendarioDoMes({ porDia, limites, previstos, semanasSeguidas, hoje }: {
  porDia: ReadonlyMap<string, TreinoDoDia[]>; limites: { primeiro: string; ultimo: string }; previstos: DiasPrevistos | null;
  semanasSeguidas: number; hoje: string;
}) {
  const { cores } = useTema();
  const [mes, setMes] = useState(limites.ultimo);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [largura, setLargura] = useState(0);

  const calendario = montarMes(mes, porDia, hoje, previstos);
  const dias = calendario.semanas.flat().filter((d): d is DiaDoMes => !!d);
  const selecionado = dias.find((d) => d.data === escolhida && !d.futuro) ?? null;
  const anterior = outroMes(mes, -1, limites);
  const proximo = outroMes(mes, 1, limites);
  const titulo = tituloDoMes(mes);
  const lado = largura >= LARGURA_DA_GRADE + VAO + LARGURA_MINIMA_DO_LADO;
  const vazio = porDia.size === 0;

  const irPara = (alvo: string | null) => { if (alvo) { setMes(alvo); setEscolhida(null); } };

  // As setas do teclado passam da borda do mês, sem sair dos limites nem passar de hoje.
  const andar = (salto: number) => {
    const alvo = somarDias(selecionado?.data ?? (mes === hoje.slice(0, 7) ? hoje : `${mes}-01`), salto);
    if (alvo > hoje || alvo.slice(0, 7) < limites.primeiro) return;
    setMes(alvo.slice(0, 7));
    setEscolhida(alvo);
  };

  const detalhe = selecionado ? detalheDoDia(selecionado) : null;

  return (
    <Cartao titulo="Dias de treino">
      <View style={[estilos.corpo, lado ? estilos.lado : null]} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
        <View style={[estilos.calendario, lado ? { width: LARGURA_DA_GRADE } : null]}>
          <MesEmGrade titulo={titulo} rotulo={`Calendário de treinos: ${titulo}`} semanas={calendario.semanas}
            aoAnterior={anterior ? () => irPara(anterior) : undefined} aoProximo={proximo ? () => irPara(proximo) : undefined}
            motivoAnterior={vazio ? 'Ainda não há treino em outro mês.' : 'Sem treinos antes deste mês.'} motivoProximo="Este é o mês atual."
            aoAndar={andar} aoFocar={() => { if (!selecionado) setEscolhida(dias.filter((d) => !d.futuro).at(-1)?.data ?? null); }}
            desenharDia={(d) => <Dia dia={d} cores={cores} selecionado={d.data === selecionado?.data} aoTocar={() => setEscolhida(d.data)} />}>
            <Texto numerico cor="suave">{resumoDoMes(calendario, mes === limites.ultimo ? semanasSeguidas : null)}</Texto>
          </MesEmGrade>
        </View>
        <View style={[estilos.apoio, lado ? estilos.apoioAoLado : null]}>
          <Legenda cores={cores} />
          <View style={estilos.detalhe} accessibilityLiveRegion="polite">
            {detalhe ? (
              <>
                <Texto numerico>{detalhe.titulo}</Texto>
                {detalhe.linhas.map((linha, i) => <Texto key={i} numerico>{linha}</Texto>)}
                {selecionado?.treinos.length ? <LinkTexto href="/aluno/historico" texto="Ver no Histórico" /> : null}
              </>
            ) : (
              <Texto cor="suave">{vazio ? 'Seus treinos concluídos aparecem marcados aqui.' : DICA}</Texto>
            )}
          </View>
        </View>
      </View>
    </Cartao>
  );
}

function Dia({ dia, selecionado, cores, aoTocar }: { dia: DiaDoMes; selecionado: boolean; cores: Cores; aoTocar: () => void }) {
  const { tudo, sobreTudo } = coresDoMapa(cores);
  const cheio = dia.estado === 'TUDO';
  const parte = dia.estado === 'PARTE';
  return (
    <DiaDaGrade dia={dia.dia} rotulo={rotuloDoDia(dia)} hoje={dia.hoje} selecionado={selecionado}
      corDoNumero={dia.futuro ? cores.textoSuave : cheio ? sobreTudo : cores.texto} fundo={cheio ? tudo : undefined} contorno={parte ? tudo : undefined}
      sinal={cheio ? <Check size={10} strokeWidth={3} color={sobreTudo} />
        : parte ? <Contrast size={10} strokeWidth={2.5} color={tudo} />
        : dia.previsto ? <View style={[estilos.ponto, { backgroundColor: cores.textoSuave }]} /> : undefined}
      // Dia que ainda não chegou: só o número (e o ponto do previsto), sem toque.
      aoTocar={dia.futuro ? undefined : aoTocar} />
  );
}

function Legenda({ cores }: { cores: Cores }) {
  const { tudo, sobreTudo } = coresDoMapa(cores);
  return (
    <View style={estilos.legenda}>
      <View style={estilos.itemDaLegenda}>
        <View aria-hidden style={[estilos.amostra, { backgroundColor: tudo, borderColor: tudo }]}><Check size={10} strokeWidth={3} color={sobreTudo} /></View>
        <Texto variante="pequeno">Fiz tudo</Texto>
      </View>
      <View style={estilos.itemDaLegenda}>
        <View aria-hidden style={[estilos.amostra, { borderColor: tudo }]}><Contrast size={10} strokeWidth={2.5} color={tudo} /></View>
        <Texto variante="pequeno">Em parte</Texto>
      </View>
      <View style={estilos.itemDaLegenda}>
        <View aria-hidden style={estilos.amostra}><Texto variante="pequeno" numerico style={estilos.numeroDaAmostra}>7</Texto></View>
        <Texto variante="pequeno">Sem treino</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: VAO },
  lado: { flexDirection: 'row', alignItems: 'flex-start' },
  calendario: { gap: espaco(1), maxWidth: LARGURA_DA_GRADE, width: '100%' },
  ponto: { width: 4, height: 4, borderRadius: 2, marginTop: 3, marginBottom: 3 },
  apoio: { gap: espaco(1.5) },
  apoioAoLado: { flex: 1, minWidth: 0, paddingTop: espaco(1) },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(0.5) },
  itemDaLegenda: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  amostra: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  numeroDaAmostra: { fontSize: 12, lineHeight: 14 },
  detalhe: { gap: espaco(0.5), minHeight: 42 },
});
