import { ErroApi } from '@plataforma/web';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { FormularioDaColeta } from '../../aluno/coleta/FormularioDaColeta';
import type { ConviteDeColeta, FormularioExternoDeColeta } from '../../api/avaliacaoFisicaTipos';
import type { Marca } from '../../api/tipos';
import { codigoDaAnamnese } from '../../dominio/anamnese';
import { dataDaTela } from '../../dominio/formatos';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { CampoData } from '../../ui/Campos';
import { Esqueleto } from '../../ui/Esqueleto';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { MarcaTitulo } from '../../ui/MarcaTitulo';
import { Tela } from '../../ui/Tela';
import { BotaoPublico, TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useSemFragmentoNoEndereco } from '../../ui/useSemFragmentoNoEndereco';
import { abrirConvite, consultarConvite, enviarConvite, enviarFotoDoConvite } from './apiColetaPublica';

type Fase =
  | { tipo: 'consultando' }
  | { tipo: 'invalido' }
  | { tipo: 'falhou'; texto: string }
  | { tipo: 'confirmando'; convite: ConviteDeColeta }
  | { tipo: 'preenchendo'; marca: Marca; formulario: FormularioExternoDeColeta; confirmacao: string }
  | { tipo: 'enviada'; marca: Marca };

const invalido = (e: unknown) => e instanceof ErroApi && e.status === 404;

/**
 * Coleta de avaliação por convite individual (`/coleta-de-avaliacao#codigo=...`): confirma a identidade (data de nascimento
 * ou e-mail) antes de qualquer dado, mostra só o formulário pedido (nunca o histórico) e vale um envio. O código vem do
 * fragmento, sai do endereço na hora e não é guardado. No app instalado não há fragmento: convite inválido.
 */
export function TelaColetaPublica() {
  // Mesmo formato de fragmento do link da anamnese (`#codigo=`).
  const [codigo] = useState(() => (Platform.OS === 'web' && typeof window !== 'undefined' ? codigoDaAnamnese(window.location.hash) : ''));
  useSemFragmentoNoEndereco();
  const [fase, setFase] = useState<Fase>(codigo ? { tipo: 'consultando' } : { tipo: 'invalido' });
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!codigo) return;
    let ativo = true;
    consultarConvite(codigo).then(
      (convite) => { if (ativo) setFase({ tipo: 'confirmando', convite }); },
      (e: unknown) => { if (ativo) setFase(invalido(e) ? { tipo: 'invalido' } : { tipo: 'falhou', texto: textoDoErro(e) }); },
    );
    return () => { ativo = false; };
  }, [codigo, tentativa]);

  switch (fase.tipo) {
    case 'consultando':
      return (
        <TelaPublica titulo="Coleta de avaliação" subtitulo="Abrindo o convite…">
          <Esqueleto texto="Carregando o convite" cartoes={1} />
        </TelaPublica>
      );
    case 'invalido':
      return <TelaPublica titulo="Este convite não vale mais" subtitulo="Ele é inválido, venceu ou já foi usado. Peça um novo ao seu treinador." >{null}</TelaPublica>;
    case 'falhou':
      return (
        <TelaPublica titulo="Não foi possível abrir o convite" subtitulo={fase.texto}>
          <BotaoPublico rotulo="Tentar de novo" aoTocar={() => { setFase({ tipo: 'consultando' }); setTentativa((n) => n + 1); }} />
        </TelaPublica>
      );
    case 'confirmando':
      return (
        <Confirmacao codigo={codigo} convite={fase.convite} aoInvalido={() => setFase({ tipo: 'invalido' })}
          aoAbrir={(formulario, confirmacao) => setFase({ tipo: 'preenchendo', marca: fase.convite.consultoria, formulario, confirmacao })} />
      );
    case 'enviada':
      return (
        <TelaPublica titulo="Avaliação enviada" marca={fase.marca} subtitulo={`Obrigado! ${fase.marca.nome} vai revisar. Este convite não vale mais.`}>
          {null}
        </TelaPublica>
      );
    case 'preenchendo': {
      const { marca, formulario, confirmacao } = fase;
      return (
        <Tela largura={LARGURA_FORMULARIO}>
          <View style={estilos.topo}>
            <MarcaTitulo marca={marca} tamanho="grande" />
            <View style={estilos.titulos}>
              <Texto variante="titulo" nivel={1}>{formulario.primeiroNome ? `Olá, ${formulario.primeiroNome}!` : 'Coleta de avaliação'}</Texto>
              <Texto variante="suave">{`${marca.nome} pediu medidas novas. Não precisa entrar no app.`}</Texto>
            </View>
          </View>
          <FormularioDaColeta
            videoNaPagina
            coleta={formulario.coleta}
            subirFoto={(vista, foto) => enviarFotoDoConvite(codigo, confirmacao, vista, foto)}
            enviar={(envio) => enviarConvite(codigo, confirmacao, envio)}
            aoEnviado={() => setFase({ tipo: 'enviada', marca })}
          />
          <LinksDosTermos />
        </Tela>
      );
    }
  }
}

function Confirmacao({ codigo, convite, aoAbrir, aoInvalido }: {
  codigo: string; convite: ConviteDeColeta; aoAbrir: (f: FormularioExternoDeColeta, confirmacao: string) => void; aoInvalido: () => void;
}) {
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const porData = convite.confirmacao === 'DATA_DE_NASCIMENTO';
  const valor = porData ? (dataDaTela(texto) ?? '') : texto.trim();
  const erroDoCampo = errosPorCampo(erro).confirmacao;
  const confirmar = () => {
    if (!valor) return;
    setOcupado(true);
    setErro(null);
    abrirConvite(codigo, valor).then((f) => aoAbrir(f, valor), (e: unknown) => {
      setOcupado(false);
      if (invalido(e)) aoInvalido();
      else setErro(e);
    });
  };
  return (
    <TelaPublica titulo="Confirme que é você" marca={convite.consultoria}
      subtitulo={`${convite.consultoria.nome} pediu uma coleta de avaliação. Informe ${porData ? 'sua data de nascimento' : 'o seu e-mail cadastrado'} para abrir.`}>
      {porData ? (
        <CampoData rotulo="Data de nascimento" valor={texto} aoMudar={setTexto} erro={erroDoCampo} />
      ) : (
        <Campo rotulo="E-mail" valor={texto} aoMudar={setTexto} keyboardType="email-address" inputMode="email" autoCapitalize="none"
          autoComplete="email" onSubmitEditing={confirmar} erro={erroDoCampo} />
      )}
      {erro && !erroDoCampo ? <MensagemErro texto={textoDoErro(erro)} /> : null}
      <BotaoPublico rotulo="Abrir o formulário" aoTocar={confirmar} carregando={ocupado} desabilitado={!valor}
        motivo={valor ? undefined : 'Preencha a confirmação.'} cor={convite.consultoria.corPrimaria} />
      <LinksDosTermos />
    </TelaPublica>
  );
}

const estilos = StyleSheet.create({
  topo: { gap: espaco(2) },
  titulos: { gap: espaco(0.5) },
});
