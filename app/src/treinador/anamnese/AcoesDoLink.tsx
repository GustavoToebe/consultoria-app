import { Copy } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { DICA_DO_LINK_NOVO, MOTIVO_SEM_TELEFONE_DA_ANAMNESE, ROTULO_COPIAR_LINK, ROTULO_ENVIAR_NO_WHATSAPP } from '../../dominio/anamnese';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { Texto } from '../../ui/Texto';
import { useTeclado } from '../../ui/usoWeb';

/** Largura de cada botão quando ficam na linha: os dois do mesmo tamanho ("Enviar no WhatsApp" é o mais largo). */
const LARGURA_DO_BOTAO = 184;

/**
 * "Copiar link" e "Enviar no WhatsApp" da anamnese aguardando (15/12): do mesmo tamanho, lado a lado. Cada toque gera um
 * link novo na API, e isso fica na dica dos dois (não numa frase solta embaixo); o toque confirma com um aviso. Sem
 * telefone, o WhatsApp fica desabilitado com o motivo na dica. A dica é só visual: o aviso entra no nome acessível dos dois. `encher`: dividem a largura (segunda linha no estreito, modal).
 */
export function AcoesDoLink({ renovando, semTelefone, aoCopiar, aoEnviar, encher }: {
  renovando: 'copiar' | 'whatsapp' | null; semTelefone: boolean; aoCopiar: () => void; aoEnviar: () => void; encher?: boolean;
}) {
  const { fatorTexto } = useTema();
  const largura = encher ? estilos.metade : { width: escalar(LARGURA_DO_BOTAO, fatorTexto) };
  const whatsappDesabilitado = semTelefone || renovando !== null;
  const motivoDoWhatsapp = semTelefone ? MOTIVO_SEM_TELEFONE_DA_ANAMNESE : 'Aguarde.';
  return (
    <View style={estilos.acoes} testID="acoes-do-link">
      <View style={largura}>
        <DicaDaAcao>
          <Botao rotulo={ROTULO_COPIAR_LINK} rotuloAcessivel={`${ROTULO_COPIAR_LINK}: ${DICA_DO_LINK_NOVO.toLowerCase()}`} tipo="secundario" tamanho="pequeno" Icone={Copy} cheio carregando={renovando === 'copiar'}
            desabilitado={renovando !== null} motivo="Aguarde." aoTocar={aoCopiar} />
        </DicaDaAcao>
      </View>
      <View style={largura}>
        {whatsappDesabilitado ? (
          <DicaDoBotao rotulo={ROTULO_ENVIAR_NO_WHATSAPP} motivo={motivoDoWhatsapp}>
            {(motivoNoBotao) => <Botao rotulo={ROTULO_ENVIAR_NO_WHATSAPP} tipo="secundario" tamanho="pequeno" Icone={iconeWhatsApp(!semTelefone)} cheio
              carregando={renovando === 'whatsapp'} desabilitado motivo={motivoNoBotao} aoTocar={aoEnviar} />}
          </DicaDoBotao>
        ) : (
          <DicaDaAcao>
            <Botao rotulo={ROTULO_ENVIAR_NO_WHATSAPP} rotuloAcessivel={`${ROTULO_ENVIAR_NO_WHATSAPP}: ${DICA_DO_LINK_NOVO.toLowerCase()}`} tipo="secundario" tamanho="pequeno"
              Icone={iconeWhatsApp(true)} cheio aoTocar={aoEnviar} />
          </DicaDaAcao>
        )}
      </View>
    </View>
  );
}

/**
 * A dica de um botão habilitado (o `ui/DicaDoBotao` é só do desabilitado): abre com o mouse em cima e no foco do botão,
 * fecha ao sair e com o Esc. Só na web com o menu lateral (768 px), como a outra; abaixo disso o aviso depois do toque basta.
 * shortcut: mora aqui porque só a anamnese usa; virar peça de `ui/` (ou um modo do `DicaDoBotao`) quando outra tela precisar.
 */
function DicaDaAcao({ children }: { children: ReactNode }) {
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const comDica = Platform.OS === 'web' && width >= LARGURA_MENU_LATERAL;
  const [mouse, setMouse] = useState(false);
  const [foco, setFoco] = useState(false);
  const [dispensada, setDispensada] = useState(false);
  const aberta = comDica && (mouse || foco) && !dispensada;
  useTeclado(aberta, ({ key }) => {
    if (key === 'Escape') setDispensada(true);
  });
  if (!comDica) return <>{children}</>;
  return (
    <View
      style={[estilos.envolve, aberta ? estilos.porCima : null]}
      onFocus={() => { setDispensada(false); setFoco(true); }}
      onBlur={() => setFoco(false)}
      {...{
        onPointerEnter: (e: { nativeEvent: { pointerType?: string } }) => {
          if (e.nativeEvent.pointerType !== 'mouse') return;
          setDispensada(false);
          setMouse(true);
        },
        onPointerLeave: () => setMouse(false),
      }}>
      {children}
      {aberta ? (
        <View aria-hidden pointerEvents="box-none" style={estilos.lugarDaDica} testID="dica-do-link">
          <View style={estilos.vao}>
            <View style={[estilos.dica, { backgroundColor: cores.texto }]}>
              <Texto style={[estilos.textoDaDica, { color: cores.fundo }]}>{DICA_DO_LINK_NOVO}</Texto>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  acoes: { flexDirection: 'row', gap: espaco(1), flexWrap: 'wrap' },
  metade: { flexGrow: 1, flexBasis: 0, minWidth: 140 },
  envolve: { position: 'relative' },
  porCima: { zIndex: 10 },
  // Mesmo desenho da dica do `ui/DicaDoBotao`: fundo `texto`, letra `fundo`, colada sob o botão e alinhada à direita.
  lugarDaDica: { position: 'absolute', top: '100%', right: 0, alignItems: 'flex-end', width: 264 },
  vao: { paddingTop: espaco(0.5) },
  dica: { paddingHorizontal: espaco(1), paddingVertical: espaco(0.5), borderRadius: RAIO_CONTROLE, maxWidth: 264 },
  textoDaDica: { fontFamily: fontes.medio, fontSize: 13, lineHeight: 18 },
});
