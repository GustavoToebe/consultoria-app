import { Check, ChevronDown, Globe } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  comErro, copiarDia, DIAS_DA_SEMANA, errosDosTrechos, FUSOS_DO_BRASIL, minutosDoDia, removerTrecho, rotuloDoFuso, textoDoDia, textoDosMinutos,
  adicionarTrecho, alternarDia, mudarTrecho, type DiaDeAtendimento,
} from '../../dominio/reservaOnline';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Cartao } from '../../ui/Cartao';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { EditorDoDia, LinhaDoDia, LinhaResumidaDoDia, type AcoesDoDia } from './LinhaDoDia';

const UTEIS = [0, 1, 2, 3, 4];
const TODOS = [0, 1, 2, 3, 4, 5, 6];

/** O rascunho dos horários mora em quem chama (sobrevive à troca de aba no celular); nada é gravado antes de Salvar. */
export function CartaoDosHorarios({ dias, fuso, mudou, tentou, salvando, erro, compacto, aoMudarDias, aoMudarFuso, aoSalvar, aoDescartar }: {
  dias: DiaDeAtendimento[];
  fuso: string;
  mudou: boolean;
  /** Já tentou salvar com erro: os incompletos também passam a mostrar o que falta. */
  tentou: boolean;
  salvando: boolean;
  erro: string | null;
  /** Celular: a linha é um resumo, e o dia abre numa folha. */
  compacto: boolean;
  aoMudarDias: (dias: DiaDeAtendimento[]) => void;
  aoMudarFuso: (fuso: string) => void;
  aoSalvar: () => void;
  aoDescartar: () => void;
}) {
  const { cores } = useTema();
  /** O último dia mexido: é dele que um dia ligado agora copia os horários. */
  const [ultimo, setUltimo] = useState<number | null>(null);
  const [aberto, setAberto] = useState<number | null>(null);
  const [copiando, setCopiando] = useState<number | null>(null);
  const total = dias.reduce((soma, d) => soma + minutosDoDia(d), 0);

  const mexer = (i: number, novos: DiaDeAtendimento[]) => { setUltimo(i); aoMudarDias(novos); };
  const acoesDe = (i: number): AcoesDoDia => ({
    alternar: () => { aoMudarDias(alternarDia(dias, i, ultimo)); if (!dias[i].ligado) setUltimo(i); },
    mudar: (t, mudanca) => mexer(i, mudarTrecho(dias, i, t, mudanca)),
    adicionar: () => mexer(i, adicionarTrecho(dias, i)),
    remover: (t) => { if (dias[i].trechos.length === 1) setAberto(null); mexer(i, removerTrecho(dias, i, t)); },
    copiar: () => { setAberto(null); setCopiando(i); },
  });

  return (
    <Cartao titulo="Horários de atendimento"
      acoes={(
        <EscolhaSuspensa rotulo="Fuso horário" semBusca valor={fuso} aoMudar={aoMudarFuso} opcoes={FUSOS_DO_BRASIL.map((f) => ({ valor: f.valor, rotulo: f.rotulo }))}
          gatilho={({ abrir, aberta }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={`Fuso horário: ${rotuloDoFuso(fuso)}. Escolher.`} aria-expanded={aberta} onPress={abrir}
              style={(estado) => [estilos.fuso, sobre(estado) ? { backgroundColor: cores.sobre } : null]}>
              <Globe size={16} color={cores.textoSuave} />
              <Texto variante="suave">{`Horário de ${rotuloDoFuso(fuso)}`}</Texto>
              <ChevronDown size={16} color={cores.textoSuave} />
            </Pressable>
          )} />
      )}>
      <View style={estilos.dias}>
        {dias.map((d, i) => (compacto ? (
          <LinhaResumidaDoDia key={i} indice={i} dia={d} primeira={i === 0} comProblema={tentou && d.ligado && errosDosTrechos(d.trechos).some(Boolean)}
            aoAlternar={acoesDe(i).alternar} aoAbrir={() => setAberto(i)} />
        ) : <LinhaDoDia key={i} indice={i} dia={d} tentou={tentou} primeira={i === 0} acoes={acoesDe(i)} />))}
      </View>
      <Texto variante="suave">Compromissos e eventos da sua agenda já saem dos horários livres.</Texto>
      {erro ? <MensagemErro texto={erro} /> : null}
      <View style={[estilos.rodape, { borderTopColor: cores.divisor }]}>
        <View style={estilos.total}>
          <Texto variante="rotulo" numerico cor={cores.texto}>{total > 0 ? `${textoDosMinutos(total)} por semana` : 'Nenhum dia ligado'}</Texto>
          <View aria-live="polite">{mudou && !compacto ? <Texto variante="suave">Alterações não salvas</Texto> : null}</View>
        </View>
        {mudou && !compacto ? <LinhaDeAcoes alinhar="fim"><AcoesDosHorarios salvando={salvando} aoSalvar={aoSalvar} aoDescartar={aoDescartar} /></LinhaDeAcoes> : null}
      </View>
      {aberto !== null && dias[aberto].ligado ? (
        <Folha visivel titulo={DIAS_DA_SEMANA[aberto]} aoFechar={() => setAberto(null)}
          statusDoRodape={<Texto variante="suave" numerico>{`Total do dia: ${textoDosMinutos(minutosDoDia(dias[aberto]))}`}</Texto>}
          rodape={<Botao rotulo="Pronto" aoTocar={() => setAberto(null)} />}>
          <EditorDoDia indice={aberto} dia={dias[aberto]} tentou={tentou} acoes={acoesDe(aberto)} />
        </Folha>
      ) : null}
      {copiando !== null ? (
        <FolhaDeCopiar de={copiando} dias={dias} aoFechar={() => setCopiando(null)}
          aoCopiar={(para) => { mexer(copiando, copiarDia(dias, copiando, para)); setCopiando(null); }} />
      ) : null}
    </Cartao>
  );
}

