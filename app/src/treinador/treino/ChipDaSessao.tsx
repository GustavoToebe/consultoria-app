import { BedDouble, Dumbbell, Footprints, Layers, type LucideIcon } from 'lucide-react-native';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { TipoSessao } from '../../api/tipos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../../tema/tokens';
import { elementoDaWeb } from '../../ui/FaixaRolavel';
import { RECUO_DA_ALCA } from '../../ui/medidasDaAlca';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** Ícone da sessão pelo tipo (o mesmo nas abas do editor e nos atalhos da "Prescrição no envio"). */
export const ICONE_DA_SESSAO: Record<TipoSessao, LucideIcon> = {
  TREINO: Dumbbell,
  DESCANSO_ATIVO: Footprints,
  DESCANSO: BedDouble,
  // Ícone próprio: o "+" confundia o chip de acessórios com o de adicionar sessão.
  ACESSORIOS: Layers,
};

interface Props {
  Icone: LucideIcon;
  /** Texto de apoio antes do nome ("Seg", "07:00"); secundário. */
  apoio?: string | null;
  nome: string;
  /** Na caixinha depois do nome (exercícios, kcal, itens); sem ela, nada. */
  contagem?: string | number | null;
  /** Destaque da cor de ação: a aba aberta (editor) ou o bloco à vista (prescrição). */
  ativo: boolean;
  /** Dia de descanso/folga: tudo em texto secundário. */
  apagado?: boolean;
  /** Ponto vermelho (sessão com erro de validação). */
  erro?: boolean;
  /** `tab` nas abas do editor; `button` nos atalhos (a faixa anda pelos `[role=button]`), com `aria-current` no ativo. */
  papel: 'tab' | 'button';
  rotuloAcessivel: string;
  /** Dica do mouse (web). */
  dica?: string;
  /** Deixa à esquerda o lugar da alça do `ChipArrastavel` e aperta o recuo do fim, para o nome não perder largura. */
  comAlca?: boolean;
  aoTocar: () => void;
}

/**
 * O chip das abas de sessão do editor de treino (proposta de 27/11), também usado nos atalhos da "Prescrição no envio"
 * (`docs/planos/chips-prescricao-no-envio.md`): ícone + apoio (secundário) + nome (pleno) + contagem na caixinha. Ativo:
 * `acaoSuave` com contorno `acao`. Apagado (descanso): tudo em texto secundário.
 */
export function ChipDaSessao({ Icone, apoio, nome, contagem, ativo, apagado = false, erro = false, papel, rotuloAcessivel, dica, comAlca = false, aoTocar }: Props) {
  const { cores } = useTema();
  // Ativo: tudo pleno. Inativo: o nome pleno e o resto secundário; o apagado todo em secundário.
  const corDoNome = ativo || !apagado ? cores.texto : cores.textoSuave;
  const corDeApoio = ativo ? cores.texto : cores.textoSuave;
  const estado = papel === 'tab'
    // No RN-web o `accessibilityState.selected` não vira atributo: sem o `aria-selected` o leitor de tela não sabe qual sessão está aberta.
    ? { accessibilityState: { selected: ativo }, 'aria-selected': ativo }
    : Platform.OS === 'web' && ativo ? ({ 'aria-current': 'location' } as object) : null;
  return (
    <Pressable
      testID="chip-de-sessao"
      accessibilityRole={papel}
      {...estado}
      accessibilityLabel={rotuloAcessivel}
      ref={dica ? (no) => elementoDaWeb(no)?.setAttribute('title', dica) : undefined}
      onPress={aoTocar}
      style={(st) => [
        estilos.chip,
        comAlca ? estilos.comAlca : null,
        {
          backgroundColor: ativo ? cores.acaoSuave : sobre(st) ? cores.sobre : cores.superficie2,
          borderColor: ativo ? cores.acao : cores.borda,
          boxShadow: ativo ? `0px 0px 0px 3px ${cores.acaoSuave}` : undefined,
        },
      ]}>
      <Icone size={16} color={corDeApoio} strokeWidth={2} />
      {apoio ? <Texto style={[estilos.apoio, { color: corDeApoio }]}>{apoio}</Texto> : null}
      <Texto numberOfLines={1} style={[apagado ? estilos.apoio : estilos.nome, estilos.encolhe, { color: corDoNome }]}>{nome}</Texto>
      {/* A contagem: caixinha com a borda na cor do texto de apoio (o mesmo par de contraste). */}
      {contagem == null ? null : (
        <View style={[estilos.contagem, { borderColor: corDeApoio }]} accessible={false}>
          <Texto numerico style={[estilos.numero, { color: corDeApoio }]}>{contagem}</Texto>
        </View>
      )}
      {erro ? <View style={[estilos.ponto, { backgroundColor: cores.perigo, borderColor: ativo ? cores.acaoSuave : cores.superficie2 }]} /> : null}
    </Pressable>
  );
}

/** Estilos do chip, também para o "+ Sessão" do editor (que tem o mesmo formato). */
export const estilosDoChip = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(0.75),
    minHeight: ALVO_TOQUE,
    maxWidth: '100%',
    paddingHorizontal: espaco(1.5),
    borderRadius: RAIO,
    borderWidth: 1,
  },
  comAlca: { paddingLeft: RECUO_DA_ALCA, paddingRight: espaco(1) },
  apoio: { fontFamily: fontes.normal, fontSize: 14 },
  nome: { fontFamily: fontes.semi, fontSize: 14 },
  // Nome muito longo: reticências dentro do chip em vez de empurrar a contagem para fora (o nome inteiro vai ao leitor de tela).
  encolhe: { flexShrink: 1 },
  contagem: { minWidth: 22, paddingHorizontal: 5, borderWidth: 1, borderRadius: 6, alignItems: 'center' },
  numero: { fontFamily: fontes.semi, fontSize: 12, lineHeight: 18 },
  ponto: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5 },
});
const estilos = estilosDoChip;
