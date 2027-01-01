import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { autorizarFotosNaPagina, minhaAvaliacao, retirarAvaliacao, type AvaliacaoDoAluno } from '../../api/paginaDaConsultoria';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { textoDoErro } from '../../ui/erros';
import { useCarregar } from '../../ui/useCarregar';

type Oque = 'avaliacao' | 'fotos';

const RETIRAR: Record<Oque, { botao: string; titulo: string; mensagem: string; pronto: string; chamar: () => Promise<unknown> }> = {
  avaliacao: {
    botao: 'Retirar avaliação', titulo: 'Retirar a sua avaliação?', mensagem: 'A nota e o texto saem da página na hora e são apagados.',
    pronto: 'Avaliação retirada.', chamar: retirarAvaliacao,
  },
  fotos: {
    botao: 'Retirar autorização', titulo: 'Retirar a autorização das fotos?',
    mensagem: 'As imagens feitas com as suas fotos são apagadas na hora. Quem já viu ou salvou uma imagem pode continuar com a cópia.',
    pronto: 'Autorização retirada. As imagens foram apagadas.', chamar: () => autorizarFotosNaPagina(false, false),
  },
};

/** Retira a avaliação ou as fotos: vale com o recurso desligado e com o acesso pausado, por isso não depende do `useAluno`. */
export function BotaoRetirar({ oque, aoRetirar }: { oque: Oque; aoRetirar: () => void }) {
  const { avisar } = useAviso();
  const [aberto, setAberto] = useState(false);
  const [retirando, setRetirando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const t = RETIRAR[oque];
  const retirar = () => {
    setRetirando(true);
    setErro(null);
    t.chamar().then(() => { setAberto(false); avisar(t.pronto, 'sucesso'); aoRetirar(); }, setErro).finally(() => setRetirando(false));
  };
  return (
    <>
      <Botao rotulo={t.botao} tipo="secundario" aoTocar={() => { setErro(null); setAberto(true); }} />
      <PainelConfirmacao visivel={aberto} titulo={t.titulo} mensagem={t.mensagem} perigo rotuloConfirmar={t.botao} carregando={retirando}
        aoConfirmar={retirar} aoCancelar={() => setAberto(false)}>
        {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      </PainelConfirmacao>
    </>
  );
}

/** Só as retiradas, para quando não dá para ler o que está guardado: repetir é inofensivo. */
export function RetirarSemLer({ aoRetirar }: { aoRetirar: () => void }) {
  return (
    <Cartao titulo="Retirar da página">
      <View style={estilos.partes}>
        <Texto variante="suave">Se você avaliou a consultoria ou autorizou as fotos, pode retirar por aqui mesmo assim.</Texto>
        <LinhaDeAcoes>
          <BotaoRetirar oque="avaliacao" aoRetirar={aoRetirar} />
          <BotaoRetirar oque="fotos" aoRetirar={aoRetirar} />
        </LinhaDeAcoes>
      </View>
    </Cartao>
  );
}

/** Acesso pausado ou encerrado: o aluno não abre a tela dele, mas continua podendo retirar. Sem nada guardado, não aparece. */
export function RetiradaNoBloqueio({ usuarioId }: { usuarioId: string | undefined }) {
  const carga = useCarregar(usuarioId ? `retirada-da-pagina:${usuarioId}` : null, minhaAvaliacao);
  const d: AvaliacaoDoAluno | null | undefined = carga.dados;
  if (!d) return carga.erro ? <RetirarSemLer aoRetirar={carga.recarregar} /> : null;
  if (!d.avaliacao && !d.fotosNaPagina) return null;
  return (
    <Cartao titulo="Página da consultoria">
      <View style={estilos.partes}>
        <Texto variante="suave">
          {d.avaliacao && d.fotosNaPagina ? 'A sua avaliação e a autorização das suas fotos continuam valendo.'
            : d.avaliacao ? 'A sua avaliação continua valendo.' : 'A autorização das suas fotos continua valendo.'}
          {' Você pode retirar quando quiser.'}
        </Texto>
        <LinhaDeAcoes>
          {d.avaliacao ? <BotaoRetirar oque="avaliacao" aoRetirar={carga.recarregar} /> : null}
          {d.fotosNaPagina ? <BotaoRetirar oque="fotos" aoRetirar={carga.recarregar} /> : null}
        </LinhaDeAcoes>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({ partes: { gap: espaco(1.5) } });
