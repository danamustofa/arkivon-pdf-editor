package stirling.software.SPDF.controller.api.misc;

import java.awt.color.ColorSpace;
import java.awt.image.BufferedImage;
import java.awt.image.ComponentColorModel;
import java.awt.image.DataBuffer;
import java.awt.image.DataBufferByte;
import java.awt.image.Raster;
import java.awt.image.WritableRaster;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.IdentityHashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.zip.Deflater;
import java.util.zip.DeflaterOutputStream;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;

import org.apache.pdfbox.cos.COSArray;
import org.apache.pdfbox.cos.COSBase;
import org.apache.pdfbox.cos.COSDictionary;
import org.apache.pdfbox.cos.COSInteger;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.cos.COSNull;
import org.apache.pdfbox.cos.COSObject;
import org.apache.pdfbox.cos.COSObjectKey;
import org.apache.pdfbox.cos.COSStream;
import org.apache.pdfbox.cos.COSString;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.PDResources;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.common.PDStream;
import org.apache.pdfbox.pdmodel.graphics.PDXObject;
import org.apache.pdfbox.pdmodel.graphics.color.PDColorSpace;
import org.apache.pdfbox.pdmodel.graphics.color.PDDeviceGray;
import org.apache.pdfbox.pdmodel.graphics.color.PDDeviceRGB;
import org.apache.pdfbox.pdmodel.graphics.color.PDICCBased;
import org.apache.pdfbox.pdmodel.graphics.form.PDFormXObject;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.apache.pdfbox.rendering.ImageType;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;

import lombok.extern.slf4j.Slf4j;

/**
 * MUC: compression ported from microPDF, without Ghostscript.
 *
 * <p>Images keep their resolution and colour space; only the JPEG quality drops, which keeps
 * scanned text sharp. Pages that are heavy vector art without selectable text (text printed as
 * outlines) are rendered at 150 dpi into a 16-colour lossless image. Every change is kept only
 * when it makes that image or page smaller.
 *
 * <p>PDFBox documents are not thread-safe, so reading and writing the document stays on the
 * calling thread. Only the pure pixel work (decoding and encoding images, quantising and
 * compressing rendered pages) runs on worker threads, and results are written back in the
 * original order, so the output is the same as a single-threaded run.
 */
@Slf4j
final class MucCompressor {

    static final float RASTER_DPI = 150f;
    static final int RASTER_COLORS = 16;
    static final long RASTER_MIN_CONTENT_BYTES = 150 * 1024;
    static final int RASTER_MAX_TEXT_CHARS = 20;

    /** Leaves one core for the app; at most 6, since every job holds a decoded page or image. */
    static final int THREADS =
            Math.max(1, Math.min(Runtime.getRuntime().availableProcessors() - 1, 6));

    record Result(int layersRemoved, int imagesRecompressed, int pagesRasterized) {}

    private MucCompressor() {}

    /** JPEG quality per optimisation level. Level 5 (the default) equals microPDF "Balanced". */
    static float jpegQuality(int level) {
        return switch (level) {
            case 1 -> 0.90f;
            case 2 -> 0.86f;
            case 3 -> 0.82f;
            case 4 -> 0.76f;
            case 5 -> 0.67f;
            case 6 -> 0.60f;
            case 7 -> 0.52f;
            case 8 -> 0.45f;
            default -> level <= 0 ? 0.90f : 0.35f;
        };
    }

    static Result compress(PDDocument doc, int level) throws IOException {
        long t0 = System.nanoTime();
        int layers = pruneUnusedLayers(doc);
        long t1 = System.nanoTime();
        AtomicInteger n = new AtomicInteger();
        ExecutorService pool =
                Executors.newFixedThreadPool(
                        THREADS,
                        r -> {
                            Thread t = new Thread(r, "muc-compress-" + n.incrementAndGet());
                            t.setDaemon(true);
                            return t;
                        });
        try {
            int pages = rasterizeOutlinePages(doc, new Ordered(pool));
            long t2 = System.nanoTime();
            int images = recompressImages(doc, jpegQuality(level), new Ordered(pool));
            long t3 = System.nanoTime();
            log.info(
                    "MUC compression: {} unused layers removed ({} ms), {} pages rasterized ({} ms),"
                            + " {} images re-encoded ({} ms), {} threads",
                    layers,
                    (t1 - t0) / 1_000_000,
                    pages,
                    (t2 - t1) / 1_000_000,
                    images,
                    (t3 - t2) / 1_000_000,
                    THREADS);
            return new Result(layers, images, pages);
        } finally {
            pool.shutdownNow();
        }
    }

