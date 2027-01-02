import { router, useLocalSearchParams } from 'expo-router';
import { Check, Droplet, FileDown, ShoppingCart } from 'lucide-react-native';
import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import type { AlergenosDaDieta, ConteudoDieta, Refeicao, VariacaoDaDieta, VersaoDetalhe } from '../api/tipos';
import { TEXTO_DA_DIETA_SEM_CONFERIR } from '../dominio/alergenos';
import { arranjoPrincipalComApoio, larguraDoApoioDaFaixa } from '../dominio/arranjoPrincipalComApoio';
import { corDaRefeicao } from '../dominio/corDaSerie';
import { algumItemComFibra, algumValorParcial, ehRotuloPadrao, MACROS as CHAVES_DOS_MACROS, normalizarDieta, opcaoDoTotalDoDia, somar, textoDaAgua, textoEscolhaDasOpcoes, totalDaOpcao, totalDoDia, type TotaisComFibra } from '../dominio/dieta';
import { ergogenicosPreenchidos } from '../dominio/ergogenicos';
import { valoresVisiveis, type ValoresVisiveis } from '../dominio/exibicaoDosValores';
import { dataCurta, dataParaTela, diaDaSemanaIso, inteiroComMilhar } from '../dominio/formatos';
import { nomeDaRefeicao, refeicaoComItens, refeicaoMarcada, travaDoDia } from '../dominio/marcacaoDaDieta';
import { telaLargaDoAluno } from '../dominio/telaLargaDoAluno';
import { textoSemMarcas } from '../dominio/textoFormatado';
import { duasColunasCom } from '../dominio/grade';
import { kcalDaAba, letraDoMarcador, tituloDaOpcao } from '../dominio/opcoesDaRefeicao';
import { refeicoesDoDia, textoDosDiasCurtos, variacaoDoDia, variacaoMostrada } from '../dominio/variacoesDaDieta';
import type { DadosPdfDieta } from '../pdf/pdfDieta';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { AlergenosNoAlto, AlertaDeAlergeno, ProvedorDeAlergenos } from '../ui/AlertaDeAlergeno';
import { AlvoDeRolagem } from '../ui/AlvoDeRolagem';
import { Botao } from '../ui/Botao';
import { BotaoMarcar } from '../ui/BotaoMarcar';
import { CabecalhoDeGrupo } from '../ui/CabecalhoDeGrupo';
import { Cartao } from '../ui/Cartao';
import { Alerta, Incompleto } from '../ui/Estados';
import { Escolha } from '../ui/Escolha';
import { Selo } from '../ui/Selo';
import { FolhaPdfDieta } from '../ui/FolhaPdfDieta';
import { Grade } from '../ui/Grade';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { AbasDasOpcoes } from '../ui/MarcadorDeOpcao';
import { NoPlano } from '../ui/NoPlano';
import { Texto } from '../ui/Texto';
import { NumeroAnimado } from '../ui/NumeroAnimado';
import { useRolagem } from '../ui/RolagemComTopo';
import { useFaixaDaTela } from '../ui/Tela';
import { AJUDA_DA_FIBRA_PARCIAL, AJUDA_DO_TOTAL_PARCIAL, FIBRA, fibraParcial, LegendaDosMacros, MACROS, macrosParciais, MarcaDoMacro, TotalParaLeitor, ValoresDaDieta, type ValoresComFibra } from '../ui/ValoresDaDieta';
import { useAluno } from '../offline/AlunoProvider';
import { MOTIVO_NA_PREVIA, useEmPrevia } from '../ui/emPrevia';
import { CartoesDosComplementos } from './CartoesDosComplementos';
import { DiaSemMarcacao } from './dieta/DiaDaDieta';
import { DietaComApoio } from './dieta/DietaComApoio';
import { ItemDaRefeicao } from './dieta/ItemDaRefeicao';
import { LembreteDoQueFaltou, rotuloDoCheckDaRefeicao } from './dieta/LembreteDoQueFaltou';
import { ResumoDoDiaMarcado } from './dieta/ResumoDoDiaMarcado';
import { useMarcacaoNaTela, type FonteDaMarcacao, type MarcacaoNaTela } from './dieta/useMarcacaoNaTela';
import { TotalDaRefeicaoComRespiro } from './dieta/TotalDaRefeicaoComRespiro';
import { ModoDePreparo } from './ModoDePreparo';
import { ObservacoesDaDieta, OrientacaoDaDieta } from './OrientacoesEObservacoesDaDieta';
import { ComecoDoRecado, RecadoDoTreinador } from './RecadoDoTreinador';
import { useHojeEmBrasilia } from './useDiaDeHoje';
import type { DietaSalva } from './useDietaDoAluno';

type Abertos = Record<'orientacoes' | 'observacoes', boolean>;

/**
 * Dentro do corpo de um cartão recolhível: o `Cartao` guarda o recolhido sozinho e desmonta o corpo ao recolher, então
 * montar = aberto e desmontar = recolhido. `useLayoutEffect` para a troca do estilo sair no mesmo quadro (sem salto).
 */
