import { AtSign, Eye } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import type { ConsultoriaResponse } from '../../api/tipos';
import { mascaraTelefone } from '../../dominio/cadastroDoAluno';
import { linkParaFalarComOTreinador, NOME_DO_REMETENTE_MAXIMO, problemasDoContato, RESPONDER_PARA_MAXIMO } from '../../dominio/contatoDaConsultoria';
import { remetenteDosEmails } from '../../dominio/previaDaMarca';
import { corpoDasRedes, erroDaRede, formDasRedes, REDES_DA_CONSULTORIA, redesAlteradas, valoresDasRedesDaConsultoria, type ValoresDasRedes } from '../../dominio/redesSociais';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, fontes } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { colunasDoContato } from '../../dominio/arranjoDaMarca';
import type { CartaoDoFormulario } from './CartoesDoFormulario';
import { ComPrevia } from './ComPrevia';
import { PreviaDoContato } from './PreviaDoContato';
import { RedesDoContato } from './RedesDoContato';
import { RodapeDeSalvar } from './RodapeDeSalvar';
import { useSalvarConsultoria } from './useSalvarConsultoria';

interface Props {
  consultoria: ConsultoriaResponse;
  aoSalvar: (c: ConsultoriaResponse) => void;
  aoConflito: () => void;
}

const ROTULO_DO_WHATSAPP = 'WhatsApp da consultoria';

/**
 * Contato da consultoria (Configurações › Contato, 27/11; saiu da Marca): WhatsApp, remetente e "responder para" dos
 * e-mails e as redes sociais, com a prévia ao vivo da Conta do aluno e do e-mail de lembrete (28/11, o padrão da Marca).
 * Grava no mesmo `PUT /consultoria/marca`, com o resto como está gravado, pelo rodapé fixo (Cancelar volta ao salvo).
 * O WhatsApp é guardado como a API o devolve, `(45) 99999-8888`; o +55 fica fixo ao lado do campo.
 */
