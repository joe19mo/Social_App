"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.userIdParamSchema = exports.fcmTokenSchema = exports.restoreAccountSchema = exports.freezeAccountSchema = exports.deleteFilesSchema = exports.presignedUrlSchema = exports.coverImagesSchema = exports.profileImageSchema = exports.updatePasswordSchema = exports.updateProfileSchema = void 0;
const zod_1 = require("zod");
const validation_1 = require("../../common/middleware/validation");
const user_enum_1 = require("../../common/enum/user.enum");
const multer_enum_1 = require("../../common/enum/multer.enum");
exports.updateProfileSchema = {
    body: zod_1.z.strictObject({
        fName: zod_1.z.string().min(2).max(25).optional(),
        lName: zod_1.z.string().min(2).max(25).optional(),
        age: zod_1.z.coerce.number().min(13).max(100).optional(),
        phone: zod_1.z.string().min(8).max(20).optional(),
        address: zod_1.z.string().min(2).max(200).optional(),
        gender: zod_1.z.nativeEnum(user_enum_1.GenderEnum).optional()
    })
};
exports.updatePasswordSchema = {
    body: zod_1.z
        .strictObject({
        oldPassword: validation_1.generalRules.password,
        newPassword: validation_1.generalRules.password,
        cPassword: zod_1.z.string()
    })
        .refine((data) => data.newPassword === data.cPassword, {
        path: ["cPassword"],
        message: "New password and confirm password do not match"
    })
};
exports.profileImageSchema = {
    body: zod_1.z.strictObject({
        attachment: validation_1.generalRules.file(multer_enum_1.fileValidation.image)
    })
};
exports.coverImagesSchema = {
    body: zod_1.z.strictObject({
        attachments: zod_1.z.array(validation_1.generalRules.file(multer_enum_1.fileValidation.image)).min(1).max(5)
    })
};
exports.presignedUrlSchema = {
    body: zod_1.z.strictObject({
        originalname: zod_1.z.string().min(1),
        ContentType: zod_1.z.string().min(1)
    })
};
exports.deleteFilesSchema = {
    body: zod_1.z.strictObject({
        urls: zod_1.z.array(zod_1.z.string().min(1)).min(1),
        Quiet: zod_1.z.boolean().optional()
    })
};
exports.freezeAccountSchema = {
    params: zod_1.z.strictObject({
        userId: validation_1.generalRules.id.optional()
    })
};
exports.restoreAccountSchema = {
    params: zod_1.z.strictObject({
        userId: validation_1.generalRules.id
    })
};
exports.fcmTokenSchema = {
    body: zod_1.z.strictObject({
        fcmToken: zod_1.z.string().min(1)
    })
};
exports.userIdParamSchema = {
    params: zod_1.z.strictObject({
        userId: validation_1.generalRules.id
    })
};
