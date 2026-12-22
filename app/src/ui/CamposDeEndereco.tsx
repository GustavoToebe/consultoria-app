import { somenteDigitos, UFS } from '@plataforma/web';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type TextInputProps } from 'react-native';

import { ErroApi } from '../api/cliente';
import { buscarCep } from '../api/rotas';

import { enderecoComCep, LIMITES_ENDERECO, mascaraCep, type CampoDoEndereco, type EnderecoNoForm } from '../dominio/cadastroDoAluno';
import { separarNumeroDaRua } from '../dominio/enderecoDoNavegador';
import { espaco, fontes } from '../tema/tokens';
import { Campo, MensagemDeErro } from './Campo';
import { Texto } from './Texto';
import { EscolhaEmFolha, type OpcaoDaFolha } from './EscolhaEmFolha';
import { useFaixaDeLargura } from './useFaixaDeLargura';

const OPCOES_UF: readonly OpcaoDaFolha<string | null>[] = [{ valor: '', rotulo: 'Não informar' }, ...UFS.map((uf) => ({ valor: uf as string, rotulo: uf as string }))];

/**
 * Tokens de `autocomplete` do endereço, para o navegador preencher cada campo. Na web valem os do HTML (o Chrome não tem
 * token de número: o Número fica sem token, e o número que vier na rua é separado por `separarNumeroDaRua`). No celular
 * ficam os que o React Native mapeia direito (o Android leva `address-line1` para "região"); os `address-level*` não existem
 * no tipo do React Native, por isso o `as`. A UF é um botão de escolha, não um `input`: o navegador não a preenche (vem da
 * busca de CEP ou da escolha da pessoa).
 */
const AUTOCOMPLETE = Platform.select<Partial<Record<'cep' | 'logradouro' | 'complemento' | 'bairro' | 'cidade', string>>>({
  web: { cep: 'postal-code', logradouro: 'address-line1', complemento: 'address-line2', bairro: 'address-level3', cidade: 'address-level2' },
  default: { cep: 'postal-code', logradouro: 'street-address', cidade: 'off' },
}) as Record<string, TextInputProps['autoComplete']>;

interface Props {
  valor: EnderecoNoForm;
  aoMudar: (valor: EnderecoNoForm) => void;
  /** Erro por campo (o servidor e a conferência local usam os mesmos nomes). */
  erros?: Partial<Record<CampoDoEndereco, string | undefined>>;
  desabilitado?: boolean;
  /**
   * Dentro de uma pergunta de endereço (que já tem o rótulo "Endereço" em cima): a linha de instrução não repete
   * "Endereço" e diz se a pergunta é obrigatória. Sem isto (ficha do aluno), o subtítulo "Endereço · opcional" e a regra abaixo dele.
   */
  naPergunta?: { obrigatoria: boolean };
  /**
   * Entre `GRADE_MEDIA_A_PARTIR_DE` e `GRADE_A_PARTIR_DE`, em vez de um campo por linha: CEP · Rua / Número · Complemento /
   * Bairro / Cidade · UF. Na ficha (22/12), onde a pilha deixava a coluna da esquerda bem mais alta que a outra.
   */
  gradeMedia?: boolean;
}

/**
 * Os sete campos do endereço: o endereço inteiro é opcional, mas preenchido qualquer campo, CEP, rua, número (ou "s/n"),
 * cidade e UF são obrigatórios (marcados com *); complemento e bairro são opcionais. Grade de 4 colunas na largura toda do
 * pai (um campo por linha quando estreito). CEP com máscara, UF numa folha de escolha com o rótulo em cima. Ao completar um CEP novo (8 dígitos), rua, bairro, cidade e UF vêm da busca de CEP da própria API (o app
 * não fala com serviço de fora); se a busca falha, a pessoa preenche à mão. Um CEP que já veio preenchido (edição) não é
 * buscado de novo, para não trocar um endereço salvo. Usado na ficha do aluno e na pergunta de endereço da anamnese.
 */
