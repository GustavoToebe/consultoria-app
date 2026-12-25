/** Peças das duas telas públicas da reserva: a escolha do dia e do horário e a página de falha. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { diasComHorarios, rotuloDoFuso } from '../../dominio/reservaOnline';
import { NAO_ENCONTRADA, ROTULO_TENTAR_DE_NOVO } from '../../dominio/loja';
import { falhaPublica } from '../../dominio/profissionais';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { BotaoPublico, TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';

/** Dias à mostra antes do "Mais dias" (duas semanas de atendimento). */
const DIAS_DE_INICIO = 14;

export function EscolhaDoHorario({ horarios, fuso, escolhido, aoEscolher }: {
  horarios: readonly string[];
  fuso: string;
  /** Instante ISO; vazio = nenhum. */
  escolhido: string;
  aoEscolher: (inicio: string) => void;
}) {
  const [diaTocado, setDiaTocado] = useState<string | null>(null);
  const [todos, setTodos] = useState(false);
  const dias = diasComHorarios(horarios, fuso);
  const dia = dias.find((d) => d.chave === diaTocado) ?? dias.find((d) => d.horas.some((h) => h.inicio === escolhido)) ?? dias[0];
  if (!dia) return <Texto>Não há horários livres no momento. Volte mais tarde ou fale com o profissional.</Texto>;
  const visiveis = todos ? dias : dias.slice(0, DIAS_DE_INICIO);
  return (
    <View style={estilos.blocos}>
      <ChipsDeUmaOpcao rotulo="Dia" opcoes={visiveis.map((d) => ({ valor: d.chave, rotulo: d.rotulo }))} valor={dia.chave}
        aoMudar={(chave) => { setDiaTocado(chave); aoEscolher(''); }} />
      {dias.length > visiveis.length ? <Botao rotulo="Mais dias" tipo="fantasma" aoTocar={() => setTodos(true)} /> : null}
      <ChipsDeUmaOpcao rotulo={`Horário de ${dia.porExtenso}`} opcoes={dia.horas.map((h) => ({ valor: h.inicio, rotulo: h.rotulo }))}
        valor={escolhido} todos="" aoMudar={aoEscolher} />
      <Texto variante="pequeno">{`Horários no fuso de ${rotuloDoFuso(fuso)}.`}</Texto>
    </View>
  );
}

/** Link inexistente, revogado ou vencido dão o mesmo "Página não encontrada.". */
export function FalhaDaReserva({ erro, aoTentar }: { erro: unknown; aoTentar: () => void }) {
  const falha = erro ? falhaPublica(erro) : { ...NAO_ENCONTRADA, podeTentarDeNovo: false };
  return (
    <TelaPublica titulo={falha.titulo} subtitulo={falha.texto}>
      {falha.podeTentarDeNovo ? <BotaoPublico rotulo={ROTULO_TENTAR_DE_NOVO} aoTocar={aoTentar} /> : null}
      <LinksDosTermos />
    </TelaPublica>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(1.5), alignItems: 'stretch' },
});