function AvisaAberto({ chave, definir }: { chave: keyof Abertos; definir: Dispatch<SetStateAction<Abertos>> }) {
  useLayoutEffect(() => {
    const marcar = (aberto: boolean) => definir((a) => (a[chave] === aberto ? a : { ...a, [chave]: aberto }));
    marcar(true);
    return () => marcar(false);
  }, [chave, definir]);
  return null;
}


/**
 * A dieta publicada do aluno (só leitura): título, orientações, total do dia, refeições com opções, medicação e
 * suplementação. Só por props: é a aba Dieta do aluno e a prévia do treinador ("Ver como o aluno", `previa`), que não têm
 * o `AlunoProvider`.
 *
 * `aguaNoCartao`: a meta de água desta dieta já está no cartão "Água de hoje" logo acima; a linha "Água: 3 L por dia" do
 * topo some para não repetir (31/10). Numa dieta de outra pasta, só para consulta, a linha continua.
 *
 * `previa`: "Baixar PDF" fica desabilitado e sem efeito (o PDF busca o peso do aluno); sem `aoBaixarPdf` o PDF também não
 * sai. "Lista de compras" chama `aoAbrirLista` (15/12: a prévia abre a lista dentro dela, sem rota); sem ele, na prévia
 * o botão fica desabilitado com o motivo e, fora dela, abre a rota do aluno. O resto é igual.
 *
 * `data` é o dia escolhido no seletor do topo (`dieta/DiaDaDieta`; sem ele, hoje). Dieta por dia da semana: abre na variação
 * daquele dia e o aluno troca à mão; total e refeições são os da variação mostrada. Sem variação, nada muda.
 *
 * `largo` (a aba Dieta e a folha do "Ver como o aluno", que mede a "tela" de celular dela e por isso fica empilhada): mede a própria área e, quando ela comporta
 * (`arranjoPrincipalComApoio` com o apoio da faixa da `Tela`: 380, 420 na larga, 440 na ultralarga; só na web, no nativo
 * empilha sempre), o desenho do PC (28/11, `aluno/dieta/DietaComApoio`): à direita o apoio, sem rolagem própria e fixo ao
 * rolar só quando cabe inteiro na janela, com "Lista de compras" e "Baixar PDF da dieta" lado a lado no topo, o Total do dia
 * e `lado` (a água do dia). Na principal, as refeições com o total com respiro numa grade POR LINHA, na ordem do dia (Café |
 * Lanche, Almoço | Lanche, Janta; ímpar = a última na largura toda, `ui/Grade` com `linhasDaGrade`; mesma linha, mesma
 * altura, com o total no pé do cartão, `rodape` da `Cartao`), em duas colunas da
 * faixa `larga` em diante e numa na `normal`; embaixo, na mesma régua, Orientações | Observações (abertas, recolhíveis) e
 * Suplementação | Medicação e ergogênicos (seção vazia some; sozinha na linha, a largura toda) e o plano no fim. Sem espaço,
 * a ordem do celular de sempre, com `lado` no topo e as refeições numa coluna.
 *
 * Fibra (28/11): sem nenhum item com fibra na dieta inteira (`algumItemComFibra`), nada de fibra nos itens, nos totais nem
 * na legenda; com algum, "Fibra —" nos que não têm, como antes.
 *
 * O que o aluno vê dos valores (D1 de 14/12, `exibicaoValores` da versão): "Sem kcal" tira a kcal de itens, totais, abas e
 * leitor (macros e fibra ficam); "Só quantidades" tira também macros, fibra, os totais (do dia e da refeição), a legenda e o
 * aviso de itens sem valor: sobram os alimentos e as quantidades. A prévia do treinador segue o mesmo modo.
 *
 * O título do plano não aparece (25/11): é o nome de trabalho do treinador ("Dieta de <aluno>", o da importação) e a tela
 * já se chama Dieta; o plano em uso e o período ficam no `SeletorPlano`, acima. Sem objetivo, água, início nem
 * profissional, o cartão do plano não aparece.
 *
 * Marcação por refeição (18/12, `aluno/dieta/useMarcacaoNaTela`): com a preferência ligada, o check no cabeçalho de cada
 * refeição (toque marca, toque de novo desmarca, sem aviso) e "✓ feita · 311 kcal" no título da marcada; os alimentos não têm
 * check. O resumo "Marcado hoje" no topo (no PC, no apoio) e, logo abaixo, o lembrete das refeições que faltaram (tocar no nome
 * rola até a refeição; `?refeicao=<uid>` no endereço, vindo do Início, também). Marca no dia escolhido ("Marcado em dd/mm" e
 * sem lembrete fora de hoje), só na dieta em uso: dieta de outra pasta, variação de outro dia da semana ou dia sem dieta
 * ficam sem marcação. Dia passado anterior ao início da dieta, ou já marcado com outra versão dela (`travaDoDia`), só mostra
 * (`DiaSemMarcacao`). Na prévia aparece tudo, desabilitado e zerado, sem lembrete (só a prévia não tem o `AlunoProvider`).
 */