    /**
     * Runs jobs on the pool, at most {@link #THREADS} at a time, and hands each result to its
     * writer on the calling thread in submission order. A failed job leaves its page or image
     * as it was, as the single-threaded code did.
     */
    private static final class Ordered {
        interface Writer<T> {
            void write(T result) throws IOException;
        }

        private record Job<T>(Future<T> future, Writer<T> writer, String what) {
            void finish() {
                try {
                    T result = future.get();
                    if (result != null) writer.write(result);
                } catch (ExecutionException e) {
                    if (e.getCause() instanceof Error error) throw error;
                    log.debug("{} left as is: {}", what, e.getCause().getMessage());
                } catch (IOException | RuntimeException e) {
                    log.debug("{} left as is: {}", what, e.getMessage());
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException("compression interrupted", e);
                }
            }
        }

        private final ExecutorService pool;
        private final ArrayDeque<Job<?>> pending = new ArrayDeque<>();

        Ordered(ExecutorService pool) {
            this.pool = pool;
        }

        <T> void submit(Callable<T> work, Writer<T> writer, String what) {
            if (pending.size() >= THREADS) pending.poll().finish(); // bounds memory in flight
            pending.add(new Job<>(pool.submit(work), writer, what));
        }

        void finishAll() {
            while (!pending.isEmpty()) pending.poll().finish();
        }
    }

    // ---- unused layers -------------------------------------------------------------------

    /**
     * Removes optional-content groups (layers) that nothing in the document refers to. Tools that
     * watermark or merge repeatedly can leave hundreds of thousands of them; one 31 MB test file
     * held 395,444, about 20 MB. Lossless: every layer still referenced anywhere is kept.
     */
    static int pruneUnusedLayers(PDDocument doc) {
        COSDictionary catalog = doc.getDocumentCatalog().getCOSObject();
        COSDictionary ocp = catalog.getCOSDictionary(COSName.OCPROPERTIES);
        COSArray ocgs = ocp == null ? null : ocp.getCOSArray(COSName.OCGS);
        if (ocgs == null || ocgs.size() == 0) return 0;

        // everything reachable from the catalog except the layer list itself. Indirect objects are
        // also recorded by object number, so an unused layer is recognised without loading it:
        // loading all 395,444 of the test file filled a 4 GB heap and took 159 s, mostly in
        // garbage collection
        Reach used =
                new Reach(Collections.newSetFromMap(new IdentityHashMap<>()), new HashSet<>());
        ArrayDeque<COSBase> todo = new ArrayDeque<>();
        for (Map.Entry<COSName, COSBase> e : catalog.entrySet()) {
            if (!COSName.OCPROPERTIES.equals(e.getKey())) todo.push(e.getValue());
        }
        while (!todo.isEmpty()) {
            COSBase item = todo.pop();
            if (item instanceof COSObject ref) {
                COSObjectKey key = keyOf(ref);
                if (key != null && !used.keys().add(key)) continue;
                item = ref.getObject();
            }
            if (item == null || !used.objects().add(item)) continue;
            if (item instanceof COSDictionary dict) {
                for (COSBase v : dict.getValues()) todo.push(v);
            } else if (item instanceof COSArray array) {
                for (COSBase v : array) todo.push(v);
            }
        }

        Set<COSObjectKey> layerKeys = new HashSet<>();
        for (COSBase g : ocgs) {
            if (g instanceof COSObject ref && keyOf(ref) != null) layerKeys.add(keyOf(ref));
        }
        int before = ocgs.size();
        COSArray keptOcgs = filterRefs(ocgs, used);
        if (keptOcgs.size() == before) return 0;
        ocp.setItem(COSName.OCGS, keptOcgs);

        List<COSDictionary> configs = new ArrayList<>();
        if (ocp.getCOSDictionary(COSName.D) != null) configs.add(ocp.getCOSDictionary(COSName.D));
        COSArray more = ocp.getCOSArray(COSName.getPDFName("Configs"));
        if (more != null) {
            for (COSBase c : more) {
                if (c instanceof COSObject ref) c = ref.getObject();
                if (c instanceof COSDictionary d) configs.add(d);
            }
        }
        for (COSDictionary config : configs) {
            for (String key : new String[] {"ON", "OFF", "Locked"}) {
                COSArray a = config.getCOSArray(COSName.getPDFName(key));
                if (a != null) config.setItem(COSName.getPDFName(key), filterRefs(a, used));
            }
            COSArray order = config.getCOSArray(COSName.getPDFName("Order"));
            if (order != null) {
                config.setItem(COSName.getPDFName("Order"), filterOrder(order, used, layerKeys));
            }
            COSArray groups = config.getCOSArray(COSName.getPDFName("RBGroups"));
            if (groups != null) {
                COSArray kept = new COSArray();
                for (COSBase g : groups) {
                    if (g instanceof COSObject ref) g = ref.getObject();
                    if (g instanceof COSArray inner) {
                        COSArray f = filterRefs(inner, used);
                        if (f.size() > 0) kept.add(f);
                    }
                }
                config.setItem(COSName.getPDFName("RBGroups"), kept);
            }
            COSArray as = config.getCOSArray(COSName.getPDFName("AS"));
            if (as != null) {
                COSArray kept = new COSArray();
                for (COSBase u : as) {
                    if (u instanceof COSObject ref) u = ref.getObject();
                    if (!(u instanceof COSDictionary usage)) continue;
                    COSArray list = usage.getCOSArray(COSName.OCGS);
                    if (list == null) continue;
                    COSArray f = filterRefs(list, used);
                    if (f.size() == 0) continue;
                    usage.setItem(COSName.OCGS, f);
                    kept.add(usage);
                }
                config.setItem(COSName.getPDFName("AS"), kept);
            }
        }
        return before - keptOcgs.size();
    }

