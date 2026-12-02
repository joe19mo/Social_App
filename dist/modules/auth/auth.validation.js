"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetPasswordSchema = exports.forgetPasswordSchema = exports.signInSchema = exports.resendOtpSchema = exports.confirmEmailSchema = exports.signUpSchema = void 0;
const zod_1 = require("zod");
const validation_1 = require("../../common/middleware/validation");
const user_enum_1 = require("../../common/enum/user.enum");
exports.signUpSchema = {
    body: zod_1.z
        .strictObject({
        userName: zod_1.z.string().min(3).max(50).optional(),
        fName: zod_1.z.string().min(2).max(25).optional(),
        lName: zod_1.z.string().min(2).max(25).optional(),
        email: validation_1.generalRules.email,
        password: validation_1.generalRules.password,
        cPassword: zod_1.z.string(),
        age: zod_1.z.coerce.number().min(13).max(100).optional(),
        phone: zod_1.z.string().min(8).max(20).optional(),
        address: zod_1.z.string().min(2).max(200).optional(),
        gender: zod_1.z.nativeEnum(user_enum_1.GenderEnum).default(user_enum_1.GenderEnum.male).optional(),
        role: zod_1.z.nativeEnum(user_enum_1.RoleEnum).default(user_enum_1.RoleEnum.user).optional()
    })
        .superRefine((data, ctx) => {
        if (data.password !== data.cPassword) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["cPassword"],
                message: "Password and confirm password do not match"
            });
        }
        if (!data.userName && (!data.fName || !data.lName)) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["userName"],
                message: "Provide either userName or both fName and lName"
            });
        }
    })
};
exports.confirmEmailSchema = {
    body: zod_1.z.strictObject({
        email: validation_1.generalRules.email,
        otp: validation_1.generalRules.otp
    })
};
exports.resendOtpSchema = {
    body: zod_1.z.strictObject({
        email: validation_1.generalRules.email
    })
};
exports.signInSchema = {
    body: zod_1.z.strictObject({
        email: validation_1.generalRules.email,
        password: validation_1.generalRules.password,
        fcmToken: zod_1.z.string().optional()
    })
};
exports.forgetPasswordSchema = {
    body: zod_1.z.strictObject({
        email: validation_1.generalRules.email
    })
};
exports.resetPasswordSchema = {
    body: zod_1.z
        .strictObject({
        email: validation_1.generalRules.email,
        otp: validation_1.generalRules.otp,
        password: validation_1.generalRules.password,
        cPassword: zod_1.z.string()
    })
        .refine((data) => data.password === data.cPassword, {
        path: ["cPassword"],
        message: "Password and confirm password do not match"
    })
};
