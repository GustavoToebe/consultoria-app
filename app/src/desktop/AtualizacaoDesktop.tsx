import { CircleArrowUp, TriangleAlert } from 'lucide-react-native';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ehDesktop } from '../plataforma/ambiente';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO, VEU } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { Texto } from '../ui/Texto';
import { TextoFormatado } from '../ui/TextoFormatado';
import {
  adiarAtualizacao,
  avisarSaidaImpedida,
  avisoDaFaixa,
  definirInstalarAoSair,
  instalarAgora,
  procurarAtualizacao,
  temVersaoPronta,
  textoDoDownload,
  useAtualizacaoDesktop,
  type RetratoAtualizacao,
} from './estadoDaAtualizacao';
import { emQuadro, ligarAtualizacao } from './prepararJanela';

/**
 * Atualização do aplicativo desktop, na raiz de toda janela: responde ao pedido de preparo, bloqueia a edição enquanto a
 * versão nova entra e, na janela principal, mostra a faixa de aviso. Fora do desktop não desenha nada.
 */
export function AtualizacaoDesktop() {
  useEffect(() => ligarAtualizacao(), []);
  if (!ehDesktop() || emQuadro()) return null;
  return <Atualizacao />;
}

function Atualizacao() {
  const retrato = useAtualizacaoDesktop();
  return (
    <>
      <Faixa retrato={retrato} />
      {retrato.bloqueada ? <Bloqueio retrato={retrato} /> : null}
    </>
  );
}

/** No fluxo, no pé da janela: não cobre botão de salvar nem empurra o que está sendo lido. */
function Faixa({ retrato }: { retrato: RetratoAtualizacao }) {
  const { cores, bordas } = useTema();
  const { avisar } = useAviso();
  const [notasAbertas, setNotasAbertas] = useState(false);
  const { estado, principal, procurando } = retrato;
  const aviso = avisoDaFaixa(retrato);

  const instalarAoSair = () => {
    void definirInstalarAoSair(true)
      .then(() => {
        void adiarAtualizacao();
        avisar(`A versão ${estado?.novaVersao ?? 'nova'} entra quando você sair do Overtraining.`, 'sucesso');
      })
      .catch(() => avisar('Não deu para guardar a escolha neste computador. Tente de novo.', 'perigo'));
  };
  const adiar = () => {
    if (retrato.saidaImpedida) return avisarSaidaImpedida(null);
    void adiarAtualizacao();
    if (estado?.fase === 'pronta') avisar('Quando quiser instalar, abra Sobre o Overtraining Desktop.');
  };

  const Icone = aviso?.atencao ? TriangleAlert : CircleArrowUp;
  // Saindo ou com a saída segurada, a faixa não é sobre atualização: não leva os botões dela.
  const daAtualizacao = principal && !retrato.saidaImpedida && !retrato.fechando;
  const fase = principal ? estado?.fase : undefined;
  const pronta = daAtualizacao && temVersaoPronta(estado);
  const baixando = fase === 'baixando';
  return (
    <>
      {/* Região viva sempre montada: o leitor de tela só anuncia o que muda dentro dela. */}
      <View role="status" aria-live="polite">
        {aviso ? (
          <View
            testID="faixa-atualizacao-desktop"
            style={[
              estilos.faixa,
              {
                backgroundColor: aviso.atencao ? cores.atencaoSuave : cores.superficie,
                borderTopColor: aviso.atencao ? cores.atencao : cores.divisor,
                borderTopWidth: bordas.bloco,
              },
            ]}
          >
            {retrato.fechando ? (
              <ActivityIndicator size="small" color={cores.textoSuave} />
            ) : (
              <Icone size={18} color={aviso.atencao ? cores.atencao : cores.textoSuave} strokeWidth={2} aria-hidden />
            )}
            <View style={estilos.textos}>
              <Texto variante="pequeno" cor={cores.texto} style={estilos.principal}>{aviso.texto}</Texto>
              {aviso.detalhe ? <Texto variante="pequeno" cor={cores.texto}>{aviso.detalhe}</Texto> : null}
              {baixando && estado ? <Texto variante="pequeno" cor={cores.texto} aria-live="off">{textoDoDownload(estado)}</Texto> : null}
            </View>
            <View style={estilos.acoes}>
              {pronta && estado?.notas ? (
                <Botao rotulo="Ver novidades" tipo="fantasma" tamanho="pequeno" aoTocar={() => setNotasAbertas(true)} />
              ) : null}
              {aviso.rotuloAdiar ? <Botao rotulo={aviso.rotuloAdiar} tipo="fantasma" tamanho="pequeno" aoTocar={adiar} /> : null}
              {pronta && !estado?.instalarAoSair ? (
                <Botao rotulo="Instalar ao sair" tipo="secundario" tamanho="pequeno" aoTocar={instalarAoSair} />
              ) : null}
              {pronta ? (
                <Botao rotulo="Reiniciar e atualizar" tamanho="pequeno" aoTocar={() => void instalarAgora()} testID="faixa-instalar" />
              ) : daAtualizacao && !baixando ? (
                <Botao
                  rotulo="Procurar atualização"
                  tamanho="pequeno"
                  carregando={procurando || fase === 'verificando'}
                  aoTocar={() => void procurarAtualizacao()}
                />
              ) : null}
            </View>
          </View>
        ) : null}
      </View>
      <Folha visivel={notasAbertas} titulo={`Novidades da versão ${estado?.novaVersao ?? 'nova'}`} aoFechar={() => setNotasAbertas(false)}>
        <TextoFormatado texto={estado?.notas} />
      </Folha>
    </>
  );
}

