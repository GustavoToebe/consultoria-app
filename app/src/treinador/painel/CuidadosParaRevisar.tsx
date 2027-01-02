import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { cuidadosParaRevisar } from '../../api/rotas';
import type { ParaRevisar } from '../../api/tipos';
import { dataParaTela } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

const MOTIVO: Record<ParaRevisar['motivo'], string> = {
  FALTA_CONFIRMAR: 'Falta confirmar', SENTI_DOR: 'Senti dor', CORRECAO_PEDIDA: 'Correção pedida', LIBERACAO_VENCIDA: 'Liberação vencida',
};
const A_VISTA = 10;

/**
 * "Cuidados para revisar", no fim do Início (`docs/planos/cuidados-de-saude.md`, A2). Fica fora da grade de blocos e só existe
 * com algo a ver: as ações moram na ficha, que o item abre. Sem cópia no aparelho (dado de saúde).
 */
export function CuidadosParaRevisar() {
  const { pode, offline } = useSessao();
  const ve = pode('ALUNO_SENSIVEL_LER') && !offline;
  const { dados, erro, recarregar } = useCarregar(ve ? 'inicio:cuidados-para-revisar' : null, () => cuidadosParaRevisar(), { aoVoltar: true });
  const [todos, setTodos] = useState(false);
  // Na volta da ficha (onde se confirma), o que já foi visto sai.
  const primeiroFoco = useRef(true);
  useFocusEffect(useCallback(() => {
    if (primeiroFoco.current) primeiroFoco.current = false;
    else recarregar();
  }, [recarregar]));
  if (!ve || (!erro && !dados?.length)) return null;
  return (
    <Cartao titulo="Cuidados para revisar">
      <View testID="cuidados-para-revisar" style={estilos.lista}>
        {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
        {(todos ? dados ?? [] : (dados ?? []).slice(0, A_VISTA)).map((item, i) => (
          <View key={`${item.alunoId}:${item.motivo}:${i}`} style={estilos.linha}>
            <View style={estilos.texto}>
              <Texto variante="subtitulo">{item.alunoNome}</Texto>
              <Texto variante="suave">{`${MOTIVO[item.motivo]}: ${item.titulo} · ${dataParaTela(item.em)}`}</Texto>
            </View>
            <Botao rotulo="Abrir ficha" rotuloAcessivel={`Abrir ficha de ${item.alunoNome}: ${MOTIVO[item.motivo]}`} tipo="secundario" tamanho="pequeno"
              aoTocar={() => router.push(`/treinador/alunos/${item.alunoId}?aba=ficha` as Href)} />
          </View>
        ))}
        {!todos && (dados?.length ?? 0) > A_VISTA ? <Botao rotulo={`Ver todos (${dados!.length})`} tipo="fantasma" aoTocar={() => setTodos(true)} /> : null}
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(1.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  texto: { flex: 1, minWidth: 0 },
});
