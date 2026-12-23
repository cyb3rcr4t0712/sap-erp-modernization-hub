const cds = require('@sap/cds');
const crypto = require('crypto');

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

const JAVA_WORKER_URL = process.env.JAVA_WORKER_URL || 'http://localhost:8081';

function proposeAiUnit(rawDescription) {
  const text = String(rawDescription || '').toLowerCase();
  const liquidHits = ['coolant', 'oil', 'lubricant', 'solvent', 'drum', 'liquid', 'fuel', 'acid', 'resin']
    .filter((k) => text.includes(k)).length;
  if (liquidHits > 0) {
    return {
      proposedUnit: 'LTR',
      aiConfidence: Number(Math.min(0.96, 0.84 + liquidHits * 0.04).toFixed(2)),
      aiReason: 'Semantic match on liquid/container terms in description -> ISO LTR'
    };
  }
  const weightHits = ['powder', 'granule', 'steel', 'copper', 'cement', 'sheet', 'ingot']
    .filter((k) => text.includes(k)).length;
  if (weightHits > 0) {
    return {
      proposedUnit: 'KGM',
      aiConfidence: Number(Math.min(0.94, 0.82 + weightHits * 0.04).toFixed(2)),
      aiReason: 'Semantic match on bulk/weight material terms in description -> ISO KGM'
    };
  }
  const discreteHits = ['valve', 'bolt', 'bearing', 'pump', 'sensor', 'assembly', 'motor', 'gasket', 'screw']
    .filter((k) => text.includes(k)).length;
  if (discreteHits > 0) {
    return {
      proposedUnit: 'EA',
      aiConfidence: Number(Math.min(0.95, 0.85 + discreteHits * 0.04).toFixed(2)),
      aiReason: 'Semantic match on discrete assembly/component terms -> ISO EA'
    };
  }
  return {
    proposedUnit: 'EA',
    aiConfidence: 0.55,
    aiReason: 'Default discrete fallback (low confidence; manual review advised)'
  };
}

async function transformViaJavaOrFallback(record) {
  if (process.env.DISABLE_JAVA_BRIDGE !== 'true') {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(`${JAVA_WORKER_URL}/api/v1/transform`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: crypto.randomUUID(),
          batchCode: record.batch_ID || 'DEFAULT',
          legacyMaterialId: record.legacyMaterialId,
          rawDescription: record.rawDescription,
          legacyUnit: record.legacyUnit,
          plantCode: record.plantCode
        }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        return { ...data, processedBy: 'JAVA_SPRING_BOOT' };
      }
    } catch {
      // Fall back cleanly to local CAP transformer when Java worker is not running
    }
  }

  const unitKey = String(record.legacyUnit || '').trim().toUpperCase();
  const isoUnit = UNIT_MAP[unitKey];
  const normalizedDesc = String(record.rawDescription || '').trim().replace(/\s+/g, ' ');
  if (!isoUnit) {
    const proposal = proposeAiUnit(normalizedDesc);
    return {
      status: 'FAILED',
      errorReason: `Unsupported legacyUnit '${unitKey}'`,
      proposedUnit: proposal.proposedUnit,
      aiConfidence: proposal.aiConfidence,
      aiReason: proposal.aiReason,
      processedBy: 'CAP_FALLBACK'
    };
  }
  return {
    status: 'TRANSFORMED',
    isoBaseUnit: isoUnit,
    hanaPartitionKey: `P-${record.plantCode || 'GLOB'}`,
    rawDescription: normalizedDesc,
    processedBy: 'CAP_FALLBACK'
  };
}

