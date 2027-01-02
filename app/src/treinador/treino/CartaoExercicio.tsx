import { ArrowLeftRight, BookPlus, CalendarDays, ChevronDown, ChevronUp, Ellipsis, NotebookTabs, Save, Trash2, Unlink } from 'lucide-react-native';
import { useContext, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AlertaDeCuidado } from '../../ui/AlertaDeCuidado';
import type { AlternativaDeExercicio, Configuracao, ExercicioPlano, MedidaDeCardio, VideoProprio } from '../../api/tipos';
import { descreverSeries } from '../../dominio/agrupamento';
import { resumoDosExtras } from '../../dominio/camposDaSerie';
import { linhaDoExercicio } from '../../dominio/inspetorDoTreino';
import { blocoContinuo, erroDoBloco, resumoDaLista } from '../../dominio/cardio';
import { MODALIDADES } from '../../dominio/modalidades';
import { erroDaCadencia, erroDaIsometria, normalizarCadencia, temCadenciaEIsometria, textoExecucao } from '../../dominio/execucaoDoExercicio';
import type { DestinoDoMover } from '../../dominio/moverParaOutraSessao';
import type { Problemas } from '../../dominio/validacaoDeSerie';
import { EXERCICIO_SEM_NOME } from '../../dominio/validacaoDoTreino';
import { erroDoVideo } from '../../dominio/video';
import { errosDoPerfil, linhaDoPerfilDoExercicio } from '../../dominio/perfilDeResistencia';
import { useTema } from '../../tema/TemaProvider';
import { BORDA_BLOCO, espaco, LARGURA_MENU_LATERAL, LARGURA_TEXTO_CORRIDO, LINHA_DA_FAIXA, RAIO } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { DemonstracaoDoExercicio } from '../../ui/DemonstracaoDoExercicio';
import { Divisor } from '../../ui/Divisor';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { acoesDeMover } from '../acoesDeMover';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { AlternativasDoExercicio } from './AlternativasDoExercicio';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { BotaoDeInfo, Explicacao } from './BotaoDeAbrir';
import { EditorDoCardio } from './EditorDoCardio';
import { EditorSeries } from './EditorSeries';
import { DadosDoExercicioEmLeitura, temDadosDoExercicio } from './ExercicioEmLeitura';
import { ForaDaBiblioteca, O_QUE_E_O_PERFIL, PerfilDoExercicio } from './PerfilDeResistencia';
import { SeriesEmLeitura } from './SeriesEmLeitura';
import { ContextoDosBlocosNovos } from './blocosNovos';
import { estadoDoExercicio } from './estadoDoExercicio';

