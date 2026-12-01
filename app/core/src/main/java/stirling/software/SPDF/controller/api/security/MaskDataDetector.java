package stirling.software.SPDF.controller.api.security;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;
import org.apache.pdfbox.util.Matrix;

/**
 * MUC: finds confidential client data for Mask Data. The page text is extracted once and every
 * pattern is matched on it case-insensitively; types that are only plain digits (account number,
 * NIB, billing code, NTPN) need their keyword in front, otherwise any long number would match.
 */
final class MaskDataDetector {

    private MaskDataDetector() {}

    // no digit, dot or dash right before/after: the number is not part of a longer one
    private static final String NB = "(?<![\\d.\\-])";
    private static final String NA = "(?![\\d.\\-])";

    // Company names: a legal form in front (PT, CV, ...) or behind (Ltd, Pte Ltd, ...) and words
    // that start with a capital, on one line. The words that usually follow a name in a letter or a
    // table (NPWP, Nomor, Alamat, ...) end it, so the cell next to the name is not taken along.
    private static final String STOP_WORDS =
            "NPWP|NIK|NITKU|NIB|NTPN|NOP|PBB|Nomor|No|Tanggal|Tgl|Alamat|Jalan|Jl|Telepon|Telp"
                    + "|Email|Kepada|Yth|Dengan|Hormat|Perihal|Lampiran|Direksi|Direktur|Bapak|Ibu"
                    + "|Sdr|Saudara|Untuk|Dari|Oleh";
    private static final String NAME_STOP = "(?!(?:" + STOP_WORDS + ")\\b)";

    // Person names: no fixed format, so only next to a clue: a salutation or title in front
    // (Bapak, Ibu, Dr., ...), a label in front (Nama, Direktur, a.n., ...) or a degree behind
    // (S.E., M.Ak., CA, BKP, ...). The clue itself stays readable; only the name is masked.
    private static final String PERSON_STOP =
            "(?!(?:"
                    + STOP_WORDS
                    + "|Wajib|Pajak|Perusahaan|Bank|Kota|Kantor|Utama|Lengkap|Jabatan|Jenis|Status"
                    + "|Indonesia|Republik|Kementerian|Direktorat|Jenderal|PT|CV|UD|PD|Tbk)\\b)";
    private static final String PERSON_WORD =
            PERSON_STOP + "(?:[A-Z][a-z]+(?:['\\-][A-Za-z]+)?|[A-Z]{2,}|[A-Z]\\.)";
    // more words of the same name; "bin", "binti", "van", ... stay inside it
    private static final String PERSON_MORE =
            "(?: +(?:(?:bin|binti|van|von|de|der|al|el|da) +)?" + PERSON_WORD + ")";
    private static final String PERSON_REGEX =
            "(?<=\\b(?:Bapak|Bpk|Ibu|Sdr|Sdri|Saudara|Saudari|Tn|Ny|Nn|Mr|Mrs|Ms|Miss|Dr|Drs|Dra"
                    + "|Ir|Prof|H|Hj)\\.? {1,3})"
                    + PERSON_WORD
                    + PERSON_MORE
                    + "{0,4}"
                    + "|(?<=\\b(?:Nama|Nama Lengkap|Nama Wajib Pajak|Wajib Pajak|Name|Full Name"
                    + "|Atas Nama|a\\.n\\.|Direktur|Direktur Utama|Komisaris|Penanggung Jawab|Pemilik"
                    + "|Pemohon|Kuasa|Contact Person|PIC|Ditandatangani oleh|Signed by) {0,3}:? {1,3})"
                    + PERSON_WORD
                    + PERSON_MORE
                    + "{0,4}"
                    + "|\\b"
                    + PERSON_WORD
                    + PERSON_MORE
                    + "{0,3}(?=,? +(?:S\\.E|S\\.H|S\\.Kom|S\\.T|S\\.Ak|S\\.Sos|S\\.Pd|S\\.Psi|S\\.Ked"
                    + "|M\\.M|M\\.Ak|M\\.Si|M\\.H|M\\.Kn|M\\.B\\.A|MBA|M\\.Sc|Ak|CA|CPA|BKP|Ph\\.D|Lc"
                    + "|A\\.Md)\\b)";
    private static final String NAME_WORD =
            NAME_STOP + "(?:[A-Z][A-Za-z0-9&'\\-]*|\\((?:Persero|Perseroda)\\))";
    private static final String COMPANY_REGEX =
            "\\b(?:PT|P\\.T\\.|CV|C\\.V\\.|UD|PD|Perum|Perumda|Koperasi|Yayasan|Firma)\\.? +"
                    + NAME_WORD
                    + "(?: +"
                    + NAME_WORD
                    + "){0,7}(?:,? +Tbk\\.?)?"
                    + "|\\b"
                    + NAME_WORD
                    + "(?: +"
                    + NAME_WORD
                    + "){0,3},? +(?:Pte\\.? +Ltd|Sdn\\.? +Bhd|Co\\., +Ltd|Ltd|Inc|LLC|GmbH|Corp"
                    + "|Corporation|Limited)\\b\\.?";

