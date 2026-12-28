import { useRouter } from 'expo-router';
import { ArrowRight, Ban, Columns3, Layers, ListChecks, ListX, PencilLine, Pill, ShieldCheck, Tag, Wrench } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  analisarPlanilhaCompleta, confirmarPlanilhaCompleta, esquecerRespostasDaPlanilha, listarAlimentos, listarExercicios,
  previaDaPlanilhaCompleta,
} from '../../../api/rotas';
import type {
  AnaliseDaPlanilha, ConfirmacaoDaPlanilha, PerguntaDaPlanilha, PreviaDaPlanilha, RespostasDaPlanilha, SituacaoDoAlunoDaPlanilha,
} from '../../../api/tipos';
import { TODOS_IGNORADOS, alternarIgnorado, avisoDeVagaAoIgnorar, textoDosIgnoradosSemAmostra, todosIgnorados, type AlunoIgnorado } from '../../../dominio/amostraDaPlanilha';
import { tipoDoArquivo } from '../../../dominio/assistenteDaImportacao';
import {
  AVISO_PREENCHIDO_AUTOMATICAMENTE, AVISO_RESPONDIDO_ANTES, ETAPA_AMOSTRA, ETAPA_PREVIA, ETAPA_RESULTADO, NOMES_POR_PAGINA, ROTULOS_DO_DESTINO, SEM_RESPOSTAS, abaRespondidaAntes, alertaDoResultado,
  aceitarSugestoesDeSuplemento, aceitarTodosOsProvaveis, blocoFicaDeFora, chaveDaLigacao, errosDosProblemas, escolherLigacao, etapasDaPlanilha,
  escolherTipo, filtrarPorNome, frasesDaCriacao, linhasAmbiguas, motivoParaNaoAvancar, nomeRespondidoAntes, opcoesDaPergunta,
  opcoesDoSuplemento, opcoesDoTipoDaAba, pendencias, preencherSugestoes, respostaDoValor, respostasParaApi, respostasSalvasMarcadas, responderNome,
  AVISO_NOME_DE_ABA_INVALIDO, avisoDasSituacoes, responderSituacao, rotuloDaSituacao, temNomeDeAbaInvalido,
  responderSuplemento, rotuloDoTipoDeAba, semRespostasSalvas, suplementoRespondidoAntes, textoDaLeitura, textoDaLigacao,
  textoDaPartePulada, textoDasRespostasSalvas, textoDoBloco, textoDoFormato, textoDosAlunosDaAba, tipoDaAba, valorDaResposta,
  type EstadoDasRespostas, type EtapaDaPlanilha, type TipoEscolhido,
} from '../../../dominio/planilhaCompleta';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { LARGURA_FORMULARIO, RAIO, espaco } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Cabecalho } from '../../../ui/Cabecalho';
import { Campo } from '../../../ui/Campo';
import { Cartao } from '../../../ui/Cartao';
import { Escolha } from '../../../ui/Escolha';
import { EscolhaEmFolha } from '../../../ui/EscolhaEmFolha';
import { Esqueleto } from '../../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../../ui/Estados';
import { IndicadorDeEtapas, LARGURA_DO_TEXTO, modoDasEtapas } from '../../../ui/IndicadorDeEtapas';
import { Grade } from '../../../ui/Grade';
import { useGuardaDeSaida, useSaidaGuardada } from '../../../ui/GuardaDeSaida';
import { LinhaDeAcoes } from '../../../ui/LinhaDeAcoes';
import { LinkTexto } from '../../../ui/LinkTexto';
import { ListaComIcones, type ItemComIcone } from '../../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../../ui/PainelConfirmacao';
import { Texto } from '../../../ui/Texto';
import { codigoApi, textoDoErro } from '../../../ui/erros';
import { useCarregar } from '../../../ui/useCarregar';
import { formulario, pegarArquivoEmEspera, type ArquivoEscolhido } from '../formularioDaImportacao';
import { ConferirOArquivo } from '../ConferirOArquivo';
import { Numeros, ZonaDeArquivo } from '../TelaImportacao';
import { ColunasDoAssistente } from './ColunasDoAssistente';
import { EtapaDaAmostra, useAmostraDaPlanilha } from './EtapaDaAmostra';
import { LARGURA_DO_ASSISTENTE, MolduraDoAssistente } from './MolduraDoAssistente';
import { ProblemasAgrupados } from './ProblemasAgrupados';
import { RodapeDoAssistente } from './RodapeDoAssistente';

/** Quantas tabelas de uma aba em blocos a lista mostra (o resto só conta). */
const BLOCOS_MOSTRADOS = 30;
const VAO_DOS_ITENS = espaco(1.5);
/**
 * Colunas da grade de abas e de nomes: cada cartão com pelo menos `minimo` px (a escolha inteira cabe sem cortar), até 4 e
 * nunca mais colunas que itens (dois nomes ocupam a linha toda, sem metade vazia). Abas e ligações: 400; nomes: 600, porque
 * "Resposta para “…”: Usar “…”" é mais longo.
 */
const colunasDosItens = (minimo: number, itens: number) => (largura: number) =>
  Math.max(1, Math.min(4, itens, Math.floor((largura + VAO_DOS_ITENS) / (minimo + VAO_DOS_ITENS))));
const CARTAO_DA_ABA = 400;
const CARTAO_DO_NOME = 600;
/** Os tipos de aba aceitos em colunas de pelo menos 260 px (até 4). */
const colunasDosTipos = (largura: number) => Math.max(1, Math.min(4, Math.floor((largura + espaco(2)) / (260 + espaco(2)))));

/** Uma parte JSON do FormData (na web um Blob `application/json`, no celular o texto). */
function parteJson(dados: FormData, nome: string, valor: unknown) {
  const json = JSON.stringify(valor);
  dados.append(nome, Platform.OS === 'web' ? new Blob([json], { type: 'application/json' }) : json);
}

/**
 * FormData da planilha completa: o arquivo e, quando há, as respostas como JSON na parte `respostas` e as chaves dos alunos
 * ignorados na parte `chavesIgnoradas` (a chave pode ter o nome do aluno: nunca no endereço).
 */
async function formularioDaPlanilha(arquivo: ArquivoEscolhido, respostas?: RespostasDaPlanilha, chavesIgnoradas: readonly string[] = []): Promise<FormData> {
  const dados = await formulario(arquivo);
  if (respostas) parteJson(dados, 'respostas', respostas);
  if (chavesIgnoradas.length > 0) parteJson(dados, 'chavesIgnoradas', chavesIgnoradas);
  return dados;
}

