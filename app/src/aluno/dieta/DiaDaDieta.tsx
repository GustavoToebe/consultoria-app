import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import type { MarcacaoDoDia } from '../../api/tipos';
import { diasDaAgua } from '../../dominio/aguaDoDia';
import { dataCurta, inteiroComMilhar } from '../../dominio/formatos';
import { diaDaMarcacao, marcadasDoRegistro, type TravaDoDia } from '../../dominio/marcacaoDaDieta';
import { useAluno } from '../../offline/AlunoProvider';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { useEmPrevia } from '../../ui/emPrevia';
import { Alerta } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { DatasDaMobilidade } from '../DatasDaMobilidade';
import { useAgoraDaMarcacao } from './useAgoraDaMarcacao';

export interface DiaDaDieta {
  hoje: string;
  /** O dia aberto: o escolhido ou hoje. */
  data: string;
  escolher: (data: string) => void;
}

/**
 * O dia da aba Dieta, um só para a água e as refeições: hoje e os 6 anteriores, no "hoje" de Brasília. A escolha vale enquanto
 * hoje não muda (virou a meia-noite ou o aluno voltou noutro dia: hoje de novo). Vindo do lembrete do Início (`?refeicao=`)
 * também é hoje; escolher um dia tira o pedido do endereço.
 */
export function useDiaDaDieta(): DiaDaDieta {
  // O relógio da marcação, que dispara na meia-noite em ponto: o de minuto deixaria a marca ir para ontem.
  const hoje = diaDaMarcacao(useAgoraDaMarcacao([]));
  const { refeicao } = useLocalSearchParams<{ refeicao?: string }>();
  const [escolha, setEscolha] = useState<{ data: string; hoje: string } | null>(null);
  return {
    hoje,
    data: !refeicao && escolha?.hoje === hoje ? escolha.data : hoje,
    escolher: (data) => {
      setEscolha({ data, hoje });
      if (refeicao) router.setParams({ refeicao: undefined });
    },
  };
}

/** Os chips de dia no topo da Dieta e, fora de hoje, a volta para hoje. ✓ = dia com água ou com refeição marcada. */
export function SeletorDoDia(props: DiaDaDieta) {
  return useEmPrevia() ? <Seletor {...props} comRegistro={() => false} /> : <SeletorDoAluno {...props} />;
}

function SeletorDoAluno(props: DiaDaDieta) {
  const { aguaPorDia, marcacaoDaDieta } = useAluno();
  return (
    <Seletor {...props}
      comRegistro={(d) => (aguaPorDia.get(d)?.aguaMl ?? 0) > 0 || marcacaoDaDieta.diaDaMarcacao(d).refeicoesMarcadas.length > 0} />
  );
}

function Seletor({ hoje, data, escolher, comRegistro }: DiaDaDieta & { comRegistro: (data: string) => boolean }) {
  return (
    <Cartao>
      <DatasDaMobilidade datas={diasDaAgua(hoje)} hoje={hoje} atual={data} comAlgoFeito={comRegistro} aoAbrir={escolher}
        assunto="Dieta" textoDoMarcado="com registro" />
      {data === hoje ? null : <Botao rotulo="Voltar para hoje" tipo="secundario" tamanho="pequeno" aoTocar={() => escolher(hoje)} />}
    </Cartao>
  );
}

/**
 * Dia passado que não aceita marcar (`dominio/marcacaoDaDieta.travaDoDia`): antes do início, diz desde quando a dieta vale; com
 * marcação gravada, mostra o que foi marcado, só leitura.
 */
export function DiaSemMarcacao({ trava, data, inicio, registro, comKcal }: {
  trava: TravaDoDia; data: string; inicio: string | null; registro: MarcacaoDoDia | null; comKcal: boolean;
}) {
  const marcadas = registro ? marcadasDoRegistro(registro) : [];
  return (
    <>
      {trava === 'ANTES_DO_INICIO' && inicio ? (
        <Alerta tom="atencao" texto={`Esta dieta vale desde ${dataCurta(inicio)}. Antes disso não dá para marcar as refeições.`} />
      ) : null}
      {marcadas.length ? (
        <Cartao titulo={`Marcado em ${dataCurta(data)}`}>
          {marcadas.map((m) => (
            <Texto key={m.refeicaoUid} numerico>{comKcal && m.kcal != null ? `${m.nome} · ${inteiroComMilhar(Math.round(m.kcal))} kcal` : m.nome}</Texto>
          ))}
          {trava === 'OUTRA_VERSAO' ? <Texto variante="suave">Marcado com outra versão da dieta: fica como está.</Texto> : null}
        </Cartao>
      ) : null}
    </>
  );
}