export function DietaDoAluno(props: PropsDaDieta) {
  const emPrevia = useEmPrevia() || !!props.previa;
  const corpo = emPrevia ? <CorpoDaDieta {...props} previa fonte="previa" /> : <DietaComMarcacao {...props} />;
  // Os alertas vêm junto da dieta do aluno; na prévia do treinador (sem a prop), do provedor de quem a abriu.
  return props.alergenos === undefined ? corpo : (
    <ProvedorDeAlergenos dados={props.alergenos} falhou={props.semConferirAlergenos ? TEXTO_DA_DIETA_SEM_CONFERIR : null}>{corpo}</ProvedorDeAlergenos>
  );
}

/** A aba Dieta do aluno: a marcação vem do `AlunoProvider`; numa pasta escolhida para consulta, sem marcação (como a mobilidade). */
function DietaComMarcacao(props: PropsDaDieta) {
  const { marcacaoDaDieta, escolhida } = useAluno();
  // O lembrete do Início abre a Dieta já na refeição tocada.
  const { refeicao } = useLocalSearchParams<{ refeicao?: string }>();
  return <CorpoDaDieta {...props} fonte={escolhida ? null : marcacaoDaDieta} refeicaoPedida={typeof refeicao === 'string' ? refeicao : undefined} />;
}

interface PropsDaDieta {
  versao: VersaoDetalhe<ConteudoDieta>;
  salva: DietaSalva;
  alergenos?: AlergenosDaDieta | null;
  /** A dieta veio sem a informação de alérgenos (guardada antes dela): a tela diz que não conferiu. */
  semConferirAlergenos?: boolean;
  aguaNoCartao?: boolean;
  previa?: boolean;
  /** O dia escolhido (AAAA-MM-DD); sem ele, hoje. */
  data?: string;
  /** Abre a lista de compras no lugar da rota do aluno (o "Ver como o aluno"). */
  aoAbrirLista?: () => void;
  /** Gera o PDF (a tela do aluno monta o documento com o pacote); fora da prévia, sem ele o botão não aparece. */
  aoBaixarPdf?: (lista?: DadosPdfDieta['lista'], variacaoUid?: string | null) => Promise<void>;
  largo?: boolean;
  /** Com `largo`, a água do dia: logo depois do Total do dia no apoio (`noApoio`: botões na largura do cartão), ou no topo no desenho do celular. */
  lado?: (noApoio: boolean) => ReactNode;
}