export interface PropsDoCartaoExercicio {
  exercicio: ExercicioPlano;
  posicao: number;
  total: number;
  aberto: boolean;
  /** Na coluna do inspetor: o cartão cresce até a base da linha (como `preencher` da refeição), com as séries recolhidas. */
  preencher?: boolean;
  comProblema: boolean;
  config: Configuracao | null;
  /** Problemas do exercício que não são de uma série (`nome`, `videoUrl`, `cadencia`, `isometriaSegundos`): chave relativa a ele. */
  erros?: Problemas;
  /** O exercício é de um grupo: oferece "Tirar do grupo". */
  noGrupo?: boolean;
  /** `false` quando o descanso do grupo substitui o descanso de cada série. */
  descansoPorSerie?: boolean;
  /** Abre e fecha o corpo; sem ele (o inspetor do PC, sempre aberto) o título não é botão e não há seta. */
  aoAbrir?: () => void;
  aoMudar: (e: ExercicioPlano) => void;
  aoMover: (delta: -1 | 1) => void;
  /** "Mover para…" do ⋯: o mesmo soltar do arraste; `nomes` diz quem está em cada posição. */
  aoMoverPara?: (para: number) => void;
  nomes?: readonly string[];
  aoRemover: () => void;
  aoTirarDoGrupo?: () => void;
  aoEscolherDaBiblioteca: () => void;
  aoUsarReceita: () => void;
  aoSalvarReceita: () => void;
  /** Alternativas de troca do dia: abre a folha da biblioteca e pede a troca em todas as sessões. Sem os dois, o bloco não aparece. */
  aoAdicionarAlternativa?: () => void;
  aoTrocarEmTodas?: (alternativa: AlternativaDeExercicio) => void;
  /** Aba de séries aberta (uid de uma série do grupo) e a troca dela: o editor guarda uma por exercício (D8). */
  grupoAbertoUid?: string | null;
  aoAbrirGrupo?: (serieUid: string | null) => void;
  /** Imagem do exercício na biblioteca (nulo = fora dela ou sem imagem). */
  demonstracao?: { imagens: string[]; imagemPropriaEm: string | null; videoProprio?: VideoProprio | null } | null;
  /** Grupo muscular do exercício na biblioteca (etiqueta ao lado do nome); nulo fora dela. */
  grupoMuscular?: string | null;
  /** Cardio: as medidas que a biblioteca marcou (D12); nulo = cardio manual ou exercício antigo, mostra as duas. */
  medidasDeCardio?: MedidaDeCardio[] | null;
  /** Alça de arrastar (`ui/ArrasteDaLista`) no começo do topo, no cartão empilhado. */
  alca?: ReactNode;
  /** "Mover para outra sessão" no ⋯ (R1128-C11): as sessões do plano, a atual desabilitada; sem eles a ação não aparece. */
  destinos?: DestinoDoMover[];
  aoMoverParaSessao?: (sessao: number) => void;
  /**
   * "Adicionar à biblioteca" do exercício fora dela (D6): o editor abre a `FolhaAdicionarNaBiblioteca`. Sem ele (sem
   * `BIBLIOTECA_ALTERAR` ou só leitura) o botão não aparece.
   */
  aoAdicionarNaBiblioteca?: () => void;
  /**
   * Visualização (o editor em leitura, 14/12): o mesmo cartão sem Trocar, ⋯, Excluir nem o selo da situação; as instruções
   * em texto e as séries na mesma tabela, abrindo cada linha com os valores (`SeriesEmLeitura`).
   */
  leitura?: boolean;
  /**
   * Com `leitura` ("Prescrição no envio", 29/12): as séries sem nada a abrir (`SeriesEmLeitura direta`), sem o "Sem
   * instruções." e com o resumo também no cartão aberto que fecha.
   */
  direta?: boolean;
}

/**
 * Exercício da sessão: fechado mostra o resumo das séries; aberto edita tudo. Sem modalidade, "Carga do exercício" nem
 * "Progressão de carga" (04/11, C08): a musculação aceita carga e progride; o cardio nasce do "+ Adicionar cardio" da
 * sessão e tem a prescrição própria.
 */
/** Id no DOM (web) do topo do cartão: o "Exercício aberto" o traz para baixo da barra grudada. */
export const idDoExercicio = (uid: string) => `exercicio-${uid}`;

