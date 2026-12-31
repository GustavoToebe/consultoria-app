import { Permitido } from '../ui/Permitido';
import { Plus, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ErroApi } from '../api/cliente';
import { excluirPeso, meusDados, pesosAluno, pesosDoAluno, registrarPeso } from '../api/rotas';
import type { MetaDoPeso, RegistroPeso } from '../api/tipos';
import { dataDaTelaNaFaixa } from '../dominio/datasValidas';
import { dataParaTela, hojeIso } from '../dominio/formatos';
import { periodoDesdeOPrimeiro } from '../dominio/historicoDoAluno';
import { linhaDaMeta, linhaDaMetaEmKg } from '../dominio/metaDoPesoNaFicha';
import { noPeriodo, type Periodo } from '../dominio/periodoDaEvolucao';
import { escalar } from '../dominio/preferencias';
import { avisoDoGrafico } from '../dominio/progresso';
import { corDoTom, type TomDoPeso } from '../dominio/corDaVariacaoDoPeso';
import {
  celulaDaVariacao, escalaDoPeso, legendaDaEscala, linhaDoHistorico, pesoComCasas, pontosDoPeso, resumoCurtoDoPeso, variacaoFalada,
} from '../dominio/resumoDoPeso';
import type { SetaDoPeso } from '../dominio/variacaoDoPeso';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { SeloDaFase, useCicloNoPeso } from './ciclo/CicloNaFicha';
import { ResumoDoPeso } from './peso/ResumoDoPeso';
import { SETA_DO_PESO, VariacaoDoPeso } from './VariacaoDoPeso';
import { Abas } from '../ui/Abas';
import { Botao } from '../ui/Botao';
import { DicaDeTexto } from '../ui/DicaDeTexto';
import { Campo } from '../ui/Campo';
import { CampoData, CampoNumerico, Interruptor } from '../ui/Campos';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { errosPorCampo, textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { GraficoLinha, type LinhaDaDica } from '../ui/GraficoLinha';
import { IconeBotao } from '../ui/IconeBotao';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { Selo } from '../ui/Selo';
import { Tabela, type ColunaDaTabela } from '../ui/Tabela';
import { Texto } from '../ui/Texto';
import { useDestaques } from '../ui/NumeroDeDestaque';
import { useCarregar } from '../ui/useCarregar';
import { useRecarregarAoResponder } from '../ui/useRecarregarAoResponder';
import { useFaixaDeLargura } from '../ui/useFaixaDeLargura';
import { useCarregarDaFicha } from './cacheDaFicha';
import { VazioNoPeriodo } from './evolucao/VazioNoPeriodo';

const LINHAS_INICIAIS = 12;
/** Data | Peso | vs. anterior cabem a partir daqui (celular de 360 px com texto ampliado); abaixo, cartões. */
const LARGURA_TABELA_DO_ALUNO = 280;
/** Lista e gráfico só ficam lado a lado quando sobra isto para o gráfico; abaixo, as abas. */
const GRAFICO_MINIMO = 360;
const VAO = espaco(3);

/**
 * Registros de peso do aluno (dado sensível: só na tela, nunca em log nem no aparelho). Com `alunoId` é a ficha da
 * equipe (registrar e excluir com `ALUNO_SENSIVEL_ALTERAR`, fases do ciclo); sem ele, o Histórico do próprio aluno:
 * só leitura pela rota do aluno, sem observação e sem ciclo, e mais enxuto (04/12): sem a frase do cartão, um resumo só
 * (`ResumoCurto`) e a tabela compacta Data | Peso | vs. anterior ("Sem mudança" e "—" neutros, "Mais recente" em selo
 * ao lado da data, o "desde dd/mm" só no título da coluna e no leitor de tela). Nos dois, a variação tem seta e sinal e a cor da meta
 * efetiva que vem em cada item da lista (o app não calcula a meta; sem meta ou `SEM_META`, sem cor). O peso em si é medida,
 * não resultado: vai no azul de indicador (cores-de-destaque D12), que nunca diz bom nem ruim, e o gráfico
 * acompanha a mesma cor. Ordem (peso-visual D3 a D6 e D8): resumo (último registro, desde o anterior e desde o começo, com a meta escrita),
 * Lista ou Gráfico (linha reta, sem área, escala com as pontas escritas) e, na Lista, o histórico com a observação da
 * equipe como detalhe do registro. Textos e contas vêm de `dominio/resumoDoPeso`. `style` vai ao `Cartao` (o Corpo do
 * Histórico estica o cartão até a altura das Fotos, ao lado). No cartão largo (23/12) não há abas: a lista na largura dela e
 * o gráfico no resto, terminando na mesma base; "Mostrar todos" rola dentro da lista, sem crescer o cartão. Com `periodo` (a aba Evolução da ficha, 22/12) só aparecem os
 * registros dele; a diferença de cada um continua contra o registro anterior de verdade, mesmo o de antes do período, e o
 * "Desde o começo" do resumo, contra o primeiro registro de todos.
 */
export function CartaoPeso({ alunoId, metaDoPesoKg, style, periodo, aoVerTudo }: { alunoId?: string; metaDoPesoKg?: number | null; style?: StyleProp<ViewStyle>; periodo?: Periodo; aoVerTudo?: () => void }) {
  const { cores, fatorTexto, preferencias, escolherPreferencia } = useTema();
  const azul = useDestaques().azul.cor;
  const daEquipe = alunoId !== undefined;
  const ciclo = useCicloNoPeso(alunoId);
  const { pode } = useSessao();
  const { dados, erro, carregando, recarregar, definir } = useCarregarDaFicha(daEquipe ? `peso:${alunoId}` : 'pesos-aluno',
    () => (daEquipe ? pesosDoAluno(alunoId) : pesosAluno()), daEquipe);
  const podeGravar = daEquipe && pode('ALUNO_SENSIVEL_ALTERAR');
  // No Histórico, sem internet fica a frase curta dos outros cartões (o peso não é guardado no aparelho).
  const semConexao = !daEquipe && erro instanceof ErroApi && erro.semConexao;
  useRecarregarAoResponder(daEquipe ? null : erro, recarregar);
  // A largura do cartão (não a da janela) decide o arranjo; medida desde antes de os dados chegarem, já nasce no certo.
  const { largura, aoMedir } = useFaixaDeLargura();
  // Sem nenhum registro a lista não traz a meta: o aluno a lê no próprio cadastro (a ficha da equipe a recebe por prop).
  const cadastro = useCarregar(!daEquipe && dados?.length === 0 ? 'meta-do-peso' : null, () => meusDados());
  const [data, setData] = useState(dataParaTela(hojeIso()));
  const [peso, setPeso] = useState<number | null>(null);
  const [observacao, setObservacao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<unknown>(null);
  const [excluir, setExcluir] = useState<RegistroPeso | null>(null);
  const [visao, setVisao] = useState<'lista' | 'grafico'>('lista');
  const campos = errosPorCampo(erroSalvar);
  const dataIso = dataDaTelaNaFaixa(data, 'REGISTRO');

  const [registrando, setRegistrando] = useState(false);
  const fecharRegistro = () => { setRegistrando(false); setErroSalvar(null); };
  const adicionar = () => {
    if (!alunoId || !dataIso || peso === null) return;
    setSalvando(true);
    setErroSalvar(null);
    registrarPeso(alunoId, { data: dataIso, pesoKg: peso, observacao: observacao.trim() || null }).then(
      (lista) => {
        setSalvando(false);
        setPeso(null);
        setObservacao('');
        setRegistrando(false);
        definir(lista);
      },
      (e: unknown) => {
        setSalvando(false);
        setErroSalvar(e);
      },
    );
  };

  const abrirRegistro = () => { setData(dataParaTela(hojeIso())); setErroSalvar(null); setRegistrando(true); };

  // Quando a linha excluída some, o foco ia ao `body` (a lixeira sai da tela): vai ao "Registrar peso" do cartão.
  const botaoRegistrar = useRef<View>(null);
  const focarQuandoSumir = useRef<string | null>(null);
  useEffect(() => {
    if (focarQuandoSumir.current === null || !dados || dados.some((p) => p.id === focarQuandoSumir.current)) return;
    focarQuandoSumir.current = null;
    botaoRegistrar.current?.focus?.();
  }, [dados]);

  const confirmarExclusao = () => {
    const alvo = excluir;
    setExcluir(null);
    setErroSalvar(null);
    if (!alvo || !alunoId) return;
    focarQuandoSumir.current = alvo.id;
    // `recarregar` mantém os dados na tela e a visão escolhida; resumo, gráfico e diferenças saem da lista nova.
    excluirPeso(alunoId, alvo.id).then(
      () => { setErroSalvar(null); recarregar(); },
      (e: unknown) => { focarQuandoSumir.current = null; setErroSalvar(e); },
    );
  };

  // Não depende da ordem da API (hoje, do mais novo para o mais antigo): `cronologico` é do mais antigo ao mais novo
  // (eixo do gráfico, pela data); a tabela mostra o mais recente primeiro. Sem numeração: "Atual. N" parecia o número
  // da atualização e não é.
  const todosOsRegistros = dados ?? [];
  const registros = periodo ? todosOsRegistros.filter((p) => noPeriodo(p.data, periodo)) : todosOsRegistros;
  const cronologico = [...registros].sort((a, b) => a.data.localeCompare(b.data));
  const lista = [...cronologico].reverse();
  // O resumo é o último do período contra o anterior a ele e o primeiro de todos, que podem ser de antes do período.
  const ateOFim = periodo ? todosOsRegistros.filter((p) => p.data <= periodo.ate) : todosOsRegistros;
  const [todos, setTodos] = useState(false);
  // Um registro já tem gráfico: só o ponto, sem linha nem variação inventada (D5, como a Evolução por medida).
  const escala = escalaDoPeso(registros);
  // Sem a coluna Ações, mais estreita. No celular (menos que ela com folga) segue em cartões.
  const larguraNaFicha = escalar(podeGravar ? 500 : 428, fatorTexto);
  const comGraficos = preferencias.graficos && registros.length > 0;
  const largo = largura >= larguraNaFicha + VAO + GRAFICO_MINIMO;
  const ladoALado = largo && comGraficos && escala !== null;
  const comAbas = comGraficos && largura > 0 && !ladoALado;
  const comGrafico = ladoALado || (comAbas && visao === 'grafico');
  const comTabela = largura > 0 && (ladoALado || !comGrafico);
  // Ao lado um do outro, ou no cartão que o vizinho estica (`style`), a lista e o gráfico vão até a base.
  const ateABase = ladoALado || style !== undefined;
  const visiveis = todos ? lista : lista.slice(0, LINHAS_INICIAIS);
  // A11: a variação diz contra quando ("desde 12/10"), a partir da lista inteira recebida, não só das linhas visíveis.
  const historico = (p: RegistroPeso) => linhaDoHistorico(p, todosOsRegistros);
  // A meta efetiva é a mesma em todos os itens; serve só para a frase que explica as cores, com 2 registros ou mais
  // (quando há alguma variação para pintar).
  const meta = registros.find((p) => p.metaDoPeso)?.metaDoPeso;
  const fraseDaMeta = registros.length > 1 ? linhaDaMeta(meta, daEquipe ? 'equipe' : 'aluno') : null;
  // A meta em kg é igual em todos os itens; a da ficha (`metaDoPesoKg`) aparece também sem nenhum registro.
  const metaEmKg = dados && (registros.length > 0 || dados.length === 0) ? linhaDaMetaEmKg(metaDoPesoKg ?? dados[0]?.metaDoPesoKg ?? cadastro.dados?.metaDoPesoKg, ateOFim) : null;
  // Só o aviso dos gráficos desligados: com um registro o gráfico mostra o ponto, então "pelo menos duas datas" não vale aqui.
  const aviso = registros.length > 0 && !preferencias.graficos ? avisoDoGrafico(registros.length, false, daEquipe ? 'TREINADOR' : 'ALUNO') : null;
  const maisRecente = lista[0]?.id;
  const colunas: ColunaDaTabela<RegistroPeso>[] = [
    { chave: 'data', titulo: 'Data', flex: daEquipe ? 1.2 : 1.6, principal: true, render: (p) => {
      const fase = ciclo.ativo && preferencias.mostrarFasesDoCiclo ? ciclo.selo(p.data) : null;
      const recente = p.id === maisRecente && lista.length > 1;
      // No Histórico do aluno, "Mais recente" é selo ao lado da data; na ficha, a linha de baixo (D6). Texto, não cor: a
      // `Tabela` não pinta linha.
      if (!daEquipe) {
        return (
          <View style={estilos.dataEmLinha}>
            <Texto numerico style={estilos.negrito}>{dataParaTela(p.data)}</Texto>
            {recente ? <Selo texto="Mais recente" /> : null}
          </View>
        );
      }
      return (
        <View style={estilos.data}>
          <Texto numerico style={estilos.negrito}>{dataParaTela(p.data)}</Texto>
          {recente ? <Texto variante="pequeno">Mais recente</Texto> : null}
          {fase ? <SeloDaFase texto={fase} /> : null}
        </View>
      );
    } },
    {
      chave: 'peso', titulo: 'Peso', alinhar: 'direita',
      render: (p) => <Texto numerico style={[estilos.negrito, estilos.direita]} cor={azul}>{pesoComCasas(p.pesoKg)} kg</Texto>,
    },
    daEquipe
      ? { chave: 'variacao', titulo: 'Variação', flex: 1.2, alinhar: 'direita', render: (p) => <VariacaoDoPeso linha={historico(p)} direita /> }
      // Histórico do aluno: o "desde dd/mm" de cada linha vira o título da coluna (uma vez) e fica só no leitor de tela.
      : { chave: 'variacao', titulo: 'vs. anterior', flex: 1.2, alinhar: 'direita', render: (p) => {
        const c = celulaDaVariacao(historico(p));
        // "Sem mudança" e "—" são contexto: pequenos e neutros (no celular "Sem mudança" cabe numa linha).
        return (
          <Texto numerico variante={c.seta ? 'corpo' : 'pequeno'} accessibilityLabel={c.falado} style={[estilos.direita, c.seta ? estilos.negrito : null]}
            cor={c.seta ? corDoTom(c.tom, cores) : cores.textoSuave}>
            {c.seta ? `${SETA_DO_PESO[c.seta]} ${c.texto}` : c.texto}
          </Texto>
        );
      } },
  ];
  if (podeGravar) {
    colunas.push({
      chave: 'acao', titulo: 'Ações', largura: 64, acao: true, tituloNaTabela: true, alinhar: 'direita',
      render: (p) => <Permitido codigo="ALUNO_SENSIVEL_ALTERAR"><IconeBotao Icone={Trash2} rotulo={`Excluir peso de ${dataParaTela(p.data)}`} cor={cores.textoSuave} aoTocar={() => setExcluir(p)} /></Permitido>,
    });
  }
  // A observação é só da equipe (a rota do aluno a devolve nula) e vira detalhe do registro que a tem, sem coluna de "—".
  // Pela lista inteira: "Mostrar todos" não pode mudar a altura das linhas que já estavam na tela.
  const comObservacao = daEquipe && lista.some((p) => p.observacao);
  // Balão: a mesma linha da coluna Variação (seta e número na cor da meta, "desde dd/mm" neutro) e o ponto em foco na
  // mesma cor; o primeiro registro e o 0,0 ficam neutros. A linha do gráfico continua no azul do peso.
  const registroDoPonto = (ponto: { data?: string; valor: number }) => cronologico.find((p) => p.data === ponto.data && p.pesoKg === ponto.valor);
  const dicaDoPonto = (ponto: { data?: string; valor: number }): LinhaDaDica[] => {
    const r = registroDoPonto(ponto);
    if (!r) return [`${pesoComCasas(ponto.valor)} kg`];
    const h = historico(r);
    const valor = `${dataParaTela(r.data)} · ${pesoComCasas(r.pesoKg)} kg`;
    if (!h.seta) return [valor, h.texto];
    const numero = [SETA_DO_PESO[h.seta], h.texto].filter(Boolean).join(' ');
    return [valor, { texto: numero, cor: corDoTom(h.tom, cores), depois: h.desde ? ` ${h.desde}` : '' }];
  };
  const faladoDoPonto = (ponto: { data?: string; valor: number }) => {
    const r = registroDoPonto(ponto);
    return r ? `${dataParaTela(r.data)}, ${pesoComCasas(r.pesoKg)} kg. ${variacaoFalada(historico(r))}` : `${pesoComCasas(ponto.valor)} kg`;
  };
  const corDoPontoEmFoco = (ponto: { data?: string; valor: number }) => {
    const r = registroDoPonto(ponto);
    return corDoTom(r ? historico(r).tom : 'neutro', cores);
  };
  const primeiro = cronologico[0];
  const ultimo = cronologico[cronologico.length - 1];
  const ondeEstaoOsValores = ladoALado ? 'na lista ao lado' : 'na visão Lista';
  const descricaoDoGrafico = cronologico.length === 1
    ? `Gráfico de peso com 1 registro, em ${dataParaTela(primeiro.data)}. O valor está ${ondeEstaoOsValores}.`
    : primeiro && ultimo
      ? `Gráfico de peso com ${cronologico.length} registros, de ${dataParaTela(primeiro.data)} a ${dataParaTela(ultimo.data)}. Os valores estão ${ondeEstaoOsValores}.`
      : 'Gráfico de peso';

  const grafico = comGrafico && escala && primeiro && ultimo ? (
    <GraficoLinha
      // Outro conjunto de registros monta o gráfico de novo: o ponto ativo é guardado por índice e não pode sobrar.
      key={registros.map((r) => r.id).join('|')}
      pontos={pontosDoPeso(registros)}
      unidade="kg"
      cor={azul}
      segmentos="retos"
      semArea
      destacarUltimo
      semUltimo
      escala={escala}
      legendaDaEscala={legendaDaEscala(escala)}
      textoDaDica={dicaDoPonto}
      faladoDaDica={faladoDoPonto}
      corDoPonto={corDoPontoEmFoco}
      descricao={descricaoDoGrafico}
      faixas={ciclo.ativo && preferencias.mostrarFasesDoCiclo ? ciclo.faixasDe(primeiro.data, ultimo.data) : undefined}
      preencher={ateABase}
      // A largura já se sabe: registrar ou excluir remonta o gráfico sem passar por um quadro em branco.
      larguraInicial={ladoALado ? largura - larguraNaFicha - VAO : largura}
    />
  ) : null;
  const tabela = comTabela && lista.length > 0 ? (
    <Tabela
      rotulo="Registros de peso"
      // Três colunas curtas cabem no celular: o aluno vê tabela, não cartões com "rótulo: valor" repetido.
      larguraMinima={daEquipe ? larguraNaFicha - 60 : LARGURA_TABELA_DO_ALUNO}
      linhas={visiveis}
      chave={(p) => p.id}
      colunas={colunas}
      detalhe={comObservacao ? (p) => (p.observacao ? <Texto variante="suave">Observação: {p.observacao}</Texto> : null) : undefined}
      preencher={ateABase}
      rolarDepoisDe={largo ? LINHAS_INICIAIS : undefined}
    />
  ) : null;
  const mostrarTodos = comTabela && lista.length > LINHAS_INICIAIS ? (
    <Botao rotulo={todos ? 'Mostrar só os últimos' : `Mostrar todos (${lista.length})`} tipo="fantasma" aoTocar={() => setTodos((v) => !v)} />
  ) : null;

  return (
    <Cartao preencher style={style} titulo="Peso" periodo={dados && !periodo ? periodoDesdeOPrimeiro(dados.map((p) => p.data)) : undefined} descricao={daEquipe && !periodo ? 'Evolução do peso ao longo do tempo.' : undefined}
      aoLadoDoTitulo={periodo ? <DicaDeTexto rotulo="Sobre o peso" texto="Os registros de peso do período. A diferença de cada registro é contra o anterior; Desde o começo conta do primeiro de todos." /> : undefined}
      acoes={podeGravar ? <Botao ref={botaoRegistrar} rotulo="Registrar peso" tipo="acao" Icone={Plus} aoTocar={abrirRegistro} /> : null}>
      <View onLayout={aoMedir} style={estilos.corpo}>
      {erro && !semConexao ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {semConexao ? <Texto variante="suave">Sem conexão.</Texto> : null}
      {!dados && carregando ? <Esqueleto texto="Carregando pesos" cartoes={1} /> : null}
      {dados && dados.length === 0 ? <Texto variante="suave">Nenhum registro de peso.</Texto> : null}
      {todosOsRegistros.length > 0 && registros.length === 0 ? <VazioNoPeriodo texto="Nenhum registro de peso neste período." aoVerTudo={aoVerTudo} /> : null}
      {registros.length > 0 ? (daEquipe
        ? <ResumoDoPeso registros={ateOFim} meta={meta} linhaDaMeta={fraseDaMeta} />
        : <ResumoCurto registros={registros} meta={meta} legenda={fraseDaMeta} />) : null}
      {metaEmKg ? <Texto numerico>{metaEmKg}</Texto> : null}
      {aviso ? <Texto variante="suave">{aviso}</Texto> : null}
      {comAbas ? (
        <Abas abas={[{ valor: 'lista', rotulo: 'Lista' }, { valor: 'grafico', rotulo: 'Gráfico' }]} ativa={visao} aoMudar={setVisao} />
      ) : null}
      {ciclo.ativo ? (
        <Interruptor rotulo="Mostrar fases do ciclo" valor={preferencias.mostrarFasesDoCiclo}
          aoMudar={(mostrarFasesDoCiclo) => escolherPreferencia({ mostrarFasesDoCiclo })} />
      ) : null}
      {ladoALado ? (
        <View testID="peso-lado-a-lado" style={estilos.ladoALado}>
          <View style={[estilos.lista, { width: larguraNaFicha }]}>{tabela}{mostrarTodos}</View>
          <View style={estilos.grafico}>{grafico}</View>
        </View>
      ) : <>{grafico}{tabela}{mostrarTodos}</>}
      {erroSalvar && !registrando ? <MensagemErro texto={textoDoErro(erroSalvar)} /> : null}
      </View>
      {registrando && podeGravar ? (
        <Folha visivel titulo="Registrar peso" aoFechar={fecharRegistro} rodape={<>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fecharRegistro} />
          <Botao rotulo="Registrar" carregando={salvando} desabilitado={!dataIso || peso === null} motivo={!dataIso ? 'Informe uma data válida.' : 'Informe o peso.'} aoTocar={adicionar} />
        </>}>
          <View style={estilos.form}>
            <View style={estilos.campoData}>
              <CampoData rotulo="Data" nome="Data do peso" regra="REGISTRO" valor={data} aoMudar={setData} erro={campos.data} />
            </View>
            <View style={estilos.campo}>
              <CampoNumerico rotulo="Peso" sufixo="kg" valor={peso} aoMudar={setPeso} erro={campos.pesoKg} />
            </View>
          </View>
          <Campo rotulo="Observação (opcional)" valor={observacao} aoMudar={setObservacao} maxLength={300}
            ajuda="Só a equipe vê esta observação." />
          {erroSalvar && Object.keys(campos).length === 0 ? <MensagemErro texto={textoDoErro(erroSalvar)} /> : null}
        </Folha>
      ) : null}
      {podeGravar ? <PainelConfirmacao
        visivel={excluir !== null}
        titulo="Excluir este registro de peso?"
        mensagem={excluir ? `${dataParaTela(excluir.data)} · ${pesoComCasas(excluir.pesoKg)} kg` : undefined}
        rotuloConfirmar="Excluir"
        perigo
        aoConfirmar={confirmarExclusao}
        aoCancelar={() => setExcluir(null)}
      /> : null}
    </Cartao>
  );
}

/**
 * Resumo do Histórico do aluno: o último peso grande e, pequeno embaixo, "11/11 · ▼ −1,1 kg desde 16/06" (a variação
 * na cor da meta, `corDoTom`; o zero, "sem mudança", neutro). A partir de 3 registros, outra linha com o total desde o
 * primeiro ("▼ −2,4 kg desde 18/11"), elemento à parte para o leitor de tela. Com meta, a legenda "● Verde: no caminho da meta"
 * ao lado, uma vez: o ponto é sempre o verde, porque explica a cor e não diz como foi este registro. Textos de `resumoCurtoDoPeso`.
 */
function ResumoCurto({ registros, meta, legenda }: {
  registros: readonly RegistroPeso[];
  meta: MetaDoPeso | undefined;
  /** "Verde: no caminho da sua meta" (`linhaDaMeta`) vira o nome da legenda; `null` sem meta ou com um registro. */
  legenda: string | null;
}) {
  const { cores } = useTema();
  const r = resumoCurtoDoPeso(registros, meta);
  if (!r) return null;
  const variacao = (v: { seta: SetaDoPeso; texto: string; desde: string; tom: TomDoPeso }) => {
    const pintada = v.tom !== 'neutro';
    return (
      <>
        <Texto variante="pequeno" numerico cor={pintada ? corDoTom(v.tom, cores) : undefined} style={pintada ? estilos.negrito : null}>
          {v.seta === 'igual' ? v.texto : `${SETA_DO_PESO[v.seta]} ${v.texto}`}
        </Texto>
        <Texto variante="pequeno" numerico>{v.desde}</Texto>
      </>
    );
  };
  return (
    <View style={estilos.resumoCurto}>
      <View style={estilos.resumoValor}>
        <View style={estilos.resumoBloco} accessible accessibilityLabel={r.falado}>
          <Texto variante="destaque" numerico>{r.peso}</Texto>
          <View style={estilos.resumoLinha}>
            <Texto variante="pequeno" numerico>{r.variacao ? `${r.data} ·` : r.data}</Texto>
            {r.variacao ? variacao(r.variacao) : null}
          </View>
        </View>
        {r.comeco ? <View style={estilos.resumoLinha} accessible accessibilityLabel={r.comeco.falado}>{variacao(r.comeco)}</View> : null}
      </View>
      {legenda ? (
        <View style={estilos.legenda} accessible accessibilityLabel={legenda}>
          <View style={[estilos.ponto, { backgroundColor: cores.sucesso }]} />
          <Texto variante="pequeno">Verde: no caminho da meta</Texto>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // O mesmo vão do corpo do `Cartao`; cresce com ele quando o cartão é esticado pelo vizinho.
  corpo: { flexGrow: 1, gap: espaco(2) },
  ladoALado: { flexGrow: 1, flexDirection: 'row', alignItems: 'stretch', gap: VAO },
  lista: { flexShrink: 0, gap: espaco(1) },
  grafico: { flex: 1, minWidth: 0 },
  negrito: { fontFamily: fontes.negrito },
  direita: { textAlign: 'right' },
  data: { gap: 4 },
  dataEmLinha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: 2 },
  resumoCurto: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: espaco(2), rowGap: espaco(1) },
  resumoValor: { gap: 2, flexShrink: 1 },
  resumoBloco: { gap: 2 },
  resumoLinha: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 4 },
  legenda: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  form: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  campoData: { width: 190 },
  campo: { width: 150 },
});
