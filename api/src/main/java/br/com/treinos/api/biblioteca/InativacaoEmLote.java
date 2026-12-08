package br.com.treinos.api.biblioteca;

import br.com.treinos.api.web.NaoEncontradoException;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Predicate;

/**
 * "Tirar da biblioteca" em lote, tudo ou nada: ids repetidos contam uma vez e, se algum não for um item ativo da
 * consultoria (a busca já vem filtrada pelo {@code @TenantId}), recusa o lote inteiro com o mesmo 404 do item único,
 * sem dizer qual id falhou. Confere todos antes de inativar o primeiro. Roda dentro da transação de quem chama.
 */
final class InativacaoEmLote {

    private InativacaoEmLote() { }

    static <T> void inativar(List<UUID> ids, Function<Collection<UUID>, List<T>> buscar, Predicate<T> ativo,
                             Consumer<T> inativar, String naoEncontrado) {
        Set<UUID> distintos = Set.copyOf(ids);
        List<T> achados = buscar.apply(distintos).stream().filter(ativo).toList();
        if (achados.size() != distintos.size()) {
            throw new NaoEncontradoException(naoEncontrado);
        }
        achados.forEach(inativar);
    }
}
