import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { copiarDia, DIAS_DA_SEMANA, textoDoDia, type HorariosEmEdicao } from '../../dominio/reservaOnline';
import { plural } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Escolha } from '../../ui/Escolha';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';

/** Copia os horários de um dia para os marcados. Só muda o que está na tela: quem grava é o "Salvar horários". */
export function FolhaDeCopiar({ dia, horarios, editar, aoFechar }: {
  dia: number;
  horarios: HorariosEmEdicao;
  editar: (h: HorariosEmEdicao) => void;
  aoFechar: () => void;
}) {
  const [marcados, setMarcados] = useState<readonly number[]>([]);
  const outros = DIAS_DA_SEMANA.map((_, i) => i).filter((i) => i !== dia);
  const uteis = outros.filter((i) => i < 5);
  const iguais = (lista: readonly number[]) => lista.length === marcados.length && lista.every((i) => marcados.includes(i));
  const nome = DIAS_DA_SEMANA[dia].toLowerCase();
  return (
    <Folha visivel titulo={`Copiar ${dia < 5 ? 'a' : 'o'} ${nome} para`} aoFechar={aoFechar} rodape={<>
      <Botao rotulo="Cancelar" tipo="fantasma" aoTocar={aoFechar} />
      <Botao rotulo={marcados.length ? `Copiar para ${plural(marcados.length, 'dia', 'dias')}` : 'Copiar'} desabilitado={!marcados.length} motivo="Marque pelo menos um dia."
        aoTocar={() => { editar(copiarDia(horarios, dia, marcados)); aoFechar(); }} />
    </>}>
      <Texto numerico>{textoDoDia(horarios.semana[dia])}</Texto>
      <Escolha chips descricao="Marcar de uma vez" valor={iguais(uteis) ? 'uteis' : iguais(outros) ? 'todos' : null}
        aoMudar={(v) => setMarcados(v === 'uteis' ? uteis : v === 'todos' ? outros : [])} limpavel
        opcoes={[{ valor: 'uteis', rotulo: 'Seg a sex' }, { valor: 'todos', rotulo: 'Todos os dias' }]} />
      <View style={estilos.dias}>
        {outros.map((i) => (
          <CaixaSelecao key={i} rotulo={DIAS_DA_SEMANA[i]} marcado={marcados.includes(i)}
            ajuda={horarios.semana[i].ligado ? `Agora: ${textoDoDia(horarios.semana[i])}` : 'Não atende'}
            aoMudar={(sim) => setMarcados(sim ? [...marcados, i] : marcados.filter((m) => m !== i))} />
        ))}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({ dias: { gap: espaco(1) } });
