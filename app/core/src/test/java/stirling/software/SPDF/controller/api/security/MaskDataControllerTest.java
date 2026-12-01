package stirling.software.SPDF.controller.api.security;

import static org.junit.jupiter.api.Assertions.*;

import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Set;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDDocumentInformation;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;

import stirling.software.SPDF.controller.api.security.MaskDataDetector.DataType;
import stirling.software.SPDF.controller.api.security.MaskDataDetector.Finding;
import stirling.software.SPDF.model.api.security.MaskPdfRequest;

/** MUC: Mask Data on a made-up document (no real client data). */
class MaskDataControllerTest {

    private static final String NIK = "3175014105900001";
    private static final String NPWP = "01.234.567.8-012.000";
    private static final String EMAIL = "budi@contoh.co.id";
    private static final String FAKTUR = "010.000-26.12345678";
    private static final String NTPN = "A1B2C3D4E5F6G7H8";
    private static final String CLIENT = "PT Contoh Sejahtera";
    private static final String NOT_A_NIK = "9912345678901234"; // province 99 does not exist

    @Test
    void nikValidation() {
        assertTrue(MaskDataDetector.isValidNik(NIK)); // day 41 = a woman born on the 1st
        assertTrue(MaskDataDetector.isValidNik("3175 0101 0590 0002"));
        assertFalse(MaskDataDetector.isValidNik(NOT_A_NIK));
        assertFalse(MaskDataDetector.isValidNik("3175013205900001")); // day 32
        assertFalse(MaskDataDetector.isValidNik("3175010113900001")); // month 13
        assertFalse(MaskDataDetector.isValidNik("3175010105900000")); // serial 0000
    }

    @Test
    void findsTaxNumbersAndTypedNamesButNotOtherNumbers() throws Exception {
        try (PDDocument doc = Loader.loadPDF(sample())) {
            List<Finding> found = MaskDataController.find(doc, request("box"));
            assertEquals(
                    Set.of(DataType.NIK, DataType.NPWP, DataType.EMAIL, DataType.FAKTUR, DataType.NTPN, DataType.CLIENT_NAME),
                    Set.copyOf(found.stream().map(f -> f.type).toList()));
            assertTrue(found.stream().noneMatch(f -> f.value.contains(NOT_A_NIK)));
            Finding client = found.stream().filter(f -> f.type == DataType.CLIENT_NAME).findFirst().orElseThrow();
            assertEquals("[KLIEN-1]", client.label);
            assertEquals(2, client.hits.size()); // typed in lower case, found in both spellings
        }
    }

    @Test
    void blackBoxRemovesTheTextAndKeepsTheRest() throws Exception {
        String text = maskedText("box", null);
        for (String v : List.of(NIK, NPWP, EMAIL, FAKTUR, NTPN, CLIENT)) {
            assertFalse(text.contains(v), v + " is still in the text");
        }
        assertFalse(text.toLowerCase().contains(CLIENT.toLowerCase()));
        assertTrue(text.contains(NOT_A_NIK), "an ordinary number was masked");
        assertTrue(text.contains("Surat pemberitahuan"));
        assertFalse(text.contains("[NIK-1]"));
    }

    @Test
    void labelAndPartialStyles() throws Exception {
        String labels = maskedText("label", null);
        assertTrue(labels.contains("[NIK-1]") && labels.contains("[KLIEN-1]") && labels.contains("[NPWP-1]"));
        assertFalse(labels.contains(NIK));

        String partial = maskedText("partial", null);
        assertTrue(partial.contains("3175••••••••0001"), partial);
        assertFalse(partial.contains(NIK));
    }

    @Test
    void untickedValuesStayAndHiddenCopiesAreRemoved() throws Exception {
        byte[] out;
        try (PDDocument doc = Loader.loadPDF(sample())) {
            out = MaskDataController.mask(doc, withExclude(request("box"), EMAIL), false);
        }
        try (PDDocument back = Loader.loadPDF(out)) {
            String text = new PDFTextStripper().getText(back);
            assertTrue(text.contains(EMAIL));
            assertFalse(text.contains(NIK));
            assertNull(back.getDocumentInformation().getTitle()); // the title held the client name
            assertEquals(1, back.getNumberOfPages());
        }
    }