    /** What the catalog reaches: direct objects by identity, indirect ones by object number. */
    private record Reach(Set<COSBase> objects, Set<COSObjectKey> keys) {
        boolean contains(COSBase entry) {
            if (entry instanceof COSObject ref) {
                COSObjectKey key = keyOf(ref);
                if (key == null) return objects.contains(ref.getObject());
                return keys.contains(key) || (ref.isDereferenced() && objects.contains(ref.getObject()));
            }
            return objects.contains(entry);
        }
    }

    private static COSObjectKey keyOf(COSObject ref) {
        return ref.getObjectNumber() > 0
                ? new COSObjectKey(ref.getObjectNumber(), ref.getGenerationNumber())
                : null;
    }

    private static COSArray filterRefs(COSArray array, Reach used) {
        COSArray kept = new COSArray();
        for (int i = 0; i < array.size(); i++) {
            if (used.contains(array.get(i))) kept.add(array.get(i));
        }
        return kept;
    }

    /** /Order mixes OCGs, label strings and nested arrays. */
    private static COSArray filterOrder(COSArray order, Reach used, Set<COSObjectKey> layerKeys) {
        COSArray kept = new COSArray();
        for (int i = 0; i < order.size(); i++) {
            if (order.get(i) instanceof COSObject ref && layerKeys.contains(keyOf(ref))) {
                if (used.contains(ref)) kept.add(ref); // a layer: decided without loading it
                continue;
            }
            COSBase v = order.getObject(i);
            if (v instanceof COSArray inner) {
                COSArray f = filterOrder(inner, used, layerKeys);
                if (f.size() > 0) kept.add(f);
            } else if (!(v instanceof COSDictionary) || used.objects().contains(v)) {
                kept.add(order.get(i));
            }
        }
        return kept;
    }

    // ---- images engine -------------------------------------------------------------------

    private static int recompressImages(PDDocument doc, float quality, Ordered jobs) {
        Set<COSBase> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        int[] count = {0};
        for (PDPage page : doc.getPages()) {
            walk(page.getResources(), seen, quality, jobs, count);
        }
        jobs.finishAll();
        return count[0];
    }