    /** MUC's own name is not masked in its own documents. */
    static boolean isOwnCompany(String value) {
        String k = key(value);
        return k.contains("multi utama consultindo") || k.contains("muc consulting");
    }

    /** Order matters: a value found by an earlier type is not reported again by a later one. */
    enum DataType {
        NTPN("ntpn", "NTPN", "(?<=NTPN[\\s:.]{0,4})[A-Z0-9]{16}(?![A-Z0-9])", null),
        BILLING(
                "kodeBilling",
                "BILLING",
                "(?<=(?:Kode\\s?Billing|ID\\s?Billing)[\\s:.]{0,4})\\d{15}(?!\\d)",
                null),
        NIB("nib", "NIB", "(?<=NIB[\\s:.]{0,4})\\d{13}(?!\\d)", null),
        BANK_ACCOUNT(
                "rekening",
                "REK",
                "(?<=(?:No\\.?\\s?Rek\\.?|Rekening|A/C|Account\\s?No\\.?)[\\s:.]{0,4})"
                        + "\\d[\\d\\-]{8,18}\\d(?![\\d\\-])",
                null),
        NITKU("nitku", "NITKU", NB + "\\d{22}" + NA, null),
        NIK("nik", "NIK", NB + "\\d{4} ?\\d{4} ?\\d{4} ?\\d{4}" + NA, MaskDataDetector::isValidNik),
        NPWP(
                "npwp",
                "NPWP",
                NB + "(?:\\d{2}\\.\\d{3}\\.\\d{3}\\.\\d-\\d{3}\\.\\d{3}|0\\d{15}|\\d{15})" + NA,
                null),
        FAKTUR("fakturPajak", "FAKTUR", NB + "\\d{3}\\.\\d{3}-\\d{2}\\.\\d{8}" + NA, null),
        NOP("nopPbb", "NOP", NB + "\\d{2}\\.\\d{2}\\.\\d{3}\\.\\d{3}\\.\\d{3}-\\d{4}\\.\\d" + NA, null),
        EMAIL("email", "EMAIL", "[A-Z0-9._%+\\-]+@[A-Z0-9.\\-]+\\.[A-Z]{2,}", null),
        PHONE(
                "phone",
                "HP",
                "(?<![\\d+])(?:\\+62|62|0)8\\d{1,3}[\\s\\-]?\\d{3,4}[\\s\\-]?\\d{3,5}(?!\\d)",
                null),
        CLIENT_NAME("clientName", "KLIEN", null, null),
        // after the typed client names, so those keep their [KLIEN-n] label; case-sensitive
        COMPANY("company", "PERUSAHAAN", COMPANY_REGEX, v -> !isOwnCompany(v)),
        PERSON("person", "NAMA", PERSON_REGEX, v -> v.replaceAll("[^A-Za-z]", "").length() >= 3),
        CUSTOM("custom", "DATA", null, null);

        final String id;
        final String labelPrefix;
        final String regex;
        final Predicate<String> validator;

        DataType(String id, String labelPrefix, String regex, Predicate<String> validator) {
            this.id = id;
            this.labelPrefix = labelPrefix;
            this.regex = regex;
            this.validator = validator;
        }

        static DataType byId(String id) {
            for (DataType t : values()) if (t.id.equalsIgnoreCase(id.trim())) return t;
            return null;
        }
    }

    /** A place of a value on a page, in user space (y up): what the remover and the boxes use. */
    record Hit(int pageIndex, float x1, float y1, float x2, float y2) {}

    /** One distinct value (all its spellings and places) with its label, e.g. [NPWP-1]. */
    static final class Finding {
        final DataType type;
        final String value;
        final Set<String> variants = new LinkedHashSet<>();
        final List<Hit> hits = new ArrayList<>();
        String label;

        Finding(DataType type, String value) {
            this.type = type;
            this.value = value;
        }

        Set<Integer> pages() {
            Set<Integer> pages = new TreeSet<>();
            for (Hit h : hits) pages.add(h.pageIndex() + 1);
            return pages;
        }
    }

    static Set<DataType> parseTypes(String csv) {
        Set<DataType> types = new LinkedHashSet<>();
        if (csv == null) return types;
        for (String part : csv.split(",")) {
            DataType t = part.isBlank() ? null : DataType.byId(part);
            if (t != null && t.regex != null) types.add(t);
        }
        return types;
    }