export function CartaoExercicio(p: PropsDoCartaoExercicio) {
  const { cores, bordas } = useTema();
  const largo = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const e = p.exercicio;
  const erros = p.erros ?? {};
  const cardio = e.modalidade === 'CARDIO';
  // Cadência, isometria e alternativas de troca são da musculação (R1128-C13): o cardio fica com nome, vídeo e observação.
  const comExecucao = temCadenciaEIsometria(e);
  const unidade = useUnidadeDeCarga();
  // Cardio: um resumo só, o da lista ("SIT · 6 × 30 s · ~25 min", "2 blocos · ~30 min"); cada série é um bloco (D1).
  const resumoDoCardio = cardio ? resumoDaLista(e.series.map((s) => s.cardio ?? blocoContinuo())) : null;
  // Na leitura, a linha da lista ("4 séries: 1 Aq, 3 WS"), não a descrição crua "1x10 a 15 - Aquecimento" (pedido de 14/12).
  const resumo = resumoDoCardio ? [resumoDoCardio] : p.leitura ? [linhaDoExercicio(e, p.config)] : descreverSeries(e.series, p.config, unidade);
  const execucao = textoExecucao(e);
  const mudar = (parcial: Partial<ExercicioPlano>) => p.aoMudar({ ...e, ...parcial });
  // Estado do exercício na faixa, pela mesma validação da publicação, ao vivo (protótipo de 30/10).
  const { novos } = useContext(ContextoDosBlocosNovos);
  const estado = useMemo(() => estadoDoExercicio(e, p.config, novos), [e, p.config, novos]);
  const semCarga = e.unidade === 'nenhuma';
  const comErro = p.comProblema || estado.tipo === 'perigo';
  // "Nome de exibição e instruções" nasce fechado, mesmo com conteúdo (18/11; o botão diz o que há dentro). Abre sozinho
  // com nome vazio (exercício recém-criado, o campo é obrigatório) e com erro dentro, para o "ir ao primeiro" cair num campo visível.
  const [escolhaDosExtras, setEscolhaDosExtras] = useState(false);
  const erroDaExecucao = comExecucao ? erroDaCadencia(e.cadencia) ?? erros.cadencia ?? erroDaIsometria(e.isometriaSegundos) ?? erros.isometriaSegundos : undefined;
  // Só o do exercício: o pedido de uma série se corrige nela.
  const perfilComErro = comExecucao && Object.keys(errosDoPerfil(e.perfilDeResistencia)).length > 0;
  const linhaDoPerfil = comExecucao ? linhaDoPerfilDoExercicio(e) : null;
  // O nome vazio fica vermelho na hora, sem esperar o "Validar" (R1128-C16): o selo já conta esse problema.
  const erroDoNome = erros.nome ?? (e.nome.trim() ? undefined : EXERCICIO_SEM_NOME);
  const extrasComErro = !!(erroDoNome ?? erroDoVideo(e.videoUrl) ?? erros.videoUrl ?? erroDaExecucao);
  // Aberta pelo erro, a seção não pode fechar no meio da digitação quando a soma chega a 100: mexer nela a mantém aberta.
  const [escolhaDoPerfil, setEscolhaDoPerfil] = useState(false);
  const extrasAbertos = extrasComErro || !e.nome.trim() || escolhaDosExtras;
  const foraDaBiblioteca = e.exercicioId === null && !!e.nome;
  // Arrastar (18/11): as setas saíram da linha e foram para o ⋯ ("Mover para cima/baixo").
  const [menu, setMenu] = useState(false);
  const nomeDoExercicio = e.nome || 'o exercício';
  const [escolhendoSessao, setEscolhendoSessao] = useState(false);
  // R1128-C11 (01/12): a seta da sessão parecia "voltar"; mudar o exercício de dia é uma ação com nome, no ⋯.
  const aoMoverParaSessao = p.destinos?.length ? p.aoMoverParaSessao : undefined;
  const acoesDoMenu = [
    ...acoesDeMover({ nome: nomeDoExercicio, posicao: p.posicao, total: p.total, aoMover: p.aoMover, aoMoverPara: p.aoMoverPara, nomes: p.nomes }),
    ...(aoMoverParaSessao ? [{ rotulo: 'Mover para outra sessão…', detalhe: `Leva ${nomeDoExercicio} para outro dia do plano.`, Icone: CalendarDays, aoTocar: () => setEscolhendoSessao(true) }] : []),
  ];
  const [explicarExecucao, setExplicarExecucao] = useState(false);
  // Fechada, a seção diz também o que falta ("Agachamento livre · sem vídeo · sem cadência", 27/11).
  const resumoDosDados = resumoDosExtras(e, !!p.demonstracao?.videoProprio);
  // "Trocar exercício" (Gustavo, 27/11): `acao` no painel do exercício (inspetor, sem `aoAbrir`: aparece uma vez na área);
  // `secundario` nos cartões empilhados, onde se repete em cada um (regra complementar da cor de ação).
  const tipoDoTrocar = p.aoAbrir ? 'secundario' : 'acao';
  const leitura = !!p.leitura;

  const dados = <>
    {/* Seção recolhível de verdade (27/11): o título com a seta e, fechada, o resumo do que há dentro. Aberta, em grade:
        nome | vídeo; a observação na largura de leitura; cadência | isometria. As explicações ficam no ⓘ. */}
    <SecaoRecolhivel titulo="Nome de exibição e instruções" aberta={extrasAbertos} aoMudar={setEscolhaDosExtras} resumo={resumoDosDados}>
      <View style={estilos.extras}>
        <View style={estilos.linhaDosExtras}>
          <View style={estilos.metade}>
            <Campo rotulo="Nome de exibição" valor={e.nome} aoMudar={(nome) => mudar({ nome })} maxLength={120} erro={erroDoNome} />
          </View>
          <View style={estilos.metade}>
            <Campo
              rotulo="Vídeo (link do YouTube, opcional)"
              valor={e.videoUrl ?? ''}
              aoMudar={(t) => mudar({ videoUrl: t.trim() || null })}
              erro={erroDoVideo(e.videoUrl) ?? erros.videoUrl}
              placeholder="https://youtu.be/…"
              autoCapitalize="none"
              keyboardType="url"
              maxLength={500}
            />
          </View>
        </View>
        <View style={estilos.leitura}>
          <Campo
            rotulo="Observação para o aluno"
            valor={e.observacao ?? ''}
            aoMudar={(t) => mudar({ observacao: t || null })}
            linhas={2}
            maxLength={1000}
          />
        </View>
        {comExecucao ? <View style={estilos.linhaExecucao}>
          <View style={estilos.cadencia}>
            <Campo
              rotulo="Cadência"
              valor={e.cadencia ?? ''}
              aoMudar={(t) => mudar({ cadencia: normalizarCadencia(t) })}
              erro={erroDaCadencia(e.cadencia) ?? erros.cadencia}
              placeholder="3-1-1-0"
              autoCapitalize="characters"
              maxLength={15}
            />
          </View>
          <View style={estilos.isometria}>
            <CampoNumerico
              rotulo="Isometria"
              inteiro
              sufixo="s"
              valor={e.isometriaSegundos ?? null}
              aoMudar={(isometriaSegundos) => mudar({ isometriaSegundos })}
              erro={erroDaIsometria(e.isometriaSegundos) ?? erros.isometriaSegundos}
            />
          </View>
          <View style={estilos.infoDaExecucao}>
            <BotaoDeInfo rotulo="Sobre cadência e isometria" aberto={explicarExecucao} aoAlternar={() => setExplicarExecucao(!explicarExecucao)} />
          </View>
        </View> : null}
        {comExecucao && explicarExecucao ? <Explicacao texto="Cadência: descida-pausa embaixo-subida-pausa em cima, em segundos; X = o mais rápido possível. Isometria: segure N s; diga onde na observação." /> : null}
      </View>
    </SecaoRecolhivel>
    {!cardio && p.aoAdicionarAlternativa && p.aoTrocarEmTodas ? <>
      {/* Uma linha entre as duas seções, como entre o cabeçalho e elas (mock de 27/11). */}
      <Divisor />
      <AlternativasDoExercicio exercicio={e} erros={erros} aoMudar={p.aoMudar} aoAdicionar={p.aoAdicionarAlternativa} aoTrocarEmTodas={p.aoTrocarEmTodas} />
    </> : null}
    {comExecucao ? <>
      <Divisor />
      <SecaoRecolhivel titulo="Perfil de resistência" ajuda={O_QUE_E_O_PERFIL} aberta={perfilComErro || escolhaDoPerfil} aoMudar={setEscolhaDoPerfil}
        resumo={<Texto variante="suave" numerico>{linhaDoPerfil ?? 'Não usa'}</Texto>}>
        <PerfilDoExercicio semTitulo exercicio={e} aoMudar={(novo) => { setEscolhaDoPerfil(true); p.aoMudar(novo); }} />
      </SecaoRecolhivel>
    </> : null}
    {p.noGrupo && p.aoTirarDoGrupo ? (
      <Botao rotulo="Tirar do grupo" rotuloAcessivel={`Tirar ${e.nome || 'o exercício'} do grupo`} tipo="fantasma" Icone={Unlink} aoTocar={p.aoTirarDoGrupo} />
    ) : null}
  </>;
  // 27/11: o total no cabeçalho ("SÉRIES · 5 no total") e as duas ações de receita à direita; o rodapé saiu.
  const total = e.series.length;
  // A API recusa receita com bloco sem prescrição; avisar aqui evita preencher o nome à toa.
  const blocoIncompleto = cardio && e.series.some((s) => Object.keys(erroDoBloco(s.cardio ?? blocoContinuo())).length > 0);
  const series = <>
    <View style={estilos.tituloDasSeries}>
      <View style={estilos.tituloETotal}>
        <Texto variante="secao" nivel={3}>{cardio ? 'Prescrição do cardio' : 'Séries'}</Texto>
        {total ? <Texto variante="pequeno" numerico>{cardio ? `· ${resumoDoCardio}` : `· ${total} no total`}</Texto> : null}
      </View>
      {/* Sem séries, "Usar receita" fica no estado vazio do `EditorSeries` ou do `EditorDoCardio` (D13), não duas vezes. */}
      {!total ? null : <View style={estilos.acoesDasSeries}>
        <Botao rotulo={cardio ? 'Usar receita de cardio' : 'Usar receita de séries'} tipo="acao" Icone={NotebookTabs} aoTocar={p.aoUsarReceita} />
        <Botao rotulo="Salvar como receita" rotuloAcessivel={cardio ? 'Salvar como receita de cardio' : 'Salvar como receita de séries'} tipo="secundario" Icone={Save}
          desabilitado={blocoIncompleto} motivo="Complete os blocos antes." aoTocar={p.aoSalvarReceita} />
      </View>}
    </View>
    {cardio
      ? <EditorDoCardio series={e.series} medidas={p.medidasDeCardio} aoUsarReceita={p.aoUsarReceita} aoMudar={(series) => mudar({ series })}
        blocoAbertoUid={p.grupoAbertoUid} aoAbrirBloco={p.aoAbrirGrupo} />
      : <EditorSeries cardio={false} series={e.series} perfilDoExercicio={e.perfilDeResistencia} config={p.config} semCarga={semCarga}
        aoUsarReceita={p.aoUsarReceita}
        descansoPorSerie={p.descansoPorSerie !== false} aoMudar={(series) => mudar({ series })}
        grupoAbertoUid={p.grupoAbertoUid} aoAbrirGrupo={p.aoAbrirGrupo} />}
  </>;

  return (
    <ForaDaBiblioteca value={e.exercicioId === null ? { aoSalvar: p.aoAdicionarNaBiblioteca } : null}>
    <AlvoDeRolagem chave={e.uid}
      style={[
        estilos.cartao,
        estilos.recorte,
        // Reunião de 29/10: o exercício é o bloco principal (cartão branco) e os grupos de séries ficam dentro dele, em
        // cartão com contorno e faixas próprios (`EditorDoGrupoDeSeries`); aberto, o topo vira faixa para marcar onde o
        // exercício começa.
        { borderWidth: bordas.bloco, borderColor: comErro ? cores.perigo : cores.borda, backgroundColor: cores.superficie },
        // Séries no padrão da dieta (19/11): aberto, o painel em edição ganha a faixa da esquerda na cor de ação, a mesma
        // barra do cartão da refeição na dieta (`CartaoRefeicao`, `BARRA_DA_REFEICAO`). É o único destaque de ação do
        // painel: a série aberta dentro dele usa só o fundo tingido. Com erro, o contorno fica vermelho e a faixa não muda.
        p.aberto && !p.leitura ? { borderLeftWidth: FAIXA_DO_PAINEL, borderLeftColor: cores.acao } : null,
        p.preencher ? { flexGrow: 1 } : null,
      ]}>
      {/* A faixa do exercício é mais forte que as de dentro dele (`faixaForte`), aberto ou fechado. */}
      <View nativeID={idDoExercicio(e.uid)} style={[estilos.topo, p.alca ? estilos.topoComAlca : null, { backgroundColor: cores.faixaForte },
        p.aberto && { borderBottomWidth: LINHA_DA_FAIXA, borderBottomColor: cores.bordaCampo }]}>
        {p.alca}
        {p.demonstracao ? (
          <DemonstracaoDoExercicio exercicioId={e.exercicioId} nome={e.nome} imagens={p.demonstracao.imagens}
            imagemPropriaEm={p.demonstracao.imagemPropriaEm} papel="EQUIPE" largura={56} altura={56} preencher ampliavel />
        ) : null}
        <Pressable
          accessibilityRole={p.aoAbrir ? 'button' : undefined}
          accessibilityLabel={p.aoAbrir ? `${p.aberto ? 'Fechar' : leitura ? 'Ver' : 'Editar'} ${e.nome || 'exercício sem nome'}` : undefined}
          accessibilityState={p.aoAbrir ? { expanded: p.aberto } : undefined}
          aria-expanded={p.aoAbrir ? p.aberto : undefined}
          disabled={!p.aoAbrir}
          onPress={p.aoAbrir}
          style={estilos.titulo}>
          {/* A posição por extenso, pequena, em cima ("Exercício 1 de 7 · Quadríceps · Peso livre", 27/11): não se confunde
              com o número da série (reunião de 30/10); o cardio com grupo "Cardio" não repete a palavra. O nome é o título; ao lado, um selo só, o da situação. */}
          <Texto variante="pequeno" numerico>{[...new Set([`Exercício ${p.posicao + 1} de ${p.total}`, p.grupoMuscular, e.modalidade ? MODALIDADES[e.modalidade] : null])].filter(Boolean).join(' · ')}</Texto>
          <View style={estilos.linhaDoNome}>
            <Texto variante="bloco" style={estilos.nome}>{e.nome || 'sem nome'}</Texto>
            {estado.tipo !== 'sucesso' && !leitura ? <Selo texto={estado.texto} tipo={estado.tipo} Icone={estado.Icone} /> : null}
          </View>
          <AlertaDeCuidado exercicioId={e.exercicioId} />
          {/* Fechado, o resumo e os atributos; aberto, eles estão nos próprios campos logo abaixo. "Fora da biblioteca" não
              tem campo: fica também aberto. */}
          {!p.aberto || (p.direta && p.aoAbrir) ? resumo.map((r, i) => <Texto key={i} variante="suave">{r}</Texto>) : null}
          {!p.aberto && execucao ? <Texto variante="suave">{execucao}</Texto> : null}
          {!p.aberto && linhaDoPerfil ? <Texto variante="suave" numerico>{linhaDoPerfil}</Texto> : null}
          {/* O "Cardio" já está na linha de cima (a modalidade, 27/11): sem o selo repetido. */}
          {foraDaBiblioteca ? (
            <View style={estilos.selos}>
              <Selo texto="Fora da biblioteca" tipo="neutro" />
            </View>
          ) : null}
        </Pressable>
        {leitura ? (p.aoAbrir ? <View style={[estilos.acoes, estilos.acoesEstreitas]}>
          <IconeBotao moldura Icone={p.aberto ? ChevronUp : ChevronDown} rotulo={p.aberto ? 'Fechar exercício' : 'Ver exercício'} aoTocar={p.aoAbrir} />
        </View> : null) : <View style={[estilos.acoes, largo ? estilos.acoesLargas : estilos.acoesEstreitas]}>
          {/* Irmão do título (nunca dentro do botão dele), antes do "Trocar exercício": as duas dizem de onde vem o exercício.
              WCAG 2.5.3: o nome acessível começa pelo texto visível e diz de qual exercício é. */}
          {foraDaBiblioteca && e.nome.trim() && p.aoAdicionarNaBiblioteca ? (largo
            ? <Botao rotulo="Adicionar à biblioteca" rotuloAcessivel={`Adicionar à biblioteca: ${e.nome.trim()}`} tipo="secundario" Icone={BookPlus} aoTocar={p.aoAdicionarNaBiblioteca} />
            : <IconeBotao moldura Icone={BookPlus} rotulo={`Adicionar à biblioteca: ${e.nome.trim()}`} aoTocar={p.aoAdicionarNaBiblioteca} />) : null}
          {largo
            // WCAG 2.5.3: o nome acessível começa pelo texto visível ("Trocar exercício: Supino reto").
            ? <Botao rotulo="Trocar exercício" rotuloAcessivel={`Trocar exercício: ${e.nome || 'o exercício'}`} tipo={tipoDoTrocar} Icone={ArrowLeftRight} aoTocar={p.aoEscolherDaBiblioteca} />
            : <IconeBotao moldura Icone={ArrowLeftRight} rotulo={`Trocar exercício: ${e.nome || 'o exercício'}`} aoTocar={p.aoEscolherDaBiblioteca} />}
          {acoesDoMenu.length ? <IconeBotao moldura Icone={Ellipsis} rotulo={`Mais ações de ${nomeDoExercicio}`} aoTocar={() => setMenu(true)} /> : null}
          {/* 26/11: o mesmo "Excluir" dos três editores (tonal, ao lado do ⋯, rótulo com o objeto). */}
          <Botao tipo="perigo" rotulo="Excluir exercício" rotuloAcessivel={`Excluir exercício: ${nomeDoExercicio}`} Icone={Trash2} aoTocar={p.aoRemover} />
          {p.aoAbrir ? <IconeBotao moldura Icone={p.aberto ? ChevronUp : ChevronDown} rotulo={p.aberto ? 'Fechar exercício' : 'Editar exercício'} aoTocar={p.aoAbrir} /> : null}
        </View>}
      </View>
      {menu ? <FolhaDeAcoes titulo={e.nome || 'Exercício sem nome'} aoFechar={() => setMenu(false)} acoes={acoesDoMenu} /> : null}
      {/* Lista própria, não `FolhaDeAcoes`: a chave lá é o rótulo, e duas sessões podem ter o mesmo nome. */}
      {escolhendoSessao && aoMoverParaSessao ? (
        <Folha visivel titulo={`Mover ${nomeDoExercicio} para…`} aoFechar={() => setEscolhendoSessao(false)}>
          {p.destinos?.map((d, i) => (
            <ItemDeLista key={i} titulo={d.rotulo} detalhe={d.detalhe} desabilitado={d.atual}
              aoTocar={() => { setEscolhendoSessao(false); aoMoverParaSessao(i); }} />
          ))}
        </Folha>
      ) : null}
      {p.aberto ? (
        <View style={estilos.corpo}>
          {p.direta && !temDadosDoExercicio(e) ? null : <>
            {leitura ? <DadosDoExercicioEmLeitura exercicio={e} /> : dados}
            <Divisor style={estilos.divisor} />
          </>}
          {leitura ? <>
            {/* No cartão que abre e fecha da leitura direta, o total já está no resumo do título. */}
            {p.direta && p.aoAbrir && !cardio ? null : <View style={estilos.tituloETotal}>
              <Texto variante="secao" nivel={3}>{cardio ? 'Prescrição do cardio' : 'Séries'}</Texto>
              {total ? <Texto variante="pequeno" numerico>{cardio ? `· ${resumoDoCardio}` : `· ${total} no total`}</Texto> : null}
            </View>}
            {total ? <SeriesEmLeitura series={e.series} perfilDoExercicio={e.perfilDeResistencia} config={p.config} semCarga={semCarga} semPendencias direta={p.direta} /> : <Texto variante="suave">Sem séries.</Texto>}
          </> : series}
        </View>
      ) : null}
    </AlvoDeRolagem>
    </ForaDaBiblioteca>
  );
}