    private static void walk(
            PDResources res, Set<COSBase> seen, float quality, Ordered jobs, int[] count) {
        if (res == null) return;
        COSDictionary xobjects = res.getCOSObject().getCOSDictionary(COSName.XOBJECT);
        if (xobjects == null) return;
        for (COSName name : res.getXObjectNames()) {
            if (!seen.add(xobjects.getDictionaryObject(name))) continue;
            try {
                PDXObject x = res.getXObject(name);
                if (x instanceof PDImageXObject img) {
                    COSStream copy = encodedCopy(img);
                    if (copy == null) continue;
                    int w = img.getWidth(), h = img.getHeight();
                    int components = img.getColorSpace().getNumberOfComponents();
                    jobs.submit(
                            () -> encodeJpeg(rawRaster(copy, w, h, components), components, quality),
                            jpeg -> {
                                if (replaceWithJpeg(img, jpeg)) count[0]++;
                            },
                            "Image " + name.getName());
                } else if (x instanceof PDFormXObject form) {
                    walk(form.getResources(), seen, quality, jobs, count);
                }
            } catch (IOException | RuntimeException e) {
                log.debug("Image {} left as is: {}", name.getName(), e.getMessage());
            }
        }
    }

    /**
     * For an 8-bit RGB or grey image that may shrink as JPEG: a copy of its encoded data that a
     * worker thread can decode without touching the document. Null for other images.
     */
    static COSStream encodedCopy(PDImageXObject img) throws IOException {
        COSStream stream = img.getCOSObject();
        List<COSName> filters = img.getStream().getFilters();
        if (filters.size() != 1) return null;
        COSName filter = filters.get(0);
        if (!COSName.DCT_DECODE.equals(filter) && !COSName.FLATE_DECODE.equals(filter)) {
            return null; // CCITT, JBIG2, JPX: bitonal or already efficient, keep sharp
        }
        if (img.isStencil() || img.getBitsPerComponent() != 8) return null;
        // a colour-key mask matches exact colours, which lossy JPEG would break
        if (stream.getDictionaryObject(COSName.MASK) instanceof COSArray) return null;
        PDColorSpace cs = img.getColorSpace();
        if (!(cs instanceof PDDeviceRGB || cs instanceof PDDeviceGray || cs instanceof PDICCBased)) {
            return null; // CMYK, indexed, spot colours: keep the original
        }
        int components = cs.getNumberOfComponents();
        if (components != 1 && components != 3) return null;

        COSStream copy = new COSStream();
        for (Map.Entry<COSName, COSBase> e : stream.entrySet()) {
            COSName key = e.getKey();
            if (COSName.LENGTH.equals(key)
                    || COSName.COLORSPACE.equals(key)
                    || COSName.SMASK.equals(key)
                    || COSName.MASK.equals(key)
                    || COSName.METADATA.equals(key)) {
                continue;
            }
            copy.setItem(key, direct(e.getValue(), 0));
        }
        try (InputStream in = stream.createRawInputStream();
                OutputStream out = copy.createRawOutputStream()) {
            in.transferTo(out);
        }
        return copy;
    }

    /**
     * The 8-bit samples as a raster, the same layout as PDImageXObject.getRawRaster. Read in one
     * go: getRawRaster reads them bit by bit, which took most of the image time. Data shorter
     * than the image fails, so that image is left as it was.
     */
    static WritableRaster rawRaster(COSStream encoded, int width, int height, int components)
            throws IOException {
        byte[] samples = new byte[Math.multiplyExact(Math.multiplyExact(width, height), components)];
        int read;
        try (InputStream in = encoded.createInputStream()) {
            read = in.readNBytes(samples, 0, samples.length);
        }
        if (read < samples.length) throw new IOException("image data is shorter than the image");
        int[] bands = components == 1 ? new int[] {0} : new int[] {0, 1, 2};
        return Raster.createInterleavedRaster(
                new DataBufferByte(samples, samples.length),
                width,
                height,
                width * components,
                components,
                bands,
                null);
    }

