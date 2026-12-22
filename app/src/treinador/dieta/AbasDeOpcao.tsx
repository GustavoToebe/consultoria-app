import { CircleAlert } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { View } from 'react-native';

import type { OpcaoRefeicao } from '../../api/tipos';
import { CONTA_NO_TOTAL, kcalDaAba, letraDoMarcador, MAXIMO_DE_OPCOES, MOTIVO_NO_LIMITE_DE_OPCOES, nomeDaAba, tituloDaOpcao } from '../../dominio/opcoesDaRefeicao';
import { useTema } from '../../tema/TemaProvider';
import { useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { ChipArrastavel } from '../../ui/ChipArrastavel';
import { AbasDasOpcoes, NovaAba } from '../../ui/MarcadorDeOpcao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

interface Props {
  /** Nome da lista de abas para o leitor de tela ("Opções de 12:00 · Almoço"). */
  rotulo: string;
  /** Título da refeição, para o nome acessível do "+ Nova opção" ("Adicionar opção em 12:00 · Almoço"). */
  refeicao: string;
  opcoes: OpcaoRefeicao[];
  aberta: string;
  comProblema: ReadonlySet<string>;
  aoAbrir: (uid: string) => void;
  aoAdicionar: () => void;
  /** O ⋯ da aba aberta (com duas opções ou mais: a única opção não se exclui). */
  menuDaAberta?: ReactNode;
  /** Logo abaixo das abas, antes da opção aberta (a frase de apoio e o "Desfazer"). */
  apoio?: ReactNode;
  /** Guarda a aba de cada opção, para quem precisa pôr o foco nela (depois de criar ou excluir). */
  registrar: (uid: string, aba: View | null) => void;
  /** A opção aberta (`tabpanel`). */
  children: ReactNode;
  /** Arrastar a aba pela alça (26/11): a mesma ordem da comparação, num estado só (o da refeição). */
  reordenar?: ReordenarOpcoes;
}

/** O que as duas listas das opções (as abas e a comparação) recebem para reordenar: a mesma função, com o aviso dela. */
export interface ReordenarOpcoes {
  aoSoltar: (de: number, para: number) => (() => void) | void;
  mensagem: (de: number, para: number) => string;
}

/**
 * Opções da refeição em abas no editor (19/11; círculo com a letra desde 25/11; abas sempre, também com uma opção, desde
 * 25/11 à noite): a faixa é a `ui/AbasDasOpcoes`, a mesma da dieta do aluno. Aqui entram o que é do editor: "Opção A" com
 * "98 kcal" ou "vazia" em texto secundário (nunca "0 kcal"), o selo "Conta no total do dia" na primeira (só com duas ou
 * mais: com uma só não há o que escolher), o ícone da aba com erro da validação, o ⋯ da aberta e, no fim da fileira, o
 * "+ Nova opção" tracejado. Com `reordenar`, cada aba tem a alça ⠿ (22/12, fora do gatilho) e o destino é
 * só pelo x do ponteiro; a ordem é a mesma da comparação.
 */
export function AbasDeOpcao({ rotulo, refeicao, opcoes, aberta, comProblema, aoAbrir, aoAdicionar, menuDaAberta, apoio, registrar, children, reordenar }: Props) {
  const { cores } = useTema();
  // Uma fileira só: vale o x do ponteiro. Com uma opção a alça some (nada a reordenar).
  const arraste = useArrasteDaLista({ total: reordenar ? opcoes.length : 0, eixo: 'horizontal', folga: 0, aoSoltar: (de, para) => reordenar?.aoSoltar(de, para), mensagem: reordenar?.mensagem });
  const varias = opcoes.length > 1;
  const noLimite = opcoes.length >= MAXIMO_DE_OPCOES;
  // Faixa estreita (celular, ~320 px): "+ Nova", para a aba aberta caber inteira com o ⋯ ao lado (medido em 25/11: com
  // "+ Nova opção" a aba A passava da faixa e o ⋯ ficava cortado).
  const [largura, setLargura] = useState(0);
  const curto = largura > 0 && largura < FAIXA_ESTREITA;
  // Com a alça em cada aba (22/12), três não cabiam ao lado do "+ Nova opção" em 1280.
  const novaCurta = curto || (largura > 0 && opcoes.length > 2 && largura < FAIXA_DE_TRES);
  return (
    <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
    <AbasDasOpcoes rotulo={rotulo} aberta={aberta} aoAbrir={aoAbrir} registrar={registrar}
      // Durante o arraste a aberta pode sair do lugar: o ⋯, que fica por cima dela, some (o espaço dele continua).
      acaoDaAberta={menuDaAberta && arraste.de !== null ? <View /> : menuDaAberta}
      // A alça em todas as abas e larguras (22/12, no lugar de só na aberta): na faixa estreita a fileira rola de lado.
      envolver={arraste.ativo ? (aba, valor, i) => <ChipArrastavel arraste={arraste} indice={i} aberta={valor === aberta}>{aba}</ChipArrastavel> : undefined}
      depois={<NovaAba rotulo={novaCurta ? 'Nova' : 'Nova opção'} rotuloAcessivel={`Adicionar opção em ${refeicao}`} aoTocar={aoAdicionar}
        desabilitado={noLimite} dica={noLimite ? MOTIVO_NO_LIMITE_DE_OPCOES : undefined} />}
      apoio={noLimite || apoio ? <>
        {noLimite ? <Texto variante="pequeno">{MOTIVO_NO_LIMITE_DE_OPCOES}</Texto> : null}
        {apoio}
      </> : undefined}
      abas={opcoes.map((o, i) => {
        const problema = comProblema.has(o.uid);
        const vazia = o.itens.length === 0;
        return {
          valor: o.uid,
          letra: letraDoMarcador(o.rotulo),
          titulo: tituloDaOpcao(o),
          rotuloAcessivel: nomeDaAba(o, varias && i === 0, problema),
          antes: problema ? <CircleAlert size={16} color={cores.perigo} strokeWidth={2.5} /> : undefined,
          // Na faixa estreita a alça tomou o lugar das kcal, que estão na comparação logo acima (e no nome acessível).
          detalhe: curto && varias && !vazia ? undefined : <Texto variante="suave" numerico={!vazia}>{kcalDaAba(o)}</Texto>,
          // O selo da primeira vai na linha de baixo: na mesma linha, a aba aberta passava da faixa em 390 e empurrava a
          // terceira para fora em 1280.
          abaixo: varias && i === 0 ? <Selo texto={CONTA_NO_TOTAL} /> : undefined,
        };
      })}>
      {children}
    </AbasDasOpcoes>
    </View>
  );
}

/** Abaixo desta largura de faixa, o "+ Nova opção" vira "+ Nova". */
const FAIXA_ESTREITA = 480;
/** O mesmo, com três opções ou mais. */
const FAIXA_DE_TRES = 720;
