//! O que a IA recebe e o que ela devolve. A resposta só fala em números de palavra e de vídeo; aqui, sem IA, ela é conferida
//! antes de qualquer corte: frase entra inteira ou não entra, e de dentro dela só sai hesitação ou repetição.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

use crate::Erro;
use crate::fala::Palavra;
use crate::medir::Video;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Modelo {
    Aula,
    Sequencia,
    Vlog,
}

impl Modelo {
    pub fn ler(nome: &str) -> Option<Self> {
        match nome {
            "aula" => Some(Self::Aula),
            "sequencia" => Some(Self::Sequencia),
            "vlog" => Some(Self::Vlog),
            _ => None,
        }
    }

    /// Duração máxima, em segundos.
    pub fn teto(self) -> f64 {
        match self {
            Self::Aula | Self::Vlog => 90.0,
            Self::Sequencia => 60.0,
        }
    }
}

const TITULO: usize = 60;
const LEGENDA: usize = 1000;

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Resposta {
    pub titulo: String,
    #[serde(default)]
    pub legenda: String,
    #[serde(default)]
    pub hashtags: Vec<String>,
    /// A frase que abre o vídeo: primeira e última palavra dela.
    #[serde(default)]
    pub abertura: Option<[u32; 2]>,
    /// O que fica, na ordem de sair: primeira e última palavra de cada trecho.
    #[serde(default)]
    pub trechos: Vec<[u32; 2]>,
    /// Vídeo sem fala por cima destas palavras.
    #[serde(default)]
    pub cenas: Vec<Cena>,
    /// Vídeo sozinho, com o som dele, depois desta palavra.
    #[serde(default)]
    pub respiro: Option<Respiro>,
    /// Vídeo da última cena.
    #[serde(default)]
    pub encerramento: Option<usize>,
    /// Só na sequência: os vídeos, na ordem de sair.
    #[serde(default)]
    pub ordem: Vec<usize>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Cena {
    pub sobre: [u32; 2],
    pub video: usize,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Respiro {
    pub depois_de: u32,
    pub video: usize,
}

/// O pedido à IA: texto numerado, tempos e o que cada vídeo é. Nunca caminho, nome de arquivo, som ou imagem.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Pedido<'a> {
    pub modelo: Modelo,
    pub maximo_segundos: f64,
    pub videos: Vec<VideoDoPedido<'a>>,
    pub frases: Vec<FraseDoPedido>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoDoPedido<'a> {
    pub video: usize,
    pub segundos: f64,
    pub tem_fala: bool,
    pub gravado_em: Option<&'a str>,
}

#[derive(Debug, Serialize)]
pub struct FraseDoPedido {
    pub video: usize,
    pub ini: f64,
    pub fim: f64,
    /// `12:supino 13:reto`
    pub texto: String,
}

pub fn pedido<'a>(modelo: Modelo, videos: &'a [Video], com_fala: &[bool], palavras: &[Palavra]) -> Pedido<'a> {
    let decimo = |t: f64| (t * 10.0).round() / 10.0;
    Pedido {
        modelo,
        maximo_segundos: modelo.teto(),
        videos: videos
            .iter()
            .enumerate()
            .map(|(i, v)| VideoDoPedido {
                video: i,
                segundos: decimo(v.segundos),
                tem_fala: com_fala[i],
                gravado_em: v.gravado_em.as_deref(),
            })
            .collect(),
        frases: palavras
            .chunk_by(|a, b| a.frase == b.frase && a.video == b.video)
            .map(|f| FraseDoPedido {
                video: f[0].video,
                ini: decimo(f[0].ini),
                fim: decimo(f[f.len() - 1].fim),
                texto: f.iter().map(|p| format!("{}:{}", p.id, p.texto)).collect::<Vec<_>>().join(" "),
            })
            .collect(),
    }
}

