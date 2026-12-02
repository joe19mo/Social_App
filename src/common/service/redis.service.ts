import { createClient, type RedisClientType } from "redis";
import { envConfig } from "../../config/config.service";

class RedisService {
    public client: RedisClientType;

    constructor() {
        this.client = createClient({
            url: envConfig.REDIS_URI,
            socket: {
                connectTimeout: 5000,
                reconnectStrategy: false
            }
        });

        this.client.on("error", (err) => {
            console.error("Redis Client Error:", err.message);
        });
    }

    async connect(): Promise<void> {
        if (!this.client.isOpen) {
            await this.client.connect();
            console.log("Redis connected successfully");
        }
    }

    async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
        if (!this.client.isOpen) return;
        if (ttlSeconds) {
            await this.client.set(key, value, { EX: ttlSeconds });
        } else {
            await this.client.set(key, value);
        }
    }

    async get(key: string): Promise<string | null> {
        if (!this.client.isOpen) return null;
        return this.client.get(key);
    }

    async del(key: string | string[]): Promise<number> {
        if (!this.client.isOpen) return 0;
        return this.client.del(key);
    }

    async exists(key: string): Promise<number> {
        if (!this.client.isOpen) return 0;
        return this.client.exists(key);
    }

    async ttl(key: string): Promise<number> {
        if (!this.client.isOpen) return -2;
        return this.client.ttl(key);
    }

    async incr(key: string): Promise<number> {
        if (!this.client.isOpen) return 1;
        return this.client.incr(key);
    }

    async expire(key: string, seconds: number): Promise<boolean> {
        if (!this.client.isOpen) return false;
        return this.client.expire(key, seconds);
    }

    async keys(pattern: string): Promise<string[]> {
        if (!this.client.isOpen) return [];
        return this.client.keys(pattern);
    }
}

export const redisService = new RedisService();
