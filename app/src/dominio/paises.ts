/**
 * Países e códigos de discagem (DDI) para o telefone com país (`dominio/telefone.ts`). ISO 3166-1 alfa-2, nome em português
 * e o DDI só com dígitos. DDI compartilhado: o +1 é uma linha só para Estados Unidos e Canadá e o +7 para Rússia e
 * Cazaquistão; os demais países do +1 (Caribe, Porto Rico, Guam) levam o DDI completo com o código de área, para a separação
 * por maior prefixo achá-los. Territórios que dividem o DDI com o país principal (Mayotte, Jersey, Åland...) ficam de fora.
 */
export interface Pais {
  iso: string;
  nome: string;
  ddi: string;
}

/** Os da região primeiro, na ordem combinada; o resto em ordem alfabética sem acento. */
const PRIMEIROS = ['BR', 'AR', 'UY', 'PY', 'CL', 'BO', 'PT'];

const TABELA: readonly (readonly [string, string, string])[] = [
  ['AF', 'Afeganistão', '93'], ['ZA', 'África do Sul', '27'], ['AL', 'Albânia', '355'], ['DE', 'Alemanha', '49'],
  ['AD', 'Andorra', '376'], ['AO', 'Angola', '244'], ['AI', 'Anguila', '1264'], ['AG', 'Antígua e Barbuda', '1268'],
  ['SA', 'Arábia Saudita', '966'], ['DZ', 'Argélia', '213'], ['AR', 'Argentina', '54'], ['AM', 'Armênia', '374'],
  ['AW', 'Aruba', '297'], ['AU', 'Austrália', '61'], ['AT', 'Áustria', '43'], ['AZ', 'Azerbaijão', '994'],
  ['BS', 'Bahamas', '1242'], ['BH', 'Bahrein', '973'], ['BD', 'Bangladesh', '880'], ['BB', 'Barbados', '1246'],
  ['BE', 'Bélgica', '32'], ['BZ', 'Belize', '501'], ['BJ', 'Benin', '229'], ['BM', 'Bermudas', '1441'],
  ['BY', 'Bielorrússia', '375'], ['BO', 'Bolívia', '591'], ['BA', 'Bósnia e Herzegovina', '387'], ['BW', 'Botsuana', '267'],
  ['BR', 'Brasil', '55'], ['BN', 'Brunei', '673'], ['BG', 'Bulgária', '359'], ['BF', 'Burkina Faso', '226'],
  ['BI', 'Burundi', '257'], ['BT', 'Butão', '975'], ['CV', 'Cabo Verde', '238'], ['CM', 'Camarões', '237'],
  ['KH', 'Camboja', '855'], ['QA', 'Catar', '974'], ['TD', 'Chade', '235'], ['CL', 'Chile', '56'],
  ['CN', 'China', '86'], ['CY', 'Chipre', '357'], ['CO', 'Colômbia', '57'], ['KM', 'Comores', '269'],
  ['CG', 'Congo', '242'], ['KP', 'Coreia do Norte', '850'], ['KR', 'Coreia do Sul', '82'], ['CI', 'Costa do Marfim', '225'],
  ['CR', 'Costa Rica', '506'], ['HR', 'Croácia', '385'], ['CU', 'Cuba', '53'], ['CW', 'Curaçao', '599'],
  ['DK', 'Dinamarca', '45'], ['DJ', 'Djibuti', '253'], ['DM', 'Dominica', '1767'], ['EG', 'Egito', '20'],
  ['SV', 'El Salvador', '503'], ['AE', 'Emirados Árabes Unidos', '971'], ['EC', 'Equador', '593'], ['ER', 'Eritreia', '291'],
  ['SK', 'Eslováquia', '421'], ['SI', 'Eslovênia', '386'], ['ES', 'Espanha', '34'], ['US', 'Estados Unidos e Canadá', '1'],
  ['EE', 'Estônia', '372'], ['SZ', 'Essuatíni', '268'], ['ET', 'Etiópia', '251'], ['FJ', 'Fiji', '679'],
  ['PH', 'Filipinas', '63'], ['FI', 'Finlândia', '358'], ['FR', 'França', '33'], ['GA', 'Gabão', '241'],
  ['GM', 'Gâmbia', '220'], ['GH', 'Gana', '233'], ['GE', 'Geórgia', '995'], ['GI', 'Gibraltar', '350'],
  ['GD', 'Granada', '1473'], ['GR', 'Grécia', '30'], ['GL', 'Groenlândia', '299'], ['GP', 'Guadalupe', '590'],
  ['GU', 'Guam', '1671'], ['GT', 'Guatemala', '502'], ['GY', 'Guiana', '592'], ['GF', 'Guiana Francesa', '594'],
  ['GN', 'Guiné', '224'], ['GQ', 'Guiné Equatorial', '240'], ['GW', 'Guiné-Bissau', '245'], ['HT', 'Haiti', '509'],
  ['HN', 'Honduras', '504'], ['HK', 'Hong Kong', '852'], ['HU', 'Hungria', '36'], ['YE', 'Iêmen', '967'],
  ['KY', 'Ilhas Cayman', '1345'], ['CK', 'Ilhas Cook', '682'], ['FO', 'Ilhas Faroé', '298'], ['FK', 'Ilhas Malvinas', '500'],
  ['MP', 'Ilhas Marianas do Norte', '1670'], ['MH', 'Ilhas Marshall', '692'], ['NF', 'Ilha Norfolk', '672'],
  ['SB', 'Ilhas Salomão', '677'], ['TC', 'Ilhas Turcas e Caicos', '1649'], ['VI', 'Ilhas Virgens Americanas', '1340'],
  ['VG', 'Ilhas Virgens Britânicas', '1284'], ['IN', 'Índia', '91'], ['ID', 'Indonésia', '62'], ['IR', 'Irã', '98'],
  ['IQ', 'Iraque', '964'], ['IE', 'Irlanda', '353'], ['IS', 'Islândia', '354'], ['IL', 'Israel', '972'],
  ['IT', 'Itália', '39'], ['JM', 'Jamaica', '1876'], ['JP', 'Japão', '81'], ['JO', 'Jordânia', '962'],
  ['KI', 'Kiribati', '686'], ['KW', 'Kuwait', '965'], ['LA', 'Laos', '856'], ['LS', 'Lesoto', '266'],
  ['LV', 'Letônia', '371'], ['LB', 'Líbano', '961'], ['LR', 'Libéria', '231'], ['LY', 'Líbia', '218'],
  ['LI', 'Liechtenstein', '423'], ['LT', 'Lituânia', '370'], ['LU', 'Luxemburgo', '352'], ['MO', 'Macau', '853'],
  ['MK', 'Macedônia do Norte', '389'], ['MG', 'Madagascar', '261'], ['MY', 'Malásia', '60'], ['MW', 'Malawi', '265'],
  ['MV', 'Maldivas', '960'], ['ML', 'Mali', '223'], ['MT', 'Malta', '356'], ['MA', 'Marrocos', '212'],
  ['MQ', 'Martinica', '596'], ['MU', 'Maurício', '230'], ['MR', 'Mauritânia', '222'], ['MX', 'México', '52'],
  ['MM', 'Mianmar', '95'], ['FM', 'Micronésia', '691'], ['MZ', 'Moçambique', '258'], ['MD', 'Moldávia', '373'],
  ['MC', 'Mônaco', '377'], ['MN', 'Mongólia', '976'], ['ME', 'Montenegro', '382'], ['MS', 'Montserrat', '1664'],
  ['NA', 'Namíbia', '264'], ['NR', 'Nauru', '674'], ['NP', 'Nepal', '977'], ['NI', 'Nicarágua', '505'],
  ['NE', 'Níger', '227'], ['NG', 'Nigéria', '234'], ['NU', 'Niue', '683'], ['NO', 'Noruega', '47'],
  ['NC', 'Nova Caledônia', '687'], ['NZ', 'Nova Zelândia', '64'], ['OM', 'Omã', '968'], ['NL', 'Países Baixos', '31'],
  ['PW', 'Palau', '680'], ['PS', 'Palestina', '970'], ['PA', 'Panamá', '507'], ['PG', 'Papua-Nova Guiné', '675'],
  ['PK', 'Paquistão', '92'], ['PY', 'Paraguai', '595'], ['PE', 'Peru', '51'], ['PF', 'Polinésia Francesa', '689'],
  ['PL', 'Polônia', '48'], ['PR', 'Porto Rico', '1787'], ['PT', 'Portugal', '351'], ['KE', 'Quênia', '254'],
  ['KG', 'Quirguistão', '996'], ['GB', 'Reino Unido', '44'], ['CF', 'República Centro-Africana', '236'],
  ['CD', 'República Democrática do Congo', '243'], ['DO', 'República Dominicana', '1809'], ['CZ', 'República Tcheca', '420'],
  ['RE', 'Reunião', '262'], ['RO', 'Romênia', '40'], ['RW', 'Ruanda', '250'], ['RU', 'Rússia e Cazaquistão', '7'],
  ['WS', 'Samoa', '685'], ['AS', 'Samoa Americana', '1684'], ['SM', 'San Marino', '378'], ['SH', 'Santa Helena', '290'],
  ['LC', 'Santa Lúcia', '1758'], ['KN', 'São Cristóvão e Névis', '1869'], ['PM', 'São Pedro e Miquelão', '508'],
  ['ST', 'São Tomé e Príncipe', '239'], ['VC', 'São Vicente e Granadinas', '1784'], ['SC', 'Seicheles', '248'],
  ['SN', 'Senegal', '221'], ['SL', 'Serra Leoa', '232'], ['RS', 'Sérvia', '381'], ['SG', 'Singapura', '65'],
  ['SX', 'Sint Maarten', '1721'], ['SY', 'Síria', '963'], ['SO', 'Somália', '252'], ['LK', 'Sri Lanka', '94'],
  ['SD', 'Sudão', '249'], ['SS', 'Sudão do Sul', '211'], ['SE', 'Suécia', '46'], ['CH', 'Suíça', '41'],
  ['SR', 'Suriname', '597'], ['TJ', 'Tadjiquistão', '992'], ['TH', 'Tailândia', '66'], ['TW', 'Taiwan', '886'],
  ['TZ', 'Tanzânia', '255'], ['TL', 'Timor-Leste', '670'], ['TG', 'Togo', '228'], ['TK', 'Tokelau', '690'],
  ['TO', 'Tonga', '676'], ['TT', 'Trinidad e Tobago', '1868'], ['TN', 'Tunísia', '216'], ['TM', 'Turcomenistão', '993'],
  ['TR', 'Turquia', '90'], ['TV', 'Tuvalu', '688'], ['UA', 'Ucrânia', '380'], ['UG', 'Uganda', '256'],
  ['UY', 'Uruguai', '598'], ['UZ', 'Uzbequistão', '998'], ['VU', 'Vanuatu', '678'], ['VE', 'Venezuela', '58'],
  ['VN', 'Vietnã', '84'], ['WF', 'Wallis e Futuna', '681'], ['ZM', 'Zâmbia', '260'], ['ZW', 'Zimbábue', '263'],
];

