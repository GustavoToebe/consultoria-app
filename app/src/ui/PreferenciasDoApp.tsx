import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { CELULA_DO_TAMANHO, colunasDasSecoes } from '../dominio/arranjoDasPreferencias';
import { mesmaCor } from '../dominio/corDaTag';
import { colunasMedidas } from '../dominio/colunasMedidas';
import { colunasSemBuraco } from '../dominio/colunasSemBuraco';
import { avisoDeMarcaPertoDeStatus } from '../dominio/paletas';
import { pesosMedidos, type MedidaDaPeca } from '../dominio/pesosMedidos';
import type { ModoDoEditor, Preferencias, TamanhoTexto } from '../dominio/preferencias';
import { fatorDoTexto } from '../dominio/preferencias';
import { SecaoInstalarApp, useTemSecaoInstalarApp } from '../pwa/CartaoInstalarPwa';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { CLARO, CODIGOS_DA_COR_DE_ACAO, CODIGOS_PALETAS_VISIVEIS, coresDaAcao, ESCURO, espaco, fontes, misturar, NOMES_DA_COR_DE_ACAO, PALETAS, paletaDe, RAIO, RAIO_CONTROLE, type Cores, type FaixaDeLargura } from '../tema/tokens';
import { BotaoCorPersonalizada } from './BotaoCorPersonalizada';
import { useAviso } from './Aviso';
import { Botao } from './Botao';
import { Switch } from '../components/ui/switch';
import { Escolha } from './Escolha';
import { GradeDeOpcoes } from './GradeDeOpcoes';
import { LinhaDeConfiguracao, SecaoDeConfiguracao } from './LinhaDeConfiguracao';
import { OpcaoCartao } from './OpcaoCartao';
import { PainelConfirmacao } from './PainelConfirmacao';
import { PreferenciasDoTreino } from './PreferenciasDoTreino';
import { SeloEditando } from './SeloEditando';
import { useFaixaDaTela } from './Tela';
import { useFaixaDeLargura } from './useFaixaDeLargura';
import { Texto } from './Texto';
import { usePadraoDoEditor } from './usePadraoDoEditor';

const TAMANHOS: { valor: TamanhoTexto; rotulo: string }[] = [
  { valor: 'PEQUENO', rotulo: 'Pequeno' },
  { valor: 'PADRAO', rotulo: 'Padrão' },
  { valor: 'MEDIO', rotulo: 'Médio' },
  { valor: 'GRANDE', rotulo: 'Grande' },
  { valor: 'EXTRA', rotulo: 'Extra' },
];

/** Vão entre colunas e entre cartões: o mesmo dos cartões da Marca (`CartoesDoFormulario`, 09/12; antes, 24). */
const VAO = espaco(2);
/** Teto de colunas pela faixa da `Tela` (4.10): 1 no celular, 2 na normal, 3 na larga e na ultralarga. */
const TETO_DE_COLUNAS: Record<FaixaDeLargura, number> = { compacta: 1, normal: 2, larga: 3, ultralarga: 3 };
/** Tempo sem mudar de altura para a medida decidir as colunas (a seção e as grades se medem e se rearranjam por dentro). */
const ESTAVEL_MS = 150;

/** As variações em Escuras e Claras, na ordem e com os nomes dos grupos da Marca; Escuro e Claro já estão na grade de cima. */
const VARIACOES_DE_TOM = (['ESCURO', 'CLARO'] as const).map((modo) => ({
  grupo: modo === 'ESCURO' ? 'Escuras' : 'Claras',
  codigos: CODIGOS_PALETAS_VISIVEIS.filter((c) => c !== modo && PALETAS[c].modo === modo),
}));
/** Cor de ação: as duas com subtítulo na linha de cima; as outras quatro e a "Personalizada" na de baixo. */
const ACAO_COM_SUBTITULO = CODIGOS_DA_COR_DE_ACAO.filter((c) => c === 'INDIGO' || c === 'MARCA');
const ACAO_SEM_SUBTITULO = CODIGOS_DA_COR_DE_ACAO.filter((c) => c !== 'INDIGO' && c !== 'MARCA');
/**
 * Opção mínima em coluna (a amostra ou o ✓ em cima, o nome embaixo, quebrando em duas linhas se precisar), no texto padrão.
 * As cinco cores e o Tamanho do texto ficam 5 na linha a partir de 5 × 76 + 4 × 8 (412: a grade de 434 em 1280 já cabe); as
 * variações, Claras 4 a partir de 4 × 96 + 3 × 8 (408) e Escuras 3 também no celular (304 na grade de 324).
 */
