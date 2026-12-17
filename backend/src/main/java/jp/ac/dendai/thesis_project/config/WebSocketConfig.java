package jp.ac.dendai.thesis_project.config;

import jp.ac.dendai.thesis_project.websocket.EmotionWebSocketHandler;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    private final EmotionWebSocketHandler emotionWebSocketHandler;

    public WebSocketConfig(EmotionWebSocketHandler emotionWebSocketHandler) {
        this.emotionWebSocketHandler = emotionWebSocketHandler;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(emotionWebSocketHandler, "/ws/emotion")
                .setAllowedOrigins("*");
    }
}