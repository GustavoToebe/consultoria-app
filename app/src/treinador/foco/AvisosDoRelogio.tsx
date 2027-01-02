import { router, usePathname } from 'expo-router';
import { AlarmClock, BellOff, CircleCheck, type LucideIcon } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeIso } from '../../aluno/useDiaDeHoje';
import { acompanharRelogio, useRelogio } from '../../desktop/relogioDesktop';
import { plural } from '../../dominio/formatos';
import { tituloDoPerdido, tituloDoToque } from '../../dominio/relogio';
import { ehDesktop } from '../../plataforma/ambiente';
import { lerComputadorCompartilhadoDesktop, useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CamadaDoAviso } from '../../ui/camadaDoAviso';
import { Flutuante } from '../../ui/Flutuante';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useAgirNoRelogio } from './useAgirNoRelogio';

/**
 * Abre o relógio de quem entrou e mostra, em qualquer tela e em todas as janelas, o que toca agora, o que não tocou e o fim da
 * sessão de foco. Montado no layout do treinador; fora do app de computador e no suporte não faz nada.
 */
export function AvisosDoRelogio() {
  const { usuario, marca, suporte } = useSessao();
  const usuarioId = ehDesktop() && !suporte ? usuario?.id : undefined;
  // A mesma conta do banco local (`contaDoBanco`, no `SessaoProvider`).
  const consultoriaId = marca?.id?.trim() || usuarioId;
  useEffect(() => (usuarioId && consultoriaId
    ? acompanharRelogio({ usuarioId, consultoriaId }, lerComputadorCompartilhadoDesktop) : undefined), [usuarioId, consultoriaId]);
  return usuarioId ? <Cartoes /> : null;
}

function Cartoes() {
  const { visao } = useRelogio();
  const agir = useAgirNoRelogio();
  const hoje = useHojeIso();
  const noFoco = usePathname() === '/treinador/foco';
  const { width, height } = useWindowDimensions();
  const { tocando = [], perdidos = [], foco = null, avisos = [] } = visao ?? {};
  const acabou = !noFoco && (foco?.fase === 'FIM_DO_FOCO' || foco?.fase === 'FIM_DA_PAUSA') ? foco : null;
  if (!tocando.length && !perdidos.length && !acabou) return null;
  return (
    <CamadaDoAviso>
      {/* Na janela estreita sobe, para não cobrir o aviso curto do rodapé (centro, até 520 px). */}
      <View pointerEvents="box-none" style={[estilos.camada, { bottom: espaco(width >= 1360 ? 3 : 18), maxHeight: height - espaco(24) }]}>
        <ScrollView style={estilos.rolagem} contentContainerStyle={estilos.lista}>
          {tocando.map((t) => (
            <Cartaozinho key={t.id} Icone={AlarmClock} titulo={tituloDoToque(t)} texto={t.nome}>
              <Botao rotulo="Parar" rotuloAcessivel={`Parar: ${tituloDoToque(t)}`} aoTocar={() => void agir({ tipo: 'PARAR', id: t.id })} />
              {t.tipo === 'ALARME' ? <Botao rotulo="Adiar 5 min" rotuloAcessivel={`Adiar 5 min: ${tituloDoToque(t)}`} tipo="secundario" aoTocar={() => void agir({ tipo: 'ADIAR', id: t.id })} /> : null}
            </Cartaozinho>
          ))}
          {acabou ? (
            <Cartaozinho Icone={CircleCheck} titulo={acabou.fase === 'FIM_DO_FOCO' ? 'Sessão de foco concluída' : 'A pausa acabou'}
              texto={acabou.fase === 'FIM_DO_FOCO' ? [`${acabou.minutos} min de foco.`, avisos.length ? `${plural(avisos.length, 'aviso chegou', 'avisos chegaram')} nesse tempo.` : null].filter(Boolean).join(' ') : undefined}>
              <Botao rotulo="Abrir o Foco" aoTocar={() => router.navigate('/treinador/foco')} />
              <Botao rotulo="Encerrar" rotuloAcessivel="Encerrar a sessão de foco" tipo="secundario" aoTocar={() => void agir({ tipo: 'FOCO_ENCERRAR' })} />
            </Cartaozinho>
          ) : null}
          {perdidos.length ? (
            <Cartaozinho Icone={BellOff} titulo={perdidos.length === 1 ? tituloDoPerdido(perdidos[0], hoje) : `${perdidos.length} avisos não tocaram`}
              texto={`${perdidos.length === 1 && perdidos[0].nome ? `${perdidos[0].nome}. ` : ''}O computador estava suspenso ou com o Overtraining fechado.`}
              itens={perdidos.length > 1 ? perdidos.map((p) => ({ id: p.id, texto: [tituloDoPerdido(p, hoje), p.nome].filter(Boolean).join(' · ') })) : undefined}>
              <Botao rotulo="Entendi" tipo="secundario" aoTocar={() => void agir({ tipo: 'PERDIDOS_FECHAR' })} />
            </Cartaozinho>
          ) : null}
        </ScrollView>
      </View>
    </CamadaDoAviso>
  );
}

/** `role="alert"`: o leitor de tela anuncia ao aparecer e o foco fica onde a pessoa está. */
function Cartaozinho({ Icone, titulo, texto, itens, children }: { Icone: LucideIcon; titulo: string; texto?: string; itens?: { id: string; texto: string }[]; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <Flutuante role="alert" testID="aviso-do-relogio" style={[estilos.cartao, { backgroundColor: cores.superficie2, borderColor: cores.bordaCampo }]}>
      <View style={estilos.linha}>
        <View style={estilos.icone}><Icone size={20} color={cores.texto} strokeWidth={2} aria-hidden /></View>
        <View style={estilos.textos}>
          <Texto variante="subtitulo">{titulo}</Texto>
          {texto ? <Texto variante="suave">{texto}</Texto> : null}
          {itens?.map((i) => <Texto key={i.id} variante="suave" cor={cores.texto}>{i.texto}</Texto>)}
        </View>
      </View>
      <LinhaDeAcoes alinhar="fim">{children}</LinhaDeAcoes>
    </Flutuante>
  );
}

const estilos = StyleSheet.create({
  camada: { position: 'absolute', right: espaco(3), left: espaco(2), alignItems: 'flex-end', zIndex: 101 },
  rolagem: { width: '100%', maxWidth: 380, flexGrow: 0, pointerEvents: 'auto' },
  lista: { gap: espaco(1) },
  cartao: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1.5) },
  linha: { flexDirection: 'row', gap: espaco(1.5) },
  icone: { paddingTop: 1 },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.5) },
});
