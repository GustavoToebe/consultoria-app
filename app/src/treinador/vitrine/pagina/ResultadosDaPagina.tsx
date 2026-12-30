import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  baixarResultado, ordenarResultados, removerResultado, resultadosDaEquipe, type ResultadoDaEquipe,
} from '../../../api/paginaDaConsultoria';
import { intervaloEmTexto, moverNaLista, RESULTADOS_NO_MAXIMO } from '../../../dominio/paginaDaConsultoria';
import { AntesEDepoisProtegido } from '../../../fotos/AntesEDepois';
import { useSessao } from '../../../sessao/SessaoProvider';
import { espaco } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Cartao } from '../../../ui/Cartao';
import { textoDoErro } from '../../../ui/erros';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro } from '../../../ui/Estados';
import { LinhaDeAcoes } from '../../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../../ui/PainelConfirmacao';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';
import { BotoesDeMover } from './BotoesDeMover';
import { FolhaNovoResultado } from './FolhaNovoResultado';

/** O antes e depois da página: só de quem autorizou. A imagem pede ver dado sensível; sem isso ficam o nome e o intervalo. */
export function ResultadosDaPagina({ podeAlterar }: { podeAlterar: boolean }) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const carga = useCarregar('resultados-da-pagina', resultadosDaEquipe);
  const [salvando, setSalvando] = useState(false);
  const [criando, setCriando] = useState(false);
  const [removendo, setRemovendo] = useState<ResultadoDaEquipe | null>(null);
  const lista = carga.dados;
  const vePosto = pode('ALUNO_SENSIVEL_LER');
  const podeCriar = podeAlterar && vePosto && pode('ATUALIZACAO_LER');
  const cheia = (lista?.length ?? 0) >= RESULTADOS_NO_MAXIMO;

  const mover = (de: number, sentido: -1 | 1) => {
    if (!lista) return;
    const nova = moverNaLista(lista, de, sentido);
    carga.definir(nova);
    setSalvando(true);
    ordenarResultados(nova.map((i) => i.id))
      .then(() => avisar('Ordem salva.', 'sucesso'), (e: unknown) => { avisar(textoDoErro(e), 'perigo'); carga.recarregar(); })
      .finally(() => setSalvando(false));
  };
  const remover = () => {
    if (!removendo) return;
    setSalvando(true);
    removerResultado(removendo.alunoId, removendo.id)
      .then(() => avisar('Imagem removida da página.', 'sucesso'), (e: unknown) => avisar(textoDoErro(e), 'perigo'))
      .finally(() => { setSalvando(false); setRemovendo(null); carga.recarregar(); });
  };

  return (
    <Cartao titulo="Antes e depois">
      <Texto variante="suave">
        Só de aluno com 18 anos ou mais que autorizou em Conta, Página da consultoria. O nome não aparece para o público. Se ele retirar, a imagem some na hora.
      </Texto>
      {carga.erro && !lista ? <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} /> : null}
      {!lista && carga.carregando ? <Esqueleto texto="Carregando as imagens" /> : null}
      {lista?.length === 0 ? <Texto>Nenhuma imagem na página ainda.</Texto> : null}
      {lista?.length ? (
        <View role="list" style={estilos.grade}>
          {lista.map((item, i) => (
            <View key={item.id} role="listitem" style={estilos.item}>
              {vePosto ? (
                <AntesEDepoisProtegido chave={`resultado:${item.id}`} baixar={() => baixarResultado(item.alunoId, item.id)} intervaloDias={item.intervaloDias} />
              ) : null}
              <View style={estilos.linha}>
                <View style={estilos.cresce}>
                  <Texto variante="rotulo">{item.nome}</Texto>
                  <Texto variante="pequeno">{`${intervaloEmTexto(item.intervaloDias)}, ${item.comRosto ? 'com o rosto' : 'sem o rosto'}`}</Texto>
                </View>
                {podeAlterar ? (
                  <BotoesDeMover nome={`imagem de ${item.nome}`} indice={i} total={lista.length} ocupado={salvando} aoMover={(s) => mover(i, s)} />
                ) : null}
              </View>
              {podeAlterar ? (
                <Botao rotulo="Remover" rotuloAcessivel={`Remover a imagem de ${item.nome}`} tipo="perigoTexto" tamanho="pequeno" desabilitado={salvando}
                  aoTocar={() => setRemovendo(item)} />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {podeCriar && lista ? (
        <LinhaDeAcoes>
          <Botao rotulo="Adicionar antes e depois" tipo="acao" Icone={Plus} desabilitado={cheia}
            motivo={`A página já tem ${RESULTADOS_NO_MAXIMO} imagens. Remova uma antes.`} aoTocar={() => setCriando(true)} />
        </LinhaDeAcoes>
      ) : podeAlterar && !podeCriar ? (
        <Texto variante="pequeno">Para adicionar, seu perfil de acesso precisa ver as atualizações e os dados sensíveis dos alunos.</Texto>
      ) : null}
      {criando ? <FolhaNovoResultado aoFechar={() => setCriando(false)} aoCriar={() => { setCriando(false); carga.recarregar(); }} /> : null}
      <PainelConfirmacao visivel={!!removendo} titulo="Remover a imagem?" perigo rotuloConfirmar="Remover imagem" carregando={salvando}
        mensagem={removendo ? `O antes e depois de ${removendo.nome} sai da página na hora. As fotos do acompanhamento continuam na ficha.` : undefined}
        aoConfirmar={remover} aoCancelar={() => setRemovendo(null)} />
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  item: { flexGrow: 1, flexBasis: 280, maxWidth: 420, gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  cresce: { flex: 1, minWidth: 0 },
});
