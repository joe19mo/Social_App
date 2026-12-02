"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompareHash = exports.GenerateHash = void 0;
const bcrypt_1 = __importDefault(require("bcrypt"));
const config_service_1 = require("../../config/config.service");
const GenerateHash = async (plainText, saltRounds = config_service_1.envConfig.SALT_ROUNDS) => {
    return bcrypt_1.default.hash(plainText, saltRounds);
};
exports.GenerateHash = GenerateHash;
const CompareHash = async (plainText, cipherText) => {
    return bcrypt_1.default.compare(plainText, cipherText);
};
exports.CompareHash = CompareHash;
