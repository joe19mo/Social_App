"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.envConfig = void 0;
const node_path_1 = __importDefault(require("node:path"));
const dotenv_1 = __importDefault(require("dotenv"));
const envFile = process.env.NODE_ENV === "production" ? ".env.production" : ".env.development";
dotenv_1.default.config({ path: node_path_1.default.resolve(process.cwd(), envFile) });
exports.envConfig = {
    PORT: Number(process.env.PORT) || 3000,
    MODE: process.env.MODE || "DEV",
    DB_URI: process.env.DB_URI || "mongodb://127.0.0.1:27017/social_app",
    REDIS_URI: process.env.REDIS_URI || "redis://127.0.0.1:6379",
    SALT_ROUNDS: Number(process.env.SALT_ROUNDS) || 12,
    ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || "12345678901234567890123456789012",
    USER_ACCESS_SIGNATURE: process.env.USER_ACCESS_SIGNATURE || "user_access_secret",
    USER_REFRESH_SIGNATURE: process.env.USER_REFRESH_SIGNATURE || "user_refresh_secret",
    ADMIN_ACCESS_SIGNATURE: process.env.ADMIN_ACCESS_SIGNATURE || "admin_access_secret",
    ADMIN_REFRESH_SIGNATURE: process.env.ADMIN_REFRESH_SIGNATURE || "admin_refresh_secret",
    ACCESS_EXPIRES_IN: process.env.ACCESS_EXPIRES_IN || "1h",
    REFRESH_EXPIRES_IN: process.env.REFRESH_EXPIRES_IN || "7d",
    EMAIL_USER: process.env.EMAIL_USER || "",
    EMAIL_PASS: process.env.EMAIL_PASS || "",
    AWS_REGION: process.env.AWS_REGION || "us-east-1",
    AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID || "",
    AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY || "",
    AWS_BUCKET_NAME: process.env.AWS_BUCKET_NAME || "social-app-bucket",
    APPLICATION_NAME: process.env.APPLICATION_NAME || "social_app"
};
