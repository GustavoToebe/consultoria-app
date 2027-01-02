import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { autorizarFotosNaPagina, baixarMeuResultado, type AvaliacaoDoAluno } from '../../api/paginaDaConsultoria';
import { AntesEDepoisProtegido } from '../../fotos/AntesEDepois';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Cartao } from '../../ui/Cartao';
import { InterruptorComMotivo } from '../../ui/InterruptorComMotivo';
import { MensagemErro } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { textoDoErro } from '../../ui/erros';
import { BotaoRetirar } from './RetirarDaPagina';

// Os dois textos aprovados em 30/12 (`docs/planos/pagina-da-consultoria.md`): mudar um pede nova aprovação.
const AUTORIZO = 'Autorizo a minha consultoria a mostrar na página pública imagens de antes e depois feitas com as minhas fotos. Posso retirar quando quiser.';
const ROSTO = 'Meu rosto pode aparecer.';

/** Autorização das fotos na página, separada das demais e desligada de início; só para quem tem 18 anos ou mais. */
export function BlocoDasFotos({ dados, aoMudar }: { dados: AvaliacaoDoAluno; aoMudar: (d: AvaliacaoDoAluno) => void }) {
  return (
    <Cartao titulo="Antes e depois">
      <View style={estilos.partes}>
        {dados.fotosNaPagina ? <Autorizado dados={dados} aoMudar={aoMudar} />
          : dados.podeAutorizarFotos ? <Autorizar aoMudar={aoMudar} />
            : <Texto variante="suave">Disponível apenas para maiores de 18 anos. Se você já tem 18, confira a data de nascimento em Conta, Meus dados.</Texto>}
      </View>
    </Cartao>
  );
}

function useAutorizar(aoMudar: (d: AvaliacaoDoAluno) => void) {
  const { avisar } = useAviso();
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const enviar = (comRosto: boolean, pronto: string) => {
    setSalvando(true);
    setErro(null);
    return autorizarFotosNaPagina(true, comRosto)
      .then((d) => { avisar(pronto, 'sucesso'); aoMudar(d); }, setErro).finally(() => setSalvando(false));
  };
  return { salvando, erro, enviar };
}

function Autorizar({ aoMudar }: { aoMudar: (d: AvaliacaoDoAluno) => void }) {
  const { salvando, erro, enviar } = useAutorizar(aoMudar);
  const [autorizo, setAutorizo] = useState(false);
  const [rosto, setRosto] = useState(false);
  return (
    <>
      <Texto variante="suave">As imagens mostram duas fotos suas e o intervalo entre elas, sem nome, data, peso ou medidas.</Texto>
      <View style={estilos.caixas}>
        <CaixaSelecao rotulo={AUTORIZO} marcado={autorizo} aoMudar={(v) => { setAutorizo(v); if (!v) setRosto(false); }} />
        <CaixaSelecao rotulo={ROSTO} marcado={rosto} aoMudar={setRosto} desabilitado={!autorizo}
          ajuda={autorizo ? 'Sem marcar, só entram fotos em que o rosto não aparece.' : 'Marque a autorização acima primeiro.'} />
      </View>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      <LinhaDeAcoes>
        <Botao rotulo="Autorizar fotos" tipo="secundario" carregando={salvando} desabilitado={!autorizo} motivo="Marque a autorização acima."
          aoTocar={() => { void enviar(rosto, 'Fotos autorizadas.'); }} />
      </LinhaDeAcoes>
    </>
  );
}

function Autorizado({ dados, aoMudar }: { dados: AvaliacaoDoAluno; aoMudar: (d: AvaliacaoDoAluno) => void }) {
  const { salvando, erro, enviar } = useAutorizar(aoMudar);
  const [tirandoRosto, setTirandoRosto] = useState(false);
  const { resultados, rostoNaPagina } = dados;
  const tirarRosto = () => void enviar(false, 'Seu rosto não aparece mais. As imagens com ele foram apagadas.').finally(() => setTirandoRosto(false));
  return (
    <>
      <Texto>Você autorizou a consultoria a mostrar imagens de antes e depois na página pública.</Texto>
      <InterruptorComMotivo rotulo={ROSTO} valor={rostoNaPagina} desabilitado={salvando}
        ajuda={rostoNaPagina ? 'Ao desligar, as imagens que mostram o seu rosto são apagadas na hora.' : 'Só entram fotos em que o rosto não aparece.'}
        aoMudar={(v) => { if (v) void enviar(true, 'Seu rosto pode aparecer.'); else setTirandoRosto(true); }} />
      {erro && !tirandoRosto ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      {resultados.length === 0 ? <Texto variante="suave">A consultoria ainda não fez nenhuma imagem com as suas fotos.</Texto> : (
        <View style={estilos.imagens} role="list">
          {resultados.map((i) => (
            <View key={i.id} role="listitem" style={estilos.imagem}>
              <AntesEDepoisProtegido chave={`meu-resultado:${i.id}`} baixar={() => baixarMeuResultado(i.id)} intervaloDias={i.intervaloDias} />
            </View>
          ))}
        </View>
      )}
      <LinhaDeAcoes>
        <BotaoRetirar oque="fotos" aoRetirar={() => aoMudar({ ...dados, fotosNaPagina: false, rostoNaPagina: false, resultados: [] })} />
      </LinhaDeAcoes>
      <PainelConfirmacao visivel={tirandoRosto} titulo="Tirar o seu rosto da página?" perigo rotuloConfirmar="Tirar o rosto" carregando={salvando}
        mensagem="As imagens que mostram o seu rosto são apagadas na hora. As outras continuam."
        aoConfirmar={tirarRosto} aoCancelar={() => setTirandoRosto(false)} />
    </>
  );
}

const estilos = StyleSheet.create({
  partes: { gap: espaco(2) },
  caixas: { gap: espaco(1) },
  imagens: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  // Duas por linha quando cabem; no celular, uma.
  imagem: { flexGrow: 1, flexBasis: 280, maxWidth: 480 },
});
