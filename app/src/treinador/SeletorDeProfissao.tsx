import { StyleSheet, View } from 'react-native';

import type { Profissoes } from '../api/tipos';
import { opcoesDeProfissao, PROFISSOES_NO_FILTRO } from '../dominio/profissoes';
import { espaco } from '../tema/tokens';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { SelecaoMultiplaSuspensa } from '../ui/SelecaoMultiplaSuspensa';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';

/**
 * Filtro "Profissão" do painel de Alunos e de Interessados: as que existem, com quantos têm cada uma, busca e "Não informada".
 * As opções só são pedidas com o painel aberto e seguem os outros filtros do rascunho (`chave`).
 */
export function SeletorDeProfissao({ chave, buscar, marcadas, aoMudar }: {
  chave: string;
  buscar: () => Promise<Profissoes>;
  marcadas: readonly string[];
  aoMudar: (profissoes: string[]) => void;
}) {
  const profissoes = useCarregar(`profissoes-do-filtro|${chave}`, buscar);
  if (profissoes.erro && !profissoes.dados) {
    return (
      <View style={estilos.campo}>
        <Texto variante="rotulo">Profissão</Texto>
        <MensagemErro texto={textoDoErro(profissoes.erro)} erro={profissoes.erro} tentarDeNovo={profissoes.recarregar} />
      </View>
    );
  }
  return (
    <View style={estilos.campo}>
      <SelecaoMultiplaSuspensa rotulo="Profissão" rotuloDaBusca="Buscar profissão" rotuloDeTodos="Qualquer" style={estilos.cheio}
        opcoes={opcoesDeProfissao(profissoes.dados, marcadas)} marcados={new Set(marcadas)}
        aoMudar={(m) => aoMudar([...m].slice(0, PROFISSOES_NO_FILTRO))} />
      {marcadas.length >= PROFISSOES_NO_FILTRO ? <Texto variante="pequeno">Dá para marcar até {PROFISSOES_NO_FILTRO} profissões por vez.</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { alignSelf: 'stretch', gap: espaco(0.5) },
  cheio: { alignSelf: 'stretch' },
});
