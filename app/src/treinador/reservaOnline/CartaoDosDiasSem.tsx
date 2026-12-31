import { Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ExcecaoDeAtendimento } from '../../api/reserva';
import { plural } from '../../dominio/formatos';
import { diasDaExcecao, escolherDia, excecaoNoDia, excecoesQueValem, hojeNoFuso, textoDaExcecao, type PeriodoEscolhido } from '../../dominio/reservaOnline';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { MesSemAtendimento } from './MesSemAtendimento';
import type { ReservaOnline } from './useReservaOnline';

const mesmos = (a: ExcecaoDeAtendimento, b: ExcecaoDeAtendimento) => a.de === b.de && a.ate === b.ate;

/** Férias, feriados e folgas: o mês com os dias marcados e a lista. Adicionar e remover gravam na hora. */
export function CartaoDosDiasSem({ reserva, podeAlterar, listaAoLado }: {
  reserva: ReservaOnline;
  podeAlterar: boolean;
  /** Numa coluna só (a aba), a lista fica ao lado do mês quando cabe; em colunas, sempre embaixo. */
  listaAoLado: boolean;
}) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const salva = reserva.config?.disponibilidade;
  const hoje = hojeNoFuso(salva?.fuso ?? 'America/Sao_Paulo');
  const [mesEscolhido, setMes] = useState(hoje.slice(0, 7));
  const [adicionando, setAdicionando] = useState(false);
  const [removendo, setRemovendo] = useState<ExcecaoDeAtendimento | null>(null);
  if (!salva) return null;
  // A meia-noite do fim do mês (ou a troca de fuso) pode deixar o mês aberto para trás.
  const mes = mesEscolhido < hoje.slice(0, 7) ? hoje.slice(0, 7) : mesEscolhido;
  const dias = excecoesQueValem(salva.excecoes, hoje);

  const remover = async (alvo: ExcecaoDeAtendimento) => {
    setRemovendo(alvo);
    const erro = await reserva.gravarDias((atuais) => atuais.filter((e) => !mesmos(e, alvo)));
    setRemovendo(null);
    if (erro) avisar(erro, 'perigo');
    else avisar(`${textoDaExcecao(alvo)}: de volta aos horários.`, 'sucesso');
  };

  return (
    <Cartao titulo="Dias sem atendimento" style={estilos.cartao}
      aoLadoDoTitulo={podeAlterar ? <View style={estilos.noFim}><Botao rotulo="Adicionar" rotuloAcessivel="Adicionar dias sem atendimento" tipo="acao" tamanho="pequeno" Icone={Plus} aoTocar={() => setAdicionando(true)} /></View> : null}>
      <View style={listaAoLado ? estilos.ladoALado : estilos.empilhadas}>
        <View style={listaAoLado ? estilos.calendario : estilos.mes}>
          <MesSemAtendimento mes={mes} aoMudarMes={setMes} hoje={hoje} marcados={dias} diasQueAtende={salva.janelas.length ? new Set(salva.janelas.map((j) => j.dia)) : undefined} />
        </View>
        <View style={listaAoLado ? estilos.lista : null}>
          {dias.length === 0 ? <Texto variante="suave">Nenhum dia marcado. Marque férias e feriados para o link não oferecer horário.</Texto> : null}
          {dias.map((e, i) => (
            <View key={`${e.de}-${e.ate}-${i}`} style={[estilos.item, i > 0 || !listaAoLado ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
              <View style={estilos.textos}>
                <Texto numerico style={estilos.forte}>{textoDaExcecao(e)}</Texto>
                <Texto numerico variante="pequeno">{plural(diasDaExcecao(e), 'dia', 'dias')}</Texto>
              </View>
              {podeAlterar ? <IconeBotao Icone={X} compacto rotulo={`Remover ${textoDaExcecao(e)}`} desabilitado={reserva.gravando !== null}
                motivo={removendo && mesmos(removendo, e) ? 'Removendo.' : 'Aguarde: salvando.'} aoTocar={() => void remover(e)} /> : null}
            </View>
          ))}
        </View>
      </View>
      {adicionando ? (
        <FolhaDosDias hoje={hoje} marcados={dias} gravando={reserva.gravando !== null} aoFechar={() => setAdicionando(false)}
          aoAdicionar={async (nova) => {
            const erro = await reserva.gravarDias((atuais) => [...atuais, nova]);
            if (erro) return erro;
            setMes(nova.de.slice(0, 7));
            setAdicionando(false);
            avisar('Dias sem atendimento salvos.', 'sucesso');
            return null;
          }} />
      ) : null}
    </Cartao>
  );
}

function FolhaDosDias({ hoje, marcados, gravando, aoAdicionar, aoFechar }: {
  hoje: string;
  marcados: readonly ExcecaoDeAtendimento[];
  gravando: boolean;
  /** Devolve o erro, ou `null` se gravou. */
  aoAdicionar: (nova: ExcecaoDeAtendimento) => Promise<string | null>;
  aoFechar: () => void;
}) {
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [periodo, setPeriodo] = useState<PeriodoEscolhido | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const nova = periodo ? { de: periodo.de, ate: periodo.ate ?? periodo.de } : null;
  const repetido = !!nova && marcados.some((e) => excecaoNoDia([e], nova.de) && excecaoNoDia([e], nova.ate));
  const adicionar = async () => {
    if (!nova) return;
    setErro(null);
    setErro(await aoAdicionar(nova));
  };
  return (
    <Folha visivel titulo="Dias sem atendimento" aoFechar={aoFechar} statusDoRodape={erro ? <MensagemErro texto={erro} /> : undefined} rodape={<>
      <Botao rotulo="Cancelar" tipo="fantasma" aoTocar={aoFechar} />
      <Botao rotulo="Adicionar" carregando={gravando} desabilitado={!nova || repetido} motivo={repetido ? 'Esses dias já estão marcados.' : 'Escolha o primeiro dia.'}
        aoTocar={() => void adicionar()} />
    </>}>
      <Texto>Toque no primeiro e no último dia.</Texto>
      <MesSemAtendimento mes={mes} aoMudarMes={setMes} hoje={hoje} marcados={marcados} escolhido={nova} aoEscolher={(d) => { setErro(null); setPeriodo(escolherDia(periodo, d)); }} />
      <View role="status" aria-live="polite" style={estilos.resumo}>
        {nova ? <>
          <Texto numerico style={estilos.forte}>{textoDaExcecao(nova)}</Texto>
          <Texto numerico variante="suave">{`${plural(diasDaExcecao(nova), 'dia', 'dias')} sem horários no link. O que já foi reservado continua na agenda.`}</Texto>
        </> : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  // Ao lado do título, e não em `acoes`: na coluna estreita (1280 px) `acoes` desceria para outra linha.
  noFim: { marginLeft: 'auto' },
  forte: { fontFamily: fontes.semi },
  cartao: { flexGrow: 1 },
  empilhadas: { gap: espaco(2) },
  mes: { gap: espaco(1) },
  ladoALado: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2), alignItems: 'flex-start' },
  calendario: { flexGrow: 1, flexBasis: 296, maxWidth: 480, gap: espaco(1) },
  lista: { flexGrow: 1, flexBasis: 240 },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(0.75) },
  textos: { flex: 1, minWidth: 0 },
  resumo: { minHeight: espaco(6), gap: 2 },
});
