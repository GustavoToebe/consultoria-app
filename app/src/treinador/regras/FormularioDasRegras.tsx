import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type TextInput, type ViewStyle } from 'react-native';

import { salvarRegrasDeAtencao } from '../../api/rotas';
import type { RegrasDeAtencaoResposta, TipoDeRegraDeAtencao } from '../../api/tipos';
import { respiroLateralDaTela } from '../../dominio/larguraDoConteudo';
import {
  alternarModelo, comoFuncionaAoLado, corpoDoLote, errosDasRegras, errosDoLoteDaApi, GRUPOS_DE_REGRA, LARGURA_DO_COMO_FUNCIONA,
  MODELOS_DE_REGRA, modeloLigado, motivoDoTeto, novaRegra, rascunhoDasRegras, rascunhoMudou, regrasDoModelo, resumoDasRegras,
  temErros, TEXTOS_DAS_REGRAS, textoDaLeitura, TIPOS_NA_ORDEM_DA_TELA, VAO_DO_COMO_FUNCIONA, type ErrosDaRegra,
  type RegraEmEdicao,
} from '../../dominio/regrasDeAtencao';
import { novoUid } from '../../dominio/uid';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Alerta } from '../../ui/Estados';
import { codigoApi, erroDeConexao, errosPorCampo, textoDoErro } from '../../ui/erros';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { RodapeDeAcoes } from '../../ui/LinhaDeAcoes';
import { useFaixaDaTela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useFocoAcimaDoRodape } from '../../ui/focoAcimaDoRodape';
import { Vidro } from '../../ui/Vidro';
import { ComoFunciona } from './ComoFunciona';
import { ExcecoesPorAluno } from './ExcecoesPorAluno';
import { GrupoDeRegras } from './GrupoDeRegras';
import { CascaDaRegra, ModeloDaRegra } from './ModeloDaRegra';

const CONFIRA_OS_CAMPOS = 'Confira os campos marcados.';
const TEXTO_SEM_INTERNET = 'Não foi possível salvar. Confira a internet e tente de novo.';
/** Quanto o rodapé de salvar (uma linha no PC) tira da altura da lateral fixa enquanto aparece. */
const ALTURA_DO_RODAPE = espaco(10);

/** `position: sticky` existe no react-native-web (CSS), mas não no tipo do React Native (o mesmo da `LateralDosMembros`). */
const GRUDADA = (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2), overflowY: 'auto' } : {}) as unknown as ViewStyle;
const GRUDADA_EMBAIXO = (Platform.OS === 'web' ? { position: 'sticky', bottom: 0, zIndex: 10 } : {}) as unknown as ViewStyle;

/**
 * O corpo de Configurações › Regras de atenção (28/11; grupos de 07/12): no topo o resumo ("2 de 7 ligadas"); embaixo, os 7
 * modelos em três grupos com título (`GRUPOS_DE_REGRA`), cada grupo numa grade que cresce em colunas pela própria largura
 * (`colunasDoGrupo`; os da mesma linha com a mesma altura), e "Exceções por aluno" como mais uma seção; ao lado, fixa ao
 * rolar e alinhada ao primeiro grupo, a coluna "Como funciona" (embaixo de tudo quando a área não comporta,
 * `comoFuncionaAoLado`). Sem teto próprio: em "Largura do conteúdo" Automática os grupos enchem a área; o 1800 da Limitada é
 * da `Tela`. Com `REGRA_ATENCAO_ALTERAR` edita um rascunho e salva o lote inteiro (C1, `corpoDoLote`) pelo rodapé fixo, que
 * só aparece com alteração; sem ela, só leitura. O rascunho mora aqui; a validação, o lote, os textos e o arranjo são de
 * `dominio/regrasDeAtencao`.
 */
export function FormularioDasRegras({ dados, podeAlterar, aoSalvar, aoRecarregar }: {
  dados: RegrasDeAtencaoResposta;
  podeAlterar: boolean;
  aoSalvar: (novo: RegrasDeAtencaoResposta) => void;
  aoRecarregar: () => void;
}) {
  const excecoes = <ExcecoesPorAluno dados={dados} />;
  return podeAlterar
    ? <Edicao dados={dados} aoSalvar={aoSalvar} aoRecarregar={aoRecarregar} excecoes={excecoes} />
    : <Leitura dados={dados} excecoes={excecoes} />;
}

/**
 * Grupos e lateral pela área da `Tela` (4.10). A mesma árvore nos dois arranjos (só o estilo muda): cruzar o limite não
 * remonta os campos nem perde o que foi digitado. No DOM os grupos e as exceções vêm antes da lateral (Tab e leitor de tela
 * leem as regras primeiro). A cabeça (resumo) fica acima das duas colunas, para a lateral começar na altura do primeiro grupo.
 */
