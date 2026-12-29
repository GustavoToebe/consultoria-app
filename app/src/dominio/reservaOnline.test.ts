import type { JanelaDeAtendimento } from '../api/reserva';
import {
  conferirHorarios, copiarDia, credencialDoFragmento, diasComHorarios, diasDaExcecao, errosDoPedido, escolherDia, excecaoNoDia, excecoesQueValem,
  exemploDeHorarios, hojeNoFuso, horariosMudaram, horariosSalvos, ligarDia, linkDeReserva, linkDigitado, LINK_NOVO, MAXIMO_DE_TRECHOS, minutosDaSemana,
  minutosDoDia, mudarTrecho, somarTrecho, textoDaExcecao, textoDoDia, tirarTrecho,
} from './reservaOnline';

const FUSO = 'America/Sao_Paulo';
const j = (dia: number, inicio: string, fim: string): JanelaDeAtendimento => ({ dia, inicio, fim });
const da = (janelas: JanelaDeAtendimento[]) => horariosSalvos({ fuso: FUSO, janelas });
const VAZIO = da([]);
const SEGUNDA = [j(1, '08:00:00', '12:00:00')];

describe('reserva online', () => {
  it('agrupa os inícios por dia no fuso do profissional', () => {
    // 01:00 UTC de 2 de março ainda é dia 1º, às 22:00, em Brasília.
    const dias = diasComHorarios(['2027-03-01T12:00:00Z', '2027-03-02T01:00:00Z', '2027-03-02T12:00:00Z'], 'America/Sao_Paulo');
    expect(dias.map((d) => d.horas.map((h) => h.rotulo))).toEqual([['09:00', '22:00'], ['09:00']]);
    expect(dias[0].porExtenso).toBe('segunda-feira, 1 de março');
  });

  it('ligar um dia vazio traz o horário do último dia editado; sem nenhum, o padrão', () => {
    const segunda = ligarDia(VAZIO, 0, true);
    expect(textoDoDia(segunda.semana[0])).toBe('08:00 às 12:00 · 14:00 às 18:00');
    const mudada = mudarTrecho(segunda, 0, segunda.semana[0].trechos[0].id, { inicio: '07:00' });
    expect(textoDoDia(ligarDia(mudada, 2, true).semana[2])).toBe('07:00 às 12:00 · 14:00 às 18:00');
    // Um trecho pela metade não serve de modelo.
    const pelaMetade = mudarTrecho(da(SEGUNDA), 0, '0-0', { fim: '1' });
    expect(textoDoDia(ligarDia(pelaMetade, 1, true).semana[1])).toBe('08:00 às 12:00 · 14:00 às 18:00');
  });

  it('desligar e religar devolve os trechos, e o dia desligado não vai para a API', () => {
    const desligado = ligarDia(da(SEGUNDA), 0, false);
    expect(conferirHorarios(desligado).janelas).toEqual([]);
    expect(textoDoDia(desligado.semana[0])).toBe('Não atende');
    expect(horariosMudaram(desligado, { fuso: FUSO, janelas: SEGUNDA })).toBe(true);
    const religado = ligarDia(desligado, 0, true);
    expect(textoDoDia(religado.semana[0])).toBe('08:00 às 12:00');
    expect(horariosMudaram(religado, { fuso: FUSO, janelas: SEGUNDA })).toBe(false);
    expect(horariosMudaram({ ...religado, fuso: 'America/Manaus' }, { fuso: FUSO, janelas: SEGUNDA })).toBe(true);
  });

  it('soma e tira trechos: sugere depois do último e desliga o dia ao tirar o único', () => {
    let dia = somarTrecho(da(SEGUNDA), 0);
    expect(textoDoDia(dia.semana[0])).toBe('08:00 às 12:00 · 14:00 às 18:00');
    dia = somarTrecho(somarTrecho(dia, 0), 0);
    expect(dia.semana[0].trechos.slice(2).map((t) => [t.inicio, t.fim])).toEqual([['20:00', '22:00'], ['', '']]);
    for (let i = 0; i < 10; i++) dia = somarTrecho(dia, 0);
    expect(dia.semana[0].trechos).toHaveLength(MAXIMO_DE_TRECHOS);
    expect(tirarTrecho(da(SEGUNDA), 0, '0-0').semana[0]).toEqual({ ligado: false, trechos: [] });
  });

  it('copia o dia para os escolhidos, mesmo para quem já tinha horário', () => {
    const h = copiarDia(da([...SEGUNDA, j(3, '10:00', '11:00')]), 0, [0, 1, 2]);
    expect(h.semana.map(textoDoDia).slice(0, 4)).toEqual(['08:00 às 12:00', '08:00 às 12:00', '08:00 às 12:00', 'Não atende']);
    expect(new Set(h.semana.flatMap((d) => d.trechos.map((t) => t.id))).size).toBe(3);
  });

  it('soma o dia e a semana sem contar o trecho que ainda não vale', () => {
    const h = da([...SEGUNDA, j(1, '14:00', '18:00'), j(2, '08:00', '09:30')]);
    expect(minutosDoDia(h.semana[0])).toBe(480);
    expect(minutosDaSemana(h)).toBe(570);
    expect(minutosDaSemana(mudarTrecho(h, 1, '1-0', { fim: '07:00' }))).toBe(480);
    expect(minutosDaSemana(ligarDia(h, 0, false))).toBe(90);
  });

  it('põe o erro no trecho certo', () => {
    const { erros } = conferirHorarios(da([
      j(1, '12:00', '08:00'), j(2, '08:00', '10:00'), j(2, '09:00', '11:00'), j(2, '11:00', '12:00'), j(3, '', '10:00'), j(4, '08:00', '9'), j(5, '08:00', '08:00'),
    ]));
    expect(erros).toEqual({
      '0-0': { campo: 'fim', mensagem: 'O fim precisa ser depois do início.' },
      '1-1': { campo: 'inicio', mensagem: 'Este horário se sobrepõe a 08:00 às 10:00.' },
      '2-0': { campo: 'inicio', mensagem: 'Informe o início.' },
      '3-0': { campo: 'fim', mensagem: 'O fim não é uma hora válida.' },
      '4-0': { campo: 'fim', mensagem: 'O fim precisa ser depois do início.' },
    });
  });

  it('manda as janelas na ordem do relógio e compara com o salvo sem ligar para a ordem', () => {
    const salvo = { fuso: FUSO, janelas: [j(1, '14:00:00', '18:00:00'), ...SEGUNDA] };
    const h = horariosSalvos(salvo);
    expect(conferirHorarios(h).janelas).toEqual([j(1, '08:00', '12:00'), j(1, '14:00', '18:00')]);
    expect(horariosMudaram(h, salvo)).toBe(false);
    const trocado = mudarTrecho(mudarTrecho(h, 0, '0-0', { inicio: '14:00', fim: '18:00' }), 0, '0-1', { inicio: '08:00', fim: '12:00' });
    expect(horariosMudaram(trocado, salvo)).toBe(false);
  });

  it('dias sem atendimento: o que passou some, pelo dia do fuso', () => {
    // 01:00 UTC de 2 de março ainda é dia 1º em Brasília.
    const hoje = hojeNoFuso(FUSO, new Date('2027-03-02T01:00:00Z'));
    expect(hoje).toBe('2027-03-01');
    const excecoes = [{ de: '2027-12-25', ate: '2027-12-25' }, { de: '2027-02-20', ate: '2027-03-01' }, { de: '2027-02-01', ate: '2027-02-28' }];
    expect(excecoesQueValem(excecoes, hoje)).toEqual([excecoes[1], excecoes[0]]);
    expect([excecaoNoDia(excecoes, '2027-02-25'), excecaoNoDia(excecoes, '2027-03-02')]).toEqual([true, false]);
  });

  it('escolhe o período pelo primeiro e pelo último dia', () => {
    const um = escolherDia(null, '2027-01-22');
    expect(um).toEqual({ de: '2027-01-22', ate: null });
    expect(escolherDia(um, '2027-01-18')).toEqual({ de: '2027-01-18', ate: '2027-01-22' });
    expect(escolherDia(um, '2027-01-22')).toEqual({ de: '2027-01-22', ate: '2027-01-22' });
    expect(escolherDia({ de: '2027-01-18', ate: '2027-01-22' }, '2027-02-01')).toEqual({ de: '2027-02-01', ate: null });
    expect(diasDaExcecao({ de: '2027-01-18', ate: '2027-01-22' })).toBe(5);
    expect([['2027-12-25', '2027-12-25'], ['2027-01-18', '2027-01-22'], ['2027-01-28', '2027-02-03'], ['2027-12-28', '2028-01-03']]
      .map(([de, ate]) => textoDaExcecao({ de, ate }))).toEqual(['25/12/2027', '18 a 22/01/2027', '28/01 a 03/02/2027', '28/12/2027 a 03/01/2028']);
  });

  it('o exemplo do link usa a conta da API: um início a cada duração mais pausa, enquanto couber', () => {
    const janelas = [...SEGUNDA, j(1, '14:00:00', '15:30:00'), j(6, '09:00', '13:00')];
    expect(exemploDeHorarios(janelas, { duracao: '60', intervalo: '15' })).toEqual({ dia: 'na segunda', horas: ['08:00', '09:15', '10:30', '14:00'] });
    // Não cabe na segunda, mas cabe no sábado.
    expect(exemploDeHorarios([j(1, '08:00', '09:00'), j(6, '09:00', '13:00')], { duracao: '120', intervalo: '0' })).toEqual({ dia: 'no sábado', horas: ['09:00', '11:00'] });
    expect(exemploDeHorarios(SEGUNDA, { duracao: '300', intervalo: '0' })).toEqual({ dia: 'na segunda', horas: [] });
    expect(exemploDeHorarios([], { duracao: '60', intervalo: '0' })).toBeNull();
    expect(exemploDeHorarios(SEGUNDA, { duracao: '5', intervalo: '0' })).toBeNull();
  });

  it('o link só vai com os números dentro da faixa', () => {
    expect(linkDigitado({ ...LINK_NOVO, nome: ' Avaliação ', local: '' }).corpo).toEqual({
      nome: 'Avaliação', duracaoMinutos: 60, intervaloMinutos: 0, antecedenciaHoras: 12, diasAFrente: 14, local: null,
    });
    const { corpo, erros } = linkDigitado({ ...LINK_NOVO, duracao: '5', dias: '61' });
    expect(corpo).toBeUndefined();
    expect(Object.keys(erros).sort()).toEqual(['dias', 'duracao', 'nome']);
  });

  it('confere o contato e lê a credencial só do fragmento no formato certo', () => {
    expect(Object.keys(errosDoPedido({ nome: 'a', whatsapp: '', email: 'x' })).sort()).toEqual(['email', 'nome', 'whatsapp']);
    expect(errosDoPedido({ nome: 'Maria', whatsapp: '(45) 99999-0000', email: 'maria@example.com' })).toEqual({});
    expect(credencialDoFragmento('#token=abcdefghij1234567890_-')).toBe('abcdefghij1234567890_-');
    expect(credencialDoFragmento('#token=<script>')).toBeNull();
    expect(linkDeReserva('abc', 'https://exemplo.test/')).toBe('https://exemplo.test/reservar/abc');
  });
});
