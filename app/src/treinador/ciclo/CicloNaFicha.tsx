import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { cicloDoAluno, consultoria, listarPastas } from '../../api/rotas';
import { ehCicloDesligado } from '../../dominio/cicloDesligado';
import { cicloNaAtualizacao, faixaDasSemanas, resumoDeHoje, sintomasNoPeriodo, sintomasRecentes } from '../../dominio/cicloDoTreinador';
import {
  configDoCiclo, ehCicloNatural, faseNaData, fasesNoPeriodo, momentoNaData, ROTULO_DA_FASE, textoDoMomentoInformado, type FaixaDoGrafico,
} from '../../dominio/cicloMenstrual';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { valeTentarDeNovo } from '../../ui/Estados';
import { FaixaDoCiclo, corDaFase } from '../../ui/FaixaDoCiclo';
import { LinhaDeDado } from '../../ui/ListaDeDados';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDoCiclo } from './FolhaDoCiclo';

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
  // Recusa (sem acesso) não é falha: some, como o módulo desligado, que já tira o `ver`.
  const falhou = ver && !!carga.erro && valeTentarDeNovo(carga.erro) && !ehCicloDesligado(carga.erro);
  return { dados, naoCompartilha: resposta?.situacao === 'NAO_COMPARTILHA', falhou, carregando: carga.carregando, recarregar: carga.recarregar };
}

/**
 * Linha da ficha (último item do grupo Acompanhamento: pode não aparecer). Some com outro sexo, com o módulo desligado ou sem
 * permissão de dado sensível. "Não compartilha" vale igual para quem não usa e para quem escolheu Nada.
 */
export function LinhaDoCicloNaFicha({ alunoId, sexo }: { alunoId: string; sexo?: string | null }) {
  const ciclo = useCicloDoTreinador(sexo === 'FEMININO' ? alunoId : null);
  const [aberto, setAberto] = useState(false);
  if (ciclo.naoCompartilha) return <LinhaDeDado rotulo="Ciclo menstrual" valor="A aluna não compartilha o ciclo" />;
  if (ciclo.falhou) {
    return <LinhaDeDado rotulo="Ciclo menstrual" valor="Não foi possível carregar"
      acoes={<Botao rotulo="Tentar de novo" rotuloAcessivel="Tentar de novo carregar o ciclo menstrual" tipo="secundario" tamanho="pequeno" aoTocar={ciclo.recarregar} />} />;
  }
  if (!ciclo.dados) return null;
  const config = configDoCiclo(ciclo.dados);
  const hoje = resumoDeHoje(ciclo.dados, config);
  const sintomas = sintomasRecentes(ciclo.dados.dias, config.hoje);
  const notas = sintomas ? [...hoje.notas, sintomas] : hoje.notas;
  // Linha da `ListaDeDados` (24/11): a leitura de hoje como valor e "Ver ciclo" na coluna de ações.
  return (
    <LinhaDeDado rotulo="Ciclo menstrual" valor={hoje.valor} numerico
      nota={notas.length ? <>{notas.map((n) => <Texto key={n} variante="pequeno" numerico>{n}</Texto>)}</> : undefined}
      acoes={(
        <>
          {/* A folha só abre com a resposta de agora: a aluna pode ter retirado o compartilhamento depois da leitura. */}
          <Botao rotulo="Ver ciclo" tipo="secundario" tamanho="pequeno" aoTocar={() => { ciclo.recarregar(); setAberto(true); }} />
          {aberto && !ciclo.carregando ? <FolhaDoCiclo dados={ciclo.dados} aoFechar={() => setAberto(false)} /> : null}
        </>
      )} />
  );
}

/** Faixa na pasta e nos editores do plano do aluno: só informa. Não entra no modelo do Planejamento. */
export function CartaoDasProximasSemanas({ alunoId }: { alunoId: string }) {
  const ciclo = useCicloDoTreinador(alunoId);
  const textos = useCarregar(ciclo.dados ? 'textos-fases' : null, () => consultoria());
  if (!ciclo.dados) return null;
  const config = configDoCiclo(ciclo.dados);
  if (!ehCicloNatural(config.momentos, config.hoje)) {
    return <Cartao titulo="Ciclo menstrual" resumo={textoDoMomentoInformado(momentoNaData(config.momentos, config.hoje))}>{null}</Cartao>;
  }
  const faixa = faixaDasSemanas(ciclo.dados, config);
  return (
    <Cartao titulo="Ciclo nas próximas semanas" aoLadoDoTitulo={faixa.trechos.length ? <Texto variante="pequeno">estimativa</Texto> : undefined} recolhivel>
      <FaixaDoCiclo faixa={faixa} textos={textos.dados ? textos.dados.textosFasesCiclo ?? null : undefined} />
    </Cartao>
  );
}

/**
 * Faixas do gráfico de peso e o selo de cada data. Sem nenhuma data de menstruação (fora do Ciclo natural, ela não libera) não há fase
 * nenhuma, e o interruptor não aparece. Sem `alunoId` (o Histórico do próprio aluno) nada é consultado.
 */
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
  return { ativo: !!dados?.registros.length, faixasDe, selo };
}

/** Na revisão da atualização: a fase (ou o momento) na data e, quando ela libera tudo, a contagem de sintomas no período da pasta. */
export function LinhaDoCicloNaAtualizacao({ alunoId, pastaId, data }: { alunoId: string; pastaId: string | null; data: string | null }) {
  const ciclo = useCicloDoTreinador(alunoId);
  const pastas = useCarregar(ciclo.dados?.dias && pastaId ? `pastas-ciclo:${alunoId}` : null, () => listarPastas(alunoId));
  if (!ciclo.dados || !data) return null;
  const naData = cicloNaAtualizacao(ciclo.dados, configDoCiclo(ciclo.dados), data);
  const sintomas = sintomasNoPeriodo(ciclo.dados, pastas.dados?.find((p) => p.id === pastaId));
  if (!naData && !sintomas) return null;
  return (
    <View testID="ciclo-na-atualizacao" style={estilos.linha}>
      <Texto variante="rotulo">Ciclo menstrual na data da atualização</Texto>
      {naData ? <Texto numerico>{naData}</Texto> : null}
      {sintomas ? <Texto variante="suave" numerico>Sintomas no período da pasta: {sintomas}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { gap: espaco(0.5) },
});

export function SeloDaFase({ texto }: { texto: string }) {
  return <Selo texto={texto} tipo="neutro" />;
}
