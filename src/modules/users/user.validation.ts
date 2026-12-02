import { z } from "zod";
import { generalRules } from "../../common/middleware/validation";
import { GenderEnum } from "../../common/enum/user.enum";
import { fileValidation } from "../../common/enum/multer.enum";

export const updateProfileSchema = {
    body: z.strictObject({
        fName: z.string().min(2).max(25).optional(),
        lName: z.string().min(2).max(25).optional(),
        age: z.coerce.number().min(13).max(100).optional(),
        phone: z.string().min(8).max(20).optional(),
        address: z.string().min(2).max(200).optional(),
        gender: z.nativeEnum(GenderEnum).optional()
    })
};

export const updatePasswordSchema = {
    body: z
        .strictObject({
            oldPassword: generalRules.password,
            newPassword: generalRules.password,
            cPassword: z.string()
        })
        .refine((data) => data.newPassword === data.cPassword, {
            path: ["cPassword"],
            message: "New password and confirm password do not match"
        })
};

export const profileImageSchema = {
    body: z.strictObject({
        attachment: generalRules.file(fileValidation.image)
    })
};

export const coverImagesSchema = {
    body: z.strictObject({
        attachments: z.array(generalRules.file(fileValidation.image)).min(1).max(5)
    })
};

export const presignedUrlSchema = {
    body: z.strictObject({
        originalname: z.string().min(1),
        ContentType: z.string().min(1)
    })
};

export const deleteFilesSchema = {
    body: z.strictObject({
        urls: z.array(z.string().min(1)).min(1),
        Quiet: z.boolean().optional()
    })
};

export const freezeAccountSchema = {
    params: z.strictObject({
        userId: generalRules.id.optional()
    })
};

export const restoreAccountSchema = {
    params: z.strictObject({
        userId: generalRules.id
    })
};

export const fcmTokenSchema = {
    body: z.strictObject({
        fcmToken: z.string().min(1)
    })
};

export const userIdParamSchema = {
    params: z.strictObject({
        userId: generalRules.id
    })
};
