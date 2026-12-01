package stirling.software.SPDF.controller.api.security;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDDocumentCatalog;
import org.apache.pdfbox.pdmodel.PDDocumentInformation;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.interactive.form.PDAcroForm;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;

import io.github.pixee.security.Filenames;
import io.swagger.v3.oas.annotations.Operation;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import stirling.software.SPDF.controller.api.security.MaskDataDetector.DataType;
import stirling.software.SPDF.controller.api.security.MaskDataDetector.Finding;
import stirling.software.SPDF.controller.api.security.MaskDataDetector.Hit;
import stirling.software.SPDF.model.api.security.MaskPdfRequest;
import stirling.software.common.annotations.AutoJobPostMapping;
import stirling.software.common.annotations.api.SecurityApi;
import stirling.software.common.service.CustomPDFDocumentFactory;
import stirling.software.common.util.GeneralUtils;
import stirling.software.common.util.PdfUtils;
import stirling.software.common.util.WebResponseUtils;

/**
 * MUC: Mask Data. Finds confidential client data (NIK, NPWP and other tax numbers, typed client
 * names) and masks it as a black box, a label ([NPWP-1]) or a partial value. The original glyphs
 * are removed from the page content, not only covered (MaskGlyphRemover); if any masked value can
 * still be read afterwards, every page is turned into an image.
 */
@SecurityApi
@Slf4j
@RequiredArgsConstructor
public class MaskDataController {

    static final String STYLE_BOX = "box";
    static final String STYLE_LABEL = "label";
    static final String STYLE_PARTIAL = "partial";

    private final CustomPDFDocumentFactory pdfDocumentFactory;