function CorpoDaDieta({
  versao,
  salva,
  aguaNoCartao = false,
  previa = false,
  data: dataEscolhida,
  aoAbrirLista,
  aoBaixarPdf,
  largo = false,
  lado,
  fonte,
  refeicaoPedida,
}: PropsDaDieta & { fonte: FonteDaMarcacao; refeicaoPedida?: string }) {
  const { cores } = useTema();
  const [folhaPdf, setFolhaPdf] = useState(false);
  const [area, setArea] = useState<number | null>(null);
  const [abertos, setAbertos] = useState<Abertos>({ orientacoes: true, observacoes: true });
  const faixa = useFaixaDaTela();
  const c = normalizarDieta(versao.conteudo);
  const hoje = useHojeEmBrasilia();
  const data = dataEscolhida ?? hoje;
  const quando = data === hoje ? null : dataCurta(data);
  const dia = diaDaSemanaIso(data);
  // Nulo = seguir o dia; a escolhida que sumiu (outra versão) ou feita noutra data também volta para a do dia.
  const [escolha, setEscolha] = useState<{ uid: string; data: string } | null>(null);
  const escolhidaUid = escolha?.data === data ? escolha.uid : null;
  const doDia = variacaoDoDia(c, dia);
  const mostrada = variacaoMostrada(c, escolhidaUid, dia);
  // Com variações e sem nenhuma para mostrar: dia sem dieta marcada (publicável); não mostra refeições de outro dia.
  const semDietaHoje = c.variacoes.length > 0 && !mostrada;
  const refeicoes = mostrada ? mostrada.refeicoes : semDietaHoje ? [] : c.refeicoes;
  const totais = totalDoDia(refeicoes);
  // Lido da versão como veio: o modo é da dieta inteira e vale também na prévia (`dietaDaPrevia` o leva).
  const visiveis = valoresVisiveis(versao.conteudo.exibicaoValores);
  const comFibra = visiveis.fibra && algumItemComFibra(c);
  // Marca só a dieta do dia: a variação de outro dia, escolhida à mão, gravaria as refeições dela neste.
  const doDiaNaTela = !semDietaHoje && (c.variacoes.length === 0 || (!!mostrada && mostrada.uid === doDia?.uid));
  // Sem marcação nesta tela (desligada ou pasta de consulta), não há o que travar.
  const registro = fonte && fonte !== 'previa' && fonte.ativa ? fonte.diaDaMarcacao(data) : null;
  const trava = registro || fonte === 'previa'
    ? travaDoDia(registro ?? { data, refeicoesMarcadas: [], refeicoes: [] }, hoje, versao.inicio, refeicoesDoDia(c, dia))
    : null;
  const marcacao = useMarcacaoNaTela(fonte, refeicoes, doDiaNaTela && refeicoes.length > 0 && !trava, data);
  const resumoDaMarcacao = trava ? (
    <DiaSemMarcacao trava={trava} data={data} inicio={versao.inicio} registro={registro} comKcal={visiveis.kcal} />
  ) : marcacao ? (
    <ResumoDoDiaMarcado refeicoes={refeicoes} marcadas={marcacao.marcadas} visiveis={visiveis} previa={marcacao.previa} quando={quando} />
  ) : null;
  const { rolarAte } = useRolagem();
  const lembrete = marcacao ? (
    <LembreteDoQueFaltou faltas={marcacao.faltas} comKcal={visiveis.kcal} aoIrPara={(f) => rolarAte([alvoDaRefeicao(f.refeicaoUid)])}
      aoMarcar={(f) => { const r = refeicoes.find((x) => x.uid === f.refeicaoUid); if (r) marcacao.alternar(r); }} />
  ) : null;
  // Vindo do Início (`?refeicao=`): rola até a refeição uma vez, depois de a área ser medida (na web larga o arranjo muda).
  const rolouPara = useRef<string | null>(null);
  const prontaPara = !!refeicaoPedida && refeicoes.some((r) => r.uid === refeicaoPedida) && (!largo || Platform.OS !== 'web' || area !== null);
  useEffect(() => {
    if (!prontaPara || !refeicaoPedida || rolouPara.current === refeicaoPedida) return;
    rolouPara.current = refeicaoPedida;
    rolarAte([alvoDaRefeicao(refeicaoPedida)]);
  }, [prontaPara, refeicaoPedida, rolarAte]);
  const ergogenicos = ergogenicosPreenchidos(c.ergogenicos);
  // O início é o do período (22/12, o da pasta), não a antiga data de início da dieta.
  const inicioEProfissional = [versao.inicio ? `Início: ${dataParaTela(versao.inicio)}` : null, c.profissional].filter(Boolean).join(' · ');

  const selo = salva ? <Selo texto={salva === 'servidorFora' ? 'Servidor indisponível — mostrando a última versão salva' : 'Sem conexão — mostrando a última versão salva'} tipo="neutro" /> : null;
  const agua = aguaNoCartao ? null : textoDaAgua(c.aguaLitros);
  const plano = c.objetivo || agua || inicioEProfissional ? (
    <Cartao>
      {c.objetivo ? <Texto numerico>Objetivo: {c.objetivo}</Texto> : null}
      {agua ? (
        <View style={estilos.agua}>
          <Droplet size={20} color={cores.texto} />
          <Texto numerico style={estilos.forte}>Água: {agua}</Texto>
        </View>
      ) : null}
      {inicioEProfissional ? <Texto numerico variante="suave">{inicioEProfissional}</Texto> : null}
    </Cartao>
  ) : null;
  // Orientações e observações recolhíveis: fechadas no celular (logo abaixo do plano), abertas no PC (embaixo das refeições).
  // Lado a lado (PC), só a aberta estica até a altura da linha; a recolhida fica com a altura própria (Gustavo, 28/11).
  const orientacoes = (recolhido: boolean, esticar = false) => (c.orientacoes.length ? (
    <Cartao key="orientacoes" titulo="Orientações" recolhivel recolhido={recolhido} resumoFechado={<ComecoDoRecado texto={textoSemMarcas(c.orientacoes.map((o) => [o.titulo, o.texto].filter(Boolean).join(': ')).join('\n'))} />} style={esticar && abertos.orientacoes ? estilos.esticado : undefined}>
      {esticar ? <AvisaAberto chave="orientacoes" definir={setAbertos} /> : null}
      {c.orientacoes.map((o, i) => <OrientacaoDaDieta key={i} orientacao={o} />)}
    </Cartao>
  ) : null);
  const observacoes = (recolhido: boolean, esticar = false) => (c.observacoes ? (
    <Cartao key="observacoes" titulo="Observações" recolhivel recolhido={recolhido} resumoFechado={<ComecoDoRecado texto={textoSemMarcas(c.observacoes)} />} style={esticar && abertos.observacoes ? estilos.esticado : undefined}>
      {esticar ? <AvisaAberto chave="observacoes" definir={setAbertos} /> : null}
      <ObservacoesDaDieta texto={c.observacoes} />
    </Cartao>
  ) : null);
  const irParaALista = aoAbrirLista ?? (() => { if (!previa) router.push('/aluno/lista-de-compras'); });
  const listaSemSaida = previa && !aoAbrirLista;
  const listaDeCompras = <Botao rotulo="Lista de compras" tipo="secundario" cheio Icone={ShoppingCart} desabilitado={listaSemSaida} motivo={listaSemSaida ? MOTIVO_NA_PREVIA : undefined} aoTocar={irParaALista} />;
  const variacao = c.variacoes.length > 0 ? (
    <VariacaoDoDia variacoes={c.variacoes} mostrada={mostrada} doDia={doDia} quando={quando}
      aoEscolher={(uid) => setEscolha(uid === doDia?.uid ? null : { uid, data })} />
  ) : null;
  const opcaoDoTotal = opcaoDoTotalDoDia(refeicoes);
  // "Só quantidades": sem total do dia. "Sem kcal": o aviso de itens sem valor olha só os macros (a kcal faltando não vaza).
  const semValorNoTotal = visiveis.kcal ? CHAVES_DOS_MACROS.some((m) => totais[m] === null) : MACROS.some((m) => totais[m.chave] === null);
  const total = semDietaHoje || !visiveis.macros ? null : (
    <Cartao titulo="Total do dia" descricao={opcaoDoTotal.padrao ? `Soma da ${opcaoDoTotal.nome} de cada refeição.` : `Soma · ${opcaoDoTotal.nome} de cada refeição.`}>
      <TotalDoDia totais={totais} comFibra={comFibra} semKcal={!visiveis.kcal} />
      <LegendaDosMacros fibra={comFibra} />
      {/* Só os macros e a kcal: a fibra é opcional e nula não deixa o total incompleto. */}
      {semValorNoTotal ? <Incompleto texto="Há itens sem valor nutricional informado; o total não os soma." /> : null}
    </Cartao>
  );
  const cartoesDasRefeicoes = (respiro: boolean) =>
    refeicoes.map((r, i) => <CartaoRefeicaoAluno key={r.uid} refeicao={r} indice={i} respiro={respiro} comFibra={comFibra} visiveis={visiveis} marcacao={marcacao} />);
  // Aba Dieta: uma coluna na ordem do dia. A prévia do treinador mantém a grade de sempre.
  const listaDeRefeicoes = () => (!refeicoes.length ? null : largo ? (
    <View style={estilos.refeicoes}>{cartoesDasRefeicoes(false)}</View>
  ) : (
    <Grade gap={espaco(2)} colunas={duasColunasCom(360, espaco(2))} alinhar="inicio">{cartoesDasRefeicoes(false)}</Grade>
  ));
  const complementos = <CartoesDosComplementos ergogenicos={ergogenicos} suplementacao={c.suplementacao} />;
  const botaoPdf = (noApoio: boolean) => (previa || aoBaixarPdf ? (
    <NoPlano funcionalidade="PDF"><Botao rotulo="Baixar PDF da dieta" tipo="secundario" cheio={!noApoio} style={noApoio ? estilos.metade : undefined} Icone={FileDown} desabilitado={previa} motivo={previa ? MOTIVO_NA_PREVIA : undefined} aoTocar={() => { if (!previa) setFolhaPdf(true); }} /></NoPlano>
  ) : null);
  const folha = previa || !aoBaixarPdf ? null : <FolhaPdfDieta visivel={folhaPdf} aoFechar={() => setFolhaPdf(false)} conteudo={c} versao={versao.numero} aoBaixar={aoBaixarPdf} />;

  const pilhaDoCelular = (
    <>
      {selo}
      <AlergenosNoAlto />
      {plano}
      {orientacoes(true)}
      {observacoes(true)}
      {listaDeCompras}
      {variacao}
      {total}
      {listaDeRefeicoes()}
      {complementos}
      {botaoPdf(false)}
    </>
  );
  if (largo) {
    // A largura do apoio vem da faixa da `Tela` (a régua do treinador), não da área da dieta; a mesma decide o lado a lado.
    // No nativo a dieta empilha sempre (sem coluna fixa ao rolar): só a web mede a área.
    const largura = larguraDoApoioDaFaixa(faixa);
    const ladoALado = arranjoPrincipalComApoio(Platform.OS === 'web' ? area : null, true, largura) === 'lado';
    // Duas colunas da faixa larga em diante; na normal a principal (~580 px) não comporta dois cartões legíveis.
    const colunas = telaLargaDoAluno(faixa) ? 2 : 1;
    // Grade por linha, na ordem de leitura (Café | Lanche, Almoço | Lanche, ...); com número ímpar a última fica na largura
    // toda (`linhasDaGrade`: 5 em 2 = 2, 2, 1). Os cartões da mesma linha têm a mesma altura (Gustavo, 28/11): a linha
    // estica as células e o cartão cresce até o fim dela; na refeição o total fica no rodapé (`marginTop: 'auto'` da
    // `Cartao`), na mesma base do vizinho, e a sobra fica entre os itens e o total.
    const emLinhas = (pecas: ReactNode[]) => (pecas.some(Boolean) ? (
      <Grade gap={espaco(2)} colunas={() => colunas} ultimaLinha="esticar">{pecas}</Grade>
    ) : null);
    // Cada par numa linha própria: seção vazia some e a que sobra ocupa a linha inteira.
    const textos = emLinhas([orientacoes(false, true), observacoes(false, true)]);
    const suplementosEMedicacao = emLinhas([
      c.suplementacao.length ? <CartoesDosComplementos key="suplementacao" ergogenicos={[]} suplementacao={c.suplementacao} esticar /> : null,
      ergogenicos.length ? <CartoesDosComplementos key="medicacao" ergogenicos={ergogenicos} suplementacao={[]} esticar /> : null,
    ]);
    const principal = (
      <>
        {selo}
        <AlergenosNoAlto />
        {variacao}
        {emLinhas(refeicoes.map((r, i) => <CartaoRefeicaoAluno key={r.uid} refeicao={r} indice={i} respiro comFibra={comFibra} visiveis={visiveis} marcacao={marcacao} />))}
        {textos || suplementosEMedicacao ? <View style={estilos.refeicoes}>{textos}{suplementosEMedicacao}</View> : null}
        {plano}
      </>
    );
    const apoio = (
      <>
        {/* As duas ações lado a lado, dividindo a largura (o rótulo quebra em duas linhas antes de empurrar o vizinho). */}
        <LinhaDeAcoes>
          <Botao rotulo="Lista de compras" tipo="acao" Icone={ShoppingCart} style={estilos.metade} desabilitado={listaSemSaida} motivo={listaSemSaida ? MOTIVO_NA_PREVIA : undefined} aoTocar={irParaALista} />
          {botaoPdf(true)}
        </LinhaDeAcoes>
        {resumoDaMarcacao}
        {lembrete}
        {total}
        {lado?.(true)}
      </>
    );
    return (
      // O vão é o da `Tela` (24), o mesmo de quando os blocos ficam soltos nela; a folha do PDF fica fora dos dois ramos.
      <View onLayout={(e) => setArea(e.nativeEvent.layout.width)} style={estilos.pilha}>
        {ladoALado ? <DietaComApoio largura={largura} principal={principal} apoio={apoio} /> : <>{resumoDaMarcacao}{lembrete}{lado?.(false)}{pilhaDoCelular}</>}
        {folha}
      </View>
    );
  }
  return <>{resumoDaMarcacao}{lembrete}{pilhaDoCelular}{folha}</>;
}