/**
 * Largura da faixa do painel aberto: a mesma 6 da barra da refeição na dieta (`BARRA_DA_REFEICAO`, local do `CartaoRefeicao`).
 * shortcut: valor repetido nos dois editores; se mudar, extrair um token (`FAIXA_DO_PAINEL` em `tema/tokens.ts`) e usar nos dois.
 */
const FAIXA_DO_PAINEL = 6;

const estilos = StyleSheet.create({
  cartao: { borderWidth: BORDA_BLOCO, borderRadius: RAIO },
  recorte: { overflow: 'hidden' },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingVertical: espaco(1.25) },
  // Com a alça, o recuo da esquerda fica com ela (a alça já tem a largura do vão).
  topoComAlca: { paddingLeft: espaco(0.5) },
  linhaDoNome: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  acoesEstreitas: { marginLeft: 'auto' },
  titulo: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 2, minHeight: 44, justifyContent: 'center' },
  nome: { flexShrink: 1 },
  selos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.5), marginTop: espaco(0.25) },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  // No PC os botões de mover têm texto: a linha quebra em vez de apertar o nome do exercício.
  acoesLargas: { flexWrap: 'wrap', justifyContent: 'flex-end' },
  extras: { gap: espaco(1.5) },
  linhaDosExtras: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5), alignItems: 'flex-start' },
  metade: { flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0 },
  leitura: { width: '100%', maxWidth: LARGURA_TEXTO_CORRIDO },
  infoDaExecucao: { paddingTop: 18 + espaco(0.5) },
  tituloDasSeries: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  tituloETotal: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(0.75) },
  // Encolhe até a largura do cartão para os botões quebrarem linha (sem isto o "Salvar como receita" saía cortado em 390).
  acoesDasSeries: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), marginLeft: 'auto', flexShrink: 1, maxWidth: '100%' },
  corpo: { gap: espaco(1.5), padding: espaco(1.5), paddingTop: espaco(2) },
  linhaExecucao: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5), alignItems: 'flex-start' },
  cadencia: { width: 200 },
  isometria: { width: 120 },
  // Separa o contexto do exercício das séries.
  divisor: { marginVertical: espaco(0.5) },
});
