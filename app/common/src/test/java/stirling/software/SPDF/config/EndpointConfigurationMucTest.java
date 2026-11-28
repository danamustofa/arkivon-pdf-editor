package stirling.software.SPDF.config;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import stirling.software.common.model.ApplicationProperties;

class EndpointConfigurationMucTest {

    private static EndpointConfiguration config() {
        return new EndpointConfiguration(new ApplicationProperties(), false);
    }

    @Test
    void removedToolsAreDisabledByDefault() {
        EndpointConfiguration config = config();
        for (String endpoint : EndpointConfiguration.MUC_REMOVED_ENDPOINTS) {
            assertFalse(config.isEndpointEnabled(endpoint), endpoint + " should be removed");
        }
    }

    @Test
    void removedToolsCannotBeEnabledAgain() {
        EndpointConfiguration config = config();
        config.enableEndpoint("timestamp-pdf");
        config.enableEndpoint("/ocr-pdf");
        assertFalse(config.isEndpointEnabled("timestamp-pdf"));
        assertFalse(config.isEndpointEnabled("ocr-pdf"));
    }

    @Test
    void everydayToolsStayAvailable() {
        EndpointConfiguration config = config();
        for (String endpoint :
                new String[] {"merge-pdfs", "split-pages", "rotate-pdf", "add-watermark", "sign"}) {
            assertTrue(config.isEndpointEnabled(endpoint), endpoint + " should stay available");
        }
    }
}