/**
 * Refeição da dieta do aluno (Frente G, D14): uma barra na cor da refeição (pela ordem no dia) e, em cada item, a
 * quantidade e a unidade numa etiqueta grande à direita, na mesma cor. Só apresentação: a cor identifica a refeição, não
 * diz status, e a quantidade é a que o treinador escreveu (sem quantidade, "—").
 */
function CartaoRefeicaoAluno({ refeicao, indice, respiro, comFibra, visiveis, marcacao }: {
  refeicao: Refeicao; indice: number; respiro: boolean; comFibra: boolean; visiveis: ValoresVisiveis; marcacao: MarcacaoNaTela | null;
}) {
  const { cores, identificacao } = useTema();
  const cor = identificacao[corDaRefeicao(indice)];
  const nome = nomeDaRefeicao(refeicao, indice + 1);
  // Nula = a aba que o aluno não tocou: abre na primeira opção.
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const ativa = escolhida ?? 0;
  const opcao = refeicao.opcoes[Math.min(ativa, refeicao.opcoes.length - 1)];
  const valores = (itens: Refeicao['opcoes'][number]['itens']) => semFibraSeNaoHa(somar(itens), comFibra);
  const escolha = textoEscolhaDasOpcoes(refeicao.opcoes.map((o) => o.rotulo));
  const rotuloDoTotal = refeicao.opcoes.length > 1 && opcao ? totalDaOpcao(opcao.rotulo) : 'Total';
  // PC (`respiro`): o cartão cresce até a altura da linha da grade e o total vai no rodapé, preso à base (a sobra fica entre
  // os itens e o total, nunca depois dele); o modo de preparo, que vinha depois do total, sobe para antes dele.
  const semKcal = !visiveis.kcal;
  // Sem macros ("Só quantidades") não há total da refeição; a aba sem kcal diz só "vazia" na opção sem item.
  const comTotal = visiveis.macros ? opcao : undefined;
  const detalheDaAba = (o: Refeicao['opcoes'][number]) => (visiveis.kcal ? kcalDaAba(o) : o.itens.length ? null : kcalDaAba(o));
  const totalComRespiro = comTotal && respiro ? <TotalDaRefeicaoComRespiro rotulo={rotuloDoTotal} totais={valores(comTotal.itens)} semKcal={semKcal} /> : undefined;
  const marcada = marcacao ? refeicaoMarcada(marcacao.marcadas, refeicao.uid) : undefined;
  // "✓ feita · 311 kcal": a kcal gravada na marcação, só quando o modo mostra kcal (e a refeição tinha kcal).
  const kcalMarcada = visiveis.kcal && marcada?.kcal != null ? ` · ${inteiroComMilhar(Math.round(marcada.kcal))} kcal` : '';
  const selo = marcada ? { texto: `feita${kcalMarcada}`, tipo: 'sucesso' as const, Icone: Check } : undefined;
  // O check da refeição, à direita do título (também no celular, `acoesJuntas`); refeição sem alimento não marca.
  const check = marcacao && refeicaoComItens(refeicao) ? (
    <BotaoMarcar compacto feito={!!marcada} agora={!!marcada} rotulo={rotuloDoCheckDaRefeicao(nome)}
      desabilitado={marcacao.previa} aoTocar={() => marcacao.alternar(refeicao)} />
  ) : undefined;
  return (
    <AlvoDeRolagem chave={alvoDaRefeicao(refeicao.uid)} style={respiro ? estilos.esticado : undefined}>
      <Cartao
        style={[{ borderLeftWidth: BARRA_DA_REFEICAO, borderLeftColor: cor.cor }, respiro && estilos.esticado]}
        rodape={totalComRespiro}
        cabecalho={
          // A12 (também na web larga, Gustavo 26/11): o nome da refeição é o título; o horário vem embaixo, com o nome dele.
          <CabecalhoDeGrupo titulo={nome} contagens={refeicao.horario ? <Texto numerico>{`Horário: ${refeicao.horario}`}</Texto> : undefined} selo={selo} acoes={check} acoesJuntas />
        }>
        <RecadoDoTreinador texto={refeicao.observacao} />
        {/* Opções são alternativas: o aluno escolhe uma, e os itens de opções diferentes não se somam. */}
        {escolha ? (
          <View style={[estilos.escolha, { backgroundColor: cores.superficie3, borderLeftColor: cores.bordaCampo }]}>
            <Texto numerico style={estilos.forte} cor={cores.texto}>{escolha}</Texto>
            {visiveis.macros ? <Texto>As opções não se somam: o total do dia conta só {ehRotuloPadrao(refeicao.opcoes[0]?.rotulo ?? 'A') ? 'a opção A' : 'a primeira opção'}.</Texto> : null}
          </View>
        ) : null}
        {/* As mesmas abas do editor (círculo com a letra, preenchido na aberta, e a kcal ou "vazia" em texto secundário), sem o
            "+ Nova opção" nem o ⋯; com uma opção só, sem abas (não há o que escolher). Os itens vêm logo abaixo. */}
        {refeicao.opcoes.length > 1 ? (
          <AbasDasOpcoes
            rotulo={`Opções de ${nome}`}
            abas={refeicao.opcoes.map((o, i) => {
              const detalhe = detalheDaAba(o);
              return {
                valor: String(i), letra: letraDoMarcador(o.rotulo), titulo: tituloDaOpcao(o), rotuloAcessivel: detalhe ? `${tituloDaOpcao(o)}, ${detalhe}` : tituloDaOpcao(o),
                detalhe: detalhe ? <Texto variante="suave" numerico={o.itens.length > 0}>{detalhe}</Texto> : undefined,
              };
            })}
            aberta={String(Math.min(ativa, refeicao.opcoes.length - 1))}
            aoAbrir={(v) => setEscolhida(Number(v))}
          />
        ) : null}
        {/* O prato (a opção): com um item só, o aviso dele já diz tudo. */}
        {opcao && opcao.itens.length > 1 ? <AlertaDeAlergeno itens={opcao.itens} /> : null}
        {opcao?.itens.map((i) => (
          <ItemDaRefeicao key={i.uid} item={i} cor={cor} visiveis={visiveis} valores={valores([i])} />
        ))}
        {respiro ? <ModoDePreparo texto={refeicao.modoDePreparo} /> : null}
        {respiro ? null : comTotal ? (
          <View style={[estilos.totalDaRefeicao, { borderColor: cores.bordaCampo }]} role="group" aria-label={rotuloDoTotal}>
            {/* O leitor ouve rótulo e valores numa frase só; o que se vê fica escondido dele. */}
            <TotalParaLeitor rotulo={rotuloDoTotal} totais={valores(comTotal.itens)} semKcal={semKcal} />
            <Texto numerico style={estilos.forte} cor={cores.texto} aria-hidden>{rotuloDoTotal}</Texto>
            <View aria-hidden><ValoresDaDieta totais={valores(comTotal.itens)} forte inicio semKcal={semKcal} /></View>
          </View>
        ) : null}
        {respiro ? null : <ModoDePreparo texto={refeicao.modoDePreparo} />}
      </Cartao>
    </AlvoDeRolagem>
  );
}