export function FormContato({ consultoria, aoSalvar, aoConflito }: Props) {
  const { usuario } = useSessao();
  const { avisar } = useAviso();
  const contatoSalvo = { whatsapp: consultoria.whatsapp ?? '', emailRemetenteNome: consultoria.emailRemetenteNome ?? '', emailResponderPara: consultoria.emailResponderPara ?? '' };
  const [contato, setContato] = useState(contatoSalvo);
  const campoDoWhatsApp = useRef<TextInput>(null);
  // Salvar e cancelar sobem a rodada: as redes em edição voltam à leitura.
  const [rodada, setRodada] = useState(0);
  const mudarContato = (campo: keyof typeof contato) => (valor: string) => setContato((atual) => ({ ...atual, [campo]: valor }));
  const problemas = problemasDoContato(contato);
  const valido = Object.keys(problemas).length === 0;
  const contatoAlterado = (Object.keys(contato) as (keyof typeof contato)[]).some((k) => contato[k].trim() !== contatoSalvo[k].trim());
  // Redes sociais: uma linha por rede adicionada, com o link gravado (a API normaliza o `@usuario`); depois de salvar, volta ao que ela devolveu.
  // Rede removida some das chaves: `corpoDasRedes` manda em branco e a API apaga; `redesAlteradas` conta a remoção como alteração.
  const redesSalvas = formDasRedes(consultoria.redesSociais);
  const [redes, setRedes] = useState<ValoresDasRedes>(() => valoresDasRedesDaConsultoria(consultoria.redesSociais));
  const { salvar, salvando, erro, campos } = useSalvarConsultoria({ consultoria, aoSalvar, aoConflito, sucesso: 'Contato salvo.' });
  const errosDasRedes = Object.fromEntries(REDES_DA_CONSULTORIA.flatMap((r) => { const e = erroDaRede(campos, r); return e ? [[r, e]] : []; }));
  const alterado = contatoAlterado || redesAlteradas(redes, redesSalvas);
  // "Testar" só com um número que o aluno conseguiria usar (o mesmo link do "Falar com o treinador").
  const linkDoWhatsApp = contato.whatsapp.trim() && !problemas.whatsapp ? linkParaFalarComOTreinador(contato.whatsapp) : null;
  const nomeDoRemetente = [...contato.emailRemetenteNome].length;

  const enviar = () => salvar(
    // Os três sempre: em branco apaga na API.
    { whatsapp: contato.whatsapp.trim(), emailRemetenteNome: contato.emailRemetenteNome.trim(), emailResponderPara: contato.emailResponderPara.trim(), redesSociais: corpoDasRedes(redes) },
    (c) => { setRedes(valoresDasRedesDaConsultoria(c.redesSociais)); setRodada((n) => n + 1); },
  );
  const cancelar = () => {
    setContato(contatoSalvo);
    setRedes(valoresDasRedesDaConsultoria(consultoria.redesSociais));
    setRodada((n) => n + 1);
    // O rodapé some com os botões: o foco vai ao primeiro campo (que continua na tela).
    campoDoWhatsApp.current?.focus();
  };

  const cartoes: CartaoDoFormulario[] = [
    { chave: 'whatsapp', peso: 20, conteudo: (
      <Cartao titulo="Como o aluno fala com você" style={estilos.estica}>
        <View style={estilos.campoDoWhatsApp}>
          <Texto variante="rotulo" aria-hidden>{ROTULO_DO_WHATSAPP}</Texto>
          <View style={estilos.linhaDoWhatsApp}>
            <Texto style={estilos.pais} aria-hidden>+55</Texto>
            <View style={estilos.whatsapp}>
              <Campo ref={campoDoWhatsApp} rotulo={ROTULO_DO_WHATSAPP} rotuloOculto rotuloAcessivel={ROTULO_DO_WHATSAPP}
                valor={contato.whatsapp} aoMudar={(t) => mudarContato('whatsapp')(mascaraTelefone(t))}
                erro={problemas.whatsapp ?? campos.whatsapp} keyboardType="phone-pad" inputMode="tel" autoComplete="tel" textContentType="telephoneNumber"
                maxLength={15} placeholder="(45) 99999-9999" />
            </View>
            {linkDoWhatsApp ? (
              <Botao rotulo="Testar: abrir conversa ↗" rotuloAcessivel="Testar: abrir conversa no WhatsApp (abre fora do app)" tipo="fantasma"
                aoTocar={() => void abrirLinkExterno(linkDoWhatsApp).then((ok) => { if (!ok) avisar('Não foi possível abrir o WhatsApp.', 'perigo'); })} />
            ) : null}
          </View>
          <Texto variante="pequeno">Opcional. Aparece em Conta › Falar com o treinador; vazio, o botão some para o aluno.</Texto>
        </View>
      </Cartao>
    ) },
    { chave: 'emails', peso: 32, conteudo: (
      <Cartao style={estilos.estica} titulo="E-mails do app" descricao="De quem o lembrete de cobrança e o convite de equipe parecem vir.">
        {/* Os dois campos lado a lado na largura toda do cartão (cada um com 240 ou mais); senão, um embaixo do outro. */}
        <View style={estilos.campos}>
        <View style={estilos.campoMedio}>
          <Campo rotulo="Nome que aparece nos e-mails" valor={contato.emailRemetenteNome} aoMudar={mudarContato('emailRemetenteNome')}
            erro={problemas.emailRemetenteNome ?? campos.emailRemetenteNome} autoComplete="off" maxLength={NOME_DO_REMETENTE_MAXIMO}
            placeholder={consultoria.marca.nome} sufixo={`${nomeDoRemetente}/${NOME_DO_REMETENTE_MAXIMO}`}
            ajuda="Vazio, vai o nome da consultoria." />
        </View>
        <View style={estilos.campoMedio}>
          <Campo rotulo="Responder para" valor={contato.emailResponderPara} aoMudar={mudarContato('emailResponderPara')}
            erro={problemas.emailResponderPara ?? campos.emailResponderPara} keyboardType="email-address" inputMode="email" autoCapitalize="none"
            autoComplete="email" spellCheck={false} maxLength={RESPONDER_PARA_MAXIMO} placeholder={usuario?.email || undefined}
            ajuda="As respostas aos e-mails chegam aqui." />
        </View>
        </View>
      </Cartao>
    ) },
    { chave: 'redes', peso: 17, conteudo: (
      <Cartao style={estilos.estica} titulo="Redes sociais">
        <View style={estilos.redes}>
          <ListaComIcones itens={[
            { icone: Eye, texto: 'O aluno vê as preenchidas na Conta, como botões que abrem fora do app.' },
            { icone: AtSign, texto: 'Use @usuário ou o link do perfil; no site, o link completo.' },
          ]} />
          <RedesDoContato redesPermitidas={REDES_DA_CONSULTORIA} valores={redes} aoMudar={setRedes} erros={errosDasRedes} versao={rodada} />
        </View>
      </Cartao>
    ) },
  ];

  // 15/12 (pedido do Gustavo): sem `esticar`. Os cartões ficam com o vão de sempre e, se a coluna deles for mais curta que a
  // prévia, a diferença fica no fim dela; a prévia gruda ao rolar quando cabe na janela.
  return (
    <ComPrevia
      colunas={colunasDoContato}
      cartoes={cartoes}
      previa={(arranjo, colunas) => (
        <PreviaDoContato marca={consultoria.marca} temWhatsApp={!!linkDoWhatsApp} redes={redes} arranjo={arranjo} colunas={colunas}
          remetente={problemas.emailRemetenteNome ? consultoria.marca.nome : remetenteDosEmails(contato.emailRemetenteNome, consultoria.marca.nome)}
          responderPara={problemas.emailResponderPara ? '' : contato.emailResponderPara} />
      )}
      fim={(
        <>
          {erro && Object.keys(campos).length === 0 ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
          <RodapeDeSalvar alterado={alterado} rotulo="Salvar contato" salvando={salvando} aoSalvar={enviar} aoCancelar={cancelar}
            motivo={valido ? null : 'Corrija os campos marcados.'} />
        </>
      )}
    />
  );
}

const estilos = StyleSheet.create({
  campoDoWhatsApp: { gap: espaco(0.5) },
  linhaDoWhatsApp: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1), flexWrap: 'wrap' },
  // A mesma altura da caixa do campo (44), para o +55 ficar na linha do texto digitado.
  pais: { fontFamily: fontes.semi, fontSize: 16, lineHeight: 44 },
  whatsapp: { width: 240, maxWidth: '100%', flexShrink: 1 },
  campos: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(3), rowGap: espaco(2) },
  // Duas colunas iguais na largura toda do cartão; abaixo de 240 cada (o cartão do celular), uma embaixo da outra.
  campoMedio: { flexGrow: 1, flexShrink: 1, flexBasis: 240 },
  redes: { gap: espaco(2) },
  // Só o último cartão de cada coluna cresce (o invólucro dele em `CartoesDoFormulario`); nos outros, não faz nada.
  estica: { flexGrow: 1 },
});
