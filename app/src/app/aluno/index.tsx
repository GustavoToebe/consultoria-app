import { router } from 'expo-router';
import { Fragment, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BotaoDoCardio } from '../../aluno/cardio/BotaoDoCardio';
import { FaixaCardioEmAndamento } from '../../aluno/cardio/FaixaCardioEmAndamento';
import { CabecalhoDoInicio } from '../../aluno/CabecalhoDoInicio';
import { CartaoCompromissos } from '../../aluno/CartaoCompromissos';
import { CartaoAguaDoDia } from '../../aluno/CartaoAguaDoDia';
import { CartaoDietaDoInicio } from '../../aluno/CartaoDietaDoInicio';
import { CartaoHoje } from '../../aluno/CartaoHoje';
import { DescartarTreinoEmAndamento } from '../../aluno/DescartarTreinoEmAndamento';
import { FaixaTreinoEmAndamento, useTreinoEmAndamento } from '../../aluno/FaixaTreinoEmAndamento';
import { MapaDeTreinos } from '../../aluno/MapaDeTreinos';
import { CartaoDaMobilidade } from '../../aluno/mobilidade/CartaoDaMobilidade';
import { CartaoDaPatente } from '../../aluno/conquistas/CartaoDaPatente';
import { ComemoracaoDaPatente, ComemoracaoDoFimDeTemporada } from '../../aluno/conquistas/patente/ComemoracaoDaPatente';
import { useComemoracaoDaPatente } from '../../aluno/conquistas/patente/useComemoracaoDaPatente';
import { ParaFazer } from '../../aluno/ParaFazer';
import { ProgressoSemana } from '../../aluno/ProgressoSemana';
import { AvisoDoRanking } from '../../aluno/inicio/AvisoDoRanking';
import { AvisosDoInicio } from '../../aluno/inicio/AvisosDoInicio';
import { CartaoDietaDeHoje } from '../../aluno/inicio/CartaoDietaDeHoje';
import { useProximaRefeicao } from '../../aluno/inicio/useProximaRefeicao';
import { CartaoVitrineLarga } from '../../aluno/inicio/CartaoVitrineLarga';
import { LembreteDaDietaNoInicio } from '../../aluno/inicio/LembreteDaDietaNoInicio';
import { CartaoSatisfacao } from '../../aluno/satisfacao/CartaoSatisfacao';
import { CartaoVitrineDoInicio } from '../../aluno/vitrine/CartaoVitrineDoInicio';
import { useVitrineDoAluno } from '../../aluno/vitrine/useVitrineDoAluno';
import { SecaoDoInicio } from '../../aluno/SecaoDoInicio';
import { useDiaDeHojeEmBrasilia, useHojeEmBrasilia, useHojeIso, useRelogio } from '../../aluno/useDiaDeHoje';
import { useDietaDoAluno } from '../../aluno/useDietaDoAluno';
import { caminhoDaConclusao, caminhoDaSessao, useSessaoDoDia } from '../../aluno/useSessaoDoDia';
import { useComecarTreino } from '../../aluno/barra/useComecarTreino';
import { normalizarTreino } from '../../dominio/editorTreino';
import { daSemana, quantasSemanas, semanaSugerida } from '../../dominio/semanasDoTreino';
import { textoDoHojeConcluido } from '../../dominio/conclusaoNaTela';
import { primeiroPorFazer } from '../../dominio/semana';
import { diaDaSemana } from '../../dominio/formatos';
import { useContinuarTreino } from '../../aluno/barra/TreinoEmAndamento';
import { dietaNoInicio, estadoDoHoje, proximoTreino, TEXTO_PLANO_NOVO_RECUSADO } from '../../dominio/inicioDoAluno';
import { useAluno } from '../../offline/AlunoProvider';
import { CartaoInstalarPwa } from '../../pwa/CartaoInstalarPwa';
import { useSessao } from '../../sessao/SessaoProvider';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { TelaDoAluno } from '../../aluno/TelaDoAluno';
import { duasColunasCom } from '../../dominio/grade';
import { linhasDoInicio, MINIMO_DA_COLUNA_DO_INICIO, type PecaDoInicio } from '../../dominio/arranjoDoInicio';
import {
  COLUNAS_DO_INICIO_LARGO, LARGURA_DO_MAPA_CHEIO, mapaAoLadoDaVitrine, PECAS_DAS_COLUNAS, PECAS_DE_DUAS, REGRAS_DAS_COLUNAS,
  type ArranjoDoInicioLargo, type BlocoDoInicioLargo,
} from '../../dominio/arranjoDoInicioLargo';
import { VAO_DA_PRINCIPAL } from '../../dominio/arranjoPrincipalComApoio';
import { horaEmBrasilia } from '../../dominio/agendaPresencial';
import { dietaDeHoje } from '../../dominio/resumoDoInicio';
import { proximaAtualizacao } from '../../dominio/proximaAtualizacao';
import { ColunasMedidas } from '../../aluno/inicio/ColunasMedidas';
import { useArranjoDoInicio } from '../../aluno/inicio/useArranjoDoInicio';
import { espaco } from '../../tema/tokens';
import { Alerta } from '../../ui/Estados';
import { PrincipalComApoio } from '../../ui/PrincipalComApoio';

