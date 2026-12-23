package com.sap.modernization.web;

import com.sap.modernization.model.TransformationEvent;
import com.sap.modernization.service.ErpDataTransformer;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Live REST bridge allowing the SAP CAP OData V4 service on localhost:4004
 * to delegate transformations and AI unit-healing to the Java 17 Spring Boot worker.
 */
@RestController
@RequestMapping("/api/v1")
public class WorkerController {

    private final ErpDataTransformer transformer;

    public WorkerController(ErpDataTransformer transformer) {
        this.transformer = transformer;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "UP", "engine", "JAVA_17_SPRING_BOOT");
    }

    @PostMapping("/transform")
    public TransformationEvent transform(@RequestBody TransformationEvent event) {
        return transformer.transform(event);
    }
}
