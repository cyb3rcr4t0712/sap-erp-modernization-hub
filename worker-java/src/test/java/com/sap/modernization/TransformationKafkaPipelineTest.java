package com.sap.modernization;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import com.sap.modernization.kafka.TransformationKafkaPipeline;
import com.sap.modernization.model.TransformationEvent;
import java.time.Duration;
import java.util.Map;
import org.apache.kafka.clients.consumer.Consumer;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.kafka.core.DefaultKafkaConsumerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.serializer.JsonDeserializer;
import org.springframework.kafka.test.EmbeddedKafkaBroker;
import org.springframework.kafka.test.context.EmbeddedKafka;
import org.springframework.kafka.test.utils.KafkaTestUtils;

@SpringBootTest(properties = {
    "spring.kafka.bootstrap-servers=${spring.embedded.kafka.brokers}",
    "spring.kafka.consumer.auto-offset-reset=earliest",
    "spring.kafka.listener.auto-startup=true"
})
@EmbeddedKafka(
    partitions = 1,
    topics = {
        TransformationKafkaPipeline.TOPIC_REQUESTED,
        TransformationKafkaPipeline.TOPIC_COMPLETED,
        TransformationKafkaPipeline.TOPIC_DLQ
    }
)
class TransformationKafkaPipelineTest {

    @Autowired
    private KafkaTemplate<String, TransformationEvent> kafkaTemplate;

    @Autowired
    private EmbeddedKafkaBroker embeddedKafka;

    @Test
    void routesValidEventToCompletedAndInvalidEventToDlq() {
        Consumer<String, TransformationEvent> completedConsumer = createConsumer("test-completed", TransformationKafkaPipeline.TOPIC_COMPLETED);
        Consumer<String, TransformationEvent> dlqConsumer = createConsumer("test-dlq", TransformationKafkaPipeline.TOPIC_DLQ);

        kafkaTemplate.send(
            TransformationKafkaPipeline.TOPIC_REQUESTED,
            "MAT-100",
            new TransformationEvent("evt-100", "BATCH-9", "MAT-100", "Steel Bolt", "PC", "BLR1")
        );
        kafkaTemplate.send(
            TransformationKafkaPipeline.TOPIC_REQUESTED,
            "MAT-101",
            new TransformationEvent("evt-101", "BATCH-9", "MAT-101", "Bad Item", "BADUOM", "BLR1")
        );

        ConsumerRecord<String, TransformationEvent> completed = KafkaTestUtils.getSingleRecord(
            completedConsumer, TransformationKafkaPipeline.TOPIC_COMPLETED, Duration.ofSeconds(15)
        );
        assertNotNull(completed);
        assertEquals("TRANSFORMED", completed.value().getStatus());
        assertEquals("EA", completed.value().getIsoBaseUnit());

        ConsumerRecord<String, TransformationEvent> dlq = KafkaTestUtils.getSingleRecord(
            dlqConsumer, TransformationKafkaPipeline.TOPIC_DLQ, Duration.ofSeconds(15)
        );
        assertNotNull(dlq);
        assertEquals("FAILED", dlq.value().getStatus());

        completedConsumer.close();
        dlqConsumer.close();
    }

    private Consumer<String, TransformationEvent> createConsumer(String groupId, String topic) {
        Map<String, Object> props = KafkaTestUtils.consumerProps(groupId, "true", embeddedKafka);
        props.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
        JsonDeserializer<TransformationEvent> valueDeserializer = new JsonDeserializer<>(TransformationEvent.class);
        valueDeserializer.addTrustedPackages("com.sap.modernization.model");
        Consumer<String, TransformationEvent> consumer = new DefaultKafkaConsumerFactory<>(
            props, new StringDeserializer(), valueDeserializer
        ).createConsumer();
        embeddedKafka.consumeFromAnEmbeddedTopic(consumer, topic);
        return consumer;
    }
}
