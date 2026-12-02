package stirling.software.SPDF.controller.api.misc;

import static org.junit.jupiter.api.Assertions.*;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.Random;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.cos.COSArray;
import org.apache.pdfbox.cos.COSBase;
import org.apache.pdfbox.cos.COSDictionary;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.cos.COSObject;
import org.apache.pdfbox.cos.COSStream;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.PDResources;
import org.apache.pdfbox.pdmodel.graphics.form.PDFormXObject;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;

class MucCompressorTest {

    @Test
    void reencodesImagesKeepsTextPagesAndRastersOutlinePages() throws Exception {
        byte[] input = sample();
        try (PDDocument doc = Loader.loadPDF(input)) {
            MucCompressor.Result result = MucCompressor.compress(doc, 5);
            assertEquals(1, result.imagesRecompressed());
            assertEquals(1, result.pagesRasterized());

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            doc.save(out);
            assertTrue(out.size() < input.length, out.size() + " >= " + input.length);

            try (PDDocument back = Loader.loadPDF(out.toByteArray())) {
                assertEquals(3, back.getNumberOfPages());

                // page 1: same resolution, now JPEG
                PDImageXObject photo = onlyImage(back.getPage(0));
                assertEquals(1200, photo.getWidth());
                assertEquals(1600, photo.getHeight());
                assertEquals(COSName.DCT_DECODE, photo.getCOSObject().getItem(COSName.FILTER));

                // page 2: one 150 dpi indexed image covering the page
                PDImageXObject raster = onlyImage(back.getPage(1));
                assertEquals(Math.round(612 * 150 / 72f), raster.getWidth());
                assertEquals(
                        COSName.INDEXED,
                        ((COSArray) raster.getCOSObject().getDictionaryObject(COSName.COLORSPACE))
                                .getObject(0));

                // page 3: real text, left alone
                PDFTextStripper stripper = new PDFTextStripper();
                stripper.setStartPage(3);
                stripper.setEndPage(3);
                assertTrue(stripper.getText(back).contains("Faktur Pajak selectable text"));
            }
        }
    }

    @Test
    void prunesOnlyLayersThatNothingUses() throws Exception {
        try (PDDocument doc = new PDDocument()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            COSDictionary onPage = ocg("page"), onForm = ocg("form"), orphan = ocg("orphan");

            PDResources res = new PDResources();
            COSDictionary props = new COSDictionary();
            props.setItem(COSName.getPDFName("L0"), onPage);
            res.getCOSObject().setItem(COSName.PROPERTIES, props);
            PDFormXObject form = new PDFormXObject(doc);
            form.getCOSObject().setItem(COSName.OC, onForm);
            res.add(form);
            page.setResources(res);

            COSArray all = new COSArray(java.util.List.of(onPage, onForm, orphan));
            COSDictionary d = new COSDictionary();
            d.setItem(COSName.getPDFName("ON"), new COSArray(java.util.List.of(onPage, orphan)));
            d.setItem(COSName.getPDFName("Order"), new COSArray(java.util.List.of(orphan, onForm)));
            COSDictionary ocp = new COSDictionary();
            ocp.setItem(COSName.OCGS, all);
            ocp.setItem(COSName.D, d);
            doc.getDocumentCatalog().getCOSObject().setItem(COSName.OCPROPERTIES, ocp);

            assertEquals(1, MucCompressor.pruneUnusedLayers(doc));
            COSArray kept = ocp.getCOSArray(COSName.OCGS);
            assertEquals(2, kept.size());
            assertSame(onPage, kept.getObject(0));
            assertSame(onForm, kept.getObject(1));
            assertEquals(1, d.getCOSArray(COSName.getPDFName("ON")).size());
            assertSame(onForm, d.getCOSArray(COSName.getPDFName("Order")).getObject(0));
            assertEquals(0, MucCompressor.pruneUnusedLayers(doc)); // nothing left to remove
        }
    }

