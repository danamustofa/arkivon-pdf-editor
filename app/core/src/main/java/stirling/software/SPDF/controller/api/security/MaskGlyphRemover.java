package stirling.software.SPDF.controller.api.security;

import java.awt.geom.Point2D;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.apache.pdfbox.contentstream.PDFGraphicsStreamEngine;
import org.apache.pdfbox.contentstream.operator.Operator;
import org.apache.pdfbox.cos.COSArray;
import org.apache.pdfbox.cos.COSBase;
import org.apache.pdfbox.cos.COSFloat;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.cos.COSString;
import org.apache.pdfbox.pdfparser.PDFStreamParser;
import org.apache.pdfbox.pdfwriter.ContentStreamWriter;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.common.PDStream;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.apache.pdfbox.pdmodel.graphics.form.PDFormXObject;
import org.apache.pdfbox.pdmodel.graphics.form.PDTransparencyGroup;
import org.apache.pdfbox.pdmodel.graphics.image.PDImage;
import org.apache.pdfbox.pdmodel.graphics.state.RenderingMode;
import org.apache.pdfbox.pdmodel.graphics.state.PDTextState;
import org.apache.pdfbox.util.Matrix;
import org.apache.pdfbox.util.Vector;

/**
 * MUC: removes the glyphs inside the masked areas from a page's content stream. Works for any font
 * (also the CID fonts of Chrome, Word and printer PDFs) because PDFBox decodes the glyphs and their
 * positions; each removed glyph is replaced by a shift of the same width, so the rest of the line
 * stays where it was. Two cases report {@link #needsImage}, and the caller then turns the pages
 * into images: masked text inside a form XObject (not rewritten here), and masked text that is
 * invisible, as OCR writes it over a scan, because the visible copy is in the image underneath.
 */
final class MaskGlyphRemover extends PDFGraphicsStreamEngine {

    private static final Set<String> TEXT_OPERATORS = Set.of("Tj", "TJ", "'", "\"");

    /** Masked areas in user space: x1, y1, x2, y2 (y up). */
    private final List<float[]> areas;

    private final Map<Integer, Edit> edits = new HashMap<>();
    private int opIndex = -1;
    private int glyph;
    private int depth;
    boolean needsImage;

    private static final class Edit {
        final PDFont font;
        final float fontSize;
        final float charSpacing;
        final float wordSpacing;
        final Set<Integer> removed = new HashSet<>();

        Edit(PDFont font, PDTextState state) {
            this.font = font;
            this.fontSize = state.getFontSize();
            this.charSpacing = state.getCharacterSpacing();
            this.wordSpacing = state.getWordSpacing();
        }
    }

    private MaskGlyphRemover(PDPage page, List<float[]> areas) {
        super(page);
        this.areas = areas;
    }

    /** Rewrites the page; false when the page must also become an image (see the class note). */
    static boolean removeFromPage(PDDocument doc, PDPage page, List<float[]> areas)
            throws IOException {
        MaskGlyphRemover remover = new MaskGlyphRemover(page, areas);
        remover.processPage(page);
        if (!remover.edits.isEmpty()) {
            List<Object> tokens = new ArrayList<>();
            PDFStreamParser parser = new PDFStreamParser(page);
            for (Object t = parser.parseNextToken(); t != null; t = parser.parseNextToken()) {
                tokens.add(t);
            }
            PDStream stream = new PDStream(doc);
            try (OutputStream out = stream.createOutputStream(COSName.FLATE_DECODE)) {
                new ContentStreamWriter(out).writeTokens(remover.rewrite(tokens));
            }
            page.setContents(stream);
        }
        return !remover.needsImage;
    }

    @Override
    protected void processOperator(Operator operator, List<COSBase> operands) throws IOException {
        if (depth == 0) {
            opIndex++;
            glyph = 0;
        }
        super.processOperator(operator, operands);
    }

    @Override
    public void showForm(PDFormXObject form) throws IOException {
        depth++;
        try {
            super.showForm(form);
        } finally {
            depth--;
        }
    }

    @Override
    public void showTransparencyGroup(PDTransparencyGroup group) throws IOException {
        depth++;
        try {
            super.showTransparencyGroup(group);
        } finally {
            depth--;
        }
    }