function GruposComLateral({ cabeca, cartao, excecoes, folgaEmbaixo }: {
  cabeca: ReactNode;
  /** O cartão de um modelo (com `key`). */
  cartao: (tipo: TipoDeRegraDeAtencao) => ReactNode;
  excecoes: ReactNode;
  /** Altura do rodapé fixo que aparece embaixo (a lateral fixa não passa por baixo dele). */
  folgaEmbaixo: number;
}) {
  const { largura } = useAreaDaTela();
  const janela = useWindowDimensions();
  const lado = comoFuncionaAoLado(largura);
  return (
    // Antes da medida da `Tela` (largura 0), invisível: sem isso a lateral nascia embaixo e saltava para o lado.
    <View testID="regras-arranjo" style={[estilos.arranjo, largura === 0 ? estilos.semMedida : null]}>
      {cabeca}
      <View style={lado ? estilos.ladoALado : estilos.empilhado}>
        <View style={estilos.principal}>
          {GRUPOS_DE_REGRA.map((g) => <GrupoDeRegras key={g.id} id={g.id} titulo={g.titulo} cartoes={g.tipos.map(cartao)} />)}
          {excecoes}
        </View>
        <View testID="como-funciona" role="complementary" aria-label={TEXTOS_DAS_REGRAS.comoFunciona}
          style={lado
            ? [estilos.lateral, GRUDADA, Platform.OS === 'web' && { maxHeight: janela.height - espaco(4) - folgaEmbaixo }]
            : null}>
          <ComoFunciona />
        </View>
      </View>
    </View>
  );
}

/** O resumo ("2 de 7 ligadas"), que é região viva: ligar e desligar se anuncia sem mover o foco. O Cancelar foca aqui. */
function Resumo({ texto, foco }: { texto: string; foco?: RefObject<View | null> }) {
  return (
    <View ref={foco} tabIndex={-1} aria-live="polite">
      <Texto style={estilos.resumo}>{texto}</Texto>
    </View>
  );
}

/** Campo da regra que a pessoa já deixou (o erro local só aparece depois disso, ou depois de tentar salvar). */
const chaveDoCampo = (chave: string, campo: keyof ErrosDaRegra) => `${chave}:${campo}`;

