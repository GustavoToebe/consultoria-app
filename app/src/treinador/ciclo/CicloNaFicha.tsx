import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { ErroApi } from '../../api/cliente';
import { cicloDoAluno, consultoria, listarPastas } from '../../api/rotas';
import type { DiaDeCicloApi } from '../../api/tipos';
import {
  configDoCiclo, contarSintomas, ehCicloNatural, faseNaData, fasesNoPeriodo, janelasPrevistas, momentoNaData, ROTULO_DA_COLICA,
  ROTULO_DA_FASE, ROTULO_DO_FLUXO, ROTULO_DO_SINTOMA, textoDaContagem, textoDaLeitura, textoDaPrevisao, textoDoMomentoInformado,
  type FaixaDoGrafico,
} from '../../dominio/cicloMenstrual';
import { ehCicloDesligado } from '../../dominio/cicloDesligado';
import { dataCurta, dataParaTela } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CalendarioDoCiclo, mesSeguinte, rotuloDoMes } from '../../ui/CalendarioDoCiclo';
import { Cartao } from '../../ui/Cartao';
import { FaixaDoCiclo, corDaFase } from '../../ui/FaixaDoCiclo';
import { Folha } from '../../ui/Folha';
import { LinhaDeDado } from '../../ui/ListaDeDados';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

export function useCicloDoTreinador(alunoId: string | null | undefined) {
  const { pode, cicloHabilitado } = useSessao();
  // Módulo desligado na plataforma: nada é consultado e tudo o que depende do ciclo some.
  const ver = cicloHabilitado && !!alunoId && pode('ALUNO_LER') && pode('ALUNO_SENSIVEL_LER');
  const carga = useCarregar(ver ? `ciclo-treinador:${alunoId}` : null, () => cicloDoAluno(alunoId!));
  // Chave desligada (inclusive depois de um 503 do módulo desligado): o que foi carregado antes não vale mais.
  // Nem o da aluna anterior, enquanto o desta não chega (o `useCarregar` mantém os dados da chave de antes).
  const resposta = ver && !carga.dadosDeOutraChave ? carga.dados : undefined;
  /** Só o que ela compartilha; o que o nível não libera não veio na resposta. */
  const dados = resposta?.situacao === 'COMPARTILHA' ? resposta : null;
  // Só a falha passageira (sem conexão ou servidor): permissão e módulo desligado continuam sumindo sem aviso.
  const falhou = ver && carga.erro instanceof ErroApi && (carga.erro.semConexao || carga.erro.status >= 500) && !ehCicloDesligado(carga.erro);
  return { dados, naoCompartilha: resposta?.situacao === 'NAO_COMPARTILHA', falhou, recarregar: carga.recarregar };
}

/**
 * Linha da ficha (último item do grupo Acompanhamento: pode não aparecer). Some com outro sexo, com o módulo desligado ou sem
 * permissão de dado sensível. "Não compartilha" vale igual para quem não usa e para quem escolheu Nada.
 */
export function LinhaDoCicloNaFicha({ alunoId, sexo }: { alunoId: string; sexo?: string | null }) {
  const ciclo = useCicloDoTreinador(sexo === 'FEMININO' ? alunoId : null);
  const [aberto, setAberto] = useState(false);
  if (ciclo.falhou && !ciclo.dados) {
    return (
      <LinhaDeDado rotulo="Ciclo menstrual" valor="Não foi possível carregar o ciclo"
        acoes={<Botao rotulo="Tentar de novo" tipo="secundario" tamanho="pequeno" aoTocar={ciclo.recarregar} />} />
    );
  }
  if (ciclo.naoCompartilha) return <LinhaDeDado rotulo="Ciclo menstrual" valor="A aluna não compartilha o ciclo" />;
  if (!ciclo.dados) return null;
  const { registros } = ciclo.dados;
  const config = configDoCiclo(ciclo.dados);
  const natural = ehCicloNatural(config.momentos, config.hoje);
  // Linha da `ListaDeDados` (24/11): a leitura de hoje como valor e "Ver ciclo" na coluna de ações.
  return (
    <LinhaDeDado rotulo="Ciclo menstrual" valor={natural ? textoDaLeitura(faseNaData(registros, config, config.hoje)) : textoDoMomentoInformado(ciclo.dados.momento)}
      nota={natural ? `${textoDoMomentoInformado(ciclo.dados.momento)}. ${textoDaPrevisao(registros, config, 'TREINADOR')}` : undefined}
      acoes={(
        <>
          <Botao rotulo="Ver ciclo" tipo="secundario" tamanho="pequeno" aoTocar={() => setAberto(true)} />
          {aberto ? <FolhaDoCiclo alunoId={alunoId} aoFechar={() => setAberto(false)} /> : null}
        </>
      )} />
  );
}