const TECLAS_DO_DIALOGO = ['Tab', 'Enter', ' '];

/**
 * `<dialog>` modal do navegador: fica por cima de folha, menu e confirmação abertos e deixa o resto da janela (painel
 * dividido incluído) sem clique, foco nem digitação, sem desmontar nada.
 */
function Bloqueio({ retrato: { estado, principal } }: { retrato: RetratoAtualizacao }) {
  const { cores, bordas } = useTema();
  const dialogo = useRef<HTMLDialogElement>(null);
  const titulo = useId();
  const texto = useId();
  const instalando = estado?.fase === 'instalando';
  const podeAdiar = principal && estado?.fase === 'preparando';
  const adiar = useRef<(() => void) | null>(null);
  useEffect(() => {
    adiar.current = podeAdiar ? () => void adiarAtualizacao() : null;
  });

  useLayoutEffect(() => {
    const aberto = dialogo.current;
    // `showModal` é o que bloqueia; sem ele (teste) o desenho fica igual.
    if (typeof aberto?.showModal !== 'function') return undefined;
    aberto.showModal();
    // O navegador deixa um segundo Esc fechar o `<dialog>` à força.
    const reabrir = () => {
      if (aberto.isConnected) aberto.showModal();
    };
    aberto.addEventListener('close', reabrir);
    // Antes dos atalhos do app, que ouvem na captura do `document`.
    const segurar = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (!TECLAS_DO_DIALOGO.includes(e.key)) e.preventDefault();
      if (e.key === 'Escape' && e.type === 'keydown') adiar.current?.();
    };
    window.addEventListener('keydown', segurar, true);
    window.addEventListener('keyup', segurar, true);
    return () => {
      window.removeEventListener('keydown', segurar, true);
      window.removeEventListener('keyup', segurar, true);
      aberto.removeEventListener('close', reabrir);
      aberto.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogo}
      role="alertdialog"
      aria-labelledby={titulo}
      aria-describedby={texto}
      data-testid="bloqueio-atualizacao-desktop"
      style={ESTILO_DO_DIALOGO}
    >
      <View style={[estilos.janela, { backgroundColor: cores.superficie, borderColor: cores.divisor, borderWidth: bordas.bloco }]}>
        <View style={estilos.linhaDoTitulo}>
          <ActivityIndicator size="small" color={cores.texto} />
          <Texto variante="bloco" nivel={2} id={titulo} style={estilos.titulo}>
            {instalando ? 'Instalando a versão nova' : 'Preparando a atualização'}
          </Texto>
        </View>
        <Texto variante="suave" id={texto}>
          {instalando
            ? 'O Overtraining vai fechar sozinho para terminar. Não desligue o computador.'
            : 'Conferindo se está tudo salvo em todas as janelas. Leva alguns segundos.'}
        </Texto>
        {podeAdiar ? (
          <View style={estilos.rodape}>
            <Botao rotulo="Adiar atualização" tipo="secundario" aoTocar={() => void adiarAtualizacao()} testID="bloqueio-adiar" />
          </View>
        ) : null}
      </View>
    </dialog>
  );
}

const ESTILO_DO_DIALOGO = {
  position: 'fixed',
  inset: 0,
  width: '100%',
  height: '100%',
  maxWidth: 'none',
  maxHeight: 'none',
  margin: 0,
  padding: espaco(2),
  border: 'none',
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: VEU,
  outline: 'none',
  // Uma confirmação aberta põe `pointer-events: none` no `body`.
  pointerEvents: 'auto',
} as const;

const estilos = StyleSheet.create({
  faixa: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: espaco(1.5),
    rowGap: espaco(0.5),
    paddingHorizontal: espaco(2),
    paddingVertical: espaco(0.5),
  },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 280, gap: 2 },
  principal: { fontFamily: fontes.medio },
  acoes: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1), marginLeft: 'auto' },
  janela: { width: '100%', maxWidth: 440, borderRadius: RAIO, padding: espaco(2.5), gap: espaco(1.5) },
  linhaDoTitulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25) },
  titulo: { flex: 1 },
  rodape: { flexDirection: 'row', justifyContent: 'flex-end' },
});
