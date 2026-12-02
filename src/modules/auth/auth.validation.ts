import { z } from "zod";
import { generalRules } from "../../common/middleware/validation";
import { GenderEnum, RoleEnum } from "../../common/enum/user.enum";

export const signUpSchema = {
    body: z
        .strictObject({
            userName: z.string().min(3).max(50).optional(),
            fName: z.string().min(2).max(25).optional(),
            lName: z.string().min(2).max(25).optional(),
            email: generalRules.email,
            password: generalRules.password,
            cPassword: z.string(),
            age: z.coerce.number().min(13).max(100).optional(),
            phone: z.string().min(8).max(20).optional(),
            address: z.string().min(2).max(200).optional(),
            gender: z.nativeEnum(GenderEnum).default(GenderEnum.male).optional(),
            role: z.nativeEnum(RoleEnum).default(RoleEnum.user).optional()
        })
        .superRefine((data, ctx) => {
            if (data.password !== data.cPassword) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ["cPassword"],
                    message: "Password and confirm password do not match"
                });
            }
            if (!data.userName && (!data.fName || !data.lName)) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ["userName"],
                    message: "Provide either userName or both fName and lName"
                });
            }
        })
};

export const confirmEmailSchema = {
    body: z.strictObject({
        email: generalRules.email,
        otp: generalRules.otp
    })
};

export const resendOtpSchema = {
    body: z.strictObject({
        email: generalRules.email
    })
};

export const signInSchema = {
    body: z.strictObject({
        email: generalRules.email,
        password: generalRules.password,
        fcmToken: z.string().optional()
    })
};

export const forgetPasswordSchema = {
    body: z.strictObject({
        email: generalRules.email
    })
};

export const resetPasswordSchema = {
    body: z
        .strictObject({
            email: generalRules.email,
            otp: generalRules.otp,
            password: generalRules.password,
            cPassword: z.string()
        })
        .refine((data) => data.password === data.cPassword, {
            path: ["cPassword"],
            message: "Password and confirm password do not match"
        })
};

export type SignUpDto = z.infer<typeof signUpSchema.body>;
export type ConfirmEmailDto = z.infer<typeof confirmEmailSchema.body>;
export type SignInDto = z.infer<typeof signInSchema.body>;
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema.body>;
