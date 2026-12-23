namespace sap.modernization;

using { cuid, managed } from '@sap/cds/common';

type TransformationStatus : String(20) enum {
  PENDING;
  VALIDATED;
  TRANSFORMED;
  FAILED;
  REPLAYED;
}

entity TransformationBatches : cuid, managed {
  batchCode     : String(40)  @mandatory;
  sourceSystem  : String(30)  @mandatory; // e.g., SAP_ECC_60, ORACLE_EBS
  targetDomain  : String(30)  @mandatory; // MATERIAL, VENDOR, BOM
  status        : TransformationStatus default 'PENDING';
  totalRecords  : Integer default 0;
  failedRecords : Integer default 0;
  records       : Composition of many LegacyRecords on records.batch = $self;
}

entity LegacyRecords : cuid, managed {
  batch            : Association to TransformationBatches;
  legacyMaterialId : String(40) @mandatory;
  rawDescription   : String(255) @mandatory;
  legacyUnit       : String(10) @mandatory; // e.g., ST, PC, KG, LTR
  plantCode        : String(10) @assert.format: '^[A-Z0-9]{4}$';
  taxCode          : String(16);
  status           : TransformationStatus default 'PENDING';
  errorMessage     : String(500);
  proposedUnit     : String(10);
  aiConfidence     : Decimal(3, 2);
  aiReason         : String(255);
  processedBy      : String(30);
  canonical        : Association to CanonicalMaterials;
}

entity CanonicalMaterials : cuid, managed {
  materialNumber   : String(40) @mandatory @Core.Immutable;
  normalizedDesc   : String(255) @mandatory;
  isoBaseUnit      : String(3)  @mandatory; // ISO UoM: EA, KGM, LTR
  plantCode        : String(10) @mandatory;
  hanaPartitionKey : String(16) @mandatory;
  checksumSha256   : String(64);
}

entity DeadLetterEvents : cuid, managed {
  eventId       : String(64) @mandatory;
  topic         : String(80) @mandatory;
  legacyRecord  : Association to LegacyRecords;
  payloadJson   : LargeString @mandatory;
  failureReason : String(500) @mandatory;
  retryCount    : Integer default 0;
  resolved      : Boolean default false;
}
