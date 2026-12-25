"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const user_service_1 = __importDefault(require("./user.service"));
const authentication_1 = require("../../common/middleware/authentication");
const validation_1 = require("../../common/middleware/validation");
const UV = __importStar(require("./user.validation"));
const multer_cloud_1 = require("../../common/middleware/multer.cloud");
const multer_enum_1 = require("../../common/enum/multer.enum");
const userRouter = (0, express_1.Router)();
userRouter.get("/profile", authentication_1.authentication, user_service_1.default.getProfile);
userRouter.get("/profile/:userId", authentication_1.authentication, (0, validation_1.Validation)(UV.userIdParamSchema), user_service_1.default.getPublicProfile);
userRouter.patch("/profile", authentication_1.authentication, (0, validation_1.Validation)(UV.updateProfileSchema), user_service_1.default.updateProfile);
userRouter.patch("/friends/:userId", authentication_1.authentication, (0, validation_1.Validation)(UV.userIdParamSchema), user_service_1.default.toggleFriend);
userRouter.patch("/password", authentication_1.authentication, (0, validation_1.Validation)(UV.updatePasswordSchema), user_service_1.default.updatePassword);
userRouter.patch("/fcm-token", authentication_1.authentication, (0, validation_1.Validation)(UV.fcmTokenSchema), user_service_1.default.saveFcmToken);
userRouter.patch("/profile-image", authentication_1.authentication, (0, multer_cloud_1.multer_cloud)({ storeType: multer_enum_1.Store_Enum.memory, customTypes: multer_enum_1.fileValidation.image }).single("attachment"), (0, validation_1.Validation)(UV.profileImageSchema), user_service_1.default.uploadProfileImage);
userRouter.post("/upload-large", authentication_1.authentication, (0, multer_cloud_1.multer_cloud)({ storeType: multer_enum_1.Store_Enum.disk, customTypes: [...multer_enum_1.fileValidation.image, ...multer_enum_1.fileValidation.video], maxSize: 100 * 1024 * 1024 }).single("attachment"), user_service_1.default.uploadLargeMedia);
userRouter.patch("/profile-image/presigned", authentication_1.authentication, (0, validation_1.Validation)(UV.presignedUrlSchema), user_service_1.default.uploadProfileImagePresigned);
userRouter.patch("/cover-images", authentication_1.authentication, (0, multer_cloud_1.multer_cloud)({ storeType: multer_enum_1.Store_Enum.memory, customTypes: multer_enum_1.fileValidation.image }).array("attachments", 5), (0, validation_1.Validation)(UV.coverImagesSchema), user_service_1.default.uploadCoverImages);
userRouter.get("/upload/presigned-url", authentication_1.authentication, user_service_1.default.getFilePresigned);
userRouter.get("/upload/files", authentication_1.authentication, user_service_1.default.getFilesList);
userRouter.get("/upload/*path", user_service_1.default.getFileStream);
userRouter.delete("/upload/file", authentication_1.authentication, user_service_1.default.deleteSingleFile);
userRouter.delete("/upload/files", authentication_1.authentication, (0, validation_1.Validation)(UV.deleteFilesSchema), user_service_1.default.deleteMultipleFiles);
userRouter.delete("/upload/folder", authentication_1.authentication, user_service_1.default.deleteFolder);
userRouter.delete("/freeze/{:userId}", authentication_1.authentication, (0, validation_1.Validation)(UV.freezeAccountSchema), user_service_1.default.freezeAccount);
userRouter.patch("/freeze/{:userId}", authentication_1.authentication, (0, validation_1.Validation)(UV.freezeAccountSchema), user_service_1.default.freezeAccount);
userRouter.patch("/restore/:userId", authentication_1.authentication, (0, validation_1.Validation)(UV.restoreAccountSchema), user_service_1.default.restoreAccount);
userRouter.delete("/hard-delete/{:userId}", authentication_1.authentication, (0, validation_1.Validation)(UV.freezeAccountSchema), user_service_1.default.hardDeleteAccount);
exports.default = userRouter;
