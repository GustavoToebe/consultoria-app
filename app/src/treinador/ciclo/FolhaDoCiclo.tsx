import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { CicloCompartilhado } from '../../api/tipos';
import { LARGURA_DA_GRADE, LARGURA_MINIMA_DO_LADO } from '../../dominio/arranjoDoInicioLargo';
import { duracoesDoCiclo, emDias, leituraDoDia, linhasDoDia, periodoDaMenstruacao, resumoDeHoje, sintomasRecentes } from '../../dominio/cicloDoTreinador';
import { configDoCiclo, type ConfigDoCiclo, janelasPrevistas, textoDoMomentoInformado } from '../../dominio/cicloMenstrual';
import { comMaiuscula } from '../../dominio/datasRelativas';
import { dataParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CalendarioDoCiclo, mesSeguinte, rotuloDoMes } from '../../ui/CalendarioDoCiclo';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';

/** À vista antes do "Mostrar todas": a API manda até 24 meses. */
const PRIMEIRAS = 6;
const MESES_DA_API = 24;
const DUAS_COLUNAS = LARGURA_MINIMA_DO_LADO + espaco(3) + LARGURA_DA_GRADE;

/**
 * "Ver ciclo", só leitura. Com "Só o momento e a fase", hoje, o calendário e as datas; com "Tudo", também as durações, o dia tocado e os
 * momentos. O que ela não liberou não veio na resposta e não aparece nem como vazio. No PC, resumo e dia à esquerda do calendário.
 */
export function FolhaDoCiclo({ dados, aoFechar }: { dados: CicloCompartilhado; aoFechar: () => void }) {
  // O dia vem do relógio do app: lido por `configDoCiclo` no desenho, o React Compiler o guardaria.
  const hoje = useHojeEmBrasilia();
  const config = { ...configDoCiclo(dados), hoje };
  const [mes, setMes] = useState(`${hoje.slice(0, 8)}01`);
  const [dia, setDia] = useState(hoje);
  const [largura, setLargura] = useState(0);
  const agora = resumoDeHoje(dados, config);
  const sintomas = sintomasRecentes(dados.dias, hoje);
  const ultimoMes = [hoje, janelasPrevistas(dados.registros, config).at(-1)?.ate ?? hoje].sort().at(-1)!;
  const primeiroMes = mesSeguinte(`${hoje.slice(0, 8)}01`, -MESES_DA_API);
  const lado = largura >= DUAS_COLUNAS;

  const resumo = (
    <Secao titulo="Hoje">
      <Texto variante="bloco" numerico>{agora.valor}</Texto>
      {agora.notas.map((n) => <Texto key={n} variante="suave" numerico>{n}</Texto>)}
      {sintomas ? <Texto variante="suave" numerico>{sintomas}</Texto> : null}
    </Secao>
  );
  const calendario = (
    <View style={estilos.calendario}>
      <View style={estilos.navegacao}>
        <IconeBotao Icone={ChevronLeft} rotulo="Mês anterior" desabilitado={mes <= primeiroMes} motivo="O app mostra os últimos 24 meses." aoTocar={() => setMes(mesSeguinte(mes, -1))} />
        <Texto variante="subtitulo" nivel={3} numerico accessibilityLiveRegion="polite" style={estilos.mes}>{comMaiuscula(rotuloDoMes(mes))}</Texto>
        <IconeBotao Icone={ChevronRight} rotulo="Próximo mês" desabilitado={mes.slice(0, 7) >= ultimoMes.slice(0, 7)} motivo="Sem estimativa depois deste mês." aoTocar={() => setMes(mesSeguinte(mes, 1))} />
      </View>
      <CalendarioDoCiclo mes={mes} registros={dados.registros} dias={dados.dias} config={config} escolhido={dados.dias ? dia : undefined} aoTocarDia={dados.dias ? setDia : undefined} />
    </View>
  );
  const datas = dados.registros.length ? <Menstruacoes registros={dados.registros} /> : null;
  const doDia = dados.dias ? <DiaLido dados={dados} config={config} data={dia} /> : null;
  const duracoes = dados.dias ? <Duracoes dados={dados} /> : null;
  const momentos = dados.momentos?.length ? (
    <Secao titulo="Momentos">
      {dados.momentos.map((m) => <Texto key={m.id} numerico>{`${textoDoMomentoInformado(m).replace('Momento informado: ', '')}, desde ${dataParaTela(m.inicio)}`}</Texto>)}
    </Secao>
  ) : null;
  return (
    <Folha visivel titulo="Ciclo menstrual" largura={LARGURA_FOLHA_LARGA} aoFechar={aoFechar}>
      <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={estilos.corpo}>
        <Texto variante="suave">Só leitura: quem registra é a aluna. Fase e previsão são estimativas, e nada aqui muda o treino ou a dieta.</Texto>
        {lado ? (
          <View style={estilos.colunas}>
            <View style={estilos.esquerda}>{resumo}{duracoes}{doDia}{dados.dias ? null : datas}</View>
            <View style={estilos.direita}>{calendario}{dados.dias ? datas : null}{momentos}</View>
          </View>
        ) : <>{resumo}{duracoes}{calendario}{doDia}{datas}{momentos}</>}
      </View>
    </Folha>
  );
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <View style={estilos.secao}><Texto variante="secao" nivel={3}>{titulo}</Texto>{children}</View>;
}