/**
 * Importação da planilha completa (várias abas ligadas) em tela inteira, como o assistente de uma aba: etapas presas no
 * topo e Voltar/Avançar na base. O arquivo, a leitura e as respostas ficam só na memória desta tela (nada no aparelho);
 * sair no meio pergunta antes, pela guarda de saída. Só regras fixas, sem IA: a API reconhece as abas e casa os nomes, e
 * aqui o treinador confirma ou troca. Nada é gravado antes de "Confirmar importação", e treinos e dietas entram em
 * rascunho. A tela não mostra dado de aluno: a API só manda contagens, nomes de aba e nomes de exercício, alimento e
 * suplemento (na aba de um aluno ou em blocos, o nome do aluno como está na própria planilha, para conferir de quem é).
 * As respostas guardadas de importações anteriores já vêm marcadas, com o aviso "Respondido na importação anterior", e
 * podem ser esquecidas aqui mesmo. Com a migração assistida ligada, a etapa "Amostra" (entre a prévia e a confirmação) mostra,
 * 5 alunos por vez, o que a confirmação gravaria; a resposta também fica só na memória e some ao mudar o arquivo ou as respostas.
 */
/** `voltarPara`: a tela de Importação de onde a pessoa veio (a rota inteira ou, aberta em Configurações, o item de lá). */
export function AssistenteDaPlanilha({ voltarPara = '/treinador/importacao' }: { voltarPara?: '/treinador/importacao' | '/treinador/configuracoes/importacao' } = {}) {
  const { pode, migracaoAssistidaHabilitada } = useSessao();
  const router = useRouter();
  const { avisar } = useAviso();
  const { confirmar: confirmarSaida } = useSaidaGuardada();
  const [etapa, setEtapa] = useState<EtapaDaPlanilha>(1);
  // Até a medida chegar, a janela: no celular o 1º quadro já sai em uma coluna, sem o indicador largo piscar.
  // shortcut: não desconta o menu lateral (1024 a 1200 px de janela podem abrir em duas colunas por um quadro); trocar pela estimativa da `TelaDoEditor` se incomodar.
  const janela = useWindowDimensions().width;
  const [largura, setLargura] = useState<number>(Math.min(janela, LARGURA_DO_ASSISTENTE));
  // Vindo da entrada única (`/nova`), o arquivo já chega escolhido (só em memória; o inicializador o tira de lá).
  const [arquivo, setArquivo] = useState<ArquivoEscolhido | null>(pegarArquivoEmEspera);
  const [daEntrada] = useState(arquivo);
  const [analise, setAnalise] = useState<AnaliseDaPlanilha | null>(null);
  const [respostas, setRespostas] = useState<EstadoDasRespostas>(SEM_RESPOSTAS);
  const [previa, setPrevia] = useState<PreviaDaPlanilha | null>(null);
  const [resultado, setResultado] = useState<ConfirmacaoDaPlanilha | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [desatualizada, setDesatualizada] = useState(false);
  /** Quantos nomes vieram marcados sozinhos com a sugestão da biblioteca (para o aviso da etapa Nomes). */
  const [preenchidas, setPreenchidas] = useState(0);
  /** Só a resposta do último pedido vale. */
  const pedido = useRef(0);
  const estreita = largura < LARGURA_DO_TEXTO;
  // A amostra lê o arquivo com as mesmas respostas da prévia: o hash dela é o que a confirmação confere.
  const amostra = useAmostraDaPlanilha(arquivo && analise ? () => formularioDaPlanilha(arquivo, respostasParaApi(analise, respostas)) : null, () => {
    setEtapa((e) => (e === ETAPA_AMOSTRA ? ETAPA_PREVIA : e));
    avisar('A amostra não está disponível agora. Confira a prévia e confirme.', 'atencao');
  });
  const comAmostra = migracaoAssistidaHabilitada && !amostra.indisponivel;
  /**
   * Alunos desmarcados na amostra. Valem só para o arquivo e as respostas atuais (qualquer mudança os limpa) e seguem valendo
   * se a amostra ficar indisponível depois: a confirmação manda a `chave` deles, não a posição.
   */
  const [ignorados, setIgnorados] = useState<AlunoIgnorado[]>([]);
  const limparAmostra = () => {
    amostra.limpar();
    setIgnorados([]);
  };

  const escolherArquivo = (a: ArquivoEscolhido) => {
    setArquivo(a);
    setAnalise(null);
    setRespostas(SEM_RESPOSTAS);
    setPrevia(null);
    limparAmostra();
    setErro(null);
  };

  /** Toda resposta nova descarta a prévia: ela precisa ser gerada de novo. */
  const mudarRespostas = (novas: EstadoDasRespostas) => {
    setRespostas(novas);
    setPrevia(null);
    limparAmostra();
    setDesatualizada(false);
  };

  const ler = () => {
    if (!arquivo) return;
    const meu = ++pedido.current;
    setOcupado(true);
    setErro(null);
    formularioDaPlanilha(arquivo).then(analisarPlanilhaCompleta).then((a) => {
      if (meu !== pedido.current) return;
      setAnalise(a);
      // As respostas das importações anteriores já vêm marcadas e, no que sobrou, as sugestões mais prováveis da biblioteca:
      // nenhuma pergunta trava o Continuar, e o treinador confere e troca o que quiser.
      const marcadas = preencherSugestoes(a, respostasSalvasMarcadas(a));
      setRespostas(marcadas.estado);
      setPreenchidas(marcadas.preenchidas);
      setOcupado(false);
      setEtapa(2);
    }, (e: unknown) => {
      if (meu !== pedido.current) return;
      setOcupado(false);
      setErro(e);
    });
  };

  const gerarPrevia = () => {
    if (!arquivo || !analise) return;
    const meu = ++pedido.current;
    setOcupado(true);
    setErro(null);
    setDesatualizada(false);
    limparAmostra();
    formularioDaPlanilha(arquivo, respostasParaApi(analise, respostas)).then(previaDaPlanilhaCompleta).then((p) => {
      if (meu !== pedido.current) return;
      setPrevia(p);
      setOcupado(false);
    }, (e: unknown) => {
      if (meu !== pedido.current) return;
      setOcupado(false);
      setErro(e);
    });
  };

  const confirmar = () => {
    if (!arquivo || !analise || !previa) return;
    setOcupado(true);
    setErro(null);
    // Os ignorados vão sempre (a amostra pode ter ficado indisponível depois de eles serem marcados).
    formularioDaPlanilha(arquivo, respostasParaApi(analise, respostas), ignorados.map((i) => i.chave))
      .then((dados) => confirmarPlanilhaCompleta(dados, amostra.hash ?? previa.hash)).then((r) => {
        setResultado(r);
        setOcupado(false);
        setEtapa(ETAPA_RESULTADO);
      }, (e: unknown) => {
        setOcupado(false);
        if (codigoApi(e) === 'ALUNO_IGNORADO_INVALIDO') {
          // Um aluno marcado já não está na planilha lida agora: a lista não vale mais, e a prévia precisa ser refeita.
          setPrevia(null);
          limparAmostra();
          setDesatualizada(true);
          setEtapa(ETAPA_PREVIA);
          setErro(e);
          return;
        }
        if (codigoApi(e) === 'PREVIA_DESATUALIZADA') {
          // O arquivo ou as respostas mudaram: a prévia antiga não vale e precisa ser gerada de novo.
          setPrevia(null);
          limparAmostra();
          setDesatualizada(true);
          setEtapa(ETAPA_PREVIA);
          return;
        }
        setErro(e);
      });
  };

  const avancar = () => {
    setErro(null);
    if (etapa === 1) {
      if (analise) setEtapa(2);
      else ler();
    } else if (etapa === 2) {
      setEtapa(3);
    } else if (etapa === 3) {
      setEtapa(ETAPA_PREVIA);
      if (!previa) gerarPrevia();
    } else if (etapa === ETAPA_PREVIA && comAmostra) {
      setEtapa(ETAPA_AMOSTRA);
      amostra.abrir();
    }
  };

  /** Depois de esquecer: a leitura sem as marcas e as respostas sem as que vieram delas. */
  const aoEsquecer = () => {
    if (!analise) return;
    const limpo = semRespostasSalvas(analise, respostas);
    setAnalise(limpo.analise);
    mudarRespostas(limpo.estado);
  };

  const voltar = () => {
    setErro(null);
    if (etapa > 1 && etapa < ETAPA_RESULTADO) setEtapa((etapa - 1) as EtapaDaPlanilha);
  };
  /** O indicador volta direto a uma etapa feita: o mesmo que tocar Voltar até ela (nada é descartado no caminho). */
  const irParaEtapa = (e: EtapaDaPlanilha) => {
    setErro(null);
    if (e < etapa && etapa < ETAPA_RESULTADO) setEtapa(e);
  };

  useGuardaDeSaida(etapa < ETAPA_RESULTADO && !!arquivo);
  const aoCancelar = () => confirmarSaida(() => router.replace(voltarPara));
  const aoConcluir = () => {
    avisar('Importação registrada.');
    router.replace(voltarPara);
  };

  const aceito = arquivo ? tipoDoArquivo(arquivo.nome) !== null : null;
  const motivo = motivoParaNaoAvancar(etapa, { arquivoAceito: aceito, ocupado, temAnalise: !!analise });

  // Na amostra, a confirmação espera só a primeira página (o hash); se ela falhou, vale o hash da prévia.
  const esperandoAmostra = etapa === ETAPA_AMOSTRA && !amostra.hash && amostra.carregando;
  const semAlunoMarcado = !!amostra.pagina && todosIgnorados(amostra.pagina.total, ignorados);
  const voltarBloqueado = ocupado && etapa >= ETAPA_PREVIA;
  // O principal de cada etapa. O motivo dele desabilitado vai ao lado dos botões, no rodapé (não no `Botao`).
  const primario = etapa === ETAPA_RESULTADO
    ? { rotulo: 'Concluir', carregando: false, desabilitado: false, motivo: null }
    : etapa < ETAPA_PREVIA
      ? { rotulo: etapa === 3 ? 'Gerar prévia' : 'Continuar', carregando: ocupado && etapa === 1, desabilitado: motivo !== null, motivo }
      : etapa === ETAPA_PREVIA && comAmostra
        ? { rotulo: 'Ver a amostra', carregando: false, desabilitado: !previa || ocupado, motivo: ocupado ? 'Aguarde.' : 'Gere a prévia antes de ver a amostra.' }
        : {
          rotulo: 'Confirmar importação', carregando: ocupado, desabilitado: !previa || esperandoAmostra || semAlunoMarcado,
          motivo: !previa ? 'Gere a prévia antes de confirmar.' : semAlunoMarcado ? TODOS_IGNORADOS : 'Aguarde a amostra.',
        };
  // A ação fica fora do objeto: `avancar` e `confirmar` mexem no `pedido` (ref) e o lint não deixa ler um objeto que as guarda durante o render.
  const aoTocarOPrimario = etapa === ETAPA_RESULTADO ? aoConcluir : etapa < ETAPA_PREVIA || (etapa === ETAPA_PREVIA && comAmostra) ? avancar : confirmar;
  // Como no `Botao`: carregando não explica nada (o giro já diz); com o Voltar travado, o "Aguarde." dele.
  const motivoDoRodape = primario.desabilitado && !primario.carregando ? primario.motivo : voltarBloqueado ? 'Aguarde.' : null;

  const rodape = (
    <RodapeDoAssistente estado={etapa < ETAPA_RESULTADO ? 'Nada foi gravado ainda.' : null} motivo={motivoDoRodape} estreita={estreita}>
      {etapa < ETAPA_RESULTADO ? (
        <Botao rotulo={etapa === 1 ? 'Cancelar' : 'Voltar'} tipo="secundario" aoTocar={etapa === 1 ? aoCancelar : voltar} desabilitado={voltarBloqueado} />
      ) : null}
      <Botao rotulo={primario.rotulo} aoTocar={aoTocarOPrimario} carregando={primario.carregando} desabilitado={primario.desabilitado} />
    </RodapeDoAssistente>
  );

  return (
    <MolduraDoAssistente rodape={rodape}
      cabecalho={<Cabecalho titulo="Planilha completa" descricao="Alunos, pesos, treinos e dietas de uma vez. Nada é gravado antes de Confirmar importação; treinos e dietas entram em rascunho."
        trilha={[{ rotulo: 'Importação', href: voltarPara }]} />}
      etapas={<IndicadorDeEtapas etapas={etapasDaPlanilha(comAmostra)} atual={etapa} modo={modoDasEtapas(largura)} rotuloDaLista="Etapas da importação"
        aoAbrir={etapa < ETAPA_RESULTADO && !voltarBloqueado ? irParaEtapa : null} />}>
      <View testID="coluna-do-assistente" onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={estilos.coluna}>
        {/* Sem conexão na leitura ou na prévia, o "Tentar de novo" repete o pedido; a confirmação o treinador refaz. */}
        {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro}
          tentarDeNovo={etapa === ETAPA_PREVIA && !previa ? gerarPrevia : etapa === 1 && !analise ? ler : undefined} /> : null}

        {etapa === 1 ? (
          // O arquivo e o "Antes de continuar" lado a lado, na mesma altura; as abas aceitas embaixo, na largura toda (08/12:
          // na coluna do arquivo, o apoio curto ficava com uma coluna vazia embaixo dele).
          <ColunasDoAssistente largura={largura} igualar apoio={<ApoioDoArquivo />} abaixo={<AbasAceitas podeDicionario={pode('ALUNO_LER')} />} principal={
            <Cartao style={estilos.cartaoDaLinha} titulo={arquivo ? 'Planilha escolhida' : 'Carregue a planilha (.xlsx ou .csv)'}>
              <ZonaDeArquivo arquivo={arquivo} aoEscolher={escolherArquivo} tamanho="grande" />
              {daEntrada && arquivo === daEntrada ? <ListaComIcones itens={POR_QUE_ABRIU} /> : null}
              <ConferirOArquivo arquivo={arquivo} />
            </Cartao>
          } />
        ) : null}

        {etapa === 2 && analise ? <EtapaDasAbas analise={analise} respostas={respostas} aoMudar={mudarRespostas} aoEsquecer={aoEsquecer} largura={largura} /> : null}

        {etapa === 3 && analise ? <EtapaDosNomes analise={analise} respostas={respostas} aoMudar={mudarRespostas}
          podeBiblioteca={pode('BIBLIOTECA_LER')} preenchidas={preenchidas} /> : null}

        {etapa === ETAPA_PREVIA && analise ? (
          <ColunasDoAssistente largura={largura} apoio={previa ? apoioDaPrevia(previa) : null} principal={
            <>
              {desatualizada ? (
                <Cartao titulo="A prévia ficou desatualizada">
                  <Alerta tom="atencao" texto="Algo mudou desde a prévia (o arquivo ou as respostas). Nada foi gravado. Gere a prévia de novo e confira antes de confirmar." />
                  <LinhaDeAcoes><Botao rotulo="Gerar a prévia de novo" tipo="acao" aoTocar={gerarPrevia} /></LinhaDeAcoes>
                </Cartao>
              ) : null}
              {ocupado && !previa && !desatualizada ? <><Texto variante="suave">Montando a prévia…</Texto><Esqueleto cartoes={1} /></> : null}
              {amostra.indisponivel && ignorados.length > 0 ? <Alerta tom="atencao" texto={textoDosIgnoradosSemAmostra(ignorados.length)} /> : null}
              {previa ? <Previa previa={previa} /> : null}
            </>
          } />
        ) : null}

        {etapa === ETAPA_AMOSTRA && previa ? (
          <>
            {avisoDeVagaAoIgnorar(ignorados.length, previa.problemasPorTipo) ? <Alerta tom="atencao" texto={avisoDeVagaAoIgnorar(ignorados.length, previa.problemasPorTipo) ?? ''} /> : null}
            <EtapaDaAmostra amostra={amostra} partesPuladas={previa.partesPuladas} ignorados={ignorados.map((i) => i.numero)}
              aoAlternarIgnorado={(n) => {
                const aluno = amostra.pagina?.alunos.find((a) => a.numero === n);
                if (aluno) setIgnorados((atuais) => alternarIgnorado(atuais, aluno));
              }} />
          </>
        ) : null}

        {etapa === ETAPA_RESULTADO && resultado ? (
          <ColunasDoAssistente largura={largura} principal={<Resultado resultado={resultado} />}
            apoio={resultado.partesPuladas.length > 0 ? (
              <Cartao titulo="Ficou de fora pelo seu perfil">
                {resultado.partesPuladas.map((p) => <Texto key={p.parte}>{textoDaPartePulada(p)}</Texto>)}
              </Cartao>
            ) : null} />
        ) : null}
      </View>
    </MolduraDoAssistente>
  );
}