    /** A copy with every indirect reference resolved, so nothing is read from the document later. */
    private static COSBase direct(COSBase value, int depth) {
        if (value instanceof COSObject ref) value = ref.getObject();
        if (value == null || value instanceof COSStream || depth > 8) return COSNull.NULL;
        if (value instanceof COSDictionary dict) {
            COSDictionary copy = new COSDictionary();
            for (Map.Entry<COSName, COSBase> e : dict.entrySet()) {
                copy.setItem(e.getKey(), direct(e.getValue(), depth + 1));
            }
            return copy;
        }
        if (value instanceof COSArray array) {
            COSArray copy = new COSArray();
            for (COSBase v : array) copy.add(direct(v, depth + 1));
            return copy;
        }
        return value; // names, numbers, strings and booleans are not changed by anyone here
    }

    /** Writes the JPEG over the image when it is smaller, at its original resolution. */
    private static boolean replaceWithJpeg(PDImageXObject img, byte[] jpeg) throws IOException {
        COSStream stream = img.getCOSObject();
        if (jpeg.length >= stream.getLength()) return false;
        // the colour space and /Decode stay: the samples keep their original meaning
        try (OutputStream out = stream.createRawOutputStream()) {
            out.write(jpeg);
        }
        stream.setItem(COSName.FILTER, COSName.DCT_DECODE);
        stream.removeItem(COSName.DECODE_PARMS);
        return true;
    }