/** Folha só de leitura: calendário, histórico e, quando ela libera tudo, o dia tocado e os momentos. O treinador não grava. */
export function FolhaDoCiclo({ alunoId, aoFechar }: { alunoId: string; aoFechar: () => void }) {
  const hoje = useHojeEmBrasilia();
  const ciclo = useCicloDoTreinador(alunoId);
  const [mes, setMes] = useState(`${hoje.slice(0, 8)}01`);
  const [dia, setDia] = useState<string | null>(null);
  const dados = ciclo.dados;
  if (!dados) return null;
  const config = configDoCiclo(dados);
  const escolhido = dia ? dados.dias?.find((d) => d.data === dia) : undefined;
  return (
    <Folha visivel titulo="Ciclo menstrual" aoFechar={aoFechar}>
      <Texto variante="suave">Só leitura. Quem registra é a aluna.</Texto>
      <View style={estilos.mes}>
        <Botao rotulo="Mês anterior" tipo="secundario" aoTocar={() => setMes(mesSeguinte(mes, -1))} />
        <Texto>{rotuloDoMes(mes)}</Texto>
        <Botao rotulo="Próximo mês" tipo="secundario" aoTocar={() => setMes(mesSeguinte(mes, 1))} />
      </View>
      <CalendarioDoCiclo mes={mes} registros={dados.registros} dias={dados.dias} config={config} aoTocarDia={dados.dias ? setDia : undefined} />
      {dia && dados.dias ? <DiaLido data={dia} dia={escolhido ?? null} /> : null}
      <Texto variante="secao">Histórico</Texto>
      {dados.registros.length === 0 ? <Texto variante="suave">—</Texto> : dados.registros.map((r) => (
        <Texto key={r.inicio} numerico>{dataParaTela(r.inicio)} a {r.fim ? dataParaTela(r.fim) : 'em andamento'}</Texto>
      ))}
      {dados.momentos?.length ? (
        <>
          <Texto variante="secao">Momentos</Texto>
          {dados.momentos.map((m) => <Texto key={m.id}>{textoDoMomentoInformado(m)}, desde {dataParaTela(m.inicio)}</Texto>)}
        </>
      ) : null}
    </Folha>
  );
}

function DiaLido({ data, dia }: { data: string; dia: DiaDeCicloApi | null }) {
  const sintomas = (dia?.sintomas ?? []).map((s) => ROTULO_DO_SINTOMA[s] ?? s).join(', ');
  return (
    <View style={estilos.linha}>
      <Texto variante="rotulo">{dataParaTela(data)}</Texto>
      <Texto>Fluxo: {dia?.fluxo ? ROTULO_DO_FLUXO[dia.fluxo] ?? '—' : '—'}</Texto>
      <Texto>Cólica: {dia?.colica ? ROTULO_DA_COLICA[dia.colica] ?? '—' : '—'}</Texto>
      <Texto>Sintomas: {sintomas || '—'}</Texto>
      <Texto>Observação: {dia?.observacao?.trim() || '—'}</Texto>
    </View>
  );
}

