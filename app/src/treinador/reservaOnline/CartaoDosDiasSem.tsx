import { CalendarOff, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ExcecaoDeAtendimento, JanelaDeAtendimento } from '../../api/reserva';
import { plural, somarDias } from '../../dominio/formatos';
import { outroMes, tituloDoMes } from '../../dominio/mapaDeTreinos';
import {
  diasDaExcecao, EXCECOES_MAXIMAS, excecoesAFrente, mesDaReserva, semAtendimento, textoDaExcecao, tocarNoIntervalo,
} from '../../dominio/reservaOnline';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { DiaDaGrade, MesEmGrade } from '../../ui/MesEmGrade';
import { Texto } from '../../ui/Texto';

/** Dois anos à frente bastam para férias; para trás não há o que marcar. */
const limites = (hoje: string) => ({ primeiro: hoje.slice(0, 7), ultimo: somarDias(hoje, 730).slice(0, 7) });

/** O mês com os dias sem atendimento em âmbar e os que a pessoa não atende em cinza. Com `aoTocar`, os dias a partir de hoje se escolhem. */
function MesDaReserva({ excecoes, janelas, hoje, escolhido, aoTocar }: {
  excecoes: readonly ExcecaoDeAtendimento[]; janelas: readonly JanelaDeAtendimento[]; hoje: string;
  escolhido?: ExcecaoDeAtendimento | null; aoTocar?: (data: string) => void;
}) {
  const { cores } = useTema();
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [foco, setFoco] = useState(hoje);
  const anterior = outroMes(mes, -1, limites(hoje));
  const proximo = outroMes(mes, 1, limites(hoje));
  const ir = (m: string) => { setMes(m); setFoco(m === hoje.slice(0, 7) ? hoje : `${m}-01`); };
  const andar = (dias: number) => {
    const alvo = somarDias(foco, dias);
    if (alvo < hoje || alvo.slice(0, 7) > limites(hoje).ultimo) return;
    setFoco(alvo);
    setMes(alvo.slice(0, 7));
  };
  const titulo = tituloDoMes(mes);
  return (
    <View>
      <MesEmGrade titulo={titulo} rotulo={`Dias sem atendimento: ${titulo}`} semanas={mesDaReserva(mes, excecoes, janelas, hoje)}
        aoAnterior={anterior ? () => ir(anterior) : undefined} aoProximo={proximo ? () => ir(proximo) : undefined} aoAndar={andar}
        aoEscolher={aoTocar ? () => aoTocar(foco) : undefined}
        desenharDia={(d) => {
          const noEscolhido = !!escolhido && escolhido.de <= d.data && d.data <= escolhido.ate;
          const cor = d.sem || noEscolhido ? cores.atencao : d.passou || !d.atende ? cores.textoSuave : cores.texto;
          return (
            <DiaDaGrade dia={d.dia} rotulo={noEscolhido ? `${d.rotulo}, escolhido` : d.rotulo} hoje={d.hoje} corDoNumero={cor} fundo={d.sem || noEscolhido ? cores.atencaoSuave : undefined}
              selecionado={noEscolhido} contorno={aoTocar && d.data === foco && foco !== hoje ? cores.bordaCampo : undefined}
              aoTocar={aoTocar && !d.passou ? () => { setFoco(d.data); aoTocar(d.data); } : undefined} />
          );
        }} />
    </View>
  );
}

/** Férias, feriados e folgas. Grava na hora, com os horários já salvos: quem está no meio de mudar os horários não perde nem envia o rascunho. */
export function CartaoDosDiasSem({ excecoes, janelas, hoje, podeAlterar, erro, gravando, aoGravar }: {
  excecoes: ExcecaoDeAtendimento[];
  janelas: JanelaDeAtendimento[];
  hoje: string;
  podeAlterar: boolean;
  erro: string | null;
  gravando: boolean;
  /** Devolve `true` quando gravou. */
  aoGravar: (excecoes: ExcecaoDeAtendimento[]) => Promise<boolean>;
}) {
  const { cores } = useTema();
  const [escolhendo, setEscolhendo] = useState(false);
  const [escolhido, setEscolhido] = useState<ExcecaoDeAtendimento | null>(null);
  const lista = excecoesAFrente(excecoes, hoje);
  const cheia = lista.length >= EXCECOES_MAXIMAS;
  const jaMarcado = !!escolhido && lista.some((e) => e.de <= escolhido.de && escolhido.ate <= e.ate);
  const motivo = !escolhido ? 'Toque no primeiro dia.' : jaMarcado ? 'Estes dias já estão marcados.' : undefined;

  const fechar = () => { setEscolhendo(false); setEscolhido(null); };
  const adicionar = async () => { if (escolhido && await aoGravar([...lista, escolhido])) fechar(); };

  return (
    <Cartao titulo="Dias sem atendimento"
      acoes={podeAlterar ? (
        <Botao rotulo="Adicionar" rotuloAcessivel="Adicionar dias sem atendimento" tipo="secundario" Icone={Plus} desabilitado={cheia}
          motivo={cheia ? `Limite de ${EXCECOES_MAXIMAS} períodos.` : undefined} aoTocar={() => setEscolhendo(true)} />
      ) : undefined}>
      <MesDaReserva excecoes={excecoes} janelas={janelas} hoje={hoje} />
      {erro && !escolhendo ? <MensagemErro texto={erro} /> : null}
      {lista.length === 0 ? <Texto variante="suave">Férias, feriados e folgas aparecem aqui.</Texto> : (
        <View role="list" aria-label="Dias sem atendimento">
          {lista.map((e, i) => (
            <View key={`${e.de}-${e.ate}-${i}`} role="listitem" style={[estilos.linha, { borderTopColor: cores.divisor }]}>
              <View style={estilos.textos}>
                <Texto variante="rotulo" numerico cor={cores.texto}>{textoDaExcecao(e)}</Texto>
                <Texto variante="suave">{plural(diasDaExcecao(e), 'dia', 'dias')}{semAtendimento([e], hoje) ? ' · agora' : ''}</Texto>
              </View>
              {podeAlterar ? <IconeBotao Icone={X} compacto rotulo={`Remover ${textoDaExcecao(e)}`} desabilitado={gravando}
                aoTocar={() => void aoGravar(lista.filter((_, k) => k !== i))} /> : null}
            </View>
          ))}
        </View>
      )}
      <Folha visivel={escolhendo} titulo="Dias sem atendimento" aoFechar={fechar} statusDoRodape={erro ? <MensagemErro texto={erro} /> : undefined}
        rodape={<Botao rotulo="Adicionar" carregando={gravando} desabilitado={!!motivo} motivo={motivo} aoTocar={() => void adicionar()} />}>
        <Texto variante="suave">Toque no primeiro e no último dia. Para um dia só, toque uma vez.</Texto>
        <MesDaReserva excecoes={excecoes} janelas={janelas} hoje={hoje} escolhido={escolhido} aoTocar={(data) => setEscolhido((atual) => tocarNoIntervalo(atual, data))} />
        <View aria-live="polite">
          {escolhido ? (
            <View style={estilos.escolha}>
              <CalendarOff size={18} color={cores.textoSuave} />
              <Texto numerico>{`${textoDaExcecao(escolhido)} · ${plural(diasDaExcecao(escolhido), 'dia', 'dias')} sem horários no link`}</Texto>
            </View>
          ) : null}
        </View>
      </Folha>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderTopWidth: 1, paddingVertical: espaco(1) },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  escolha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
});