const semAcento = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const ordem = (p: Pais) => {
  const i = PRIMEIROS.indexOf(p.iso);
  return i < 0 ? PRIMEIROS.length : i;
};

/** Todos os países na ordem de exibição. */
export const PAISES: readonly Pais[] = TABELA.map(([iso, nome, ddi]) => ({ iso, nome, ddi }))
  .sort((a, b) => ordem(a) - ordem(b) || (semAcento(a.nome) < semAcento(b.nome) ? -1 : semAcento(a.nome) > semAcento(b.nome) ? 1 : 0));

const POR_ISO = new Map(PAISES.map((p) => [p.iso, p]));
const POR_DDI = new Map(PAISES.map((p) => [p.ddi, p]));

export const paisPorIso = (iso: string | null | undefined): Pais | undefined => (iso ? POR_ISO.get(iso) : undefined);
export const paisPorDdi = (ddi: string): Pais | undefined => POR_DDI.get(ddi);

/** O país do DDI mais longo que começa `digitos` (o DDI tem até 4 dígitos), ou `undefined`. */
export function paisPeloPrefixo(digitos: string): Pais | undefined {
  for (let n = Math.min(4, digitos.length); n > 0; n--) {
    const p = POR_DDI.get(digitos.slice(0, n));
    if (p) return p;
  }
  return undefined;
}

/** Busca por nome sem acento ("para" acha Paraguai) ou pelo começo do DDI ("595" e "+595" acham Paraguai). Vazio = todos. */
export function buscarPaises(termo: string): readonly Pais[] {
  const t = termo.trim();
  if (!t) return PAISES;
  if (/^\+?\d+$/.test(t)) {
    const d = t.replace('+', '');
    return PAISES.filter((p) => p.ddi.startsWith(d));
  }
  const n = semAcento(t);
  return PAISES.filter((p) => semAcento(p.nome).includes(n));
}