    @Test
    void cidFontTextIsRemovedWithoutTurningThePageIntoAnImage() throws Exception {
        // Chrome, Word and printers write Type0/CID fonts; the redaction engine could not edit them
        byte[] input;
        try (PDDocument doc = new PDDocument()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            PDType0Font font =
                    PDType0Font.load(doc, getClass().getResourceAsStream("/static/fonts/NotoSans-Regular.ttf"));
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                cs.setFont(font, 12);
                cs.beginText();
                cs.newLineAtOffset(60, 700);
                cs.showText("NIK Direktur " + NIK + " tetap rahasia");
                cs.newLineAtOffset(0, -24);
                cs.showText("Nama " + CLIENT + ", NPWP " + NPWP);
                cs.endText();
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            doc.save(out);
            input = out.toByteArray();
        }
        byte[] out;
        try (PDDocument doc = Loader.loadPDF(input)) {
            out = MaskDataController.mask(doc, request("box"), false);
        }
        try (PDDocument back = Loader.loadPDF(out)) {
            String text = new PDFTextStripper().getText(back);
            assertFalse(text.contains(NIK), text);
            assertFalse(text.contains(NPWP), text);
            assertFalse(text.contains("Contoh Sejahtera"), text);
            assertTrue(text.contains("NIK Direktur") && text.contains("tetap rahasia"), text);
            // still text, not an image of the page
            assertFalse(back.getPage(0).getResources().getXObjectNames().iterator().hasNext());
        }
    }

    @Test
    void ocrScanBecomesAnImageEvenWithoutTheSwitch() throws Exception {
        // OCR writes invisible text over the scan; the visible digits are in the image under it
        byte[] input;
        try (PDDocument doc = new PDDocument()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            java.awt.image.BufferedImage scan =
                    new java.awt.image.BufferedImage(200, 40, java.awt.image.BufferedImage.TYPE_INT_RGB);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                cs.drawImage(
                        org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory.createFromImage(doc, scan),
                        60, 690, 400, 40);
                cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                cs.setRenderingMode(org.apache.pdfbox.pdmodel.graphics.state.RenderingMode.NEITHER);
                cs.beginText();
                cs.newLineAtOffset(60, 700);
                cs.showText("NIK " + NIK);
                cs.endText();
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            doc.save(out);
            input = out.toByteArray();
        }
        byte[] out;
        try (PDDocument doc = Loader.loadPDF(input)) {
            out = MaskDataController.mask(doc, request("box"), false);
        }
        try (PDDocument back = Loader.loadPDF(out)) {
            assertFalse(new PDFTextStripper().getText(back).contains(NIK));
            assertTrue(back.getPage(0).getResources().getXObjectNames().iterator().hasNext(), "page image");
            assertTrue(new PDFTextStripper().getText(back).isBlank(), "the page should be an image now");
        }
    }

    @Test
    void companyNamesAreFoundWithoutTyping() throws Exception {
        String[] lines = {
            "Vendor: PT Sumber Makmur Abadi Tbk NPWP 02.345.678.9-123.000",
            "Mitra CV Maju Jaya dan PT. Bank Rakyat Indonesia (Persero) Tbk",
            "Induk usaha Nippon Steel Co., Ltd di Tokyo",
            "Disusun oleh PT Multi Utama Consultindo",
            "Kepada Yth. Direksi PT Contoh Sejahtera",
            "pt kecil tidak dihitung, begitu pula Nama Wajib Pajak",
        };
        try (PDDocument doc = Loader.loadPDF(pdf(lines))) {
            MaskPdfRequest r = new MaskPdfRequest();
            r.setDataTypes("npwp,company");
            r.setClientNames("Contoh Sejahtera"); // typed without "PT"
            List<Finding> found = MaskDataController.find(doc, r);
            List<String> companies =
                    found.stream().filter(f -> f.type == DataType.COMPANY).map(f -> f.value).toList();
            assertEquals(
                    List.of(
                            "PT Sumber Makmur Abadi Tbk",
                            "CV Maju Jaya",
                            "PT. Bank Rakyat Indonesia (Persero) Tbk",
                            "Nippon Steel Co., Ltd"),
                    companies);
            assertTrue(found.stream().anyMatch(f -> f.type == DataType.NPWP)); // not swallowed by the name
            // the typed name keeps its [KLIEN-1] label; "PT Contoh Sejahtera" is not reported twice
            assertEquals(
                    List.of("[KLIEN-1]"),
                    found.stream().filter(f -> f.value.contains("Contoh")).map(f -> f.label).toList());
            assertEquals("[PERUSAHAAN-1]", found.stream().filter(f -> f.type == DataType.COMPANY).findFirst().orElseThrow().label);
        }
    }

