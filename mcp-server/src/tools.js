const fs = require('node:fs');
const path = require('node:path');

const UNIT_MAP = {
  ST: 'EA',
  PC: 'EA',
  PCS: 'EA',
  EA: 'EA',
  KG: 'KGM',
  KGM: 'KGM',
  L: 'LTR',
  LTR: 'LTR'
};

function validateLegacyPayload({ legacyMaterialId, legacyUnit, plantCode, rawDescription }) {
  const errors = [];
  if (!legacyMaterialId || typeof legacyMaterialId !== 'string') {
    errors.push('legacyMaterialId is required');
  }
  const plant = String(plantCode || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(plant)) {
    errors.push(`Invalid plantCode '${plantCode}': expected 4 uppercase alphanumeric characters`);
  }
  const unitKey = String(legacyUnit || '').trim().toUpperCase();
  const isoBaseUnit = UNIT_MAP[unitKey] || null;
  if (!isoBaseUnit) {
    errors.push(`Unsupported legacyUnit '${unitKey}' (allowed: ${Object.keys(UNIT_MAP).join(', ')})`);
  }
  return {
    valid: errors.length === 0,
    errors,
    canonicalPreview: errors.length === 0 ? {
      materialNumber: `CAN-${plant}-${legacyMaterialId}`,
      isoBaseUnit,
      hanaPartitionKey: `P-${plant}`,
      normalizedDesc: String(rawDescription || '').trim().replace(/\s+/g, ' ')
    } : null
  };
}

function inspectCdsMapping(schemaPath) {
  const targetPath = schemaPath || path.resolve(__dirname, '../../db/schema.cds');
  const source = fs.readFileSync(targetPath, 'utf8');
  const entities = [...source.matchAll(/entity\s+(\w+)/g)].map((m) => m[1]);
  const mandatoryFields = [...source.matchAll(/(\w+)\s*:[^;\n]*@mandatory/g)].map((m) => m[1]);
  return {
    schemaPath: targetPath,
    entities,
    mandatoryFields,
    hanaReadyAnnotations: source.includes('@Core.Immutable')
  };
}

async function listFailedTransformations(capBaseUrl = 'http://localhost:4004') {
  const res = await fetch(`${capBaseUrl}/odata/v4/transformation/DeadLetterEvents?$filter=resolved eq false`);
  if (!res.ok) {
    throw new Error(`CAP OData query failed with HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.value || [];
}

async function replayDlqEvent(dlqId, overrideUnit, capBaseUrl = 'http://localhost:4004') {
  if (!dlqId) throw new Error('dlqId is required');
  const res = await fetch(
    `${capBaseUrl}/odata/v4/transformation/DeadLetterEvents(${dlqId})/TransformationService.replayDeadLetter`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ overrideUnit })
    }
  );
  if (!res.ok) {
    throw new Error(`CAP replayDeadLetter failed with HTTP ${res.status}`);
  }
  return res.json();
}

module.exports = {
  validateLegacyPayload,
  inspectCdsMapping,
  listFailedTransformations,
  replayDlqEvent
};