/**
 * Etapa 1, abaixo do arquivo: as abas que a planilha pode ter (os tipos que entram, da regra) em colunas e o Dicionário da
 * importação. Embaixo da linha do arquivo, na largura toda (08/12; antes na coluna principal, 30/11: no apoio, a lista de 8
 * tipos deixava a principal vazia por 650 px em 2560).
 * Lacuna: não há "Baixar planilha de exemplo" (nenhum arquivo de exemplo existe no app); entra aqui quando houver.
 */
function AbasAceitas({ podeDicionario }: { podeDicionario: boolean }) {
  const abas = opcoesDoTipoDaAba().filter((o) => o.valor !== 'IGNORAR');
  return (
    <Cartao titulo="O que a planilha pode ter" descricao="Uma planilha com várias abas; cada aba é reconhecida pelos títulos das colunas.">
      <View role="list">
        <Grade gap={espaco(2)} colunas={colunasDosTipos}>
          {abas.map((a) => (
            <View key={a.valor} role="listitem" style={estilos.itemDaLista}>
              <Texto variante="bloco">{a.rotulo}</Texto>
              <Texto variante="suave">{a.detalhe}</Texto>
            </View>
          ))}
        </Grade>
      </View>
      {podeDicionario ? <LinkTexto href="/treinador/importacao?aba=dicionario" texto="Dicionário da importação" /> : null}
    </Cartao>
  );
}