const CELULA_EM_COLUNA = 76;
const CELULA_DA_VARIACAO = 96;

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
 * Navegador e app, Layout, Treino e dados), mais "Treino em andamento" só para o aluno (04/12, `ui/PreferenciasDoTreino`), uma linha por opção (`ui/LinhaDeConfiguracao`); opção que não vale para o perfil ou a
 * plataforma some, e a seção vazia também. `duasColunas` (Ajustes do treinador): as seções em colunas flex, 1 a 3
 * (`dominio/arranjoDasPreferencias`: cada coluna com até ~800, teto pela faixa da `Tela`), que crescem até encher a área (sem
 * teto próprio; só a "Largura do conteúdo" Limitada segura em 1800); sem ela (a folha do aluno), uma coluna. As peças vão
 * para as colunas pela altura MEDIDA (`dominio/pesosMedidos`), na divisão de menor diferença entre as colunas
 * (`dominio/colunasMedidas`, a do Início do aluno; 15/12), decidida ao abrir, ao mudar a largura e quando uma peça vazia ganha conteúdo. A
 * diferença que sobra vai para os vãos entre os cartões da coluna mais curta (`space-between`), e não para dentro de um
 * cartão esticado (15/12: o cartão esticado ficava com área vazia dentro); as colunas terminam juntas. O controle de cada linha encosta na borda direita do cartão
 * (09/12: saiu o teto de 760 da linha). "Restaurar padrão" é a
 * `RestaurarPreferencias`, que cada tela põe no próprio cabeçalho. `comTitulo` mostra o título "Preferências".
 * `cartoes` (Ajustes do treinador, 28/11): cartões de quem usa a tela que entram nas colunas depois das seções, cada um na
 * mais baixa (nenhum cartão na largura toda); só entra o que vai aparecer, porque uma peça vazia deixa um vão.
 * `extras` (a folha do aluno): cartões depois das colunas, que podem sumir sozinhos (os do aparelho somem na web).
 * Cada peça leva o testID `preferencias-<chave>` (o e2e mede o fim das colunas, `e2e/alturasDeColunas`).
 */
