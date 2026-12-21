package br.com.treinos.api.auth.dto;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.web.Formatos;
import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.util.function.UnaryOperator;

/**
 * Formato dos dados de cobrança do cadastro, cada problema no campo dele (o 400 {@code DADOS_INVALIDOS} do {@code @Valid}, com
 * {@code fieldErrors}): WhatsApp e CEP pelo {@link Formatos}, UF entre as 27, CPF ou CNPJ com dígito verificador e conforme o
 * {@code tipoPessoa}. Campo vazio fica para o {@code @NotBlank}. As mensagens são as fixas do {@link Formatos}: nunca o valor.
 */
@Documented
@Constraint(validatedBy = CobrancaDoCadastroValida.Validador.class)
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface CobrancaDoCadastroValida {

    String message() default "Dados de cobrança inválidos.";

    Class<?>[] groups() default { };

    Class<? extends Payload>[] payload() default { };

    /** Campos mínimos conferidos pelo validador (usado tanto no cadastro quanto na regularização em Minha conta). */
    interface Campos {
        String whatsapp();
        String tipoPessoa();
        String documento();
        String cep();
        String uf();
    }

    class Validador implements ConstraintValidator<CobrancaDoCadastroValida, Campos> {
        @Override
        public boolean isValid(Campos r, ConstraintValidatorContext contexto) {
            if (r == null) {
                return true;
            }
            contexto.disableDefaultConstraintViolation();
            boolean whatsapp = confere(contexto, "whatsapp", r.whatsapp(), v -> {
                try {
                    return Formatos.telefone(v);
                } catch (BadRequestException e) {
                    // Preserva a distinção Brasil (DDD) vs. outro país (+DDI) sem repetir o valor.
                    throw new BadRequestException(e.getMessage().replaceFirst("^Telefone", "WhatsApp"));
                }
            }, null);
            boolean cep = confere(contexto, "cep", r.cep(), Formatos::cep, "CEP inválido. Informe os 8 dígitos.");
            boolean uf = confere(contexto, "uf", r.uf(), Formatos::uf, null);
            // tipoPessoa fora de PF/PJ já é recusado pelo @Pattern; aqui só o documento contra o tipo.
            boolean documento = !("PF".equals(r.tipoPessoa()) || "PJ".equals(r.tipoPessoa()))
                    || confere(contexto, "documento", r.documento(), v -> Formatos.documento(r.tipoPessoa(), v), null);
            return whatsapp && cep && uf && documento;
        }

        /** {@code mensagem} nula usa a do {@link Formatos} (já fixa e sem o valor). */
        private static boolean confere(ConstraintValidatorContext contexto, String campo, String valor, UnaryOperator<String> formato,
                                       String mensagem) {
            if (valor == null || valor.isBlank()) {
                return true;
            }
            try {
                var unused = formato.apply(valor);
                return true;
            } catch (BadRequestException e) {
                // Mensagens constantes, sem chaves nem cifrão: não há o que o template interpolar.
                contexto.buildConstraintViolationWithTemplate(mensagem != null ? mensagem : e.getMessage())
                        .addPropertyNode(campo).addConstraintViolation();
                return false;
            }
        }
    }
}
