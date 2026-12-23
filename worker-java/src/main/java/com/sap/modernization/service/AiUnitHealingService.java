package com.sap.modernization.service;

import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Service;

/**
 * Semantic unit-of-measure healing engine for failed legacy ERP material records.
 */
@Service
public class AiUnitHealingService {

    public record HealingProposal(String proposedUnit, double confidence, String reason) {}

    private static final List<String> LIQUID_KEYWORDS = List.of(
        "coolant", "oil", "lubricant", "solvent", "drum", "liquid", "fuel", "acid", "resin"
    );
    private static final List<String> WEIGHT_KEYWORDS = List.of(
        "powder", "granule", "steel", "copper", "granules", "resin", "cement", "sheet", "ingot"
    );
    private static final List<String> DISCRETE_KEYWORDS = List.of(
        "valve", "bolt", "bearing", "pump", "sensor", "assembly", "motor", "gasket", "screw"
    );

    public HealingProposal proposeUnit(String rawDescription) {
        String text = rawDescription == null ? "" : rawDescription.toLowerCase(Locale.ROOT);

        long liquidHits = LIQUID_KEYWORDS.stream().filter(text::contains).count();
        if (liquidHits > 0) {
            return new HealingProposal(
                "LTR",
                Math.min(0.96, 0.84 + liquidHits * 0.04),
                "Semantic match on liquid/container terms in description -> ISO LTR"
            );
        }

        long weightHits = WEIGHT_KEYWORDS.stream().filter(text::contains).count();
        if (weightHits > 0) {
            return new HealingProposal(
                "KGM",
                Math.min(0.94, 0.82 + weightHits * 0.04),
                "Semantic match on bulk/weight material terms in description -> ISO KGM"
            );
        }

        long discreteHits = DISCRETE_KEYWORDS.stream().filter(text::contains).count();
        if (discreteHits > 0) {
            return new HealingProposal(
                "EA",
                Math.min(0.95, 0.85 + discreteHits * 0.04),
                "Semantic match on discrete assembly/component terms -> ISO EA"
            );
        }

        return new HealingProposal("EA", 0.55, "Default discrete fallback (low confidence; manual review advised)");
    }
}
