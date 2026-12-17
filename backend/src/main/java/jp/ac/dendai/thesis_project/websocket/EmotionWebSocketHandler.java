package jp.ac.dendai.thesis_project.websocket;

import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArraySet;
import java.util.concurrent.atomic.AtomicReference;

@Component
public class EmotionWebSocketHandler extends TextWebSocketHandler {

    private final Set<WebSocketSession> sessions = new CopyOnWriteArraySet<>();
    private final AtomicReference<Double> latestEmotion = new AtomicReference<>(0.0);

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        sessions.add(session);
        String initialPayload = String.format("{\"emotionValue\": %.3f}", latestEmotion.get());
        session.sendMessage(new TextMessage(initialPayload));
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        sessions.remove(session);
    }

    public void broadcastEmotion(double emotionValue) {
        latestEmotion.set(emotionValue);
        String jsonPayload = String.format("{\"emotionValue\": %.3f}", emotionValue);
        TextMessage message = new TextMessage(jsonPayload);

        for (WebSocketSession session : sessions) {
            if (session.isOpen()) {
                try {
                    session.sendMessage(message);
                } catch (IOException e) {
                    sessions.remove(session);
                }
            }
        }
    }
}