/**
 * Início do aluno: o resumo do dia. Marca (só no celular; com o menu lateral ela fica no menu) e "Olá", a faixa "Treino em andamento" (só com o retorno ligado e só quando o
 * treino começado não é o do Hoje) e, em qualquer largura, o cartão Hoje primeiro (o único primário); depois a mobilidade de hoje (só com o que marcar), a dieta compacta
 * com a água, a água do dia (só com meta na dieta), as pendências, os próximos compromissos presenciais (só leitura), a
 * semana, o nível e os dias de treino (calendário do mês; os dois só com o retorno ligado). Arranjo por largura em `dominio/arranjoDoInicio`. A lista de divisões e o
 * PDF ficam na aba Treino. Sempre o plano em uso. Em 390 o botão do treino de hoje precisa aparecer na primeira tela.
 */
export default function InicioAluno() {
  const hoje = useHojeIso();
  const { pacote, carregando, erroPacote, pacoteRecusado, tentarDeNovo, sessaoConcluidaDe, atualizacao, online, pendentes, mobilidade } = useAluno();
  const { usuario, retornoHabilitado } = useSessao();
  const dieta = useDietaDoAluno({ aoVoltar: true });
  const vitrine = useVitrineDoAluno().dados;
  const hojeDeBrasilia = useHojeEmBrasilia();
  // Aviso da atualização, lida da cópia do aparelho.
  const proxima = proximaAtualizacao(atualizacao, hojeDeBrasilia);
  const treino = pacote?.pacote.treino ?? null;
  const completo = treino ? normalizarTreino(treino.conteudo) : null;
  // Treino por semanas: o Início mostra a semana sugerida pela data do início do plano (o da pasta); trocar é na aba Treino.
  const conteudo = completo && treino ? daSemana(completo, semanaSugerida(quantasSemanas(completo), treino.inicio, hoje)) : null;
  const nome = pacote?.pacote.aluno.nome ?? usuario?.nome ?? null;
  const dietaDoPlano = dieta.dados ? dieta.dados.dieta : undefined;
  // Dieta por dia da semana: o dia de Brasília, relido na virada do dia e na volta do app.
  const diaDaDieta = useDiaDeHojeEmBrasilia();
  const horaDeAgora = useRelogio(() => horaEmBrasilia(new Date()));
  const estadoDaDieta = dietaNoInicio({ conteudo: dietaDoPlano === undefined ? undefined : dietaDoPlano?.conteudo ?? null, erro: !!dieta.erro, dia: diaDaDieta });
  const refeicaoDoInicio = useProximaRefeicao(dietaDoPlano?.conteudo, diaDaDieta, horaDeAgora);
  const semPacote = !pacote;
  const dia = diaDaSemana(new Date(`${hoje}T12:00:00`));
  const estadoHoje = estadoDoHoje({ conteudo, dia, carregando: semPacote && carregando, erro: semPacote && !carregando && !!erroPacote, recusado: semPacote && pacoteRecusado });

  // N3: treino de hoje já concluído (só existe com o retorno ligado: sem ele nunca há conclusão).
  const conclusao = treino && estadoHoje.tipo === 'treino' ? sessaoConcluidaDe(treino.versaoId, estadoHoje.sessao.uid, hoje) : null;
  const concluido = conclusao?.concluida && estadoHoje.tipo === 'treino'
    ? { texto: textoDoHojeConcluido(conclusao), aoVerResumo: () => router.push(caminhoDaConclusao(estadoHoje.sessao.uid, hoje)) }
    : null;
  // Treino começado hoje e não concluído: sendo o do Hoje, o próprio cartão vira "Continuar treino" (um botão só para o
  // mesmo destino); sendo outro, a faixa aparece. O "Sua semana" segura o "Semana completa" só no primeiro caso: a
  // sessão do Hoje é a que entra na conta da semana; um treino extra de outra divisão não contradiz a comemoração.
  const andamento = useTreinoEmAndamento(treino?.versaoId ?? null, completo, hoje);
  // Subiu de patente e não viu (fechou antes, estava sem internet): comemora aqui, uma vez, fora de treino e com a fila enviada.
  const comemoracao = useComemoracaoDaPatente(online && retornoHabilitado && pendentes === 0 ? 'novidades-no-inicio' : null, { ocupado: !!andamento, divisaoSoAVista: true, comFimDeTemporada: true });
  const continuar = useContinuarTreino(treino?.versaoId ?? '', hoje);
  const andamentoNoHoje = !!andamento && estadoHoje.tipo === 'treino' && estadoHoje.sessao.uid === andamento.sessao.uid;

  // Na web larga (`largo`) a vitrine leva o "Ver tudo" no cabeçalho do cartão e o Hoje, a Dieta e a Água ganham o desenho
  // largo (lista dos exercícios, refeições do dia, botões de copo na largura do cartão); no celular, os blocos de sempre.
  const estadoDaDietaDeHoje = dietaDeHoje({
    conteudo: dietaDoPlano === undefined ? undefined : dietaDoPlano?.conteudo ?? null, erro: !!dieta.erro, dia: diaDaDieta, agora: horaDeAgora,
  });
  const bloco = (peca: PecaDoInicio | BlocoDoInicioLargo, largo = false): ReactNode => {
    switch (peca) {
      case 'hoje':
        return (
          <SecaoHojeDoInicio
            estado={estadoHoje}
            proximo={estadoHoje.tipo === 'descanso' ? proximoTreino(conteudo, hoje, treino?.fim ?? null) : null}
            hoje={hoje}
            concluido={concluido}
            emAndamento={andamentoNoHoje ? andamento.texto : null}
            aoContinuar={andamentoNoHoje ? () => continuar(andamento.sessao) : undefined}
            descarte={andamentoNoHoje && treino ? <DescartarTreinoEmAndamento versaoId={treino.versaoId} sessaoUid={andamento.sessao.uid} nome={andamento.sessao.nome} data={hoje} /> : null}
            carregando={semPacote && carregando}
            comExercicios={largo}
            erro={semPacote && erroPacote ? { texto: `${textoDoErro(erroPacote)} Conecte-se uma vez para baixar o treino; depois ele funciona sem internet.`, aoTentarDeNovo: () => void tentarDeNovo(), causa: erroPacote } : undefined}
          />
        );
      case 'mobilidade': return <CartaoDaMobilidade versao={mobilidade} />;
      case 'dieta':
        return (
          <>
            {largo
              ? <CartaoDietaDeHoje estado={estadoDaDietaDeHoje} aoTentarDeNovo={dieta.recarregar} exibicao={dietaDoPlano?.conteudo.exibicaoValores} proxima={refeicaoDoInicio} />
              : <CartaoDietaDoInicio estado={estadoDaDieta} aoTentarDeNovo={dieta.recarregar} proxima={refeicaoDoInicio} />}
            <LembreteDaDietaNoInicio conteudo={dietaDoPlano?.conteudo} dia={diaDaDieta} />
          </>
        );
      // Aparece sem a meta do treinador (18/12: a do aluno vale), mas só com a dieta lida (do servidor ou a salva): sem saber
      // se o treinador pôs meta, o cartão não mostra uma que pode trocar na tela.
      case 'agua': return dietaDoPlano !== undefined ? <CartaoAguaDoDia compacto botoesCheios={largo} metaLitros={dietaDoPlano?.conteudo.aguaLitros ?? null} /> : null;
      case 'pendencias': return pacote ? <ParaFazer estreito={largo} /> : null;
      case 'compromissos': return <CartaoCompromissos assentou={!semPacote && !dieta.carregando} />;
      case 'semana': return pacote ? <ProgressoSemana hoje={hoje} treinoEmAndamento={andamentoNoHoje} /> : null;
      case 'nivel': return <CartaoDaPatente comemoracao={comemoracao} />;
      case 'vitrine': return largo ? <CartaoVitrineLarga itens={vitrine} /> : <CartaoVitrineDoInicio itens={vitrine} />;
      case 'mapa': return <MapaDeTreinos />;
      // Celular e tablet: lado a lado e da mesma altura (a linha estica os dois): nenhum vão embaixo do mais curto.
      case 'semanaENivel':
        return (
          <View style={estilos.linha}>
            {/* Sem plano de treino a semana não aparece e o nível ocupa o lugar dela; ele fica na mesma posição (não remonta). */}
            {pacote ? <ProgressoSemana hoje={hoje} treinoEmAndamento={andamentoNoHoje} style={estilos.metade} /> : null}
            <CartaoDaPatente style={estilos.metade} comemoracao={comemoracao} />
          </View>
        );
    }
  };
  const pecas = (lista: readonly (PecaDoInicio | BlocoDoInicioLargo)[], largo = false) => lista.map((p) => <Fragment key={p}>{bloco(p, largo)}</Fragment>);

  // Versões em uso para o aviso de plano novo: `undefined` enquanto não se sabe (pacote ou dieta ainda chegando, ou falha).
  const versoes = {
    treino: pacote ? treino?.versaoId ?? null : undefined,
    dieta: dieta.dados ? dieta.dados.dieta?.id ?? null : undefined,
  };

  return (
    <TelaDoAluno bordas={['top']}>
      <CabecalhoDoInicio nome={nome} hoje={hoje} />
      {pacote && pacoteRecusado ? <View testID="plano-novo-recusado"><Alerta tom="atencao" texto={TEXTO_PLANO_NOVO_RECUSADO} /></View> : null}
      <AvisosDoInicio
        proxima={proxima}
        planoNovo={{ atuais: versoes, publicadoEm: { treino: treino?.publicadoEm, dieta: dieta.dados?.dieta?.publicadoEm } }}
        emTreino={!!andamento}
      />
      {/* Convite da pesquisa de satisfação: só online e com convite aberto; some sozinho no resto. */}
      <CartaoSatisfacao />
      {/* Treino começado e não concluído que não é o do Hoje: antes de tudo, para voltar a ele num toque. */}
      {andamento && !andamentoNoHoje && treino ? <FaixaTreinoEmAndamento andamento={andamento} hoje={hoje} versaoId={treino.versaoId} /> : null}
      <FaixaCardioEmAndamento />
      <CorpoDoInicio
        // Computador (27/11, `dominio/arranjoDoInicioLargo`): `duas` = principal + apoio fixo ao rolar; `colunas` = todos os
        // blocos em colunas empilhadas pela altura medida (sem vão embaixo de nenhuma). Embaixo, os dias de treino e a vitrine
        // (lado a lado quando cabem os dois).
        largo={(arranjo, largura) => {
          const lado = mapaAoLadoDaVitrine(largura, !!vitrine?.length, retornoHabilitado, VAO_DA_PRINCIPAL);
          // Bloco sem nada a mostrar (Água sem meta, semana sem plano) fica de fora; as pendências, que só sabem depois da
          // API, medem 0 e a regra passa a abertura da última coluna para a Água.
          const colunas = PECAS_DAS_COLUNAS.flatMap((b) => {
            const conteudo = bloco(b, true);
            return conteudo === null ? [] : [{ chave: b, conteudo, ...REGRAS_DAS_COLUNAS[b] }];
          });
          return (
            <View style={estilos.blocos}>
              {arranjo === 'duas' ? (
                <PrincipalComApoio
                  testID="inicio-principal"
                  idDoApoio="inicio-apoio"
                  rotuloDoApoio="Pendências e água de hoje"
                  principal={pecas(PECAS_DE_DUAS.principal, true)}
                  apoio={pecas(PECAS_DE_DUAS.apoio, true)}
                />
              ) : (
                <ColunasMedidas idDasPecas="inicio-coluna" colunas={() => COLUNAS_DO_INICIO_LARGO} colunasMinimas={2}
                  vao={espaco(3)} vaoEntreColunas={VAO_DA_PRINCIPAL} pecas={colunas} />
              )}
              {lado ? (
                <View style={estilos.colunas}>
                  <View style={estilos.mapaCheio}>{bloco('mapa', true)}</View>
                  <View style={estilos.coluna}>{bloco('vitrine', true)}</View>
                </View>
              ) : pecas(['mapa', 'vitrine'], true)}
            </View>
          );
        }}
        // Celular e tablet (24/11): o Hoje também primeiro, em uma ou duas colunas (`linhasDoInicio`).
        comum={(duasColunas) => (
          <View style={estilos.pilha}>
            {linhasDoInicio({ retorno: retornoHabilitado, duasColunas }).map((linha, i) => (linha.length === 1 ? (
              <View key={i} style={estilos.pilha}>{pecas(linha[0])}</View>
            ) : (
              <View key={i} style={estilos.pilhas}>
                {linha.map((pilha, j) => <View key={j} style={[estilos.pilha, estilos.metade]}>{pecas(pilha)}</View>)}
              </View>
            )))}
          </View>
        )}
      />
      {/* Depois do corpo: em 390 o botão do treino de hoje continua na primeira tela. Só na web (no Android com APK, o APK). */}
      <CartaoInstalarPwa onde="inicio" />
      <ComemoracaoDoFimDeTemporada {...comemoracao.fimDeTemporada} />
      <ComemoracaoDaPatente subida={comemoracao.telaCheia} aoMostrar={comemoracao.aoMostrar} aoFechar={comemoracao.fechar} />
      <AvisoDoRanking ocupado={!!andamento || !!comemoracao.telaCheia || !!comemoracao.fimDeTemporada.fim} />
    </TelaDoAluno>
  );
}