    // not calling super: nothing is drawn, and Type 3 glyph procedures need not run
    @Override
    protected void showGlyph(Matrix trm, PDFont font, int code, Vector displacement)
            throws IOException {
        float width = font.getWidth(code) / 1000f * trm.getScalingFactorX();
        if (width <= 0) width = displacement.getX() * trm.getScalingFactorX();
        float cx = trm.getTranslateX() + width / 2;
        float cy = trm.getTranslateY() + trm.getScalingFactorY() * 0.3f;
        boolean masked = inside(cx, cy);
        if (depth > 0) {
            if (masked) needsImage = true;
            return;
        }
        int ordinal = glyph++;
        if (masked) {
            RenderingMode mode = getGraphicsState().getTextState().getRenderingMode();
            if (!mode.isFill() && !mode.isStroke()) needsImage = true; // OCR text over a scan
            edits.computeIfAbsent(opIndex, k -> new Edit(font, getGraphicsState().getTextState()))
                    .removed
                    .add(ordinal);
        }
    }

    private boolean inside(float x, float y) {
        for (float[] a : areas) {
            if (x >= a[0] && x <= a[2] && y >= a[1] && y <= a[3]) return true;
        }
        return false;
    }

    private List<Object> rewrite(List<Object> tokens) throws IOException {
        List<Object> out = new ArrayList<>();
        List<Object> operands = new ArrayList<>();
        int op = -1;
        for (Object token : tokens) {
            if (!(token instanceof Operator operator)) {
                operands.add(token);
                continue;
            }
            op++;
            Edit edit = edits.get(op);
            String name = operator.getName();
            if (edit == null || !TEXT_OPERATORS.contains(name) || operands.isEmpty()) {
                out.addAll(operands);
                out.add(operator);
                operands.clear();
                continue;
            }
            COSArray shown = new COSArray();
            int[] ordinal = {0};
            if ("TJ".equals(name) && operands.get(0) instanceof COSArray array) {
                for (COSBase element : array) {
                    if (element instanceof COSString s) split(edit, s, shown, ordinal);
                    else shown.add(element);
                }
            } else if (operands.get(operands.size() - 1) instanceof COSString s) {
                split(edit, s, shown, ordinal);
            }
            if ("'".equals(name)) {
                out.add(Operator.getOperator("T*"));
            } else if ("\"".equals(name) && operands.size() == 3) {
                out.add(operands.get(0));
                out.add(Operator.getOperator("Tw"));
                out.add(operands.get(1));
                out.add(Operator.getOperator("Tc"));
                out.add(Operator.getOperator("T*"));
            }
            out.add(shown);
            out.add(Operator.getOperator("TJ"));
            operands.clear();
        }
        out.addAll(operands);
        return out;
    }

    // keeps the glyphs outside the masked areas; a removed glyph becomes a shift of its width
    private static void split(Edit edit, COSString string, COSArray shown, int[] ordinal)
            throws IOException {
        byte[] bytes = string.getBytes();
        ByteArrayInputStream in = new ByteArrayInputStream(bytes);
        ByteArrayOutputStream kept = new ByteArrayOutputStream();
        while (in.available() > 0) {
            int start = bytes.length - in.available();
            int code = edit.font.readCode(in);
            int end = bytes.length - in.available();
            if (end <= start) break; // a font that reads nothing: stop rather than loop forever
            if (edit.removed.contains(ordinal[0]++)) {
                if (kept.size() > 0) {
                    shown.add(new COSString(kept.toByteArray()));
                    kept.reset();
                }
                boolean space = end - start == 1 && code == 32;
                float spacing = edit.charSpacing + (space ? edit.wordSpacing : 0);
                float shift =
                        edit.font.getWidth(code)
                                + (edit.fontSize == 0 ? 0 : spacing * 1000f / edit.fontSize);
                shown.add(new COSFloat(-shift));
            } else {
                kept.write(Arrays.copyOfRange(bytes, start, end));
            }
        }
        if (kept.size() > 0) shown.add(new COSString(kept.toByteArray()));
    }

    // geometry is not needed: nothing is drawn
    @Override
    public void appendRectangle(Point2D p0, Point2D p1, Point2D p2, Point2D p3) {}

    @Override
    public void drawImage(PDImage pdImage) {}

    @Override
    public void clip(int windingRule) {}

    @Override
    public void moveTo(float x, float y) {}

    @Override
    public void lineTo(float x, float y) {}

    @Override
    public void curveTo(float x1, float y1, float x2, float y2, float x3, float y3) {}

    @Override
    public Point2D getCurrentPoint() {
        return new Point2D.Float();
    }

    @Override
    public void closePath() {}

    @Override
    public void endPath() {}

    @Override
    public void strokePath() {}

    @Override
    public void fillPath(int windingRule) {}

    @Override
    public void fillAndStrokePath(int windingRule) {}

    @Override
    public void shadingFill(COSName shadingName) {}
}