function Edicao({ dados, aoSalvar, aoRecarregar, excecoes }: {
  dados: RegrasDeAtencaoResposta;
  aoSalvar: (novo: RegrasDeAtencaoResposta) => void;
  aoRecarregar: () => void;
  excecoes: ReactNode;
}) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const [rascunho, setRascunho] = useState<RegraEmEdicao[]>(() => rascunhoDasRegras(dados.regras));
  const [tocados, setTocados] = useState<ReadonlySet<string>>(new Set());
  const [tentou, setTentou] = useState(false);
  // Os erros do 422, já na linha certa; somem do campo que a pessoa muda.
  const [doServidor, setDoServidor] = useState<Record<string, ErrosDaRegra>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const numeros = useRef(new Map<string, TextInput | null>());
  const topo = useRef<View>(null);

  const locais = errosDasRegras(rascunho, dados.perguntas);
  const mudou = rascunhoMudou(rascunho, dados.regras);
  useGuardaDeSaida(mudou);

  const erro = (chave: string, campo: keyof ErrosDaRegra) =>
    doServidor[chave]?.[campo] ?? (tentou || tocados.has(chaveDoCampo(chave, campo)) ? locais[chave]?.[campo] : undefined);

  const tirarDoServidor = (chave: string, campos: readonly (keyof ErrosDaRegra)[]) => setDoServidor((atual) => {
    if (!atual[chave]) return atual;
    const resto = { ...atual[chave] };
    for (const c of campos) delete resto[c];
    return { ...atual, [chave]: resto };
  });

  const acoesDo = (tipo: TipoDeRegraDeAtencao) => ({
    alternar: (ligar: boolean) => setRascunho((r) => alternarModelo(r, tipo, ligar, novoUid())),
    mudar: (chave: string, parcial: Partial<Pick<RegraEmEdicao, 'perguntaId' | 'limite'>>) => {
      setRascunho((r) => r.map((x) => (x.chave === chave ? { ...x, ...parcial } : x)));
      const campos = Object.keys(parcial) as (keyof ErrosDaRegra)[];
      tirarDoServidor(chave, campos);
      // Escolher a pergunta é deixar o campo; a escala nova pode mudar o erro do número.
      if (parcial.perguntaId !== undefined) setTocados((t) => new Set(t).add(chaveDoCampo(chave, 'perguntaId')));
    },
    sairDoNumero: (chave: string) => setTocados((t) => new Set(t).add(chaveDoCampo(chave, 'limite'))),
    adicionar: () => setRascunho((r) => [...r, novaRegra(tipo, novoUid())]),
    remover: (chave: string) => setRascunho((r) => r.filter((x) => x.chave !== chave)),
    erro,
    refDoNumero: (chave: string) => (campo: TextInput | null) => { numeros.current.set(chave, campo); },
  });

  /** Cancelar: volta ao gravado. O rodapé some com os botões; o foco vai ao topo da grade. */
  const cancelar = () => {
    setRascunho(rascunhoDasRegras(dados.regras));
    setTocados(new Set());
    setTentou(false);
    setDoServidor({});
    setErroGeral(null);
    requestAnimationFrame(() => topo.current?.focus());
  };

  /** Foco no primeiro número com erro, na ordem da tela (a pergunta não recebe foco: o erro dela é anunciado). */
  const focarNoPrimeiroNumero = (erros: Readonly<Record<string, ErrosDaRegra>>) => {
    const primeira = TIPOS_NA_ORDEM_DA_TELA.flatMap((t) => regrasDoModelo(rascunho, t)).find((r) => erros[r.chave]?.limite);
    if (primeira) setTimeout(() => numeros.current.get(primeira.chave)?.focus(), 0);
  };

  const salvar = () => {
    if (enviando) return;
    if (temErros(locais)) {
      setTentou(true);
      setErroGeral(CONFIRA_OS_CAMPOS);
      focarNoPrimeiroNumero(locais);
      return;
    }
    const { corpo, chaves } = corpoDoLote(dados.versao, rascunho, dados.regras);
    setEnviando(true);
    setErroGeral(null);
    setDoServidor({});
    salvarRegrasDeAtencao(corpo).then(
      (novo) => {
        setEnviando(false);
        avisar(TEXTOS_DAS_REGRAS.salvas, 'sucesso');
        aoSalvar(novo);
      },
      (e: unknown) => {
        setEnviando(false);
        if (codigoApi(e) === 'CONFLITO_EDICAO') {
          avisar(TEXTOS_DAS_REGRAS.conflito, 'neutro');
          aoRecarregar();
          return;
        }
        const campos = errosPorCampo(e);
        if (Object.keys(campos).length > 0) {
          // 422 `REGRA_INVALIDA`: a mensagem da API vai, sem reescrever, para a linha e o campo que ela aponta.
          const { porRegra, geral } = errosDoLoteDaApi(campos, chaves);
          setDoServidor(porRegra);
          setErroGeral(geral ?? CONFIRA_OS_CAMPOS);
          focarNoPrimeiroNumero(porRegra);
          return;
        }
        setErroGeral(erroDeConexao(e) ? TEXTO_SEM_INTERNET : textoDoErro(e));
      },
    );
  };

  const teto = motivoDoTeto(rascunho, dados.teto);
  const podeVerQuestionarios = pode('QUESTIONARIO_LER');
  // Uma regra gravada desligada também vai no lote e é validada: com erro a corrigir, os campos do modelo aparecem.
  const comErroVisivel = (tipo: TipoDeRegraDeAtencao) => regrasDoModelo(rascunho, tipo).some((r) => erro(r.chave, 'perguntaId') || erro(r.chave, 'limite'));
  // Ordem fixa por linha: ligar ou desligar um modelo nunca o leva para outro lugar.
  const cartao = (tipo: TipoDeRegraDeAtencao) => {
    const ligado = modeloLigado(rascunho, tipo);
    return (
      <ModeloDaRegra key={tipo} modelo={MODELOS_DE_REGRA[tipo]} regras={regrasDoModelo(rascunho, tipo)} ligado={ligado}
        aberto={ligado || comErroVisivel(tipo)} perguntas={dados.perguntas} teto={teto} acoes={acoesDo(tipo)}
        podeVerQuestionarios={podeVerQuestionarios} />
    );
  };

  return (
    <View style={estilos.formulario}>
      <GruposComLateral cabeca={<Resumo texto={resumoDasRegras(rascunho)} foco={topo} />} cartao={cartao} excecoes={excecoes}
        folgaEmbaixo={mudou ? ALTURA_DO_RODAPE : 0} />
      <RodapeDasRegras mudou={mudou} enviando={enviando} erro={erroGeral} aoSalvar={salvar} aoCancelar={cancelar} />
    </View>
  );
}

/**
 * O rodapé de salvar (28/11), no molde do rodapé fixo da `TelaDoEditor`: só com alteração, "Alterações não salvas" à
 * esquerda e "Cancelar" e "Salvar regras" à direita (em coluna no celular, a principal em cima); o erro do salvar fica
 * acima, perto da ação. Na web gruda na base da rolagem, em vidro (o toast sobe acima dele, `ui/rodapeFixoDaPagina`); o
 * contêiner e o status ficam sempre montados (vazios, sem altura) para o "Alterações não salvas" ser anunciado.
 * shortcut: no celular nativo fica no fim do conteúdo, sem grudar; levar para fora da rolagem (como a `TelaDoEditor`) se o
 * Gustavo pedir o rodapé fixo também no aparelho.
 */