    @Test
    void personNamesAreFoundNextToASalutationLabelOrDegree() throws Exception {
        String[] lines = {
            "Kepada Yth. Bapak Budi Santoso",
            "Direktur Utama: Siti Rahayu Lestari",
            "Ditandatangani oleh Andi Wijaya, S.E., M.Ak.",
            "Hormat kami, Rina Kusuma, BKP",
            "Nama: Ahmad bin Abdullah",
            "Ny. Dewi di kantor cabang",
            "Ibu Kota Jakarta dan Nama Wajib Pajak PT Contoh Sejahtera",
            "Konsultan pajak independen tanpa nama orang",
        };
        try (PDDocument doc = Loader.loadPDF(pdf(lines))) {
            MaskPdfRequest r = new MaskPdfRequest();
            r.setDataTypes("company,person");
            List<Finding> found = MaskDataController.find(doc, r);
            List<String> people =
                    found.stream().filter(f -> f.type == DataType.PERSON).map(f -> f.value).toList();
            assertEquals(
                    List.of(
                            "Budi Santoso",
                            "Siti Rahayu Lestari",
                            "Andi Wijaya",
                            "Rina Kusuma",
                            "Ahmad bin Abdullah",
                            "Dewi"),
                    people);
            assertEquals("[NAMA-1]", found.stream().filter(f -> f.type == DataType.PERSON).findFirst().orElseThrow().label);
            assertTrue(found.stream().anyMatch(f -> f.type == DataType.COMPANY && f.value.equals("PT Contoh Sejahtera")));
        }
    }

    @Test
    void partialView() {
        assertEquals("3175••••••••0001", MaskDataDetector.partial(DataType.NIK, NIK));
        assertEquals("01.23•.•••.•-••2.000", MaskDataDetector.partial(DataType.NPWP, NPWP));
        assertEquals("b•••@contoh.co.id", MaskDataDetector.partial(DataType.EMAIL, EMAIL));
        assertEquals("A1B2••••••••G7H8", MaskDataDetector.partial(DataType.NTPN, NTPN)); // letters too
        assertEquals("••••••7890", MaskDataDetector.partial(DataType.BANK_ACCOUNT, "1234567890"));
        assertEquals("••••-••••-7890", MaskDataDetector.partial(DataType.PHONE, "0812-3456-7890"));
        assertEquals("P• C••••• S••••••••", MaskDataDetector.partial(DataType.CLIENT_NAME, CLIENT));
    }

    private static String maskedText(String style, String exclude) throws Exception {
        byte[] out;
        try (PDDocument doc = Loader.loadPDF(sample())) {
            out = MaskDataController.mask(doc, withExclude(request(style), exclude), false);
        }
        try (PDDocument back = Loader.loadPDF(out)) {
            return new PDFTextStripper().getText(back);
        }
    }

    private static MaskPdfRequest request(String style) {
        MaskPdfRequest r = new MaskPdfRequest();
        r.setDataTypes("nik,npwp,nitku,fakturPajak,nopPbb,ntpn,kodeBilling,nib,rekening,email,phone");
        r.setClientNames("pt contoh sejahtera\n");
        r.setMaskStyle(style);
        return r;
    }

    private static MaskPdfRequest withExclude(MaskPdfRequest r, String exclude) {
        r.setExcludeValues(exclude);
        return r;
    }

    private static byte[] sample() throws Exception {
        return pdf(
                new String[] {
                    "Surat pemberitahuan untuk " + CLIENT,
                    "NIK " + NIK,
                    "NPWP " + NPWP,
                    "Email " + EMAIL,
                    "Faktur Pajak " + FAKTUR,
                    "NTPN: " + NTPN,
                    "Nomor biasa " + NOT_A_NIK,
                    "Hormat kami, PT CONTOH SEJAHTERA",
                });
    }

    /** One line of Helvetica text per entry; the title holds the client name, like real files. */
    private static byte[] pdf(String[] lines) throws Exception {
        try (PDDocument doc = new PDDocument()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 11);
                float y = 720;
                for (String line : lines) {
                    cs.beginText();
                    cs.newLineAtOffset(60, y);
                    cs.showText(line);
                    cs.endText();
                    y -= 24;
                }
            }
            PDDocumentInformation info = new PDDocumentInformation();
            info.setTitle("Laporan " + CLIENT);
            doc.setDocumentInformation(info);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            doc.save(out);
            return out.toByteArray();
        }
    }
}
