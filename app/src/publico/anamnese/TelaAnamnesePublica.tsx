import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import type { Marca } from '../../api/tipos';
import { codigoDaAnamnese } from '../../dominio/anamnese';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { Esqueleto } from '../../ui/Esqueleto';
import { textoDoErro } from '../../ui/erros';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { LinkTexto } from '../../ui/LinkTexto';
import { MarcaTitulo } from '../../ui/MarcaTitulo';
import { Tela } from '../../ui/Tela';
import { BotaoPublico, TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useSemFragmentoNoEndereco } from '../../ui/useSemFragmentoNoEndereco';
import { consultarAnamnesePublica, type AnamnesePublica } from './apiAnamnesePublica';
import { TEXTO_LINK_INVALIDO, TEXTO_MUITAS_TENTATIVAS, tipoDoErroDaAnamnese } from './errosDaAnamnesePublica';
import { FormularioAnamnesePublica } from './FormularioAnamnesePublica';

/** Onde a página está. Um estado só: cada fase traz o que ela mostra. */
type Fase =
  | { tipo: 'consultando' }
  | { tipo: 'invalido' }
  | { tipo: 'falhou'; titulo: string; texto: string }
  | { tipo: 'respondendo'; anamnese: AnamnesePublica }
  | { tipo: 'enviada'; marca: Marca; primeiroNome: string | null };

function falhaDaConsulta(e: unknown): Fase {
  const tipo = tipoDoErroDaAnamnese(e);
  if (tipo === 'invalido') return { tipo: 'invalido' };
  if (tipo === 'sem-internet') return { tipo: 'falhou', titulo: 'Sem internet', texto: 'Confira a conexão e tente de novo.' };
  if (tipo === 'limite') return { tipo: 'falhou', titulo: 'Muitas tentativas', texto: TEXTO_MUITAS_TENTATIVAS };
  return { tipo: 'falhou', titulo: 'Não foi possível abrir a anamnese', texto: textoDoErro(e) };
}

/**
 * Anamnese por link de uso único (`/anamnese#codigo=...`, D8 e D9): o aluno responde sem entrar no app. O código vem do
 * fragmento, é lido no primeiro render e sai do endereço logo depois (nada no histórico, captura ou link copiado); vai só no
 * corpo das chamadas. A página mostra a marca da consultoria e o primeiro nome, nada do cadastro. Link inválido, vencido,
 * renovado ou já usado é um estado só, sem dizer qual. O fragmento só existe na web: no app instalado a página mostra o link
 * inválido (o aluno logado responde em `/aluno/anamnese`).
 */
export function TelaAnamnesePublica() {
  const [codigo] = useState(() => (Platform.OS === 'web' && typeof window !== 'undefined' ? codigoDaAnamnese(window.location.hash) : ''));
  // Lido acima (valor inicial): agora o fragmento sai do endereço.
  useSemFragmentoNoEndereco();
  const [fase, setFase] = useState<Fase>(codigo ? { tipo: 'consultando' } : { tipo: 'invalido' });
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!codigo) return;
    let ativo = true;
    consultarAnamnesePublica(codigo).then(
      (anamnese) => { if (ativo) setFase({ tipo: 'respondendo', anamnese }); },
      (e: unknown) => { if (ativo) setFase(falhaDaConsulta(e)); },
    );
    return () => { ativo = false; };
  }, [codigo, tentativa]);

  // Aba do navegador com o nome da consultoria (o layout raiz não a conhece: aqui não há sessão).
  const marca = fase.tipo === 'respondendo' ? fase.anamnese.consultoria : fase.tipo === 'enviada' ? fase.marca : null;
  const nomeDaConsultoria = marca?.nome;
  useEffect(() => {
    if (Platform.OS === 'web' && nomeDaConsultoria) document.title = `Anamnese · ${nomeDaConsultoria}`;
  }, [nomeDaConsultoria]);

  const linkInvalido = () => setFase({ tipo: 'invalido' });

  switch (fase.tipo) {
    case 'consultando':
      return (
        <TelaPublica titulo="Anamnese" subtitulo="Abrindo o link…">
          <Esqueleto texto="Carregando a anamnese" cartoes={1} />
        </TelaPublica>
      );
    case 'invalido':
      return (
        <TelaPublica titulo={TEXTO_LINK_INVALIDO.titulo} subtitulo={`${TEXTO_LINK_INVALIDO.texto} Se você já usa o app, pode responder por lá.`}>
          <View style={estilos.links}><LinkTexto href="/aluno/entrar" texto="Entrar no app" /></View>
        </TelaPublica>
      );
    case 'falhou':
      return (
        <TelaPublica titulo={fase.titulo} subtitulo={fase.texto}>
          <BotaoPublico rotulo="Tentar de novo" aoTocar={() => { setFase({ tipo: 'consultando' }); setTentativa((n) => n + 1); }} />
        </TelaPublica>
      );
    case 'enviada':
      return (
        <TelaPublica titulo="Anamnese enviada" marca={fase.marca}
          subtitulo={`Obrigado${fase.primeiroNome ? `, ${fase.primeiroNome}` : ''}! ${fase.marca.nome} já recebeu suas respostas. Este link não vale mais.`}>
          <View style={estilos.links}><LinkTexto href="/aluno/entrar" texto="Entrar no app" /></View>
        </TelaPublica>
      );
    case 'respondendo': {
      const { anamnese } = fase;
      const { consultoria, primeiroNome } = anamnese;
      return (
        <Tela largura={LARGURA_FORMULARIO}>
          <View style={estilos.topo}>
            <MarcaTitulo marca={consultoria} tamanho="grande" />
            <View style={estilos.titulos}>
              <Texto variante="titulo" nivel={1}>{primeiroNome ? `Olá, ${primeiroNome}!` : 'Anamnese'}</Texto>
              <Texto variante="suave">{`Responda a anamnese de ${consultoria.nome}. Não precisa entrar no app.`}</Texto>
            </View>
          </View>
          <FormularioAnamnesePublica codigo={codigo} anamnese={anamnese} aoLinkInvalido={linkInvalido}
            aoEnviada={() => setFase({ tipo: 'enviada', marca: consultoria, primeiroNome })}
            reconsultar={() => consultarAnamnesePublica(codigo).then(
              (nova) => setFase({ tipo: 'respondendo', anamnese: nova }),
              (e: unknown) => { if (tipoDoErroDaAnamnese(e) === 'invalido') linkInvalido(); },
            )} />
          <LinksDosTermos />
        </Tela>
      );
    }
  }
}

const estilos = StyleSheet.create({
  topo: { gap: espaco(2) },
  titulos: { gap: espaco(0.5) },
  links: { alignItems: 'center' },
});
