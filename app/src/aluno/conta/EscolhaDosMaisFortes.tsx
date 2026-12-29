import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { RecordesDoPerfil } from '../../api/comunidadeTipos';
import { filtrarItens } from '../../dominio/campoItensDoPlano';
import { alternarDestaque, contadorDeDestaques, MAXIMO_DE_RECORDES } from '../../dominio/perfilDaComunidade';
import { textoDaCarga } from '../../dominio/unidadeDeCarga';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { OPCOES_PARA_BUSCAR } from '../../ui/EscolhaEmFolha';
import { Vazio } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';

/**
 * Os até 3 exercícios de "Mais fortes" no perfil, na ordem em que o aluno marca; nenhum = automático. Com muitos exercícios
 * mostra as maiores cargas e a busca acha os outros; o escolhido fica sempre à vista. O estado e o salvar são do "Meu perfil".
 */
export function EscolhaDosMaisFortes({ opcoes, escolhidos, erro, aoMudar }: {
  opcoes: RecordesDoPerfil['opcoes']; escolhidos: readonly string[]; erro?: string; aoMudar: (ids: string[]) => void;
}) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const [busca, setBusca] = useState('');
  const [recusou, setRecusou] = useState(false);
  const topo = useRef<View>(null);
  const voltarAoAutomatico = () => {
    aoMudar([]);
    // O botão some: sem isto o foco do teclado voltaria ao começo da folha.
    requestAnimationFrame(() => topo.current?.focus());
  };
  const comBusca = opcoes.length > OPCOES_PARA_BUSCAR;
  const itens = opcoes.map((o) => ({ id: o.exercicioId, nome: o.nome }));
  const achados = new Set((busca.trim() ? filtrarItens(itens, busca) : itens.slice(0, OPCOES_PARA_BUSCAR)).map((i) => i.id));
  return (
    <View style={estilos.grupo} role="group" aria-label="Mais fortes">
      <View ref={topo} tabIndex={-1} style={estilos.topo}>
        <Texto variante="rotulo" cor={cores.texto}>Mais fortes</Texto>
        <Texto variante="pequeno" numerico accessibilityLiveRegion="polite">{contadorDeDestaques(escolhidos.length, recusou, MAXIMO_DE_RECORDES)}</Texto>
      </View>
      <Texto variante="pequeno">Escolha até 3 exercícios para o topo do seu perfil, na ordem em que marcar. As vagas que sobrarem ficam com as suas maiores cargas.</Texto>
      {opcoes.length ? (
        <>
          {comBusca ? (
            <Campo rotulo="Buscar exercício" ajuda={`Sem busca, aparecem as suas ${OPCOES_PARA_BUSCAR} maiores cargas.`} valor={busca} aoMudar={setBusca}
              autoCorrect={false} autoComplete="off" enterKeyHint="search" />
          ) : null}
          <View style={estilos.grupo}>
            {opcoes.filter((o) => achados.has(o.exercicioId) || escolhidos.includes(o.exercicioId)).map((o) => {
              const lugar = escolhidos.indexOf(o.exercicioId) + 1;
              const carga = textoDaCarga(o.carga, unidade);
              return (
                <CaixaSelecao key={o.exercicioId} rotulo={o.nome} ajuda={lugar ? `${carga} · ${lugar}º no perfil` : carga} marcado={lugar > 0}
                  aoMudar={(marcar) => {
                    const r = alternarDestaque(escolhidos, o.exercicioId, marcar, MAXIMO_DE_RECORDES);
                    setRecusou(r.recusado);
                    if (!r.recusado) aoMudar(r.destaques);
                  }} />
              );
            })}
            {achados.size ? null : <Texto variante="suave" accessibilityLiveRegion="polite">Nenhum exercício encontrado com essa busca.</Texto>}
          </View>
          {escolhidos.length ? <LinhaDeAcoes><Botao rotulo="Voltar ao automático" tipo="secundario" aoTocar={voltarAoAutomatico} /></LinhaDeAcoes> : null}
        </>
      ) : <Vazio texto="Você ainda não tem recorde de carga. Registre as cargas nos treinos e os exercícios aparecem aqui." />}
      {erro ? <MensagemDeErro erro={erro} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1) },
  topo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: espaco(1), flexWrap: 'wrap' },
});
