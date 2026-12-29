import { StyleSheet, View } from 'react-native';

import { profissoesDosAlunos } from '../api/rotas';
import { PROFISSAO_TAMANHO, profissaoDoTexto, sugestoesDeProfissao } from '../dominio/profissoes';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { EscolhaSuspensa } from '../ui/EscolhaSuspensa';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';

const ROTULO = 'Profissão (opcional)';

/**
 * Profissão no cadastro do aluno: ao digitar, sugere as que a consultoria já usa (`GET /alunos/profissoes`) e oferece a nova
 * por "Usar “…”", como o Grupo do alimento. Sem as sugestões (falha), dá para digitar do mesmo jeito.
 */
export function CampoDaProfissao({ valor, aoMudar, erro }: { valor: string; aoMudar: (profissao: string) => void; erro?: string }) {
  const { cores } = useTema();
  const usadas = useCarregar('profissoes-usadas', () => profissoesDosAlunos({ situacao: 'TODOS' }));
  const opcoes = sugestoesDeProfissao(usadas.dados, valor);
  return (
    <View style={estilos.campo}>
      <Texto variante="rotulo" cor={cores.texto} aria-hidden>{ROTULO}</Texto>
      <EscolhaSuspensa<string> rotulo={ROTULO} rotuloFora titulo="Profissão" valor={valor} aoMudar={aoMudar} erro={erro}
        rotuloDaBusca="Buscar ou digitar uma profissão" textoVazio="Nenhuma profissão encontrada." opcoes={opcoes}
        digitado={{
          maxLength: PROFISSAO_TAMANHO,
          opcao: (t) => { const p = profissaoDoTexto(t, opcoes.map((o) => o.valor)); return p ? { valor: p, rotulo: `Usar “${p}”`, detalhe: 'Profissão nova' } : null; },
        }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espaco(0.5) },
});
