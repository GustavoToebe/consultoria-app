import { Check, Dumbbell, FlaskConical, House, RefreshCw, Salad, Smartphone, UserRound, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CartaoDoTreino, type DadosDoCartao } from '../../aluno/CartaoDoTreino';
import type { Marca, Tema } from '../../api/tipos';
import { modoDoTema, temaDaPrevia, type ModoDaPrevia } from '../../dominio/previaDaMarca';
import { mostrarViaOvertraining } from '../../dominio/viaOvertraining';
import { logoComoDataUri } from '../../pdf/logo';
import { useSessao } from '../../sessao/SessaoProvider';
import { ALVO_TOQUE, espaco, fontes, marcaParaPeca, marcaParaTexto, paletaDe, RAIO, RAIO_CONTROLE, textoSobre, type Cores } from '../../tema/tokens';
import { coresDaOpcao, pecaDoFormulario } from '../../ui/corDoFormulario';
import { Escolha } from '../../ui/Escolha';
import { Grade } from '../../ui/Grade';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { LinkTexto } from '../../ui/LinkTexto';
import { MarcaTitulo } from '../../ui/MarcaTitulo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { GRADE_DAS_MINIATURAS_EM_DUAS, PAR_DE_CELULARES, VAO_DOS_CELULARES, type ArranjoDaMarca, type ColunasDaMarca } from '../../dominio/arranjoDaMarca';
import { Celular } from './Celular';
import { Escala, Inerte } from './Escala';
import { MiniaturaDoEmail, MiniaturaDoPdf } from './MiniaturasDaMarca';

const MODOS: { valor: ModoDaPrevia; rotulo: string }[] = [{ valor: 'ESCURO', rotulo: 'Escuro' }, { valor: 'CLARO', rotulo: 'Claro' }];
export type SegundaTelaDaPrevia = 'entrar' | 'inscricao' | 'cartao';
const TELAS: { valor: SegundaTelaDaPrevia; rotulo: string }[] = [
  { valor: 'entrar', rotulo: 'Tela de entrar' }, { valor: 'inscricao', rotulo: 'Quero ser aluno' }, { valor: 'cartao', rotulo: 'Cartão de compartilhar' },
];

interface Props {
  marca: Marca;
  /** O tema padrão escolhido no formulário: a prévia começa no modo dele. */
  tema: Tema;
  /** Quem aparece como remetente do e-mail (`remetenteDosEmails`). */
  remetente: string;
  arranjo: ArranjoDaMarca;
  /** Ao lado do formulário: as medidas da coluna da prévia (`colunasDaMarca`); `null` embaixo dele. */
  colunas: ColunasDaMarca | null;
  /** O que o segundo celular mostra. Mora no formulário: mexer no "via Overtraining" traz o cartão para a prévia (28/12). */
  tela: SegundaTelaDaPrevia;
  aoMudarTela: (tela: SegundaTelaDaPrevia) => void;
}

/**
 * Prévia ao vivo da Marca (28/11): "Ver em: Escuro · Claro" no topo; os dois celulares lado a lado (Início do aluno e
 * a segunda tela: entrar, inscrição ou o cartão de compartilhar), num desenho fixo de 380 × 640 cada, reduzido para caber na largura (`Escala`; ao lado do formulário a
 * coluna já tem a largura dos celulares, `colunasDaMarca`, e nada sobra dos lados); embaixo, o cabeçalho do PDF no modelo de
 * Documentos e o e-mail de convite, ou os dois numa coluna ao lado dos celulares na prévia deitada da tela muito larga
 * (08/12). Tudo com dados fictícios e nada tocável: é desenho.
 */
