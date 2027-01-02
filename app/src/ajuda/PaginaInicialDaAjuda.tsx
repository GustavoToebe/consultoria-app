import { router, type Href } from 'expo-router';
import {
  BellRing, BookOpen, CalendarClock, CalendarCog, CalendarDays, CircleHelp, CircleUserRound, ClipboardCheck, ClipboardList,
  Dumbbell, FileSignature, FileSpreadsheet, Folder, Globe, HeartPulse, House, Library, ListChecks, MessageSquare, MousePointerClick, PlayCircle, RefreshCw,
  RotateCcw, Salad, Settings, ShieldCheck, Smile, Sparkles, Store, Timer, Trophy, UserPlus, Users, Wallet, WifiOff, Zap, MessagesSquare, type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { mostrarPrimeirosPassosDeNovo, primeirosPassos } from '../api/rotas';
import { colunasDasAcoes, colunasDosAssuntos } from '../dominio/colunasDaAjuda';
import { AVISO_DE_VOLTA, mostrarDeNovo } from '../dominio/primeirosPassos';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, LARGURA_TEXTO_CORRIDO, RAIO } from '../tema/tokens';
import { useDiasDoTeste, useTesteDaConsultoria } from '../treinador/conta/testeEmCurso';
import { usePrimeirosPassosGuardados } from '../treinador/painel/usePrimeirosPassosGuardados';
import { AlvoDeRolagem } from '../ui/AlvoDeRolagem';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { textoDoErro } from '../ui/erros';
import { Alerta, MensagemErro } from '../ui/Estados';
import { Grade } from '../ui/Grade';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { ALVO_DO_ARTIGO } from './ArtigoDaAjuda';
import type { Artigo } from './busca';
import type { Guia, Publico } from './conteudo';
import { useTutorial } from './ProvedorDoTutorial';

/** Ícone de cada assunto na grade (neutro: a cor é sinal, não enfeite); assunto sem entrada usa o livro. */
const ICONE_DO_ASSUNTO: Readonly<Record<string, LucideIcon>> = {
  inicio: House, alunos: Users, importacao: FileSpreadsheet, interessados: UserPlus, mensagens: MessagesSquare, agenda: CalendarDays, 'agendas-e-eventos': CalendarCog, tarefas: ListChecks, foco: Timer,
  comunidade: MessageSquare, privacidade: ShieldCheck, pastas: Folder, biblioteca: Library, planos: Dumbbell, 'cardio-e-hiit': HeartPulse,
  registros: ClipboardList, 'treinos-concluidos': Trophy, atualizacoes: RefreshCw, 'regras-de-atencao': BellRing, anamnese: ClipboardCheck,
  automacoes: Zap, 'assistente-de-ia': Sparkles, consultoria: Settings, financeiro: Wallet, contratos: FileSignature, satisfacao: Smile, vitrine: Store, 'vitrine-pagina-publica': Globe,
  compromissos: CalendarClock, treino: Dumbbell, 'concluir-treino': Trophy, dieta: Salad, 'sem-internet': WifiOff, atualizacao: RefreshCw,
  conta: CircleUserRound, 'meu-plano': Wallet, contrato: FileSignature, perguntas: CircleHelp,
};

const VAO = espaco(1.5);

/**
 * Página inicial da Ajuda ("Começar a usar"): o tutorial, o passeio pelo menu e os Primeiros passos lado a lado, dividindo
 * a largura toda da coluna, e, embaixo, a grade dos assuntos (células de pelo menos 240 px, quantas couberem:
 * `dominio/colunasDaAjuda`), cada um com ícone, nome e contagem, que abre o artigo.
 */
