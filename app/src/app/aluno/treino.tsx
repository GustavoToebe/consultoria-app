import { router, useLocalSearchParams } from 'expo-router';
import { FileDown, Play, Trophy } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { BotaoDoCardio } from '../../aluno/cardio/BotaoDoCardio';
import { FaixaCardioEmAndamento } from '../../aluno/cardio/FaixaCardioEmAndamento';
import { ExerciciosDoDia } from '../../aluno/ExerciciosDoDia';
import { CartaoDivisaoLeitura, LinhaDaDivisao } from '../../aluno/LinhaDaDivisao';
import { CartaoDaMobilidade } from '../../aluno/mobilidade/CartaoDaMobilidade';
import { ConteudoDaMobilidade } from '../../aluno/mobilidade/ConteudoDaMobilidade';
import { OrientacoesDoTreinador } from '../../aluno/OrientacoesDoTreinador';
import { SecaoDoInicio } from '../../aluno/SecaoDoInicio';
import { SeletorPlano } from '../../aluno/SeletorPlano';
import { TelaDoAluno } from '../../aluno/TelaDoAluno';
import { AtalhosDoTreino } from '../../aluno/treino/AtalhosDoTreino';
import { linhaDaSemana } from '../../aluno/treino/arranjoDoTreino';
import { DivisaoDaSemana } from '../../aluno/treino/DivisaoDaSemana';
import { OrientacoesAbertas } from '../../aluno/treino/OrientacoesAbertas';
import { RecadoDoTreinador } from '../../aluno/RecadoDoTreinador';
import { useContatoDoPdf } from '../../aluno/useContatoDoPdf';
import { caminhoDaConclusao, caminhoDaSessao, useSessaoDoDia } from '../../aluno/useSessaoDoDia';
import { useComecarTreino } from '../../aluno/barra/useComecarTreino';
import { useTreinoEmAndamentoAtual } from '../../aluno/barra/TreinoEmAndamento';
import { useHojeIso } from '../../aluno/useDiaDeHoje';
import type { Sessao } from '../../api/tipos';
import { acaoPrincipalDaDivisao } from '../../dominio/acaoDaDivisao';
import { apoioGruda, larguraDoApoioDaFaixa, TOPO_DO_APOIO, VAO_DA_PRINCIPAL } from '../../dominio/arranjoPrincipalComApoio';
import { contagemDeSeries } from '../../dominio/conclusaoDoTreino';
import { contagem } from '../../dominio/contagens';
import { colunasDoTreino, divisaoEscolhida, ondeFicaAMobilidade } from '../../dominio/divisaoDoTreino';
import { normalizarTreino } from '../../dominio/editorTreino';
import { daSemana, quantasSemanas, rotuloDaSemana, semanaSugerida, semanaValida } from '../../dominio/semanasDoTreino';
import { feitoNaSemana } from '../../dominio/feitoNaSemana';
import { dataParaTela, diaDaSemana } from '../../dominio/formatos';
import { detalheDaDivisao, ehDeHoje, letraDaDivisao, TEXTO_PACOTE_RECUSADO, TEXTO_PLANO_NOVO_RECUSADO } from '../../dominio/inicioDoAluno';
import { mobilidadeParaExibir, temAbaMobilidade } from '../../dominio/mobilidade';
import { periodoCurto } from '../../dominio/periodoCurto';
import { contagemDoExercicio, exercicioConcluido, sessoesDaSemana } from '../../dominio/semana';
import { useAluno } from '../../offline/AlunoProvider';
import { imprimir } from '../../pdf/imprimir';
import { logoComoDataUri } from '../../pdf/logo';
import { documentoTreino } from '../../pdf/pdfTreino';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { EntradaEmCascata, usePrimeiraLista } from '../../ui/EntradaEmCascata';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { Abas } from '../../ui/Abas';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { Grade } from '../../ui/Grade';
import { NoPlano } from '../../ui/NoPlano';
import { PrincipalComApoio } from '../../ui/PrincipalComApoio';
import { Selo } from '../../ui/Selo';
import { useFaixaDaTela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';

/**
 * Aba Treino: as divisões da semana, as orientações, o PDF e a mobilidade. O seletor de outro plano fica aqui e é só
 * consulta; registrar série continua no plano em uso. Computador (pedido de 27/11, padrão do treinador; arranjo em
 * `dominio/divisaoDoTreino`): a lista das divisões à esquerda (hoje em destaque, descanso discreto) e o treino da divisão
 * escolhida à direita, preenchendo; a escolha fica no endereço (`?divisao=`, sobrevive ao voltar do exercício). Orientações
 * e PDF vão embaixo da lista (coluna de 380/420) na `normal` e na `larga` e viram a 3ª coluna (440) na `ultralarga`; a
 * mobilidade fica onde as colunas terminam juntas (`ondeFicaAMobilidade`: depois das duas colunas na `normal`, embaixo do
 * treino da `larga` em diante). Celular e faixa `compacta`: uma coluna, com a mobilidade e o cardio em duas linhas no topo (28/12).
 */
export default function TreinoAluno() {
  return (
    <TelaDoAluno bordas={['top']}>
      <ConteudoDoTreino />
    </TelaDoAluno>
  );
}

function ConteudoDoTreino() {
  const hoje = useHojeIso();
  const { pacote, escolhida, mobilidade, pacoteRecusado, carregando, erroPacote, tentarDeNovo, sessaoConcluidaDe } = useAluno();
  const { temFuncionalidade } = useSessao();
  const contato = useContatoDoPdf();
  const faixa = useFaixaDaTela();
  const colunas = colunasDoTreino(faixa);
  const { divisao: pedida, semana: semanaPedida } = useLocalSearchParams<{ divisao?: string; semana?: string }>();
  const animar = usePrimeiraLista(!!pacote);
  const { avisar } = useAviso();
  const unidade = useUnidadeDeCarga();
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const somenteLeitura = !!escolhida;
  const treino = (escolhida ? escolhida.planos.treino : pacote?.pacote.treino) ?? null;
  const completo = treino ? normalizarTreino(treino.conteudo) : null;
  // Treino por semanas: abre na semana sugerida pela data do início do plano (o da pasta) e troca livre, sem internet; a
  // escolha fica no endereço (`?semana=`, 1 a 8), como a divisão.
  const quantas = completo ? quantasSemanas(completo) : 1;
  const sugerida = semanaSugerida(quantas, treino?.inicio, hoje);
  const semana = completo && semanaPedida && /^\d+$/.test(semanaPedida) ? semanaValida(completo, Number(semanaPedida) - 1) : sugerida;
  const conteudo = completo ? daSemana(completo, semana) : null;
  const periodo = treino ? periodoCurto(treino, hoje) : null;
  const versaoMobilidade = mobilidadeParaExibir(mobilidade, escolhida ? { mobilidade: escolhida.planos.mobilidade } : null);
  const mostrarMobilidade = temAbaMobilidade(mobilidade, escolhida ? { mobilidade: escolhida.planos.mobilidade } : null);

  const pdf = async () => {
    if (!treino || !pacote) return;
    setGerandoPdf(true);
    try {
      const marca = pacote.pacote.marca;
      await imprimir(
        documentoTreino({
          marca,
          logoDataUri: await logoComoDataUri(marca),
          aluno: pacote.pacote.aluno.nome,
          titulo: treino.titulo,
          inicio: treino.inicio,
          fim: treino.fim,
          versao: treino.numero,
          conteudo: normalizarTreino(treino.conteudo),
          instrucoesTreino: pacote.pacote.configuracao.instrucoesTreino ?? null,
          rodapePdf: null,
          emitidoEm: new Date(),
          contato,
          unidade,
        }),
      );
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    } finally {
      setGerandoPdf(false);
    }
  };

  const divisoes = conteudo ? sessoesDaSemana(conteudo) : [];
  // Feita nesta semana (01/12): pelas conclusões que o aparelho já tem, sem chamada à API; só no plano em uso.
  const diaDeHoje = diaDaSemana(new Date(`${hoje}T12:00:00`));
  const feito = (s: Sessao) => (somenteLeitura || !treino ? null : feitoNaSemana(hoje, (d) => sessaoConcluidaDe(treino.versaoId, s.uid, d)));
  const selecionada = colunas === 'pilha' ? null : divisaoEscolhida(divisoes, pedida, diaDeHoje);
  // Celular: cada divisão abre o dia, como antes.
  const divisaoDoCelular = (s: Sessao) => {
    if (somenteLeitura || !conteudo || !treino) return <CartaoDivisaoLeitura sessao={s} />;
    const destino = s.exercicios.length ? caminhoDaSessao(s.uid, hoje) : null;
    return (
      <LinhaDaDivisao sessao={s} letra={letraDaDivisao(conteudo, s)} hoje={ehDeHoje(s, diaDeHoje)} feito={feito(s)}
        href={destino ?? undefined} aoAbrir={destino ? () => router.push(destino) : undefined} />
    );
  };
  // Computador: a linha escolhe a divisão (o treino aparece ao lado); `setParams` troca o endereço sem empilhar histórico.
  const divisaoDoComputador = (s: Sessao) => conteudo ? (
    <DivisaoDaSemana sessao={s} letra={letraDaDivisao(conteudo, s)} tipo={linhaDaSemana(s, diaDeHoje)}
      selecionada={s.uid === selecionada?.uid} feito={feito(s)} aoEscolher={s.exercicios.length ? () => router.setParams({ divisao: s.uid }) : undefined} />
  ) : null;
  const listaDeDivisoes = (linha: (s: Sessao) => ReactNode) => divisoes.map((s, i) => (
    <EntradaEmCascata key={s.uid} indice={i} animar={animar}>{linha(s)}</EntradaEmCascata>
  ));
  const botaoPdf = (cheio: boolean) => (
    <NoPlano funcionalidade="PDF">
      <Botao rotulo="Baixar PDF do treino" tipo="secundario" cheio={cheio} Icone={FileDown} carregando={gerandoPdf} aoTocar={() => void pdf()} />
    </NoPlano>
  );
  const secaoMobilidade = mostrarMobilidade ? (
    <SecaoDoInicio titulo="Mobilidade">
      {versaoMobilidade ? <ConteudoDaMobilidade versao={versaoMobilidade} noTreino /> : <Vazio titulo="Sem mobilidade" texto="Este plano não tem mobilidade publicada." />}
    </SecaoDoInicio>
  ) : null;
  // A mobilidade depois das duas colunas (normal) ou embaixo do treino (larga em diante): `ondeFicaAMobilidade`.
  const mobilidadeAbaixo = ondeFicaAMobilidade(faixa) === 'abaixo';
  // O apoio só com o que existe: sem orientações e sem PDF, ficam só a lista e o treino.
  const temApoio = !!(conteudo?.objetivo || conteudo?.orientacoes) || temFuncionalidade('PDF');
  const rotuloDoApoio = 'Orientações e PDF do treino';
  const apoio = conteudo && temApoio ? (<>
    <OrientacoesAbertas objetivo={conteudo.objetivo} orientacoes={conteudo.orientacoes} />
    {botaoPdf(false)}
  </>) : null;
  const lista = (
    <SecaoDoInicio titulo="Divisões da semana">
      <View style={estilos.lista}>{listaDeDivisoes(divisaoDoComputador)}</View>
    </SecaoDoInicio>
  );
  const detalhe = (
    <View style={estilos.principal}>
      {selecionada && conteudo && treino ? (
        <View role="region" aria-label="Treino da divisão" style={estilos.detalhe}>
          {somenteLeitura
            ? <CartaoDivisaoLeitura sessao={selecionada} />
            : <TreinoDaDivisao key={selecionada.uid} sessao={selecionada} letra={letraDaDivisao(conteudo, selecionada)} animar={animar} />}
        </View>
      ) : <Vazio titulo="Sem dia de treino" texto="Este plano só tem dias de descanso." />}
      {/* Larga em diante: a mobilidade em grade, embaixo do treino (com a largura dele, as seções lado a lado). */}
      {mobilidadeAbaixo ? null : secaoMobilidade}
    </View>
  );
  const largura = larguraDoApoioDaFaixa(faixa);

  return (<>
      <Cabecalho titulo="Treino" descricao="As divisões da semana, do jeito que o treinador montou." acoes={colunas === 'pilha' ? undefined : <BotaoDoCardio />} />
      <FaixaCardioEmAndamento />
      {!pacote && pacoteRecusado ? <View testID="pacote-recusado"><Alerta tom="atencao" texto={TEXTO_PACOTE_RECUSADO} /></View> : null}
      {pacote && pacoteRecusado ? <View testID="plano-novo-recusado"><Alerta tom="atencao" texto={TEXTO_PLANO_NOVO_RECUSADO} /></View> : null}
      {!pacote && !pacoteRecusado && carregando ? <Esqueleto texto="Carregando seu treino" cartoes={2} /> : null}
      {!pacote && !pacoteRecusado && !carregando && erroPacote ? (
        <MensagemErro texto={`${textoDoErro(erroPacote)} Conecte-se uma vez para baixar o treino; depois ele funciona sem internet.`} erro={erroPacote} tentarDeNovo={() => void tentarDeNovo()} />
      ) : null}
      {/* Sem o título do plano (nome de trabalho do treinador, 25/11): o seletor mostra a pasta pelo nome limpo da API e, sem ela, só o período. */}
      {pacote ? <SeletorPlano soComVarios rotulo={treino ? periodo : null} /> : null}
      {somenteLeitura ? <Texto>Você está vendo outro plano. Para registrar uma série, volte ao plano em uso.</Texto> : null}
      {/* Celular: mobilidade e cardio em duas linhas, no topo; cada uma abre a tela dela. */}
      {colunas === 'pilha' ? <AtalhosDoTreino mobilidade={<CartaoDaMobilidade versao={versaoMobilidade} consulta />} /> : null}
      {conteudo && treino && quantas > 1 ? (
        <Abas abas={Array.from({ length: quantas }, (_, i) => ({ valor: String(i + 1), rotulo: rotuloDaSemana(i), ...(i === sugerida ? { detalhe: 'Agora' } : {}) }))}
          ativa={String(semana + 1)} aoMudar={(v) => router.setParams({ semana: v })} />
      ) : null}
      {pacote && !treino ? <Vazio titulo="Sem treino" texto={somenteLeitura ? 'Este plano só tem dieta publicada.' : 'Seu treinador ainda não publicou um treino.'} /> : null}
      {conteudo && treino && colunas === 'duas' ? (
        <View style={estilos.colunas}>
          <ColunaQueGruda largura={largura}>
            {lista}
            {apoio ? <View role="complementary" aria-label={rotuloDoApoio} style={estilos.pilha}>{apoio}</View> : null}
          </ColunaQueGruda>
          {detalhe}
        </View>
      ) : null}
      {conteudo && treino && colunas === 'duas' && mobilidadeAbaixo ? secaoMobilidade : null}
      {conteudo && treino && colunas === 'tres' ? (
        <PrincipalComApoio
          rotuloDoApoio={rotuloDoApoio}
          principal={<View style={estilos.colunas}><ColunaQueGruda largura={largura}>{lista}</ColunaQueGruda>{detalhe}</View>}
          apoio={apoio}
        />
      ) : null}
      {conteudo && treino && colunas === 'pilha' ? (
        <>
          <SecaoDoInicio titulo="Divisões da semana">
            <Grade>{listaDeDivisoes(divisaoDoCelular)}</Grade>
          </SecaoDoInicio>
          <OrientacoesDoTreinador objetivo={conteudo.objetivo} orientacoes={conteudo.orientacoes} />
          {botaoPdf(true)}
        </>
      ) : null}
      {/* Computador sem treino publicado: a mobilidade em grade, na largura toda. */}
      {colunas !== 'pilha' && !(conteudo && treino) ? secaoMobilidade : null}
  </>);
}

/**
 * O treino da divisão escolhida, na coluna que preenche: o cartão com o nome, o dia que se registra e o "Começar treino"
 * (o primário da tela, que abre o primeiro exercício por fazer, como na tela do dia; com o treino de hoje concluído, o
 * primário é "Ver resumo" e "Treinar de novo" fica secundário, `acaoPrincipalDaDivisao`) e os exercícios, que abrem cada um.
 * Registros e cargas vêm do mesmo `useSessaoDoDia` da tela do dia, na data que o toque no celular abriria.
 */
function TreinoDaDivisao({ sessao, letra, animar }: { sessao: Sessao; letra: string; animar: boolean }) {
  const hoje = useHojeIso();
  const dia = useSessaoDoDia(sessao.uid, hoje);
  const { data } = dia;
  const base = dia.sessao ?? sessao;
  const doDia = { ...base, exercicios: base.exercicios.map((e) => dia.diaDe(e)) };
  const { total, feitas } = contagemDeSeries(base, dia.estaFeita, dia.config.metodologia);
  const pendente = doDia.exercicios.find((e) => !exercicioConcluido(e, dia.estaFeita, dia.config.metodologia));
  const abrir = (exercicioUid?: string) => router.push(caminhoDaSessao(sessao.uid, data, exercicioUid));
  // Outro treino em andamento: pergunta antes de começar este (continuar aquele ou descartá-lo).
  const { comecar, painel } = useComecarTreino();
  // Como na tela do dia: este treino já começado diz "Continuar", mesmo sem série marcada.
  const andamento = useTreinoEmAndamentoAtual()?.andamento ?? null;
  const continuar = feitas > 0 || (andamento?.sessao.uid === sessao.uid && andamento.data === data);
  const { sessaoConcluidaDe } = useAluno();
  const { retornoHabilitado } = useSessao();
  const concluida = retornoHabilitado && !!dia.treino && !!sessaoConcluidaDe(dia.treino.versaoId, sessao.uid, data)?.concluida;
  const acao = acaoPrincipalDaDivisao({ data, hoje, concluida, comecado: continuar, temPendente: !!pendente });
  // O mesmo efeito de antes, com o rótulo novo quando o treino já foi concluído: nada aqui zera a conclusão.
  const comecarOuContinuar = () => {
    if (!pendente) return;
    if (continuar) abrir(pendente.uid);
    else comecar({ sessaoUid: sessao.uid, data }, () => { dia.comecar(); abrir(pendente.uid); });
  };
  return (<>
    {painel}
    <Cartao titulo={`Divisão ${letra} · ${sessao.nome}`} descricao={detalheDaDivisao(sessao)}>
      <View style={estilos.linhaDoDia}>
        <Selo texto={data === hoje ? `Hoje · ${dataParaTela(data)}` : `Próximo: ${dataParaTela(data)}`} tipo="neutro" />
        {acao.principal === 'VER_RESUMO' ? <Selo texto="Treino concluído" tipo="sucesso" /> : null}
        {total ? <Texto variante="suave" numerico>{feitas} de {contagem(total, 'série feita', 'séries feitas')}</Texto> : null}
      </View>
      {base.cardio ? <Texto>Cardio: {base.cardio}</Texto> : null}
      <RecadoDoTreinador texto={base.observacao} />
      <View style={estilos.acoes}>
        {acao.principal === 'VER_RESUMO' ? (
          <Botao rotulo="Ver resumo" rotuloAcessivel="Ver o resumo do treino" tipo="acaoCheia" Icone={Trophy} aoTocar={() => router.push(caminhoDaConclusao(sessao.uid, data))} />
        ) : pendente ? (
          <Botao rotulo={continuar ? `Continuar: ${pendente.nome}` : 'Começar treino'} tipo="acaoCheia" Icone={Play} aoTocar={comecarOuContinuar} />
        ) : null}
        {acao.treinarDeNovo ? <Botao rotulo="Treinar de novo" tipo="secundario" Icone={Play} aoTocar={comecarOuContinuar} /> : null}
        {/* Sem nada por fazer: a tela do dia (onde ficam o "Reabrir" e as outras datas). */}
        {pendente ? null : <Botao rotulo="Abrir o treino" tipo="secundario" aoTocar={() => abrir()} />}
      </View>
    </Cartao>
    <ExerciciosDoDia
      sessao={doDia}
      metodologia={dia.config.metodologia}
      tipoTrabalho={dia.config.tipoTrabalho}
      contagemDe={(e) => contagemDoExercicio(e, dia.estaFeita, dia.config.metodologia)}
      cargaDoDia={dia.cargaDoDia}
      placasDe={dia.placasDoCartao}
      ultimaCarga={(e) => dia.ultimaCarga(e)}
      feitaHoje={(e) => dia.cargaFeitaHoje(e)}
      href={(e) => caminhoDaSessao(sessao.uid, data, e.uid)}
      aoAbrir={(e) => abrir(e.uid)}
      animar={animar}
    />
  </>);
}

/** `position: sticky` existe no react-native-web (CSS), mas não no tipo do React Native (o mesmo de `PrincipalComApoio`). */
const grudada = (topo: number) => ({ position: 'sticky', top: topo }) as unknown as ViewStyle;

/** Coluna de largura fixa que gruda abaixo da barra ao rolar só se couber na janela (a regra do apoio, `apoioGruda`). */
function ColunaQueGruda({ largura, children }: { largura: number; children: ReactNode }) {
  const [altura, setAltura] = useState(0);
  const janela = useWindowDimensions();
  const gruda = Platform.OS === 'web' && apoioGruda(altura, janela.height - TOPO_DO_APOIO - espaco(2));
  return (
    <View style={[estilos.coluna, { width: largura }, gruda && grudada(TOPO_DO_APOIO)]}>
      <View style={estilos.pilha} onLayout={(e) => setAltura(e.nativeEvent.layout.height)}>{children}</View>
    </View>
  );
}

const estilos = StyleSheet.create({
  // O vão da `Grade` de antes (8): a lista da web tem o mesmo ritmo das divisões do celular.
  lista: { gap: espaco(1) },
  // `flex-start`: sem ele a coluna estica até a altura do treino e o `sticky` não tem para onde andar.
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DA_PRINCIPAL },
  coluna: { flexShrink: 0, alignSelf: 'flex-start' },
  pilha: { gap: espaco(3) },
  principal: { flex: 1, minWidth: 0, gap: espaco(4) },
  detalhe: { gap: espaco(2) },
  linhaDoDia: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