/** O corpo no arranjo da largura (`useArranjoDoInicio`); nada é montado antes da medida. */
function CorpoDoInicio({ largo, comum }: {
  largo: (arranjo: Exclude<ArranjoDoInicioLargo, 'comum'>, largura: number) => ReactNode;
  comum: (duasColunas: boolean) => ReactNode;
}) {
  const { arranjo, largura, aoMedir } = useArranjoDoInicio();
  const duasColunas = duasColunasCom(MINIMO_DA_COLUNA_DO_INICIO, espaco(2))(largura) === 2;
  return <View onLayout={aoMedir}>{arranjo ? (arranjo === 'comum' ? comum(duasColunas) : largo(arranjo, largura)) : null}</View>;
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  // Pilhas lado a lado, cada uma do tamanho do que tem: a sobra fica só no fim da mais curta.
  pilhas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) },
  linha: { flexDirection: 'row', gap: espaco(2) },
  metade: { flex: 1, minWidth: 0 },
  // Web larga: 24 entre os blocos (o mesmo da `PrincipalComApoio`) e 32 entre as colunas (o vão dela).
  blocos: { gap: espaco(3) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DA_PRINCIPAL },
  coluna: { flex: 1, minWidth: 0, gap: espaco(3) },
  mapaCheio: { width: LARGURA_DO_MAPA_CHEIO },
});