export function CamposDeEndereco({ valor, aoMudar, erros = {}, desabilitado, naPergunta, gradeMedia }: Props) {
  const [buscando, setBuscando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  // `tratado`: CEP (só dígitos) que já veio preenchido ou já foi buscado: apagar um dígito e digitar o mesmo não busca de novo
  // (não troca um endereço que a pessoa corrigiu). `busca`: número da busca em curso; qualquer digitação ou sair da tela o
  // muda, e a resposta de uma busca antiga é descartada.
  const tratado = useRef(somenteDigitos(valor.cep));
  const busca = useRef(0);
  // O valor mais recente do endereço, atualizado na hora a cada mudança que sai daqui (não só depois de renderizar): o
  // preenchimento automático dispara vários `onChange` seguidos e cada um parte do resultado do anterior, nunca de um `valor`
  // velho do render; quando o pai manda outro valor, ele vale.
  const atual = useRef(valor);
  useEffect(() => { atual.current = valor; }, [valor]);
  useEffect(() => () => { busca.current += 1; }, []);
  const emitir = (parcial: Partial<EnderecoNoForm>) => {
    atual.current = { ...atual.current, ...parcial };
    aoMudar(atual.current);
  };
  const mudar = (campo: CampoDoEndereco, texto: string) => emitir({ [campo]: texto });
  // Salto de mais de um caractere = autofill ou colar: separa o número da rua na hora. Digitando, só ao sair do campo (senão
  // "Rua X, 1" viraria rua e número no meio da digitação).
  const mudarRua = (texto: string) => {
    const salto = Math.abs(texto.length - atual.current.logradouro.length) > 1;
    emitir(salto ? separarNumeroDaRua(texto, atual.current.numero) : { logradouro: texto });
  };
  const sairDaRua = () => {
    const separado = separarNumeroDaRua(atual.current.logradouro, atual.current.numero);
    if (separado.logradouro !== atual.current.logradouro) emitir(separado);
  };
  const mudarCep = (texto: string) => {
    const cep = mascaraCep(texto);
    emitir({ cep });
    const digitos = somenteDigitos(cep);
    const id = ++busca.current;
    setAviso(null);
    if (digitos.length !== 8 || digitos === tratado.current) {
      setBuscando(false);
      return;
    }
    tratado.current = digitos;
    setBuscando(true);
    buscarCep(digitos)
      .then((achado) => { if (busca.current === id) { atual.current = enderecoComCep(atual.current, achado); aoMudar(atual.current); } })
      .catch((erro: unknown) => {
        if (busca.current !== id) return;
        tratado.current = '';
        if (erro instanceof ErroApi && erro.status === 404) setAviso('CEP não encontrado. Confira o número ou preencha o endereço.');
      })
      .finally(() => { if (busca.current === id) setBuscando(false); });
  };
  // Grade de 4 colunas na largura medida (a do pai inteiro); abaixo de `GRADE_A_PARTIR_DE`, um campo por linha. A mesma árvore
  // nos dois modos (só a largura das células muda): passar de um para o outro não remonta os campos nem tira o foco.
  const { largura, aoMedir } = useFaixaDeLargura();
  const media = !!gradeMedia && largura >= GRADE_MEDIA_A_PARTIR_DE && largura < GRADE_A_PARTIR_DE;
  const emGrade = media || largura >= GRADE_A_PARTIR_DE;
  const celula = (colunas: 1 | 2 | 3 | 4) => (emGrade ? { width: larguraDaCelula(largura, colunas, VAO) } : null);
  return (
    <View style={estilos.grupo}>
      {!naPergunta ? (
        <View style={estilos.cabeca}>
          <Texto style={estilos.subtitulo}>Endereço <Texto variante="suave">· opcional</Texto></Texto>
          <Texto variante="pequeno">Se preencher, CEP, rua, número, cidade e UF são obrigatórios.</Texto>
        </View>
      ) : (
        <Texto variante="pequeno">{naPergunta.obrigatoria ? 'Informe CEP, rua, número, cidade e UF; complemento e bairro são opcionais.'
          : 'Opcional. Se preencher, CEP, rua, número, cidade e UF são obrigatórios.'}</Texto>
      )}
      <View testID="grade-do-endereco" onLayout={aoMedir} style={emGrade ? estilos.grade : estilos.pilha}>
        {/* Linha 1: CEP (1) · Rua (3). Linha 2: Número (1) · Complemento (1) · Bairro (2). Linha 3: Cidade (3) · UF (1). Cada linha
            soma 4 colunas e a seguinte quebra sozinha; a ordem do Tab é a da leitura. Na média, o Bairro tem a linha dele. */}
        <View style={celula(1)}>
          <Campo rotulo="CEP *" valor={valor.cep} aoMudar={mudarCep} erro={erros.cep} ajuda={buscando ? 'Buscando o endereço…' : aviso ?? undefined}
            keyboardType="number-pad" inputMode="numeric" autoComplete={AUTOCOMPLETE.cep} maxLength={LIMITES_ENDERECO.cep} editable={!desabilitado} />
        </View>
        <View style={[celula(3), estilos.campoLargo]}>
          <Campo rotulo="Rua, avenida… *" valor={valor.logradouro} aoMudar={mudarRua} onBlur={sairDaRua} erro={erros.logradouro} autoComplete={AUTOCOMPLETE.logradouro}
            maxLength={LIMITES_ENDERECO.logradouro} editable={!desabilitado} />
        </View>
        <View style={celula(1)}>
          <Campo rotulo="Número *" placeholder="ou s/n" valor={valor.numero} aoMudar={(t) => mudar('numero', t)} erro={erros.numero} maxLength={LIMITES_ENDERECO.numero} editable={!desabilitado} />
        </View>
        <View style={celula(media ? 3 : 1)}>
          <Campo rotulo="Complemento (opcional)" valor={valor.complemento} aoMudar={(t) => mudar('complemento', t)} erro={erros.complemento}
            autoComplete={AUTOCOMPLETE.complemento} maxLength={LIMITES_ENDERECO.complemento} editable={!desabilitado} />
        </View>
        <View style={celula(media ? 4 : 2)}>
          <Campo rotulo="Bairro (opcional)" valor={valor.bairro} aoMudar={(t) => mudar('bairro', t)} erro={erros.bairro} autoComplete={AUTOCOMPLETE.bairro}
            maxLength={LIMITES_ENDERECO.bairro} editable={!desabilitado} />
        </View>
        <View style={[celula(3), estilos.campoLargo]}>
          <Campo rotulo="Cidade *" valor={valor.cidade} aoMudar={(t) => mudar('cidade', t)} erro={erros.cidade} autoComplete={AUTOCOMPLETE.cidade} maxLength={LIMITES_ENDERECO.cidade}
            editable={!desabilitado} />
        </View>
        {/* UF com o rótulo em cima, como os campos; o botão abre a lista (folha no celular). Sem UF ele diz "—". */}
        <View style={[estilos.uf, celula(1)]}>
          <EscolhaEmFolha<string | null> rotulo="UF *" titulo="Escolha a UF" valor={valor.uf || null} opcoes={OPCOES_UF} aoMudar={(uf) => mudar('uf', uf ?? '')} rotuloDoValor="—"
            desabilitado={desabilitado} rotuloEmCima />
          {erros.uf ? <MensagemDeErro erro={erros.uf} /> : null}
        </View>
      </View>
    </View>
  );
}

/** Largura do contêiner a partir da qual o endereço vira grade: a coluna (~160 px) cabe "Complemento (opcional)" numa linha com folga (a 641 ele já quebrava em duas, 14/12). */
export const GRADE_A_PARTIR_DE = 680;
/** A partir daqui a coluna (~120 px) cabe o CEP inteiro. */
export const GRADE_MEDIA_A_PARTIR_DE = 520;
const VAO = espaco(1.5);

/**
 * Largura de uma célula de `colunas` numa grade de 4 colunas com `vao` entre elas. O `- 1`: na web o onLayout arredonda a
 * largura e a linha passaria meio pixel, jogando a última célula para baixo (o mesmo cuidado da `Grade`).
 */
export function larguraDaCelula(largura: number, colunas: number, vao: number): number {
  const coluna = (largura - 1 - 3 * vao) / 4;
  return colunas * coluna + (colunas - 1) * vao;
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1.5) },
  // Teto de campo de 560: com a barra de rolagem de 8 px a coluna passa disso em 1920.
  campoLargo: { maxWidth: 560 },
  cabeca: { gap: espaco(0.5) },
  subtitulo: { fontFamily: fontes.semi },
  pilha: { gap: VAO },
  // Topos alinhados: um erro ou uma ajuda embaixo de um campo não estica o vizinho.
  grade: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: VAO },
  uf: { gap: espaco(0.5) },
});
