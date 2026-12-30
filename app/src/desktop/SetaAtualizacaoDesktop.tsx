import { ArrowDownToLine } from 'lucide-react-native';
import { useEffect, useId, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { AnelProgresso } from '../ui/AnelProgresso';
import { useAviso } from '../ui/Aviso';
import { BalaoAncorado, DicaEscura, elementoDaWeb, foraDe, useDicaDePassar } from '../ui/Balao';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { sobre } from '../ui/sobre';
import { useTabEntreGatilhoEBalao } from '../ui/tabDoBalao';
import { Texto } from '../ui/Texto';
import { TextoFormatado } from '../ui/TextoFormatado';
import { useTeclado } from '../ui/usoWeb';
import {
  definirInstalarAoSair,
  instalarAgora,
  temVersaoPronta,
  textoDoDownload,
  useAtualizacaoDesktop,
  type EstadoAtualizacao,
} from './estadoDaAtualizacao';

/**
 * Atualização na barra de cima, só na janela principal: baixando, a seta neutra com o progresso em volta; pronta, a seta
 * verde, que abre o painel de instalar. Sem versão nova não desenha nada. Falha e impedimento são da faixa
 * (`AtualizacaoDesktop`).
 */
export function SetaAtualizacaoDesktop() {
  const { estado, principal } = useAtualizacaoDesktop();
  if (!principal || !estado || !(estado.fase === 'baixando' || temVersaoPronta(estado))) return null;
  return <Seta estado={estado} />;
}

function Seta({ estado }: { estado: EstadoAtualizacao }) {
  const { cores } = useTema();
  const pronta = estado.fase !== 'baixando';
  const versao = estado.novaVersao ?? 'nova';
  return (
    <View style={estilos.lugar}>
      {/* Montada desde o download: o leitor de tela só anuncia o que muda dentro dela. */}
      <Texto role="status" aria-live="polite" style={estilos.soParaLeitor}>
        {pronta ? `Versão ${versao} pronta para instalar.` : ''}
      </Texto>
      {pronta ? <SetaPronta estado={estado} versao={versao} /> : <SetaBaixando estado={estado} cor={cores.textoSuave} />}
    </View>
  );
}

function SetaBaixando({ estado, cor }: { estado: EstadoAtualizacao; cor: string }) {
  const { cores } = useTema();
  const caixa = useRef<View>(null);
  const dica = useDicaDePassar(true);
  const { baixado = 0, total } = estado.progresso ?? {};
  return (
    <View ref={caixa} testID="seta-baixando" style={estilos.botao} onPointerEnter={dica.entrar} onPointerLeave={dica.sair}>
      <AnelProgresso proporcao={total ? baixado / total : 0} rotulo={`Baixando a versão ${estado.novaVersao ?? 'nova'}`}
        tamanho={26} espessura={2} cor={cores.texto} trilho={cores.borda} />
      <View style={estilos.noMeio} aria-hidden pointerEvents="none">
        <ArrowDownToLine size={12} color={cor} strokeWidth={2.2} />
      </View>
      {dica.aberta ? <DicaEscura ancora={caixa} texto={textoDoDownload(estado)} aoEntrar={dica.ficar} aoSair={dica.sair} /> : null}
    </View>
  );
}

function SetaPronta({ estado, versao }: { estado: EstadoAtualizacao; versao: string }) {
  const { cores, bordas } = useTema();
  const { avisar } = useAviso();
  const botao = useRef<View>(null);
  const painel = useRef<View>(null);
  const dialogo = useRef<View>(null);
  const [pedido, setPedido] = useState(false);
  const [notasAbertas, setNotasAbertas] = useState(false);
  const dica = useDicaDePassar(true);
  const titulo = useId();
  // Começou a instalar (por aqui ou pela tela Sobre): o painel sai de baixo do bloqueio.
  const aberto = pedido && estado.fase === 'pronta';

  /** O foco volta à seta antes de abrir folha ou bloqueio: é para ela que os dois devolvem ao fechar. */
  const fechar = (devolverFoco = true) => {
    setPedido(false);
    if (devolverFoco) botao.current?.focus();
  };
  useTeclado(aberto, ({ key }) => {
    if (key !== 'Escape') return false;
    fechar();
    return true;
  });
  useTabEntreGatilhoEBalao(aberto, botao, painel, () => setPedido(false));
  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e: MouseEvent) => {
      if (foraDe(e.target, botao.current, painel.current)) setPedido(false);
    };
    document.addEventListener('mousedown', fora);
    // O balão mora num portal: o foco entra depois de ele existir.
    const entrar = setTimeout(() => elementoDaWeb(dialogo.current)?.focus({ preventScroll: true }), 0);
    return () => {
      document.removeEventListener('mousedown', fora);
      clearTimeout(entrar);
    };
  }, [aberto]);

  const instalarAoSair = () => {
    fechar();
    void definirInstalarAoSair(true).then(
      () => avisar(`A versão ${versao} entra quando você sair do Overtraining.`, 'sucesso'),
      () => avisar('Não deu para guardar a escolha neste computador. Tente de novo.', 'perigo'),
    );
  };

  return (
    <>
      <Pressable
        ref={botao}
        testID="seta-atualizacao"
        accessibilityRole="button"
        accessibilityLabel={`Versão ${versao} pronta para instalar`}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        onHoverIn={dica.entrar}
        onHoverOut={dica.sair}
        onFocus={dica.focar}
        onBlur={dica.desfocar}
        onPress={() => setPedido(!aberto)}
        style={(e) => [estilos.botao, (aberto || sobre(e)) && { backgroundColor: cores.sobre }]}
      >
        <ArrowDownToLine size={16} color={cores.sucesso} strokeWidth={2.4} />
      </Pressable>
      {dica.aberta && !aberto ? (
        <DicaEscura ancora={botao} texto={`Versão ${versao} pronta para instalar`} aoEntrar={dica.ficar} aoSair={dica.sair} testID="dica-da-seta" />
      ) : null}
      {aberto ? (
        <BalaoAncorado ancora={botao} balaoRef={painel} largura={320}>
          <View ref={dialogo} testID="painel-atualizacao" role="dialog" aria-labelledby={titulo} tabIndex={-1}
            style={[estilos.painel, { backgroundColor: cores.superficie, borderColor: cores.divisor, borderWidth: bordas.bloco }, SEM_ANEL]}>
            <View style={estilos.textos}>
              <Texto variante="bloco" nivel={2} id={titulo}>{`Versão ${versao} pronta`}</Texto>
              <Texto variante="pequeno" cor={cores.textoSuave}>
                {estado.instalarAoSair ? 'Entra quando você sair do Overtraining.' : 'Leva poucos segundos e o app abre de novo.'}
              </Texto>
            </View>
            <Botao rotulo="Reiniciar e atualizar" cheio testID="seta-instalar" aoTocar={() => { fechar(); void instalarAgora(); }} />
            {estado.notas || !estado.instalarAoSair ? (
              <View style={estilos.linha}>
                {estado.notas ? (
                  <Botao rotulo="Ver novidades" tipo="secundario" cheio style={estilos.metade}
                    aoTocar={() => { fechar(); setNotasAbertas(true); }} />
                ) : null}
                {!estado.instalarAoSair ? (
                  <Botao rotulo="Instalar ao sair" tipo="secundario" cheio style={estilos.metade} aoTocar={instalarAoSair} />
                ) : null}
              </View>
            ) : null}
          </View>
        </BalaoAncorado>
      ) : null}
      <Folha visivel={notasAbertas} titulo={`Novidades da versão ${versao}`} aoFechar={() => setNotasAbertas(false)}>
        <TextoFormatado texto={estado.notas} />
      </Folha>
    </>
  );
}

// O foco entra no painel só para o leitor de tela dizer o título; quem mostra o anel são os botões. Em linha, para valer
// por cima do `:focus-visible` do `global.css`.
const SEM_ANEL: ViewStyle = { outlineWidth: 0 };

const estilos = StyleSheet.create({
  lugar: { flexShrink: 0, marginRight: 4 },
  botao: { width: 28, height: 28, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  noMeio: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  painel: { borderRadius: RAIO, padding: espaco(2), gap: espaco(1) },
  textos: { gap: espaco(0.5), marginBottom: espaco(0.5) },
  linha: { flexDirection: 'row', gap: espaco(1) },
  metade: { flex: 1, paddingHorizontal: espaco(1) },
});