/**
 * Título "Hoje" e o cartão do dia. "Começar treino" faz o mesmo que o da lista do dia (`useComecarTreino`: pergunta com outro treino em
 * andamento e recusa na versão antiga do plano) e abre o primeiro exercício por fazer. "Escolher treino" abre a aba Treino.
 */
function SecaoHojeDoInicio({
  estado,
  proximo,
  hoje,
  concluido,
  emAndamento,
  aoContinuar,
  descarte,
  carregando,
  comExercicios,
  erro,
}: {
  estado: ReturnType<typeof estadoDoHoje>;
  proximo: string | null;
  hoje: string;
  concluido: { texto: string; aoVerResumo: () => void } | null;
  emAndamento: string | null;
  aoContinuar?: () => void;
  descarte: ReactNode;
  carregando: boolean;
  comExercicios: boolean;
  erro?: { texto: string; aoTentarDeNovo: () => void; causa?: unknown };
}) {
  const dia = useSessaoDoDia(estado.tipo === 'treino' ? estado.sessao.uid : undefined, hoje);
  const { comecar, painel } = useComecarTreino();
  const { sessao, estaFeita, config } = dia;
  const pendente = sessao && primeiroPorFazer(sessao.exercicios.map((e) => dia.diaDe(e)), estaFeita, config.metodologia);
  return (
    <SecaoDoInicio titulo="Hoje" direita={<BotaoDoCardio noTituloDaSecao />}>
      {carregando && estado.tipo === 'carregando' ? <Esqueleto texto="Carregando seu treino" cartoes={1} /> : (
        <CartaoHoje
          estado={estado}
          proximo={proximo}
          concluido={concluido}
          emAndamento={emAndamento}
          aoContinuar={aoContinuar}
          descarte={descarte}
          comExercicios={comExercicios}
          erro={erro}
          aoVerTreino={() => estado.tipo === 'treino' && router.push(caminhoDaSessao(estado.sessao.uid, hoje))}
          aoComecar={sessao && pendente ? () => comecar({ sessaoUid: sessao.uid, data: hoje }, () => {
            dia.comecar();
            router.push(caminhoDaSessao(sessao.uid, hoje, pendente.uid));
          }) : undefined}
          aoEscolher={() => router.push('/aluno/treino')}
        />
      )}
      {painel}
    </SecaoDoInicio>
  );
}
