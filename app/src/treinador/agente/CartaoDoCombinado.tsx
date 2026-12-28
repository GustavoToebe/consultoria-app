import type { Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { guardarCombinado } from '../../api/rotas';
import { podeVerPreferencias, type MensagemNaTela } from '../../dominio/agente';
import { recusaDoCombinado, TITULOS_DAS_SECOES } from '../../dominio/comoEuTrabalho';
import { caminhoDoItem } from '../../dominio/rotasDasConfiguracoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { fontes } from '../../tema/tokens';
import { elementoDaWeb } from '../../ui/Balao';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { focarNaConversa, ID_DO_CAMPO, useAgente, useDesligou } from './agente';
import { useIrPara } from './useIrPara';

const SEM_INTERNET = 'Sem internet: guardar precisa de conexão.';
const COMO_EU_TRABALHO = `${caminhoDoItem('assistente-de-ia')}?aba=trabalho` as Href;

/** A correção da pessoa vira combinado só com o toque dela (o servidor nunca grava sozinho); "Agora não" tira o cartão da conversa. */
export function CartaoDoCombinado({ mensagemId, combinado: c }: { mensagemId: string; combinado: NonNullable<MensagemNaTela['combinado']> }) {
  const agente = useAgente()!;
  const desligou = useDesligou();
  const { offline, pode } = useSessao();
  const irPara = useIrPara();
  const [guardando, setGuardando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const cartao = useRef<View>(null);
  if (c.situacao === 'DISPENSADO') return null;
  const guardado = c.situacao === 'GUARDADO';

  const guardar = async () => {
    if (guardando) return;
    setGuardando(true);
    setErro(null);
    try {
      await guardarCombinado({ secao: c.secao, texto: c.texto });
      agente.resolverCombinado(mensagemId, 'GUARDADO');
      // Os botões deram lugar ao "Guardado": o foco fica no cartão.
      if (Platform.OS === 'web') setTimeout(() => { if (document.activeElement === document.body) elementoDaWeb(cartao.current)?.focus(); }, 50);
    } catch (e) {
      if (!desligou(e)) setErro(recusaDoCombinado(codigoApi(e), textoDoErro(e)));
    } finally {
      setGuardando(false);
    }
  };
  const dispensar = () => { agente.resolverCombinado(mensagemId, 'DISPENSADO'); focarNaConversa(ID_DO_CAMPO); };

  return (
    <View ref={cartao} tabIndex={Platform.OS === 'web' ? -1 : undefined} role="group" aria-label="Guardar isso?" testID="combinado-do-agente">
      <Cartao titulo="Guardar isso?" nivel={3} aoLadoDoTitulo={guardado ? <Selo texto="Guardado" tipo="sucesso" /> : undefined}>
        <Texto style={estilos.texto}>{c.texto}</Texto>
        <Texto variante="suave">{guardado ? 'Está em' : 'Vai para'} Como eu trabalho › {TITULOS_DAS_SECOES[c.secao]} e vale para toda a equipe.</Texto>
        {erro ? <MensagemDeErro erro={erro} /> : null}
        {!guardado ? (
          <LinhaDeAcoes>
            <Botao rotulo="Guardar" tamanho="pequeno" carregando={guardando} desabilitado={offline} motivo={SEM_INTERNET} aoTocar={() => void guardar()} />
            <Botao rotulo="Agora não" tipo="fantasma" tamanho="pequeno" desabilitado={guardando} aoTocar={dispensar} />
          </LinhaDeAcoes>
        ) : podeVerPreferencias(pode) ? <Botao rotulo="Ver em Como eu trabalho" tipo="secundario" tamanho="pequeno" aoTocar={() => irPara(COMO_EU_TRABALHO)} /> : null}
      </Cartao>
    </View>
  );
}

const estilos = StyleSheet.create({ texto: { fontFamily: fontes.semi } });
