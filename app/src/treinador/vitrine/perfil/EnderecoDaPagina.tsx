import { Download } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import { toQR } from 'toqr';

import { escolherEndereco, type PerfilProfissional } from '../../../api/profissionais';
import { enderecoDigitado, erroDoEndereco, linkDoProfissional, svgDoQr } from '../../../dominio/paginaDoProfissional';
import { origemDoLink } from '../../../publico/profissionais/linkDaPagina';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Campo } from '../../../ui/Campo';
import { Cartao } from '../../../ui/Cartao';
import { CodigoQr } from '../../../ui/CodigoQr';
import { focarPrimeiroComErro, separarErros } from '../../../ui/erros';
import { MensagemErro } from '../../../ui/Estados';
import { useGuardaDeSaida } from '../../../ui/GuardaDeSaida';
import { Texto } from '../../../ui/Texto';
import { baixarQr } from './baixarQr';

const semProtocolo = (link: string) => link.replace(/^https?:\/\//, '');

/** O link com nome (`/t/nome`) e o QR dele. Grava à parte de "Salvar perfil": o nome é definitivo e não mexe na versão do perfil. */
export function EnderecoDaPagina({ perfil, ocupado, aoOcupar, aoSalvar }: {
  perfil: PerfilProfissional;
  /** Outra gravação do perfil em curso. */
  ocupado: boolean;
  aoOcupar: (gravando: boolean) => void;
  aoSalvar: (endereco: string | null) => void;
}) {
  const { avisar } = useAviso();
  const { cores } = useTema();
  const campo = useRef<TextInput>(null);
  /** Nulo = mostra o que está gravado. */
  const [digitado, setDigitado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const nome = digitado ?? perfil.endereco ?? '';
  const mudou = nome !== '' && nome !== perfil.endereco;
  // Sem o "salvar" da guarda: sair da tela nunca gasta um dos nomes definitivos.
  useGuardaDeSaida(mudou, undefined, { nome: 'Endereço da página' });
  const linkDe = (endereco: string) => linkDoProfissional('', origemDoLink(), endereco);

  /** O espaço que o teclado do celular põe no fim vira hífen; ele sai quando a pessoa termina. */
  const semHifenNoFim = () => {
    const limpo = nome.replace(/-$/, '');
    if (limpo !== nome) setDigitado(limpo);
    return limpo;
  };

  const salvar = async () => {
    if (!mudou || ocupado || salvando) return;
    const limpo = semHifenNoFim();
    const invalido = erroDoEndereco(limpo);
    setErro(invalido);
    setErroGeral(null);
    if (invalido) {
      focarPrimeiroComErro({ endereco: invalido }, [['endereco', campo]]);
      return;
    }
    setSalvando(true);
    aoOcupar(true);
    try {
      aoSalvar((await escolherEndereco(limpo)).endereco);
      setDigitado(null);
      avisar('Endereço salvo.', 'sucesso');
    } catch (e) {
      const { campos, geral } = separarErros(e, ['endereco']);
      setErro(campos.endereco ?? null);
      setErroGeral(geral);
      focarPrimeiroComErro(campos, [['endereco', campo]]);
    } finally {
      setSalvando(false);
      aoOcupar(false);
    }
  };

  const baixar = async (endereco: string) => {
    try {
      if (await baixarQr(svgDoQr(toQR(linkDe(endereco))), `qr-${endereco}`)) avisar('QR code baixado.', 'sucesso');
    } catch {
      avisar('Não foi possível gerar a imagem do QR code. Tente de novo.', 'perigo');
    }
  };

  if (!perfil.id) {
    return (
      <Cartao titulo="Link e QR code">
        <Texto variante="suave">
          {perfil.endereco
            ? `O endereço ${semProtocolo(linkDe(perfil.endereco))} continua guardado para você. Salve o perfil para voltar a usar.`
            : 'Salve o perfil uma vez para escolher o endereço da sua página.'}
        </Texto>
      </Cartao>
    );
  }
  return (
    <Cartao titulo="Link e QR code">
      <View style={estilos.partes}>
        <View style={estilos.escolha}>
          <Campo ref={campo} rotulo="Endereço da página" valor={nome} placeholder="seu-nome" autoCapitalize="none" autoCorrect={false} spellCheck={false}
            autoComplete="off" returnKeyType="done" blurOnSubmit={false} editable={!salvando} erro={erro}
            aoMudar={(t) => { setDigitado(enderecoDigitado(t)); setErro(null); setErroGeral(null); }}
            onBlur={() => { const limpo = semHifenNoFim(); if (limpo && limpo !== perfil.endereco) setErro((atual) => atual ?? erroDoEndereco(limpo)); }}
            onSubmitEditing={() => void salvar()}
            ajuda={mudou ? `O link fica assim: ${semProtocolo(linkDe(nome))}` : perfil.endereco ? undefined : 'Um nome curto, sem espaço nem acento. Ele entra no fim do link.'} />
          <Texto variante="pequeno">
            Confira antes de salvar: o endereço fica reservado para você e não dá para apagar. São até 5 por pessoa; ao trocar, os anteriores continuam levando à
            sua página.
          </Texto>
          {erroGeral ? <MensagemErro texto={erroGeral} /> : null}
          <Botao rotulo="Salvar endereço" tipo="secundario" carregando={salvando} desabilitado={!mudou || ocupado}
            motivo={ocupado ? 'Espere a outra gravação terminar.' : nome ? 'Nada mudou.' : 'Escreva o endereço.'} aoTocar={() => void salvar()} />
        </View>
        {perfil.endereco ? (
          <View role="group" aria-label="QR code da página" style={estilos.qr}>
            <View style={[estilos.moldura, { borderColor: cores.divisor }]}>
              <CodigoQr conteudo={linkDe(perfil.endereco)} tamanho={168} descricao={`QR code que abre ${semProtocolo(linkDe(perfil.endereco))}`} />
            </View>
            <View style={estilos.doQr}>
              <Texto variante="rotulo">Seu link</Texto>
              <Texto selectable>{semProtocolo(linkDe(perfil.endereco))}</Texto>
              <Botao rotulo="Baixar QR code" tipo="secundario" Icone={Download} desabilitado={!perfil.publicado} motivo="Publique para baixar."
                aoTocar={() => void baixar(perfil.endereco!)} />
            </View>
          </View>
        ) : null}
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  // Lado a lado quando o cartão tem espaço para as duas partes; senão o QR desce.
  partes: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(4), rowGap: espaco(3) },
  escolha: { flexGrow: 1, flexShrink: 1, flexBasis: 300, maxWidth: 560, gap: espaco(1) },
  qr: { flexGrow: 1, flexShrink: 1, flexBasis: 300, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(2) },
  // A margem branca do QR é parte dele: a linha mostra onde ela termina.
  moldura: { borderWidth: 1, borderRadius: RAIO_CONTROLE, overflow: 'hidden' },
  doQr: { flexGrow: 1, flexShrink: 1, flexBasis: 160, gap: espaco(1) },
});
