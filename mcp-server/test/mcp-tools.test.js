const test = require('node:test');
const assert = require('node:assert/strict');
const { validateLegacyPayload, inspectCdsMapping } = require('../src/tools');

test('validateLegacyPayload accepts valid ECC record and previews HANA partition', () => {
  const result = validateLegacyPayload({
    legacyMaterialId: 'MAT-77',
    legacyUnit: 'ST',
    plantCode: 'BLR1',
    rawDescription: '  Control   Valve '
  });
  assert.equal(result.valid, true);
  assert.equal(result.canonicalPreview.isoBaseUnit, 'EA');
  assert.equal(result.canonicalPreview.hanaPartitionKey, 'P-BLR1');
  assert.equal(result.canonicalPreview.normalizedDesc, 'Control Valve');
});

test('validateLegacyPayload rejects invalid plantCode and unsupported unit', () => {
  const result = validateLegacyPayload({
    legacyMaterialId: 'MAT-78',
    legacyUnit: 'ZZZ',
    plantCode: 'BAD'
  });
  assert.equal(result.valid, false);
  assert.equal(result.errors.length, 2);
});

test('inspectCdsMapping parses SAP CAP CDS entities and HANA annotations', () => {
  const info = inspectCdsMapping();
  assert.ok(info.entities.includes('TransformationBatches'));
  assert.ok(info.entities.includes('LegacyRecords'));
  assert.ok(info.entities.includes('CanonicalMaterials'));
  assert.ok(info.entities.includes('DeadLetterEvents'));
  assert.equal(info.hanaReadyAnnotations, true);
});
