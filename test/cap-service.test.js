const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const cds = require('@sap/cds');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const { GET, POST } = cds.test(PROJECT_ROOT);

test('SAP CAP OData V4 service compiles, seeds data, transforms valid records, and routes invalid units to DLQ', async () => {

  // 1. Verify seeded OData V4 records and Fiori Elements $metadata annotations
  const listRes = await GET('/odata/v4/transformation/LegacyRecords');
  assert.equal(listRes.status, 200);
  assert.equal(listRes.data.value.length, 2);

  const metadataRes = await GET('/odata/v4/transformation/$metadata');
  assert.equal(metadataRes.status, 200);
  assert.match(metadataRes.data, /UI\.LineItem/);
  assert.match(metadataRes.data, /UI\.SelectionFields/);

  // 2. Create a valid legacy record and invoke validateAndTransform
  const createRes = await POST('/odata/v4/transformation/LegacyRecords', {
    batch_ID: '11111111-1111-1111-1111-111111111111',
    legacyMaterialId: 'MAT-ECC-003',
    rawDescription: '  Stainless   Bearing  ',
    legacyUnit: 'pc',
    plantCode: 'BLR2',
    taxCode: 'GST18'
  });
  assert.equal(createRes.status, 201);
  const newId = createRes.data.ID;

  const transformRes = await POST(`/odata/v4/transformation/LegacyRecords(${newId})/TransformationService.validateAndTransform`, {});
  assert.equal(transformRes.status, 200);
  assert.equal(transformRes.data.status, 'TRANSFORMED');
  assert.ok(transformRes.data.canonical_ID);

  // 3. Verify CanonicalMaterial was persisted with ISO unit EA and HANA partition key
  const canonicalRes = await GET(`/odata/v4/transformation/CanonicalMaterials(${transformRes.data.canonical_ID})`);
  assert.equal(canonicalRes.status, 200);
  assert.equal(canonicalRes.data.isoBaseUnit, 'EA');
  assert.equal(canonicalRes.data.normalizedDesc, 'Stainless Bearing');
  assert.equal(canonicalRes.data.hanaPartitionKey, 'P-BLR2');

  // 4. Create an invalid unit record -> verify DLQ entry + replayDeadLetter recovery
  const badRes = await POST('/odata/v4/transformation/LegacyRecords', {
    batch_ID: '11111111-1111-1111-1111-111111111111',
    legacyMaterialId: 'MAT-ECC-004',
    rawDescription: 'Unknown Solvent',
    legacyUnit: 'ZZZ',
    plantCode: 'BLR2'
  });
  assert.equal(badRes.status, 201);

  const failRes = await POST(`/odata/v4/transformation/LegacyRecords(${badRes.data.ID})/TransformationService.validateAndTransform`, {});
  assert.equal(failRes.status, 200);
  assert.equal(failRes.data.status, 'FAILED');
  assert.equal(failRes.data.proposedUnit, 'LTR');
  assert.ok(failRes.data.aiConfidence >= 0.85);

  const dlqList = await GET('/odata/v4/transformation/DeadLetterEvents');
  assert.equal(dlqList.status, 200);
  const dlqItem = dlqList.data.value.find((e) => e.legacyRecord_ID === badRes.data.ID);
  assert.ok(dlqItem);

  const approveRes = await POST(`/odata/v4/transformation/LegacyRecords(${badRes.data.ID})/TransformationService.approveAiFix`, {});
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.status, 'REPLAYED');
  assert.equal(approveRes.data.legacyUnit, 'LTR');
  assert.ok(approveRes.data.canonical_ID);

  // 5. Verify SAPUI5 Fiori Elements manifest.json & live index.html bootstrap
  const manifest = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'app/material-monitor/webapp/manifest.json'), 'utf8'));
  assert.equal(manifest['sap.app'].dataSources.mainService.uri, '/odata/v4/transformation/');
  assert.equal(manifest['sap.ui5'].routing.targets.LegacyRecordsList.name, 'sap.fe.templates.ListReport');

  const uiRes = await GET('/material-monitor/webapp/index.html');
  assert.equal(uiRes.status, 200);
  assert.match(uiRes.data, /sap-ui-core\.js/);
  assert.match(uiRes.data, /sap\.modernization\.materialmonitor/);
});