    @Test
    void prunesSavedLayersWithoutLoadingTheUnusedOnes() throws Exception {
        byte[] saved;
        try (PDDocument doc = new PDDocument()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            COSDictionary onPage = ocg("page");
            PDResources res = new PDResources();
            COSDictionary props = new COSDictionary();
            props.setItem(COSName.getPDFName("L0"), onPage);
            res.getCOSObject().setItem(COSName.PROPERTIES, props);
            page.setResources(res);
            java.util.List<COSBase> all = new java.util.ArrayList<>(java.util.List.of(onPage));
            for (int i = 0; i < 50; i++) all.add(ocg("orphan" + i));
            COSDictionary d = new COSDictionary();
            d.setItem(COSName.getPDFName("Order"), new COSArray(all));
            COSDictionary ocp = new COSDictionary();
            ocp.setItem(COSName.OCGS, new COSArray(all));
            ocp.setItem(COSName.D, d);
            for (COSBase g : all) ((COSDictionary) g).setDirect(false); // written as objects
            doc.getDocumentCatalog().getCOSObject().setItem(COSName.OCPROPERTIES, ocp);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            doc.save(out);
            saved = out.toByteArray();
        }
        try (PDDocument doc = Loader.loadPDF(saved)) {
            COSDictionary ocp =
                    doc.getDocumentCatalog().getCOSObject().getCOSDictionary(COSName.OCPROPERTIES);
            COSArray before = ocp.getCOSArray(COSName.OCGS);
            assertEquals(50, MucCompressor.pruneUnusedLayers(doc));
            assertEquals(1, ocp.getCOSArray(COSName.OCGS).size());
            assertEquals(
                    1, ocp.getCOSDictionary(COSName.D).getCOSArray(COSName.getPDFName("Order")).size());
            for (int i = 1; i < before.size(); i++) {
                assertFalse(((COSObject) before.get(i)).isDereferenced(), "orphan " + i + " loaded");
            }
        }
    }

    @Test
    void rawRasterMatchesPdfBox() throws Exception {
        BufferedImage img = new BufferedImage(31, 17, BufferedImage.TYPE_INT_RGB);
        Random r = new Random(5);
        for (int y = 0; y < 17; y++) for (int x = 0; x < 31; x++) img.setRGB(x, y, r.nextInt());
        try (PDDocument doc = new PDDocument()) {
            PDImageXObject image = LosslessFactory.createFromImage(doc, img); // Flate, 8-bit RGB
            COSStream copy = MucCompressor.encodedCopy(image);
            assertNotNull(copy);
            java.awt.image.WritableRaster ours = MucCompressor.rawRaster(copy, 31, 17, 3);
            java.awt.image.WritableRaster pdfbox = image.getRawRaster();
            assertArrayEquals(
                    pdfbox.getPixels(0, 0, 31, 17, (int[]) null),
                    ours.getPixels(0, 0, 31, 17, (int[]) null));
        }
    }

    private static COSDictionary ocg(String name) {
        COSDictionary g = new COSDictionary();
        g.setItem(COSName.TYPE, COSName.OCG);
        g.setString(COSName.NAME, name);
        return g;
    }

    @Test
    void quantizeKeepsExactColoursWhenFewerThanPalette() {
        BufferedImage img = new BufferedImage(5, 2, BufferedImage.TYPE_INT_RGB);
        int[] colours = {0xffffff, 0x000000, 0x054da2};
        for (int x = 0; x < 5; x++) {
            img.setRGB(x, 0, colours[x % 3]);
            img.setRGB(x, 1, colours[(x + 1) % 3]);
        }
        MucCompressor.Indexed q = MucCompressor.quantize(img, 16);
        assertEquals(9, q.palette().length); // 3 colours
        assertEquals(3 * 2, q.packed().length); // (5 + 1) / 2 bytes per row
        // the pixel (0,0) is white and (1,0) is black: their palette entries differ
        int first = (q.packed()[0] >> 4) & 0xf;
        int second = q.packed()[0] & 0xf;
        assertNotEquals(first, second);
        assertEquals((byte) 0xff, q.palette()[first * 3]); // exact white, no grey tint
        assertEquals((byte) 0x00, q.palette()[second * 3]);
    }