/**
 * Qual variação o aluno está vendo: "Hoje: <nome>" (fora de hoje, "Em dd/mm: <nome>") quando é a do dia, senão o nome e os
 * dias dela (e qual é a do dia). Troca à mão pelos chips (com ✓, "· hoje" ou "· dd/mm" na do dia); tocar nela volta a segui-la. Dia sem dieta marcada (o
 * "dia de descanso", publicável) não mostra variação nenhuma: diz "Sem dieta marcada para hoje" e deixa os chips para ver
 * as outras (`mostrada` nula); escolhida uma, mostra e avisa que hoje não tem.
 */
function VariacaoDoDia({ variacoes, mostrada, doDia, quando, aoEscolher }: {
  variacoes: VariacaoDaDieta[]; mostrada: VariacaoDaDieta | null; doDia: VariacaoDaDieta | null;
  /** "dd/mm" quando o dia aberto não é hoje. */
  quando: string | null;
  aoEscolher: (uid: string) => void;
}) {
  const nome = (v: VariacaoDaDieta) => v.rotulo.trim() || 'Variação sem nome';
  const ehDoDia = !!mostrada && doDia?.uid === mostrada.uid;
  const dias = mostrada ? `Vale em ${textoDosDiasCurtos(mostrada.dias)}.` : '';
  const titulo = !mostrada ? `Sem dieta marcada para ${quando ?? 'hoje'}` : ehDoDia ? `${quando ? `Em ${quando}` : 'Hoje'}: ${nome(mostrada)}` : nome(mostrada);
  const descricao = !mostrada ? 'Se quiser, veja a dieta de outro dia abaixo.' : ehDoDia || !doDia ? dias : `${dias} ${quando ?? 'Hoje'} é dia de ${nome(doDia)}.`;
  return (
    <Cartao titulo={titulo} descricao={descricao}>
      {mostrada && !doDia ? <Alerta tom="atencao" texto={`Sem dieta marcada para ${quando ?? 'hoje'}. Esta é a dieta de outro dia.`} /> : null}
      {variacoes.length > 1 || !mostrada ? (
        <Escolha chips rotulo="Ver a dieta de" valor={mostrada?.uid ?? ''} aoMudar={aoEscolher}
          opcoes={variacoes.map((v) => ({ valor: v.uid, rotulo: v.uid === doDia?.uid ? `${nome(v)} · ${quando ?? 'hoje'}` : nome(v) }))} />
      ) : null}
    </Cartao>
  );
}

