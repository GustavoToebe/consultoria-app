import { Link, router, usePathname } from 'expo-router';
import { ArrowLeft, CalendarPlus, Ellipsis, ExternalLink, FileText, ListPlus, LogIn, Pencil, WifiOff, type LucideIcon } from 'lucide-react-native';
import { useContext, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeEmBrasilia } from '../aluno/useDiaDeHoje';
import type { AlunoDetalhe } from '../api/tipos';
import { abrirEmNovaJanela } from '../desktop/gerenciadorDeJanelas';
import { artigoDaTela } from '../dominio/ajudaDaTela';
import { chipsDoCabecalho, seloDaSituacao, type ChipDoCabecalho, type IconeDoChip } from '../dominio/cabecalhoDaFicha';
import { deixarParaONavegador, type CliqueDoNavegador } from '../dominio/cliqueDeLink';
import { ehDesktop } from '../plataforma/ambiente';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { AjudaDoCabecalho } from '../ui/AjudaDoCabecalho';
import { Botao } from '../ui/Botao';
import { ContextoDoTopo } from '../ui/Cabecalho';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { IconeBotao } from '../ui/IconeBotao';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { BotaoDoWhatsApp } from './BotaoDoWhatsApp';

/** Abaixo desta largura do próprio cabeçalho, o selo e o ⋯ descem para baixo do nome. */
const LARGURA_EM_LINHA = 600;
/** O ícone da seta (20 px) fica centrado no alvo de 44: a margem põe o desenho na borda esquerda de tudo (D5). */
const RECUO_DA_SETA = -(ALVO_TOQUE - 20) / 2;
/** O ⓘ "Sobre esta tela" ao lado do nome (`ui/AjudaDoCabecalho`; o "Saiba mais" vem de `dominio/ajudaDaTela`). */
const DESCRICAO = 'Tudo de um aluno num lugar: dados e acesso ao app, planos por pasta, registros, atualizações e evolução. Os dados sensíveis só aparecem com a permissão.';

interface Props {
  /** Nulo enquanto carrega ou com erro: fica só o título "Aluno" (o h1 da tela). */
  aluno: AlunoDetalhe | null;
  /** O círculo da foto (`FotoDePerfilEditavel`). */
  foto?: ReactNode;
  /** Seta e voltar do aparelho: na edição dos dados sai dela; senão volta à lista (quem chama decide). */
  aoVoltar: () => void;
  /** Abre o ⋯; sem isto o botão não aparece. */
  aoAbrirMenu?: () => void;
  /** "Marcar compromisso" já com este aluno; sem isto (sem permissão, aluno inativo) o botão não aparece. */
  aoMarcarCompromisso?: () => void;
  /** "Criar tarefa" já com este aluno: só no app de computador. */
  aoCriarTarefa?: () => void;
  /** As abas da ficha, 20 px abaixo da linha do nome, na mesma borda esquerda. */
  abas?: ReactNode;
  /** "Aluno anterior" e "Próximo aluno" (`SetasDeAluno`), na linha da trilha; recebe se cabe o "3 de 34". */
  setas?: (comTexto: boolean) => ReactNode;
  /** O toque no chip do plano publicado: abre a aba Planos (sem isto, o chip não é clicável). */
  aoAbrirPlanos?: () => void;
}

/**
 * Cabeçalho da ficha do aluno (18/11, `docs/planos/ficha-do-aluno-cabecalho.md`), próprio da ficha (o `ui/Cabecalho` das
 * outras telas não muda). Linha 1: a seta sem moldura, a trilha "Alunos › nome" e, na ficha aberta pela lista, as setas de aluno. Linha 2, 16 px abaixo: foto de 56 px, o
 * nome (o único h1) e os chips das datas (`chipsDoCabecalho`, 14/12: tempo relativo, data completa na dica); à direita o selo, o WhatsApp (só com
 * telefone válido), o "Marcar compromisso" (só o ícone quando desce) e o ⋯, que
 * descem para baixo do nome quando o cabeçalho tem menos de 600 px. Linha 3, 20 px abaixo: as abas. Foto, nome, abas e
 * cartões partem da mesma borda esquerda.
 */
