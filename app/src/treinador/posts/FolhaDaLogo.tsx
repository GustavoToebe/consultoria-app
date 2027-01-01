import { router } from 'expo-router';
import { Check, Download, Image, Share2, Sparkles, UserLock } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { pngDaLogo, previasDeLogo, zipDaLogo, type ModeloDeLogo } from '../../api/posts';
import { enviarLogo } from '../../api/rotas';
import { PreviaDaArte } from '../../arte/PreviaDaArte';
import { erroForaDoTeste, MENSAGEM_FORA_DO_TESTE } from '../../dominio/recursoForaDoTeste';
import { baixarComparacao } from '../../fotos/baixarComparacao';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { anexarLogo } from '../marca/anexarLogo';
import { GradeDeAmostras, OpcaoDeAmostra } from '../marca/GradeDeAmostras';

const WEB = Platform.OS === 'web';
export const NOMES_DO_MODELO: Record<ModeloDeLogo, string> = { MINIMALISTA: 'Minimalista', IMPACTO: 'Impacto', ELEGANTE: 'Elegante', MODERNO: 'Moderno', NEON: 'Neon' };
/** O modelo que combina com o estilo dos posts; o estilo sem modelo (Manchete e Post de texto) cai no Minimalista. */
export const modeloDoEstilo = (estilo: string | undefined): ModeloDeLogo => (estilo && estilo in NOMES_DO_MODELO ? estilo as ModeloDeLogo : 'MINIMALISTA');
const POR_LINHA = 3;
/** O anel de seleção em volta da prévia, dos dois lados. */
const ANEL = 8;

/**
 * Cinco logos montadas pelo servidor com o nome e a cor da consultoria: sem IA e sem créditos. "Usar como minha logo" envia pela
 * rota da logo (a principal e a de fundo escuro), que pede `MARCA_ALTERAR` e administrador; "Só baixar" não altera nada.
 */