export function PaginaInicialDaAjuda({ publico, guia, artigos, comPrimeirosPassos, aoTutorial, aoConhecerOMenu, aoAbrir }: {
  publico: Publico; guia: Guia; artigos: readonly Artigo[]; comPrimeirosPassos: boolean;
  aoTutorial: () => void; aoConhecerOMenu: () => void; aoAbrir: (id: string) => void;
}) {
  const { rotulo: rotuloDoTutorial } = useTutorial();
  const comCartaoDePassos = comPrimeirosPassos && publico === 'treinador';
  const acoes = comCartaoDePassos ? 3 : 2;
  return (
    <View style={estilos.pagina}>
      {/* O mesmo alvo do topo do artigo: voltar a "Começar a usar" pelo índice leva ao topo da página. */}
      <AlvoDeRolagem chave={ALVO_DO_ARTIGO}>
        <View style={estilos.cabeca}>
          <Texto variante="bloco" nivel={2} style={estilos.tituloDaPagina}>Começar a usar</Texto>
          <Texto variante="suave" style={estilos.textoCorrido}>O tutorial e o passeio pelo menu mostram o app na ordem de uso; os assuntos abaixo explicam cada tela.</Texto>
        </View>
      </AlvoDeRolagem>
      <Grade colunas={(l) => colunasDasAcoes(l, acoes)} gap={VAO} ultimaLinha="esticar">
        <Cartao titulo="Tutorial passo a passo" nivel={3} style={estilos.esticado}>
          <Texto variante="suave">{`Passa pelas telas na ordem em que você vai usá-las (${guia.tutorial.length} passos). Dá para sair a qualquer momento.`}</Texto>
          {/* O mesmo estilo dos outros dois cartões; com progresso guardado, "Continuar (passo N de M)". */}
          <LinhaDeAcoes><Botao rotulo={rotuloDoTutorial} tipo="secundario" Icone={PlayCircle} aoTocar={aoTutorial} /></LinhaDeAcoes>
        </Cartao>
        <Cartao titulo="Conhecer o menu" nivel={3} style={estilos.esticado}>
          <Texto variante="suave">Destaca cada item do menu, como no primeiro acesso. Dá para sair a qualquer momento.</Texto>
          <LinhaDeAcoes><Botao rotulo="Conhecer o menu" tipo="secundario" Icone={MousePointerClick} aoTocar={aoConhecerOMenu} /></LinhaDeAcoes>
        </Cartao>
        {comCartaoDePassos ? <CartaoPrimeirosPassosDoTreinador /> : null}
      </Grade>
      {comPrimeirosPassos && publico === 'aluno' ? <PrimeirosPassosDoAluno guia={guia} /> : null}
      <View style={estilos.cabeca}>
        <Texto variante="bloco" nivel={2} style={estilos.tituloDaPagina}>Assuntos</Texto>
      </View>
      <Grade colunas={(l) => colunasDosAssuntos(l, VAO)} gap={VAO}>
        {artigos.map((a) => <CartaoDoAssunto key={a.id} artigo={a} aoAbrir={() => aoAbrir(a.id)} />)}
      </Grade>
    </View>
  );
}

function CartaoDoAssunto({ artigo, aoAbrir }: { artigo: Artigo; aoAbrir: () => void }) {
  const { cores } = useTema();
  const Icone = ICONE_DO_ASSUNTO[artigo.id] ?? BookOpen;
  const quantos = artigo.topicos.length;
  const contagem = `${quantos} ${quantos === 1 ? 'tópico' : 'tópicos'}`;
  return (
    <Pressable accessibilityRole="button" aria-label={`${artigo.titulo}, ${contagem}`} onPress={aoAbrir}
      style={(estado) => [estilos.assunto, { backgroundColor: sobre(estado) ? cores.superficie2 : cores.superficie, borderColor: cores.divisor }]}>
      <Icone size={22} color={cores.textoSuave} aria-hidden />
      <View style={estilos.textoDoAssunto}>
        <Texto variante="bloco">{artigo.titulo}</Texto>
        <Texto variante="suave" numerico>{contagem}</Texto>
      </View>
    </Pressable>
  );
}

function PrimeirosPassosDoAluno({ guia }: { guia: Guia }) {
  const passos = guia.primeirosPassos.filter((p) => !p.soNoPdf);
  return (
    <Cartao titulo="Primeiros passos" nivel={3}>
      {passos.map((p, i) => (
        <View key={p.titulo} style={estilos.passo}>
          <View style={estilos.textoDoPasso}>
            <Texto numerico variante="bloco">{i + 1}. {p.titulo}</Texto>
            <Texto variante="suave">{p.texto}</Texto>
          </View>
          {p.rota ? (
            <Botao rotulo="Abrir" rotuloAcessivel={`Abrir: ${p.titulo}`} tipo="secundario" aoTocar={() => router.navigate(p.rota as Href)} />
          ) : null}
        </View>
      ))}
    </Cartao>
  );
}