/** Descartar e Salvar: no rodapé do cartão ou, no celular, na barra fixa embaixo da tela. */
export function AcoesDosHorarios({ salvando, aoSalvar, aoDescartar }: { salvando: boolean; aoSalvar: () => void; aoDescartar: () => void }) {
  return (
    <>
      <Botao rotulo="Descartar" rotuloAcessivel="Descartar as alterações dos horários" tipo="secundario" desabilitado={salvando} aoTocar={aoDescartar} />
      <Botao rotulo="Salvar horários" tipo="primario" Icone={Check} carregando={salvando} aoTocar={aoSalvar} />
    </>
  );
}

function FolhaDeCopiar({ de, dias, aoCopiar, aoFechar }: { de: number; dias: DiaDeAtendimento[]; aoCopiar: (para: number[]) => void; aoFechar: () => void }) {
  const [para, setPara] = useState<number[]>(() => UTEIS.filter((d) => d !== de));
  const nome = DIAS_DA_SEMANA[de];
  const origemComErro = comErro([dias[de]]);
  const motivo = origemComErro ? `Corrija os horários de ${nome.toLowerCase()} primeiro.` : para.length ? undefined : 'Escolha um dia.';
  const atalho = (rotulo: string, quais: number[]) => (
    <Botao rotulo={rotulo} tipo="secundario" aoTocar={() => setPara(quais.filter((d) => d !== de))} />
  );
  return (
    <Folha visivel titulo={`Copiar ${nome.toLowerCase()} para`} subtitulo={textoDoDia(dias[de])} aoFechar={aoFechar}
      rodape={<Botao rotulo={para.length > 1 ? `Copiar para ${para.length} dias` : 'Copiar'} desabilitado={!!motivo} motivo={motivo} aoTocar={() => aoCopiar(para)} />}>
      <LinhaDeAcoes>
        {atalho('Seg a sex', UTEIS)}
        {atalho('Todos os dias', TODOS)}
      </LinhaDeAcoes>
      <View style={estilos.opcoes}>
        {TODOS.filter((d) => d !== de).map((d) => (
          <CaixaSelecao key={d} rotulo={DIAS_DA_SEMANA[d]} ajuda={dias[d].ligado ? `Agora: ${textoDoDia(dias[d])}` : undefined} marcado={para.includes(d)}
            aoMudar={(marcado) => setPara((atuais) => (marcado ? [...atuais, d] : atuais.filter((x) => x !== d)))} />
        ))}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  fuso: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), borderRadius: RAIO_CONTROLE },
  dias: { marginTop: -espaco(1.25) },
  rodape: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5), borderTopWidth: 1, paddingTop: espaco(2) },
  total: { flexGrow: 1, gap: 2 },
  opcoes: { gap: espaco(1) },
});