export function PreferenciasDoApp({ comTitulo = true, extras, cartoes = [], duasColunas = false }: {
  comTitulo?: boolean;
  extras?: ReactNode;
  cartoes?: readonly { chave: string; conteudo: ReactNode }[];
  duasColunas?: boolean;
}) {
  const sessao = useSessao();
  const { preferencias, escolherPreferencia, fatorTexto, marca, cores, variante } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  const gradeDaAcao = useRef<View>(null);
  // A cor em edição no seletor da "Personalizada" (a prévia de baixo acompanha); `null` com ele fechado.
  const [acaoEmPrevia, setAcaoEmPrevia] = useState<string | null>(null);
  const personalizada = preferencias.corDeAcaoPersonalizada;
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
  const { largura: larguraDasVariacoes, aoMedir: medirVariacoes } = useFaixaDeLargura();
  const celulaDaVariacao = Math.ceil(CELULA_DA_VARIACAO * fatorTexto);
  // Escuras e Claras com a mesma cara (11/12): em coluna só quando todos os grupos ficam com mais de uma opção na linha.
  const variacoesEmColuna = VARIACOES_DE_TOM.every(({ codigos }) => colunasSemBuraco(codigos.length, larguraDasVariacoes, celulaDaVariacao, espaco(1)) > 1);
  const [medidas, setMedidas] = useState<Readonly<Record<string, MedidaDaPeca>>>({});
  const temInstalar = useTemSecaoInstalarApp();
  const [pesosFixos, setPesosFixos] = useState<{ assinatura: string; pesos: Record<string, number> } | null>(null);

  const secoes: Secao[] = [
    {
      chave: 'tema', titulo: 'Tema e cores', linhas: [
        <LinhaDeConfiguracao key="tema" nome="Tema" forma="grade">
          <View role="radiogroup" aria-label="Tema" style={estilos.tema}>
            {/*
              Quatro opções com descrição: 2 × 2 ou uma por linha (`GradeDeOpcoes`, sem buraco). 240: abaixo disso (coluna de
              ~470 em 1366) "Padrão da consultoria" quebrava em quatro linhas ao lado do "Escuro" de uma; vira uma por linha.
            */}
            <GradeDeOpcoes rotulo="Tema" rotuloVisivel={false} papel={null} minimo={240} maximo={2}>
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
            </GradeDeOpcoes>
            {/*
              Um subgrupo do mesmo radiogroup: escolher uma variação tira a escolha de cima. Escuras e Claras como na Marca (11/12),
              cada grupo numa linha cheia, os dois com a mesma cara: a amostra em cima do nome quando as Escuras cabem 3 na linha (aí as
              Claras cabem 2 ou 4); senão, todas deitadas, uma por linha.
            */}
            <View role="group" aria-labelledby={idDasVariacoes} style={estilos.variacoes} onLayout={medirVariacoes}>
              <Texto variante="secao" nativeID={idDasVariacoes}>Variações de tom</Texto>
              {VARIACOES_DE_TOM.map(({ grupo, codigos }) => (
                <GradeDeOpcoes key={grupo} rotulo={grupo} papel="group" minimo={celulaDaVariacao} maximo={variacoesEmColuna ? codigos.length : 1}>
                  {() => codigos.map((codigo) => (
                    <OpcaoCartao key={codigo} titulo={PALETAS[codigo].nome} selecionada={preferencias.tema === codigo} disposicao={variacoesEmColuna ? 'coluna' : 'linha'}
                      aoEscolher={() => mudar({ tema: codigo })} amostra={<AmostraDoTema esquerda={PALETAS[codigo].cores} cor={marca} />} />
                  ))}
                </GradeDeOpcoes>
              ))}
            </View>
          </View>
        </LinhaDeConfiguracao>,
        <LinhaDeConfiguracao key="corDeAcao" nome="Cor de ação" descricao="Botões de adicionar e trocar, a aba ativa e o item em edição." forma="grade">
          {/* Um radiogroup só, em duas linhas cheias (11/12): as duas com subtítulo e, embaixo, as cinco cores. A área inteira é a que o seletor da "Personalizada" não cobre. */}
          <View ref={gradeDaAcao} role="radiogroup" aria-label="Cor de ação" style={estilos.corDeAcao}>
            {/* 212: "Cor da marca / A cor da consultoria" em duas linhas e as duas lado a lado já em 1280 (grade de 434). */}
            <GradeDeOpcoes rotulo="Cor de ação" rotuloVisivel={false} papel={null} minimo={212} maximo={2}>
              {ACAO_COM_SUBTITULO.map((codigo) => (
                <OpcaoCartao
                  key={codigo}
                  titulo={NOMES_DA_COR_DE_ACAO[codigo]}
                  descricao={codigo === 'INDIGO' ? 'Padrão' : 'A cor da consultoria'}
                  selecionada={!personalizada && preferencias.corDeAcao === codigo}
                  aoEscolher={() => mudar({ corDeAcao: codigo, corDeAcaoPersonalizada: null })}
                  amostra={<AmostraDaAcao cor={coresDaAcao(codigo, cores, variante, marca).acao} />}
                />
              ))}
            </GradeDeOpcoes>
            {/* Cinco: todas numa linha (a amostra em cima do nome) ou uma por linha, deitadas. */}
            <GradeDeOpcoes rotulo="Cor de ação" rotuloVisivel={false} papel={null} minimo={Math.ceil(CELULA_EM_COLUNA * fatorTexto)} maximo={5}>
              {(colunas) => [
                ...ACAO_SEM_SUBTITULO.map((codigo) => (
                  <OpcaoCartao
                    key={codigo}
                    titulo={NOMES_DA_COR_DE_ACAO[codigo]}
                    disposicao={colunas > 1 ? 'coluna' : 'linha'}
                    selecionada={!personalizada && preferencias.corDeAcao === codigo}
                    aoEscolher={() => mudar({ corDeAcao: codigo, corDeAcaoPersonalizada: null })}
                    amostra={<AmostraDaAcao cor={coresDaAcao(codigo, cores, variante, marca).acao} />}
                  />
                )),
                // O mesmo "Personalizada" da tag e da Marca (09/12); o tom passa pelo ajuste de contraste de todas as cores de ação.
                <BotaoCorPersonalizada key="personalizada" forma="cartao" disposicao={colunas > 1 ? 'coluna' : 'linha'} cor={personalizada ?? cores.acao}
                  escolhida={!!personalizada} area={gradeDaAcao} amostraDaCor={<AmostraDaAcao cor={cores.acao} />} aoPrever={setAcaoEmPrevia}
                  aoEscolher={(hex) => mudar({ corDeAcaoPersonalizada: hex })} previa={(hex) => <PreviaDaPersonalizada hex={hex} />} />,
              ]}
            </GradeDeOpcoes>
          </View>
          <PreviaDaAcao cor={acaoEmPrevia} />
        </LinhaDeConfiguracao>,
        // A "Cor das séries" entra aqui, numa linha.
      ],
    },
    {
      chave: 'leitura', titulo: 'Leitura', linhas: [
        <LinhaDeConfiguracao key="tamanho" nome="Tamanho do texto" descricao="Vale para todos os textos do app." forma="grade">
          {/*
            As cinco numa linha (11/12: 3 + 2 deixava buraco): deitadas quando cada uma tem `CELULA_DO_TAMANHO`; mais estreitas, com o
            ✓ em cima do nome. Uma por linha só abaixo de 5 × 76 + 4 × 8.
          */}
          <GradeDeOpcoes rotulo="Tamanho do texto" rotuloVisivel={false} minimo={CELULA_EM_COLUNA} maximo={5}>
            {(colunas, larguraDaOpcao) => TAMANHOS.map((t) => (
              <OpcaoCartao
                key={t.valor}
                disposicao={colunas > 1 && larguraDaOpcao < CELULA_DO_TAMANHO ? 'coluna' : 'linha'}
                titulo={t.rotulo}
                tamanhoDoTitulo={16 * fatorDoTexto(t.valor)}
                descricao={t.valor === 'PADRAO' ? 'Tamanho original' : `${Math.round(fatorDoTexto(t.valor) * 100)}% do original`}
                selecionada={preferencias.tamanhoTexto === t.valor}
                aoEscolher={() => mudar({ tamanhoTexto: t.valor })}
              />
            ))}
          </GradeDeOpcoes>
          <PreviaDoTexto nome={sessao.marca?.nome ?? 'Sua consultoria'} fator={fatorTexto} />
        </LinhaDeConfiguracao>,
        <LinhaDeConfiguracao key="contraste" nome="Contraste" descricao="Alto deixa bordas, campos e textos secundários mais nítidos.">
          <Escolha descricao="Contraste" opcoes={[{ valor: 'PADRAO', rotulo: 'Padrão' }, { valor: 'ALTO', rotulo: 'Alto' }]}
            valor={preferencias.contraste} aoMudar={(contraste) => mudar({ contraste })} />
        </LinhaDeConfiguracao>,
        <LinhaDeConfiguracao key="bordas" nome="Bordas reforçadas" descricao="Bordas mais escuras e mais grossas em volta dos blocos." forma="interruptor">
          <Switch checked={preferencias.bordasReforcadas} onCheckedChange={(bordasReforcadas) => mudar({ bordasReforcadas })} accessibilityLabel="Bordas reforçadas" />
        </LinhaDeConfiguracao>,
        <LinhaDeConfiguracao key="animacoes" nome="Animações" descricao="Reduzir tira os movimentos de entrada, mola e contagem.">
          <Escolha descricao="Animações" opcoes={[{ valor: 'SISTEMA', rotulo: 'Igual ao aparelho' }, { valor: 'REDUZIDO', rotulo: 'Reduzir' }]}
            valor={preferencias.movimento} aoMudar={(movimento) => mudar({ movimento })} />
        </LinhaDeConfiguracao>,
      ],
    },
    {
      // "Navegador e app" (15/12): as barras e o "Instalar o app" num cartão só, logo depois de Leitura (antes, o cartão de
      // instalar ficava numa linha própria na largura toda, embaixo das colunas).
      chave: 'navegador', titulo: 'Navegador e app', linhas: [
        Platform.OS === 'web' ? (
          <LinhaDeConfiguracao key="barras" nome="Barras de rolagem escuras" descricao="No tema escuro. Desligado, as barras ficam claras." forma="interruptor">
            <Switch checked={preferencias.barrasEscuras} onCheckedChange={(barrasEscuras) => mudar({ barrasEscuras })} accessibilityLabel="Barras de rolagem escuras" />
          </LinhaDeConfiguracao>
        ) : null,
        temInstalar ? <SecaoInstalarApp key="instalar" /> : null,
      ],
    },
    {
      chave: 'layout', titulo: 'Layout', linhas: [
        <LinhaDeConfiguracao key="largura" nome="Largura do conteúdo" descricao="Automática aproveita a tela larga; Limitada segura em 1800 px.">
          <Escolha descricao="Largura do conteúdo" opcoes={[{ valor: 'AUTOMATICA', rotulo: 'Automática' }, { valor: 'LIMITADA', rotulo: 'Limitada' }]}
            valor={preferencias.larguraConteudo} aoMudar={(larguraConteudo) => mudar({ larguraConteudo })} />
        </LinhaDeConfiguracao>,
        <LinhaDeConfiguracao key="detalhes" nome="Detalhes abrem" descricao="No computador. No celular, abrem sempre de baixo.">
          <Escolha descricao="Detalhes abrem" opcoes={[{ valor: 'LATERAL', rotulo: 'Na lateral' }, { valor: 'CENTRO', rotulo: 'No centro' }]}
            valor={preferencias.detalhesAbrem} aoMudar={(detalhesAbrem) => mudar({ detalhesAbrem })} />
        </LinhaDeConfiguracao>,
      ],
    },
    {
      chave: 'treino', titulo: 'Treino e dados', linhas: [
        <LinhaDeConfiguracao key="cor-das-series" nome="Cor das séries" descricao="Cada série na cor do seu tipo ou todas na cor de ação; o nome do tipo aparece sempre.">
          <Escolha descricao="Cor das séries" opcoes={[{ valor: 'TIPO', rotulo: 'Cor do tipo' }, { valor: 'ACAO', rotulo: 'Cor de ação' }]}
            valor={preferencias.corDasSeries} aoMudar={(corDasSeries) => mudar({ corDasSeries })} />
        </LinhaDeConfiguracao>,
        // Só o treinador tem o editor de séries. Minimizar ou abrir a prévia lá dentro grava uma das fixas (`dominio/lugarDaPrevia`).
        aluno ? null : (
          <LinhaDeConfiguracao key="previa-no-editor" nome="Prévia do aluno no editor de séries"
            descricao="Automática abre a prévia ao lado da série aberta larga e a minimiza na estreita. Minimizar ou abrir no editor troca esta escolha.">
            <Escolha descricao="Prévia do aluno no editor de séries"
              opcoes={[{ valor: 'AUTOMATICA', rotulo: 'Automática' }, { valor: 'SEMPRE_ABERTA', rotulo: 'Sempre aberta' }, { valor: 'SEMPRE_MINIMIZADA', rotulo: 'Sempre minimizada' }]}
              valor={preferencias.previaNoEditor} aoMudar={(previaNoEditor) => mudar({ previaNoEditor })} />
          </LinhaDeConfiguracao>
        ),
        // Grava na conta (vale em todos os aparelhos); nulo = segue o padrão da consultoria, mostrado como está agora (P5).
        aluno ? null : (
          <LinhaDeConfiguracao key="modo-do-editor" nome="Modo do editor de treino"
            descricao="Como o editor abre os treinos, na sua conta e em todos os aparelhos. O treino é o mesmo nos dois modos.">
            <Escolha descricao="Modo do editor de treino"
              opcoes={[
                { valor: null, rotulo: `Usar o padrão da consultoria${padraoEntreParenteses(padraoDoEditor)}` },
                { valor: 'SIMPLES', rotulo: 'Simples' },
                { valor: 'AVANCADO', rotulo: 'Avançado' },
              ]}
              valor={preferencias.modoDoEditor} aoMudar={(modoDoEditor) => mudar({ modoDoEditor })} />
          </LinhaDeConfiguracao>
        ),
        escolheUnidade ? (
          <LinhaDeConfiguracao key="unidade" nome="Unidade da carga" descricao={aluno
            ? 'Como você vê e digita o peso. O registro fica em kg; trocar não muda o que já foi registrado.'
            : 'Como você vê e digita a carga, recordes, relatórios e PDFs. Tudo fica em kg; trocar não muda plano nem registro.'}>
            <Escolha descricao="Unidade da carga" opcoes={[{ valor: 'kg', rotulo: 'Quilos (kg)' }, { valor: 'lb', rotulo: 'Libras (lb)' }]}
              valor={preferencias.unidadeDeCarga} aoMudar={(unidadeDeCarga) => mudar({ unidadeDeCarga })} />
          </LinhaDeConfiguracao>
        ) : null,
        <LinhaDeConfiguracao key="graficos" nome="Mostrar gráficos" descricao="De progresso e de peso. Desligado, as telas mostram só as listas." forma="interruptor">
          <Switch checked={preferencias.graficos} onCheckedChange={(graficos) => mudar({ graficos })} accessibilityLabel="Mostrar gráficos" />
        </LinhaDeConfiguracao>,
      ],
    },
    // Só o aluno treina: notificação, aviso do descanso, vibração e barra (a vibração só acontece no treino dele, por isso o
    // treinador não a vê). Peça própria, que nunca fica vazia: a barra dentro do app vale em toda plataforma.
    { chave: 'treino-em-andamento', titulo: 'Treino em andamento', linhas: [], conteudo: aluno ? <PreferenciasDoTreino /> : null },
  ];
  const visiveis = secoes.map((s) => ({ ...s, linhas: s.linhas.filter(Boolean) })).filter((s) => s.conteudo || s.linhas.length > 0);
  const todas = [
    ...visiveis.map((s) => ({ chave: s.chave, conteudo: s.conteudo ?? <SecaoDeConfiguracao titulo={s.titulo} linhas={s.linhas} estica /> })),
    ...cartoes,
  ];
  const chaves = todas.map((p) => p.chave).join(',');
  const assinaturaFixa = pesosFixos?.assinatura;
  // A distribuição vale para a largura e as peças com conteúdo; altura nova de peça já posta não a refaz. Só decide com as
  // medidas paradas por `ESTAVEL_MS`, para não congelar a altura de um quadro intermediário.
  // O "Instalar o app" chega depois (o `beforeinstallprompt` do navegador): o cartão do Navegador cresce sem ser uma peça
  // nova, então ele também entra na assinatura e refaz a divisão.
  useEffect(() => {
    const lidos = lerPesos(chaves, medidas, temInstalar);
    if (!lidos || lidos.assinatura === assinaturaFixa) return;
    const relogio = setTimeout(() => setPesosFixos(lidos), ESTAVEL_MS);
    return () => clearTimeout(relogio);
  }, [chaves, medidas, assinaturaFixa, temInstalar]);
  const medir = (chave: string) => (evento: LayoutChangeEvent) => {
    const { width, height } = evento.nativeEvent.layout;
    setMedidas((atual) => (atual[chave]?.largura === width && atual[chave]?.altura === height ? atual : { ...atual, [chave]: { largura: width, altura: height } }));
  };
  const colunas = duasColunas && largura > 0 ? colunasDasSecoes(largura, VAO, TETO_DE_COLUNAS[faixa], todas.length) : 1;
  // Antes da primeira medida qualquer peso serve (a linha está invisível); peça nova sem medida pesa 0.
  const pesos = todas.map((p) => (pesosFixos ? (pesosFixos.pesos[p.chave] ?? 0) : 1));
  // A divisão de menor diferença entre as colunas (15/12; antes, cada peça na coluna mais baixa, que deixava colunas bem
  // desiguais e o último cartão esticado com área vazia dentro). O peso já leva o vão, por isso o vão aqui é 0.
  // Em três colunas, "Navegador e app" fica na do meio, embaixo de Leitura (pedido de 15/12); o resto se divide em volta.
  const noMeio = (chave: string) => (colunas === 3 && (chave === 'leitura' || chave === 'navegador') ? { coluna: 1 } : undefined);
  const coluna = colunasMedidas(pesos, colunas, 0, todas.map((p) => noMeio(p.chave)));
  const grupos = Array.from({ length: colunas }, (_, k) => todas.map((p, i) => ({ ...p, i })).filter(({ i }) => coluna[i] === k));

  return (
    <View style={estilos.coluna}>
      {comTitulo ? (
        <View style={estilos.cabecaPreferencias}>
          <Texto variante="titulo">Preferências</Texto>
          <Texto variante="suave">Valem só neste aparelho e para a sua conta.</Texto>
        </View>
      ) : null}
      {/*
        Colunas flex (09/12; antes, alvenaria posicionada): as peças na divisão de menor diferença pela altura medida e as
        colunas terminam juntas (a sobra nos vãos). Invisível só até a primeira decisão (ao abrir, em colunas); ao mudar a largura, as colunas de
        antes ficam até a nova. A ordem do Tab é a das colunas, a mesma da leitura.
      */}
      <View onLayout={aoMedir} style={[estilos.linhaDasColunas, duasColunas && TETO_DE_COLUNAS[faixa] > 1 && !pesosFixos ? estilos.invisivel : null]}>
        {grupos.map((grupo, k) => (
          <View key={k} style={[estilos.colunaDasPecas, colunas > 1 ? estilos.repartirSobra : null]}>
            {grupo.map((p) => (
              <View key={p.chave} testID={`preferencias-${p.chave}`} onLayout={medir(p.chave)}>
                {p.conteudo}
              </View>
            ))}
          </View>
        ))}
      </View>
      {/* Fora das colunas: os do aparelho somem na web, e uma peça vazia deixaria um vão. */}
      {extras}
    </View>
  );
}

