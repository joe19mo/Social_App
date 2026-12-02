import crypto from "node:crypto";
import { envConfig } from "../../config/config.service";

const IV_LENGTH = 16;

const getSecretKey = (): Buffer => {
    return crypto.createHash("sha256").update(envConfig.ENCRYPTION_KEY).digest();
};

export const Encrypt = (plainText: string): string => {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv("aes-256-cbc", getSecretKey(), iv);
    let encrypted = cipher.update(plainText, "utf8", "hex");
    encrypted += cipher.final("hex");
    return `${iv.toString("hex")}:${encrypted}`;
};

export const Decrypt = (cipherText: string): string => {
    const [ivHex, encryptedText] = cipherText.split(":");
    if (!ivHex || !encryptedText) {
        return cipherText;
    }
    const iv = Buffer.from(ivHex, "hex");
    const decipher = crypto.createDecipheriv("aes-256-cbc", getSecretKey(), iv);
    let decrypted = decipher.update(encryptedText, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
};