/**
 * Total do dia: kcal em destaque na cor do texto e, por macro, a marca de cor da peça única (`ui/ValoresDaDieta`, a mesma do
 * editor) com o valor e o nome por extenso ("—" sem valor). A fibra vem depois, com a marca dela e o texto neutro, "Fibra —"
 * sem valor (Gustavo, 25/11), com "(parcial)" e a ajuda quando algum item não a tem (a kcal e os macros também, 01/12); sem nenhum item com fibra na dieta
 * (`comFibra` falso, 28/11), a fibra não aparece. `semKcal` ("Sem kcal", D1 de 14/12): os macros sem a kcal em destaque.
 */
function TotalDoDia({ totais, comFibra, semKcal }: { totais: TotaisComFibra; comFibra: boolean; semKcal: boolean }) {
  const parcial = comFibra && fibraParcial(totais);
  return (
    <View style={estilos.totalDoDia}>
      {semKcal ? null : <NumeroAnimado valor={totais.kcal} variante="destaque" sufixo={` kcal${totais.parcial.kcal ? ' (parcial)' : ''}`} />}
      <View style={estilos.macros}>
        {MACROS.map((m) => (
          <View key={m.chave} style={estilos.macro}>
            <MarcaDoMacro cor={m.cor} />
            {totais[m.chave] === null ? (
              <Texto numerico>{`${m.nome} —`}</Texto>
            ) : (
              <NumeroAnimado valor={totais[m.chave]} casas={1} sufixo={` g de ${m.nome.toLowerCase()}${totais.parcial[m.chave] ? ' (parcial)' : ''}`} />
            )}
          </View>
        ))}
        {comFibra ? (
          <View style={estilos.macro}>
            <MarcaDoMacro cor={FIBRA.cor} />
            {totais.fibra === null ? (
              <Texto numerico>Fibra —</Texto>
            ) : (
              <NumeroAnimado valor={totais.fibra} casas={1} sufixo={` g de fibra${parcial ? ' (parcial)' : ''}`} />
            )}
          </View>
        ) : null}
      </View>
      {(semKcal ? macrosParciais(totais) : algumValorParcial(totais)) ? <Texto variante="pequeno">{AJUDA_DO_TOTAL_PARCIAL}</Texto> : null}
      {parcial ? <Texto variante="pequeno">{AJUDA_DA_FIBRA_PARCIAL}</Texto> : null}
    </View>
  );
}

