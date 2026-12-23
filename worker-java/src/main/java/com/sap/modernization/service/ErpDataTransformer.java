package com.sap.modernization.service;

import com.sap.modernization.model.TransformationEvent;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

/**
 * Deterministic ERP legacy-to-canonical transformer with idempotent event deduplication
 * and AI-assisted unit-healing proposals for failed records.
 */
@Service
public class ErpDataTransformer {

    private static final Pattern PLANT_PATTERN = Pattern.compile("^[A-Z0-9]{4}$");
    private static final Map<String, String> UNIT_MAP = Map.of(
        "ST", "EA",
        "PC", "EA",
        "PCS", "EA",
        "EA", "EA",
        "KG", "KGM",
        "KGM", "KGM",
        "L", "LTR",
        "LTR", "LTR"
    );

    private final Set<String> processedEventIds = ConcurrentHashMap.newKeySet();
    private final AiUnitHealingService aiUnitHealingService;

    public ErpDataTransformer(AiUnitHealingService aiUnitHealingService) {
        this.aiUnitHealingService = aiUnitHealingService;
    }

    public boolean isDuplicate(String eventId) {
        return eventId != null && !processedEventIds.add(eventId);
    }

    public TransformationEvent transform(TransformationEvent input) {
        String normalizedDesc = input.getRawDescription() == null
            ? ""
            : input.getRawDescription().trim().replaceAll("\\s+", " ");

        TransformationEvent out = new TransformationEvent(
            input.getEventId(),
            input.getBatchCode(),
            input.getLegacyMaterialId(),
            normalizedDesc,
            input.getLegacyUnit(),
            input.getPlantCode()
        );

        String plant = input.getPlantCode() == null ? "" : input.getPlantCode().trim().toUpperCase();
        if (!PLANT_PATTERN.matcher(plant).matches()) {
            out.setStatus("FAILED");
            out.setErrorReason("Invalid plantCode: expected 4 uppercase alphanumeric characters");
            return out;
        }

        String unitKey = input.getLegacyUnit() == null ? "" : input.getLegacyUnit().trim().toUpperCase();
        String isoUnit = UNIT_MAP.get(unitKey);
        if (isoUnit == null) {
            out.setStatus("FAILED");
            out.setErrorReason("Unsupported legacyUnit: " + unitKey);
            AiUnitHealingService.HealingProposal proposal = aiUnitHealingService.proposeUnit(normalizedDesc);
            out.setProposedUnit(proposal.proposedUnit());
            out.setAiConfidence(proposal.confidence());
            out.setAiReason(proposal.reason());
            return out;
        }

        out.setPlantCode(plant);
        out.setIsoBaseUnit(isoUnit);
        out.setHanaPartitionKey("P-" + plant);
        out.setStatus("TRANSFORMED");
        return out;
    }
}