/// Já conferido: faixas de palavras seguidas, na ordem de sair.
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Conferido {
    pub abertura: Vec<[u32; 2]>,
    pub trechos: Vec<[u32; 2]>,
    /// O que a IA tirou de dentro de uma frase e não era hesitação nem repetição: voltou.
    pub restauradas: Vec<u32>,
}

pub fn conferir(modelo: Modelo, videos: usize, com_fala: &[bool], palavras: &[Palavra], r: &Resposta) -> Result<Conferido, Erro> {
    let recusa = |motivo| Err(Erro::Lista(motivo));
    if r.titulo.chars().count() > TITULO || r.legenda.chars().count() > LEGENDA || r.hashtags.len() > 5 {
        return recusa("texto grande demais");
    }
    let cenas = r.cenas.iter().map(|c| c.video).chain(r.respiro.iter().map(|c| c.video)).chain(r.encerramento);
    for v in cenas.chain(r.ordem.iter().copied()) {
        if v >= videos {
            return recusa("vídeo que não existe");
        }
        if modelo != Modelo::Sequencia && com_fala[v] {
            return recusa("vídeo de fala usado como cena");
        }
    }
    if modelo == Modelo::Sequencia {
        let unicos: BTreeSet<_> = r.ordem.iter().collect();
        if r.ordem.is_empty() || unicos.len() != r.ordem.len() || !r.trechos.is_empty() {
            return recusa("ordem dos vídeos inválida");
        }
        return Ok(Conferido::default());
    }
    let existe = |[de, ate]: [u32; 2]| de <= ate && achar(palavras, de).is_some() && achar(palavras, ate).is_some();
    if r.trechos.is_empty() || !r.trechos.iter().chain(&r.abertura).chain(r.cenas.iter().map(|c| &c.sobre)).all(|f| existe(*f)) {
        return recusa("palavra que não existe");
    }
    let ids: Vec<u32> = r.trechos.iter().flat_map(|[de, ate]| *de..=*ate).collect();
    if ids.iter().collect::<BTreeSet<_>>().len() != ids.len() {
        return recusa("palavra repetida");
    }
    if r.respiro.as_ref().is_some_and(|x| !ids.contains(&x.depois_de)) {
        return recusa("respiro fora da fala");
    }
    let mut c = Conferido::default();
    let mut vistas = BTreeSet::new();
    let mut ultima = None;
    for grupo in frases_dos(palavras, &ids) {
        let frase = grupo[0].frase;
        if !vistas.insert(frase) || !grupo.is_sorted_by_key(|p| p.id) {
            return recusa("frase partida ou fora de ordem");
        }
        if modelo == Modelo::Vlog && ultima.is_some_and(|u| frase < u) {
            return recusa("vlog fora da ordem de gravação");
        }
        ultima = Some(frase);
        completar(palavras, &grupo, &mut c.trechos, &mut c.restauradas);
    }
    if let Some([de, ate]) = r.abertura {
        let dentro: Vec<u32> = (de..=ate).collect();
        let grupos = frases_dos(palavras, &dentro);
        if grupos.len() != 1 {
            return recusa("abertura com mais de uma frase");
        }
        completar(palavras, &grupos[0], &mut c.abertura, &mut c.restauradas);
    }
    Ok(c)
}

pub fn achar(palavras: &[Palavra], id: u32) -> Option<&Palavra> {
    palavras.binary_search_by_key(&id, |p| p.id).ok().map(|i| &palavras[i])
}

fn frases_dos<'a>(palavras: &'a [Palavra], ids: &[u32]) -> Vec<Vec<&'a Palavra>> {
    let achadas: Vec<&Palavra> = ids.iter().filter_map(|id| achar(palavras, *id)).collect();
    achadas.chunk_by(|a, b| a.frase == b.frase).map(<[_]>::to_vec).collect()
}

