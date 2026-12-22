import { ArrowLeft, ArrowRight, CalendarCheck, CalendarDays, CircleAlert, Copy, Ellipsis, Pencil, Trash2, TriangleAlert } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import type { VariacaoDaDieta } from '../../api/tipos';
import { totalDoDia } from '../../dominio/dieta';
import { inteiroComMilhar } from '../../dominio/formatos';
import { nomeDaVariacao, ROTULO_MAXIMO, textoDosDiasCurtos } from '../../dominio/variacoesDaDieta';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { Campo } from '../../ui/Campo';
import { ChipArrastavel } from '../../ui/ChipArrastavel';
import { useFundoDaArea } from '../../ui/fundoDaArea';
import { IconeBotao } from '../../ui/IconeBotao';
import { AbasDasOpcoes, NovaAba } from '../../ui/MarcadorDeOpcao';
import { RECUO_DA_ALCA } from '../../ui/medidasDaAlca';
import { Texto } from '../../ui/Texto';
import { acaoMoverPara } from '../acoesDeMover';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { useCorDaVariacao } from './corDaVariacao';

/** O que o ⋯ de cada variação faz (quem monta confirma, avisa e oferece o Desfazer). */
export interface AcoesDaVariacao {
  renomear: (uid: string, nome: string) => void;
  escolherDias: (uid: string) => void;
  duplicar: (uid: string) => void;
  usarEmTodosOsDias: (uid: string) => void;
  excluir: (uid: string) => void;
  mover: (de: number, para: number) => void;
}

interface Props {
  variacoes: VariacaoDaDieta[];
  aberta: string;
  comProblema: ReadonlySet<string>;
  aoAbrir: (uid: string) => void;
  /** Sem elas (o editor em leitura), as abas só trocam a variação. */
  acoes?: AcoesDaVariacao;
  aoCriar?: () => void;
  /** Por que não dá para criar nem duplicar (no limite); `null` = liberado. */
  limite?: string | null;
}

/** Abaixo desta largura (celular), os dias e as kcal descem para baixo do nome e o "+ Nova variação" encurta. */
const FAIXA_ESTREITA = 560;
/** O foco volta a quem abriu o menu quando ele fecha; o que o menu abre só pega o foco depois disso. */
const DEPOIS_DO_MENU = 60;

/**
 * As variações em abas (22/12: o único lugar em que uma variação muda), no desenho das opções da refeição (`ui/AbasDasOpcoes`):
 * a alça ⠿, o número na cor da variação, o nome, os dias, as kcal do dia dela e o ⋯, em todas. Dois cliques no nome renomeiam no
 * lugar (Enter ou sair do campo grava, Esc desiste, vazio mantém o nome). Com uma variação só não há o que arrastar.
 */