/**
 * Treinador: os Primeiros passos moram no Início (bloco no topo). Aqui fica o texto curto e o "Mostrar no Início de novo"
 * para quem dispensou ou terminou; a lista dos passos (o `guia.primeirosPassos`) segue no guia em PDF.
 */
function CartaoPrimeirosPassosDoTreinador() {
  const { usuario } = useSessao();
  const { estado, gravar } = usePrimeirosPassosGuardados(usuario?.id ?? null);
  const { dados, carregando } = useCarregar('ajuda:primeiros-passos', primeirosPassos);
  const [voltou, setVoltou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // No teste grátis o bloco não aparece no Início: os passos estão no cartão do teste.
  const emTeste = useDiasDoTeste(useTesteDaConsultoria()) > 0;
  const conferindo = !estado || (carregando && !dados);
  // Dispensado neste aparelho ou em outro (a API guarda por pessoa).
  const fora = !!estado && (estado.dispensado || !!dados?.dispensado);
  const noInicio = voltou || (!conferindo && !fora);
  const mostrar = () => {
    setErro(null);
    setEnviando(true);
    mostrarPrimeirosPassosDeNovo().then(() => {
      gravar(mostrarDeNovo);
      setVoltou(true);
    }, (e: unknown) => setErro(textoDoErro(e))).finally(() => setEnviando(false));
  };
  if (emTeste) {
    return (
      <Cartao titulo="Primeiros passos" nivel={3} style={estilos.esticado}>
        <Texto variante="suave">No teste grátis, os primeiros passos estão no cartão Teste grátis, no Início. O bloco completo volta depois de assinar.</Texto>
        <LinhaDeAcoes><Botao rotulo="Abrir o Início" tipo="secundario" aoTocar={() => router.navigate('/treinador')} /></LinhaDeAcoes>
      </Cartao>
    );
  }
  return (
    <Cartao titulo="Primeiros passos" nivel={3} style={estilos.esticado}>
      <Texto variante="suave">
        Ficam no topo do Início enquanto você monta a consultoria: a marca, os alunos, o primeiro plano, o acompanhamento e o acesso do aluno. Ao lado, o que dá para aproveitar depois, como receber pelo app, contratos e agenda. Se dispensou ou terminou, traga de volta por aqui.
      </Texto>
      {voltou ? <Alerta tom="sucesso" texto={AVISO_DE_VOLTA} /> : null}
      {erro ? <MensagemErro texto={erro} /> : null}
      <LinhaDeAcoes>
        <Botao rotulo="Mostrar no Início de novo" tipo="secundario" Icone={RotateCcw} carregando={enviando} desabilitado={conferindo || noInicio}
          motivo={conferindo ? 'Conferindo se eles estão no Início.' : voltou ? undefined : 'Eles já estão no Início.'} aoTocar={mostrar} />
        {noInicio ? <Botao rotulo="Abrir o Início" tipo="fantasma" aoTocar={() => router.navigate('/treinador')} /> : null}
      </LinhaDeAcoes>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  pagina: { gap: espaco(3) },
  cabeca: { gap: espaco(0.5) },
  tituloDaPagina: { fontSize: 20, lineHeight: 26 },
  textoCorrido: { maxWidth: LARGURA_TEXTO_CORRIDO },
  // Os cartões de uma linha da grade na altura do mais alto (sem faixa vazia, 09/12): o texto mais comprido não deixa os
  // vizinhos mais baixos.
  esticado: { flexGrow: 1 },
  assunto: { flexGrow: 1, minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), padding: espaco(2), borderRadius: RAIO, borderWidth: 1 },
  textoDoAssunto: { flex: 1, minWidth: 0, gap: 2 },
  passo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), flexWrap: 'wrap' },
  textoDoPasso: { flex: 1, minWidth: 220, gap: espaco(0.5) },
});
