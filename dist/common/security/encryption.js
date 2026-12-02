"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Decrypt = exports.Encrypt = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const config_service_1 = require("../../config/config.service");
const IV_LENGTH = 16;
const getSecretKey = () => {
    return node_crypto_1.default.createHash("sha256").update(config_service_1.envConfig.ENCRYPTION_KEY).digest();
};
const Encrypt = (plainText) => {
    const iv = node_crypto_1.default.randomBytes(IV_LENGTH);
    const cipher = node_crypto_1.default.createCipheriv("aes-256-cbc", getSecretKey(), iv);
    let encrypted = cipher.update(plainText, "utf8", "hex");
    encrypted += cipher.final("hex");
    return `${iv.toString("hex")}:${encrypted}`;
};
exports.Encrypt = Encrypt;
const Decrypt = (cipherText) => {
    const [ivHex, encryptedText] = cipherText.split(":");
    if (!ivHex || !encryptedText) {
        return cipherText;
    }
    const iv = Buffer.from(ivHex, "hex");
    const decipher = node_crypto_1.default.createDecipheriv("aes-256-cbc", getSecretKey(), iv);
    let decrypted = decipher.update(encryptedText, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
};
exports.Decrypt = Decrypt;
