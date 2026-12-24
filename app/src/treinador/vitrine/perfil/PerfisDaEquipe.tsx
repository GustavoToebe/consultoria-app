import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  conferirRegistroProfissional, removerConferenciaDoRegistro, retirarPerfilProfissional, type PerfilProfissional,
} from '../../../api/profissionais';
import { conferenciaDaTela, situacaoDaConferencia } from '../../../dominio/profissionais';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { espaco } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Campo } from '../../../ui/Campo';
import { CampoData } from '../../../ui/Campos';
import { Cartao } from '../../../ui/Cartao';
import { textoDoErro } from '../../../ui/erros';
import { MensagemErro } from '../../../ui/Estados';
import { Folha } from '../../../ui/Folha';
import { LinhaDeAcoes } from '../../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../../ui/PainelConfirmacao';
import { Selo } from '../../../ui/Selo';
import { Texto } from '../../../ui/Texto';

/**
 * Perfis salvos pela equipe: a consultoria (com `VITRINE_ALTERAR`) pode tirar do ar, porque a marca dela aparece na página. A
 * conferência do registro só existe na sessão de suporte da plataforma: a consultoria não dá o selo a si mesma.
 */
export function PerfisDaEquipe({ perfis, aoMudar }: { perfis: PerfilProfissional[]; aoMudar: () => void }) {
  const { pode, suporte } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [retirando, setRetirando] = useState<PerfilProfissional | null>(null);
  const [conferindo, setConferindo] = useState<PerfilProfissional | null>(null);
  const [enviando, setEnviando] = useState(false);

  const fazer = (acao: Promise<unknown>, aviso: string) => {
    setEnviando(true);
    acao.then(
      () => { setEnviando(false); setRetirando(null); avisar(aviso, 'sucesso'); aoMudar(); },
      (e: unknown) => { setEnviando(false); setRetirando(null); avisar(textoDoErro(e), 'perigo'); aoMudar(); },
    );
  };

  return (
    <Cartao titulo="Perfis da equipe">
      <View role="list" style={estilos.lista}>
        {perfis.map((p) => (
          <View role="listitem" key={p.id} style={[estilos.item, { borderColor: cores.divisor }]}>
            <View style={estilos.linha}>
              <Texto variante="rotulo" cor={cores.texto} style={estilos.nome}>{p.nomePublico}</Texto>
              <Selo texto={p.publicado ? 'Publicado' : 'Fora do ar'} tipo={p.publicado ? 'sucesso' : 'neutro'} />
            </View>
            <Texto variante="pequeno">{situacaoDaConferencia(p)}</Texto>
            {suporte && p.verificacao ? <Texto variante="pequeno">{`Fonte: ${p.verificacao.fonte}`}</Texto> : null}
            <LinhaDeAcoes>
              {p.publicado && pode('VITRINE_ALTERAR') ? (
                <Botao rotulo="Retirar do ar" rotuloAcessivel={`Retirar do ar o perfil de ${p.nomePublico}`} tipo="perigoTexto"
                  desabilitado={enviando} aoTocar={() => setRetirando(p)} />
              ) : null}
              {suporte && p.registroProfissional ? (
                <Botao rotulo="Conferir registro" rotuloAcessivel={`Conferir o registro de ${p.nomePublico}`} tipo="secundario"
                  desabilitado={enviando} aoTocar={() => setConferindo(p)} />
              ) : null}
              {suporte && p.verificacao ? (
                <Botao rotulo="Remover conferência" tipo="perigoTexto" desabilitado={enviando}
                  aoTocar={() => fazer(removerConferenciaDoRegistro(p.id as string), 'Conferência removida.')} />
              ) : null}
            </LinhaDeAcoes>
          </View>
        ))}
      </View>
      <PainelConfirmacao visivel={!!retirando} titulo="Retirar o perfil do ar?" perigo carregando={enviando}
        mensagem={retirando ? `A página de ${retirando.nomePublico} deixa de abrir na hora. A pessoa pode publicar de novo.` : undefined}
        rotuloConfirmar="Retirar do ar" aoConfirmar={() => retirando && fazer(retirarPerfilProfissional(retirando.id as string), 'Perfil retirado do ar.')}
        aoCancelar={() => setRetirando(null)} />
      {conferindo ? <Conferencia perfil={conferindo} aoFechar={() => setConferindo(null)} aoMudar={aoMudar} /> : null}
    </Cartao>
  );
}

/** Registro da conferência: onde foi conferido e até quando vale. A data e o responsável ficam gravados pela API. */
function Conferencia({ perfil, aoFechar, aoMudar }: { perfil: PerfilProfissional; aoFechar: () => void; aoMudar: () => void }) {
  const { avisar } = useAviso();
  const [fonte, setFonte] = useState('');
  const [validaAte, setValidaAte] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const dados = conferenciaDaTela(fonte, validaAte);

  const registrar = () => {
    if (!dados) return;
    setEnviando(true);
    setErro(null);
    conferirRegistroProfissional(perfil.id as string, {
      registroProfissional: perfil.registroProfissional as string, versao: perfil.versao as number, ...dados,
    }).then(
      () => { avisar('Conferência registrada.', 'sucesso'); aoMudar(); aoFechar(); },
      (e: unknown) => { setEnviando(false); setErro(textoDoErro(e)); aoMudar(); },
    );
  };

  return (
    <Folha visivel titulo="Conferir registro" subtitulo={`${perfil.nomePublico}: ${perfil.registroProfissional}`} aoFechar={aoFechar}
      rodape={(
        <LinhaDeAcoes alinhar="fim">
          <Botao rotulo="Registrar conferência" carregando={enviando} desabilitado={!dados} motivo="Informe a fonte e a validade." aoTocar={registrar} />
        </LinhaDeAcoes>
      )}>
      <View style={estilos.lista}>
        <Campo rotulo="Onde foi conferido" valor={fonte} aoMudar={setFonte} maxLength={200} ajuda="Ex.: consulta pública do conselho." />
        <CampoData rotulo="Válida até" nome="Validade da conferência" regra="PLANEJAMENTO" valor={validaAte} aoMudar={setValidaAte} />
        {erro ? <MensagemErro texto={erro} /> : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(1.5) },
  item: { gap: espaco(0.75), borderBottomWidth: 1, paddingBottom: espaco(1.5) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  nome: { flexShrink: 1 },
});
