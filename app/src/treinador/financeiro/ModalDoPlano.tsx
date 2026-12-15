import { CalendarClock, CircleDollarSign, EyeOff, FileText, Handshake, Link2, ListChecks, ReceiptText, Scale, ShieldCheck, Tags, UserRound } from 'lucide-react-native';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { PeriodoDoPlano, PlanoResponse } from '../../api/financeiroTipos';
import { alterarPlanoComercial, criarPlanoComercial } from '../../api/rotas';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { LIMITES, OPCOES_DE_PERIODICIDADE, rotuloDaPeriodicidade, validarPlano } from '../../dominio/financeiro';
import { centavosDaTela, centavosParaCampo, centavosParaTela } from '../../dominio/formatos';
import { LINK_DO_PLANO_MAXIMO, lerLinkDoPlano } from '../../dominio/formasDeRecebimento';
import { kiwifyDoPlanoParaEnvio, perdeAKiwify, ROTULO_DO_PRODUTO } from '../../dominio/kiwify';
import { AJUDA_DO_QUE_INCLUI, erroDoQueInclui, textoDoQueInclui } from '../../dominio/planosAtivos';
import {
  AJUDA_DA_REGRA_DE_SAIDA, AJUDA_DO_LINK_DO_PLANO, AJUDA_DO_MINIMO, AJUDA_DO_VALOR, fraseCorrida, SOBRE_A_PREVIA, textoDoEquivalenteMensal,
  textoDoMinimoNaLista,
} from '../../dominio/planosComerciais';
import { AJUDA_MOSTRAR_NA_INSCRICAO_EM_ITENS, apareceNaInscricao, ROTULO_MOSTRAR_NA_INSCRICAO } from '../../dominio/planosDaInscricao';
import {
  errosDoMinimoDoServidor, minimoDoPlanoParaEnvio, minimoDoPlanoParaForm, planoPodeTerMinimo, REGRA_DE_SAIDA_MAXIMA,
} from '../../dominio/saidaDoPlano';
import { EscolhaDoPlano } from '../../publico/inscricao/EscolhaDoPlano';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Interruptor } from '../../ui/Campos';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { MensagemErro } from '../../ui/Estados';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { comIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { elementoDaWeb } from '../painel/edicao/tipos';
import { avisoDeConflito, CampoMoeda, ehConflito } from './comum';
import { KiwifyNoPlano } from './KiwifyNoPlano';

/** Largura do modal no PC (pedido de 15/12, ~900): formulário e prévia lado a lado. No celular, tela cheia. */
export const LARGURA_DO_MODAL_DO_PLANO = 900;
/** Corpo do modal a partir do qual a prévia vai para o lado do formulário; abaixo, fica embaixo dele. */
const CORPO_EM_DUAS_COLUNAS = 720;

type Inclui = 'TREINO' | 'DIETA';
const OPCOES_DO_QUE_INCLUI = [{ valor: 'TREINO' as const, rotulo: 'Treino' }, { valor: 'DIETA' as const, rotulo: 'Dieta' }];

const ITENS_DO_VALOR = comIcones(AJUDA_DO_VALOR, [CircleDollarSign, Handshake]);
const ITENS_DO_MINIMO = comIcones(AJUDA_DO_MINIMO, [CalendarClock, EyeOff, FileText, CalendarClock]);
const ITENS_DA_REGRA = comIcones(AJUDA_DA_REGRA_DE_SAIDA, [FileText, UserRound, Scale]);
const ITENS_DO_LINK = comIcones(AJUDA_DO_LINK_DO_PLANO, [Link2, ReceiptText, EyeOff]);
const ITENS_DA_INSCRICAO = comIcones(AJUDA_MOSTRAR_NA_INSCRICAO_EM_ITENS, [ListChecks, ShieldCheck]);
const ITENS_DA_PREVIA = comIcones(SOBRE_A_PREVIA, [Tags, CircleDollarSign, EyeOff]);

/**
 * Novo/Editar plano comercial (redesenho de 15/12, `docs/planos/planos-comerciais-redesenho-15-12.md`): modal de 900 px no
 * PC (tela cheia no celular) com o formulário em seções (Plano, Cobrança) à esquerda e, à direita, numa coluna que gruda no topo, a prévia
 * do cartão como o interessado vê no link de inscrição e a seção Onde aparece (numa coluna só, ela vem depois de Cobrança). As explicações longas moram no ⓘ de cada campo (lista com ícones);
 * embaixo do campo, uma linha curta. Nenhuma regra mudou: o corpo do POST/PUT é o de antes.
 */
export function ModalDoPlano({ plano, podeAlterar, aoFechar, aoMudar }: {
  plano: PlanoResponse | null;
  podeAlterar: boolean;
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const { avisar } = useAviso();
  const { cores, marca: marcaDoTema } = useTema();
  const editavel = podeAlterar && !plano?.arquivado;
  const inicial = minimoDoPlanoParaForm(plano);
  const [nome, setNome] = useState(plano?.nome ?? '');
  const [valor, setValor] = useState(centavosParaCampo(plano?.valorCentavos));
  const [periodicidade, setPeriodicidade] = useState<PeriodoDoPlano>(plano?.periodicidade ?? 'MENSAL');
  const [tempoMinimo, setTempoMinimo] = useState(inicial.tempoMinimoTexto);
  const [regraDeSaida, setRegraDeSaida] = useState(inicial.regraDeSaidaTexto);
  const [link, setLink] = useState(plano?.linkDePagamento ?? '');
  // Plano novo inclui tudo (D1 dos planos ativos); o antigo traz o que está gravado.
  const [incluiTreino, setIncluiTreino] = useState(plano?.incluiTreino ?? true);
  const [incluiDieta, setIncluiDieta] = useState(plano?.incluiDieta ?? true);
  // Plano novo aparece na inscrição (padrão da API); desmarcado = plano interno, fora dos links públicos.
  const [naInscricao, setNaInscricao] = useState(apareceNaInscricao(plano ?? {}));
  // Assinatura pela Kiwify (D17): só com a chave ligada aparece; desligada, o corpo reenvia o gravado (o PUT substitui inteiro).
  const { kiwifyHabilitada, marca } = useSessao();
  const [kiwifyLigado, setKiwifyLigado] = useState(plano?.kiwifyAssinatura === true);
  const [produtoKiwify, setProdutoKiwify] = useState(plano?.kiwifyProdutoId ?? '');
  const [errosDoServidor, setErrosDoServidor] = useState<{
    tempoMinimo?: string; regraDeSaida?: string; link?: string; inclui?: string; kiwifyAssinatura?: string; kiwifyProdutoId?: string;
  }>({});
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const { largura, aoMedir } = useFaixaDeLargura();
  const [dicaAberta, setDicaAberta] = useState<string | null>(null);

  // Retrato dos campos ao abrir: o "Alterações não salvas" e o "Sair sem salvar?" comparam com ele.
  const retrato = (): string => JSON.stringify([nome, valor, periodicidade, tempoMinimo, regraDeSaida, link, incluiTreino, incluiDieta, naInscricao, kiwifyLigado, produtoKiwify]);
  const [original] = useState(retrato);
  const alterado = editavel && retrato() !== original;
  const { fechar, aviso } = useFecharComAviso(true, alterado, aoFechar);

  const centavos = centavosDaTela(valor);
  const problema = validarPlano({ nome, valorCentavos: centavos });
  const comMinimo = planoPodeTerMinimo(periodicidade);
  const minimo = minimoDoPlanoParaEnvio({ periodicidade, tempoMinimoTexto: tempoMinimo, regraDeSaidaTexto: regraDeSaida });
  // Campo a campo: o do servidor vira `undefined` ao digitar, e espalhar o objeto apagaria o erro da tela junto.
  const locais = tentou && !minimo.ok ? minimo.erros : {};
  const errosDoMinimo = {
    tempoMinimo: errosDoServidor.tempoMinimo ?? locais.tempoMinimo,
    regraDeSaida: errosDoServidor.regraDeSaida ?? locais.regraDeSaida,
  };
  const linkLido = lerLinkDoPlano(link);
  const erroDoLink = errosDoServidor.link ?? (tentou ? linkLido.erro : null);
  // Os dois desligados: o erro aparece na hora (o gesto já é a tentativa), não só ao salvar.
  const erroDoGrupo = errosDoServidor.inclui ?? erroDoQueInclui(incluiTreino, incluiDieta);
  // Trocar a periodicidade de um plano que tinha mínimo apaga o mínimo e a regra ao salvar: a tela avisa antes.
  const perdeMinimo = !comMinimo && !!(plano?.tempoMinimoMeses || plano?.regraDeSaida);
  const kiwify = kiwifyDoPlanoParaEnvio({ habilitada: kiwifyHabilitada, periodicidade, ligado: kiwifyLigado, produtoTexto: produtoKiwify, gravado: plano });
  const equivalente = textoDoEquivalenteMensal(centavos, periodicidade);

  const falhar = (e: unknown) => {
    setEnviando(false);
    if (ehConflito(e)) {
      avisar(avisoDeConflito('O plano foi alterado'), 'neutro');
      aoMudar();
      aoFechar();
      return;
    }
    const porCampo = errosDoMinimoDoServidor(e);
    const doServidor = errosPorCampo(e);
    const doLink = doServidor.linkDePagamento;
    const doQueInclui = doServidor.incluiTreino ?? doServidor.incluiDieta;
    const { kiwifyAssinatura, kiwifyProdutoId } = doServidor;
    if (porCampo.tempoMinimo || porCampo.regraDeSaida || doLink || doQueInclui || kiwifyAssinatura || kiwifyProdutoId) {
      setErrosDoServidor({ ...porCampo, link: doLink, inclui: doQueInclui, kiwifyAssinatura, kiwifyProdutoId });
      return;
    }
    setErro(e);
  };

  const salvar = () => {
    setTentou(true);
    if (problema || centavos === null || !minimo.ok || linkLido.erro || erroDoQueInclui(incluiTreino, incluiDieta) || kiwify.erro) return;
    setEnviando(true);
    setErro(null);
    setErrosDoServidor({});
    // O `PUT` substitui inteiro: os campos opcionais vão sempre (mínimo e regra nulos fora do plano mensal; o link nulo apaga).
    const corpo = {
      nome: nome.trim(), valorCentavos: centavos, periodicidade, tempoMinimoMeses: minimo.tempoMinimoMeses, regraDeSaida: minimo.regraDeSaida,
      linkDePagamento: linkLido.valor, incluiTreino, incluiDieta, mostrarNaInscricao: naInscricao, kiwifyAssinatura: kiwify.kiwifyAssinatura, kiwifyProdutoId: kiwify.kiwifyProdutoId,
      versao: plano?.versao ?? null,
    };
    (plano ? alterarPlanoComercial(plano.id, corpo) : criarPlanoComercial(corpo)).then(() => {
      setEnviando(false);
      avisar(plano ? 'Plano salvo.' : 'Plano criado.', 'sucesso');
      aoMudar();
      aoFechar();
    }, falhar);
  };

  const marcadosDoQueInclui: Inclui[] = [incluiTreino ? 'TREINO' : null, incluiDieta ? 'DIETA' : null].filter((v): v is Inclui => v !== null);
  const mudarOQueInclui = (marcados: Inclui[]) => {
    setIncluiTreino(marcados.includes('TREINO'));
    setIncluiDieta(marcados.includes('DIETA'));
    setErrosDoServidor((e) => ({ ...e, inclui: undefined }));
  };

  const formulario = editavel ? (
    <>
      <Secao titulo="Plano">
        <Campo rotulo="Nome do plano" valor={nome} aoMudar={setNome} maxLength={LIMITES.nomeDoPlano}
          erro={tentou && !nome.trim() ? 'Informe o nome do plano.' : null} />
        <View style={estilos.grupo}>
          <ChipsMultiplos rotulo="O que inclui" opcoes={OPCOES_DO_QUE_INCLUI} marcados={marcadosDoQueInclui} aoMudar={mudarOQueInclui} />
          {erroDoGrupo ? <MensagemDeErro erro={erroDoGrupo} /> : <Texto variante="pequeno">{AJUDA_DO_QUE_INCLUI}</Texto>}
        </View>
      </Secao>
      <Secao titulo="Cobrança" chaves={['valor', 'minimo', 'regra']}>
        <Camada chaves={['valor']} style={estilos.linhaDoValor}>
          <Camada chaves={['valor']} style={estilos.valor}>
            <RotuloComDica chave="valor" rotulo="Valor" dica="Como funciona o valor" itens={ITENS_DO_VALOR} frases={AJUDA_DO_VALOR} />
            <CampoMoeda mascara rotulo="Valor" rotuloOculto rotuloAcessivel="Valor" texto={valor} aoMudar={setValor}
              erro={tentou && centavos === null ? 'Informe um valor maior que zero, por exemplo 150,00.' : null} />
          </Camada>
          <View style={estilos.periodicidade}>
            <EscolhaSuspensa rotulo="Periodicidade" semBusca valor={periodicidade} aoMudar={setPeriodicidade}
              opcoes={OPCOES_DE_PERIODICIDADE.map((o) => ({ valor: o.valor, rotulo: o.rotulo }))} />
          </View>
        </Camada>
        {equivalente !== '—' ? <Texto variante="suave" style={estilos.tabular} accessibilityLiveRegion="polite">{`Equivalente mensal: ${equivalente}`}</Texto> : null}
        {perdeMinimo ? <Texto variante="pequeno">Tempo mínimo e regra de saída valem só no plano mensal: ao salvar com outra periodicidade, eles são apagados.</Texto> : null}
        {comMinimo ? (
          <>
            <Camada chaves={['minimo']} style={estilos.minimo}>
              <RotuloComDica chave="minimo" rotulo="Tempo mínimo (meses)" dica="Como funciona o mínimo" itens={ITENS_DO_MINIMO} frases={AJUDA_DO_MINIMO} />
              <Campo numerico rotulo="Tempo mínimo (meses)" rotuloOculto valor={tempoMinimo}
                aoMudar={(t) => { setTempoMinimo(t.replace(/\D/g, '')); setErrosDoServidor((e) => ({ ...e, tempoMinimo: undefined })); }}
                keyboardType="number-pad" inputMode="numeric" maxLength={2} placeholder="Sem mínimo" erro={errosDoMinimo.tempoMinimo ?? null}
                ajuda="De 1 a 60. Em branco, sem mínimo." />
            </Camada>
            <Camada chaves={['regra']}>
              <RotuloComDica chave="regra" rotulo="Regra de saída" dica="Para que serve a regra" itens={ITENS_DA_REGRA} frases={AJUDA_DA_REGRA_DE_SAIDA} />
              <Campo rotulo="Regra de saída" rotuloOculto valor={regraDeSaida}
                aoMudar={(t) => { setRegraDeSaida(t); setErrosDoServidor((e) => ({ ...e, regraDeSaida: undefined })); }}
                linhas={3} maxLength={REGRA_DE_SAIDA_MAXIMA} erro={errosDoMinimo.regraDeSaida ?? null}
                ajuda="Só a equipe vê, ao encerrar o plano." />
            </Camada>
          </>
        ) : null}
        {/* Depois da periodicidade, de que ele depende (só mensal): a outra forma de cobrar o plano. */}
        {kiwifyHabilitada ? (
          <KiwifyNoPlano periodicidade={periodicidade} ligado={kiwifyLigado} perde={perdeAKiwify(plano, periodicidade)}
            aoMudarLigado={(v) => { setKiwifyLigado(v); setErrosDoServidor((e) => ({ ...e, kiwifyAssinatura: undefined, kiwifyProdutoId: undefined })); }}
            produto={produtoKiwify} aoMudarProduto={(t) => { setProdutoKiwify(t); setErrosDoServidor((e) => ({ ...e, kiwifyProdutoId: undefined })); }}
            erroDoProduto={errosDoServidor.kiwifyProdutoId ?? (tentou ? kiwify.erro : null)} erroDaAssinatura={errosDoServidor.kiwifyAssinatura ?? null} />
        ) : null}
      </Secao>
    </>
  ) : (
    <>
      {plano?.arquivado ? <Texto variante="suave">Plano arquivado: não aceita novas contratações nem edição.</Texto> : null}
      <Secao titulo="Plano">
        <CampoLeitura rotulo="Nome do plano" valor={plano?.nome} />
        {textoDoQueInclui(plano) ? <CampoLeitura rotulo="O que inclui" valor={textoDoQueInclui(plano)} /> : null}
      </Secao>
      <Secao titulo="Cobrança">
        <View style={estilos.linhaDoValor}>
          <View style={estilos.valor}><CampoLeitura rotulo="Valor" valor={centavosParaTela(plano?.valorCentavos)} /></View>
          <View style={estilos.periodicidade}><CampoLeitura rotulo="Periodicidade" valor={rotuloDaPeriodicidade(plano?.periodicidade)} /></View>
        </View>
        {plano && equivalente !== '—' ? <Texto variante="suave" style={estilos.tabular}>{`Equivalente mensal: ${equivalente}`}</Texto> : null}
        {plano && planoPodeTerMinimo(plano.periodicidade) ? (
          <>
            <CampoLeitura rotulo="Tempo mínimo" valor={textoDoMinimoNaLista(plano)} />
            {plano.regraDeSaida ? <CampoLeitura rotulo="Regra de saída" valor={plano.regraDeSaida} /> : null}
          </>
        ) : null}
        {kiwifyHabilitada && plano?.kiwifyAssinatura ? <CampoLeitura rotulo={ROTULO_DO_PRODUTO} valor={plano.kiwifyProdutoId} /> : null}
      </Secao>
    </>
  );

  // "Onde aparece" fica depois de Cobrança numa coluna só e, em duas, embaixo da prévia (as duas falam da inscrição).
  const ondeAparece = editavel ? (
      <Secao titulo="Onde aparece" chaves={['inscricao', 'link']}>
        <Camada chaves={['inscricao']} style={estilos.comDica}>
          <View style={estilos.encolher}>
            <Interruptor rotulo={ROTULO_MOSTRAR_NA_INSCRICAO} valor={naInscricao} aoMudar={setNaInscricao}
              ajuda={naInscricao ? 'Aparece nos links de inscrição.' : 'Plano interno: fora dos links de inscrição.'} />
          </View>
          <Dica chave="inscricao" rotulo="Quem vê o plano na inscrição" frases={AJUDA_MOSTRAR_NA_INSCRICAO_EM_ITENS} itens={ITENS_DA_INSCRICAO} />
        </Camada>
        <Camada chaves={['link']}>
          <RotuloComDica chave="link" rotulo="Link de pagamento (opcional)" dica="Como funciona o link" itens={ITENS_DO_LINK} frases={AJUDA_DO_LINK_DO_PLANO} />
          <Campo rotulo="Link de pagamento (opcional)" rotuloOculto valor={link}
            aoMudar={(t) => { setLink(t); setErrosDoServidor((e) => ({ ...e, link: undefined })); }}
            erro={erroDoLink} maxLength={LINK_DO_PLANO_MAXIMO} keyboardType="url" inputMode="url" autoCapitalize="none" autoCorrect={false} autoComplete="off" spellCheck={false}
            placeholder="https://" ajuda="Para quem cobra por outra plataforma." />
        </Camada>
      </Secao>
  ) : (
      <Secao titulo="Onde aparece">
        {plano ? <CampoLeitura rotulo={ROTULO_MOSTRAR_NA_INSCRICAO} valor={apareceNaInscricao(plano) ? 'Sim, aparece nos links de inscrição' : 'Não, plano interno'} /> : null}
        {plano?.linkDePagamento ? <CampoLeitura rotulo="Link de pagamento" valor={plano.linkDePagamento} /> : null}
      </Secao>
  );

  const duasColunas = largura >= CORPO_EM_DUAS_COLUNAS;
  const previa = (
    <PreviaNaInscricao nome={nome.trim() || 'Plano sem nome'} periodicidade={periodicidade} valorCentavos={centavos} naInscricao={naInscricao}
      cor={marca?.corPrimaria ?? marcaDoTema} />
  );

  return (
    <DicaAberta.Provider value={{ aberta: dicaAberta, mudar: (chave, aberto) => setDicaAberta((atual) => (aberto ? chave : atual === chave ? null : atual)) }}>
    <Folha visivel titulo={plano ? (editavel ? 'Editar plano' : 'Plano') : 'Novo plano'} aoFechar={fechar}
      largura={LARGURA_DO_MODAL_DO_PLANO} telaCheiaNoCelular
      statusDoRodape={alterado ? <Texto variante="suave" cor={cores.texto}>● Alterações não salvas</Texto> : null}
      rodape={editavel ? (
        <LinhaDeAcoes alinhar="fim">
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} desabilitado={enviando} />
          <Botao rotulo={plano ? 'Salvar plano' : 'Criar plano'} aoTocar={salvar} carregando={enviando} />
        </LinhaDeAcoes>
      ) : undefined}>
      <View onLayout={aoMedir} style={duasColunas ? estilos.colunas : estilos.pilha}>
        <Camada chaves={CHAVES_DO_FORMULARIO} style={duasColunas ? estilos.formulario : null}>
          <Camada chaves={CHAVES_DO_FORMULARIO} style={estilos.pilha}>
            {formulario}
            {duasColunas ? null : ondeAparece}
            {tentou && problema && centavos !== null && nome.trim() ? <MensagemErro texto={problema} /> : null}
            {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
          </Camada>
        </Camada>
        {duasColunas ? (
          // A coluna inteira tem a altura do conteúdo e gruda no topo; a sobra fica no fim dela, fora dos cartões.
          <Camada chaves={['inscricao', 'link']} style={[estilos.colunaDaPrevia, estilos.pilha]}>
            {previa}
            {ondeAparece}
          </Camada>
        ) : previa}
      </View>
      {aviso}
    </Folha>
    </DicaAberta.Provider>
  );
}

/**
 * O balão do ⓘ desce por cima dos campos seguintes, mas na web toda `View` é um contexto de empilhamento: enquanto um ⓘ está
 * aberto, cada caixa entre ele e a raiz do corpo sobe de camada (`Camada`), senão os campos de baixo o cobririam.
 */
const DicaAberta = createContext<{ aberta: string | null; mudar: (chave: string, aberto: boolean) => void }>({ aberta: null, mudar: () => undefined });
const CHAVES_DO_FORMULARIO = ['valor', 'minimo', 'regra', 'inscricao', 'link'] as const;

function Camada({ chaves, grupo, style, children }: { chaves: readonly string[]; grupo?: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { aberta } = useContext(DicaAberta);
  const porCima = aberta !== null && chaves.includes(aberta);
  return <View role={grupo ? 'group' : undefined} aria-label={grupo} style={[style, porCima ? estilos.porCima : null]}>{children}</View>;
}

function Dica({ chave, rotulo, frases, itens }: { chave: string; rotulo: string; frases: readonly string[]; itens: ReturnType<typeof comIcones> }) {
  const { mudar } = useContext(DicaAberta);
  return <DicaDeTexto rotulo={rotulo} texto={fraseCorrida(frases)} itens={itens} aoMudar={(aberto) => mudar(chave, aberto)} />;
}

/** Uma seção do formulário: título pequeno (h3) e os campos. */
function Secao({ titulo, chaves = [], children }: { titulo: string; chaves?: readonly string[]; children: ReactNode }) {
  return (
    <Camada chaves={chaves} grupo={titulo} style={estilos.secao}>
      <Texto variante="secao" nivel={3}>{titulo}</Texto>
      {children}
    </Camada>
  );
}

/** O rótulo do campo com o ⓘ ao lado (a explicação em lista com ícones); o campo vem logo abaixo, sem o rótulo próprio. */
function RotuloComDica({ chave, rotulo, dica, itens, frases }: { chave: string; rotulo: string; dica: string; itens: ReturnType<typeof comIcones>; frases: readonly string[] }) {
  const { cores } = useTema();
  return (
    <View style={estilos.comDica}>
      <Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto>
      {/* O nome do ⓘ não repete o rótulo do campo: o leitor de tela e a busca por rótulo acham um só. */}
      <Dica chave={chave} rotulo={dica} frases={frases} itens={itens} />
    </View>
  );
}

/**
 * "Como aparece na inscrição": o cartão da escolha do plano da página pública (`EscolhaDoPlano`, o mesmo componente),
 * com o plano em edição e o preço, ao vivo. Só olha: fora do toque, do Tab (`inert` na web) e do leitor de tela. Plano
 * interno: a prévia fica atrás de um aviso, "Não aparece na inscrição (plano interno)", com o cartão em segundo plano.
 */
function PreviaNaInscricao({ nome, periodicidade, valorCentavos, naInscricao, cor }: {
  nome: string; periodicidade: PeriodoDoPlano; valorCentavos: number | null; naInscricao: boolean; cor: string;
}) {
  const { cores, bordas } = useTema();
  const caixa = useRef<View>(null);
  useEffect(() => { elementoDaWeb(caixa.current)?.setAttribute('inert', ''); }, []);
  const plano = { id: 'previa', nome, periodicidade, valorCentavos };
  return (
    <View role="region" aria-label="Como aparece na inscrição"
      style={[estilos.previa, { backgroundColor: cores.superficie2, borderColor: cores.divisor, borderWidth: bordas.bloco }]}>
      <View style={estilos.conteudoDaPrevia}>
      <Camada chaves={['previa']} style={estilos.comDica}>
        <Texto variante="secao" nivel={3}>Como aparece na inscrição</Texto>
        <Dica chave="previa" rotulo="Sobre a prévia" frases={SOBRE_A_PREVIA} itens={ITENS_DA_PREVIA} />
      </Camada>
      {naInscricao ? null : <Texto variante="suave" cor={cores.texto}>Não aparece na inscrição (plano interno)</Texto>}
      <View ref={caixa} testID="previa-do-plano" pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={naInscricao ? null : estilos.apagada}>
        <EscolhaDoPlano rotulo="Qual plano combinou?" planos={[plano]} mostrarPreco valor={null} aoMudar={() => undefined} cor={cor}
          outro={{ valor: '', aoMudar: () => undefined, maxLength: 0 }} />
      </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(3) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  formulario: { flex: 1.5, minWidth: 0 },
  // A coluna da prévia gruda no topo ao rolar o corpo (a do formulário é mais alta).
  colunaDaPrevia: { flex: 1, minWidth: 300, position: 'sticky' as 'relative', top: 0 },
  conteudoDaPrevia: { gap: espaco(1.5) },
  secao: { gap: espaco(1.5) },
  grupo: { gap: espaco(0.5) },
  linhaDoValor: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: espaco(1.5) },
  valor: { flexGrow: 1, flexBasis: 160, minWidth: 140 },
  periodicidade: { flexGrow: 1, flexBasis: 180, minWidth: 160 },
  minimo: { maxWidth: 220 },
  comDica: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  encolher: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
  previa: { padding: espaco(2), borderRadius: RAIO },
  porCima: { zIndex: 10 },
  // Plano interno: o cartão em segundo plano. Só a prévia (que é `aria-hidden`); o aviso acima continua em texto pleno.
  apagada: { opacity: 0.45 },
});
