package com.sap.modernization.model;

public class TransformationEvent {
    private String eventId;
    private String batchCode;
    private String legacyMaterialId;
    private String rawDescription;
    private String legacyUnit;
    private String plantCode;
    private String isoBaseUnit;
    private String hanaPartitionKey;
    private String status;
    private String errorReason;
    private String proposedUnit;
    private Double aiConfidence;
    private String aiReason;

    public TransformationEvent() {}

    public TransformationEvent(
            String eventId,
            String batchCode,
            String legacyMaterialId,
            String rawDescription,
            String legacyUnit,
            String plantCode) {
        this.eventId = eventId;
        this.batchCode = batchCode;
        this.legacyMaterialId = legacyMaterialId;
        this.rawDescription = rawDescription;
        this.legacyUnit = legacyUnit;
        this.plantCode = plantCode;
        this.status = "PENDING";
    }

    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }
    public String getBatchCode() { return batchCode; }
    public void setBatchCode(String batchCode) { this.batchCode = batchCode; }
    public String getLegacyMaterialId() { return legacyMaterialId; }
    public void setLegacyMaterialId(String legacyMaterialId) { this.legacyMaterialId = legacyMaterialId; }
    public String getRawDescription() { return rawDescription; }
    public void setRawDescription(String rawDescription) { this.rawDescription = rawDescription; }
    public String getLegacyUnit() { return legacyUnit; }
    public void setLegacyUnit(String legacyUnit) { this.legacyUnit = legacyUnit; }
    public String getPlantCode() { return plantCode; }
    public void setPlantCode(String plantCode) { this.plantCode = plantCode; }
    public String getIsoBaseUnit() { return isoBaseUnit; }
    public void setIsoBaseUnit(String isoBaseUnit) { this.isoBaseUnit = isoBaseUnit; }
    public String getHanaPartitionKey() { return hanaPartitionKey; }
    public void setHanaPartitionKey(String hanaPartitionKey) { this.hanaPartitionKey = hanaPartitionKey; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getErrorReason() { return errorReason; }
    public void setErrorReason(String errorReason) { this.errorReason = errorReason; }
    public String getProposedUnit() { return proposedUnit; }
    public void setProposedUnit(String proposedUnit) { this.proposedUnit = proposedUnit; }
    public Double getAiConfidence() { return aiConfidence; }
    public void setAiConfidence(Double aiConfidence) { this.aiConfidence = aiConfidence; }
    public String getAiReason() { return aiReason; }
    public void setAiReason(String aiReason) { this.aiReason = aiReason; }
}
