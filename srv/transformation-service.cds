using { sap.modernization as db } from '../db/schema';

service TransformationService @(path: '/odata/v4/transformation') {

  entity TransformationBatches as projection on db.TransformationBatches actions {
    action submitBatch() returns TransformationBatches;
  };

  entity LegacyRecords as projection on db.LegacyRecords actions {
    action validateAndTransform() returns LegacyRecords;
    action approveAiFix() returns LegacyRecords;
  };

  @readonly
  entity CanonicalMaterials as projection on db.CanonicalMaterials;

  entity DeadLetterEvents as projection on db.DeadLetterEvents actions {
    action replayDeadLetter(overrideUnit : String(10)) returns DeadLetterEvents;
  };
}

// SAP Fiori Elements List Report & Object Page Annotations
annotate TransformationService.LegacyRecords with @(
  UI.HeaderInfo: {
    TypeName: 'Legacy Material Record',
    TypeNamePlural: 'Legacy Material Records',
    Title: { Value: legacyMaterialId },
    Description: { Value: rawDescription }
  },
  UI.SelectionFields: [ status, plantCode, legacyUnit ],
  UI.LineItem: [
    { $Type: 'UI.DataFieldForAction', Action: 'TransformationService.validateAndTransform', Label: 'Validate & Transform' },
    { $Type: 'UI.DataFieldForAction', Action: 'TransformationService.approveAiFix', Label: 'Approve & Replay AI Fix' },
    { Value: legacyMaterialId, Label: 'Legacy Material ID' },
    { Value: rawDescription,   Label: 'Raw Description' },
    { Value: legacyUnit,       Label: 'Legacy UoM' },
    { Value: plantCode,        Label: 'Plant' },
    { Value: status,           Label: 'Status' },
    { Value: proposedUnit,     Label: 'AI Proposed UoM' },
    { Value: aiConfidence,     Label: 'AI Confidence' },
    { Value: processedBy,      Label: 'Engine' },
    { Value: errorMessage,     Label: 'Validation Error' }
  ],
  UI.Facets: [
    {
      $Type: 'UI.ReferenceFacet',
      Label: 'Transformation Details',
      Target: '@UI.FieldGroup#Main'
    }
  ],
  UI.FieldGroup #Main: {
    Data: [
      { Value: legacyMaterialId },
      { Value: rawDescription },
      { Value: legacyUnit },
      { Value: plantCode },
      { Value: taxCode },
      { Value: status },
      { Value: proposedUnit },
      { Value: aiConfidence },
      { Value: aiReason },
      { Value: processedBy },
      { Value: errorMessage }
    ]
  }
);
