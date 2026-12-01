package stirling.software.SPDF.model.api.security;

import io.swagger.v3.oas.annotations.media.Schema;

import lombok.Data;
import lombok.EqualsAndHashCode;

import stirling.software.common.model.api.PDFFile;

/** MUC: Mask Data. Finds and masks confidential client data (NIK, NPWP, names, ...). */
@Data
@EqualsAndHashCode(callSuper = true)
public class MaskPdfRequest extends PDFFile {

    @Schema(
            description =
                    "Comma-separated data types to find: nik, npwp, nitku, fakturPajak, nopPbb,"
                            + " ntpn, kodeBilling, nib, rekening, email, phone, company, person",
            defaultValue = "nik,npwp,nitku,fakturPajak,nopPbb,ntpn,kodeBilling,nib,rekening,email,phone,company,person")
    private String dataTypes;

    @Schema(description = "Client or company names to mask, one per line. Not stored.")
    private String clientNames;

    @Schema(description = "Other exact text to mask, one per line")
    private String customTerms;

    @Schema(description = "Found values to leave unmasked (unticked in the review), one per line")
    private String excludeValues;

    @Schema(
            description = "box (black box), label ([NPWP-1]) or partial (3175 •••• •••• 0001)",
            defaultValue = "box")
    private String maskStyle;

    @Schema(description = "Turn every page into an image after masking", defaultValue = "false")
    private Boolean convertPDFToImage;
}