    private static byte[] encodeJpeg(WritableRaster raw, int components, float quality)
            throws IOException {
        if (raw.getTransferType() != DataBuffer.TYPE_BYTE || raw.getNumBands() != components) {
            return null;
        }
        ColorSpace space =
                ColorSpace.getInstance(components == 1 ? ColorSpace.CS_GRAY : ColorSpace.CS_sRGB);
        ComponentColorModel model =
                new ComponentColorModel(
                        space, false, false, java.awt.Transparency.OPAQUE, DataBuffer.TYPE_BYTE);
        if (!model.isCompatibleRaster(raw)) return null;
        BufferedImage image = new BufferedImage(model, raw, false, null);

        Iterator<ImageWriter> writers = ImageIO.getImageWritersByFormatName("jpeg");
        if (!writers.hasNext()) return null;
        ImageWriter writer = writers.next();
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ImageOutputStream ios = ImageIO.createImageOutputStream(bytes)) {
            ImageWriteParam param = writer.getDefaultWriteParam();
            param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionQuality(quality);
            writer.setOutput(ios);
            writer.write(null, new IIOImage(image, null, null), param);
        } finally {
            writer.dispose();
        }
        return bytes.toByteArray();
    }

    // ---- raster engine -------------------------------------------------------------------

    private static int rasterizeOutlinePages(PDDocument doc, Ordered jobs) throws IOException {
        PDFRenderer renderer = new PDFRenderer(doc);
        renderer.setAnnotationsFilter(a -> false); // annotations stay live on the page
        PDFTextStripper stripper = new PDFTextStripper();
        int[] count = {0};
        for (int i = 0; i < doc.getNumberOfPages(); i++) {
            PDPage page = doc.getPage(i);
            long contentBytes = contentBytes(page);
            if (contentBytes < RASTER_MIN_CONTENT_BYTES) continue;
            BufferedImage rendered;
            try {
                if (!hasNoText(doc, stripper, i + 1)) continue;
                rendered = render(renderer, page, i);
            } catch (IOException | RuntimeException e) {
                log.debug("Page {} left as is: {}", i + 1, e.getMessage());
                continue;
            }
            jobs.submit(
                    () -> {
                        Indexed indexed = quantize(rendered, RASTER_COLORS);
                        return new Packed(indexed, packIndexed(indexed));
                    },
                    packed -> {
                        if (replaceWithImage(doc, page, packed, contentBytes)) count[0]++;
                    },
                    "Page " + (i + 1));
        }
        jobs.finishAll();
        return count[0];
    }

    private static long contentBytes(PDPage page) {
        COSBase contents = page.getCOSObject().getDictionaryObject(COSName.CONTENTS);
        long total = 0;
        if (contents instanceof COSStream s) {
            total = s.getLength();
        } else if (contents instanceof COSArray array) {
            for (int i = 0; i < array.size(); i++) {
                if (array.getObject(i) instanceof COSStream s) total += s.getLength();
            }
        }
        return total;
    }

    private static boolean hasNoText(PDDocument doc, PDFTextStripper stripper, int pageNumber)
            throws IOException {
        stripper.setStartPage(pageNumber);
        stripper.setEndPage(pageNumber);
        String text = stripper.getText(doc);
        int chars = 0;
        for (int i = 0; i < text.length(); i++) {
            if (!Character.isWhitespace(text.charAt(i)) && ++chars > RASTER_MAX_TEXT_CHARS) {
                return false;
            }
        }
        return true;
    }

    private static BufferedImage render(PDFRenderer renderer, PDPage page, int index)
            throws IOException {
        // render unrotated so the image maps onto the crop box; /Rotate stays on the page
        int rotation = page.getRotation();
        page.setRotation(0);
        try {
            return renderer.renderImageWithDPI(index, RASTER_DPI, ImageType.RGB);
        } finally {
            page.setRotation(rotation);
        }
    }

    /** A quantised page and its compressed pixel data. */
    private record Packed(Indexed indexed, byte[] data) {}

    private static boolean replaceWithImage(
            PDDocument doc, PDPage page, Packed packed, long contentBytes) throws IOException {
        if (packed.data().length >= contentBytes) return false;
        COSStream image = indexedImageStream(doc, packed.indexed(), packed.data());

        PDRectangle crop = page.getCropBox();
        page.setResources(new PDResources()); // own resources: the old ones may be shared
        try (PDPageContentStream cs =
                new PDPageContentStream(doc, page, PDPageContentStream.AppendMode.OVERWRITE, true)) {
            cs.drawImage(
                    new PDImageXObject(new PDStream(image), null),
                    crop.getLowerLeftX(),
                    crop.getLowerLeftY(),
                    crop.getWidth(),
                    crop.getHeight());
        }
        return true;
    }

    static COSStream indexedImageStream(PDDocument doc, Indexed img) throws IOException {
        return indexedImageStream(doc, img, packIndexed(img));
    }

    /** Flate data for the image with PNG predictors; pure, so it can run on a worker thread. */
    static byte[] packIndexed(Indexed img) throws IOException {
        int stride = (img.width + 1) / 2;
        // palette images often deflate best unfiltered; keep whichever is smaller
        byte[] filtered = deflate(pngFilter(img.packed, stride, img.height));
        byte[] plain = deflate(noFilter(img.packed, stride, img.height));
        return filtered.length < plain.length ? filtered : plain;
    }

    private static COSStream indexedImageStream(PDDocument doc, Indexed img, byte[] data)
            throws IOException {
        COSStream stream = doc.getDocument().createCOSStream();
        try (OutputStream out = stream.createRawOutputStream()) {
            out.write(data);
        }
        COSDictionary parms = new COSDictionary();
        parms.setInt(COSName.PREDICTOR, 15);
        parms.setInt(COSName.COLORS, 1);
        parms.setInt(COSName.BITS_PER_COMPONENT, 4);
        parms.setInt(COSName.COLUMNS, img.width);
        stream.setItem(COSName.DECODE_PARMS, parms);
        COSArray colorSpace = new COSArray();
        colorSpace.add(COSName.INDEXED);
        colorSpace.add(COSName.DEVICERGB);
        colorSpace.add(COSInteger.get(img.palette.length / 3 - 1));
        colorSpace.add(new COSString(img.palette));
        stream.setItem(COSName.TYPE, COSName.XOBJECT);
        stream.setItem(COSName.SUBTYPE, COSName.IMAGE);
        stream.setInt(COSName.WIDTH, img.width);
        stream.setInt(COSName.HEIGHT, img.height);
        stream.setInt(COSName.BITS_PER_COMPONENT, 4);
        stream.setItem(COSName.COLORSPACE, colorSpace);
        stream.setItem(COSName.FILTER, COSName.FLATE_DECODE);
        return stream;
    }

    /**
     * PNG row filters (PDF /Predictor 15): each row picks the filter with the smallest sum of
     * residuals, as PNG encoders do. Halves the size of rendered pages against plain Flate.
     */
    static byte[] pngFilter(byte[] data, int stride, int rows) {
        byte[] out = new byte[(stride + 1) * rows];
        byte[][] cand = new byte[5][stride];
        for (int y = 0; y < rows; y++) {
            int row = y * stride, prev = row - stride;
            int bestFilter = 0;
            long bestSum = Long.MAX_VALUE;
            for (int f = 0; f < 5; f++) {
                long sum = 0;
                for (int i = 0; i < stride; i++) {
                    int x = data[row + i] & 0xff;
                    int a = i > 0 ? data[row + i - 1] & 0xff : 0;
                    int b = y > 0 ? data[prev + i] & 0xff : 0;
                    int c = i > 0 && y > 0 ? data[prev + i - 1] & 0xff : 0;
                    int pred =
                            switch (f) {
                                case 1 -> a;
                                case 2 -> b;
                                case 3 -> (a + b) >> 1;
                                case 4 -> paeth(a, b, c);
                                default -> 0;
                            };
                    byte v = (byte) (x - pred);
                    cand[f][i] = v;
                    sum += Math.abs(v);
                }
                if (sum < bestSum) {
                    bestSum = sum;
                    bestFilter = f;
                }
            }
            out[y * (stride + 1)] = (byte) bestFilter;
            System.arraycopy(cand[bestFilter], 0, out, y * (stride + 1) + 1, stride);
        }
        return out;
    }

    /** Predictor-15 rows that all use PNG filter 0 (none). */
    static byte[] noFilter(byte[] data, int stride, int rows) {
        byte[] out = new byte[(stride + 1) * rows];
        for (int y = 0; y < rows; y++) {
            System.arraycopy(data, y * stride, out, y * (stride + 1) + 1, stride);
        }
        return out;
    }

    private static byte[] deflate(byte[] data) throws IOException {
        Deflater deflater = new Deflater(Deflater.BEST_COMPRESSION);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream(data.length / 8);
        try (OutputStream out = new DeflaterOutputStream(bytes, deflater)) {
            out.write(data);
        } finally {
            deflater.end();
        }
        return bytes.toByteArray();
    }

    private static int paeth(int a, int b, int c) {
        int p = a + b - c;
        int pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
    }

    /** 4-bit indexed pixels, packed two per byte with the high nibble first. */
    record Indexed(int width, int height, byte[] palette, byte[] packed) {}

    /**
     * Grey pixels this dark become black and this light become white before quantising. The
     * faint grey halo of anti-aliased text otherwise becomes noise in a 16-colour palette (about
     * 70% larger); mid greys keep the edges smooth. Coloured pixels are not touched.
     */
    static final int SNAP_DARK = 80;

    static final int SNAP_LIGHT = 176;
    static final int NEUTRAL_SPREAD = 24;

    /** Median-cut quantisation on a 15-bit colour histogram, without dithering. */
    static Indexed quantize(BufferedImage rgb, int maxColors) {
        int w = rgb.getWidth();
        int h = rgb.getHeight();
        short[] keys = new short[w * h];
        int[] hist = new int[1 << 15];
        long[] sumR = new long[1 << 15], sumG = new long[1 << 15], sumB = new long[1 << 15];
        int[] row = new int[w];
        for (int y = 0; y < h; y++) {
            rgb.getRGB(0, y, w, 1, row, 0, w);
            for (int x = 0; x < w; x++) {
                int p = row[x];
                int r = (p >> 16) & 0xff, g = (p >> 8) & 0xff, b = p & 0xff;
                if (Math.max(r, Math.max(g, b)) - Math.min(r, Math.min(g, b)) < NEUTRAL_SPREAD) {
                    int m = (r + g + b) / 3;
                    if (m <= SNAP_DARK) r = g = b = 0;
                    else if (m >= SNAP_LIGHT) r = g = b = 255;
                }
                int key = (r >> 3) << 10 | (g >> 3) << 5 | (b >> 3);
                keys[y * w + x] = (short) key;
                hist[key]++;
                sumR[key] += r;
                sumG[key] += g;
                sumB[key] += b;
            }
        }

        int distinct = 0;
        for (int c : hist) if (c > 0) distinct++;
        int[] all = new int[distinct];
        for (int k = 0, n = 0; k < hist.length; k++) if (hist[k] > 0) all[n++] = k;

        List<int[]> boxes = new ArrayList<>();
        boxes.add(all);
        while (boxes.size() < maxColors) {
            // population x colour range: a small but distinct colour (a logo accent) still gets
            // its own entry instead of being merged into grey
            int pick = -1;
            long best = 0, bestPop = 0;
            for (int b = 0; b < boxes.size(); b++) {
                int[] box = boxes.get(b);
                if (box.length < 2) continue;
                long pop = 0;
                for (int k : box) pop += hist[k];
                long score = pop * (channelRange(box, widestChannelShift(box)) + 1);
                if (score > best) {
                    best = score;
                    bestPop = pop;
                    pick = b;
                }
            }
            if (pick < 0) break;
            int[] box = boxes.remove(pick);
            int shift = widestChannelShift(box);
            long[] sorted = new long[box.length];
            for (int i = 0; i < box.length; i++) {
                sorted[i] = ((long) ((box[i] >> shift) & 0x1f) << 15) | box[i];
            }
            Arrays.sort(sorted);
            long half = bestPop / 2;
            long acc = 0;
            int cut = 1;
            for (int i = 0; i < sorted.length - 1; i++) {
                acc += hist[(int) (sorted[i] & 0x7fff)];
                cut = i + 1;
                if (acc >= half) break;
            }
            int[] a = new int[cut];
            int[] b = new int[sorted.length - cut];
            for (int i = 0; i < sorted.length; i++) {
                int k = (int) (sorted[i] & 0x7fff);
                if (i < cut) a[i] = k;
                else b[i - cut] = k;
            }
            boxes.add(a);
            boxes.add(b);
        }

        int n = boxes.size();
        int[][] pal = new int[n][3];
        byte[] palette = new byte[n * 3];
        for (int b = 0; b < n; b++) {
            long sr = 0, sg = 0, sb = 0, pop = 0;
            for (int k : boxes.get(b)) { // real colours, so white stays 255
                sr += sumR[k];
                sg += sumG[k];
                sb += sumB[k];
                pop += hist[k];
            }
            pal[b] = new int[] {(int) (sr / pop), (int) (sg / pop), (int) (sb / pop)};
            palette[b * 3] = (byte) pal[b][0];
            palette[b * 3 + 1] = (byte) pal[b][1];
            palette[b * 3 + 2] = (byte) pal[b][2];
        }

        byte[] lut = new byte[1 << 15];
        for (int k : all) {
            int r = ((k >> 10) & 0x1f) << 3 | 4, g = ((k >> 5) & 0x1f) << 3 | 4, bl = (k & 0x1f) << 3 | 4;
            int bestIdx = 0, bestDist = Integer.MAX_VALUE;
            for (int i = 0; i < n; i++) {
                int dr = r - pal[i][0], dg = g - pal[i][1], db = bl - pal[i][2];
                int d = dr * dr + dg * dg + db * db;
                if (d < bestDist) {
                    bestDist = d;
                    bestIdx = i;
                }
            }
            lut[k] = (byte) bestIdx;
        }

        int stride = (w + 1) / 2;
        byte[] packed = new byte[stride * h];
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                int idx = lut[keys[y * w + x] & 0x7fff];
                packed[y * stride + (x >> 1)] |= (byte) ((x & 1) == 0 ? idx << 4 : idx);
            }
        }
        return new Indexed(w, h, palette, packed);
    }

    private static int channelRange(int[] box, int shift) {
        int min = 31, max = 0;
        for (int k : box) {
            int v = (k >> shift) & 0x1f;
            min = Math.min(min, v);
            max = Math.max(max, v);
        }
        return max - min;
    }

    private static int widestChannelShift(int[] box) {
        int bestShift = 10, bestRange = -1;
        for (int shift : new int[] {10, 5, 0}) {
            int range = channelRange(box, shift);
            if (range > bestRange) {
                bestRange = range;
                bestShift = shift;
            }
        }
        return bestShift;
    }
}
