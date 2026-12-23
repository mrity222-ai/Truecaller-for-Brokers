package com.realestate.backend.modules.inventory;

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
@CrossOrigin(origins = "*")
public class PropertyMediaController {

    private static final Path UPLOAD_DIR = Paths.get("uploads", "properties").toAbsolutePath().normalize();

    @GetMapping("/{fileName}")
    public ResponseEntity<byte[]> getPropertyImage(@PathVariable String fileName) throws IOException {
        String safeName = Paths.get(fileName).getFileName().toString();
        Path filePath = UPLOAD_DIR.resolve(safeName).normalize();
        if (!filePath.startsWith(UPLOAD_DIR) || !Files.exists(filePath)) {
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
