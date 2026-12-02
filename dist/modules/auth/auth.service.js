"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const user_repository_1 = require("../../DB/repositories/user.repository");
const globalErrorHandling_1 = require("../../common/utils/globalErrorHandling");
const success_response_1 = require("../../common/utils/success.response");
const hash_1 = require("../../common/security/hash");
const token_1 = require("../../common/security/token");
const config_service_1 = require("../../config/config.service");
const redis_service_1 = require("../../common/service/redis.service");
const email_event_1 = require("../../common/events/email.event");
const event_enum_1 = require("../../common/enum/event.enum");
const user_enum_1 = require("../../common/enum/user.enum");
const generateNumericOtp = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};
class AuthService {
    _userRepo = new user_repository_1.UserRepository();
    signUp = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { userName, fName, lName, email, password, age, phone, address, gender, role } = req.body;
        const existingUser = await this._userRepo.findOne({
            filter: { email, paranoid: false }
        });
        if (existingUser) {
            throw new globalErrorHandling_1.AppError("Email already exists", 409);
        }
        const otp = generateNumericOtp();
        const hashedOtp = await (0, hash_1.GenerateHash)(otp);
        await redis_service_1.redisService.set(`otp:confirm:${email}`, hashedOtp, 5 * 60);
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
    confirmEmail = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { email, otp } = req.body;
        const user = await this._userRepo.findOne({
            filter: { email, confirmed: false }
        });
        if (!user) {
            throw new globalErrorHandling_1.AppError("User not found or already confirmed", 404);
        }
        const cachedOtp = await redis_service_1.redisService.get(`otp:confirm:${email}`);
        const targetHash = cachedOtp || user.otp;
        if (!targetHash || !(await (0, hash_1.CompareHash)(otp, targetHash))) {
            throw new globalErrorHandling_1.AppError("Invalid or expired OTP", 400);
        }
        await this._userRepo.updateOne({
            filter: { _id: user._id },
            update: {
                confirmed: true,
                $unset: { otp: "" }
            }
        });
        await redis_service_1.redisService.del(`otp:confirm:${email}`);
        return {
            message: "Email confirmed successfully",
            statusCode: 200
        };
    });
    resendOtp = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { email } = req.body;
        const isBlocked = await redis_service_1.redisService.exists(`otp:block:${email}`);
        if (isBlocked) {
            const ttl = await redis_service_1.redisService.ttl(`otp:block:${email}`);
            throw new globalErrorHandling_1.AppError(`Too many OTP requests. Try again in ${ttl} seconds`, 429);
        }
        const cooldown = await redis_service_1.redisService.exists(`otp:cooldown:${email}`);
        if (cooldown) {
            const ttl = await redis_service_1.redisService.ttl(`otp:cooldown:${email}`);
            throw new globalErrorHandling_1.AppError(`Please wait ${ttl} seconds before requesting another OTP`, 429);
        }
        const user = await this._userRepo.findOne({
            filter: { email, confirmed: false }
        });
        if (!user) {
            throw new globalErrorHandling_1.AppError("User not found or already confirmed", 404);
        }
        const attempts = await redis_service_1.redisService.incr(`otp:count:${email}`);
        if (attempts === 1) {
            await redis_service_1.redisService.expire(`otp:count:${email}`, 10 * 60);
        }
        if (attempts > 5) {
            await redis_service_1.redisService.set(`otp:block:${email}`, "1", 5 * 60);
            throw new globalErrorHandling_1.AppError("Too many OTP attempts, blocked for 5 minutes", 429);
        }
        const otp = generateNumericOtp();
        const hashedOtp = await (0, hash_1.GenerateHash)(otp);
        await redis_service_1.redisService.set(`otp:confirm:${email}`, hashedOtp, 5 * 60);
        await redis_service_1.redisService.set(`otp:cooldown:${email}`, "1", 60);
        await this._userRepo.updateOne({
            filter: { _id: user._id },
            update: { otp: hashedOtp }
        });
        email_event_1.eventEmitter.emit(event_enum_1.EventEnum.confirmEmail, { email, otp });
        return {
            message: "OTP sent successfully",
            statusCode: 200
        };
    });
    signIn = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { email, password, fcmToken } = req.body;
        const user = await this._userRepo.findOne({
            filter: { email, provider: user_enum_1.ProviderEnum.system }
        });
        if (!user) {
            throw new globalErrorHandling_1.AppError("Invalid email or password", 400);
        }
        if (!user.confirmed) {
            throw new globalErrorHandling_1.AppError("Please confirm your email first", 403);
        }
        const isMatch = await (0, hash_1.CompareHash)(password, user.password);
        if (!isMatch) {
            throw new globalErrorHandling_1.AppError("Invalid email or password", 400);
        }
        if (fcmToken) {
            await this._userRepo.updateOne({
                filter: { _id: user._id },
                update: { fcmToken }
            });
        }
        const accessToken = (0, token_1.GenerateToken)({
            payload: { id: user._id, email: user.email },
            signature: (0, token_1.GetSignature)(user.role, token_1.TokenTypeEnum.access),
            options: { expiresIn: config_service_1.envConfig.ACCESS_EXPIRES_IN }
        });
        const refreshToken = (0, token_1.GenerateToken)({
            payload: { id: user._id, email: user.email },
            signature: (0, token_1.GetSignature)(user.role, token_1.TokenTypeEnum.refresh),
            options: { expiresIn: config_service_1.envConfig.REFRESH_EXPIRES_IN }
        });
        return {
            message: "Signed in successfully",
            statusCode: 200,
            data: { accessToken, refreshToken }
        };
    });
    refreshToken = (0, success_response_1.successResponse)(async (req, res, next) => {
        const user = req.user;
        const decoded = req.decoded;
        if (decoded?.jti && decoded?.exp) {
            const remaining = Math.max(decoded.exp - Math.floor(Date.now() / 1000), 1);
            await redis_service_1.redisService.set(`revoke_token:${decoded.jti}`, "1", remaining);
        }
        const accessToken = (0, token_1.GenerateToken)({
            payload: { id: user._id, email: user.email },
            signature: (0, token_1.GetSignature)(user.role, token_1.TokenTypeEnum.access),
            options: { expiresIn: config_service_1.envConfig.ACCESS_EXPIRES_IN }
        });
        const refreshToken = (0, token_1.GenerateToken)({
            payload: { id: user._id, email: user.email },
            signature: (0, token_1.GetSignature)(user.role, token_1.TokenTypeEnum.refresh),
            options: { expiresIn: config_service_1.envConfig.REFRESH_EXPIRES_IN }
        });
        return {
            message: "Token refreshed successfully",
            statusCode: 200,
            data: { accessToken, refreshToken }
        };
    });
    forgetPassword = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { email } = req.body;
        const user = await this._userRepo.findOne({
            filter: { email, confirmed: true, provider: user_enum_1.ProviderEnum.system }
        });
        if (!user) {
            throw new globalErrorHandling_1.AppError("User not found or unconfirmed", 404);
        }
        const otp = generateNumericOtp();
        const hashedOtp = await (0, hash_1.GenerateHash)(otp);
        await redis_service_1.redisService.set(`otp:reset:${email}`, hashedOtp, 5 * 60);
        email_event_1.eventEmitter.emit(event_enum_1.EventEnum.forgetPassword, { email, otp });
        return {
            message: "Password reset OTP sent to your email",
            statusCode: 200
        };
    });
    resetPassword = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { email, otp, password } = req.body;
        const user = await this._userRepo.findOne({
            filter: { email, confirmed: true }
        });
        if (!user) {
            throw new globalErrorHandling_1.AppError("User not found", 404);
        }
        const cachedOtp = await redis_service_1.redisService.get(`otp:reset:${email}`);
        if (!cachedOtp || !(await (0, hash_1.CompareHash)(otp, cachedOtp))) {
            throw new globalErrorHandling_1.AppError("Invalid or expired OTP", 400);
        }
        const hashedPassword = await (0, hash_1.GenerateHash)(password);
        await this._userRepo.updateOne({
            filter: { _id: user._id },
            update: {
                password: hashedPassword,
                changeCredentialsAt: new Date()
            }
        });
        await redis_service_1.redisService.del(`otp:reset:${email}`);
        return {
            message: "Password reset successfully",
            statusCode: 200
        };
    });
    logout = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { flag } = req.body;
        if (flag === "all") {
            await this._userRepo.updateOne({
                filter: { _id: req.user._id },
                update: { changeCredentialsAt: new Date() }
            });
        }
        else if (req.decoded?.jti && req.decoded?.exp) {
            const remaining = Math.max(req.decoded.exp - Math.floor(Date.now() / 1000), 1);
            await redis_service_1.redisService.set(`revoke_token:${req.decoded.jti}`, "1", remaining);
        }
        return {
            message: "Logged out successfully",
            statusCode: 200
        };
    });
}
exports.default = new AuthService();