    static List<String> lines(String text) {
        List<String> out = new ArrayList<>();
        if (text == null) return out;
        for (String line : text.split("\\R")) {
            String s = line.trim().replaceAll("\\s+", " ");
            if (s.length() >= 2) out.add(s);
        }
        return out;
    }

    static String key(String value) {
        return value.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
    }

    static List<Finding> detect(
            PDDocument doc, Set<DataType> types, List<String> clientNames, List<String> customTerms)
            throws IOException {
        List<PageText> pages = PageText.extract(doc); // once, for every pattern
        Map<String, Finding> byKey = new LinkedHashMap<>();
        Set<DataType> namesAfterTyped = Set.of(DataType.COMPANY, DataType.PERSON);
        for (DataType t : DataType.values()) {
            if (!namesAfterTyped.contains(t) && types.contains(t)) collect(pages, t, t.regex, byKey);
        }
        for (String name : clientNames) {
            collect(pages, DataType.CLIENT_NAME, "\\b" + literal(name) + "\\b", byKey);
        }
        // the typed names first, so they keep their [KLIEN-n] label; then companies, then people
        for (DataType t : List.of(DataType.COMPANY, DataType.PERSON)) {
            if (types.contains(t)) collect(pages, t, t.regex, byKey);
        }
        for (String term : customTerms) collect(pages, DataType.CUSTOM, literal(term), byKey);

        List<Finding> findings = new ArrayList<>(byKey.values());
        findings.removeIf(f -> f.hits.isEmpty());
        // number the labels in reading order: page, then top to bottom, then left to right
        Comparator<Hit> reading =
                Comparator.comparingInt(Hit::pageIndex)
                        .thenComparingDouble(h -> -h.y2())
                        .thenComparingDouble(Hit::x1);
        findings.sort(Comparator.comparing(f -> f.hits.get(0), reading));
        Map<DataType, Integer> counters = new EnumMap<>(DataType.class);
        for (Finding f : findings) {
            int n = counters.merge(f.type, 1, Integer::sum);
            f.label = "[" + f.type.labelPrefix + "-" + n + "]";
        }
        return findings;
    }

    // a name may be written with one or more spaces between its words, but not across lines
    private static String literal(String text) {
        StringBuilder regex = new StringBuilder();
        for (String word : text.split(" ")) {
            if (regex.length() > 0) regex.append(" +");
            regex.append(Pattern.quote(word));
        }
        return regex.toString();
    }

    private static void collect(
            List<PageText> pages, DataType type, String regex, Map<String, Finding> byKey) {
        // names are found by their capitals, so those two patterns are case-sensitive
        boolean caseSensitive = type == DataType.COMPANY || type == DataType.PERSON;
        int flags = caseSensitive ? 0 : Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
        Pattern pattern = Pattern.compile(regex, flags);
        for (PageText page : pages) {
            Matcher m = pattern.matcher(page.text);
            while (m.find()) {
                String value = m.group();
                if (value.isBlank()) continue;
                if (type.validator != null && !type.validator.test(value)) continue;
                Hit hit = page.hit(m.start(), m.end());
                if (hit == null || overlapsEarlier(byKey, hit, type)) continue;
                Finding f = byKey.computeIfAbsent(key(value), k -> new Finding(type, value));
                if (f.type != type) continue; // already reported by an earlier type
                f.variants.add(value);
                f.hits.add(hit);
            }
        }
    }

    // e.g. "PT Contoh Sejahtera" found as a company where the typed name "Contoh Sejahtera" is.
    // Same line only (half the line height in common), so text on the next line is never skipped.
    private static boolean overlapsEarlier(Map<String, Finding> byKey, Hit hit, DataType type) {
        for (Finding f : byKey.values()) {
            if (f.type == type) continue;
            for (Hit h : f.hits) {
                if (h.pageIndex() != hit.pageIndex()) continue;
                float overlapX = Math.min(h.x2(), hit.x2()) - Math.max(h.x1(), hit.x1());
                float overlapY = Math.min(h.y2(), hit.y2()) - Math.max(h.y1(), hit.y1());
                float minHeight = Math.min(h.y2() - h.y1(), hit.y2() - hit.y1());
                if (overlapX > 0 && overlapY > minHeight * 0.5f) return true;
            }
        }
        return false;
    }

    /** The text of one page, one TextPosition per character (null for the separators). */
    static final class PageText {
        final int pageIndex;
        final String text;
        final List<TextPosition> positions;

        private PageText(int pageIndex, String text, List<TextPosition> positions) {
            this.pageIndex = pageIndex;
            this.text = text;
            this.positions = positions;
        }

