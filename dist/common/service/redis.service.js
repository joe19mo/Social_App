"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.redisService = void 0;
const redis_1 = require("redis");
const config_service_1 = require("../../config/config.service");
class RedisService {
    client;
    constructor() {
        this.client = (0, redis_1.createClient)({
            url: config_service_1.envConfig.REDIS_URI,
            socket: {
                connectTimeout: 5000,
                reconnectStrategy: false
            }
        });
        this.client.on("error", (err) => {
            console.error("Redis Client Error:", err.message);
        });
    }
    async connect() {
        if (!this.client.isOpen) {
            await this.client.connect();
            console.log("Redis connected successfully");
        }
    }
    async set(key, value, ttlSeconds) {
        if (!this.client.isOpen)
            return;
        if (ttlSeconds) {
            await this.client.set(key, value, { EX: ttlSeconds });
        }
        else {
            await this.client.set(key, value);
        }
    }
    async get(key) {
        if (!this.client.isOpen)
            return null;
        return this.client.get(key);
    }
    async del(key) {
        if (!this.client.isOpen)
            return 0;
        return this.client.del(key);
    }
    async exists(key) {
        if (!this.client.isOpen)
            return 0;
        return this.client.exists(key);
    }
    async ttl(key) {
        if (!this.client.isOpen)
            return -2;
        return this.client.ttl(key);
    }
    async incr(key) {
        if (!this.client.isOpen)
            return 1;
        return this.client.incr(key);
    }
    async expire(key, seconds) {
        if (!this.client.isOpen)
            return false;
        return this.client.expire(key, seconds);
    }
    async keys(pattern) {
        if (!this.client.isOpen)
            return [];
        return this.client.keys(pattern);
    }
}
exports.redisService = new RedisService();