/** Por que a planilha completa abriu direto (arquivo vindo da entrada única), uma ideia por item (14/12). */
const POR_QUE_ABRIU: readonly ItemComIcone[] = [
  { icone: Layers, texto: 'O arquivo tem várias abas ligadas (alunos, treinos, dietas): por isso abriu a planilha completa.' },
  { icone: ArrowRight, texto: 'Continuar lê as abas.' },
];

/** O que o cartão "Problemas encontrados" da prévia lista e o que fazer (14/12, lista com ícones). */
const SOBRE_OS_PROBLEMAS: readonly ItemComIcone[] = [
  { icone: ListX, texto: 'O que ficou de fora, foi cortado ou não foi entendido.' },
  { icone: PencilLine, texto: 'Corrija na planilha e importe de novo, ou ajuste depois no app.' },
];

/** O "Antes de continuar" da etapa 1, uma regra por item (14/12, lista com ícones). */
const ANTES_DE_CONTINUAR: readonly ItemComIcone[] = [
  { icone: Columns3, texto: 'Ao continuar, a planilha é lida e as abas são reconhecidas pelos títulos das colunas.' },
  { icone: ListChecks, texto: 'Sem inteligência artificial: só regras fixas, e o que não for entendido vira observação ou fica na lista de problemas.' },
  { icone: ShieldCheck, texto: 'O arquivo não fica guardado: ele, a leitura e as suas respostas ficam só nesta tela até você confirmar.' },
];

