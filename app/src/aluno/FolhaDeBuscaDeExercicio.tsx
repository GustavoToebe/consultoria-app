import { PowerOff, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { buscarExerciciosParaTroca } from '../api/rotas';
import type { ExercicioParaTroca } from '../api/tipos';
import { motivoDaBusca, motivoSemTroca, TEXTO_BUSCA_SEM_CONEXAO, TEXTO_BUSCA_VAZIA, TEXTO_TROCA_LIVRE_DESLIGADA } from '../dominio/trocaLivre';
import { useAluno } from '../offline/AlunoProvider';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO } from '../tema/tokens';
import { Campo } from '../ui/Campo';
import { textoDoErro } from '../ui/erros';
import { Carregando, MensagemErro, Vazio } from '../ui/Estados';
import { Folha } from '../ui/Folha';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useAtrasado, useCarregar } from '../ui/useCarregar';

/**
 * Busca de "Trocar por outro exercício" (`docs/planos/placas-no-aluno.md`, D12: só online). Campo pelo nome (a API ignora
 * acento e devolve até 30, só os do mesmo tipo do exercício do plano), espera 300 ms sem digitar e busca; tocar num
 * resultado escolhe. Sem internet, a folha diz como buscar e não quebra a troca por alternativa (que é da outra folha).
 * 403 `TROCA_LIVRE_DESLIGADA`: avisa quem abriu (`aoDesligada`), que esconde a ação e recarrega o perfil.
 */
export function FolhaDeBuscaDeExercicio({ titulo, paraExercicioId, aoEscolher, aoFechar, aoDesligada }: {
  titulo: string;
  /** O exercício do plano (nunca o do dia): a API filtra os compatíveis com ele. */
  paraExercicioId: string;
  aoEscolher: (e: ExercicioParaTroca) => void;
  aoFechar: () => void;
  aoDesligada: () => void;
}) {
  const { online, pacote } = useAluno();
  const [texto, setTexto] = useState('');
  const termo = useAtrasado(texto.trim(), 300);
  const busca = useCarregar(online ? termo : null, (q) =>
    buscarExerciciosParaTroca(q, paraExercicioId).catch((erro: unknown) => {
      if (motivoDaBusca(erro) === 'desligada') aoDesligada();
      throw erro;
    }));
  const motivo = busca.erro ? motivoDaBusca(busca.erro) : null;

  let corpo;
  if (motivo === 'desligada') corpo = <Vazio Icone={PowerOff} texto={TEXTO_TROCA_LIVRE_DESLIGADA} />;
  else if (!online || motivo === 'semConexao') corpo = <Vazio Icone={WifiOff} texto={TEXTO_BUSCA_SEM_CONEXAO} />;
  else if (busca.erro) corpo = <MensagemErro texto={textoDoErro(busca.erro)} erro={busca.erro} tentarDeNovo={busca.recarregar} />;
  else if (!busca.dados) corpo = <Carregando texto="Buscando exercícios" />;
  else if (!busca.dados.length) corpo = <Vazio texto={TEXTO_BUSCA_VAZIA} />;
  else corpo = <Resultados lista={busca.dados} bloqueados={pacote?.pacote.exerciciosBloqueados} ocupada={busca.carregando} aoEscolher={aoEscolher} />;

  return (
    <Folha visivel titulo={titulo} aoFechar={aoFechar}>
      {online && motivo !== 'desligada' ? (
        <Campo rotulo="Buscar exercício" valor={texto} aoMudar={setTexto} placeholder="Nome do exercício" autoFocus
          autoCorrect={false} autoCapitalize="none" returnKeyType="search" maxLength={60} />
      ) : null}
      {corpo}
    </Folha>
  );
}

/** Os resultados como lista de botões: nome e, embaixo, o grupo muscular (quando a biblioteca tem). O que o aluno não escolhe sozinho fica à vista, sem botão ativo. */
function Resultados({ lista, bloqueados, ocupada, aoEscolher }: {
  lista: ExercicioParaTroca[]; bloqueados?: string[]; ocupada: boolean; aoEscolher: (e: ExercicioParaTroca) => void;
}) {
  const { cores } = useTema();
  return (
    <View role="list" aria-label="Exercícios encontrados" aria-busy={ocupada} style={estilos.lista}>
      {lista.map((e) => {
        const motivo = motivoSemTroca(bloqueados, e.id);
        const detalhe = motivo ?? e.grupoMuscular;
        return (
          <View role="listitem" key={e.id}>
            <Pressable accessibilityRole="button" accessibilityLabel={detalhe ? `${e.nome}, ${detalhe}` : e.nome}
              accessibilityState={{ disabled: !!motivo }} disabled={!!motivo}
              onPress={() => aoEscolher(e)}
              style={(estado) => [estilos.item, { borderColor: cores.divisor, backgroundColor: motivo || sobre(estado) ? cores.superficie2 : cores.superficie }]}>
              <Texto variante="bloco" cor={motivo ? 'suave' : undefined}>{e.nome}</Texto>
              {detalhe ? <Texto variante="suave">{detalhe}</Texto> : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(1) },
  item: { minHeight: ALVO_TOQUE + espaco(1), justifyContent: 'center', gap: 2, padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO },
});
