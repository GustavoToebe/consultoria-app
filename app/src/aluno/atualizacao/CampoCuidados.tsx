import { Plus, X } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { CuidadoInformado, RespostaAtualizacao } from '../../api/tipos';
import { dataDaTelaNaFaixa } from '../../dominio/datasValidas';
import { analisarMeuCuidado, textoDoInformado } from '../../dominio/minhaSaude';
import { MAXIMO_DE_CUIDADOS_NA_ANAMNESE } from '../../dominio/respostasAtualizacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { CamposDoMeuCuidado, cuidadoEmBranco } from '../conta/CamposDoMeuCuidado';

/**
 * "Cuidados de saúde" da anamnese: o que a pessoa informa, item a item, com os campos de "Minha saúde". No envio, cada item
 * vira um cuidado para a equipe confirmar. Nunca é obrigatória, e o app não diagnostica nem dá conselho.
 */
export function CampoCuidados({ valor, rotulo, ajuda, erro, aoMudar }: {
  valor: RespostaAtualizacao; rotulo: string; ajuda: ReactNode; erro?: string; aoMudar: (valor: RespostaAtualizacao) => void;
}) {
  const { cores } = useTema();
  const itens = Array.isArray(valor) ? valor as unknown as CuidadoInformado[] : [];
  const [form, setForm] = useState<CuidadoInformado | null>(null);
  const inicio = dataDaTelaNaFaixa(form?.inicio ?? '', 'REGISTRO');
  const { corpo, motivo } = form ? analisarMeuCuidado({ ...form, inicio: inicio ?? null }) : { corpo: null, motivo: null };
  const guardar = (lista: CuidadoInformado[]) => aoMudar(lista.length ? lista as unknown as RespostaAtualizacao : null);
  const cheio = itens.length >= MAXIMO_DE_CUIDADOS_NA_ANAMNESE;

  return (
    <View style={estilos.bloco} testID="cuidados-da-anamnese">
      <Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto>
      {ajuda}
      {itens.map((c, i) => {
        const texto = textoDoInformado(c);
        return (
          // O índice basta: a lista só cresce no fim e remove.
          <View key={i} style={[estilos.item, { borderColor: cores.divisor }]}>
            <Texto style={estilos.texto}>{texto}</Texto>
            <IconeBotao Icone={X} rotulo={`Remover: ${texto}`} aoTocar={() => guardar(itens.filter((_, j) => j !== i))} />
          </View>
        );
      })}
      <View style={estilos.acao}>
        <Botao rotulo="Adicionar cuidado" tipo="secundario" Icone={Plus} aoTocar={() => setForm(cuidadoEmBranco())}
          desabilitado={cheio} motivo={cheio ? `Até ${MAXIMO_DE_CUIDADOS_NA_ANAMNESE} itens` : undefined} />
      </View>
      {erro ? <MensagemDeErro erro={erro} /> : null}
      {form ? (
        <Folha visivel titulo="Cuidado de saúde" aoFechar={() => setForm(null)}
          rodape={(
            <View style={estilos.rodape}>
              <Botao rotulo="Adicionar" aoTocar={() => { if (corpo) { guardar([...itens, corpo]); setForm(null); } }}
                desabilitado={!corpo || inicio === undefined} motivo={inicio === undefined ? 'Corrija a data' : motivo ?? undefined} />
            </View>
          )}>
          <View style={estilos.campos}>
            <CamposDoMeuCuidado form={form} mudar={(parte) => setForm((f) => (f ? { ...f, ...parte } : f))} />
          </View>
        </Folha>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1) },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderBottomWidth: 1, paddingBottom: espaco(0.5) },
  texto: { flex: 1, minWidth: 0 },
  acao: { flexDirection: 'row' },
  rodape: { flexDirection: 'row', justifyContent: 'flex-end' },
  campos: { gap: espaco(2) },
});
