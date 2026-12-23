import { CreditCard, KeyRound, Lock, LockOpen, PencilLine, ShieldCheck, UserRound, Wallet } from 'lucide-react-native';
import { useRef, useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, View, type StyleProp, type TextInput, type ViewStyle } from 'react-native';

import type { JurosDoParcelamento, RecebimentoOnline, RecebimentoOnlineRequest } from '../../api/financeiroTipos';
import { removerRecebimentoOnline, salvarRecebimentoOnline } from '../../api/rotas';
import { chaveParaEnviar } from '../../dominio/campoDeChave';
import {
  jurosQueValem, normalizarInfiniteTag, OPCOES_DE_JUROS, rotuloDosJurosParaLeitura, temChaveParaJuros,
  ITENS_DA_CHAVE_DO_RECEBIMENTO, TEXTO_JUROS_DO_PARCELAMENTO, TITULO_JUROS_DO_PARCELAMENTO,
  validarJurosDoParcelamento, validarRecebimentoOnline,
} from '../../dominio/financeiro';
import { colunasDeQuemRecebe } from '../../dominio/colunasDosLembretes';
import { AVISO_SEM_DINHEIRO, avisoDosLinksDeInteressados, colunasDaInfinitePay, type ResultadoDaSecao } from '../../dominio/recebimento';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FORMULARIO, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoDeChave, semPreencher } from '../../ui/CampoDeChave';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { comIcones, ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { CampoEmDestaque } from './BlocoDaForma';
import { avisoDeConflito, ehConflito } from './comum';
import { useSecaoDoSalvar } from './SalvarDoRecebimento';

const TITULO = 'Recebimento online pela InfinitePay';

/**
 * "Como funciona" (11/12, pedido do Gustavo): os textos que já estavam no cartão (a descrição de baixo do título e o "Enquanto
 * isso" de quem ainda não configurou), reorganizados em regras curtas, na mesma lista com ícones do "Quem recebe e por onde".
 */
const COMO_FUNCIONA: readonly ItemComIcone[] = [
  { icone: CreditCard, texto: 'O aluno paga por Pix ou cartão num link da InfinitePay.' },
  { icone: Wallet, texto: 'O dinheiro cai direto na sua conta InfinitePay.' },
  { icone: ShieldCheck, texto: AVISO_SEM_DINHEIRO },
  { icone: PencilLine, texto: 'Enquanto não configurar, você segue registrando os pagamentos à mão.' },
];

/** Com e sem a chave, um caso por item: embaixo do campo, da chave gravada e na leitura (15/12: antes, uma frase só como ajuda do campo). */
const DA_CHAVE = comIcones(ITENS_DA_CHAVE_DO_RECEBIMENTO, [LockOpen, KeyRound]);
/** A explicação de cada opção do "Parcelamento no cartão"; só a da escolhida fica à vista (15/12). */
const DOS_JUROS = comIcones(TEXTO_JUROS_DO_PARCELAMENTO, [UserRound, Wallet]);

type Pergunta = 'chave' | 'tudo' | null;

/**
 * O cartão da InfinitePay nas integrações externas da aba Recebimento (`GET/PUT/DELETE /financeiro/recebimento-online`):
 * InfiniteTag, API Key e quem paga os juros do parcelamento. Carregando e com erro o cartão continua no lugar, com o título.
 * Salva pelo rodapé único da aba (`useSecaoDoSalvar`); remover a chave e remover tudo continuam aqui, na hora, com confirmação.
 * O formulário recebe `key={versao}`: salvar ou remover traz outra versão e ele nasce de novo, sem resto de digitação. A API
 * Key é só de escrita (a API nunca a devolve): o `CampoDeChave` nasce vazio e só aceita o que a pessoa digitou ou colou
 * (defeito de 28/11: o navegador gravava ali a senha do login); salvar sem digitar não manda `apiKey` e a gravada fica.
 */
export function InfinitePayConfiguracao({ dados, erro, carregando, recarregar, definir, podeAlterar, refDaTag, aoMudarTag, aoSalvarChaveNova, aviso, style, abreColunas }: {
  dados: RecebimentoOnline | null | undefined;
  erro: unknown;
  carregando: boolean;
  recarregar: () => void;
  definir: (novo: RecebimentoOnline) => void;
  podeAlterar: boolean;
  /** Para a forma "InfinitePay" levar o foco à InfiniteTag ao ser ligada sem ela. */
  refDaTag?: Ref<TextInput>;
  /** A InfiniteTag que está no campo (digitada ou descartada), para a prévia do aluno acompanhar antes de salvar. */
  aoMudarTag?: (tag: string) => void;
  /** Uma chave nova foi salva: o aviso de conferir a chave gravada (fora deste cartão) some. */
  aoSalvarChaveNova?: () => void;
  /** O aviso de conferir a chave gravada, logo acima da API Key (quando as integrações não recolhem; no celular ele fica fora). */
  aviso?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Nas três colunas da aba o formulário abre em colunas pela largura medida do corpo; na coluna única, nunca (D6). */
  abreColunas: boolean;
}) {
  // Medido no corpo do cartão, sem o teto (nunca na janela): o cartão muda de largura com as colunas da aba.
  const { cores, bordas } = useTema();
  const { largura: larguraDoCorpo, aoMedir } = useFaixaDeLargura();
  const colunas = colunasDaInfinitePay(larguraDoCorpo, abreColunas);
  // Quatro regras: 4 lado a lado no cartão largo, 2 + 2 no médio, uma embaixo da outra no estreito (a régua do "Quem recebe").
  const colunasDoComoFunciona = colunasDeQuemRecebe(larguraDoCorpo);
  let corpo;
  if (dados) {
    corpo = podeAlterar
      ? <Formulario key={dados.versao ?? 'novo'} dados={dados} aoMudar={definir} aoRecarregar={recarregar} refDaTag={refDaTag} aoMudarTag={aoMudarTag} aoSalvarChaveNova={aoSalvarChaveNova} aviso={colunas > 1 ? aviso : null} colunas={colunas} />
      : <Leitura dados={dados} />;
  } else if (erro) {
    corpo = (
      <MensagemErro texto={codigoApi(erro) === 'RECEBIMENTO_ONLINE_INDISPONIVEL' ? 'O recebimento online não está disponível agora.' : textoDoErro(erro)}
        erro={erro} tentarDeNovo={recarregar} />
    );
  } else {
    corpo = carregando ? <Esqueleto /> : null;
  }
  return (
    // O estado num selo à direita do título (11/12: antes era texto pequeno solto): âmbar enquanto falta configurar.
    <Cartao titulo={TITULO} nivel={3} style={style}
      acoes={dados ? <Selo texto={dados.configurado ? 'Configurado' : 'Ainda não configurado'} tipo={dados.configurado ? 'sucesso' : 'atencao'} /> : undefined}>
      {/* Em uma coluna, na largura de formulário (30/11), com o aviso da chave no topo. Nas três colunas da aba, com o cartão
          largo (08/12: o teto de 640 deixava o resto do cartão vazio em 2560 e 3440), o formulário ocupa o cartão em colunas
          (`colunasDaInfinitePay`), sem campo de 1600 px, e o aviso (só aparece a quem altera) vai para a coluna da API Key. */}
      {/* "Como funciona" logo depois dos passos (15/12): o cartão tem a altura do conteúdo, e a diferença para as colunas
          laterais fica no fim da coluna, nunca numa faixa vazia dentro do cartão (regra 4.10). */}
      <View onLayout={aoMedir} style={estilos.leitura}>
        {aviso || corpo ? (
          <View style={[estilos.leitura, colunas === 1 ? estilos.teto : null]}>
            {colunas === 1 ? aviso : null}
            {corpo}
          </View>
        ) : null}
        <View style={[estilos.comoFunciona, { borderTopColor: cores.divisor, borderTopWidth: bordas.item }]}>
          <Texto variante="secao">Como funciona</Texto>
          <ListaComIcones itens={COMO_FUNCIONA} colunas={colunasDoComoFunciona >= 4 ? 4 : colunasDoComoFunciona >= 2 ? 2 : 1} />
        </View>
      </View>
    </Cartao>
  );
}

function Leitura({ dados }: { dados: RecebimentoOnline }) {
  return (
    <View style={estilos.corpo}>
      <CamposEmLinha>
        <CampoLeitura rotulo="InfiniteTag" valor={dados.infiniteTag} />
        <CampoLeitura rotulo="API Key" valor={dados.apiKeyConfigurada ? 'Chave configurada' : 'Sem chave'} />
      </CamposEmLinha>
      <CampoLeitura rotulo={TITULO_JUROS_DO_PARCELAMENTO} valor={dados.configurado ? rotuloDosJurosParaLeitura(dados.jurosDoParcelamento) : null} />
      <ListaComIcones itens={DA_CHAVE} />
      <Texto variante="suave">Para mudar o recebimento online, peça a quem administra o financeiro.</Texto>
    </View>
  );
}

function Formulario({ dados, aoMudar, aoRecarregar, refDaTag, aoMudarTag, aoSalvarChaveNova, aviso, colunas }: {
  dados: RecebimentoOnline;
  aoMudar: (novo: RecebimentoOnline) => void;
  aoRecarregar: () => void;
  refDaTag?: Ref<TextInput>;
  aoMudarTag?: (tag: string) => void;
  aoSalvarChaveNova?: () => void;
  aviso?: ReactNode;
  colunas: 1 | 2 | 3;
}) {
  const { avisar } = useAviso();
  const { cores } = useTema();
  const [tag, setTag] = useState(dados.infiniteTag ?? '');
  // Só o que a pessoa digitou ou colou agora (`CampoDeChave`); nunca vem de `dados` (a API não devolve a chave).
  const [chave, setChave] = useState('');
  const [trocando, setTrocando] = useState(false);
  const [juros, setJuros] = useState<JurosDoParcelamento>(dados.jurosDoParcelamento ?? 'ALUNO');
  const [pergunta, setPergunta] = useState<Pergunta>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [tentou, setTentou] = useState(false);
  const refTag = useRef<TextInput | null>(null);
  const refChave = useRef<TextInput>(null);

  const campoDaChave = !dados.apiKeyConfigurada || trocando;
  const tagNormalizada = normalizarInfiniteTag(tag);
  const validacao = validarRecebimentoOnline({ infiniteTag: tag, apiKey: campoDaChave ? chave : '' });
  const doServidor = errosPorCampo(erro);
  const erroDaTag = tentou ? validacao.infiniteTag : (doServidor.infiniteTag ?? null);
  const erroDaChave = tentou ? validacao.apiKey : (doServidor.apiKey ?? null);
  // "Você" pede a chave: a que já existe ou uma válida digitada agora (assim dá para criar tag, chave e "Você" num salvar só).
  const temChave = temChaveParaJuros(dados.apiKeyConfigurada, campoDaChave ? chave : '');
  const jurosEscolhidos = jurosQueValem(juros, temChave);
  const erroDosJuros = tentou ? validarJurosDoParcelamento(jurosEscolhidos, temChave) : (doServidor.jurosDoParcelamento ?? null);
  // Sem nada gravado, vazio também é "sem mudança": o rodapé da aba só aparece com o que salvar.
  const mudou = tagNormalizada !== (dados.infiniteTag ?? '') || !!chave.trim() || jurosEscolhidos !== (dados.jurosDoParcelamento ?? 'ALUNO');
  // As mesmas mudanças que fazem a API cancelar os links (`RecebimentoOnlineService.salvar`).
  const trocaConta = dados.configurado && tagNormalizada !== dados.infiniteTag;
  const mudaOLink = trocaConta || (dados.configurado && (jurosEscolhidos !== dados.jurosDoParcelamento || (!dados.apiKeyConfigurada && !!chave.trim())));
  const avisoAoSalvar = mudaOLink ? avisoDosLinksDeInteressados(dados.linksDeInteressadosAbertos, trocaConta) : null;
  const avisoAoRemover = avisoDosLinksDeInteressados(dados.linksDeInteressadosAbertos, true);
  const avisoSemChave = avisoDosLinksDeInteressados(dados.linksDeInteressadosAbertos, false);
  const erroGeral = erro && !pergunta && Object.keys(doServidor).length === 0 ? erro : null;

  const descartar = () => {
    setTag(dados.infiniteTag ?? '');
    aoMudarTag?.(dados.infiniteTag ?? '');
    setChave('');
    setTrocando(false);
    setJuros(dados.jurosDoParcelamento ?? 'ALUNO');
    setTentou(false);
    setErro(null);
  };
  const mudarChave = (nova: string) => {
    setChave(nova);
    if (!temChaveParaJuros(dados.apiKeyConfigurada, nova)) setJuros('ALUNO');
  };

  const validar = (focar: boolean) => {
    setTentou(true);
    setErro(null);
    const ok = !validacao.infiniteTag && !validacao.apiKey;
    if (!ok && focar) (validacao.infiniteTag ? refTag : refChave).current?.focus();
    return ok;
  };

  const salvar = (): Promise<ResultadoDaSecao> => {
    const corpo: RecebimentoOnlineRequest = { infiniteTag: tagNormalizada, versao: dados.versao, jurosDoParcelamento: jurosEscolhidos };
    // Só a chave digitada ou colada nesta tela; sem ela o corpo não leva `apiKey` e a gravada fica.
    const nova = campoDaChave ? chaveParaEnviar(chave) : null;
    if (nova) corpo.apiKey = nova;
    return salvarRecebimentoOnline(corpo).then(
      (r) => {
        // Chave nova salva: o aviso de conferir não vale mais.
        if (nova) aoSalvarChaveNova?.();
        aoMudar(r);
        return 'salvo' as const;
      },
      (e: unknown) => {
        setChave('');
        if (ehConflito(e)) {
          avisar(avisoDeConflito('O recebimento online foi alterado'), 'neutro');
          aoRecarregar();
          return 'recarregado' as const;
        }
        // Erro de validação do servidor aparece no campo (nenhuma mensagem repete a chave); os outros, aqui embaixo.
        setTentou(false);
        setErro(e);
        const campos = errosPorCampo(e);
        if (campos.infiniteTag) refTag.current?.focus();
        else if (campos.apiKey) refChave.current?.focus();
        return 'erro' as const;
      },
    );
  };

  useSecaoDoSalvar('infinitepay', { rotulo: 'InfinitePay', mudou, validar, salvar, descartar });

  const concluir = (acao: () => Promise<unknown>, depois: () => void) => {
    setEnviando(true);
    setErro(null);
    acao().then(
      () => {
        setEnviando(false);
        setPergunta(null);
        depois();
      },
      (e: unknown) => {
        setEnviando(false);
        if (ehConflito(e)) {
          setPergunta(null);
          avisar(avisoDeConflito('O recebimento online foi alterado'), 'neutro');
          aoRecarregar();
          return;
        }
        setErro(e);
      },
    );
  };

  const removerChave = () => concluir(
    // Sem chave não há "Você": a remoção já manda os juros de volta para o aluno (senão a API recusa com 422).
    () => salvarRecebimentoOnline({
      infiniteTag: dados.infiniteTag ?? tagNormalizada, removerApiKey: true, jurosDoParcelamento: 'ALUNO', versao: dados.versao,
    }).then((r) => { aoMudar(r); }),
    () => avisar('Chave removida.', 'sucesso'),
  );

  const removerTudo = () => concluir(
    () => removerRecebimentoOnline(dados.versao).then(() => {
      aoMudar({ habilitado: dados.habilitado, configurado: false, infiniteTag: null, apiKeyConfigurada: false, jurosDoParcelamento: null, versao: null, linksDeInteressadosAbertos: 0 });
    }),
    () => avisar('Recebimento online removido.', 'sucesso'),
  );

  // Os três passos (11/12): empilhados no cartão estreito; lado a lado, cada grupo numa raia com contorno (09/12, como as raias
  // do Kanban), campos no topo; em 3 colunas as raias têm a altura da mais alta, em 2 cada uma a do seu conteúdo (15/12). Em 2 colunas a conta (passos 1 e 2) numa raia e o parcelamento na outra;
  // em 3, uma raia por passo, as três com a mesma largura.
  const raia = colunas > 1 ? [estilos.raia, { borderColor: cores.borda }] : null;
  const rotuloDaChave = !campoDaChave ? 'API Key' : trocando ? 'Nova API Key' : 'API Key (opcional)';
  const campoDaTag = (
    // Id e atributos neutros: o navegador punha aqui o e-mail do login (defeito de 28/11). O rótulo é o título do passo.
    <Campo ref={(no) => { refTag.current = no; entregarRef(refDaTag, no); }} rotulo="InfiniteTag" rotuloOculto valor={tag}
      aoMudar={(t) => { setTag(normalizarInfiniteTag(t)); aoMudarTag?.(normalizarInfiniteTag(t)); setErro(null); }} erro={erroDaTag}
      ajuda="É o seu identificador na InfinitePay. Pode digitar com ou sem o $; aqui ele aparece sem."
      maxLength={60} {...semPreencher('infinitetag')} />
  );

  return (
    <View style={estilos.corpo}>
      {!dados.configurado ? <Texto variante="suave">Informe a sua InfiniteTag para o aluno poder pagar pelo link.</Texto> : null}
      {/* A mesma árvore nos três arranjos: só o estilo muda, os campos não remontam. */}
      {/* Em 2 colunas (15/12) cada raia tem a altura do conteúdo (`colunasLivres`): o passo 3, enxuto, ao lado dos passos 1 e 2
          empilhados, esticado ficaria com um bloco vazio. Em 3, uma raia por passo, todas da mesma altura. */}
      <View style={[estilos.secoes, colunas > 1 ? estilos.secoesLado : null, colunas === 2 ? estilos.secoesNoTopo : null]}
        {...(colunas === 2 ? ({ dataSet: { colunasLivres: 'sim' } } as object) : {})}>
        <View style={[estilos.conta, colunas === 2 ? [estilos.parte, raia] : null, colunas === 3 ? estilos.contaLado : null]}>
          <Passo numero={1} titulo="InfiniteTag" style={colunas === 3 ? [estilos.parte, raia] : null}>
            {/* Sem a InfiniteTag o aluno não vê o botão: o campo que falta fica em destaque. */}
            {dados.configurado ? campoDaTag : <CampoEmDestaque>{campoDaTag}</CampoEmDestaque>}
          </Passo>
          <Passo numero={2} titulo={rotuloDaChave} style={colunas === 3 ? [estilos.parte, raia] : null}>
            {aviso}
            {campoDaChave ? (
              <View style={estilos.chave}>
                <CampoDeChave ref={refChave} id="chave-infinitepay" rotulo={rotuloDaChave} rotuloOculto valor={chave}
                  aoMudar={(t) => { mudarChave(t); setErro(null); }} erro={erroDaChave} maxLength={300} />
                <ListaComIcones itens={DA_CHAVE} compacta />
                {trocando ? <LinhaDeAcoes><Botao rotulo="Cancelar a troca" tipo="fantasma" aoTocar={() => { setTrocando(false); setChave(''); }} /></LinhaDeAcoes> : null}
              </View>
            ) : (
              <View style={[estilos.chave, estilos.grupoDaChave]}>
                <Texto>Chave configurada</Texto>
                <ListaComIcones itens={DA_CHAVE} />
                <LinhaDeAcoes>
                  <Botao rotulo="Trocar chave" tipo="secundario" aoTocar={() => { setChave(''); setTrocando(true); requestAnimationFrame(() => refChave.current?.focus()); }} />
                  <Botao rotulo="Remover chave" tipo="perigoTexto" aoTocar={() => { setErro(null); setPergunta('chave'); }} />
                </LinhaDeAcoes>
              </View>
            )}
          </Passo>
        </View>
        {/* Passo 3 enxuto (15/12), para os três passos terem a mesma altura sem sobra embaixo do 1 e do 2: o motivo do "Você"
            desabilitado é o chip ao lado do título (só sem a chave), e embaixo do seletor só a explicação da opção escolhida. */}
        <Passo numero={3} titulo="Parcelamento no cartão" style={colunas > 1 ? [estilos.parte, raia] : null}
          aoLadoDoTitulo={temChave ? null : <Selo texto="precisa da API Key" Icone={Lock} pilula />}>
          <Escolha rotulo={TITULO_JUROS_DO_PARCELAMENTO} valor={jurosEscolhidos} aoMudar={setJuros}
            opcoes={OPCOES_DE_JUROS.map((o) => (o.valor === 'TREINADOR' ? { ...o, desabilitada: !temChave } : { ...o }))} />
          <View accessibilityLiveRegion="polite">
            <ListaComIcones itens={[DOS_JUROS[jurosEscolhidos === 'TREINADOR' ? 1 : 0]]} />
          </View>
          {erroDosJuros ? <Texto variante="pequeno" cor={cores.perigo} accessibilityLiveRegion="polite">{erroDosJuros}</Texto> : null}
        </Passo>
      </View>
      {avisoAoSalvar ? <Texto variante="pequeno" cor={cores.atencao} accessibilityLiveRegion="polite">{avisoAoSalvar}</Texto> : null}
      {erroGeral ? <MensagemErro texto={textoDoErro(erroGeral)} erro={erroGeral} /> : null}
      {/* Remover tudo é raro e destrutivo: fica no fim do cartão, longe do Salvar do rodapé, com confirmação. */}
      {dados.configurado ? (
        <LinhaDeAcoes>
          <Botao rotulo="Remover recebimento online" tipo="perigoTexto" aoTocar={() => { setErro(null); setPergunta('tudo'); }} />
        </LinhaDeAcoes>
      ) : null}
      <PainelConfirmacao visivel={pergunta === 'chave'} titulo="Remover a chave?"
        mensagem={`A chave é apagada. Os links voltam a ser gerados sem ela, e então podem ser pagos mais de uma vez e não vencem.${dados.jurosDoParcelamento === 'TREINADOR' ? ' Sem a chave os juros do parcelamento voltam a ser do aluno.' : ''}`}
        rotuloConfirmar="Remover chave" rotuloCancelar="Voltar" perigo carregando={enviando}
        aoConfirmar={removerChave} aoCancelar={() => setPergunta(null)}>
        {avisoSemChave ? <Texto cor={cores.atencao}>{avisoSemChave}</Texto> : null}
        {/* Remover grava na hora e o formulário nasce de novo com a resposta: o que não foi salvo some junto. */}
        {mudou ? <Texto variante="suave">As alterações ainda não salvas da InfinitePay também serão descartadas.</Texto> : null}
        {erro && pergunta === 'chave' ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      </PainelConfirmacao>
      <PainelConfirmacao visivel={pergunta === 'tudo'} titulo="Remover o recebimento online?"
        mensagem="A InfiniteTag e a chave são apagadas e o aluno deixa de ver o Pagar. Os pagamentos já registrados continuam nas cobranças."
        rotuloConfirmar="Remover recebimento online" rotuloCancelar="Voltar" perigo carregando={enviando}
        aoConfirmar={removerTudo} aoCancelar={() => setPergunta(null)}>
        {avisoAoRemover ? <Texto cor={cores.atencao}>{avisoAoRemover}</Texto> : null}
        {mudou ? <Texto variante="suave">As alterações ainda não salvas da InfinitePay também serão descartadas.</Texto> : null}
        {erro && pergunta === 'tudo' ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      </PainelConfirmacao>
    </View>
  );
}

/**
 * Um passo da configuração (11/12): o número num círculo neutro (o desenho do `PassosDaInscricao`, sem a cor da marca: aqui não
 * há passo "atual") e o título, que é também o nome do campo (o rótulo do campo fica só para o leitor de tela). O título é h4,
 * abaixo do h3 do cartão.
 */
function Passo({ numero, titulo, aoLadoDoTitulo, style, children }: {
  numero: 1 | 2 | 3; titulo: string; aoLadoDoTitulo?: ReactNode; style?: StyleProp<ViewStyle>; children: ReactNode;
}) {
  const { cores } = useTema();
  return (
    <View testID={`passo-infinitepay-${numero}`} style={[estilos.passo, style]}>
      <View style={estilos.cabecaDoPasso}>
        <View aria-hidden style={[estilos.numero, { borderColor: cores.bordaCampo }]}>
          <Texto variante="rotulo" numerico cor={cores.texto}>{String(numero)}</Texto>
        </View>
        <Texto variante="rotulo" cor={cores.texto} role="heading" aria-level={4} style={estilos.tituloDoPasso}>{titulo}</Texto>
        {aoLadoDoTitulo}
      </View>
      {children}
    </View>
  );
}

/** O ref de fora (a forma "InfinitePay", para o foco) segue recebendo o campo, junto com o daqui. */
function entregarRef(destino: Ref<TextInput> | undefined, no: TextInput | null) {
  if (typeof destino === 'function') destino(no);
  else if (destino) destino.current = no;
}

const estilos = StyleSheet.create({
  // O mesmo vão que o corpo do `Cartao` dava ao aviso e ao formulário.
  leitura: { gap: espaco(2), width: '100%' },
  // Em uma coluna, na largura de formulário, alinhado à esquerda (30/11: em 2560 e 3440 os campos esticavam até ~1600 px).
  teto: { maxWidth: LARGURA_FORMULARIO },
  corpo: { gap: espaco(3) },
  secoes: { gap: espaco(3) },
  secoesLado: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(2) },
  secoesNoTopo: { alignItems: 'flex-start' },
  parte: { flex: 1, minWidth: 0 },
  raia: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
  // Passos 1 e 2: um embaixo do outro (1 e 2 colunas) ou lado a lado, cada um na sua raia (3 colunas, com o dobro da largura).
  conta: { gap: espaco(3) },
  contaLado: { flex: 2, minWidth: 0, flexDirection: 'row', alignItems: 'stretch', gap: espaco(2) },
  passo: { gap: espaco(1.5) },
  cabecaDoPasso: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  numero: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tituloDoPasso: { flexShrink: 1, fontSize: 15, lineHeight: 20 },
  // Rótulo, valor e botões da chave gravada são um grupo (8); o grupo seguinte fica no `passo` (12) mais a margem: o dobro.
  chave: { gap: espaco(1) },
  grupoDaChave: { marginBottom: espaco(0.5) },
  // Fecha o cartão: o fio `divisor` em cima, logo depois dos passos.
  comoFunciona: { gap: espaco(1.5), paddingTop: espaco(2) },
});
