import { CircleAlert, Ellipsis, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { MAXIMO_DE_SEMANAS, rotuloDaSemana } from '../../dominio/semanasDoTreino';
import { useTema } from '../../tema/TemaProvider';
import { IconeBotao } from '../../ui/IconeBotao';
import { AbasDasOpcoes, NovaAba } from '../../ui/MarcadorDeOpcao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { FolhaDeAcoes } from '../FolhaDeAcoes';

interface Props {
  /** Quantas semanas o plano tem (1 = sessões na raiz). */
  quantas: number;
  /** A semana aberta (0 = Semana 1). */
  aberta: number;
  /** Séries de cada semana (a conta do Resumo da semana), na ordem. */
  series: readonly number[];
  /** Semanas com problema da validação (índices). */
  comErro?: ReadonlySet<number>;
  aoAbrir: (semana: number) => void;
  /** Leitura (visualização): sem o "+ Nova semana" e sem o "…" (e sem a faixa com uma semana só). Sem `aoAdicionar`/`aoRemover`, o mesmo. */
  leitura?: boolean;
  aoAdicionar?: () => void;
  aoRemover?: (semana: number) => void;
  /** Cor atrás da faixa, para o esmaecido casar (padrão, o fundo da página). */
  fundo?: string;
}

/** "19 séries", "1 série"; sem nenhuma, "vazia" (como a opção da dieta: nunca "0"). */
export function textoDasSeries(n: number): string {
  return n === 0 ? 'vazia' : `${n} ${n === 1 ? 'série' : 'séries'}`;
}

/**
 * Semanas do treino (14/12, `docs/planos/abas-de-semana-14-12.md`): a faixa das opções da refeição (`ui/AbasDasOpcoes`),
 * sempre visível, também com uma semana: círculo com o número, "Semana N" e as séries dela; logo depois, o "+ Nova semana"
 * tracejado (começa como cópia da semana aberta; no limite, desabilitado com o motivo). Com duas ou mais, o "…" da aba
 * aberta traz "Remover semana N", confirmado num painel (sai só do rascunho e dá para desfazer). Na leitura, só as abas (com 2 semanas ou mais).
 * Fica no fundo da página (não num cartão): o esmaecido das pontas pinta com o `fundo`.
 */
export function AbasDeSemanaDoTreino({ quantas, aberta, series, comErro, aoAbrir, leitura = false, aoAdicionar, aoRemover, fundo }: Props) {
  const { cores } = useTema();
  const [menu, setMenu] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const noLimite = quantas >= MAXIMO_DE_SEMANAS;
  const motivo = `Máximo de ${MAXIMO_DE_SEMANAS} semanas`;
  const semana = rotuloDaSemana(aberta);
  const comMenu = !leitura && quantas > 1 && !!aoRemover;
  // Na leitura, com uma semana só não há o que trocar: sem a faixa (como antes da faixa nova).
  if (leitura && quantas <= 1) return null;
  return (
    <View>
      <AbasDasOpcoes rotulo="Semanas do treino" aberta={String(aberta)} aoAbrir={(v) => aoAbrir(Number(v))} fundo={fundo ?? cores.fundo}
        acaoDaAberta={comMenu ? <IconeBotao compacto Icone={Ellipsis} rotulo={`Mais ações da ${semana}`} aoTocar={() => setMenu(true)} /> : undefined}
        depois={leitura || !aoAdicionar ? undefined : (
          <NovaAba rotulo="Nova semana" rotuloAcessivel="Nova semana" aoTocar={aoAdicionar} desabilitado={noLimite}
            dica={noLimite ? undefined : `Começa como cópia da ${semana}`} motivo={noLimite ? motivo : undefined} />
        )}
        apoio={!leitura && noLimite ? <Texto variante="pequeno">{motivo}.</Texto> : undefined}
        abas={Array.from({ length: quantas }, (_, i) => {
          const problema = comErro?.has(i) ?? false;
          const detalhe = textoDasSeries(series[i] ?? 0);
          return {
            valor: String(i),
            letra: String(i + 1),
            titulo: rotuloDaSemana(i),
            rotuloAcessivel: `${rotuloDaSemana(i)}, ${detalhe}${problema ? ', com problema' : ''}`,
            antes: problema ? <CircleAlert size={16} color={cores.perigo} strokeWidth={2.5} /> : undefined,
            detalhe: <Texto variante="suave" numerico={detalhe !== 'vazia'}>{detalhe}</Texto>,
          };
        })} />
      {menu ? (
        <FolhaDeAcoes titulo={semana} aoFechar={() => setMenu(false)} acoes={[
          { rotulo: `Remover ${semana.toLowerCase()}`, detalhe: 'Dá para desfazer logo depois.', Icone: Trash2, perigo: true,
            aoTocar: () => { setMenu(false); setRemovendo(true); } },
        ]} />
      ) : null}
      <PainelConfirmacao visivel={removendo} titulo={`Remover a ${semana}?`}
        mensagem="As sessões desta semana saem do rascunho; o aluno só vê a mudança quando você publicar. Dá para desfazer logo depois."
        rotuloConfirmar="Remover semana" perigo
        aoConfirmar={() => { setRemovendo(false); aoRemover?.(aberta); }} aoCancelar={() => setRemovendo(false)} />
    </View>
  );
}

