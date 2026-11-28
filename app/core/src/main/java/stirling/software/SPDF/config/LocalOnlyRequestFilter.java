package stirling.software.SPDF.config;

import java.io.IOException;
import java.net.URI;
import java.util.Locale;
import java.util.Set;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import lombok.extern.slf4j.Slf4j;

/**
 * MUC: the app has no login and listens on 127.0.0.1, so any web page open in the user's browser
 * could otherwise send requests to it. This filter only lets through requests that address the app
 * by a loopback name (blocks DNS rebinding) and that come from the app's own pages (blocks
 * cross-site requests).
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@Slf4j
public class LocalOnlyRequestFilter implements Filter {

    private static final Set<String> LOOPBACK_HOSTS = Set.of("localhost", "127.0.0.1", "[::1]");

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        if (request instanceof HttpServletRequest http
                && response instanceof HttpServletResponse httpResponse) {
            String reason = rejectionReason(http);
            if (reason != null) {
                log.warn("Blocked request to {}: {}", http.getRequestURI(), reason);
                // setStatus, not sendError: an error dispatch would run the request (and parse
                // its body) through the /error handler
                httpResponse.setStatus(HttpServletResponse.SC_FORBIDDEN);
                httpResponse.setContentType("text/plain;charset=UTF-8");
                httpResponse.getWriter().write("Forbidden");
                return;
            }
        }
        chain.doFilter(request, response);
    }

    /** Returns why the request must be rejected, or null when it is allowed. */
    static String rejectionReason(HttpServletRequest request) {
        if (!isLoopbackAuthority(request.getHeader("Host"))) {
            return "Host is not a loopback name";
        }
        String origin = request.getHeader("Origin");
        if (origin != null && !isLoopbackOrigin(origin)) {
            return "Origin is another site";
        }
        if ("cross-site".equalsIgnoreCase(request.getHeader("Sec-Fetch-Site"))) {
            return "cross-site request";
        }
        return null;
    }

    /** "host", "host:port", "[::1]:port". */
    static boolean isLoopbackAuthority(String authority) {
        if (authority == null || authority.isBlank()) {
            return false;
        }
        String host = authority.trim().toLowerCase(Locale.ROOT);
        if (host.startsWith("[")) {
            int end = host.indexOf(']');
            if (end < 0) {
                return false;
            }
            String rest = host.substring(end + 1);
            if (!rest.isEmpty() && !rest.matches(":\\d{1,5}")) {
                return false;
            }
            host = host.substring(0, end + 1);
        } else {
            int colon = host.indexOf(':');
            if (colon >= 0) {
                if (!host.substring(colon).matches(":\\d{1,5}")) {
                    return false;
                }
                host = host.substring(0, colon);
            }
        }
        return LOOPBACK_HOSTS.contains(host);
    }

    static boolean isLoopbackOrigin(String origin) {
        try {
            URI uri = URI.create(origin.trim());
            String scheme = uri.getScheme();
            if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) {
                return false;
            }
            return uri.getRawAuthority() != null && isLoopbackAuthority(uri.getRawAuthority());
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
