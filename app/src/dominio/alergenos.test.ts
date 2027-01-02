import type { AlergenosDaDieta, AlimentoComAlergeno } from '../api/tipos';
import { avisoGeralDeAlergeno, avisosDeAlergeno, separarAssinatura, suplementoNoPlano, TEXTO_DA_RESTRICAO, TEXTO_DO_ALUNO_RESTRITO } from './alergenos';
import { normalizarDieta } from './dieta';

const alimento = (alimentoId: string, nome: string, contem: string[], mais: Partial<AlimentoComAlergeno> = {}): AlimentoComAlergeno =>
  ({ alimentoId, nome, contem, sempre: [], naoUsar: true, ...mais });
const dados = (alergias: string[], alimentos: AlimentoComAlergeno[], mais: Partial<AlergenosDaDieta> = {}): AlergenosDaDieta =>
  ({ restrito: false, alergias, semAlerta: [], alimentos, ...mais });
const item = (alimentoId: string | null, nome: string) => ({ alimentoId, nome });
const textos = (...args: Parameters<typeof avisosDeAlergeno>) => avisosDeAlergeno(...args).map((a) => a.texto);

const queijo = item('q', 'Queijo fictício');
const arroz = item('a', 'Arroz fictício');

test.each(['Leite', 'Lactose', 'Amendoim', 'Ovos', 'Peixes', 'Trigo', 'Glúten'])('%s: contém quando veio do servidor, senão não conferido', (rotulo) => {
  const d = dados([rotulo], [alimento('q', 'Queijo fictício', [rotulo])]);
  expect(textos([queijo], d)).toEqual([`Contém ${rotulo.toLowerCase()}`]);
  expect(textos([arroz], d)).toEqual([`Não conferido para ${rotulo.toLowerCase()}, veja o rótulo`]);
});

test('troca: o substituto é um alimento e tem o próprio aviso', () => {
  const d = dados(['Leite'], [alimento('q', 'Queijo fictício', ['Leite'])]);
  const comTroca = { ...arroz, substitutos: [queijo] };
  expect(textos([comTroca], d)).toEqual(['Não conferido para leite, veja o rótulo']);
  expect(textos([comTroca.substitutos[0]], d)).toEqual(['Contém leite']);
});

test('prato (receita): um item contém, o prato contém; um não conferido, o prato não conferido', () => {
  const d = dados(['Leite', 'Peixes'], [alimento('q', 'Queijo fictício', ['Leite'])]);
  expect(textos([arroz, queijo], d)).toEqual(['Contém leite', 'Não conferido para peixes, veja o rótulo']);
  expect(textos([queijo, arroz], dados(['Leite'], d.alimentos))).toEqual(['Contém leite']);
});

test('renomeado ou digitado à mão não está conferido; a alergia ao próprio alimento continua', () => {
  const d = dados(['Leite'], [alimento('q', 'Queijo fictício', ['Leite'], { sempre: ['Queijo fictício'] })]);
  expect(textos([item('q', 'Pasta de outra coisa')], d)).toEqual(['Cuidado registrado: Queijo fictício', 'Não conferido para leite, veja o rótulo']);
  expect(textos([item(null, 'Queijo fictício')], d)).toEqual(['Não conferido para leite, veja o rótulo']);
});

test('alergia a um alimento: os outros ficam "Não conferido para X" e ele não repete', () => {
  const d = dados(['Camarão cru'], [alimento('c', 'Camarão cru', [], { sempre: ['Camarão cru'] })]);
  expect(textos([item('c', 'Camarão cru')], d)).toEqual(['Cuidado registrado: Camarão cru']);
  expect(textos([item('x', 'Camarão no champagne')], d)).toEqual(['Não conferido para camarão cru, veja o rótulo']);
  // No prato, o que já saiu como cuidado não volta como não conferido.
  expect(textos([item('c', 'Camarão cru'), arroz], d)).toEqual(['Cuidado registrado: Camarão cru']);
});

