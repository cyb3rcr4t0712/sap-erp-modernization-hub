package com.sap.modernization;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sap.modernization.model.TransformationEvent;
import com.sap.modernization.service.AiUnitHealingService;
import com.sap.modernization.service.ErpDataTransformer;
import org.junit.jupiter.api.Test;

class ErpDataTransformerTest {

    private final ErpDataTransformer transformer = new ErpDataTransformer(new AiUnitHealingService());

    @Test
    void transformsValidLegacyMaterialToCanonicalIsoAndHanaPartition() {
        TransformationEvent input = new TransformationEvent(
            "evt-1", "BATCH-01", "MAT-001", "  Hydraulic   Pump  ", "ST", "BLR1"
        );
        TransformationEvent result = transformer.transform(input);
        assertEquals("TRANSFORMED", result.getStatus());
        assertEquals("EA", result.getIsoBaseUnit());
        assertEquals("P-BLR1", result.getHanaPartitionKey());
        assertEquals("Hydraulic Pump", result.getRawDescription());
    }

    @Test
    void routesUnsupportedUnitToFailedWithAiHealingProposal() {
        TransformationEvent badUnit = new TransformationEvent(
            "evt-2", "BATCH-01", "MAT-002", "Legacy Coolant Drum", "XYZ", "BLR1"
        );
        TransformationEvent result = transformer.transform(badUnit);
        assertEquals("FAILED", result.getStatus());
        assertEquals("LTR", result.getProposedUnit());
        assertTrue(result.getAiConfidence() >= 0.85);

        TransformationEvent badPlant = new TransformationEvent("evt-3", "BATCH-01", "MAT-003", "Coolant", "KG", "INVALID");
        assertEquals("FAILED", transformer.transform(badPlant).getStatus());
    }

    @Test
    void detectsDuplicateEventIdsForIdempotency() {
        assertFalse(transformer.isDuplicate("evt-unique"));
        assertTrue(transformer.isDuplicate("evt-unique"));
    }
}
