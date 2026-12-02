import jwt, { type JwtPayload, type Secret, type SignOptions } from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import { envConfig } from "../../config/config.service";
import { RoleEnum } from "../enum/user.enum";
import { AppError } from "../utils/globalErrorHandling";
import UserModel from "../../DB/models/user.model";
import { UserRepository } from "../../DB/repositories/user.repository";
import { redisService } from "../service/redis.service";

export enum TokenTypeEnum {
    access = "access",
    refresh = "refresh"
}

export const GetSignature = (role: RoleEnum = RoleEnum.user, tokenType: TokenTypeEnum = TokenTypeEnum.access): string => {
    if (role === RoleEnum.admin) {
        return tokenType === TokenTypeEnum.access
            ? envConfig.ADMIN_ACCESS_SIGNATURE
            : envConfig.ADMIN_REFRESH_SIGNATURE;
    }
    return tokenType === TokenTypeEnum.access
        ? envConfig.USER_ACCESS_SIGNATURE
        : envConfig.USER_REFRESH_SIGNATURE;
};

export const GenerateToken = ({
    payload,
    signature,
    options
}: {
    payload: Record<string, unknown>;
    signature: Secret;
    options?: SignOptions;
}): string => {
    return jwt.sign(payload, signature, {
        jwtid: uuidv4(),
        ...options
    });
};

export const VerifyToken = ({
    token,
    signature
}: {
    token: string;
    signature: Secret;
}): JwtPayload => {
    return jwt.verify(token, signature) as JwtPayload;
};

export const DecodeTokenAndFetchUser = async (authorization?: string, tokenType: TokenTypeEnum = TokenTypeEnum.access) => {
    if (!authorization) {
        throw new AppError("Authorization header is required", 401);
    }

    const [prefix, token] = authorization.split(" ");
    if (!prefix || !token) {
        throw new AppError("Invalid authorization token format", 401);
    }

    let role: RoleEnum;
    if (prefix === "Bearer") {
        role = RoleEnum.user;
    } else if (prefix === "Admin") {
        role = RoleEnum.admin;
    } else {
        throw new AppError("Invalid token prefix", 401);
    }

    const signature = GetSignature(role, tokenType);
    let decoded: JwtPayload;
    try {
        decoded = VerifyToken({ token, signature });
    } catch {
        throw new AppError("Invalid or expired token", 401);
    }

    if (!decoded?.id || !decoded?.jti) {
        throw new AppError("Invalid token payload", 401);
    }

    const isRevoked = await redisService.get(`revoke_token:${decoded.jti}`);
    if (isRevoked) {
        throw new AppError("Token has been revoked, please login again", 401);
    }

    const userRepo = new UserRepository(UserModel);
    const user = await userRepo.findOne({ filter: { _id: decoded.id } });
    if (!user) {
        throw new AppError("User not found", 404);
    }

    if (user.deletedAt) {
        throw new AppError("Account is frozen or deleted", 403);
    }

    if (user.changeCredentialsAt && decoded.iat && user.changeCredentialsAt.getTime() > decoded.iat * 1000) {
        throw new AppError("Credentials have changed, please login again", 401);
    }

    return { user, decoded };
};
