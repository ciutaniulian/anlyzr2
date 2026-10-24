package dev.anlyzr.controlplane;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Makes a missing provider an observable, retryable run failure instead of synthetic output. */
@Component
@ConditionalOnProperty(name="anlyzr.board.provider", havingValue="disabled", matchIfMissing=true)
public class UnavailableBoardTaskProvider implements BoardTaskProvider {
    @Override public ProviderResult execute(String role,String idea,String targetCustomer,TaskContext context) throws BoardProviderException {
        throw new BoardProviderException("provider_unconfigured","No validation-board provider is configured");
    }
}