        static List<PageText> extract(PDDocument doc) throws IOException {
            List<PageText> pages = new ArrayList<>();
            PDFTextStripper stripper =
                    new PDFTextStripper() {
                        private StringBuilder text;
                        private List<TextPosition> positions;

                        @Override
                        protected void startPage(PDPage page) throws IOException {
                            super.startPage(page);
                            text = new StringBuilder();
                            positions = new ArrayList<>();
                        }

                        @Override
                        protected void writeString(String s, List<TextPosition> glyphs) {
                            for (TextPosition g : glyphs) {
                                String u = g.getUnicode();
                                if (u == null) continue;
                                for (int i = 0; i < u.length(); i++) {
                                    text.append(u.charAt(i));
                                    positions.add(g);
                                }
                            }
                        }

                        @Override
                        protected void writeWordSeparator() {
                            text.append(' ');
                            positions.add(null);
                        }

                        @Override
                        protected void writeLineSeparator() {
                            text.append('\n');
                            positions.add(null);
                        }

                        @Override
                        protected void endPage(PDPage page) throws IOException {
                            pages.add(new PageText(getCurrentPageNo() - 1, text.toString(), positions));
                            super.endPage(page);
                        }
                    };
            stripper.getText(doc);
            return pages;
        }

        /** The box around the glyphs of text[start, end), from their text rendering matrices. */
        Hit hit(int start, int end) {
            float x1 = Float.MAX_VALUE;
            float y1 = Float.MAX_VALUE;
            float x2 = -Float.MAX_VALUE;
            float y2 = -Float.MAX_VALUE;
            TextPosition last = null;
            for (int i = start; i < end && i < positions.size(); i++) {
                TextPosition g = positions.get(i);
                if (g == null || g == last) continue;
                last = g;
                Matrix m = g.getTextMatrix();
                float size = m.getScalingFactorY();
                float width = glyphWidth(g, m);
                x1 = Math.min(x1, m.getTranslateX());
                x2 = Math.max(x2, m.getTranslateX() + width);
                y1 = Math.min(y1, m.getTranslateY() - size * 0.25f);
                y2 = Math.max(y2, m.getTranslateY() + size * 0.85f);
            }
            return last == null ? null : new Hit(pageIndex, x1, y1, x2, y2);
        }

        private static float glyphWidth(TextPosition g, Matrix m) {
            try {
                int[] codes = g.getCharacterCodes();
                if (codes != null && codes.length > 0) {
                    float w = g.getFont().getWidth(codes[0]) / 1000f * m.getScalingFactorX();
                    if (w > 0) return w;
                }
            } catch (IOException | RuntimeException e) {
                // fall back to the stripper's width
            }
            return g.getWidth();
        }
    }

    /**
     * NIK: 16 digits; digits 1-2 a province code (11-96), 7-8 the day of birth (+40 for women),
     * 9-10 the month, and a serial number that is not 0000.
     */
    static boolean isValidNik(String value) {
        String d = value.replaceAll("\\D", "");
        if (d.length() != 16) return false;
        int province = Integer.parseInt(d.substring(0, 2));
        int day = Integer.parseInt(d.substring(6, 8));
        int month = Integer.parseInt(d.substring(8, 10));
        if (day > 40) day -= 40;
        return province >= 11
                && province <= 96
                && day >= 1
                && day <= 31
                && month >= 1
                && month <= 12
                && !d.endsWith("0000");
    }

    /** Partial view: digits keep the first and last four, text keeps the first letter of each word. */
    static String partial(DataType type, String value) {
        if (type == DataType.EMAIL) {
            int at = value.indexOf('@');
            return at > 1 ? value.charAt(0) + "•".repeat(at - 1) + value.substring(at) : value;
        }
        if (value.chars().filter(Character::isDigit).count() >= 6) {
            // numbers (also NTPN with letters): letters and digits count, separators stay
            long n = value.chars().filter(Character::isLetterOrDigit).count();
            int keepStart = n >= 14 ? 4 : 0;
            long keepEnd = n >= 8 ? 4 : 2;
            StringBuilder out = new StringBuilder();
            int seen = 0;
            for (char c : value.toCharArray()) {
                if (Character.isLetterOrDigit(c)) {
                    seen++;
                    out.append(seen <= keepStart || seen > n - keepEnd ? c : '•');
                } else {
                    out.append(c);
                }
            }
            return out.toString();
        }
        StringBuilder out = new StringBuilder();
        for (String word : value.split(" ")) {
            if (out.length() > 0) out.append(' ');
            if (word.isEmpty()) continue;
            out.append(word.charAt(0)).append("•".repeat(Math.max(0, word.length() - 1)));
        }
        return out.toString();
    }
}
