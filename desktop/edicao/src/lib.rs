//! Motor do editor de vídeo dos Posts. Nada vindo da IA ou da tela vira comando: a lista de cortes traz só números de
//! palavra e de vídeo, conferidos em [`plano`], e os programas recebem apenas números calculados aqui e nomes fixos de arquivo.

pub mod fala;
pub mod medir;
pub mod montar;
pub mod movimento;
pub mod plano;
pub mod programas;

/// Quadros por segundo de toda saída.
pub const QPS: u32 = 30;
/// Amostras por segundo do som de trabalho.
pub const HZ: u32 = 48_000;
/// Amostras de som por quadro: divisão exata, então som e imagem têm sempre o mesmo comprimento.
pub const AMOSTRAS_POR_QUADRO: u64 = (HZ / QPS) as u64;

/// Nunca leva caminho, nome de arquivo, texto da fala nem a saída dos programas.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Erro {
    /// O programa falta, é da licença errada ou não abre.
    Programa(&'static str),
    /// O programa abriu e falhou.
    Falhou(&'static str, Option<i32>),
    Prazo(&'static str),
    Disco,
    VideoInvalido(usize),
    Lista(&'static str),
}

impl std::fmt::Display for Erro {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Erro::Programa(p) => write!(f, "O programa {p} não está pronto para uso."),
            Erro::Falhou(p, codigo) => write!(f, "O programa {p} falhou (código {codigo:?})."),
            Erro::Prazo(p) => write!(f, "O programa {p} passou do tempo."),
            Erro::Disco => write!(f, "Não foi possível gravar na pasta de trabalho."),
            Erro::VideoInvalido(n) => write!(f, "O vídeo {} não pôde ser lido.", n + 1),
            Erro::Lista(motivo) => write!(f, "Lista de cortes recusada: {motivo}."),
        }
    }
}

impl std::error::Error for Erro {}

impl From<std::io::Error> for Erro {
    fn from(_: std::io::Error) -> Self {
        Erro::Disco
    }
}
