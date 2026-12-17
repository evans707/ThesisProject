package jp.ac.dendai.thesis_project.controllers;

import jp.ac.dendai.thesis_project.websocket.EmotionWebSocketHandler;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/internal/emotion")
public class InternalEmotionController {

    private static final String EXPECTED_TOKEN = "thesis-secret-token";
    private final EmotionWebSocketHandler webSocketHandler;

    public InternalEmotionController(EmotionWebSocketHandler webSocketHandler) {
        this.webSocketHandler = webSocketHandler;
    }

    @PostMapping
    public ResponseEntity<Void> receiveEmotion(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @RequestBody Map<String, Object> body) {

        if (!EXPECTED_TOKEN.equals(token)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        Object rawVal = body.get("emotionValue");
        if (rawVal instanceof Number num) {
            double clamped = Math.max(-1.0, Math.min(1.0, num.doubleValue()));
            webSocketHandler.broadcastEmotion(clamped);
            return ResponseEntity.ok().build();
        }

        return ResponseEntity.badRequest().build();
    }
}