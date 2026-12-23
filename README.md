# SAP ERP Modernization Hub (`CAP / CDS / Fiori Elements + Java Spring Kafka + MCP Server`)

Cloud-native enterprise data transformation hub modernizing legacy ERP Material records into canonical, HANA-ready entities with event-driven Kafka processing, a SAP Fiori Elements / UI5 monitor, AI-assisted unit auto-healing, and a Model Context Protocol (MCP) server.

## Live Demo

![Live SAP Fiori Elements + Java 17 Spring Boot + AI Auto-Healing Demo](docs/demo.gif)

*Live walkthrough: `MAT-ECC-003` (`Hydraulic Coolant Oil`, unit `XYZ`) → **Validate & Transform** (`FAILED`, AI proposes `LTR` with `0.92` confidence) → **Approve & Replay AI Fix** (`REPLAYED`, `LTR`) → **Object Page** (`JAVA_SPRING_BOOT`).*

## Architecture

```mermaid
flowchart LR
  UI["SAPUI5 / Fiori Elements<br/>(List Report & Object Page)"] -->|OData V4| CAP["SAP CAP Service<br/>(CDS + HANA-Ready Schema)"]
  CAP -->|Domain Events| KAFKA["Java 17 / Spring Boot 3.4<br/>Kafka Transformation Worker"]
  KAFKA -->|Success| CAN["CanonicalMaterials<br/>(ISO UoM + HANA Partition)"]
  KAFKA -->|Invalid / Error| DLQ["DeadLetterEvents (DLQ)"]
  MCP["MCP Server<br/>(4 Agent Tools)"] -->|Inspect & Replay| CAP
```

## Modules

1. **SAP CAP & CDS (`db/schema.cds`, `srv/transformation-service.cds`, `srv/transformation-service.js`):**
   - HANA-compatible CDS schema (`TransformationBatches`, `LegacyRecords`, `CanonicalMaterials`, `DeadLetterEvents`) with `@mandatory`, `@assert.format`, and `@Core.Immutable` constraints.
   - OData V4 service with draft-enabled batches, `validateAndTransform`, `submitBatch`, and `replayDeadLetter` actions.
2. **SAPUI5 / SAP Fiori Elements (`app/material-monitor/webapp/`):**
   - Fiori Elements `ListReport` + `ObjectPage` configured via `manifest.json` and CDS `@UI.LineItem`, `@UI.SelectionFields`, `@UI.HeaderInfo`, and `@UI.Facets`.
3. **Java 17 + Spring Boot 3.4 + Spring Kafka Worker (`worker-java/`):**
   - Event-driven `TransformationKafkaPipeline` consuming `erp.transformation.requested`, enforcing idempotency, normalizing units/plants, and routing to `erp.transformation.completed` or `erp.transformation.dlq`.
4. **MCP Server (`mcp-server/`):**
   - Stdio MCP server exposing `validate_legacy_payload`, `inspect_cds_mapping`, `list_failed_transformations`, and `replay_dlq_event`.

## Local Verification

```bash
# 1. CAP / CDS + Fiori Elements tests
npm install && npm test

# 2. Java 17 + Spring Boot + Embedded Kafka tests
cd worker-java && ./gradlew test

# 3. MCP Server tests
cd ../mcp-server && npm install && npm test
```
