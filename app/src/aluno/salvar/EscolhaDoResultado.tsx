import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { ToggleGroup, ToggleGroupItem } from '../../components/ui/toggle-group';
import type { ResultadoDoTreino } from '../../dominio/conclusaoDoTreino';
import { ROTULO_DO_RESULTADO } from '../../dominio/conclusaoNaTela';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { MensagemDeErro, useAnunciarErro } from '../../ui/Campo';
import { Texto } from '../../ui/Texto';

const OPCOES = ['COMPLETA', 'PARCIAL'] as const;
const ROTULO = 'Resultado';

interface Props {
  valor: ResultadoDoTreino;
  aoMudar: (valor: ResultadoDoTreino) => void;
  erro?: string;
}

/**
 * "Resultado: Fiz tudo / Fiz em parte" do Salvar treino (rodada 2 do APK, 01/12). O segmento neutro do `ui/Escolha` (o
 * escolhido sobe da trilha `superficie2` para o cartão branco, com contorno de 1 px) não se via no tema claro, ao sol, no
 * celular. Aqui a escolhida é a tonal de ação (a exceção da grade de opções, 4.1 do `docs/design-e-front.md`) com o
 * contorno CHEIO de 2 px em `acao` (≥ 4,7:1 contra a trilha em todas as paletas, `contrasteDoSalvar.test.ts`), ✓ e
 * rótulo em semibold na cor de ação: três sinais, nenhum só de cor. Teclado e leitor de tela como o `Escolha` (rádio).
 */
export function EscolhaDoResultado({ valor, aoMudar, erro }: Props) {
  const { cores } = useTema();
  useAnunciarErro(erro, ROTULO);
  return (
    <View style={[estilos.campo, erro ? { borderWidth: 1, borderColor: cores.perigo, borderRadius: RAIO, padding: espaco(1) } : null]} aria-invalid={!!erro}>
      <Texto variante="rotulo" cor={cores.texto}>{ROTULO}</Texto>
      <ToggleGroup type="single" role="radiogroup" accessibilityRole="radiogroup" accessibilityLabel={ROTULO} accessibilityHint={erro ?? undefined}
        // Tocar na já marcada (a sugestão) chega sem valor e também é escolha do aluno: fica ela.
        value={valor} onValueChange={(v) => aoMudar(v === 'COMPLETA' || v === 'PARCIAL' ? v : valor)}
        style={[estilos.trilha, { backgroundColor: cores.superficie2 }]}>
        {OPCOES.map((o) => {
          const ativo = o === valor;
          const cor = ativo ? cores.acao : cores.textoSuave;
          return (
            <ToggleGroupItem key={o} value={o} role="radio" accessibilityRole="radio" accessibilityLabel={ROTULO_DO_RESULTADO[o]}
              accessibilityState={{ checked: ativo }}
              // Contorno de 2 px sempre (transparente na outra): trocar a escolha não mexe no tamanho.
              style={[estilos.opcao, { backgroundColor: ativo ? cores.acaoSuave : 'transparent', borderColor: ativo ? cores.acao : 'transparent' }]}>
              {ativo ? <Check size={16} color={cor} strokeWidth={2.5} /> : null}
              <Texto style={[estilos.texto, { color: cor, fontFamily: ativo ? fontes.semi : fontes.medio }]}>{ROTULO_DO_RESULTADO[o]}</Texto>
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
      {erro ? <MensagemDeErro erro={erro} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espaco(0.5) },
  // A largura inline vence o `w-fit` que o grupo põe na web; os dois segmentos dividem a linha.
  trilha: { width: '100%', alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'stretch', gap: 2, padding: 3, borderRadius: RAIO_CONTROLE + 3 },
  opcao: {
    flexBasis: 0, flexGrow: 1, flexShrink: 1, minWidth: 0, height: 'auto', minHeight: ALVO_TOQUE,
    paddingHorizontal: espaco(0.75), borderRadius: RAIO_CONTROLE, borderWidth: 2,
    flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center',
  },
  texto: { fontSize: 14, flexShrink: 1, paddingVertical: 4, textAlign: 'center' },
});