export function PreviaDaMarca({ marca, tema, remetente, arranjo, colunas, tela, aoMudarTela }: Props) {
  const { temFuncionalidade } = useSessao();
  // O modo escolhido vale para o tema em que foi escolhido: trocar o tema padrão volta a prévia ao modo dele.
  const [vista, setVista] = useState<{ de: Tema; modo: ModoDaPrevia } | null>(null);
  const modo = vista && vista.de === tema ? vista.modo : modoDoTema(tema);
  const mostrado = temaDaPrevia(tema, modo);
  const { nome, cores } = paletaDe(mostrado);
  const larga = arranjo === 'larga';
  const deitada = colunas?.deitada ?? false;
  // Ao lado de um formulário numa coluna só (alto), o PDF e o e-mail vão um embaixo do outro e crescem junto com os celulares:
  // a sobra da linha se divide entre eles, em vez de só alongar os celulares (09/12, "sem faixa vazia" na base da linha).
  const miniaturasEmColuna = deitada || (!!colunas && colunas.colunasDoFormulario === 1);
  const celulares = (
    // Deitada, a linha já estica a altura (`alignItems: stretch`); crescer ali alargaria os celulares para além da coluna deles.
    <Inerte style={deitada && colunas ? { width: colunas.celulares, flexShrink: 0 } : estilos.cresce}>
      <Escala base={PAR_DE_CELULARES} modo="esticar">
        <View style={[estilos.celulares, estilos.cresce]}>
          <Celular legenda="Início do aluno" descricao={`Prévia do Início do aluno na paleta ${nome}`} testID="previa-da-paleta" cores={cores}>
            <InicioDoAluno marca={marca} cores={cores} />
          </Celular>
          {tela === 'entrar' ? (
            <Celular legenda="Tela de entrar" descricao={`Prévia da tela de entrar na paleta ${nome}`} testID="previa-de-entrar" cores={cores}>
              <TelaDeEntrar marca={marca} cores={cores} />
            </Celular>
          ) : tela === 'cartao' ? (
            <Celular legenda="Cartão de compartilhar" descricao="Prévia do cartão que o aluno compartilha ao terminar um treino" testID="previa-do-cartao" cores={cores}>
              <CartaoDeCompartilhar marca={marca} cores={cores} />
            </Celular>
          ) : (
            <Celular legenda="Quero ser aluno" descricao={`Prévia do formulário de inscrição na paleta ${nome}`} testID="previa-da-inscricao" cores={cores}>
              <QueroSerAluno marca={marca} cores={cores} />
            </Celular>
          )}
        </View>
      </Escala>
    </Inerte>
  );
  const pdf = (
    <MiniaturaDoPdf marca={marca}
      acao={temFuncionalidade('PDF') ? <LinkTexto texto="Personalizar documentos" href="/treinador/documentos/personalizar" /> : undefined} />
  );
  const email = <MiniaturaDoEmail variante="convite" marca={marca} remetente={remetente} linhaDaAcao={temFuncionalidade('PDF')} />;
  // Em coluna (deitada ou ao lado do formulário numa coluna só): uma embaixo da outra, crescendo; senão, lado a lado quando cabem.
  const miniaturas = miniaturasEmColuna ? <View style={estilos.miniaturasEmColuna}>{pdf}{email}</View> : (
    <Grade gap={espaco(2)} colunas={(l) => (l >= GRADE_DAS_MINIATURAS_EM_DUAS ? 2 : 1)}>{pdf}{email}</Grade>
  );
  return (
    <View style={estilos.previa}>
      <View style={estilos.topo}>
        <View style={estilos.titulos}>
          <Texto variante="bloco" nivel={2}>Prévia</Texto>
          {/* O desenho dos celulares é inerte e fora do leitor de tela: este texto diz o que ele mostra. Deitada (tela muito
              larga), as três frases lado a lado ocupam a largura do título: numa pilha de frases curtas sobrava uma faixa vazia. */}
          <ListaComIcones colunas={deitada ? 3 : 1} itens={[
            { icone: Smartphone, texto: 'O Início do aluno, a tela que você escolher ao lado dele, o cabeçalho do PDF e o e-mail de convite.' },
            { icone: RefreshCw, texto: `Muda junto com o que você escolhe ${larga ? 'ao lado' : 'acima'}.` },
            { icone: FlaskConical, texto: 'Dados de exemplo, nada é enviado.' },
          ]} />
        </View>
        <View style={estilos.verEm}>
          <Texto variante="rotulo" aria-hidden>Ver em</Texto>
          <Escolha opcoes={MODOS} valor={modo} aoMudar={(m) => setVista({ de: tema, modo: m })} descricao="Ver a prévia em" />
          <Texto variante="suave">{`Paleta ${nome}`}</Texto>
          <View style={estilos.segundaTela}>
            <Escolha opcoes={TELAS} valor={tela} aoMudar={aoMudarTela} descricao="Segunda tela da prévia" segmentosIguais />
          </View>
        </View>
      </View>
      {deitada ? (
        <View style={estilos.deitada}>
          {celulares}
          <View testID="miniaturas-ao-lado" style={estilos.miniaturasAoLado}>{miniaturas}</View>
        </View>
      ) : (
        <>
          {celulares}
          {miniaturas}
        </>
      )}
    </View>
  );
}

const ABAS: { rotulo: string; Icone: LucideIcon }[] = [
  { rotulo: 'Início', Icone: House },
  { rotulo: 'Treino', Icone: Dumbbell },
  { rotulo: 'Dieta', Icone: Salad },
  { rotulo: 'Conta', Icone: UserRound },
];

