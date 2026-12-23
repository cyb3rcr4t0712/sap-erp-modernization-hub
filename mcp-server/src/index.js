const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { z } = require('zod');
const {
  validateLegacyPayload,
  inspectCdsMapping,
  listFailedTransformations,
  replayDlqEvent
} = require('./tools');

const server = new McpServer({
  name: 'sap-erp-modernization-mcp',
  version: '1.0.0'
});

server.tool(
  'validate_legacy_payload',
  'Validate a legacy ERP material record against SAP CAP/CDS & ISO UoM rules before Kafka ingestion.',
  {
    legacyMaterialId: z.string(),
    legacyUnit: z.string(),
    plantCode: z.string(),
    rawDescription: z.string().optional()
  },
  async (args) => ({
    content: [{ type: 'text', text: JSON.stringify(validateLegacyPayload(args), null, 2) }]
  })
);

server.tool(
  'inspect_cds_mapping',
  'Inspect SAP CAP CDS entities, mandatory constraints, and HANA-ready annotations from db/schema.cds.',
  {},
  async () => ({
    content: [{ type: 'text', text: JSON.stringify(inspectCdsMapping(), null, 2) }]
  })
);

server.tool(
  'list_failed_transformations',
  'Query unresolved DeadLetterEvents from the SAP CAP OData V4 service.',
  { capBaseUrl: z.string().optional() },
  async ({ capBaseUrl }) => ({
    content: [{ type: 'text', text: JSON.stringify(await listFailedTransformations(capBaseUrl), null, 2) }]
  })
);

server.tool(
  'replay_dlq_event',
  'Safely replay an unresolved DeadLetterEvent in SAP CAP with an optional overrideUnit.',
  {
    dlqId: z.string(),
    overrideUnit: z.string(),
    capBaseUrl: z.string().optional()
  },
  async ({ dlqId, overrideUnit, capBaseUrl }) => ({
    content: [{ type: 'text', text: JSON.stringify(await replayDlqEvent(dlqId, overrideUnit, capBaseUrl), null, 2) }]
  })
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { server };
