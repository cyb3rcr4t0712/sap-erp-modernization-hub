package com.sap.modernization.kafka;

import com.sap.modernization.model.TransformationEvent;
import com.sap.modernization.service.ErpDataTransformer;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

/**
 * Event-driven Kafka pipeline: consumes transformation requests, enforces idempotency,
 * and routes results to completed or dead-letter topics.
 */
@Component
public class TransformationKafkaPipeline {

    public static final String TOPIC_REQUESTED = "erp.transformation.requested";
    public static final String TOPIC_COMPLETED = "erp.transformation.completed";
    public static final String TOPIC_DLQ = "erp.transformation.dlq";

    private final ErpDataTransformer transformer;
    private final KafkaTemplate<String, TransformationEvent> kafkaTemplate;

    public TransformationKafkaPipeline(
            ErpDataTransformer transformer,
            KafkaTemplate<String, TransformationEvent> kafkaTemplate) {
        this.transformer = transformer;
        this.kafkaTemplate = kafkaTemplate;
    }

    @KafkaListener(topics = TOPIC_REQUESTED, groupId = "erp-transformation-workers")
    public void onTransformationRequested(TransformationEvent event) {
        if (transformer.isDuplicate(event.getEventId())) {
            return;
        }
        TransformationEvent result = transformer.transform(event);
        String targetTopic = "TRANSFORMED".equals(result.getStatus()) ? TOPIC_COMPLETED : TOPIC_DLQ;
        kafkaTemplate.send(targetTopic, result.getLegacyMaterialId(), result);
    }
}