/// Devolve à frase o que não podia sair e junta em `saida` as faixas seguidas.
fn completar(palavras: &[Palavra], ficam: &[&Palavra], saida: &mut Vec<[u32; 2]>, restauradas: &mut Vec<u32>) {
    let frase: Vec<&Palavra> = palavras.iter().filter(|p| p.frase == ficam[0].frase).collect();
    let ids: BTreeSet<u32> = ficam.iter().map(|p| p.id).collect();
    let mut inteira = Vec::new();
    let mut i = 0;
    while i < frase.len() {
        let fica = ids.contains(&frase[i].id);
        let j = (i..frase.len()).find(|j| ids.contains(&frase[*j].id) != fica).unwrap_or(frase.len());
        if fica {
            inteira.extend(&frase[i..j]);
        } else if !pode_sair(&frase[i..j], &frase[j..]) {
            restauradas.extend(frase[i..j].iter().map(|p| p.id));
            inteira.extend(&frase[i..j]);
        }
        i = j;
    }
    for p in inteira {
        match saida.last_mut() {
            Some(f) if f[1] + 1 == p.id && achar(palavras, f[1]).is_some_and(|a| a.video == p.video) => f[1] = p.id,
            _ => saida.push([p.id, p.id]),
        }
    }
}

fn limpa(texto: &str) -> String {
    texto.chars().filter(|c| c.is_alphanumeric()).flat_map(char::to_lowercase).collect()
}

/// `fora` sai se for só hesitação, ou se `resto` recomeça com as mesmas palavras. Negação nunca sai.
fn pode_sair(fora: &[&Palavra], resto: &[&Palavra]) -> bool {
    let nega = |p: &&Palavra| matches!(limpa(&p.texto).as_str(), "não" | "nao" | "nunca" | "nem" | "jamais" | "sem");
    if fora.iter().any(nega) {
        return false;
    }
    let mut todas = fora.iter().zip(fora.iter().skip(1).chain(resto.first()).map(Some).chain([None]));
    if todas.all(|(p, seguinte)| hesitacao(p, seguinte.copied())) {
        return true;
    }
    let iguais = fora.iter().zip(resto).take_while(|(a, b)| limpa(&a.texto) == limpa(&b.texto)).count();
    // Repetição inteira, ou começo refeito ("a gente vai fazer, a gente vai começar").
    iguais == fora.len() || (iguais >= 2 && fora.len() <= iguais + 4)
}

