import { StyleSheet, View } from 'react-native';

import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Folha } from '../../ui/Folha';
import { MensagemDeErro } from '../../ui/Campo';
import { origemEData, type AlvoDoCardio } from './alvoDoCardio';
import { CamposDoCardio, TipoDoCardio } from './CamposDoCardio';
import { useFormularioDoCardio } from './useFormularioDoCardio';

/**
 * O resumo do cardio por cima da tela em que o aluno está (exercício, Início, Histórico): fim do cronômetro, "Registrar o que
 * fiz" do bloco e "Editar". Fechar sem salvar não perde o ✓ nem o tempo do cronômetro. Monte só quando houver alvo.
 */
export function FolhaDoCardio({ alvo, aoFechar, aoSalvo = aoFechar }: { alvo: AlvoDoCardio; aoFechar: () => void; aoSalvo?: () => void }) {
  const form = useFormularioDoCardio(alvo, aoSalvo);
  const { fechar, aviso } = useFecharComAviso(true, form.alterado, aoFechar);
  return (
    <Folha visivel titulo={alvo.titulo} subtitulo={alvo.dataEditavel ? undefined : origemEData({ planoVersaoId: alvo.vinculo?.planoVersaoId, data: alvo.data })}
      aoFechar={form.salvando ? () => undefined : fechar} telaCheiaNoCelular
      statusDoRodape={form.falha ? <MensagemDeErro erro={form.falha} /> : undefined}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" desabilitado={form.salvando} aoTocar={fechar} />
        <Botao rotulo="Salvar cardio" carregando={form.salvando} aoTocar={form.salvar} />
      </>}>
      <View style={estilos.corpo}>
        <TipoDoCardio form={form} />
        <CamposDoCardio form={form} />
      </View>
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({ corpo: { gap: espaco(3) } });