function Duracoes({ dados }: { dados: CicloCompartilhado }) {
  const { cores } = useTema();
  const duracoes = duracoesDoCiclo(dados, configDoCiclo(dados));
  if (!duracoes) return null;
  const { ciclo, menstruacao } = duracoes;
  const numeros = [
    { rotulo: 'Ciclo', valor: ciclo ? emDias(ciclo.media) : '—', nota: !ciclo ? 'sem ciclo completo' : ciclo.quantos === 1 ? 'um ciclo' : ciclo.menor === ciclo.maior ? `${ciclo.quantos} ciclos` : `de ${ciclo.menor} a ${ciclo.maior}, em ${ciclo.quantos} ciclos` },
    { rotulo: 'Menstruação', valor: menstruacao == null ? '—' : emDias(menstruacao), nota: menstruacao == null ? 'sem data de fim' : 'em média' },
  ];
  return (
    <Secao titulo="Duração">
      <View style={estilos.numeros}>
        {numeros.map((n) => (
          <View key={n.rotulo} style={[estilos.numero, { backgroundColor: cores.superficie2 }]}>
            <Texto variante="rotulo">{n.rotulo}</Texto>
            <Texto variante="bloco" numerico>{n.valor}</Texto>
            <Texto variante="pequeno" numerico>{n.nota}</Texto>
          </View>
        ))}
      </View>
    </Secao>
  );
}

function DiaLido({ dados, config, data }: { dados: CicloCompartilhado; config: ConfigDoCiclo; data: string }) {
  const leitura = leituraDoDia(dados, config, data);
  const linhas = linhasDoDia(dados.dias?.find((d) => d.data === data));
  return (
    <View testID="dia-do-ciclo" accessibilityLiveRegion="polite" style={estilos.secao}>
      <Texto variante="secao" nivel={3}>{data === config.hoje ? 'Registro de hoje' : `Registro de ${dataParaTela(data)}`}</Texto>
      {leitura && data !== config.hoje ? <Texto variante="suave" numerico>{leitura}</Texto> : null}
      {linhas.map((l) => (
        <View key={l.rotulo} style={estilos.par}>
          <Texto variante="rotulo" style={estilos.rotulo}>{l.rotulo}</Texto>
          <Texto style={estilos.valor}>{l.valor}</Texto>
        </View>
      ))}
      {linhas.length === 0 ? <Texto variante="suave">Nada registrado neste dia. Toque em outro no calendário.</Texto> : null}
    </View>
  );
}

function Menstruacoes({ registros }: { registros: CicloCompartilhado['registros'] }) {
  const [todas, setTodas] = useState(false);
  return (
    <Secao titulo="Menstruações">
      {(todas ? registros : registros.slice(0, PRIMEIRAS)).map((r) => {
        const { texto, duracao } = periodoDaMenstruacao(r);
        return <View key={r.inicio} style={estilos.menstruacao}><Texto numerico>{texto}</Texto><Texto variante="suave" numerico>{duracao}</Texto></View>;
      })}
      {!todas && registros.length > PRIMEIRAS ? <Botao rotulo={`Mostrar todas (${registros.length})`} tipo="fantasma" aoTocar={() => setTodas(true)} /> : null}
    </Secao>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  esquerda: { flex: 1, minWidth: 0, gap: espaco(3) },
  direita: { width: LARGURA_DA_GRADE, gap: espaco(3) },
  secao: { gap: espaco(0.75) },
  calendario: { gap: espaco(1), width: '100%', maxWidth: LARGURA_DA_GRADE, alignSelf: 'center' },
  navegacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mes: { flex: 1, textAlign: 'center' },
  numeros: { flexDirection: 'row', gap: espaco(1) },
  numero: { flex: 1, minWidth: 0, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: 2 },
  par: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1.5) },
  rotulo: { width: 88, flexShrink: 0 },
  valor: { flex: 1, minWidth: 0 },
  menstruacao: { flexDirection: 'row', justifyContent: 'space-between', gap: espaco(1.5), flexWrap: 'wrap' },
});