/** Sem fibra na dieta inteira, os valores não a trazem (`undefined` = a peça não fala dela; `null` seria "Fibra —"). */
const semFibraSeNaoHa = (t: TotaisComFibra, comFibra: boolean): ValoresComFibra => (comFibra ? t : { ...t, fibra: undefined });

/** Destino da rolagem de cada refeição (o nome tocado no lembrete). */
const alvoDaRefeicao = (uid: string) => `refeicao-${uid}`;

/** Barra lateral da refeição, como a do tipo de série (D10). */
const BARRA_DA_REFEICAO = 6;

const estilos = StyleSheet.create({
  pilha: { gap: espaco(3) },
  refeicoes: { gap: espaco(2) },
  // Ações do apoio dividindo a linha; mesma altura quando um rótulo quebra em duas linhas.
  metade: { flexGrow: 1, flexBasis: 0, minWidth: 0, alignSelf: 'stretch' },
  // Cartão da grade do PC: cresce até a altura da linha (a célula já estica com ela).
  esticado: { flexGrow: 1 },
  agua: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  total: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(0.5) },
  textoTotal: { fontFamily: fontes.semi, fontSize: 16 },
  forte: { fontFamily: fontes.semi },
  escolha: { borderRadius: RAIO, borderLeftWidth: 3, paddingVertical: espaco(1), paddingHorizontal: espaco(1.25), gap: 2 },
  totalDaRefeicao: { borderTopWidth: 1, paddingTop: espaco(1), marginTop: espaco(0.5), gap: espaco(0.5) },
  totalDoDia: { gap: espaco(1) },
  macros: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(0.75) },
  macro: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
});
