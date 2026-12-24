import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { perfilPublicoDoProfissional } from '../../api/profissionais';
import { codigoDaLoja, NAO_ENCONTRADA, ROTULO_TENTAR_DE_NOVO } from '../../dominio/loja';
import { CAMINHO_DA_BUSCA, falhaPublica, ondeAtende } from '../../dominio/profissionais';
import { tituloDaPagina } from '../../dominio/telas';
import { Carregando } from '../../ui/Estados';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { LinkTexto } from '../../ui/LinkTexto';
import { Tela } from '../../ui/Tela';
import { BotaoPublico, LARGURA_PUBLICA, TelaPublica } from '../../ui/TelaPublica';
import { useCarregar } from '../../ui/useCarregar';
import { FotoPublicaDoProfissional, PerfilDoProfissional } from './PerfilDoProfissional';
import { QueroConversar } from './QueroConversar';

/** Coluna de leitura da página do profissional. */
const LARGURA_DO_PERFIL = 640;

/**
 * Página pública de um profissional (`/profissionais/<codigo>`), sem conta. Perfil retirado, inexistente, de consultoria
 * suspensa ou chave desligada dão o mesmo "Página não encontrada.". Nada fica guardado: retirar do ar vale na próxima visita.
 */
export default function TelaDoProfissional() {
  const { codigo: bruto } = useLocalSearchParams<{ codigo?: string }>();
  // O mesmo formato do código da loja: malformado não chama a API.
  const codigo = codigoDaLoja(bruto);
  const pagina = useCarregar(codigo ? `profissional:${codigo}` : null, () => perfilPublicoDoProfissional(codigo ?? ''));
  const perfil = pagina.dadosDeOutraChave ? undefined : pagina.dados;

  const nome = perfil?.nome;
  useEffect(() => {
    if (Platform.OS === 'web') document.title = tituloDaPagina('/profissionais', nome);
  }, [nome]);

  const voltar = <LinkTexto href={CAMINHO_DA_BUSCA} texto="Ver outros profissionais" />;
  if (!codigo || pagina.erro) {
    const falha = codigo ? falhaPublica(pagina.erro) : { ...NAO_ENCONTRADA, podeTentarDeNovo: false };
    return (
      <TelaPublica titulo={falha.titulo} subtitulo={falha.texto}>
        {falha.podeTentarDeNovo ? <BotaoPublico rotulo={ROTULO_TENTAR_DE_NOVO} aoTocar={pagina.recarregar} /> : null}
        {voltar}
        <LinksDosTermos />
      </TelaPublica>
    );
  }
  if (!perfil) return <Tela largura={LARGURA_PUBLICA}><Carregando texto="Carregando o perfil…" /></Tela>;
  return (
    <TelaPublica titulo={perfil.nome} subtitulo={ondeAtende(perfil) ?? undefined} largura={LARGURA_DO_PERFIL}>
      <PerfilDoProfissional perfil={perfil} foto={
        <FotoPublicaDoProfissional codigo={perfil.codigo} nome={perfil.nome} temFoto={perfil.temFoto} versao={perfil.fotoAtualizadaEm} lado={120} />
      } />
      <QueroConversar key={perfil.codigo} codigo={perfil.codigo} consentimento={perfil.textoConsentimento} nomeDoProfissional={perfil.nome} />
      {voltar}
      <LinksDosTermos />
    </TelaPublica>
  );
}