    @Test
    void indexedImageWithPngPredictorDecodesToTheSamePixels() throws Exception {
        BufferedImage img = new BufferedImage(7, 5, BufferedImage.TYPE_INT_RGB);
        Random r = new Random(3);
        int[] colours = {0xffffff, 0x000000, 0x054da2, 0xfdb813, 0x00b091};
        for (int y = 0; y < 5; y++) {
            for (int x = 0; x < 7; x++) img.setRGB(x, y, colours[r.nextInt(colours.length)]);
        }
        MucCompressor.Indexed q = MucCompressor.quantize(img, 16);
        try (PDDocument doc = new PDDocument()) {
            PDImageXObject decoded =
                    new PDImageXObject(
                            new org.apache.pdfbox.pdmodel.common.PDStream(
                                    MucCompressor.indexedImageStream(doc, q)),
                            null);
            BufferedImage back = decoded.getImage();
            for (int y = 0; y < 5; y++) {
                for (int x = 0; x < 7; x++) {
                    int idx = (q.packed()[y * 4 + (x >> 1)] >> ((x & 1) == 0 ? 4 : 0)) & 0xf;
                    int expected =
                            (q.palette()[idx * 3] & 0xff) << 16
                                    | (q.palette()[idx * 3 + 1] & 0xff) << 8
                                    | (q.palette()[idx * 3 + 2] & 0xff);
                    assertEquals(expected, back.getRGB(x, y) & 0xffffff, "pixel " + x + "," + y);
                }
            }
        }
    }

    private static PDImageXObject onlyImage(PDPage page) throws Exception {
        PDImageXObject found = null;
        for (COSName name : page.getResources().getXObjectNames()) {
            assertNull(found, "expected one image");
            found = (PDImageXObject) page.getResources().getXObject(name);
        }
        assertNotNull(found);
        return found;
    }

    private static byte[] sample() throws Exception {
        try (PDDocument doc = new PDDocument()) {
            // smooth photo-like image stored losslessly, like a scan saved as Flate
            BufferedImage photo = new BufferedImage(1200, 1600, BufferedImage.TYPE_INT_RGB);
            Random noise = new Random(1);
            for (int y = 0; y < 1600; y++) {
                for (int x = 0; x < 1200; x++) {
                    int v = (x + y) / 12 + noise.nextInt(8);
                    photo.setRGB(x, y, (v & 0xff) << 16 | ((v / 2) & 0xff) << 8 | 0x80);
                }
            }
            PDPage p1 = new PDPage(PDRectangle.LETTER);
            doc.addPage(p1);
            try (PDPageContentStream cs = new PDPageContentStream(doc, p1)) {
                cs.drawImage(LosslessFactory.createFromImage(doc, photo), 0, 0, 612, 792);
            }

            doc.addPage(vectorPage(doc, null));
            doc.addPage(vectorPage(doc, "Faktur Pajak selectable text on a heavy page"));

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            doc.save(out);
            return out.toByteArray();
        }
    }

    /** Many small strokes, written uncompressed so the page passes the 150 KB threshold. */
    private static PDPage vectorPage(PDDocument doc, String text) throws Exception {
        PDPage page = new PDPage(PDRectangle.LETTER);
        Random r = new Random(2);
        try (PDPageContentStream cs =
                new PDPageContentStream(
                        doc, page, PDPageContentStream.AppendMode.OVERWRITE, false)) {
            for (int i = 0; i < 12000; i++) {
                float x = r.nextInt(5000) / 10f;
                float y = r.nextInt(7000) / 10f;
                cs.moveTo(x, y);
                cs.lineTo(x + 3.5f, y + 1.25f);
                cs.stroke();
            }
            if (text != null) {
                cs.beginText();
                cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                cs.newLineAtOffset(50, 750);
                cs.showText(text);
                cs.endText();
            }
        }
        return page;
    }
}
