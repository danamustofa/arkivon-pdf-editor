package stirling.software.SPDF.license;

import java.io.IOException;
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

import lombok.RequiredArgsConstructor;

/**
 * Arkivon: read-only mode. Every tool is a POST under /api/v1, so without an active licence those
 * requests are refused; reading PDFs happens in the app page and needs none of them.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
@RequiredArgsConstructor
public class LicenseFilter implements Filter {

    private static final Set<String> READ_METHODS = Set.of("GET", "HEAD", "OPTIONS");

    private final ArkivonLicense license;

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        if (request instanceof HttpServletRequest http
                && response instanceof HttpServletResponse httpResponse
                && blocks(http.getMethod(), http.getRequestURI())
                && !license.toolsAllowed()) {
            // setStatus, not sendError: an error dispatch would parse the upload via /error
            httpResponse.setStatus(HttpServletResponse.SC_FORBIDDEN);
            httpResponse.setContentType("application/json");
            httpResponse
                    .getWriter()
                    .write(
                            "{\"error\":\"license_required\",\"message\":\"An active licence is needed for this tool.\"}");
            return;
        }
        chain.doFilter(request, response);
    }

    static boolean blocks(String method, String uri) {
        return uri != null
                && uri.startsWith("/api/v1/")
                && !uri.startsWith("/api/v1/arkivon/")
                && !READ_METHODS.contains(method);
    }
}