fn hesitacao(p: &Palavra, seguinte: Option<&Palavra>) -> bool {
    let texto = limpa(&p.texto);
    let mut letras: Vec<char> = texto.chars().collect();
    letras.dedup();
    let curta: String = letras.into_iter().collect();
    match curta.as_str() {
        "hã" | "ã" | "ah" | "hum" | "uh" | "eh" | "ahn" | "hãn" | "hm" | "né" => true,
        // "é" também é verbo: só conta como hesitação arrastado ou seguido de pausa.
        "é" | "e" => texto.chars().count() > 1 || p.texto.contains("..") || p.texto.contains('…')
            || seguinte.is_some_and(|s| s.ini - p.fim > 0.25),
        _ => false,
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    /// Uma palavra por segundo; ponto final fecha a frase; `|` é pausa.
    fn fala(texto: &str) -> Vec<Palavra> {
        let (mut frase, mut t, mut saida) = (0, 0.0, Vec::new());
        for pedaco in texto.split(' ') {
            if pedaco == "|" {
                t += 0.5;
                continue;
            }
            saida.push(Palavra { id: saida.len() as u32, video: 0, texto: pedaco.into(), ini: t, fim: t + 0.4, frase });
            t += 0.42;
            frase += pedaco.ends_with('.') as u32;
        }
        saida
    }

    fn com(trechos: &[[u32; 2]]) -> Resposta {
        Resposta { trechos: trechos.to_vec(), ..Default::default() }
    }

    fn aula(texto: &str, r: &Resposta) -> Result<Conferido, Erro> {
        conferir(Modelo::Aula, 2, &[true, false], &fala(texto), r)
    }

    #[test]
    fn tira_hesitacao_e_repeticao() {
        let c = aula("Hoje ééé o supino o supino reto.", &com(&[[0, 0], [4, 6]])).unwrap();
        assert_eq!((c.trechos, c.restauradas), (vec![[0, 0], [4, 6]], vec![]));
    }

    #[test]
    fn palavra_com_sentido_volta() {
        let c = aula("Não prende a respiração.", &com(&[[1, 3]])).unwrap();
        assert_eq!((c.trechos, c.restauradas), (vec![[0, 3]], vec![0]));
        let c = aula("O supino é importante demais.", &com(&[[0, 1], [3, 4]])).unwrap();
        assert_eq!(c.restauradas, [2]);
        let c = aula("Nunca trava nunca trava o cotovelo.", &com(&[[2, 5]])).unwrap();
        assert_eq!(c.restauradas, [0, 1]);
    }

    #[test]
    fn e_com_pausa_e_hesitacao() {
        let c = aula("Hoje é | supino.", &com(&[[0, 0], [2, 2]])).unwrap();
        assert!(c.restauradas.is_empty());
    }

    #[test]
    fn metade_de_frase_volta_inteira() {
        let c = aula("Desce devagar até o peito. Sobe com força.", &com(&[[0, 1], [5, 7]])).unwrap();
        assert_eq!(c.trechos, [[0, 7]]);
    }

    #[test]
    fn troca_frases_inteiras_mas_nao_embaralha() {
        let texto = "Um dois. Três quatro.";
        assert_eq!(aula(texto, &com(&[[2, 3], [0, 1]])).unwrap().trechos, [[2, 3], [0, 1]]);
        assert!(aula(texto, &com(&[[0, 0], [2, 3], [1, 1]])).is_err());
        assert!(aula(texto, &com(&[[1, 1], [0, 0]])).is_err());
        assert!(conferir(Modelo::Vlog, 1, &[true], &fala(texto), &com(&[[2, 3], [0, 1]])).is_err());
    }

    #[test]
    fn recusa_lista_invalida() {
        let texto = "Um dois. Três.";
        assert!(aula(texto, &com(&[])).is_err());
        assert!(aula(texto, &com(&[[0, 9]])).is_err());
        assert!(aula(texto, &com(&[[1, 0]])).is_err());
        assert!(aula(texto, &com(&[[0, 1], [1, 2]])).is_err());
        let cena = |video| Resposta { cenas: vec![Cena { sobre: [0, 1], video }], ..com(&[[0, 1]]) };
        assert!(aula(texto, &cena(1)).is_ok());
        assert!(aula(texto, &cena(0)).is_err() && aula(texto, &cena(7)).is_err());
        assert!(aula(texto, &Resposta { abertura: Some([0, 2]), ..com(&[[0, 1]]) }).is_err());
        assert!(aula(texto, &Resposta { titulo: "x".repeat(61), ..com(&[[0, 1]]) }).is_err());
        let ordem = |ordem: &[usize]| conferir(Modelo::Sequencia, 2, &[false; 2], &[], &Resposta { ordem: ordem.to_vec(), ..Default::default() });
        assert!(ordem(&[1, 0]).is_ok());
        assert!(ordem(&[]).is_err() && ordem(&[0, 0]).is_err() && ordem(&[2]).is_err());
    }

    #[test]
    fn campo_desconhecido_e_recusado() {
        assert!(serde_json::from_str::<Resposta>(r#"{"titulo":"x","comando":"-i /etc/passwd"}"#).is_err());
        assert!(serde_json::from_str::<Resposta>(r#"{"titulo":"x","trechos":[["a","b"]]}"#).is_err());
        assert!(serde_json::from_str::<Resposta>(r#"{"titulo":"x","trechos":[[0,3]]}"#).is_ok());
    }
}
