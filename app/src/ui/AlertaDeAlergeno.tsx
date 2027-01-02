import { CircleHelp, TriangleAlert } from 'lucide-react-native';
import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AlergenosDaDieta } from '../api/tipos';
import { type AlimentoNoPlano, avisoGeralDeAlergeno, avisosDeAlergeno } from '../dominio/alergenos';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Alerta } from './Estados';
import { Texto } from './Texto';

/**
 * Alertas de alérgeno na dieta (do aluno, do editor e das leituras): a tela põe os dados no contexto e cada alimento, prato
 * ou suplemento mostra o seu aviso, sempre com ícone e texto. Sem dados (sem cuidado, chave desligada) nada aparece.
 * `falhou`: o texto de quando não deu para conferir (busca que falhou, dieta guardada sem os alertas); o silêncio pareceria
 * "pode comer", então a tela diz que não conferiu.
 */
const Contexto = createContext<{ dados: AlergenosDaDieta | null; falhou: string | null }>({ dados: null, falhou: null });

export function ProvedorDeAlergenos({ dados, falhou = null, children }: { dados: AlergenosDaDieta | null; falhou?: string | null; children: ReactNode }) {
  return <Contexto.Provider value={{ dados, falhou }}>{children}</Contexto.Provider>;
}

export const useAlergenosDaDieta = () => useContext(Contexto).dados;

/** Os avisos de um alimento, ou do prato quando vêm vários itens. `soAlertas` (escolha de alimento): sem o "Não conferido". */
export function AlertaDeAlergeno({ itens, soAlertas = false }: { itens: readonly AlimentoNoPlano[]; soAlertas?: boolean }) {
  const { cores } = useTema();
  const avisos = avisosDeAlergeno(itens, useContext(Contexto).dados).filter((a) => !soAlertas || a.tom !== 'neutro');
  if (!avisos.length) return null;
  return (
    <View style={estilos.avisos} testID="alerta-de-alergeno">
      {avisos.map((a) => {
        const cor = a.tom === 'neutro' ? cores.textoSuave : cores[a.tom];
        const Icone = a.tom === 'neutro' ? CircleHelp : TriangleAlert;
        return (
          <View key={a.texto} style={estilos.linha}>
            <Icone size={14} color={cor} strokeWidth={2.25} style={estilos.icone} aria-hidden />
            <Texto variante="pequeno" cor={cor} style={estilos.texto}>{a.texto}</Texto>
          </View>
        );
      })}
    </View>
  );
}

/** O aviso do alto da dieta: busca que falhou, restrição sem motivo ou cuidado sem alerta automático. */
export function AlergenosNoAlto() {
  const { dados, falhou } = useContext(Contexto);
  const texto = falhou ?? avisoGeralDeAlergeno(dados);
  return texto ? <Alerta tom="atencao" texto={texto} /> : null;
}

const estilos = StyleSheet.create({
  avisos: { gap: 2 },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.75) },
  // Na altura da primeira linha do texto pequeno.
  icone: { marginTop: 2 },
  texto: { flex: 1, minWidth: 0 },
});