function InicioDoAluno({ marca, cores }: { marca: Marca; cores: Cores }) {
  const peca = marcaParaPeca(marca.corPrimaria, [cores.superficie, cores.fundo]);
  const cartao = { backgroundColor: cores.superficie, borderColor: cores.divisor };
  return (
    <>
      <View style={estilos.corpo}>
        <View style={estilos.topoDoInicio}>
          <View style={estilos.marca}><MarcaTitulo marca={marca} tamanho="pequeno" fundo={cores.fundo} /></View>
          <View style={[estilos.foto, { backgroundColor: cores.superficie3 }]}>
            <Texto style={[estilos.iniciais, { color: cores.texto }]}>AF</Texto>
          </View>
        </View>
        <View>
          <Texto style={[estilos.ola, { color: cores.texto }]}>Olá, Ana</Texto>
          <Texto style={[estilos.miudo, { color: cores.textoSuave }]}>Segunda-feira</Texto>
        </View>
        <View style={[estilos.cartao, cartao]}>
          <Texto style={[estilos.rotulo, { color: marcaParaTexto(marca.corPrimaria, cores.superficie) }]}>TREINO A</Texto>
          <Texto style={[estilos.titulo, { color: cores.texto }]}>Costas e bíceps</Texto>
          <Texto style={[estilos.miudo, { color: cores.textoSuave }]}>6 exercícios</Texto>
          <View style={[estilos.botao, { backgroundColor: peca }]}>
            <Texto style={[estilos.textoDoBotao, { color: textoSobre(peca) }]}>Começar</Texto>
          </View>
        </View>
        <View style={[estilos.cartao, cartao]}>
          <Texto style={[estilos.secao, { color: cores.textoSuave }]}>PRÓXIMA REFEIÇÃO</Texto>
          <Texto style={[estilos.item, { color: cores.texto }]}>Almoço · 12h30</Texto>
          <Texto style={[estilos.miudo, { color: cores.textoSuave }]}>Arroz, feijão e frango grelhado</Texto>
        </View>
      </View>
      <View style={[estilos.barra, { backgroundColor: cores.superficie, borderTopColor: cores.divisor }]}>
        {ABAS.map(({ rotulo, Icone }, i) => {
          const ativa = i === 0;
          return (
            <View key={rotulo} style={estilos.aba}>
              <View style={[estilos.pilula, ativa ? { backgroundColor: cores.superficie3 } : null]}>
                <Icone size={18} color={ativa ? cores.texto : cores.textoSuave} strokeWidth={2} />
              </View>
              <Texto style={[estilos.rotuloDaAba, { color: ativa ? cores.texto : cores.textoSuave, fontFamily: ativa ? fontes.semi : fontes.normal }]}>{rotulo}</Texto>
            </View>
          );
        })}
      </View>
    </>
  );
}

/**
 * A tela de entrar como as telas públicas com a marca da consultoria (`ui/TelaPublica`: convite e inscrição): no topo a
 * logo centrada (ou o nome na fonte escolhida), o título e o subtítulo, o cartão com os campos e o botão na cor da marca
 * (o `BotaoPublico` com `cor`). O topo estica os filhos como o da `TelaPublica`: com `alignItems: center` a caixa da logo
 * encolhia a 0 e a logo sumia (defeito de 28/11).
 */
