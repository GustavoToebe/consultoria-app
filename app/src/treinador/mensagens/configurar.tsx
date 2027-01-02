import {
  CircleDollarSign, Clock3, List, type LucideIcon, MessageSquareText, Monitor, RefreshCw, Settings, ShieldCheck, Smartphone, Timer, Unplug,
} from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { concluirCadastroNaMeta, conexaoDasConversas, desconectarConversas, iniciarCadastroNaMeta } from '../../api/rotas';
import type { ConexaoDasConversas, InicioDoCadastroDaMeta } from '../../api/tipos';
import { dataHoraParaTela } from '../../dominio/formatos';
import { abrirCadastro, podeCadastrarAqui, prepararCadastro } from '../../servicos/cadastroDaMeta';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { textoDoErro } from '../../ui/erros';
import { Alerta, Carregando, MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/**
 * "Configurar" das Mensagens: a conexão do número, só do perfil Administrador (o servidor confere de novo). `abrir` também serve
 * à tela sem número conectado.
 */
export function useConfigurarWhatsApp(aoMudar: () => void): { abrir: (() => void) | undefined; botao: ReactNode; folha: ReactNode } {
  const { pode, perfilEquipe } = useSessao();
  const [aberta, setAberta] = useState(false);
  const administra = !!perfilEquipe?.acessoTotal && pode('WHATSAPP_ALTERAR');
  const abrir = administra ? () => setAberta(true) : undefined;
  return {
    abrir,
    botao: abrir ? <Botao rotulo="Configurar" tipo="secundario" cheio={false} Icone={Settings} aoTocar={abrir} /> : null,
    folha: administra && aberta ? <FolhaDaConexao aoFechar={() => setAberta(false)} aoMudar={aoMudar} /> : null,
  };
}

const ANTES: { Icone: LucideIcon; titulo: string; texto: string; atencao?: boolean }[] = [
  { Icone: Smartphone, titulo: 'Continua no seu celular', texto: 'O mesmo número e as mesmas conversas' },
  { Icone: MessageSquareText, titulo: 'Aparece também aqui', texto: 'Do lado do treino, da dieta e da atualização' },
  { Icone: Clock3, titulo: 'Traz as conversas dos últimos 6 meses', texto: 'Fotos e áudios só dos últimos 14 dias, sem os grupos' },
  { Icone: ShieldCheck, titulo: 'Precisa ser o WhatsApp Business', texto: 'Grátis na loja do celular' },
  { Icone: CircleDollarSign, titulo: 'Responder por aqui pode ter custo', texto: '1.000 por mês grátis, depois a Meta cobra' },
  { Icone: RefreshCw, titulo: 'Abra o WhatsApp Business com frequência', texto: 'Sem isso, a conexão com o app cai' },
  { Icone: List, titulo: 'Listas de transmissão param', texto: 'Vale para o seu WhatsApp inteiro', atencao: true },
  { Icone: Monitor, titulo: 'O WhatsApp para Windows deixa de funcionar', texto: 'O do relógio com WearOS também', atencao: true },
  { Icone: Timer, titulo: 'Mensagens temporárias e de visualização única são desligadas', texto: 'Vale para as conversas individuais', atencao: true },
];

function FolhaDaConexao({ aoFechar, aoMudar }: { aoFechar: () => void; aoMudar: () => void }) {
  const { avisar } = useAviso();
  const carga = useCarregar('conexao-das-conversas', conexaoDasConversas);
  /** O cadastro pronto para abrir a janela da Meta; nulo = ainda não começou. */
  const [pronto, setPronto] = useState<InicioDoCadastroDaMeta | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [desconectar, setDesconectar] = useState(false);
  const conexao = carga.dados;
  const conectado = !!conexao && conexao.situacao !== 'NAO_CONECTADA' && conexao.situacao !== 'DESCONECTADA';
  const daAqui = podeCadastrarAqui();

  const mudou = (texto: string) => {
    avisar(texto, 'sucesso');
    aoMudar();
    aoFechar();
  };
  // Em dois toques: a janela da Meta só abre se for chamada direto num toque, e antes dela há o que buscar.
  const preparar = async () => {
    setErro(null);
    setOcupado(true);
    try {
      const inicio = await iniciarCadastroNaMeta();
      try {
        await prepararCadastro(inicio.appId);
        setPronto(inicio);
      } catch (e) {
        setErro((e as Error).message);
      }
    } catch (e) {
      setErro(textoDoErro(e));
    } finally {
      setOcupado(false);
    }
  };
  const abrir = (inicio: InicioDoCadastroDaMeta) => {
    setErro(null);
    setOcupado(true);
    abrirCadastro(inicio.configId).then(async (r) => {
      if (!r) {
        setErro('A conexão não foi concluída na Meta. Comece de novo.');
        return;
      }
      await concluirCadastroNaMeta({ ...r, state: inicio.state });
      mudou('WhatsApp conectado.');
    }).catch((e: unknown) => setErro(textoDoErro(e)))
      // O pedido vale uma vez: qualquer desfecho recomeça.
      .finally(() => { setPronto(null); setOcupado(false); });
  };
  const confirmarDesconexao = (c: ConexaoDasConversas) => {
    setOcupado(true);
    desconectarConversas(c.versao ?? 0)
      .then(() => mudou('WhatsApp desconectado.'), (e: unknown) => { setErro(textoDoErro(e)); carga.recarregar(); })
      .finally(() => { setOcupado(false); setDesconectar(false); });
  };

  let rodape: ReactNode;
  if (conectado) {
    rodape = <Botao rotulo="Desconectar" tipo="perigo" Icone={Unplug} aoTocar={() => setDesconectar(true)} />;
  } else if (conexao?.cadastroDisponivel && daAqui) {
    rodape = (
      <>
        <Botao rotulo="Agora não" tipo="secundario" aoTocar={aoFechar} />
        {pronto
          ? <Botao rotulo="Continuar na Meta" carregando={ocupado} aoTocar={() => abrir(pronto)} />
          : <Botao rotulo="Conectar WhatsApp" carregando={ocupado} aoTocar={() => { void preparar(); }} />}
      </>
    );
  }

  return (
    <Folha visivel titulo={conectado ? 'Conexão do WhatsApp' : 'Conectar o seu WhatsApp'} aoFechar={aoFechar} rodape={rodape}>
      {!conexao ? (carga.erro
        ? <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} />
        : <Carregando texto="Carregando" />)
        : conectado ? (
          <View style={estilos.bloco}>
            <Texto variante="subtitulo">{conexao.numeroExibicao ?? 'Número conectado'}</Texto>
            <Texto variante="suave">Conectado em {dataHoraParaTela(conexao.conectadaEm)}.</Texto>
            <Texto variante="suave">Abra o WhatsApp Business no celular com frequência, senão a conexão cai.</Texto>
          </View>
        ) : (
          <View style={estilos.bloco}>
            {ANTES.map((a) => <Item key={a.titulo} {...a} />)}
            {!conexao.cadastroDisponivel ? <Alerta tom="atencao" texto="A conexão pela Meta ainda não foi liberada na plataforma." />
              : !daAqui ? <Alerta tom="atencao" texto="Para conectar, abra o Overtraining no navegador." /> : null}
            {pronto ? <Texto variante="suave">Tudo pronto. Toque em “Continuar na Meta” e siga os passos na janela que vai abrir.</Texto> : null}
          </View>
        )}
      {erro ? <MensagemDeErro erro={erro} /> : null}
      {conexao ? (
        <PainelConfirmacao visivel={desconectar} titulo="Desconectar o WhatsApp?" perigo rotuloConfirmar="Desconectar" carregando={ocupado}
          mensagem="As conversas continuam aqui para ler. Mensagens novas não chegam e não dá para responder pelo app."
          aoConfirmar={() => confirmarDesconexao(conexao)} aoCancelar={() => setDesconectar(false)} />
      ) : null}
    </Folha>
  );
}

function Item({ Icone, titulo, texto, atencao }: { Icone: LucideIcon; titulo: string; texto: string; atencao?: boolean }) {
  const { cores } = useTema();
  return (
    <View style={estilos.item}>
      <Icone size={18} color={atencao ? cores.atencao : cores.textoSuave} aria-hidden />
      <View style={estilos.textos}>
        <Texto variante="subtitulo">{titulo}</Texto>
        <Texto variante="pequeno">{texto}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  textos: { flex: 1, minWidth: 0 },
});
