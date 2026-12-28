import { router } from 'expo-router';
import { Pencil, Share2, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAluno } from '../../offline/AlunoProvider';
import type { RegistroCardioLocal } from '../../offline/repositorioLocal';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Vazio } from '../../ui/Estados';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { alvoDoRegistro, caminhoDaImagem, linhaDoCardio, origemEData, rotuloDoTipo } from './alvoDoCardio';
import { FolhaDoCardio } from './FolhaDoCardio';

/** Quantos aparecem antes do "Ver todos". */
const PRIMEIROS = 5;

/**
 * Os cardios dos últimos 60 dias, do mais novo ao mais antigo: os do servidor e os que ainda estão só no aparelho (a lista do
 * servidor não fica guardada, então sem internet aparecem os do aparelho). Editar e excluir usam o mesmo registro.
 */
export function CartaoDosCardios() {
  const { cardios, falhasDeCardio, tentarDeNovo, salvarCardio, online } = useAluno();
  const { avisar } = useAviso();
  const { cores } = useTema();
  const [todos, setTodos] = useState(false);
  const [editando, setEditando] = useState<RegistroCardioLocal | null>(null);
  const [excluindo, setExcluindo] = useState<RegistroCardioLocal | null>(null);
  const lista = [...cardios].sort((a, b) => b.data.localeCompare(a.data) || b.alteradoEm.localeCompare(a.alteradoEm));
  const visiveis = todos ? lista : lista.slice(0, PRIMEIROS);
  const excluir = () => {
    if (!excluindo) return;
    setExcluindo(null);
    salvarCardio({ ...excluindo, removido: true }).then(() => avisar('Cardio excluído.'), () => avisar('Não foi possível excluir o cardio. Tente de novo.', 'perigo'));
  };
  return (
    <Cartao titulo="Cardio" periodo="Últimos 60 dias">
      {online ? null : <Texto variante="suave">Sem internet: aparecem só os cardios guardados neste aparelho.</Texto>}
      {lista.length ? null : <Vazio titulo="Nenhum cardio registrado" texto="O que você registrar no treino ou por conta própria aparece aqui." />}
      {visiveis.map((c, i) => {
        const nome = `${rotuloDoTipo(c.tipo)}, ${origemEData(c)}`;
        return (
          <View key={c.id} style={[estilos.linha, i ? { borderTopWidth: 1, borderTopColor: cores.divisor, paddingTop: espaco(1.5) } : null]}>
            <View style={estilos.textos}>
              <Texto style={estilos.nome}>{rotuloDoTipo(c.tipo)}</Texto>
              <Texto numerico>{linhaDoCardio(c)}</Texto>
              <Texto variante="suave" numerico>{origemEData(c)}</Texto>
              {c.situacao === 'LOCAL' ? <Selo texto="Aguardando envio" /> : null}
              {c.situacao === 'FALHOU' ? <Selo texto="Não enviado" tipo="perigo" /> : null}
              {c.situacao === 'FALHOU' && c.motivo ? <Texto variante="pequeno">{c.motivo}</Texto> : null}
            </View>
            <View style={estilos.acoes}>
              <IconeBotao Icone={Share2} rotulo={`Criar imagem do cardio: ${nome}`} aoTocar={() => router.push(caminhoDaImagem(c))} />
              <IconeBotao Icone={Pencil} rotulo={`Editar cardio: ${nome}`} aoTocar={() => setEditando(c)} />
              <IconeBotao Icone={Trash2} rotulo={`Excluir cardio: ${nome}`} aoTocar={() => setExcluindo(c)} />
            </View>
          </View>
        );
      })}
      {lista.length > PRIMEIROS || falhasDeCardio.length ? (
        <LinhaDeAcoes>
          {lista.length > PRIMEIROS ? <Botao rotulo={todos ? 'Ver menos' : `Ver todos (${lista.length})`} rotuloAcessivel={todos ? 'Ver menos cardios' : `Ver todos (${lista.length}) os cardios`} tipo="fantasma" aoTocar={() => setTodos(!todos)} /> : null}
          {falhasDeCardio.length ? <Botao rotulo="Tentar enviar de novo" rotuloAcessivel="Tentar enviar de novo os cardios" tipo="secundario" aoTocar={() => void tentarDeNovo()} /> : null}
        </LinhaDeAcoes>
      ) : null}
      {editando ? <FolhaDoCardio alvo={alvoDoRegistro(editando)} aoFechar={() => setEditando(null)} /> : null}
      <PainelConfirmacao visivel={!!excluindo} titulo="Excluir este cardio?"
        mensagem={excluindo ? `${rotuloDoTipo(excluindo.tipo)}, ${linhaDoCardio(excluindo)}.${excluindo.planoVersaoId ? ' O ✓ deste bloco no treino desse dia também é desmarcado.' : ''}` : undefined}
        rotuloCancelar="Manter" rotuloConfirmar="Excluir cardio" perigo aoCancelar={() => setExcluindo(null)} aoConfirmar={excluir} />
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.25), alignItems: 'flex-start' },
  nome: { fontFamily: fontes.semi },
  acoes: { flexDirection: 'row' },
});
