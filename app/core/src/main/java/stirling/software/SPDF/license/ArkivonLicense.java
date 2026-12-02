package stirling.software.SPDF.license;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.TimeUnit;
import java.util.function.LongSupplier;
import java.util.function.Supplier;

import org.springframework.stereotype.Component;

import lombok.extern.slf4j.Slf4j;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Arkivon: subscription licence of this computer. The desktop window gets a token from the licence
 * server and hands it to the engine; the engine checks it here, so running the engine on its own
 * does not unlock the tools. Token = base64url(payload JSON) + "." + base64url(Ed25519 signature
 * over the first part). Without an active token the app is read-only (see LicenseFilter).
 */
@Component
@Slf4j
public class ArkivonLicense {

    /** none: no token yet; active; lease_expired: refresh needed; expired; invalid. */
    public record Status(
            String status, String plan, Long subEnd, Long exp, Long licenseId, String deviceId) {
        public boolean active() {
            return "active".equals(status);
        }
    }

    // DER prefix that turns a raw 32-byte Ed25519 key into an X.509 SubjectPublicKeyInfo
    private static final byte[] ED25519_SPKI_PREFIX =
            HexFormat.of().parseHex("302a300506032b6570032100");

    private final Map<String, PublicKey> keys;
    private final Supplier<String> deviceId;
    private final LongSupplier clock;
    private final boolean enforced;
    private final ObjectMapper json = new ObjectMapper();
    private volatile String token;

    public ArkivonLicense() {
        this(loadKeys(), memoize(ArkivonLicense::windowsDeviceId), () -> Instant.now().getEpochSecond(), isPackaged()
                || "true".equalsIgnoreCase(System.getenv("ARKIVON_LICENSE_ENFORCE")));
    }

    ArkivonLicense(
            Map<String, PublicKey> keys,
            Supplier<String> deviceId,
            LongSupplier clock,
            boolean enforced) {
        this.keys = keys;
        this.deviceId = deviceId;
        this.clock = clock;
        this.enforced = enforced;
    }

    /** Tools are locked without an active licence only in the installed app (not in dev runs). */
    public boolean isEnforced() {
        return enforced;
    }

    public String deviceId() {
        return deviceId.get();
    }

    /** Checks and keeps the token when its signature and device are right; returns the status. */
    public Status setToken(String newToken) {
        Status status = check(newToken);
        if (!"invalid".equals(status.status())) {
            token = newToken;
        }
        return status;
    }

    /** The device was released or the licence ended: back to read-only at once. */
    public void clear() {
        token = null;
    }

    public Status status() {
        String current = token;
        return current == null ? new Status("none", null, null, null, null, deviceId()) : check(current);
    }

    public boolean toolsAllowed() {
        return !enforced || status().active();
    }

    Status check(String candidate) {
        String device = deviceId();
        Status invalid = new Status("invalid", null, null, null, null, device);
        if (candidate == null) {
            return invalid;
        }
        int dot = candidate.indexOf('.');
        if (dot <= 0 || dot != candidate.lastIndexOf('.')) {
            return invalid;
        }
        try {
            String payloadPart = candidate.substring(0, dot);
            Base64.Decoder b64 = Base64.getUrlDecoder();
            JsonNode p = json.readTree(b64.decode(payloadPart));
            PublicKey key = keys.get(p.path("kid").asString(""));
            if (key == null || p.path("v").asInt() != 1) {
                return invalid;
            }
            Signature verifier = Signature.getInstance("Ed25519");
            verifier.initVerify(key);
            verifier.update(payloadPart.getBytes(StandardCharsets.US_ASCII));
            if (!verifier.verify(b64.decode(candidate.substring(dot + 1)))
                    || !device.equalsIgnoreCase(p.path("dev").asString(""))) {
                return invalid;
            }
            long now = clock.getAsLong();
            long subEnd = p.path("sub_end").asLong();
            long exp = p.path("exp").asLong();
            String state = now >= subEnd ? "expired" : now >= exp ? "lease_expired" : "active";
            return new Status(
                    state, p.path("plan").asString(null), subEnd, exp, p.path("lid").asLong(), device);
        } catch (GeneralSecurityException | RuntimeException e) {
            log.debug("Licence token rejected: {}", e.getMessage());
            return invalid;
        }
    }

    static boolean isPackaged() {
        return System.getProperty("jpackage.app-path") != null;
    }

    /** kid=base64 lines in arkivon/license-keys.properties; dev runs may add ARKIVON_LICENSE_DEV_KEY. */
    static Map<String, PublicKey> loadKeys() {
        Map<String, PublicKey> result = new HashMap<>();
        Properties props = new Properties();
        try (InputStream in =
                ArkivonLicense.class.getResourceAsStream("/arkivon/license-keys.properties")) {
            if (in != null) {
                props.load(in);
            }
        } catch (IOException e) {
            log.warn("Licence keys not readable: {}", e.getMessage());
        }
        props.forEach((kid, b64) -> addKey(result, kid.toString(), b64.toString()));
        String dev = System.getenv("ARKIVON_LICENSE_DEV_KEY");
        // never in the installed app: a user could otherwise trust a key of their own
        if (dev != null && dev.contains(":") && !isPackaged()) {
            addKey(result, dev.substring(0, dev.indexOf(':')), dev.substring(dev.indexOf(':') + 1));
        }
        return result;
    }

    static void addKey(Map<String, PublicKey> into, String kid, String rawBase64) {
        try {
            byte[] raw = Base64.getDecoder().decode(rawBase64.trim());
            byte[] der = new byte[ED25519_SPKI_PREFIX.length + raw.length];
            System.arraycopy(ED25519_SPKI_PREFIX, 0, der, 0, ED25519_SPKI_PREFIX.length);
            System.arraycopy(raw, 0, der, ED25519_SPKI_PREFIX.length, raw.length);
            into.put(kid.trim(), KeyFactory.getInstance("Ed25519").generatePublic(new X509EncodedKeySpec(der)));
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            log.warn("Licence key {} ignored: {}", kid, e.getMessage());
        }
    }

    /** sha256("arkivon:" + Windows MachineGuid), the same ID the desktop window sends. */
    static String windowsDeviceId() {
        String guid = "unknown";
        try {
            Process p =
                    new ProcessBuilder(
                                    "reg", "query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid")
                            .redirectErrorStream(true)
                            .start();
            String out = new String(p.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            p.waitFor(5, TimeUnit.SECONDS);
            for (String line : out.split("\\R")) {
                String[] parts = line.trim().split("\\s+");
                if (parts.length == 3 && "MachineGuid".equals(parts[0])) {
                    guid = parts[2].toLowerCase();
                }
            }
        } catch (IOException e) {
            log.warn("MachineGuid not readable: {}", e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        return sha256Hex("arkivon:" + guid);
    }

    static String sha256Hex(String text) {
        try {
            return HexFormat.of()
                    .formatHex(
                            MessageDigest.getInstance("SHA-256")
                                    .digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Supplier<String> memoize(Supplier<String> source) {
        return new Supplier<>() {
            private volatile String value;

            @Override
            public String get() {
                if (value == null) {
                    value = source.get();
                }
                return value;
            }
        };
    }
}