/** Faixa na pasta e nos editores do plano do aluno. Não entra no modelo do Planejamento. */
export function CartaoCicloNoPeriodo({ alunoId, inicio, fim }: { alunoId: string; inicio: string | null; fim: string | null }) {
  const ciclo = useCicloDoTreinador(alunoId);
  const textos = useCarregar(ciclo.dados ? 'textos-fases' : null, () => consultoria());
  if (!inicio || !fim || !ciclo.dados) return null;
  const config = configDoCiclo(ciclo.dados);
  if (!ehCicloNatural(config.momentos, config.hoje)) {
    return <Cartao titulo="Ciclo no período da pasta" recolhivel><Texto>{textoDoMomentoInformado(ciclo.dados.momento)}</Texto></Cartao>;
  }
  const faixas = fasesNoPeriodo(ciclo.dados.registros, config, inicio, fim);
  const janelas = janelasPrevistas(ciclo.dados.registros, config);
  const ultima = janelas.at(-1);
  // Depois da última janela não há fase nem previsão: o trecho neutro da faixa precisa dizer o porquê.
  const semEstimativa = ultima && ultima.ate >= config.hoje && fim > ultima.ate ? ` Sem estimativa depois de ${dataCurta(ultima.ate)}.` : '';
  const texto = textoDaPrevisao(ciclo.dados.registros, config, 'TREINADOR');
  return (
    <Cartao titulo="Ciclo no período da pasta" recolhivel>
      <FaixaDoCiclo faixas={faixas} de={inicio} ate={fim} janelas={janelas} textos={textos.dados?.textosFasesCiclo}
        previsto={semEstimativa ? `${texto.replace(/\.$/, '')}.${semEstimativa}` : texto} />
    </Cartao>
  );
}

/** Faixas do gráfico de peso e o selo de cada data. Só com o acompanhamento ligado. */
/** Sem `alunoId` (o Histórico do próprio aluno) nada é consultado e não há fases. */
export function useCicloNoPeso(alunoId: string | undefined) {
  const { cores } = useTema();
  const ciclo = useCicloDoTreinador(alunoId);
  const dados = ciclo.dados;
  const config = dados ? configDoCiclo(dados) : null;
  const faixasDe = (de: string, ate: string): FaixaDoGrafico[] => {
    if (!dados || !config) return [];
    return fasesNoPeriodo(dados.registros, config, de, ate).map((f) => ({
      de: f.de, ate: f.ate, tom: corDaFase(cores, f.fase),
      rotulo: `${ROTULO_DA_FASE[f.fase]}${f.estimada ? ' (estimativa)' : ''}`,
    }));
  };
  const selo = (data: string) => {
    if (!dados || !config) return null;
    const leitura = faseNaData(dados.registros, config, data);
    if (leitura.diaDoCiclo == null) return null;
    if (!leitura.fase) return `dia ${leitura.diaDoCiclo}`;
    return `${ROTULO_DA_FASE[leitura.fase]} · dia ${leitura.diaDoCiclo}`;
  };
  return { ativo: dados !== null, faixasDe, selo };
}

/** Linha da atualização: fase (ou o momento) na data e, quando ela libera tudo, a contagem de sintomas no período da pasta. */
export function LinhaDoCicloNaAtualizacao({ alunoId, pastaId, data }: { alunoId: string; pastaId: string | null; data: string | null }) {
  const ciclo = useCicloDoTreinador(alunoId);
  const pastas = useCarregar(ciclo.dados?.dias && pastaId ? `pastas-ciclo:${alunoId}` : null, () => listarPastas(alunoId));
  if (!ciclo.dados || !data) return null;
  const config = configDoCiclo(ciclo.dados);
  const { dias } = ciclo.dados;
  const pasta = pastas.dados?.find((p) => p.id === pastaId);
  const contagem = dias && pasta?.inicio && pasta.fim ? textoDaContagem(contarSintomas(dias, pasta.inicio, pasta.fim)) : null;
  return (
    <View style={estilos.linha}>
      {ehCicloNatural(config.momentos, data) ? <Texto>Ciclo na data: {textoDaLeitura(faseNaData(ciclo.dados.registros, config, data))}</Texto>
        : <Texto>{textoDoMomentoInformado(momentoNaData(config.momentos, data))}</Texto>}
      {contagem ? <Texto>Sintomas no período da pasta: {contagem}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { gap: espaco(0.5) },
  mes: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexWrap: 'wrap' },
});

export function SeloDaFase({ texto }: { texto: string }) {
  return <Selo texto={texto} tipo="neutro" />;
}
