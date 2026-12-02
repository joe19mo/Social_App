import type { NextFunction, Request, Response } from "express";
import type { SignOptions } from "jsonwebtoken";
import { UserRepository } from "../../DB/repositories/user.repository";
import { AppError } from "../../common/utils/globalErrorHandling";
import { successResponse } from "../../common/utils/success.response";
import { CompareHash, GenerateHash } from "../../common/security/hash";
import { GenerateToken, GetSignature, TokenTypeEnum } from "../../common/security/token";
import { envConfig } from "../../config/config.service";
import { redisService } from "../../common/service/redis.service";
import { eventEmitter } from "../../common/events/email.event";
import { EventEnum } from "../../common/enum/event.enum";
import { ProviderEnum } from "../../common/enum/user.enum";
import type { ConfirmEmailDto, ResetPasswordDto, SignInDto, SignUpDto } from "./auth.validation";

const generateNumericOtp = (): string => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

class AuthService {
    private _userRepo = new UserRepository();

    signUp = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { userName, fName, lName, email, password, age, phone, address, gender, role }: SignUpDto = req.body;

        const existingUser = await this._userRepo.findOne({
            filter: { email, paranoid: false }
        });
        if (existingUser) {
            throw new AppError("Email already exists", 409);
        }

        const otp = generateNumericOtp();
        const hashedOtp = await GenerateHash(otp);
        await redisService.set(`otp:confirm:${email}`, hashedOtp, 5 * 60);

        const user = await this._userRepo.createOneUser({
            ...(userName ? { userName } : {}),
            ...(fName ? { fName } : {}),
            ...(lName ? { lName } : {}),
            email,
            password,
            age,
            phone,
            address,
            gender,
            role,
            otp
        });