export function FolhaDaLogo({ aoFechar }: { aoFechar: () => void }) {
  const { marca, pode, perfilEquipe, emTeste, atualizarMarca } = useSessao();
  const { avisar } = useAviso();
  const { cores } = useTema();
  const podeTrocar = !!perfilEquipe?.acessoTotal && pode('MARCA_ALTERAR');
  const [modelo, setModelo] = useState<ModeloDeLogo>(() => modeloDoEstilo(marca?.estiloDosPosts));
  const [nome, setNome] = useState(marca?.nome ?? '');
  const escrito = nome.trim();
  // O desenho acompanha a digitação sem um pedido por letra.
  const [pedido, setPedido] = useState(escrito);
  useEffect(() => {
    const espera = setTimeout(() => setPedido(escrito), 400);
    return () => clearTimeout(espera);
  }, [escrito]);
  const previas = useCarregar(pedido || null, previasDeLogo);
  const [medida, setMedida] = useState(0);
  const [fazendo, setFazendo] = useState<'baixar' | 'usar' | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [recusadaNoTeste, setRecusadaNoTeste] = useState(false);
  const foraDoTeste = emTeste || recusadaNoTeste;
  const nomeRecusado = codigoApi(previas.erro) === 'LOGO_NOME_INVALIDO' ? textoDoErro(previas.erro) : null;
  const semDesenho = !escrito ? 'Escreva o nome da logo.' : nomeRecusado;

  const largura = Math.max(48, Math.floor((medida - (POR_LINHA - 1) * espaco(0.5) - 1) / POR_LINHA) - ANEL);

  const baixar = async () => {
    setFazendo('baixar');
    setErro(null);
    try {
      await baixarComparacao(await zipDaLogo(escrito, modelo), 'logo.zip');
      if (WEB) avisar('Arquivos baixados.', 'sucesso');
    } catch (e) {
      setErro(textoDoErro(e));
    } finally {
      setFazendo(null);
    }
  };

  const enviar = async (png: Blob, escura: boolean) => {
    const dados = new FormData();
    await anexarLogo(dados, { uri: '', fileName: 'logo.png', file: png }, 'image/png');
    return enviarLogo(dados, escura);
  };
  const usar = async () => {
    setConfirmar(false);
    setFazendo('usar');
    setErro(null);
    let trocada = false;
    try {
      // Os dois desenhos antes do primeiro envio: um recusado (429) não deixa só uma das logos trocada.
      const principal = await pngDaLogo(escrito, modelo, 'PARA_O_APP');
      const escura = await pngDaLogo(escrito, modelo, 'PARA_O_APP_ESCURA');
      atualizarMarca(await enviar(principal, false));
      trocada = true;
      atualizarMarca(await enviar(escura, true));
      avisar('Logo trocada.', 'sucesso');
      aoFechar();
    } catch (e) {
      if (erroForaDoTeste(e)) setRecusadaNoTeste(true);
      else setErro(trocada ? `A logo principal foi trocada, mas a de fundo escuro não. Tente de novo. ${textoDoErro(e)}` : textoDoErro(e));
    } finally {
      setFazendo(null);
    }
  };
  const temLogo = !!(marca?.logoUrl || marca?.logoEscuraUrl);

  return (
    <Folha visivel titulo="Criar a minha logo" largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular aoFechar={aoFechar}
      statusDoRodape={erro ? <Alerta tom="perigo" texto={erro} /> : undefined}
      rodape={(
        <>
          <Botao rotulo={WEB ? 'Só baixar' : 'Só compartilhar'} tipo={podeTrocar ? 'secundario' : undefined} Icone={WEB ? Download : Share2} carregando={fazendo === 'baixar'}
            desabilitado={semDesenho !== null || fazendo === 'usar'} motivo={semDesenho ?? undefined} aoTocar={() => void baixar()} />
          {podeTrocar ? (
            <Botao rotulo="Usar como minha logo" Icone={Check} carregando={fazendo === 'usar'} desabilitado={foraDoTeste || semDesenho !== null || fazendo === 'baixar'}
              motivo={foraDoTeste ? MENSAGEM_FORA_DO_TESTE : semDesenho ?? undefined} aoTocar={() => (temLogo ? setConfirmar(true) : void usar())} />
          ) : null}
        </>
      )}>
      <View style={estilos.corpo} onLayout={(e) => setMedida(e.nativeEvent.layout.width)}>
        <Campo rotulo="Nome na logo" valor={nome} aoMudar={(v) => { setNome(v); setErro(null); }} erro={nomeRecusado ?? undefined} maxLength={60} ajuda="Só muda o desenho: o nome da consultoria continua o mesmo." />
        {previas.erro && !nomeRecusado ? <MensagemErro texto={textoDoErro(previas.erro)} erro={previas.erro} tentarDeNovo={previas.recarregar} /> : null}
        {!previas.dados && previas.carregando ? <Esqueleto texto="Desenhando as logos" /> : null}
        {medida > 0 && previas.dados ? (
          <GradeDeAmostras rotulo="Modelo da logo" minimo={48} maximo={POR_LINHA} colunas={POR_LINHA}>
            {previas.dados.map(({ modelo: valor, arte }) => (
              <OpcaoDeAmostra key={valor} nome={NOMES_DO_MODELO[valor]} selecionada={modelo === valor} largura={largura}
                altura={Math.round((largura * arte.altura) / arte.largura)} raio={8} aoEscolher={() => { setModelo(valor); setErro(null); }}>
                <View aria-hidden importantForAccessibility="no-hide-descendants">
                  <PreviaDaArte arte={arte} largura={largura} nome={NOMES_DO_MODELO[valor]} logoUrl={null} foto={() => null} />
                </View>
              </OpcaoDeAmostra>
            ))}
            {podeTrocar ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Já tenho logo" accessibilityHint="Abre a tela Marca para enviar a sua."
                onPress={() => { aoFechar(); router.push('/treinador/marca'); }} style={estilos.celula}>
                {(estado) => (
                  <View style={[estilos.jaTenho, { width: largura, height: Math.round((largura * previas.dados![0].arte.altura) / previas.dados![0].arte.largura),
                    borderColor: cores.bordaCampo, backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
                    <Image aria-hidden size={20} color={cores.textoSuave} />
                    <Texto variante="pequeno">Já tenho logo</Texto>
                  </View>
                )}
              </Pressable>
            ) : null}
          </GradeDeAmostras>
        ) : null}
        <ListaComIcones itens={[
          { icone: Download, nome: 'Vem com quatro arquivos', texto: 'Clara, escura, fundo transparente e quadrada para o perfil.' },
          { icone: Sparkles, nome: 'Não gasta créditos', texto: 'É montada com o seu nome e a sua cor.' },
          ...(podeTrocar ? [] : [{ icone: UserLock, texto: 'Só o administrador troca a logo da consultoria.' }]),
        ]} />
      </View>
      <PainelConfirmacao visivel={confirmar} titulo="Trocar a logo?" rotuloConfirmar="Trocar a logo"
        mensagem="A logo de agora, e a de fundo escuro, saem e entra a que você escolheu. Ela aparece no app, nos PDFs, nos e-mails e nos posts."
        aoConfirmar={() => void usar()} aoCancelar={() => setConfirmar(false)} />
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  // A mesma folga do anel de seleção das amostras, para os seis quadros alinharem.
  celula: { alignItems: 'center', paddingTop: ANEL / 2 },
  jaTenho: { alignItems: 'center', justifyContent: 'center', gap: espaco(0.5), borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO_CONTROLE },
});
