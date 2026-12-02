package stirling.software.SPDF.license;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Hidden;

import lombok.RequiredArgsConstructor;

/**
 * Arkivon: the desktop window posts the token it got from the licence server; the app page reads
 * the status to show read-only mode. Only reachable from this computer (LocalOnlyRequestFilter).
 */
@RestController
@RequestMapping("/api/v1/arkivon/license")
@Hidden
@RequiredArgsConstructor
public class LicenseController {

    private final ArkivonLicense license;

    @GetMapping
    public ResponseEntity<Map<String, Object>> status() {
        return ResponseEntity.ok(body(license.status()));
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> setToken(@RequestBody Map<String, String> request) {
        ArkivonLicense.Status status = license.setToken(request.get("token"));
        return "invalid".equals(status.status())
                ? ResponseEntity.badRequest().body(body(status))
                : ResponseEntity.ok(body(status));
    }

    @DeleteMapping
    public ResponseEntity<Map<String, Object>> clear() {
        license.clear();
        return ResponseEntity.ok(body(license.status()));
    }

    private Map<String, Object> body(ArkivonLicense.Status s) {
        Map<String, Object> m = new java.util.LinkedHashMap<>();
        m.put("status", s.status());
        m.put("toolsAllowed", license.toolsAllowed());
        m.put("enforced", license.isEnforced());
        m.put("plan", s.plan());
        m.put("subEnd", s.subEnd());
        m.put("exp", s.exp());
        m.put("deviceId", s.deviceId());
        return m;
    }
}
