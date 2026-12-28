package com.realestate.backend.common.security;

import org.springframework.stereotype.Component;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class LoginRateLimiter {

    private static final long WINDOW_MS = 60_000L;
    private static final int MAX_ATTEMPTS_PER_IP_AND_PHONE = 10;
    private static final int MAX_ATTEMPTS_PER_IP = 30;
    private static final int CLEANUP_EVERY = 200;

    private final Map<String, Deque<Long>> attempts = new ConcurrentHashMap<>();
    private final AtomicInteger calls = new AtomicInteger(0);

    public boolean allowAttempt(String clientIp, String phone) {
        long now = System.currentTimeMillis();
        if (calls.incrementAndGet() % CLEANUP_EVERY == 0) {
            cleanup(now);
        }
        String ipKey = "ip:" + normalize(clientIp);
        String comboKey = "ip_phone:" + normalize(clientIp) + ":" + normalize(phone);

        if (!recordAndCheck(ipKey, now, MAX_ATTEMPTS_PER_IP)) {
            return false;
        }
        return recordAndCheck(comboKey, now, MAX_ATTEMPTS_PER_IP_AND_PHONE);
    }

    public void resetPhone(String clientIp, String phone) {
        String comboKey = "ip_phone:" + normalize(clientIp) + ":" + normalize(phone);
        attempts.remove(comboKey);
    }

    private boolean recordAndCheck(String key, long now, int maxAttempts) {
        Deque<Long> queue = attempts.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (queue) {
            long cutoff = now - WINDOW_MS;
            while (!queue.isEmpty() && queue.peekFirst() < cutoff) {
                queue.pollFirst();
            }
            if (queue.size() >= maxAttempts) {
                return false;
            }
            queue.addLast(now);
            return true;
        }
    }

    private void cleanup(long now) {
        long cutoff = now - WINDOW_MS;
        attempts.entrySet().removeIf(entry -> {
            Deque<Long> queue = entry.getValue();
            synchronized (queue) {
                while (!queue.isEmpty() && queue.peekFirst() < cutoff) {
                    queue.pollFirst();
                }
                return queue.isEmpty();
            }
        });
    }

    private String normalize(String value) {
        return value == null ? "unknown" : value.trim().toLowerCase();
    }
}
