use serde::{Serialize, Serializer};
use thiserror::Error;

/// Erros padronizados do aplicativo desktop.
/// Sempre serializados com `codigo` e `mensagem` em português, sem vazar tokens, senhas ou caminhos completos.
#[derive(Debug, Error)]
pub enum ErroDesktop {
    #[error("Configuração inválida: {0}")]
    ConfiguracaoInvalida(String),

    #[error("Endereço da API não permitido: {0}")]
    UrlApiNaoPermitida(String),

    #[error("Operação não autorizada: {0}")]
    NaoAutorizado(String),

    #[error("Erro interno do aplicativo desktop: {0}")]
    Interno(String),

    /// Janela do Turnstile fechada ou sem resposta a tempo; a mensagem aparece como está na tela de entrada.
    #[error("{0}")]
    VerificacaoNaoConcluida(String),

    /// Resposta da janela principal a um pedido do painel flutuante; a mensagem aparece como está.
    #[error("{0}")]
    PedidoDoPainel(String),

    /// Versão antiga do aplicativo diante de um banco local gravado por uma mais nova.
    #[error(
        "Os dados deste computador foram gravados por uma versão mais nova do Overtraining. Atualize o aplicativo; nada foi alterado."
    )]
    BancoMaisNovo,
}

impl ErroDesktop {
    /// Código estável do erro para tratamento no frontend.
    pub fn codigo(&self) -> &'static str {
        match self {
            Self::ConfiguracaoInvalida(_) => "CONFIGURACAO_INVALIDA",
            Self::UrlApiNaoPermitida(_) => "URL_API_NAO_PERMITIDA",
            Self::NaoAutorizado(_) => "NAO_AUTORIZADO",
            Self::Interno(_) => "ERRO_INTERNO",
            Self::VerificacaoNaoConcluida(_) => "VERIFICACAO_NAO_CONCLUIDA",
            Self::PedidoDoPainel(_) => "PEDIDO_DO_PAINEL",
            Self::BancoMaisNovo => "BANCO_MAIS_NOVO",
        }
    }

    /// Mensagem sanitizada em português para exibição ou diagnóstico seguro.
    pub fn mensagem_segura(&self) -> String {
        sanitizar_mensagem(&self.to_string())
    }
}

#[derive(Serialize)]
struct ErroSerializado<'a> {
    codigo: &'a str,
    mensagem: String,
}

impl Serialize for ErroDesktop {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        let payload = ErroSerializado {
            codigo: self.codigo(),
            mensagem: self.mensagem_segura(),
        };
        payload.serialize(serializer)
    }
}

/// Remove ou mascara tokens, JWTs, parâmetros sensíveis e caminhos de usuário antes de expor uma mensagem.
pub fn sanitizar_mensagem(texto: &str) -> String {
    let mut resultado = Vec::new();
    let mut anterior_eh_bearer = false;

    for token in texto.split_whitespace() {
        if anterior_eh_bearer {
            resultado.push("[TOKEN_OMITIDO]".to_string());
            anterior_eh_bearer = false;
            continue;
        }

        let minusculo = token.to_ascii_lowercase();
        if minusculo == "bearer" {
            resultado.push("Bearer".to_string());
            anterior_eh_bearer = true;
            continue;
        }

        if parece_jwt(token) {
            resultado.push("[TOKEN_OMITIDO]".to_string());
            continue;
        }

        if contem_segredo_chave_valor(&minusculo) {
            let prefixo = token.split('=').next().unwrap_or("segredo");
            resultado.push(format!("{prefixo}=[OMITIDO]"));
            continue;
        }

        if parece_caminho_usuario(token) {
            resultado.push("[CAMINHO_OMITIDO]".to_string());
            continue;
        }

        resultado.push(token.to_string());
    }

    resultado.join(" ")
}

fn parece_jwt(token: &str) -> bool {
    let limpo = token
        .trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '.' && c != '-' && c != '_');
    let partes: Vec<&str> = limpo.split('.').collect();
    partes.len() == 3 && partes[0].starts_with("eyJ") && partes.iter().all(|p| p.len() >= 4)
}

fn contem_segredo_chave_valor(token_minusculo: &str) -> bool {
    const CHAVES_SENSIVEIS: [&str; 6] = [
        "token=",
        "access_token=",
        "refresh_token=",
        "senha=",
        "password=",
        "secret=",
    ];
    CHAVES_SENSIVEIS
        .iter()
        .any(|chave| token_minusculo.contains(chave))
}

fn parece_caminho_usuario(token: &str) -> bool {
    let limpo =
        token.trim_matches(|c: char| c == '"' || c == '\'' || c == '(' || c == ')' || c == ',');
    let minusculo = limpo.to_ascii_lowercase();
    (minusculo.len() >= 3
        && minusculo.as_bytes()[1] == b':'
        && (minusculo.contains("\\users\\") || minusculo.contains("/users/")))
        || minusculo.starts_with("/users/")
        || minusculo.starts_with("/home/")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializa_erro_com_codigo_e_mensagem_sanitizada() {
        let erro = ErroDesktop::Interno(
            "Falha ao ler C:\\Users\\gusta\\segredo.db com Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.assinatura123"
                .to_string(),
        );
        let json = serde_json::to_value(&erro).expect("erro deve serializar em JSON");

        assert_eq!(json["codigo"], "ERRO_INTERNO");
        let mensagem = json["mensagem"].as_str().expect("mensagem deve ser string");
        assert!(!mensagem.contains("gusta"));
        assert!(!mensagem.contains("eyJhbGciOiJIUzI1NiJ9"));
        assert!(mensagem.contains("[CAMINHO_OMITIDO]"));
        assert!(mensagem.contains("[TOKEN_OMITIDO]"));
    }

    #[test]
    fn mascara_parametros_sensiveis_e_caminhos_unix() {
        let texto = "Erro em /Users/treinador/dados.sqlite com token=abc12345 e senha=supersecreta";
        let sanitizado = sanitizar_mensagem(texto);

        assert!(!sanitizado.contains("treinador"));
        assert!(!sanitizado.contains("abc12345"));
        assert!(!sanitizado.contains("supersecreta"));
        assert!(sanitizado.contains("[CAMINHO_OMITIDO]"));
        assert!(sanitizado.contains("token=[OMITIDO]"));
        assert!(sanitizado.contains("senha=[OMITIDO]"));
    }
}
