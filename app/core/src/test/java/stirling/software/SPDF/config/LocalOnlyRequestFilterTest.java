package stirling.software.SPDF.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class LocalOnlyRequestFilterTest {

    private static MockHttpServletRequest request(String host) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/misc/compress-pdf");
        if (host != null) {
            request.addHeader("Host", host);
        }
        return request;
    }

    @ParameterizedTest
    @ValueSource(strings = {"localhost", "localhost:8766", "127.0.0.1:8766", "[::1]:8766", "LOCALHOST"})
    void allowsLoopbackHosts(String host) {
        assertTrue(LocalOnlyRequestFilter.isLoopbackAuthority(host));
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "evil.com",
                "localhost.evil.com",
                "127.0.0.1.nip.io",
                "192.168.1.10:8766",
                "localhost:80abc",
                "[::1]x",
                "user@127.0.0.1",
                ""
            })
    void rejectsOtherHosts(String host) {
        assertFalse(LocalOnlyRequestFilter.isLoopbackAuthority(host));
    }

    @Test
    void sameOriginRequestPasses() {
        MockHttpServletRequest req = request("127.0.0.1:8766");
        req.addHeader("Origin", "http://127.0.0.1:8766");
        req.addHeader("Sec-Fetch-Site", "same-origin");
        assertNull(LocalOnlyRequestFilter.rejectionReason(req));
    }

    @Test
    void viteDevServerOriginPasses() {
        MockHttpServletRequest req = request("localhost:8080");
        req.addHeader("Origin", "http://127.0.0.1:5173");
        assertNull(LocalOnlyRequestFilter.rejectionReason(req));
    }

    @Test
    void dnsRebindingIsBlocked() {
        assertNotNull(LocalOnlyRequestFilter.rejectionReason(request("attacker.example:8766")));
        assertNotNull(LocalOnlyRequestFilter.rejectionReason(request(null)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://evil.com", "null", "file://", "http://localhost.evil.com"})
    void foreignOriginIsBlocked(String origin) {
        MockHttpServletRequest req = request("127.0.0.1:8766");
        req.addHeader("Origin", origin);
        assertNotNull(LocalOnlyRequestFilter.rejectionReason(req));
    }

    @Test
    void crossSiteFetchIsBlocked() {
        MockHttpServletRequest req = request("127.0.0.1:8766");
        req.addHeader("Sec-Fetch-Site", "cross-site");
        assertNotNull(LocalOnlyRequestFilter.rejectionReason(req));
    }

    @Test
    void filterAnswers403AndStopsTheChain() throws Exception {
        MockHttpServletRequest req = request("127.0.0.1:8766");
        req.addHeader("Origin", "https://evil.com");
        MockHttpServletResponse res = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        new LocalOnlyRequestFilter().doFilter(req, res, chain);

        assertEquals(403, res.getStatus());
        assertNull(chain.getRequest());
    }
}
