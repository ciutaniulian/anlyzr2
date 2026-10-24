package dev.anlyzr.research;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "anlyzr.research")
public class TavilyProperties {
    private String provider = "auto";
    private Tavily tavily = new Tavily();

    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }

    public Tavily getTavily() { return tavily; }
    public void setTavily(Tavily tavily) { this.tavily = tavily; }

    public static class Tavily {
        private String apiKey;
        private String baseUrl = "https://api.tavily.com";
        private int timeoutSeconds = 8;

        public String getApiKey() { return apiKey; }
        public void setApiKey(String apiKey) { this.apiKey = apiKey; }

        public String getBaseUrl() { return baseUrl; }
        public void setBaseUrl(String baseUrl) { this.baseUrl = baseUrl; }

        public int getTimeoutSeconds() { return timeoutSeconds; }
        public void setTimeoutSeconds(int timeoutSeconds) { this.timeoutSeconds = timeoutSeconds; }
    }
}
