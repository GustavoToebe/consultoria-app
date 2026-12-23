import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { listarDesafiosDoAluno, participarDoDesafio, sairDoDesafio } from '../api/comunidade';
import type { Desafio } from '../api/comunidadeTipos';
import { CartaoDoDesafio } from '../comunidade/CartaoDoDesafio';
import { AVISO_AO_PARTICIPAR, podeParticipar, podeSair } from '../dominio/desafios';
import { espaco } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { textoDoErro } from '../ui/erros';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro, Vazio } from '../ui/Estados';
import { Grade } from '../ui/Grade';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { useCarregar } from '../ui/useCarregar';

/** Aba "Desafios" do aluno: entrar e sair são escolhas dele, sempre com a confirmação na tela. */
export function DesafiosDoAluno() {
  const { avisar } = useAviso();
  const lista = useCarregar('desafios-do-aluno', () => listarDesafiosDoAluno());
  const [pedido, setPedido] = useState<{ desafio: Desafio; sair: boolean } | null>(null);
  const [enviando, setEnviando] = useState(false);

  const confirmar = async () => {
    if (!pedido) return;
    setEnviando(true);
    try {
      await (pedido.sair ? sairDoDesafio : participarDoDesafio)(pedido.desafio.id);
      avisar(pedido.sair ? 'Você saiu do desafio.' : 'Você está no desafio.', 'sucesso');
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    }
    setEnviando(false);
    setPedido(null);
    lista.recarregar();
  };

  if (lista.erro) return <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} />;
  if (!lista.dados) return <Esqueleto />;
  if (!lista.dados.length) return <Vazio texto="Nenhum desafio por enquanto. Quando o seu treinador publicar um, ele aparece aqui." />;

  return (
    <View style={estilos.blocos}>
      <Grade gap={espaco(2)} alinhar="inicio">
        {lista.dados.map((d) => (
          <CartaoDoDesafio key={d.id} desafio={d} acoes={podeParticipar(d) || podeSair(d) ? (
            <LinhaDeAcoes>
              {podeParticipar(d)
                ? <Botao rotulo="Participar" tipo="primario" aoTocar={() => setPedido({ desafio: d, sair: false })} />
                : <Botao rotulo="Sair do desafio" tipo="secundario" aoTocar={() => setPedido({ desafio: d, sair: true })} />}
            </LinhaDeAcoes>
          ) : undefined} />
        ))}
      </Grade>
      <PainelConfirmacao
        visivel={!!pedido}
        titulo={pedido?.sair ? 'Sair do desafio?' : 'Participar do desafio?'}
        mensagem={pedido?.sair ? 'Você some do placar. Se entrar de novo, só contam os treinos a partir do novo dia.' : AVISO_AO_PARTICIPAR}
        rotuloConfirmar={pedido?.sair ? 'Sair do desafio' : 'Participar'}
        perigo={pedido?.sair}
        carregando={enviando}
        aoConfirmar={() => void confirmar()}
        aoCancelar={() => setPedido(null)}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(3) },
});
