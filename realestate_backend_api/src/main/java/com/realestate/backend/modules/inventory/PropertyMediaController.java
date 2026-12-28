package com.realestate.backend.modules.inventory;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/v1/inventory/images")
public class PropertyMediaController {

    @Value("${app.uploads.dir:/app/uploads}")
    private String uploadsDir;

    private Path propertiesUploadDir() {
        return Paths.get(uploadsDir, "properties").toAbsolutePath().normalize();
    }

    @GetMapping("/{fileName}")
    public ResponseEntity<byte[]> getPropertyImage(@PathVariable String fileName) throws IOException {
        Path uploadDir = propertiesUploadDir();
        String safeName = Paths.get(fileName).getFileName().toString();
        Path filePath = uploadDir.resolve(safeName).normalize();
        if (!filePath.startsWith(uploadDir) || !Files.exists(filePath)) {
            return ResponseEntity.notFound().build();
        }
        String lower = safeName.toLowerCase();
        MediaType mediaType = MediaType.IMAGE_JPEG;
        if (lower.endsWith(".png")) mediaType = MediaType.IMAGE_PNG;
        else if (lower.endsWith(".webp")) mediaType = MediaType.parseMediaType("image/webp");
        else if (lower.endsWith(".gif")) mediaType = MediaType.IMAGE_GIF;

        byte[] bytes = Files.readAllBytes(filePath);
        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.maxAge(7, TimeUnit.DAYS))
                .body(bytes);
    }
}