export function AbasDeVariacao({ variacoes, aberta, comProblema, aoAbrir, acoes, aoCriar, limite = null }: Props) {
  const { cores } = useTema();
  // Fora de cartão: o esmaecido e o campo de renomear pintam com o fundo da página.
  const fundo = useFundoDaArea();
  const corDa = useCorDaVariacao();
  const reordena = !!acoes && variacoes.length > 1;
  const arraste = useArrasteDaLista({ total: reordena ? variacoes.length : 0, eixo: 'horizontal', folga: 0, aoSoltar: (de, para) => acoes?.mover(de, para) });
  const [menu, setMenu] = useState<string | null>(null);
  const [renomeando, setRenomeando] = useState<string | null>(null);
  const [largura, setLargura] = useState(0);
  const abas = useRef(new Map<string, View>());
  const estreita = largura > 0 && largura < FAIXA_ESTREITA;
  const indice = variacoes.findIndex((v) => v.uid === menu);
  const doMenu = variacoes[indice];

  // Dois cliques na aba (web): o react-native-web não repassa `onDoubleClick`. No celular, o ⋯ › Renomear.
  const raiz = useRef<View>(null);
  const editavel = !!acoes;
  useEffect(() => {
    const no = raiz.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || !editavel || !no?.addEventListener) return;
    const aoClicarDuas = (e: MouseEvent) => {
      const alvo = (e.target as HTMLElement).closest('[role="tab"]');
      const uid = [...abas.current].find(([, aba]) => (aba as unknown as HTMLElement) === alvo)?.[0];
      if (uid) setRenomeando(uid);
    };
    no.addEventListener('dblclick', aoClicarDuas);
    return () => no.removeEventListener('dblclick', aoClicarDuas);
  }, [editavel]);

  const concluirNome = (uid: string, nome: string | null, voltarAAba: boolean) => {
    setRenomeando(null);
    const atual = variacoes.find((v) => v.uid === uid);
    if (nome?.trim() && nome.trim() !== atual?.rotulo) acoes?.renomear(uid, nome.trim());
    if (voltarAAba && Platform.OS === 'web') requestAnimationFrame(() => (abas.current.get(uid) as unknown as HTMLElement | undefined)?.focus());
  };
  const sendoRenomeada = variacoes.find((v) => v.uid === renomeando);

  return (
    <View ref={raiz} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      <AbasDasOpcoes fundo={fundo} rotulo="Variações da dieta" aberta={aberta} aoAbrir={aoAbrir}
        registrar={(uid, aba) => { if (aba) abas.current.set(uid, aba); else abas.current.delete(uid); }}
        depois={aoCriar ? <NovaAba rotulo={estreita ? 'Nova' : 'Nova variação'} rotuloAcessivel="Nova variação" aoTocar={aoCriar} desabilitado={limite !== null} motivo={limite ?? undefined} /> : undefined}
        // Durante o arraste a aba pode sair do lugar: o ⋯, que fica por cima dela, some (o espaço dele continua).
        acaoDeCada={acoes ? (uid) => {
          const v = variacoes.find((x) => x.uid === uid);
          return v && arraste.de === null ? <IconeBotao compacto Icone={Ellipsis} rotulo={`Mais ações da variação ${nomeDaVariacao(v)}`} aoTocar={() => setMenu(uid)} /> : null;
        } : undefined}
        noLugarDa={sendoRenomeada ? {
          valor: sendoRenomeada.uid,
          conteudo: <NomeNoLugar key={sendoRenomeada.uid} nome={sendoRenomeada.rotulo} comAlca={reordena} aoConcluir={(nome, voltar) => concluirNome(sendoRenomeada.uid, nome, voltar)} />,
        } : undefined}
        envolver={arraste.ativo ? (aba, valor, i) => <ChipArrastavel arraste={arraste} indice={i} aberta={valor === aberta}>{aba}</ChipArrastavel> : undefined}
        apoio={limite && aoCriar ? <Texto variante="pequeno">{limite}</Texto> : undefined}
        abas={variacoes.map((v, i) => {
          const erro = comProblema.has(v.uid);
          const semDias = v.dias.length === 0;
          const kcal = totalDoDia(v.refeicoes).kcal;
          const dias = semDias ? 'Sem dias' : textoDosDiasCurtos(v.dias);
          const partes = [dias, kcal === null ? null : `${inteiroComMilhar(Math.round(kcal))} kcal`].filter(Boolean);
          const detalhe = (
            <View style={estilos.detalhe}>
              {semDias ? <TriangleAlert size={14} color={cores.atencao} strokeWidth={2.5} aria-hidden /> : null}
              <Texto variante="suave" numerico={false} numberOfLines={1} cor={semDias ? cores.atencao : undefined}>{`${estreita || semDias ? '' : '· '}${partes.join(' · ')}`}</Texto>
            </View>
          );
          return {
            valor: v.uid,
            letra: String(i + 1),
            cor: corDa(i),
            titulo: nomeDaVariacao(v),
            rotuloAcessivel: `${nomeDaVariacao(v)}, ${partes.join(', ')}${erro ? ', precisa corrigir' : ''}`,
            antes: erro ? <CircleAlert size={16} color={cores.perigo} strokeWidth={2.5} /> : undefined,
            ...(estreita ? { abaixo: detalhe } : { detalhe }),
          };
        })} />
      {doMenu && acoes ? (
        <FolhaDeAcoes titulo={nomeDaVariacao(doMenu)} aoFechar={() => setMenu(null)} acoes={[
          { rotulo: 'Renomear', detalhe: 'O aluno vê este nome.', Icone: Pencil, aoTocar: () => { aoAbrir(doMenu.uid); setTimeout(() => setRenomeando(doMenu.uid), DEPOIS_DO_MENU); } },
          { rotulo: 'Escolher dias', detalhe: 'Toque num dia para passá-lo para esta variação.', Icone: CalendarDays, aoTocar: () => setTimeout(() => acoes.escolherDias(doMenu.uid), DEPOIS_DO_MENU) },
          { rotulo: 'Duplicar', detalhe: limite ?? 'A cópia nasce sem dias.', Icone: Copy, desabilitado: limite !== null, aoTocar: () => acoes.duplicar(doMenu.uid) },
          reordena && { rotulo: 'Mover para a esquerda', detalhe: indice === 0 ? 'Já é a primeira.' : `Passa para a posição ${indice}.`,
            Icone: ArrowLeft, desabilitado: indice === 0, aoTocar: () => acoes.mover(indice, indice - 1) },
          reordena && { rotulo: 'Mover para a direita', detalhe: indice === variacoes.length - 1 ? 'Já é a última.' : `Passa para a posição ${indice + 2}.`,
            Icone: ArrowRight, desabilitado: indice === variacoes.length - 1, aoTocar: () => acoes.mover(indice, indice + 1) },
          reordena && acaoMoverPara({ posicao: indice, total: variacoes.length, aoMoverPara: (para) => arraste.moverPara(indice, para), nomes: variacoes.map(nomeDaVariacao) }),
          { rotulo: 'Usar em todos os dias', detalhe: 'A dieta volta a ser uma só, com as refeições desta.', Icone: CalendarCheck, aoTocar: () => acoes.usarEmTodosOsDias(doMenu.uid) },
          { rotulo: 'Excluir', detalhe: variacoes.length > 1 ? undefined : 'É a única. Use em todos os dias para tirar as variações.', Icone: Trash2, perigo: true, desabilitado: variacoes.length < 2, aoTocar: () => acoes.excluir(doMenu.uid) },
        ]} />
      ) : null}
    </View>
  );
}

/** O campo que toma o lugar da aba ao renomear. `aoConcluir(null)` = desistiu; `voltar` = o foco volta à aba (Enter e Esc). */
function NomeNoLugar({ nome, comAlca, aoConcluir }: { nome: string; comAlca: boolean; aoConcluir: (nome: string | null, voltar: boolean) => void }) {
  const [texto, setTexto] = useState(nome);
  // Enter e Esc também tiram o foco do campo: só a primeira saída vale.
  const saiu = useRef(false);
  const sair = (valor: string | null, voltar: boolean) => {
    if (saiu.current) return;
    saiu.current = true;
    aoConcluir(valor, voltar);
  };
  return (
    <View style={{ paddingLeft: comAlca ? RECUO_DA_ALCA : 0 }}>
      <Campo rotulo="Nome da variação" rotuloOculto valor={texto} aoMudar={setTexto} maxLength={ROTULO_MAXIMO} autoFocus selectTextOnFocus returnKeyType="done"
        onSubmitEditing={() => sair(texto, true)} onBlur={() => sair(texto, false)}
        onKeyPress={(e) => { if (e.nativeEvent.key === 'Escape') { e.stopPropagation?.(); sair(null, true); } }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  detalhe: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
});