module.exports = cds.service.impl(async function () {
  const { TransformationBatches, LegacyRecords, CanonicalMaterials, DeadLetterEvents } = this.entities;

  this.before('CREATE', LegacyRecords, (req) => {
    const { legacyUnit, plantCode } = req.data;
    if (plantCode && !/^[A-Z0-9]{4}$/.test(plantCode)) {
      req.reject(400, `Invalid plantCode '${plantCode}': expected 4 uppercase alphanumeric characters`);
    }
    if (legacyUnit) {
      req.data.legacyUnit = String(legacyUnit).trim().toUpperCase();
    }
  });

  this.on('validateAndTransform', LegacyRecords, async (req) => {
    const [record] = await SELECT.from(LegacyRecords).where({ ID: req.params[0].ID || req.params[0] });
    if (!record) return req.reject(404, 'LegacyRecord not found');

    const result = await transformViaJavaOrFallback(record);

    if (result.status !== 'TRANSFORMED') {
      await UPDATE(LegacyRecords)
        .set({
          status: 'FAILED',
          errorMessage: result.errorReason,
          proposedUnit: result.proposedUnit || null,
          aiConfidence: result.aiConfidence ?? null,
          aiReason: result.aiReason || null,
          processedBy: result.processedBy
        })
        .where({ ID: record.ID });

      await INSERT.into(DeadLetterEvents).entries({
        eventId: crypto.randomUUID(),
        topic: 'erp.transformation.dlq',
        legacyRecord_ID: record.ID,
        payloadJson: JSON.stringify(record),
        failureReason: result.errorReason,
        retryCount: 0,
        resolved: false
      });
      return SELECT.one.from(LegacyRecords).where({ ID: record.ID });
    }

    const materialNumber = `CAN-${record.plantCode || 'GLOB'}-${record.legacyMaterialId}`;
    const normalizedDesc = result.rawDescription || String(record.rawDescription || '').trim().replace(/\s+/g, ' ');
    const checksumSha256 = crypto
      .createHash('sha256')
      .update(`${materialNumber}|${result.isoBaseUnit}|${normalizedDesc}`)
      .digest('hex');

    const canonicalId = cds.utils.uuid();
    await INSERT.into(CanonicalMaterials).entries({
      ID: canonicalId,
      materialNumber,
      normalizedDesc,
      isoBaseUnit: result.isoBaseUnit,
      plantCode: record.plantCode || 'GLOB',
      hanaPartitionKey: result.hanaPartitionKey || `P-${record.plantCode || 'GLOB'}`,
      checksumSha256
    });

    await UPDATE(LegacyRecords)
      .set({
        status: 'TRANSFORMED',
        errorMessage: null,
        proposedUnit: null,
        aiConfidence: null,
        aiReason: null,
        processedBy: result.processedBy,
        canonical_ID: canonicalId
      })
      .where({ ID: record.ID });

    return SELECT.one.from(LegacyRecords).where({ ID: record.ID });
  });

  this.on('approveAiFix', LegacyRecords, async (req) => {
    const id = req.params[0].ID || req.params[0];
    const record = await SELECT.one.from(LegacyRecords).where({ ID: id });
    if (!record) return req.reject(404, 'LegacyRecord not found');
    if (!record.proposedUnit || !UNIT_MAP[String(record.proposedUnit).toUpperCase()]) {
      return req.reject(400, 'No valid AI proposedUnit available for this record');
    }

    const fixedUnit = String(record.proposedUnit).toUpperCase();
    const result = await transformViaJavaOrFallback({ ...record, legacyUnit: fixedUnit });
    const materialNumber = `CAN-${record.plantCode || 'GLOB'}-${record.legacyMaterialId}`;
    const normalizedDesc = result.rawDescription || String(record.rawDescription || '').trim().replace(/\s+/g, ' ');
    const checksumSha256 = crypto
      .createHash('sha256')
      .update(`${materialNumber}|${result.isoBaseUnit}|${normalizedDesc}`)
      .digest('hex');

    const canonicalId = cds.utils.uuid();
    await INSERT.into(CanonicalMaterials).entries({
      ID: canonicalId,
      materialNumber,
      normalizedDesc,
      isoBaseUnit: result.isoBaseUnit,
      plantCode: record.plantCode || 'GLOB',
      hanaPartitionKey: result.hanaPartitionKey || `P-${record.plantCode || 'GLOB'}`,
      checksumSha256
    });

    await UPDATE(LegacyRecords)
      .set({
        legacyUnit: fixedUnit,
        status: 'REPLAYED',
        errorMessage: null,
        processedBy: result.processedBy,
        canonical_ID: canonicalId
      })
      .where({ ID: record.ID });

    await UPDATE(DeadLetterEvents)
      .set({ resolved: true, retryCount: 1 })
      .where({ legacyRecord_ID: record.ID, resolved: false });

    return SELECT.one.from(LegacyRecords).where({ ID: record.ID });
  });

  this.on('submitBatch', TransformationBatches, async (req) => {
    const batchId = req.params[0].ID || req.params[0];
    const records = await SELECT.from(LegacyRecords).where({ batch_ID: batchId });
    const failedCount = records.filter((r) => r.status === 'FAILED').length;
    const nextStatus = failedCount > 0 ? 'FAILED' : 'TRANSFORMED';
    await UPDATE(TransformationBatches)
      .set({ status: nextStatus, totalRecords: records.length, failedRecords: failedCount })
      .where({ ID: batchId });
    return SELECT.one.from(TransformationBatches).where({ ID: batchId });
  });

  this.on('replayDeadLetter', DeadLetterEvents, async (req) => {
    const dlqId = req.params[0].ID || req.params[0];
    const dlq = await SELECT.one.from(DeadLetterEvents).where({ ID: dlqId });
    if (!dlq) return req.reject(404, 'DeadLetterEvent not found');

    const overrideUnit = req.data?.overrideUnit ? String(req.data.overrideUnit).trim().toUpperCase() : null;
    if (overrideUnit && UNIT_MAP[overrideUnit] && dlq.legacyRecord_ID) {
      await UPDATE(LegacyRecords).set({ legacyUnit: overrideUnit, status: 'REPLAYED', errorMessage: null }).where({ ID: dlq.legacyRecord_ID });
      await UPDATE(DeadLetterEvents).set({ resolved: true, retryCount: (dlq.retryCount || 0) + 1 }).where({ ID: dlqId });
    } else {
      await UPDATE(DeadLetterEvents).set({ retryCount: (dlq.retryCount || 0) + 1 }).where({ ID: dlqId });
    }
    return SELECT.one.from(DeadLetterEvents).where({ ID: dlqId });
  });
});