        return {
            message: "User created successfully, please confirm your email",
            statusCode: 201,
            data: { userId: user._id }
        };
    });

    confirmEmail = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { email, otp }: ConfirmEmailDto = req.body;

        const user = await this._userRepo.findOne({
            filter: { email, confirmed: false }
        });
        if (!user) {
            throw new AppError("User not found or already confirmed", 404);
        }

        const cachedOtp = await redisService.get(`otp:confirm:${email}`);
        const targetHash = cachedOtp || user.otp;

        if (!targetHash || !(await CompareHash(otp, targetHash))) {
            throw new AppError("Invalid or expired OTP", 400);
        }

        await this._userRepo.updateOne({
            filter: { _id: user._id },
            update: {
                confirmed: true,
                $unset: { otp: "" }
            }
        });

        await redisService.del(`otp:confirm:${email}`);

        return {
            message: "Email confirmed successfully",
            statusCode: 200
        };
    });

    resendOtp = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { email }: { email: string } = req.body;

        const isBlocked = await redisService.exists(`otp:block:${email}`);
        if (isBlocked) {
            const ttl = await redisService.ttl(`otp:block:${email}`);
            throw new AppError(`Too many OTP requests. Try again in ${ttl} seconds`, 429);
        }

        const cooldown = await redisService.exists(`otp:cooldown:${email}`);
        if (cooldown) {
            const ttl = await redisService.ttl(`otp:cooldown:${email}`);
            throw new AppError(`Please wait ${ttl} seconds before requesting another OTP`, 429);
        }

        const user = await this._userRepo.findOne({
            filter: { email, confirmed: false }
        });
        if (!user) {
            throw new AppError("User not found or already confirmed", 404);
        }

        const attempts = await redisService.incr(`otp:count:${email}`);
        if (attempts === 1) {
            await redisService.expire(`otp:count:${email}`, 10 * 60);
        }
        if (attempts > 5) {
            await redisService.set(`otp:block:${email}`, "1", 5 * 60);
            throw new AppError("Too many OTP attempts, blocked for 5 minutes", 429);
        }

        const otp = generateNumericOtp();
        const hashedOtp = await GenerateHash(otp);

        await redisService.set(`otp:confirm:${email}`, hashedOtp, 5 * 60);
        await redisService.set(`otp:cooldown:${email}`, "1", 60);

        await this._userRepo.updateOne({
            filter: { _id: user._id },
            update: { otp: hashedOtp }
        });

        eventEmitter.emit(EventEnum.confirmEmail, { email, otp });

        return {
            message: "OTP sent successfully",
            statusCode: 200
        };
    });

    signIn = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { email, password, fcmToken }: SignInDto = req.body;

        const user = await this._userRepo.findOne({
            filter: { email, provider: ProviderEnum.system }
        });
        if (!user) {
            throw new AppError("Invalid email or password", 400);
        }

        if (!user.confirmed) {
            throw new AppError("Please confirm your email first", 403);
        }

        const isMatch = await CompareHash(password, user.password);
        if (!isMatch) {
            throw new AppError("Invalid email or password", 400);
        }

        if (fcmToken) {
            await this._userRepo.updateOne({
                filter: { _id: user._id },
                update: { fcmToken }
            });
        }

        const accessToken = GenerateToken({
            payload: { id: user._id, email: user.email },
            signature: GetSignature(user.role, TokenTypeEnum.access),
            options: { expiresIn: envConfig.ACCESS_EXPIRES_IN as SignOptions["expiresIn"] }
        });

        const refreshToken = GenerateToken({
            payload: { id: user._id, email: user.email },
            signature: GetSignature(user.role, TokenTypeEnum.refresh),
            options: { expiresIn: envConfig.REFRESH_EXPIRES_IN as SignOptions["expiresIn"] }
        });

        return {
            message: "Signed in successfully",
            statusCode: 200,
            data: { accessToken, refreshToken }
        };
    });

    refreshToken = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const user = req.user;
        const decoded = req.decoded;

        if (decoded?.jti && decoded?.exp) {
            const remaining = Math.max(decoded.exp - Math.floor(Date.now() / 1000), 1);
            await redisService.set(`revoke_token:${decoded.jti}`, "1", remaining);
        }

        const accessToken = GenerateToken({
            payload: { id: user._id, email: user.email },
            signature: GetSignature(user.role, TokenTypeEnum.access),
            options: { expiresIn: envConfig.ACCESS_EXPIRES_IN as SignOptions["expiresIn"] }
        });

        const refreshToken = GenerateToken({
            payload: { id: user._id, email: user.email },
            signature: GetSignature(user.role, TokenTypeEnum.refresh),
            options: { expiresIn: envConfig.REFRESH_EXPIRES_IN as SignOptions["expiresIn"] }
        });

        return {
            message: "Token refreshed successfully",
            statusCode: 200,
            data: { accessToken, refreshToken }
        };
    });

    forgetPassword = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { email }: { email: string } = req.body;

        const user = await this._userRepo.findOne({
            filter: { email, confirmed: true, provider: ProviderEnum.system }
        });
        if (!user) {
            throw new AppError("User not found or unconfirmed", 404);
        }

        const otp = generateNumericOtp();
        const hashedOtp = await GenerateHash(otp);
        await redisService.set(`otp:reset:${email}`, hashedOtp, 5 * 60);

        eventEmitter.emit(EventEnum.forgetPassword, { email, otp });

        return {
            message: "Password reset OTP sent to your email",
            statusCode: 200
        };
    });

    resetPassword = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { email, otp, password }: ResetPasswordDto = req.body;

        const user = await this._userRepo.findOne({
            filter: { email, confirmed: true }
        });
        if (!user) {
            throw new AppError("User not found", 404);
        }

        const cachedOtp = await redisService.get(`otp:reset:${email}`);
        if (!cachedOtp || !(await CompareHash(otp, cachedOtp))) {
            throw new AppError("Invalid or expired OTP", 400);
        }

        const hashedPassword = await GenerateHash(password);
        await this._userRepo.updateOne({
            filter: { _id: user._id },
            update: {
                password: hashedPassword,
                changeCredentialsAt: new Date()
            }
        });

        await redisService.del(`otp:reset:${email}`);

        return {
            message: "Password reset successfully",
            statusCode: 200
        };
    });

    logout = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { flag } = req.body as { flag?: "all" | "current" };

        if (flag === "all") {
            await this._userRepo.updateOne({
                filter: { _id: req.user._id },
                update: { changeCredentialsAt: new Date() }
            });
        } else if (req.decoded?.jti && req.decoded?.exp) {
            const remaining = Math.max(req.decoded.exp - Math.floor(Date.now() / 1000), 1);
            await redisService.set(`revoke_token:${req.decoded.jti}`, "1", remaining);
        }

        return {
            message: "Logged out successfully",
            statusCode: 200
        };
    });
}

export default new AuthService();
