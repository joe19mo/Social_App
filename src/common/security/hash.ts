import bcrypt from "bcrypt";
import { envConfig } from "../../config/config.service";

export const GenerateHash = async (plainText: string, saltRounds: number = envConfig.SALT_ROUNDS): Promise<string> => {
    return bcrypt.hash(plainText, saltRounds);
};

export const CompareHash = async (plainText: string, cipherText: string): Promise<boolean> => {
    return bcrypt.compare(plainText, cipherText);
};