function TelaDeEntrar({ marca, cores }: { marca: Marca; cores: Cores }) {
  const campo = { backgroundColor: cores.campo, borderColor: cores.bordaCampo };
  return (
    <View style={estilos.entrar}>
      <View style={estilos.cabecaDeEntrar}>
        <MarcaTitulo marca={marca} tamanho="grande" fundo={cores.fundo} />
        <View style={estilos.titulosDeEntrar}>
          <Texto style={[estilos.tituloDeEntrar, { color: cores.texto }]}>Entre na sua área de aluno</Texto>
          <Texto style={[estilos.miudo, { color: cores.textoSuave }]}>Acesse seus treinos, alimentação e acompanhamento.</Texto>
        </View>
      </View>
      <View style={[estilos.cartao, estilos.campos, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
        {['E-mail', 'Senha'].map((r) => (
          <View key={r} style={estilos.campo}>
            <Texto style={[estilos.rotuloDoCampo, { color: cores.texto }]}>{r}</Texto>
            <View style={[estilos.caixa, campo]} />
          </View>
        ))}
        <View style={[estilos.botao, estilos.botaoCheio, { backgroundColor: marca.corPrimaria }]}>
          <Texto style={[estilos.textoDoBotao, { color: textoSobre(marca.corPrimaria) }]}>Entrar</Texto>
        </View>
      </View>
      <Texto style={[estilos.miudo, estilos.centro, { color: cores.textoSuave }]}>Esqueci minha senha</Texto>
    </View>
  );
}

const TREINO_DO_CARTAO = {
  titulo: 'Costas e bíceps', linhaDoTreino: 'Segunda · Treino A · 21/12', resumo: '', resumoComVolume: '',
  numeros: [
    { rotulo: 'Duração', valor: '52 min', falado: '' }, { rotulo: 'Volume', valor: '8.240 kg', falado: '' }, { rotulo: 'Séries', valor: '18', falado: '' },
  ],
  exercicios: [], melhores: [], dias: [], sequencia: null, foto: null,
} satisfies Partial<DadosDoCartao>;

/** A tela do fim do treino com o cartão de verdade (`aluno/CartaoDoTreino`), no layout e no fundo em que ele abre. */
function CartaoDeCompartilhar({ marca, cores }: { marca: Marca; cores: Cores }) {
  const logo = useCarregar(marca.logoUrl, () => logoComoDataUri(marca));
  return (
    <View style={estilos.fimDoTreino}>
      <Texto style={[estilos.ola, { color: cores.texto }]}>Mandou bem!</Texto>
      <View style={estilos.cartaoDoTreino}>
        <CartaoDoTreino layout="classico" fundo="marca" proporcao="9:16" largura={300} dados={{
          ...TREINO_DO_CARTAO, nomeDaConsultoria: marca.nome, corPrimaria: marca.corPrimaria,
          logo: marca.logoUrl ? logo.dados ?? null : null, via: mostrarViaOvertraining(marca),
        }} />
      </View>
    </View>
  );
}

const INTERESSES_DA_PREVIA = ['Treino', 'Dieta', 'Treino e dieta', 'Ainda não sei'];
const ACADEMIAS_DA_PREVIA = ['Academia completa, com máquinas e pesos livres', 'Em casa, com halteres e elásticos'];

/** O formulário "Quero ser aluno" na parte 2: etapas, uma pergunta curta em grade, uma em lista e o botão, nas cores que a página usa. */
function QueroSerAluno({ marca, cores }: { marca: Marca; cores: Cores }) {
  const peca = pecaDoFormulario(marca.corPrimaria, cores);
  const botao = peca ?? cores.texto;
  const opcao = (rotulo: string, marcada: boolean, naLista: boolean) => {
    const c = coresDaOpcao(cores, peca, { marcada });
    return (
      <View key={rotulo} style={[estilos.opcao, naLista ? estilos.opcaoDaLista : estilos.opcaoDaGrade, { backgroundColor: c.fundo, borderColor: c.borda }]}>
        {naLista ? <View style={[estilos.circulo, { borderColor: c.borda === c.fundo ? c.texto : c.borda }]}>{marcada ? <Check size={11} color={c.texto} strokeWidth={3} /> : null}</View>
          : marcada ? <Check size={14} color={c.texto} strokeWidth={3} /> : null}
        <Texto style={[estilos.textoDaOpcao, { color: c.texto, fontFamily: marcada ? fontes.semi : fontes.normal }]}>{rotulo}</Texto>
      </View>
    );
  };
  return (
    <View style={estilos.entrar}>
      <MarcaTitulo marca={marca} tamanho="pequeno" fundo={cores.fundo} />
      <Texto style={[estilos.tituloDeEntrar, { color: cores.texto }]}>Quero ser aluno</Texto>
      <View style={estilos.etapas}>
        <View style={[estilos.etapa, { backgroundColor: botao }]}><Check size={14} color={textoSobre(botao)} strokeWidth={3} /></View>
        <Texto style={[estilos.miudo, { color: cores.textoSuave }]}>Seu contato</Texto>
        <View style={[estilos.ligacao, { backgroundColor: botao }]} />
        <View style={[estilos.etapa, { backgroundColor: botao }]}><Texto style={[estilos.iniciais, { color: textoSobre(botao) }]}>2</Texto></View>
        <Texto style={[estilos.rotuloDoCampo, { color: cores.texto }]}>Sobre você</Texto>
      </View>
      <View style={[estilos.cartao, estilos.campos, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
        <Texto style={[estilos.rotuloDoCampo, { color: cores.texto }]}>O que você procura? (opcional)</Texto>
        <View style={estilos.gradeDeOpcoes}>{INTERESSES_DA_PREVIA.map((r, i) => opcao(r, i === 2, false))}</View>
        <Texto style={[estilos.rotuloDoCampo, { color: cores.texto }]}>Em que tipo de academia você treina?</Texto>
        <View style={estilos.listaDeOpcoes}>{ACADEMIAS_DA_PREVIA.map((r, i) => opcao(r, i === 0, true))}</View>
        <View style={[estilos.botao, estilos.botaoCheio, { backgroundColor: botao }]}>
          <Texto style={[estilos.textoDoBotao, { color: textoSobre(botao) }]}>Enviar inscrição</Texto>
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  // `cresce`: na coluna ao lado do formulário o cartão da prévia vai até a base da linha (`ComPrevia` com `esticar`) e a sobra
  // vai para os celulares (mais compridos) e, deitada, para o papel do PDF e do e-mail; sem sobra, não muda nada.
  previa: { gap: espaco(2), flexGrow: 1 },
  cresce: { flexGrow: 1 },
  deitada: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_DOS_CELULARES, flexGrow: 1 },
  miniaturasAoLado: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  miniaturasEmColuna: { flexGrow: 1, gap: espaco(2) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
  titulos: { flexGrow: 1, flexShrink: 1, flexBasis: 240, gap: 2 },
  verEm: { flexShrink: 1, maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  // Três rótulos numa linha só; onde não cabem (celular), encolhe até a linha e o rótulo comprido quebra.
  segundaTela: { width: 536, flexShrink: 1, minWidth: 0, maxWidth: '100%' },
  celulares: { flexDirection: 'row', gap: VAO_DOS_CELULARES },
  corpo: { padding: espaco(2), gap: espaco(1.5) },
  topoDoInicio: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  marca: { flexShrink: 1, minWidth: 0 },
  foto: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  iniciais: { fontFamily: fontes.semi, fontSize: 12, lineHeight: 16 },
  ola: { fontFamily: fontes.semi, fontSize: 20, lineHeight: 26 },
  miudo: { fontFamily: fontes.normal, fontSize: 13, lineHeight: 18 },
  cartao: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.5) },
  rotulo: { fontFamily: fontes.negrito, fontSize: 12, lineHeight: 16, letterSpacing: 1 },
  secao: { fontFamily: fontes.semi, fontSize: 11, lineHeight: 16, letterSpacing: 0.6 },
  titulo: { fontFamily: fontes.negrito, fontSize: 20, lineHeight: 26 },
  item: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 20 },
  botao: { alignSelf: 'flex-start', minHeight: 40, paddingHorizontal: espaco(2), borderRadius: RAIO_CONTROLE, justifyContent: 'center', alignItems: 'center', marginTop: espaco(0.5) },
  botaoCheio: { alignSelf: 'stretch', minHeight: ALVO_TOQUE },
  textoDoBotao: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 20 },
  barra: { flexDirection: 'row', borderTopWidth: 1, paddingVertical: espaco(1), paddingHorizontal: espaco(0.5) },
  aba: { flex: 1, alignItems: 'center', gap: 2 },
  pilula: { paddingHorizontal: espaco(1.5), paddingVertical: 4, borderRadius: 999 },
  rotuloDaAba: { fontSize: 11, lineHeight: 14 },
  fimDoTreino: { flex: 1, padding: espaco(2), justifyContent: 'center', gap: espaco(1.5) },
  cartaoDoTreino: { alignSelf: 'center', borderRadius: RAIO, overflow: 'hidden' },
  entrar: { flex: 1, padding: espaco(2.5), justifyContent: 'center', gap: espaco(2) },
  // Estica (não centra) como o topo da `TelaPublica`: a logo grande tem `width: 100%` e precisa de uma caixa com largura.
  cabecaDeEntrar: { gap: espaco(2) },
  titulosDeEntrar: { gap: 4 },
  tituloDeEntrar: { fontFamily: fontes.negrito, fontSize: 20, lineHeight: 26 },
  centro: { textAlign: 'center' },
  campos: { gap: espaco(1.5) },
  campo: { gap: 4 },
  rotuloDoCampo: { fontFamily: fontes.semi, fontSize: 13, lineHeight: 18 },
  etapas: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  etapa: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  ligacao: { flex: 1, height: 2 },
  gradeDeOpcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  listaDeOpcoes: { gap: espaco(1) },
  opcao: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), paddingHorizontal: espaco(1), paddingVertical: 4, borderWidth: 1, borderRadius: RAIO_CONTROLE },
  opcaoDaGrade: { flexBasis: '40%', flexGrow: 1, justifyContent: 'center' },
  opcaoDaLista: { alignSelf: 'stretch' },
  circulo: { width: 18, height: 18, borderWidth: 2, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  textoDaOpcao: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  caixa: { height: 40, borderWidth: 1, borderRadius: RAIO_CONTROLE },
});
