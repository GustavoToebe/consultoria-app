import { StyleSheet, View } from 'react-native';

import type { ExercicioPlano } from '../../api/tipos';
import type { Problemas } from '../../dominio/validacaoDeSerie';
import { EXERCICIO_SEM_NOME } from '../../dominio/validacaoDoTreino';
import { erroDoVideo } from '../../dominio/video';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Folha, LARGURA_FOLHA } from '../../ui/Folha';

/**
 * "Nome de exibição e vídeo" do ⋯ da linha do Simples: os mesmos campos (e as mesmas regras) do "Nome de exibição e
 * instruções" do `CartaoExercicio`. Cada tecla vai direto ao plano por `aoMudar` (Desfazer e "Alterações não salvas"
 * valem); "Concluir" só fecha.
 */
export function FolhaNomeEVideo({ exercicio: e, erros = {}, aoMudar, aoFechar }: {
  exercicio: ExercicioPlano;
  erros?: Problemas;
  aoMudar: (e: ExercicioPlano) => void;
  aoFechar: () => void;
}) {
  const mudar = (parcial: Partial<ExercicioPlano>) => aoMudar({ ...e, ...parcial });
  // O nome vazio fica vermelho na hora (R1128-C16), como no cartão.
  const erroDoNome = erros.nome ?? (e.nome.trim() ? undefined : EXERCICIO_SEM_NOME);
  return (
    <Folha visivel titulo="Nome de exibição e vídeo" aoFechar={aoFechar} largura={LARGURA_FOLHA}
      rodape={<Botao rotulo="Concluir" tipo="primario" aoTocar={aoFechar} />}>
      <View style={estilos.corpo}>
        <Campo rotulo="Nome de exibição" valor={e.nome} aoMudar={(nome) => mudar({ nome })} maxLength={120} erro={erroDoNome} />
        <Campo
          rotulo="Vídeo (link do YouTube, opcional)"
          valor={e.videoUrl ?? ''}
          aoMudar={(t) => mudar({ videoUrl: t.trim() || null })}
          erro={erroDoVideo(e.videoUrl) ?? erros.videoUrl}
          placeholder="https://youtu.be/…"
          autoCapitalize="none"
          keyboardType="url"
          maxLength={500}
        />
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
});