    @PostMapping(value = "/mask-pdf/scan", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(
            summary = "Find confidential data to mask",
            description =
                    "Lists the confidential values found (type, label, partial view, pages) for the"
                            + " review before masking. Input:PDF Output:JSON Type:SISO")
    public ResponseEntity<List<Map<String, Object>>> scan(@ModelAttribute MaskPdfRequest request)
            throws IOException {
        try (PDDocument doc = pdfDocumentFactory.load(request.getFileInput(), true)) {
            flattenForms(doc);
            List<Map<String, Object>> out = new ArrayList<>();
            for (Finding f : find(doc, request)) {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("type", f.type.id);
                row.put("label", f.label);
                row.put("value", f.value);
                row.put("preview", MaskDataDetector.partial(f.type, f.value));
                row.put("count", f.hits.size());
                row.put("pages", f.pages());
                out.add(row);
            }
            return ResponseEntity.ok(out);
        }
    }

    @AutoJobPostMapping(value = "/mask-pdf", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(
            summary = "Mask confidential data",
            description =
                    "Removes confidential values from the PDF and marks their place with a black"
                            + " box, a label or a partial value. Input:PDF Output:PDF Type:SISO")
    public ResponseEntity<byte[]> maskPdf(@ModelAttribute MaskPdfRequest request)
            throws IOException {
        String name =
                GeneralUtils.removeExtension(
                        Objects.requireNonNull(
                                Filenames.toSimpleFileName(
                                        request.getFileInput().getOriginalFilename())));
        try (PDDocument doc = pdfDocumentFactory.load(request.getFileInput())) {
            byte[] out = mask(doc, request, Boolean.TRUE.equals(request.getConvertPDFToImage()));
            return WebResponseUtils.bytesToWebResponse(out, name + "_masked.pdf");
        }
    }

    static List<Finding> find(PDDocument doc, MaskPdfRequest request) throws IOException {
        List<Finding> findings =
                MaskDataDetector.detect(
                        doc,
                        MaskDataDetector.parseTypes(request.getDataTypes()),
                        MaskDataDetector.lines(request.getClientNames()),
                        MaskDataDetector.lines(request.getCustomTerms()));
        Set<String> excluded = new LinkedHashSet<>();
        for (String v : MaskDataDetector.lines(request.getExcludeValues())) {
            excluded.add(MaskDataDetector.key(v));
        }
        findings.removeIf(f -> excluded.contains(MaskDataDetector.key(f.value)));
        return findings;
    }

    /** Masks the document in place and returns the saved PDF. */
    static byte[] mask(PDDocument doc, MaskPdfRequest request, boolean toImage)
            throws IOException {
        flattenForms(doc); // field values become page text, so they are found and masked too
        List<Finding> findings = find(doc, request);
        String style = normalizeStyle(request.getMaskStyle());

        Set<String> values = new LinkedHashSet<>();
        for (Finding f : findings) values.addAll(f.variants);

        boolean flatten = toImage;
        if (!values.isEmpty()) {
            if (!removeText(doc, findings)) flatten = true;
            drawMarks(doc, findings, style);
            if (!flatten && stillReadable(doc, values)) {
                log.warn("Masked text is still readable; pages are turned into images");
                flatten = true;
            }
        }
        removeHiddenCopies(doc);
        log.info(
                "Mask Data: {} values, {} places, style {}, image pages {}",
                findings.size(),
                findings.stream().mapToInt(f -> f.hits.size()).sum(),
                style,
                flatten);

        if (flatten) {
            try (PDDocument image = PdfUtils.convertPdfToPdfImage(doc)) {
                removeHiddenCopies(image);
                return save(image);
            }
        }
        return save(doc);
    }

    // false when some glyphs could not be removed (then the pages become images)
    private static boolean removeText(PDDocument doc, List<Finding> findings) {
        Map<Integer, List<float[]>> areas = new HashMap<>();
        for (Finding f : findings) {
            for (Hit h : f.hits) {
                areas.computeIfAbsent(h.pageIndex(), k -> new ArrayList<>())
                        .add(new float[] {h.x1(), h.y1(), h.x2(), h.y2()});
            }
        }
        try {
            boolean complete = true;
            for (Map.Entry<Integer, List<float[]>> e : areas.entrySet()) {
                complete &= MaskGlyphRemover.removeFromPage(doc, doc.getPage(e.getKey()), e.getValue());
            }
            return complete;
        } catch (IOException | RuntimeException e) {
            log.warn("Text removal failed, pages will be turned into images: {}", e.getMessage());
            return false;
        }
    }

    private static void drawMarks(PDDocument doc, List<Finding> findings, String style)
            throws IOException {
        Map<Integer, List<Object[]>> byPage = new HashMap<>();
        for (Finding f : findings) {
            String text =
                    switch (style) {
                        case STYLE_LABEL -> f.label;
                        case STYLE_PARTIAL -> MaskDataDetector.partial(f.type, f.value);
                        default -> null;
                    };
            for (Hit hit : f.hits) {
                byPage.computeIfAbsent(hit.pageIndex(), k -> new ArrayList<>())
                        .add(new Object[] {hit, text});
            }
        }
        PDType1Font font = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
        boolean partial = STYLE_PARTIAL.equals(style);
        Color fill = partial ? Color.WHITE : Color.BLACK;
        Color ink = partial ? new Color(0x14, 0x23, 0x3b) : Color.WHITE;

        for (Map.Entry<Integer, List<Object[]>> entry : byPage.entrySet()) {
            PDPage page = doc.getPage(entry.getKey());
            try (PDPageContentStream cs =
                    new PDPageContentStream(
                            doc, page, PDPageContentStream.AppendMode.APPEND, true, true)) {
                for (Object[] mark : entry.getValue()) {
                    Hit hit = (Hit) mark[0];
                    String text = (String) mark[1];
                    float h = hit.y2() - hit.y1();
                    float pad = h * 0.1f;
                    float x = hit.x1() - pad;
                    float y = hit.y1() - pad; // user space, the same as the glyphs
                    float w = hit.x2() - hit.x1() + 2 * pad;
                    float bh = h + 2 * pad;
                    cs.setNonStrokingColor(fill);
                    cs.addRect(x, y, w, bh);
                    cs.fill();
                    if (text != null) writeFitted(cs, font, text, ink, x, y, w, bh);
                }
            }
        }
    }

    // the label or partial value, shrunk to fit its box; left out if a character is not in the font
    private static void writeFitted(
            PDPageContentStream cs,
            PDType1Font font,
            String text,
            Color ink,
            float x,
            float y,
            float w,
            float h)
            throws IOException {
        float unitWidth;
        try {
            unitWidth = font.getStringWidth(text) / 1000f;
        } catch (IllegalArgumentException e) {
            return; // e.g. a name in a script Helvetica cannot write: the box alone stays
        }
        if (unitWidth <= 0) return;
        float size = Math.min(h * 0.75f, (w * 0.95f) / unitWidth);
        if (size < 3f) return;
        float textWidth = unitWidth * size;
        cs.beginText();
        cs.setNonStrokingColor(ink);
        cs.setFont(font, size);
        cs.newLineAtOffset(x + (w - textWidth) / 2, y + (h - size * 0.7f) / 2);
        cs.showText(text);
        cs.endText();
    }

    static boolean stillReadable(PDDocument doc, Set<String> values) throws IOException {
        String text = new PDFTextStripper().getText(doc);
        String spaced = MaskDataDetector.key(text);
        String compact = spaced.replace(" ", "");
        for (String v : values) {
            String key = MaskDataDetector.key(v);
            if (spaced.contains(key) || compact.contains(key.replace(" ", ""))) return true;
        }
        return false;
    }

    static void flattenForms(PDDocument doc) {
        PDAcroForm form = doc.getDocumentCatalog().getAcroForm(null);
        if (form == null) return;
        try {
            if (form.getNeedAppearances()) form.refreshAppearances();
            form.flatten();
        } catch (IOException | RuntimeException e) {
            log.debug("Form could not be flattened, it is removed instead: {}", e.getMessage());
        }
    }

    /**
     * Places outside the page text where a client's data can survive: document properties and XMP,
     * bookmarks, attachments and named scripts, form fields, comments and links, accessibility tags.
     */
    static void removeHiddenCopies(PDDocument doc) {
        PDDocumentCatalog catalog = doc.getDocumentCatalog();
        doc.setDocumentInformation(new PDDocumentInformation());
        for (COSName key :
                List.of(
                        COSName.METADATA,
                        COSName.OUTLINES,
                        COSName.NAMES,
                        COSName.ACRO_FORM,
                        COSName.STRUCT_TREE_ROOT,
                        COSName.MARK_INFO,
                        COSName.OPEN_ACTION)) {
            catalog.getCOSObject().removeItem(key);
        }
        for (PDPage page : doc.getPages()) {
            page.getCOSObject().removeItem(COSName.ANNOTS);
            page.getCOSObject().removeItem(COSName.STRUCT_PARENTS);
        }
    }

    private static byte[] save(PDDocument doc) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        doc.save(out);
        return out.toByteArray();
    }

    static String normalizeStyle(String style) {
        return style == null || style.isBlank() ? STYLE_BOX : style.trim().toLowerCase(Locale.ROOT);
    }
}
