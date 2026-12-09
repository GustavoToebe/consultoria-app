import { useEffect, useId, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { colunasDasSecoes, LARGURA_UTIL_DA_LINHA } from '../dominio/arranjoDasPreferencias';
import { colunasPorCelula } from '../dominio/colunasPorCelula';
import { pesosMedidos, type MedidaDaPeca } from '../dominio/pesosMedidos';
import type { ModoDoEditor, Preferencias, TamanhoTexto } from '../dominio/preferencias';
import { fatorDoTexto } from '../dominio/preferencias';
import { CartaoInstalarPwa } from '../pwa/CartaoInstalarPwa';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { CLARO, CODIGOS_DA_COR_DE_ACAO, CODIGOS_PALETAS_VISIVEIS, coresDaAcao, ESCURO, espaco, fontes, misturar, NOMES_DA_COR_DE_ACAO, PALETAS, paletaDe, RAIO, RAIO_CONTROLE, type Cores, type FaixaDeLargura } from '../tema/tokens';
import { Alvenaria, type PecaDaAlvenaria } from './Alvenaria';
import { useAviso } from './Aviso';
import { Botao } from './Botao';
import { Switch } from '../components/ui/switch';
import { Escolha } from './Escolha';
import { Grade } from './Grade';
import { LinhaDeConfiguracao, SecaoDeConfiguracao } from './LinhaDeConfiguracao';
import { OpcaoCartao } from './OpcaoCartao';
import { PainelConfirmacao } from './PainelConfirmacao';
import { PreferenciasDoTreino } from './PreferenciasDoTreino';
import { SeloEditando } from './SeloEditando';
import { useFaixaDaTela } from './Tela';
import { Texto } from './Texto';
import { usePadraoDoEditor } from './usePadraoDoEditor';

const TAMANHOS: { valor: TamanhoTexto; rotulo: string }[] = [
  { valor: 'PEQUENO', rotulo: 'Pequeno' },
  { valor: 'PADRAO', rotulo: 'Padrão' },
  { valor: 'MEDIO', rotulo: 'Médio' },
  { valor: 'GRANDE', rotulo: 'Grande' },
  { valor: 'EXTRA', rotulo: 'Extra' },
];

const VAO = espaco(3);
/** Teto de colunas pela faixa da `Tela` (4.10): 1 no celular, 2 na normal, 3 na larga e na ultralarga. */
const TETO_DE_COLUNAS: Record<FaixaDeLargura, number> = { compacta: 1, normal: 2, larga: 3, ultralarga: 3 };
/** Prévias na largura de um celular (a mesma família dos 400 da prévia da fase em Padrões do acompanhamento). */
const LARGURA_DA_PREVIA = 400;
/** Tempo sem mudar de altura para a medida decidir as colunas (a seção e as grades se medem e se rearranjam por dentro). */
const ESTAVEL_MS = 150;

const VARIACOES_DE_TOM = CODIGOS_PALETAS_VISIVEIS.filter((c) => c !== 'ESCURO' && c !== 'CLARO');

const NOME_DO_MODO: Record<ModoDoEditor, string> = { SIMPLES: 'Simples', AVANCADO: 'Avançado' };
/** "(Simples)" com o padrão da consultoria lido agora; vazio enquanto carrega ou se falhou (nunca um valor que não se sabe). */
const padraoEntreParenteses = (padrao: ModoDoEditor | null | undefined) => (padrao ? ` (${NOME_DO_MODO[padrao]})` : '');

interface Secao {
  chave: string;
  titulo: string;
  linhas: ReactNode[];
  /** Seção com componente próprio (o "Treino em andamento" do aluno), no lugar das linhas; `null` = não aparece. */
  conteudo?: ReactNode;
}

/**
 * Aparência e preferências (25/11): valem só neste aparelho e para a conta da pessoa. Cinco seções (Tema e cores, Leitura,
 * Layout, Treino e dados, Navegador), mais "Treino em andamento" só para o aluno (04/12, `ui/PreferenciasDoTreino`), uma linha por opção (`ui/LinhaDeConfiguracao`); opção que não vale para o perfil ou a
 * plataforma some, e a seção vazia também. `duasColunas` (Ajustes do treinador): as seções em colunas empilhadas
 * (`ui/Alvenaria`), 1 a 3 (`dominio/arranjoDasPreferencias`: cada coluna com até ~800, teto pela faixa da `Tela`), que crescem até encher
 * a área (sem teto próprio; só a "Largura do conteúdo" Limitada segura em 1800); sem ela (a folha do aluno), uma coluna. As
 * linhas de segmento e de interruptor param em `LARGURA_UTIL_DA_LINHA` (o controle perto do rótulo na coluna larga). Regra do item 12 (30/11): cada peça, em
 * ordem, vai para a coluna mais baixa pela altura MEDIDA (`dominio/pesosMedidos`), decidida ao abrir e ao mudar a largura;
 * cada cartão tem a altura do que mostra (colunas empilhadas não têm linha para esticar). "Restaurar padrão" é a
 * `RestaurarPreferencias`, que cada tela põe no próprio cabeçalho. `comTitulo` mostra o título "Preferências".
 * `cartoes` (Ajustes do treinador, 28/11): cartões de quem usa a tela que entram nas colunas depois das seções, cada um na
 * mais baixa (nenhum cartão na largura toda); só entra o que vai aparecer, porque uma peça vazia deixa um vão.
 * `extras` (a folha do aluno): cartões depois das colunas, que podem sumir sozinhos (os do aparelho somem na web).
 * Cada peça leva o testID `preferencias-<chave>` (o e2e mede o fim das colunas, `e2e/alturasDeColunas`).
 */
export function PreferenciasDoApp({ comTitulo = true, extras, cartoes = [], duasColunas = false }: {
  comTitulo?: boolean;
  extras?: ReactNode;
  cartoes?: readonly Omit<PecaDaAlvenaria, 'peso'>[];
  duasColunas?: boolean;
}) {
  const sessao = useSessao();
  const { preferencias, escolherPreferencia, fatorTexto, marca, cores, variante } = useTema();
  const faixa = useFaixaDaTela();
  const mudar = (parcial: Partial<Preferencias>) => escolherPreferencia(parcial);
  const temaDaConsultoria = paletaDe(sessao.marca?.temaPadrao).cores;
  // O texto fala com quem lê: o aluno recebe o tema do treinador; o treinador é quem o escolhe, em Marca.
  const aluno = sessao.usuario?.papel === 'ALUNO';
  // Aluno e treinador escolhem, cada um a sua, só com a chave da plataforma ligada; desligada, o app segue em kg e a escolha nem aparece.
  const escolheUnidade = sessao.unidadeDeCargaHabilitada;
  // Só o treinador tem editor de treino: o aluno nem busca o padrão da consultoria.
  const padraoDoEditor = usePadraoDoEditor(!aluno);
  const idDasVariacoes = useId();
  const [medidas, setMedidas] = useState<Readonly<Record<string, MedidaDaPeca>>>({});
  const [pesosFixos, setPesosFixos] = useState<{ assinatura: string; pesos: Record<string, number> } | null>(null);

  const secoes: Secao[] = [
    {
      chave: 'tema', titulo: 'Tema e cores', linhas: [
        <LinhaDeConfiguracao key="tema" nome="Tema" forma="grade">
          <View role="radiogroup" aria-label="Tema" style={estilos.tema}>
            {/*
              Quatro opções com descrição: 2 × 2 no máximo (3 + 1 deixaria uma sozinha e quebraria os nomes). 240: abaixo
              disso (coluna de ~470 em 1366) "Padrão da consultoria" quebrava em quatro linhas ao lado do "Escuro" de uma; vira
              uma por linha.
            */}
            <GradeDeEscolhas minimo={240} maximo={2}>
              <OpcaoCartao
                titulo="Padrão da consultoria"
                descricao={aluno ? 'O tema que o seu treinador escolheu' : 'O tema escolhido em Marca'}
                selecionada={preferencias.tema === 'CONSULTORIA'}
                aoEscolher={() => mudar({ tema: 'CONSULTORIA' })}
                amostra={<AmostraDoTema esquerda={temaDaConsultoria} cor={marca} />}
              />
              <OpcaoCartao titulo="Escuro" selecionada={preferencias.tema === 'ESCURO'} aoEscolher={() => mudar({ tema: 'ESCURO' })}
                amostra={<AmostraDoTema esquerda={ESCURO} cor={marca} />} />
              <OpcaoCartao titulo="Claro" selecionada={preferencias.tema === 'CLARO'} aoEscolher={() => mudar({ tema: 'CLARO' })}
                amostra={<AmostraDoTema esquerda={CLARO} cor={marca} />} />
              <OpcaoCartao
                titulo="Igual ao aparelho"
                descricao="Muda com o tema do aparelho"
                selecionada={preferencias.tema === 'SISTEMA'}
                aoEscolher={() => mudar({ tema: 'SISTEMA' })}
                amostra={<AmostraDoTema esquerda={ESCURO} direita={CLARO} cor={marca} />}
              />
            </GradeDeEscolhas>
            {/* Um subgrupo do mesmo radiogroup: escolher uma variação tira a escolha de cima. */}
            <View role="group" aria-labelledby={idDasVariacoes} style={estilos.variacoes}>
              <Texto variante="secao" nativeID={idDasVariacoes}>Variações de tom</Texto>
              <GradeDeEscolhas minimo={160}>
                {VARIACOES_DE_TOM.map((codigo) => (
                  <OpcaoCartao key={codigo} titulo={PALETAS[codigo].nome} selecionada={preferencias.tema === codigo}
                    aoEscolher={() => mudar({ tema: codigo })} amostra={<AmostraDoTema esquerda={PALETAS[codigo].cores} cor={marca} />} />
                ))}
              </GradeDeEscolhas>
            </View>
          </View>
        </LinhaDeConfiguracao>,
        <LinhaDeConfiguracao key="corDeAcao" nome="Cor de ação" descricao="Botões de adicionar e trocar, a aba ativa e o item em edição." forma="grade">
          <View role="radiogroup" aria-label="Cor de ação">
            {/* 220: "Cor da marca / A cor da consultoria" em duas linhas (em 180 a descrição quebrava em três). */}
            <GradeDeEscolhas minimo={220}>
              {CODIGOS_DA_COR_DE_ACAO.map((codigo) => (
                <OpcaoCartao
                  key={codigo}
                  titulo={NOMES_DA_COR_DE_ACAO[codigo]}
                  descricao={codigo === 'INDIGO' ? 'Padrão' : codigo === 'MARCA' ? 'A cor da consultoria' : undefined}
                  selecionada={preferencias.corDeAcao === codigo}
                  aoEscolher={() => mudar({ corDeAcao: codigo })}
                  amostra={<AmostraDaAcao cor={coresDaAcao(codigo, cores, variante, marca).acao} />}
                />
              ))}
            </GradeDeEscolhas>
          </View>
          <PreviaDaAcao />
        </LinhaDeConfiguracao>,
        // A "Cor das séries" entra aqui, numa linha.
      ],
    },
    {
      chave: 'leitura', titulo: 'Leitura', linhas: [
        <LinhaDeConfiguracao key="tamanho" nome="Tamanho do texto" descricao="Vale para todos os textos do app." forma="grade">
          <View role="radiogroup" aria-label="Tamanho do texto">
            <GradeDeEscolhas minimo={140}>
              {TAMANHOS.map((t) => (
                <OpcaoCartao
                  key={t.valor}
                  titulo={t.rotulo}
                  tamanhoDoTitulo={16 * fatorDoTexto(t.valor)}
                  descricao={t.valor === 'PADRAO' ? 'Tamanho original' : `${Math.round(fatorDoTexto(t.valor) * 100)}% do original`}
                  selecionada={preferencias.tamanhoTexto === t.valor}
                  aoEscolher={() => mudar({ tamanhoTexto: t.valor })}
                />
              ))}
            </GradeDeEscolhas>
          </View>
          <PreviaDoTexto nome={sessao.marca?.nome ?? 'Sua consultoria'} fator={fatorTexto} />
        </LinhaDeConfiguracao>,
        <Util key="contraste"><LinhaDeConfiguracao nome="Contraste" descricao="Alto deixa bordas, campos e textos secundários mais nítidos.">
          <Escolha descricao="Contraste" opcoes={[{ valor: 'PADRAO', rotulo: 'Padrão' }, { valor: 'ALTO', rotulo: 'Alto' }]}
            valor={preferencias.contraste} aoMudar={(contraste) => mudar({ contraste })} />
        </LinhaDeConfiguracao></Util>,
        <Util key="bordas"><LinhaDeConfiguracao nome="Bordas reforçadas" descricao="Bordas mais escuras e mais grossas em volta dos blocos." forma="interruptor">
          <Switch checked={preferencias.bordasReforcadas} onCheckedChange={(bordasReforcadas) => mudar({ bordasReforcadas })} accessibilityLabel="Bordas reforçadas" />
        </LinhaDeConfiguracao></Util>,
        <Util key="animacoes"><LinhaDeConfiguracao nome="Animações" descricao="Reduzir tira os movimentos de entrada, mola e contagem.">
          <Escolha descricao="Animações" opcoes={[{ valor: 'SISTEMA', rotulo: 'Igual ao aparelho' }, { valor: 'REDUZIDO', rotulo: 'Reduzir' }]}
            valor={preferencias.movimento} aoMudar={(movimento) => mudar({ movimento })} />
        </LinhaDeConfiguracao></Util>,
      ],
    },
    {
      chave: 'layout', titulo: 'Layout', linhas: [
        <Util key="largura"><LinhaDeConfiguracao nome="Largura do conteúdo" descricao="Automática aproveita a tela larga; Limitada segura em 1800 px.">
          <Escolha descricao="Largura do conteúdo" opcoes={[{ valor: 'AUTOMATICA', rotulo: 'Automática' }, { valor: 'LIMITADA', rotulo: 'Limitada' }]}
            valor={preferencias.larguraConteudo} aoMudar={(larguraConteudo) => mudar({ larguraConteudo })} />
        </LinhaDeConfiguracao></Util>,
        <Util key="detalhes"><LinhaDeConfiguracao nome="Detalhes abrem" descricao="No computador. No celular, abrem sempre de baixo.">
          <Escolha descricao="Detalhes abrem" opcoes={[{ valor: 'LATERAL', rotulo: 'Na lateral' }, { valor: 'CENTRO', rotulo: 'No centro' }]}
            valor={preferencias.detalhesAbrem} aoMudar={(detalhesAbrem) => mudar({ detalhesAbrem })} />
        </LinhaDeConfiguracao></Util>,
      ],
    },
    {
      chave: 'treino', titulo: 'Treino e dados', linhas: [
        <Util key="cor-das-series"><LinhaDeConfiguracao nome="Cor das séries" descricao="Cada série na cor do seu tipo ou todas na cor de ação; o nome do tipo aparece sempre.">
          <Escolha descricao="Cor das séries" opcoes={[{ valor: 'TIPO', rotulo: 'Cor do tipo' }, { valor: 'ACAO', rotulo: 'Cor de ação' }]}
            valor={preferencias.corDasSeries} aoMudar={(corDasSeries) => mudar({ corDasSeries })} />
        </LinhaDeConfiguracao></Util>,
        // Só o treinador tem o editor de séries. Minimizar ou abrir a prévia lá dentro grava uma das fixas (`dominio/lugarDaPrevia`).
        aluno ? null : (
          <Util key="previa-no-editor"><LinhaDeConfiguracao nome="Prévia do aluno no editor de séries"
            descricao="Automática abre a prévia ao lado da série aberta larga e a minimiza na estreita. Minimizar ou abrir no editor troca esta escolha.">
            <Escolha descricao="Prévia do aluno no editor de séries"
              opcoes={[{ valor: 'AUTOMATICA', rotulo: 'Automática' }, { valor: 'SEMPRE_ABERTA', rotulo: 'Sempre aberta' }, { valor: 'SEMPRE_MINIMIZADA', rotulo: 'Sempre minimizada' }]}
              valor={preferencias.previaNoEditor} aoMudar={(previaNoEditor) => mudar({ previaNoEditor })} />
          </LinhaDeConfiguracao></Util>
        ),
        // Grava na conta (vale em todos os aparelhos); nulo = segue o padrão da consultoria, mostrado como está agora (P5).
        aluno ? null : (
          <Util key="modo-do-editor"><LinhaDeConfiguracao nome="Modo do editor de treino"
            descricao="Como o editor abre os treinos, na sua conta e em todos os aparelhos. O treino é o mesmo nos dois modos.">
            <Escolha descricao="Modo do editor de treino"
              opcoes={[
                { valor: null, rotulo: `Usar o padrão da consultoria${padraoEntreParenteses(padraoDoEditor)}` },
                { valor: 'SIMPLES', rotulo: 'Simples' },
                { valor: 'AVANCADO', rotulo: 'Avançado' },
              ]}
              valor={preferencias.modoDoEditor} aoMudar={(modoDoEditor) => mudar({ modoDoEditor })} />
          </LinhaDeConfiguracao></Util>
        ),
        escolheUnidade ? (
          <Util key="unidade"><LinhaDeConfiguracao nome="Unidade da carga" descricao={aluno
            ? 'Como você vê e digita o peso. O registro fica em kg; trocar não muda o que já foi registrado.'
            : 'Como você vê e digita a carga, recordes, relatórios e PDFs. Tudo fica em kg; trocar não muda plano nem registro.'}>
            <Escolha descricao="Unidade da carga" opcoes={[{ valor: 'kg', rotulo: 'Quilos (kg)' }, { valor: 'lb', rotulo: 'Libras (lb)' }]}
              valor={preferencias.unidadeDeCarga} aoMudar={(unidadeDeCarga) => mudar({ unidadeDeCarga })} />
          </LinhaDeConfiguracao></Util>
        ) : null,
        <Util key="graficos"><LinhaDeConfiguracao nome="Mostrar gráficos" descricao="De progresso e de peso. Desligado, as telas mostram só as listas." forma="interruptor">
          <Switch checked={preferencias.graficos} onCheckedChange={(graficos) => mudar({ graficos })} accessibilityLabel="Mostrar gráficos" />
        </LinhaDeConfiguracao></Util>,
      ],
    },
    // Só o aluno treina: notificação, aviso do descanso, vibração e barra (a vibração só acontece no treino dele, por isso o
    // treinador não a vê). Peça própria, que nunca fica vazia: a barra dentro do app vale em toda plataforma.
    { chave: 'treino-em-andamento', titulo: 'Treino em andamento', linhas: [], conteudo: aluno ? <PreferenciasDoTreino /> : null },
    {
      chave: 'navegador', titulo: 'Navegador', linhas: [
        Platform.OS === 'web' ? (
          <Util key="barras"><LinhaDeConfiguracao nome="Barras de rolagem escuras" descricao="No tema escuro. Desligado, as barras ficam claras." forma="interruptor">
            <Switch checked={preferencias.barrasEscuras} onCheckedChange={(barrasEscuras) => mudar({ barrasEscuras })} accessibilityLabel="Barras de rolagem escuras" />
          </LinhaDeConfiguracao></Util>
        ) : null,
      ],
    },
  ];
  const visiveis = secoes.map((s) => ({ ...s, linhas: s.linhas.filter(Boolean) })).filter((s) => s.conteudo || s.linhas.length > 0);
  const todas = [
    ...visiveis.map((s) => ({ chave: s.chave, conteudo: s.conteudo ?? <SecaoDeConfiguracao titulo={s.titulo} linhas={s.linhas} /> })),
    ...cartoes,
  ];
  const chaves = todas.map((p) => p.chave).join(',');
  const assinaturaFixa = pesosFixos?.assinatura;
  // A distribuição vale para a largura e as peças com conteúdo; altura nova de peça já posta não a refaz. Só decide com as
  // medidas paradas por `ESTAVEL_MS`, para não congelar a altura de um quadro intermediário.
  useEffect(() => {
    const lidos = pesosMedidos(chaves.split(','), medidas, VAO);
    if (!lidos || lidos.assinatura === assinaturaFixa) return;
    const relogio = setTimeout(() => setPesosFixos(lidos), ESTAVEL_MS);
    return () => clearTimeout(relogio);
  }, [chaves, medidas, assinaturaFixa]);
  const medir = (chave: string) => (evento: LayoutChangeEvent) => {
    const { width, height } = evento.nativeEvent.layout;
    setMedidas((atual) => (atual[chave]?.largura === width && atual[chave]?.altura === height ? atual : { ...atual, [chave]: { largura: width, altura: height } }));
  };
  // Antes da primeira medida a alvenaria está invisível: qualquer peso serve; peça nova sem medida pesa 0.
  const pecas = todas.map((p) => ({
    chave: p.chave,
    peso: pesosFixos ? (pesosFixos.pesos[p.chave] ?? 0) : 1,
    conteudo: <View testID={`preferencias-${p.chave}`} onLayout={medir(p.chave)}>{p.conteudo}</View>,
  }));

  return (
    <View style={estilos.coluna}>
      {comTitulo ? (
        <View style={estilos.cabecaPreferencias}>
          <Texto variante="titulo">Preferências</Texto>
          <Texto variante="suave">Valem só neste aparelho e para a sua conta.</Texto>
        </View>
      ) : null}
      {/* Invisível só até a primeira decisão (ao abrir, em colunas); ao mudar a largura, as colunas de antes ficam até a nova. */}
      <View style={duasColunas && TETO_DE_COLUNAS[faixa] > 1 && !pesosFixos ? estilos.invisivel : undefined}>
        <Alvenaria
          vao={VAO}
          colunas={(largura) => (duasColunas ? colunasDasSecoes(largura, VAO, TETO_DE_COLUNAS[faixa], pecas.length) : 1)}
          pecas={pecas}
        />
      </View>
      {/* Fora da alvenaria: os do aparelho somem na web, e uma peça vazia deixaria um vão. */}
      {extras}
      <CartaoInstalarPwa />
    </View>
  );
}

/**
 * "Restaurar padrão" (secundário) com a confirmação na tela. Cada tela o põe no cabeçalho: `acoes` do `Cabecalho` nas
 * Ajustes do treinador, `acaoNoTopo` da folha de Aparência do aluno.
 */
export function RestaurarPreferencias() {
  const sessao = useSessao();
  const { restaurarPadrao } = useTema();
  const { avisar } = useAviso();
  const [confirmando, setConfirmando] = useState(false);
  const aluno = sessao.usuario?.papel === 'ALUNO';
  const lembretes = aluno || (Platform.OS !== 'web' && sessao.pode('AGENDA_LER'));
  // P5: o treinador volta a seguir o padrão da consultoria (também na conta); o valor atual é lido ao abrir a confirmação.
  const padraoDoEditor = usePadraoDoEditor(confirmando && !aluno);
  const doEditor = aluno ? '' : ` O modo do editor de treino volta a seguir o padrão da consultoria${padraoEntreParenteses(padraoDoEditor)}, na sua conta e em todos os aparelhos.`;
  // Só o que mexe fora da tela: as notificações do treino (Android) e a vibração voltam a ligadas, aviso por cima e vibração média.
  const doTreino = aluno && Platform.OS === 'android' ? '; as notificações e a vibração do treino voltam ao padrão' : '';
  return (
    <>
      <Botao rotulo="Restaurar padrão" tipo="secundario" aoTocar={() => setConfirmando(true)} />
      <PainelConfirmacao
        visivel={confirmando}
        titulo="Restaurar as preferências?"
        mensagem={`Volta todas as preferências deste aparelho ao padrão${sessao.unidadeDeCargaHabilitada ? '; a carga volta a kg' : ''}${doTreino}${lembretes ? '; os lembretes de compromisso ficam desligados' : ''}.${doEditor}`}
        rotuloConfirmar="Restaurar"
        aoConfirmar={() => {
          restaurarPadrao();
          setConfirmando(false);
          avisar('Preferências restauradas.', 'sucesso');
        }}
        aoCancelar={() => setConfirmando(false)}
      />
    </>
  );
}

/**
 * Grade de opções em cartão medida pela própria largura (a coluna, não a janela), até 4 por linha (ou `maximo`). Linhas
 * equilibradas (`ultimaLinha="esticar"`, 30/11): 5 em 4 colunas dão 3 + 2 e 7 dão 4 + 3, cada linha na largura toda, em vez
 * de um "Extra" ou um "Rosa" sozinho com um vão ao lado.
 */
function GradeDeEscolhas({ minimo, maximo, children }: { minimo: number; maximo?: number; children: ReactNode }) {
  return <Grade gap={espaco(1)} ultimaLinha="esticar" colunas={(largura) => colunasPorCelula(largura, minimo, espaco(1), maximo)}>{children}</Grade>;
}

/** Linha de segmento ou interruptor com a largura útil limitada (`LARGURA_UTIL_DA_LINHA`); a `key` fica aqui. */
function Util({ children }: { children: ReactNode }) {
  return <View style={estilos.util}>{children}</View>;
}

/** Caixa neutra rotulada "Prévia" (mesmo fundo da prévia do texto): só para olhar, nada aqui recebe foco nem toque. */
function CaixaDePrevia({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  const { cores } = useTema();
  const id = useId();
  return (
    <View role="group" aria-labelledby={id} style={[estilos.previa, estilos.inerte, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]} testID="previa-da-acao">
      <Texto variante="secao" nativeID={id}>{rotulo}</Texto>
      {children}
    </View>
  );
}

/** Botão de ação desabilitado (nas cores da escolha, que é o que se quer ver) e o selo "Editando". */
function PreviaDaAcao() {
  const { cores } = useTema();
  return (
    <CaixaDePrevia rotulo="Prévia">
      <View style={estilos.linhaDaPrevia}>
        <View role="button" aria-disabled accessibilityState={{ disabled: true }} aria-label="Adicionar refeição"
          style={[estilos.botaoDaPrevia, { backgroundColor: cores.acaoSuave, borderColor: misturar(cores.acaoSuave, cores.acao, 0.35) }]}>
          <Texto aria-hidden style={[estilos.textoDaPrevia, { color: cores.acao }]}>+ Adicionar refeição</Texto>
        </View>
        {/* O selo se alinha ao topo sozinho: a caixa o centra na altura do botão. */}
        <View><SeloEditando /></View>
      </View>
    </CaixaDePrevia>
  );
}

/** Quadradinho de 40 px do tema (meio a meio no "Igual ao aparelho"), sempre com as cores fixas daquele tema. */
function AmostraDoTema({ esquerda, direita, cor }: { esquerda: Cores; direita?: Cores; cor: string }) {
  return (
    <View style={estilos.amostra}>
      <View style={[estilos.meia, { backgroundColor: esquerda.fundo }]}>
        <View style={[estilos.barra, { backgroundColor: cor }]} />
        <View style={[estilos.cartaozinho, { backgroundColor: esquerda.superficie, borderColor: esquerda.borda }]} />
      </View>
      {direita ? (
        <View style={[estilos.meia, { backgroundColor: direita.fundo }]}>
          <View style={[estilos.barra, { backgroundColor: cor }]} />
          <View style={[estilos.cartaozinho, { backgroundColor: direita.superficie, borderColor: direita.borda }]} />
        </View>
      ) : null}
    </View>
  );
}

/** Cartão de exemplo no tamanho escolhido. É só para olhar: não faz nada e some para o leitor de tela. */
function PreviaDoTexto({ nome, fator }: { nome: string; fator: number }) {
  const { cores, marca, sobreMarca } = useTema();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      testID="previa-do-texto"
      style={[estilos.previa, estilos.inerte, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <Texto variante="secao">Prévia ({Math.round(fator * 100)}%)</Texto>
      <Texto variante="bloco">{nome}</Texto>
      <Texto>Segunda - Costas</Texto>
      <Texto variante="suave">5 exercícios · 2 dias no período</Texto>
      <View style={[estilos.botaoDeMentira, { backgroundColor: marca }]}>
        <Texto style={{ color: sobreMarca, fontFamily: fontes.semi, fontSize: 15 }}>Começar treino</Texto>
      </View>
    </View>
  );
}

/** Bolinha da cor de ação na opção (decorativa: o nome da opção diz a cor). */
function AmostraDaAcao({ cor }: { cor: string }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[estilos.amostraDaAcao, { backgroundColor: cor }]} />;
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(3) },
  invisivel: { opacity: 0 },
  cabecaPreferencias: { gap: 2, marginTop: espaco(1) },
  tema: { gap: espaco(2) },
  variacoes: { gap: espaco(1) },
  amostraDaAcao: { width: 26, height: 26, borderRadius: 13 },
  inerte: { pointerEvents: 'none' },
  // Na largura de um celular, à esquerda (30/11: na largura toda, o conteúdo ficava num canto da caixa).
  previa: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(0.5), width: '100%', maxWidth: LARGURA_DA_PREVIA, alignSelf: 'flex-start' },
  util: { maxWidth: LARGURA_UTIL_DA_LINHA },
  linhaDaPrevia: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), flexWrap: 'wrap', marginTop: espaco(0.5) },
  botaoDaPrevia: { minHeight: 40, paddingHorizontal: espaco(2), borderRadius: RAIO_CONTROLE, borderWidth: 1, justifyContent: 'center' },
  textoDaPrevia: { fontFamily: fontes.semi, fontSize: 14 },
  amostra: { width: 40, height: 40, flexDirection: 'row' },
  meia: { flex: 1, padding: 4, gap: 3 },
  barra: { height: 5, width: '80%', borderRadius: 3 },
  cartaozinho: { flex: 1, borderWidth: 1, borderRadius: 3 },
  botaoDeMentira: { minHeight: 44, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espaco(2), marginTop: espaco(1), alignSelf: 'flex-start' },
});
