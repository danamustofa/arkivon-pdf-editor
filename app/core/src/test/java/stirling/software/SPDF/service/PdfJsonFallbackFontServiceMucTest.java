package stirling.software.SPDF.service;

import static org.junit.jupiter.api.Assertions.*;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.DefaultResourceLoader;
import org.springframework.test.util.ReflectionTestUtils;

import stirling.software.common.model.ApplicationProperties;

/** MUC: the CJK fonts are not shipped; asking for them must fall back, not fail. */
class PdfJsonFallbackFontServiceMucTest {

    @Test
    void cjkFallbackUsesTheDefaultFontWhenCjkFontsAreNotShipped() throws Exception {
        PdfJsonFallbackFontService service =
                new PdfJsonFallbackFontService(
                        new DefaultResourceLoader(), new ApplicationProperties());
        ReflectionTestUtils.setField(
                service,
                "legacyFallbackFontLocation",
                PdfJsonFallbackFontService.DEFAULT_FALLBACK_FONT_LOCATION);
        ReflectionTestUtils.invokeMethod(service, "loadConfig");

        assertNotNull(
                service.buildFallbackFontModel(PdfJsonFallbackFontService.FALLBACK_FONT_CJK_ID));
        try (PDDocument doc = new PDDocument()) {
            assertNotNull(
                    service.loadFallbackPdfFont(
                            doc, PdfJsonFallbackFontService.FALLBACK_FONT_JP_ID));
        }
    }
}