/** Coluna de apoio da etapa 1: como a leitura funciona, o único lugar do fluxo que diz que o arquivo não fica guardado. */
function ApoioDoArquivo() {
  return (
    <>
      <Cartao titulo="Antes de continuar" style={estilos.cartaoDaLinha}>
        {/* "Nada foi gravado ainda." já está no rodapé, à esquerda: aqui só o porquê (P5, uma mensagem uma vez). */}
        <ListaComIcones itens={ANTES_DE_CONTINUAR} />
      </Cartao>
    </>
  );
}

/**
 * As respostas guardadas das importações anteriores: quantas vieram marcadas e o botão para esquecer todas (com
 * confirmação). Só aparece quando a consultoria tem alguma guardada.
 */
function RespostasSalvas({ analise, respostas, aoEsquecer }: { analise: AnaliseDaPlanilha; respostas: EstadoDasRespostas; aoEsquecer: () => void }) {
  const { avisar } = useAviso();
  const [perguntar, setPerguntar] = useState(false);
  const [esquecendo, setEsquecendo] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  if (analise.respostasSalvas === 0) return null;
  const esquecer = () => {
    setEsquecendo(true);
    setErro(null);
    esquecerRespostasDaPlanilha().then((r) => {
      setEsquecendo(false);
      setPerguntar(false);
      aoEsquecer();
      avisar(r.apagadas === 1 ? 'Uma resposta salva foi esquecida.' : `${r.apagadas} respostas salvas foram esquecidas.`);
    }, (e: unknown) => {
      setEsquecendo(false);
      setPerguntar(false);
      setErro(e);
    });
  };
  return (
    <Cartao titulo="Respostas das importações anteriores">
      <Texto>{textoDasRespostasSalvas(analise, respostas)}</Texto>
      {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
      <LinhaDeAcoes><Botao rotulo="Esquecer as respostas salvas" tipo="secundario" aoTocar={() => setPerguntar(true)} /></LinhaDeAcoes>
      <PainelConfirmacao visivel={perguntar} titulo="Esquecer as respostas salvas?" perigo carregando={esquecendo}
        mensagem="Apaga todas as respostas guardadas das importações anteriores (tipos das abas, nomes e suplementos). As desta tela que vieram delas saem; o que você trocou aqui fica. Nada mais muda."
        rotuloConfirmar="Esquecer" aoConfirmar={esquecer} aoCancelar={() => setPerguntar(false)} />
    </Cartao>
  );
}

/** O aviso discreto ao lado do que veio marcado pela importação anterior. */
function RespondidoAntes() {
  const { cores } = useTema();
  return <Texto variante="pequeno" cor={cores.textoSuave}>{AVISO_RESPONDIDO_ANTES}</Texto>;
}

/** Etapa 2: o tipo reconhecido de cada aba (trocar ou ignorar), o formato e o aluno de cada aba, as ligações e as linhas ambíguas. */
function EtapaDasAbas({ analise, respostas, aoMudar, aoEsquecer, largura }: {
  analise: AnaliseDaPlanilha; respostas: EstadoDasRespostas; aoMudar: (r: EstadoDasRespostas) => void; aoEsquecer: () => void; largura: number;
}) {
  const { cores } = useTema();
  const opcoes = opcoesDoTipoDaAba();
  const ambiguas = linhasAmbiguas(analise);
  const nomeDaAba = (i: number) => analise.abas.find((a) => a.indice === i)?.nome ?? `aba ${i + 1}`;
  // Apoio: as respostas guardadas e como as abas se ligam (o que se decide, tipo e linha ambígua, fica na principal).
  const apoio = analise.respostasSalvas > 0 || analise.ligacoes.length > 0 ? (
    <>
      <RespostasSalvas analise={analise} respostas={respostas} aoEsquecer={aoEsquecer} />
      {analise.ligacoes.length > 0 ? (
        <Cartao titulo="Como as abas se ligam" descricao="Pelo código (ou, sem código, pelo nome) de uma aba na outra.">
          {analise.ligacoes.map((l) => <Texto key={`${l.abaFilha}-${l.abaMae}`}>{textoDaLigacao(analise, l)}</Texto>)}
        </Cartao>
      ) : null}
    </>
  ) : null;
  return (
    <ColunasDoAssistente largura={largura} apoio={apoio} principal={<>
      <Texto>{textoDaLeitura(analise)}</Texto>
      {temNomeDeAbaInvalido(analise.abas.map((a) => a.nome)) ? <Alerta tom="atencao" texto={AVISO_NOME_DE_ABA_INVALIDO} /> : null}
      <Cartao titulo="Abas da planilha" descricao="Cada aba foi reconhecida pelos títulos das colunas. Troque o tipo se estiver errado, ou ignore a aba.">
        <Grade gap={VAO_DOS_ITENS} colunas={colunasDosItens(CARTAO_DA_ABA, analise.abas.length)}>
        {analise.abas.map((a) => {
          const tipo = tipoDaAba(analise, respostas, a.indice);
          const trocado = respostas.tipos[a.indice] !== undefined;
          const formato = textoDoFormato(a);
          const alunos = textoDosAlunosDaAba(a);
          const ignorada = tipo === 'IGNORAR' || tipo === 'DESCONHECIDA';
          return (
            <View key={a.indice} style={[estilos.item, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
              <View style={estilos.textos}>
                <Texto variante="bloco">{`“${a.nome}”`}</Texto>
                <Texto variante="suave">{`${formato ? `${formato} · ` : ''}${a.linhas} ${a.linhas === 1 ? 'linha' : 'linhas'} · ${Object.keys(a.campos).length} colunas reconhecidas${trocado ? ` · reconhecida como ${rotuloDoTipoDeAba(a.tipo)}` : ''}`}</Texto>
                {alunos && !ignorada ? <Texto>{alunos}</Texto> : null}
                {a.formato === 'BLOCOS' && !ignorada ? (
                  <View style={estilos.blocos}>
                    {a.blocos.slice(0, BLOCOS_MOSTRADOS).map((b) => (
                      <Texto key={b.linha} variante="pequeno" cor={blocoFicaDeFora(b) ? cores.perigo : cores.textoSuave}>{textoDoBloco(b)}</Texto>
                    ))}
                    {a.blocos.length > BLOCOS_MOSTRADOS ? <Texto variante="pequeno" cor={cores.textoSuave}>{`E mais ${a.blocos.length - BLOCOS_MOSTRADOS} tabelas.`}</Texto> : null}
                  </View>
                ) : null}
                {abaRespondidaAntes(analise, respostas, a) ? <RespondidoAntes /> : null}
              </View>
              <EscolhaEmFolha rotulo={`Tipo da aba “${a.nome}”`} rotuloDoValor={rotuloDoTipoDeAba(tipo)} valor={tipo} opcoes={opcoes.some((o) => o.valor === tipo) ? opcoes : [{ valor: tipo, rotulo: rotuloDoTipoDeAba(tipo), detalhe: '' }, ...opcoes]}
                aoMudar={(v: TipoEscolhido) => aoMudar(escolherTipo(analise, respostas, a.indice, v))} style={estilos.escolha} />
            </View>
          );
        })}
        </Grade>
      </Cartao>
      {ambiguas.length > 0 ? (
        <Cartao titulo="Ligações ambíguas" descricao="Na aba de cima há mais de uma linha com o mesmo nome. Diga qual é; sem resposta, a linha não entra.">
          <Grade gap={VAO_DOS_ITENS} colunas={colunasDosItens(CARTAO_DA_ABA, ambiguas.length)}>
          {ambiguas.map((l) => {
            const escolhida = respostas.ligacoes[chaveDaLigacao(l.aba, l.linha)] ?? null;
            return (
              <View key={chaveDaLigacao(l.aba, l.linha)} style={[estilos.item, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
                <Texto style={estilos.textos}>{`Linha ${l.linha} da aba “${nomeDaAba(l.aba)}”`}</Texto>
                <EscolhaEmFolha rotulo={`Linha ${l.linha} de “${nomeDaAba(l.aba)}” liga à`} valor={escolhida}
                  rotuloDoValor={escolhida === null ? 'Não ligar' : `linha ${escolhida} de “${nomeDaAba(l.abaMae)}”`}
                  opcoes={[{ valor: null, rotulo: 'Não ligar' }, ...l.candidatas.map((c) => ({ valor: c, rotulo: `Linha ${c} da aba “${nomeDaAba(l.abaMae)}”` }))]}
                  aoMudar={(v: number | null) => aoMudar(escolherLigacao(respostas, l.aba, l.linha, v))} style={estilos.escolha} />
              </View>
            );
          })}
          </Grade>
        </Cartao>
      ) : null}
    </>} />
  );
}

/** Etapa 3: os nomes que pedem resposta (situação dos alunos, exercícios, alimentos e suplementos), com busca e "aceitar todos". */
function EtapaDosNomes({ analise, respostas, aoMudar, podeBiblioteca, preenchidas }: {
  analise: AnaliseDaPlanilha; respostas: EstadoDasRespostas; aoMudar: (r: EstadoDasRespostas) => void; podeBiblioteca: boolean; preenchidas: number;
}) {
  const p = pendencias(analise, respostas);
  const exercicios = useCarregar(podeBiblioteca && analise.exercicios.length > 0 ? 'planilha:exercicios' : null, () => listarExercicios());
  const alimentos = useCarregar(podeBiblioteca && analise.alimentos.length > 0 ? 'planilha:alimentos' : null, () => listarAlimentos());
  const soSituacoes = analise.exercicios.length === 0 && analise.alimentos.length === 0 && analise.suplementos.length === 0;
  const nada = soSituacoes && analise.situacoes.length === 0;
  return (
    <>
      {analise.situacoes.length > 0 ? <ListaDeSituacoes analise={analise} respostas={respostas} aoMudar={aoMudar} /> : null}
      {preenchidas > 0 ? <Alerta tom="sucesso" texto={AVISO_PREENCHIDO_AUTOMATICAMENTE} /> : null}
      {nada || soSituacoes ? (nada ? <Texto>Nenhum nome pede resposta: todos os exercícios e alimentos casaram com a biblioteca ou com a lista da planilha.</Texto> : null) : (
        <>
          <ListaComIcones titulo="Sem resposta vale a regra fixa" itens={[
            { icone: Tag, texto: 'O nome fica como na planilha.' },
            { icone: Pill, texto: 'O suplemento sem par vai para Medicação e ergogênicos.' },
          ]} />
          <Texto variante="pequeno">{`Ainda sem resposta: ${p.exercicios} exercícios prováveis, ${p.alimentos} alimentos prováveis e ${p.suplementos} suplementos sem sugestão.`}</Texto>
        </>
      )}
      {analise.exercicios.length > 0 ? (
        <ListaDeNomes titulo="Exercícios" lista="exercicios" perguntas={analise.exercicios} respostas={respostas} aoMudar={aoMudar}
          biblioteca={(exercicios.dados ?? []).map((e) => ({ id: e.id, nome: e.nome }))} />
      ) : null}
      {analise.alimentos.length > 0 ? (
        <ListaDeNomes titulo="Alimentos" lista="alimentos" perguntas={analise.alimentos} respostas={respostas} aoMudar={aoMudar}
          biblioteca={(alimentos.dados ?? []).map((a) => ({ id: a.id, nome: a.nome }))} />
      ) : null}
      {analise.suplementos.length > 0 ? <ListaDeSuplementos analise={analise} respostas={respostas} aoMudar={aoMudar} /> : null}
    </>
  );
}

/**
 * Situação dos alunos (15/12): a palavra que a regra não decide ("Pausado"), agrupada, com Ativo · Inativo e nada marcado.
 * Sem a escolha os alunos dela não entram: entrar ativo dispararia cobrança e convites; inativo esconderia o aluno.
 */
function ListaDeSituacoes({ analise, respostas, aoMudar }: { analise: AnaliseDaPlanilha; respostas: EstadoDasRespostas; aoMudar: (r: EstadoDasRespostas) => void }) {
  const { cores } = useTema();
  const aviso = avisoDasSituacoes(analise, respostas);
  const opcoes: { valor: SituacaoDoAlunoDaPlanilha | null; rotulo: string }[] = [{ valor: 'ATIVO', rotulo: 'Ativo' }, { valor: 'INATIVO', rotulo: 'Inativo' }];
  return (
    <Cartao titulo="Situação dos alunos" descricao="A planilha usa estas palavras na situação. Escolha Ativo ou Inativo para cada uma.">
      {aviso ? <Alerta tom="atencao" texto={aviso} /> : null}
      <Grade gap={VAO_DOS_ITENS} colunas={colunasDosItens(CARTAO_DO_NOME, analise.situacoes.length)}>
        {analise.situacoes.map((x) => (
          <View key={x.palavra} style={[estilos.item, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
            <View style={estilos.textos}>
              <Texto variante="bloco">{rotuloDaSituacao(x)}</Texto>
              {respostas.situacoes[x.palavra] ? null : <Texto variante="suave">Falta: definir situação</Texto>}
            </View>
            <Escolha descricao={`Situação de “${x.palavra}”`} opcoes={opcoes} valor={respostas.situacoes[x.palavra] ?? null}
              aoMudar={(v) => aoMudar(responderSituacao(respostas, x.palavra, v))} />
          </View>
        ))}
      </Grade>
    </Cartao>
  );
}

function ListaDeNomes({ titulo, lista, perguntas, respostas, aoMudar, biblioteca }: {
  titulo: string; lista: 'exercicios' | 'alimentos'; perguntas: readonly PerguntaDaPlanilha[]; respostas: EstadoDasRespostas;
  aoMudar: (r: EstadoDasRespostas) => void; biblioteca: readonly { id: string; nome: string }[];
}) {
  const { cores } = useTema();
  const [busca, setBusca] = useState('');
  const filtradas = filtrarPorNome(perguntas, busca);
  const mostradas = filtradas.slice(0, NOMES_POR_PAGINA);
  const provaveis = perguntas.filter((x) => x.nivel === 'PROVAVEL').length;
  const nomeDaBiblioteca = (id?: string) => biblioteca.find((b) => b.id === id)?.nome;
  return (
    <Cartao titulo={titulo} descricao={`${perguntas.length} ${perguntas.length === 1 ? 'nome' : 'nomes'} sem par certo na biblioteca (${provaveis} com sugestão).`}
      acoes={provaveis > 0 ? <Botao rotulo="Aceitar todos os prováveis" tipo="secundario" aoTocar={() => aoMudar(aceitarTodosOsProvaveis(respostas, lista, perguntas))} /> : undefined}>
      <View style={estilos.busca}><Campo rotulo={`Buscar em ${titulo.toLowerCase()}`} valor={busca} aoMudar={setBusca} autoCorrect={false} /></View>
      <Grade gap={VAO_DOS_ITENS} colunas={colunasDosItens(CARTAO_DO_NOME, mostradas.length)}>
      {mostradas.map((x) => {
        const r = respostas[lista][x.nome];
        const valor = valorDaResposta(r);
        const opcoes = opcoesDaPergunta(x, lista, biblioteca);
        const rotuloDoValor = r?.acao === 'BIBLIOTECA' ? `Biblioteca: ${nomeDaBiblioteca(r.id) ?? 'item escolhido'}` : opcoes.find((o) => o.valor === valor)?.rotulo;
        return (
          <View key={x.nome} style={[estilos.item, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
            <View style={estilos.textos}>
              <Texto variante="bloco">{x.nome}</Texto>
              <Texto variante="suave">{`${x.ocorrencias} ${x.ocorrencias === 1 ? 'vez' : 'vezes'} na planilha${x.sugestao ? ` · sugestão: “${x.sugestao}”` : ' · sem sugestão'}`}</Texto>
              {nomeRespondidoAntes(x, r) ? <RespondidoAntes /> : null}
            </View>
            <EscolhaEmFolha rotulo={`Resposta para “${x.nome}”`} titulo={`O que fazer com “${x.nome}”`} valor={valor} rotuloDoValor={rotuloDoValor}
              opcoes={opcoes} aoMudar={(v: string) => aoMudar(responderNome(respostas, lista, x.nome, respostaDoValor(v)))} style={estilos.escolha} />
          </View>
        );
      })}
      </Grade>
      {filtradas.length > mostradas.length ? <Texto variante="suave">{`Mostrando ${mostradas.length} de ${filtradas.length}. Use a busca para achar os outros.`}</Texto> : null}
      {filtradas.length === 0 ? <Texto variante="suave">Nenhum nome com essa busca.</Texto> : null}
    </Cartao>
  );
}

function ListaDeSuplementos({ analise, respostas, aoMudar }: { analise: AnaliseDaPlanilha; respostas: EstadoDasRespostas; aoMudar: (r: EstadoDasRespostas) => void }) {
  const { cores } = useTema();
  const [busca, setBusca] = useState('');
  const filtradas = filtrarPorNome(analise.suplementos, busca);
  const mostradas = filtradas.slice(0, NOMES_POR_PAGINA);
  const comSugestao = analise.suplementos.filter((x) => x.sugestao).length;
  return (
    <Cartao titulo="Suplementos e medicação" descricao="Diga para onde vai cada nome na dieta: Suplementação ou Medicação e ergogênicos."
      acoes={comSugestao > 0 ? <Botao rotulo="Aceitar as sugestões" tipo="secundario" aoTocar={() => aoMudar(aceitarSugestoesDeSuplemento(respostas, analise.suplementos))} /> : undefined}>
      <View style={estilos.busca}><Campo rotulo="Buscar em suplementos" valor={busca} aoMudar={setBusca} autoCorrect={false} /></View>
      <Grade gap={VAO_DOS_ITENS} colunas={colunasDosItens(CARTAO_DO_NOME, mostradas.length)}>
      {mostradas.map((x) => {
        const valor = respostas.suplementos[x.nome] ?? '';
        const opcoes = opcoesDoSuplemento(x);
        return (
          <View key={x.nome} style={[estilos.item, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
            <View style={estilos.textos}>
              <Texto variante="bloco">{x.nome}</Texto>
              <Texto variante="suave">{`${x.ocorrencias} ${x.ocorrencias === 1 ? 'vez' : 'vezes'}${x.sugestao ? ` · sugestão: ${ROTULOS_DO_DESTINO[x.sugestao]}` : ' · a biblioteca não reconhece'}`}</Texto>
              {suplementoRespondidoAntes(x, respostas.suplementos[x.nome]) ? <RespondidoAntes /> : null}
            </View>
            <EscolhaEmFolha rotulo={`Destino de “${x.nome}”`} valor={valor} rotuloDoValor={opcoes.find((o) => o.valor === valor)?.rotulo}
              opcoes={opcoes} aoMudar={(v: string) => aoMudar(responderSuplemento(respostas, x.nome, v === '' ? null : v as 'SUPLEMENTO' | 'SENSIVEL'))} style={estilos.escolha} />
          </View>
        );
      })}
      </Grade>
      {filtradas.length > mostradas.length ? <Texto variante="suave">{`Mostrando ${mostradas.length} de ${filtradas.length}. Use a busca para achar os outros.`}</Texto> : null}
    </Cartao>
  );
}

/** Prévia, coluna principal: o rascunho, os números, o que vai acontecer e os problemas. */
function Previa({ previa }: { previa: PreviaDaPlanilha }) {
  const c = previa.criacao;
  return (
    <>
      <Alerta tom="atencao" texto="Treinos e dietas entram em rascunho: nada é publicado e o aluno não vê nada até você revisar e publicar cada plano." />
      <Numeros itens={[
        { rotulo: 'Alunos novos', valor: c.alunosNovos },
        { rotulo: 'Pesos', valor: c.pesos },
        { rotulo: 'Treinos (rascunho)', valor: c.treinos },
        { rotulo: 'Dietas (rascunho)', valor: c.dietas },
      ]} />
      <Cartao titulo="O que vai acontecer">
        {frasesDaCriacao(c).map((f) => <Texto key={f}>{f}</Texto>)}
      </Cartao>
      {previa.problemas.length > 0 ? (
        <Cartao titulo="Problemas encontrados">
          <ListaComIcones itens={SOBRE_OS_PROBLEMAS} />
          <ProblemasAgrupados erros={errosDosProblemas(previa.problemas)} alem={previa.problemasAlem} />
        </Cartao>
      ) : null}
    </>
  );
}

/**
 * Prévia, coluna de apoio: o que fica de fora pelo perfil e as regras fixas que valem sem resposta. Função, não componente:
 * `null` sem nada disso faz a etapa ficar numa coluna só (um componente que devolve `null` ainda abriria a coluna vazia).
 */
function apoioDaPrevia(previa: PreviaDaPlanilha) {
  const pend = previa.pendencias;
  const pendentes = pend.exerciciosProvaveis + pend.alimentosProvaveis + pend.ligacoesAmbiguas + pend.suplementosSemClassificacao
    + pend.situacoesSemResposta;
  const validacao = previa.validacaoDosTreinos.erros + previa.validacaoDosTreinos.avisos > 0;
  if (previa.partesPuladas.length === 0 && pendentes === 0 && !validacao) return null;
  return (
    <>
      {previa.partesPuladas.length > 0 ? (
        <Cartao titulo="Fica de fora pelo seu perfil">
          {previa.partesPuladas.map((p) => <Alerta key={p.parte} tom="atencao" texto={textoDaPartePulada(p)} />)}
        </Cartao>
      ) : null}
      {pendentes > 0 || validacao ? (
        <Cartao titulo="Antes de confirmar">
          {pendentes > 0 ? (
            // A ressalva vale para todas as contagens (título da lista); só as que têm algo (sem "0 linhas ambíguas não entram").
            <ListaComIcones titulo="Sem resposta, valem as regras fixas" itens={[
              ...(pend.exerciciosProvaveis + pend.alimentosProvaveis > 0
                ? [{ icone: Tag, texto: `${pend.exerciciosProvaveis} exercícios e ${pend.alimentosProvaveis} alimentos ficam com o nome da planilha.` }] : []),
              ...(pend.suplementosSemClassificacao > 0 ? [{ icone: Pill, texto: `${pend.suplementosSemClassificacao} suplementos vão para Medicação e ergogênicos.` }] : []),
              ...(pend.ligacoesAmbiguas > 0 ? [{ icone: Ban, texto: `${pend.ligacoesAmbiguas} linhas ambíguas não entram.` }] : []),
              ...(pend.situacoesSemResposta > 0
                ? [{ icone: Ban, texto: `${pend.situacoesSemResposta} ${pend.situacoesSemResposta === 1 ? 'situação sem resposta: os alunos dela não entram' : 'situações sem resposta: os alunos delas não entram'}.` }] : []),
            ]} />
          ) : null}
          {pendentes > 0 ? <Texto variante="pequeno">Volte se quiser responder.</Texto> : null}
          {validacao ? (
            <ListaComIcones tom="aviso" itens={[{
              icone: Wrench,
              texto: `Ao publicar, os treinos montados teriam ${previa.validacaoDosTreinos.erros} problemas e ${previa.validacaoDosTreinos.avisos} avisos para corrigir no editor. Eles entram em rascunho mesmo assim.`,
            }]} />
          ) : null}
        </Cartao>
      ) : null}
    </>
  );
}

function Resultado({ resultado }: { resultado: ConfirmacaoDaPlanilha }) {
  return (
    <>
      <Alerta {...alertaDoResultado(resultado)} />
      <Cartao titulo="O que foi criado">
        {frasesDaCriacao(resultado.criados, true).map((f) => <Texto key={f}>{f}</Texto>)}
      </Cartao>
      {resultado.avisos.length > 0 ? (
        <Cartao titulo="Alunos salvos sem acesso ao app" descricao="O e-mail já é de outra conta. Troque o e-mail na ficha do aluno para liberar o acesso.">
          {resultado.avisos.map((a) => <Texto key={a.linha}>{`Linha ${a.linha} da aba de alunos`}</Texto>)}
        </Cartao>
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  // Na linha igualada da etapa 1 o cartão cresce até a altura do vizinho (mesma altura na linha).
  cartaoDaLinha: { flexGrow: 1 },
  // A busca não estica com o cartão: a largura de um campo de formulário.
  busca: { maxWidth: LARGURA_FORMULARIO },
  itemDaLista: { gap: 2 },
  // Um arranjo só (30/11): o nome e os detalhes em cima e a escolha embaixo (antes ela ia ao lado ou embaixo conforme o
  // texto, e os cartões da mesma linha ficavam de alturas diferentes). `flexGrow`: na grade, mesma altura na linha.
  item: { flexGrow: 1, gap: espaco(1.5), borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
  textos: { gap: 2 },
  // A escolha no pé do cartão: na mesma linha da grade, todas na mesma altura.
  escolha: { marginTop: 'auto' },
  blocos: { gap: 2, marginTop: espaco(0.5) },
});