export function CabecalhoDaFicha({ aluno, foto, aoVoltar, aoAbrirMenu, aoMarcarCompromisso, aoCriarTarefa, abas, setas, aoAbrirPlanos }: Props) {
  const hoje = useHojeEmBrasilia();
  const { offline, pode } = useSessao();
  const { cores } = useTema();
  const { confirmar, pendente } = useSaidaGuardada();
  const caminho = usePathname();
  const fixo = useContext(ContextoDoTopo);
  // Com o balão aberto, cada caixa entre o ⓘ e a raiz sobe por cima da irmã que vem depois (na web toda `View` é um contexto de
  // empilhamento: o balão não passa sozinho da caixa onde mora): a linha do nome, a identidade (datas, selo e ⋯) e a linha 2 (abas).
  const [balaoAberto, setBalaoAberto] = useState(false);
  const { width } = useWindowDimensions();
  // A largura do próprio cabeçalho (o menu lateral come parte da janela); antes da primeira medida, a da janela.
  const [largura, setLargura] = useState<number | null>(null);
  const emLinha = (largura ?? width) >= LARGURA_EM_LINHA;
  const nome = aluno?.nome ?? 'Aluno';
  const chips = aluno ? chipsDoCabecalho(aluno, hoje, pode('TREINO_LER') || pode('DIETA_LER')) : [];
  const situacao = aluno ? seloDaSituacao(aluno) : null;
  const podeNovaJanela = ehDesktop() && !!aluno;
  const lateral = situacao || aoAbrirMenu || podeNovaJanela || aoMarcarCompromisso || aoCriarTarefa ? (
    <View style={[estilos.lateral, !emLinha && estilos.lateralEmbaixo]}>
      {/* Na caixa, o `alignSelf` do selo não o tira do centro da linha do ⋯. */}
      {situacao ? <View><Selo texto={situacao.texto} tipo={situacao.tipo} ponto={situacao.ponto} /></View> : null}
      {aluno ? <BotaoDoWhatsApp telefone={aluno.telefone} alunoId={aluno.id} rotulo={`Conversar com ${nome} no WhatsApp`} dica="Abrir WhatsApp" /> : null}
      {aoMarcarCompromisso ? (
        emLinha ? <Botao rotulo="Marcar compromisso" tipo="secundario" Icone={CalendarPlus} aoTocar={aoMarcarCompromisso} />
          : <IconeBotao Icone={CalendarPlus} moldura rotulo="Marcar compromisso" aoTocar={aoMarcarCompromisso} />
      ) : null}
      {aoCriarTarefa ? <IconeBotao Icone={ListPlus} moldura rotulo="Criar tarefa" dica="Criar tarefa" aoTocar={aoCriarTarefa} /> : null}
      {podeNovaJanela ? (
        <IconeBotao
          Icone={ExternalLink}
          moldura
          rotulo="Abrir ficha em nova janela"
          aoTocar={() => void abrirEmNovaJanela({ rota: `/treinador/alunos/${aluno.id}`, titulo: 'ficha', tipo: 'auxiliar', recursoId: aluno.id })}
        />
      ) : null}
      {aoAbrirMenu ? <IconeBotao Icone={Ellipsis} moldura rotulo="Mais ações do aluno" aoTocar={aoAbrirMenu} /> : null}
    </View>
  ) : null;

  return (
    <View style={estilos.cabecalho} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      <View style={estilos.linha1}>
        <View style={estilos.seta}>
          <IconeBotao Icone={ArrowLeft} rotulo="Voltar para Alunos" aoTocar={aoVoltar} />
        </View>
        {/* A trilha é navegação (`<nav aria-label="Trilha">` na web), nunca título: o h1 é o nome, na linha de baixo. */}
        <View style={estilos.trilha} role="navigation" aria-label="Trilha">
          <Link href="/treinador/alunos" accessibilityRole="link" style={estilos.alvoDoPasso}
            onPress={(e) => {
              // Com alteração pendente a trilha pergunta antes; sem, o link segue. Ctrl/Cmd+clique abre outra guia.
              if (!pendente() || deixarParaONavegador(e as unknown as CliqueDoNavegador)) return;
              e.preventDefault();
              confirmar(() => router.navigate('/treinador/alunos'));
            }}>
            <Texto variante="suave" style={estilos.link}>Alunos</Texto>
          </Link>
          <Texto variante="suave" accessible={false}>›</Texto>
          <Texto variante="suave" numberOfLines={1} style={[estilos.atual, { color: cores.texto }]}>{nome}</Texto>
        </View>
        {setas?.(emLinha)}
        {offline ? <View style={setas ? null : estilos.semConexao}><Selo texto="Sem conexão" tipo="neutro" Icone={WifiOff} /></View> : null}
        {/* O sino no canto de cima à direita, como no `ui/Cabecalho` das outras telas do treinador (N4, 21/12). */}
        {fixo ? <View style={offline || setas ? null : estilos.semConexao}>{fixo}</View> : null}
      </View>
      <View style={[estilos.linha2, emLinha ? estilos.centrada : estilos.noTopo, balaoAberto && estilos.porCima]}>
        {foto}
        <View style={[estilos.identidade, balaoAberto && estilos.porCima]}>
          <View style={[estilos.linhaDoNome, balaoAberto && estilos.porCima]}>
            <Texto variante="titulo" nivel={1} style={estilos.nome}>{nome}</Texto>
            <AjudaDoCabecalho texto={DESCRICAO} artigo={artigoDaTela(caminho)} aoMudar={setBalaoAberto} />
          </View>
          {chips.length ? (
            // Chips lado a lado (14/12, texto C), em ordem de importância; cada um quebra inteiro para a linha seguinte.
            <View style={[estilos.chips, balaoAberto && estilos.porCima]} testID="chips-do-cabecalho">
              {chips.map((c) => (
                <ChipDeData key={c.id} chip={c} aoTocar={c.abre === 'planos' ? aoAbrirPlanos : undefined} aoMudarDica={setBalaoAberto} />
              ))}
            </View>
          ) : null}
          {emLinha ? null : lateral}
        </View>
        {emLinha ? lateral : null}
      </View>
      {abas ? <View style={estilos.abas}>{abas}</View> : null}
    </View>
  );
}

