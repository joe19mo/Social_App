"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DecodeTokenAndFetchUser = exports.VerifyToken = exports.GenerateToken = exports.GetSignature = exports.TokenTypeEnum = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const uuid_1 = require("uuid");
const config_service_1 = require("../../config/config.service");
const user_enum_1 = require("../enum/user.enum");
const globalErrorHandling_1 = require("../utils/globalErrorHandling");
const user_model_1 = __importDefault(require("../../DB/models/user.model"));
const user_repository_1 = require("../../DB/repositories/user.repository");
const redis_service_1 = require("../service/redis.service");
var TokenTypeEnum;
(function (TokenTypeEnum) {
    TokenTypeEnum["access"] = "access";
    TokenTypeEnum["refresh"] = "refresh";
})(TokenTypeEnum || (exports.TokenTypeEnum = TokenTypeEnum = {}));
const GetSignature = (role = user_enum_1.RoleEnum.user, tokenType = TokenTypeEnum.access) => {
    if (role === user_enum_1.RoleEnum.admin) {
        return tokenType === TokenTypeEnum.access
            ? config_service_1.envConfig.ADMIN_ACCESS_SIGNATURE
            : config_service_1.envConfig.ADMIN_REFRESH_SIGNATURE;
    }
    return tokenType === TokenTypeEnum.access
        ? config_service_1.envConfig.USER_ACCESS_SIGNATURE
        : config_service_1.envConfig.USER_REFRESH_SIGNATURE;
};
exports.GetSignature = GetSignature;
const GenerateToken = ({ payload, signature, options }) => {
    return jsonwebtoken_1.default.sign(payload, signature, {
        jwtid: (0, uuid_1.v4)(),
        ...options
    });
};
exports.GenerateToken = GenerateToken;
const VerifyToken = ({ token, signature }) => {
    return jsonwebtoken_1.default.verify(token, signature);
};
exports.VerifyToken = VerifyToken;
const DecodeTokenAndFetchUser = async (authorization, tokenType = TokenTypeEnum.access) => {
    if (!authorization) {
        throw new globalErrorHandling_1.AppError("Authorization header is required", 401);
    }
    const [prefix, token] = authorization.split(" ");
    if (!prefix || !token) {
        throw new globalErrorHandling_1.AppError("Invalid authorization token format", 401);
    }
    let role;
    if (prefix === "Bearer") {
        role = user_enum_1.RoleEnum.user;
    }
    else if (prefix === "Admin") {
        role = user_enum_1.RoleEnum.admin;
    }
    else {
        throw new globalErrorHandling_1.AppError("Invalid token prefix", 401);
    }
    const signature = (0, exports.GetSignature)(role, tokenType);
    let decoded;
    try {
        decoded = (0, exports.VerifyToken)({ token, signature });
    }
    catch {
        throw new globalErrorHandling_1.AppError("Invalid or expired token", 401);
    }
    if (!decoded?.id || !decoded?.jti) {
        throw new globalErrorHandling_1.AppError("Invalid token payload", 401);
    }
    const isRevoked = await redis_service_1.redisService.get(`revoke_token:${decoded.jti}`);
    if (isRevoked) {
        throw new globalErrorHandling_1.AppError("Token has been revoked, please login again", 401);
    }
    const userRepo = new user_repository_1.UserRepository(user_model_1.default);
    const user = await userRepo.findOne({ filter: { _id: decoded.id } });
    if (!user) {
        throw new globalErrorHandling_1.AppError("User not found", 404);
    }
    if (user.deletedAt) {
        throw new globalErrorHandling_1.AppError("Account is frozen or deleted", 403);
    }
    if (user.changeCredentialsAt && decoded.iat && user.changeCredentialsAt.getTime() > decoded.iat * 1000) {
        throw new globalErrorHandling_1.AppError("Credentials have changed, please login again", 401);
    }
    return { user, decoded };
};
exports.DecodeTokenAndFetchUser = DecodeTokenAndFetchUser;