function RodapeDasRegras({ mudou, enviando, erro, aoSalvar, aoCancelar }: {
  mudou: boolean;
  enviando: boolean;
  erro: string | null;
  aoSalvar: () => void;
  aoCancelar: () => void;
}) {
  const { cores, bordas } = useTema();
  const { width } = useWindowDimensions();
  const recuo = respiroLateralDaTela(useFaixaDaTela()) ?? espaco(2);
  const empilhar = width < LARGURA_MENU_LATERAL;
  // Tab no último campo não fica escondido atrás do rodapé grudado (WCAG 2.4.11).
  const ref = useFocoAcimaDoRodape(mudou);
  return (
    <Vidro ref={ref} estilo={mudou
      ? [GRUDADA_EMBAIXO, estilos.rodape, { borderTopWidth: bordas.item, borderTopColor: cores.divisor, marginHorizontal: -recuo, paddingHorizontal: recuo }]
      : null}>
      {mudou && erro ? <Alerta tom="perigo" texto={erro} /> : null}
      <View style={[estilos.linhaDoRodape, empilhar ? estilos.linhaEmpilhada : null]}>
        <View aria-live="polite" style={estilos.status}>
          {mudou ? <Texto cor={cores.texto}>Alterações não salvas</Texto> : null}
        </View>
        {mudou ? (
          <RodapeDeAcoes empilhar={empilhar}>
            <Botao rotulo="Cancelar" rotuloAcessivel="Cancelar as alterações das regras de atenção" tipo="secundario" desabilitado={enviando} aoTocar={aoCancelar} />
            <Botao rotulo="Salvar regras" carregando={enviando} aoTocar={aoSalvar} />
          </RodapeDeAcoes>
        ) : null}
      </View>
    </Vidro>
  );
}

/** Sem `REGRA_ATENCAO_ALTERAR`: a mesma grade, sem interruptores, com o que cada modelo faz hoje. */
function Leitura({ dados, excecoes }: { dados: RegrasDeAtencaoResposta; excecoes: ReactNode }) {
  const rascunho = rascunhoDasRegras(dados.regras);
  const cartao = (tipo: TipoDeRegraDeAtencao) => {
    const regras = regrasDoModelo(rascunho, tipo);
    const textos = regras.length ? regras.map((r) => textoDaLeitura(r, dados.perguntas)) : [TEXTOS_DAS_REGRAS.desligada];
    return (
      <CascaDaRegra key={tipo} modelo={MODELOS_DE_REGRA[tipo]} ligado={modeloLigado(rascunho, tipo)}>
        <View style={estilos.leitura}>{textos.map((t, i) => <Texto key={i}>{t}</Texto>)}</View>
      </CascaDaRegra>
    );
  };
  return (
    <GruposComLateral folgaEmbaixo={0} cartao={cartao} excecoes={excecoes}
      cabeca={(
        <View style={estilos.cabecaDaLeitura}>
          <Resumo texto={resumoDasRegras(rascunho)} />
          <Texto variante="suave">{TEXTOS_DAS_REGRAS.soLeitura}</Texto>
        </View>
      )} />
  );
}

const estilos = StyleSheet.create({
  formulario: { gap: espaco(3) },
  arranjo: { gap: espaco(3) },
  // `flex-start`: sem ele a lateral estica até a altura dos grupos e o `sticky` não tem para onde andar (curta, ela fica
  // grudada no alto enquanto os grupos rolam).
  ladoALado: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DO_COMO_FUNCIONA },
  // Entre as seções (grupos, exceções e, empilhado, o "Como funciona"), 32: mais que o dobro do vão entre cartões.
  empilhado: { gap: espaco(4) },
  principal: { flex: 1, minWidth: 0, gap: espaco(4) },
  lateral: { width: LARGURA_DO_COMO_FUNCIONA, flexShrink: 0 },
  semMedida: { opacity: 0 },
  resumo: { fontFamily: fontes.semi },
  cabecaDaLeitura: { gap: espaco(1) },
  leitura: { gap: espaco(0.5) },
  rodape: { paddingVertical: espaco(1.5), marginBottom: -espaco(2), gap: espaco(1.5) },
  linhaDoRodape: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(2) },
  linhaEmpilhada: { flexDirection: 'column', alignItems: 'stretch', gap: espaco(1.5) },
  status: { flexGrow: 1, flexShrink: 1 },
});
