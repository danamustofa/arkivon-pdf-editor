package stirling.software.SPDF.license;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PublicKey;
import java.security.Signature;
import java.util.Arrays;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Arkivon: licence tokens made with a throwaway key (no server, no real licence). */
class ArkivonLicenseTest {

    private static final String DEVICE = "a".repeat(64);
    private static final long NOW = 1_800_000_000L;

    private KeyPair keys;
    private final AtomicLong clock = new AtomicLong(NOW);

    @BeforeEach
    void setUp() throws Exception {
        keys = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        clock.set(NOW);
    }

    private ArkivonLicense license(boolean enforced) {
        PublicKey pub = keys.getPublic();
        return new ArkivonLicense(Map.of("k1", pub), () -> DEVICE, clock::get, enforced);
    }

    private String token(String kid, String dev, long subEnd, long exp) throws Exception {
        String json =
                "{\"v\":1,\"kid\":\"%s\",\"lid\":42,\"aid\":7,\"dev\":\"%s\",\"plan\":\"standard-yearly\",\"max\":1,\"sub_end\":%d,\"iat\":%d,\"exp\":%d}"
                        .formatted(kid, dev, subEnd, NOW, exp);
        Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
        String payload = b64.encodeToString(json.getBytes(StandardCharsets.UTF_8));
        Signature s = Signature.getInstance("Ed25519");
        s.initSign(keys.getPrivate());
        s.update(payload.getBytes(StandardCharsets.US_ASCII));
        return payload + "." + b64.encodeToString(s.sign());
    }

    @Test
    void validTokenIsActive() throws Exception {
        ArkivonLicense l = license(true);
        ArkivonLicense.Status st = l.setToken(token("k1", DEVICE, NOW + 86_400 * 365, NOW + 86_400 * 14));
        assertEquals("active", st.status());
        assertEquals("standard-yearly", st.plan());
        assertTrue(l.toolsAllowed());
    }

    @Test
    void noTokenMeansReadOnlyOnlyWhenEnforced() {
        assertEquals("none", license(true).status().status());
        assertFalse(license(true).toolsAllowed());
        assertTrue(license(false).toolsAllowed());
    }

    @Test
    void leaseAndSubscriptionEnd() throws Exception {
        ArkivonLicense l = license(true);
        l.setToken(token("k1", DEVICE, NOW + 1000, NOW + 100));
        clock.set(NOW + 100);
        assertEquals("lease_expired", l.status().status());
        assertFalse(l.toolsAllowed());
        clock.set(NOW + 1000);
        assertEquals("expired", l.status().status());
    }

    @Test
    void otherDeviceUnknownKeyTamperedOrJunkIsInvalid() throws Exception {
        ArkivonLicense l = license(true);
        assertEquals("invalid", l.setToken(token("k1", "b".repeat(64), NOW + 1000, NOW + 100)).status());
        assertEquals("invalid", l.setToken(token("k9", DEVICE, NOW + 1000, NOW + 100)).status());

        String good = token("k1", DEVICE, NOW + 1000, NOW + 100);
        char[] chars = good.toCharArray();
        chars[5] = chars[5] == 'A' ? 'B' : 'A';
        assertEquals("invalid", l.setToken(new String(chars)).status());
        assertEquals("invalid", l.setToken("not-a-token").status());
        assertEquals("invalid", l.setToken(null).status());
        // a rejected token never replaces the kept one
        assertEquals("none", l.status().status());
    }

    @Test
    void rawKeyFromBase64() {
        byte[] spki = keys.getPublic().getEncoded();
        byte[] raw = Arrays.copyOfRange(spki, spki.length - 32, spki.length);
        Map<String, PublicKey> into = new java.util.HashMap<>();
        ArkivonLicense.addKey(into, "k1", Base64.getEncoder().encodeToString(raw));
        assertEquals(keys.getPublic(), into.get("k1"));
    }

    @Test
    void filterBlocksOnlyWritesToTheApi() {
        assertTrue(LicenseFilter.blocks("POST", "/api/v1/misc/compress-pdf"));
        assertTrue(LicenseFilter.blocks("POST", "/api/v1/security/mask-pdf"));
        assertFalse(LicenseFilter.blocks("GET", "/api/v1/config/endpoints-availability"));
        assertFalse(LicenseFilter.blocks("POST", "/api/v1/arkivon/license"));
        assertFalse(LicenseFilter.blocks("GET", "/index.html"));
    }

    @Test
    void deviceIdIsSha256Hex() {
        assertEquals(64, ArkivonLicense.sha256Hex("arkivon:x").length());
    }
}