/** `pesosMedidos` com o "Instalar o app" na assinatura (ele chega depois e faz o cartão do Navegador crescer). */
function lerPesos(chaves: string, medidas: Readonly<Record<string, MedidaDaPeca>>, temInstalar: boolean) {
  const lidos = pesosMedidos(chaves.split(','), medidas, VAO);
  return lidos ? { ...lidos, assinatura: `${lidos.assinatura}|${temInstalar ? 'instalar' : ''}` } : null;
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

/**
 * Botão de ação desabilitado (nas cores da escolha, que é o que se quer ver) e o selo "Editando". `cor`: a personalizada em
 * edição no seletor (já ajustada para o tema, como a escolhida seria).
 */
function PreviaDaAcao({ cor }: { cor?: string | null }) {
  const { cores, variante, marca } = useTema();
  const { acao, acaoSuave } = cor ? coresDaAcao('INDIGO', cores, variante, marca, cor) : cores;
  return (
    <CaixaDePrevia rotulo="Prévia">
      <View style={estilos.linhaDaPrevia}>
        <BotaoDeAcaoDaPrevia acao={acao} acaoSuave={acaoSuave} />
        {/* O selo se alinha ao topo sozinho: a caixa o centra na altura do botão. */}
        <View><SeloEditando /></View>
      </View>
    </CaixaDePrevia>
  );
}

/** O botão "+ Adicionar refeição" desabilitado nas cores de ação dadas (só para olhar). */
function BotaoDeAcaoDaPrevia({ acao, acaoSuave }: { acao: string; acaoSuave: string }) {
  return (
    <View role="button" aria-disabled accessibilityState={{ disabled: true }} aria-label="Adicionar refeição"
      style={[estilos.botaoDaPrevia, { backgroundColor: acaoSuave, borderColor: misturar(acaoSuave, acao, 0.35) }]}>
      <Texto aria-hidden style={[estilos.textoDaPrevia, { color: acao }]}>+ Adicionar refeição</Texto>
    </View>
  );
}

/**
 * Prévia dentro do seletor da cor de ação personalizada: o botão no tom que vai valer neste tema (o ajuste de 4,5:1 de todas
 * as cores de ação), avisando quando o tom mudou, e o aviso de cor parecida com a de erro (só avisa, como na Marca).
 */
function PreviaDaPersonalizada({ hex }: { hex: string }) {
  const { cores, variante, marca } = useTema();
  const { acao, acaoSuave } = coresDaAcao('INDIGO', cores, variante, marca, hex);
  const perto = avisoDeMarcaPertoDeStatus(hex);
  return (
    <View style={estilos.previaNoSeletor}>
      <View style={estilos.linhaDaPrevia}>
        <Texto variante="pequeno">Prévia</Texto>
        <BotaoDeAcaoDaPrevia acao={acao} acaoSuave={acaoSuave} />
      </View>
      {mesmaCor(acao, hex) ? null : <Texto variante="pequeno">Neste tema o tom fica um pouco mais {variante === 'escuro' ? 'claro' : 'escuro'} para os textos e botões continuarem legíveis.</Texto>}
      {perto ? <Texto variante="pequeno">{perto}</Texto> : null}
    </View>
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
  linhaDasColunas: { flexDirection: 'row', alignItems: 'stretch', gap: VAO },
  colunaDasPecas: { flex: 1, minWidth: 0, gap: VAO },
  // A sobra da coluna mais curta nos vãos entre os cartões (o `gap` é o mínimo), nunca dentro de um cartão.
  repartirSobra: { justifyContent: 'space-between' },
  previaNoSeletor: { gap: espaco(1) },
  invisivel: { opacity: 0 },
  cabecaPreferencias: { gap: 2, marginTop: espaco(1) },
  tema: { gap: espaco(2) },
  // Entre os grupos o dobro do vão entre as opções (8): Escuras e Claras se leem como dois blocos.
  variacoes: { gap: espaco(2) },
  corDeAcao: { gap: espaco(1) },
  amostraDaAcao: { width: 26, height: 26, borderRadius: 13 },
  inerte: { pointerEvents: 'none' },
  // Na largura toda do bloco, logo abaixo da grade (09/12; antes, na largura de um celular, à esquerda).
  previa: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(0.5) },
  linhaDaPrevia: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), flexWrap: 'wrap', marginTop: espaco(0.5) },
  botaoDaPrevia: { minHeight: 40, paddingHorizontal: espaco(2), borderRadius: RAIO_CONTROLE, borderWidth: 1, justifyContent: 'center' },
  textoDaPrevia: { fontFamily: fontes.semi, fontSize: 14 },
  amostra: { width: 40, height: 40, flexDirection: 'row' },
  meia: { flex: 1, padding: 4, gap: 3 },
  barra: { height: 5, width: '80%', borderRadius: 3 },
  cartaozinho: { flex: 1, borderWidth: 1, borderRadius: 3 },
  botaoDeMentira: { minHeight: 44, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espaco(2), marginTop: espaco(1), alignSelf: 'flex-start' },
});
