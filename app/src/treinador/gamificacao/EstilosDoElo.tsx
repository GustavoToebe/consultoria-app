import { StyleSheet, View } from 'react-native';

import type { ConfiguracaoDaGamificacao } from '../../api/gamificacaoTipos';
import { ESTILOS_DO_ELO, liberarEstiloDoElo } from '../../dominio/estilosDoElo';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { PatenteComEnfeites } from '../../ui/EnfeitesDaPatente';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { Grade } from '../../ui/Grade';
import { InterruptorComMotivo } from '../../ui/InterruptorComMotivo';
import { Texto } from '../../ui/Texto';

/** O mesmo elo em todos: o que se compara é o desenho. */
const EXEMPLO = { codigo: 'OURO', divisao: 2 } as const;
/** Um por linha (celular): o desenho vai ao lado da chave, e os cinco cabem quase numa tela. */
const EMPILHADOS = 480;
/** Cinco numa linha só quando "Kettlebell" cabe ao lado da chave; senão 3 + 2, 2 + 2 + 1 ou um por linha. */
const colunas = (largura: number) => (largura >= 1080 ? 5 : largura >= 640 ? 3 : largura >= EMPILHADOS ? 2 : 1);

/** Os estilos que os alunos podem escolher para o próprio elo, um por chave, gravada ao marcar. O Lapidado é o padrão e fica sempre ligado. */
export function EstilosDoElo({ dados, salvando, falha, aoSalvar, largura }: {
  dados: ConfiguracaoDaGamificacao; salvando: boolean; falha: unknown; aoSalvar: (nova: ConfiguracaoDaGamificacao) => void;
  /** A do corpo do cartão. */
  largura: number;
}) {
  const { cores } = useTema();
  const liberados = dados.estilosDoElo ?? [];
  const desligada = !dados.gamificacaoAtiva;
  const deitado = largura < EMPILHADOS;
  return (
    <Cartao titulo="Estilos do elo">
      <Texto variante="suave">
        {desligada ? 'Ligue "Elos e emblemas" para escolher os estilos.' : 'O aluno escolhe em Conquistas como o elo dele aparece. Muda só o desenho: elo, XP e regras são os mesmos.'}
      </Texto>
      <Grade colunas={colunas} gap={espaco(1.5)} ultimaLinha="esticar">
        {ESTILOS_DO_ELO.map(({ id, rotulo }) => {
          const padrao = id === 'LAPIDADO';
          const ligado = padrao || liberados.includes(id);
          return (
            <View key={id} testID={`estilo-${id.toLowerCase()}`} style={[estilos.estilo, deitado ? estilos.deitado : null, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
              <View style={[estilos.exemplo, ligado && !desligada ? null : estilos.apagado]}><PatenteComEnfeites patente={EXEMPLO} estilo={id} tamanho={deitado ? 72 : 96} /></View>
              <View style={deitado ? estilos.cresce : null}>
                <InterruptorComMotivo rotulo={rotulo} valor={ligado} desabilitado={padrao || desligada || salvando} motivo={padrao && !desligada ? 'Padrão, sempre ligado' : null}
                  ajuda={padrao || desligada ? undefined : ligado ? 'Os alunos podem usar' : 'Desligado'}
                  aoMudar={(v) => aoSalvar({ ...dados, estilosDoElo: liberarEstiloDoElo(liberados, id, v) })} />
              </View>
            </View>
          );
        })}
      </Grade>
      {falha ? <MensagemErro texto={textoDoErro(falha)} erro={falha} /> : null}
      <Texto variante="pequeno">Se você desligar um estilo em uso, o aluno passa a ver o Lapidado. A escolha dele fica guardada e volta quando você ligar de novo.</Texto>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  estilo: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: espaco(1) },
  deitado: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), paddingVertical: espaco(1) },
  cresce: { flex: 1, minWidth: 0 },
  exemplo: { alignItems: 'center' },
  apagado: { opacity: 0.4 },
});