test('escrito à mão com o grupo do cuidado marca; com alimento, quem manda é o servidor', () => {
  const d = dados(['Frutas'], [], { grupos: [{ grupo: 'Frutas', naoUsar: true }] });
  expect(avisosDeAlergeno([{ ...item(null, 'Fruta da casa'), grupo: 'frutas' }], d)).toEqual([{ tom: 'perigo', texto: 'Cuidado registrado: Frutas' }]);
  expect(textos([{ ...item(null, 'Arroz da casa'), grupo: 'Cereais' }], d)).toEqual(['Não conferido para frutas, veja o rótulo']);
  expect(textos([{ ...item('a', 'Arroz'), grupo: 'Frutas' }], d)).toEqual(['Não conferido para frutas, veja o rótulo']);
});

test('suplemento da biblioteca: a marca junto do nome não é renomear; o alimentoId sobrevive ao editor', () => {
  const d = dados(['Leite'], [alimento('w', 'Whey Fictício', ['Leite'])]);
  const linha = { alimentoId: 'w', nome: 'Whey Fictício (Marca X)' };
  expect(textos([suplementoNoPlano(linha)], d)).toEqual(['Contém leite']);
  expect(textos([suplementoNoPlano({ ...linha, nome: 'Outra coisa' })], d)).toEqual(['Não conferido para leite, veja o rótulo']);
  expect(textos([item('w', 'Whey Fictício (Marca X)')], d)).toEqual(['Não conferido para leite, veja o rótulo']);
  expect(normalizarDieta({ suplementacao: [linha] }).suplementacao[0].alimentoId).toBe('w');
});

test('a assinatura dos alertas sai da lista de avisos antes de ir para a tela', () => {
  const aviso = { field: 'refeicoes[0].opcoes[0].itens[0]', message: 'aviso' };
  expect(separarAssinatura([aviso, { field: 'assinaturaDosAlertas', message: 'abc' }])).toEqual({ assinatura: 'abc', campos: [aviso] });
  expect(separarAssinatura([aviso])).toEqual({ assinatura: undefined, campos: [aviso] });
});

test('vermelho só com "Não usar"; não conferido é neutro', () => {
  const cuidado = dados(['Lactose'], [alimento('q', 'Queijo fictício', ['Lactose'], { naoUsar: false })]);
  expect(avisosDeAlergeno([queijo], cuidado)[0].tom).toBe('atencao');
  expect(avisosDeAlergeno([queijo], dados(['Lactose'], [alimento('q', 'Queijo fictício', ['Lactose'])]))[0].tom).toBe('perigo');
  expect(avisosDeAlergeno([arroz], cuidado)[0].tom).toBe('neutro');
});

test('sem acesso ao dado sensível: a restrição aparece sem o motivo', () => {
  const d = dados([], [alimento('q', 'Queijo fictício', [], { naoUsar: false })], { restrito: true });
  expect(textos([queijo], d)).toEqual([TEXTO_DA_RESTRICAO]);
  expect(textos([arroz], d)).toEqual([]);
  expect(avisoGeralDeAlergeno(d)).toBe(TEXTO_DO_ALUNO_RESTRITO);
});

test('sem cuidado (ou chave desligada) não há aviso; cuidado só escrito avisa no alto', () => {
  expect(textos([queijo], null)).toEqual([]);
  expect(avisoGeralDeAlergeno(undefined)).toBeNull();
  expect(avisoGeralDeAlergeno(dados([], [], { semAlerta: ['corante fictício'] }))).toBe('Cuidado sem alerta automático: corante fictício. Veja o rótulo.');
});

test('nunca diz que não contém, que é liberado ou seguro', () => {
  const d = dados(['Leite'], [alimento('q', 'Queijo fictício', ['Leite'])], { semAlerta: ['x'] });
  const tudo = [...textos([arroz, queijo], d), ...textos([arroz], d), avisoGeralDeAlergeno(d), TEXTO_DA_RESTRICAO, TEXTO_DO_ALUNO_RESTRITO].join(' ');
  expect(tudo).not.toMatch(/não contém|liberado|seguro/i);
});