const ICONES: Record<IconeDoChip, LucideIcon> = { entrada: LogIn, documento: FileText, lapis: Pencil };

/**
 * Um chip de data: o `Selo` com ícone (neutro em pílula, âmbar no "Nunca entrou no app") e a
 * data completa numa dica que abre com o mouse em cima ou com o foco do teclado (fecha ao sair; o leitor de tela ouve a data
 * no nome). Só o do plano é botão (abre a aba Planos).
 */
function ChipDeData({ chip, aoTocar, aoMudarDica }: { chip: ChipDoCabecalho; aoTocar?: () => void; aoMudarDica: (aberta: boolean) => void }) {
  const { cores } = useTema();
  const [aberta, setAberta] = useState(false);
  const mostrar = (v: boolean) => {
    if (!chip.dica) return;
    setAberta(v);
    aoMudarDica(v);
  };
  const rotulo = chip.dica ? `${chip.texto}. ${chip.dica}` : chip.texto;
  const selo = <Selo texto={chip.texto} Icone={ICONES[chip.icone]} tipo={chip.tom === 'atencao' ? 'atencao' : 'neutro'} pilula={chip.tom === 'neutro'} />;
  return (
    <View style={[estilos.chip, aberta && estilos.porCima]}>
      <Pressable
        accessibilityRole={aoTocar ? 'button' : 'text'}
        accessibilityLabel={aoTocar ? `${rotulo}. Abrir a aba Planos` : rotulo}
        focusable={!!aoTocar || !!chip.dica}
        onPress={aoTocar}
        disabled={!aoTocar && !chip.dica}
        onHoverIn={() => mostrar(true)}
        onHoverOut={() => mostrar(false)}
        onFocus={() => mostrar(true)}
        onBlur={() => mostrar(false)}
        style={[estilos.alvoDoChip, Platform.OS === 'web' && !aoTocar ? ({ cursor: 'default' } as object) : null]}>
        {selo}
      </Pressable>
      {aberta && chip.dica ? (
        <View role="tooltip" pointerEvents="none" style={[estilos.dicaDoChip, { backgroundColor: cores.texto }]}>
          <Texto variante="pequeno" numberOfLines={1} style={{ color: cores.fundo }}>{chip.dica}</Texto>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  cabecalho: { gap: espaco(2) },
  porCima: { zIndex: 11 },
  linhaDoNome: { flexDirection: 'row', alignItems: 'flex-start' },
  nome: { flexShrink: 1 },
  linha1: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  seta: { marginLeft: RECUO_DA_SETA },
  trilha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), flexShrink: 1, minWidth: 0 },
  // O link é texto na web (`<a>`): o alvo de 44 px vem do preenchimento, não do `justifyContent`.
  alvoDoPasso: { paddingVertical: (ALVO_TOQUE - 20) / 2 },
  link: { textDecorationLine: 'underline' },
  atual: { fontFamily: fontes.semi, flexShrink: 1 },
  semConexao: { marginLeft: 'auto' },
  linha2: { flexDirection: 'row', gap: espaco(2) },
  centrada: { alignItems: 'center' },
  noTopo: { alignItems: 'flex-start' },
  identidade: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  chip: { position: 'relative', maxWidth: '100%' },
  alvoDoChip: { borderRadius: RAIO_CONTROLE },
  dicaDoChip: { position: 'absolute', top: '100%', left: 0, marginTop: espaco(0.5), paddingHorizontal: espaco(1), paddingVertical: espaco(0.5), borderRadius: RAIO_CONTROLE, zIndex: 20 },
  lateral: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  lateralEmbaixo: { marginTop: espaco(0.5), flexWrap: 'wrap' },
  // 16 da linha de cima mais 4: as abas ficam a 20 px do nome.
  abas: { marginTop: espaco(0.5) },
});
