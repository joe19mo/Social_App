"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const promises_1 = require("node:stream/promises");
const mongoose_1 = require("mongoose");
const user_repository_1 = require("../../DB/repositories/user.repository");
const post_repository_1 = require("../../DB/repositories/post.repository");
const success_response_1 = require("../../common/utils/success.response");
const globalErrorHandling_1 = require("../../common/utils/globalErrorHandling");
const encryption_1 = require("../../common/security/encryption");
const hash_1 = require("../../common/security/hash");
const user_enum_1 = require("../../common/enum/user.enum");
const post_avaliability_1 = require("../posts/post.avaliability");
const email_event_1 = require("../../common/events/email.event");
const event_enum_1 = require("../../common/enum/event.enum");
const notification_enum_1 = require("../../common/enum/notification.enum");
const s3_service_1 = require("../../common/service/s3.service");
class UserService {
    _userRepo = new user_repository_1.UserRepository();
    _postRepo = new post_repository_1.PostRepository();
    getProfile = (0, success_response_1.successResponse)(async (req, res, next) => {
        const userObj = req.user.toObject();
        delete userObj.password;
        delete userObj.otp;
        if (typeof userObj.phone === "string") {
            userObj.phone = (0, encryption_1.Decrypt)(userObj.phone);
        }
        return {
            statusCode: 200,
            data: { user: userObj }
        };
    });
    getPublicProfile = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { userId } = req.params;
        const user = await this._userRepo.findOne({
            filter: { _id: userId },
            select: "fName lName userName gender profileImage coverImages friends createdAt",
            options: {
                populate: [{ path: "friends", select: "fName lName userName profileImage" }]
            }
        });
        if (!user) {
            throw new globalErrorHandling_1.AppError("User not found", 404);
        }
        const posts = await this._postRepo.find({
            filter: {
                createdBy: user._id,
                $or: [...(0, post_avaliability_1.PostAvailability)(req)]
            },
            options: {
                sort: { createdAt: -1 }
            }
        });
        return {
            statusCode: 200,
            data: { user, posts }
        };
    });
    toggleFriend = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { userId } = req.params;
        if (userId === req.user._id.toString()) {
            throw new globalErrorHandling_1.AppError("You cannot add yourself as a friend", 400);
        }
        const targetUser = await this._userRepo.findOne({
            filter: { _id: userId }
        });
        if (!targetUser) {
            throw new globalErrorHandling_1.AppError("Target user not found", 404);
        }
        const isAlreadyFriend = (req.user.friends || []).some((friendId) => friendId.toString() === userId);
        const targetObjectId = new mongoose_1.Types.ObjectId(userId);
        if (isAlreadyFriend) {
            await Promise.all([
                this._userRepo.updateOne({
                    filter: { _id: req.user._id },
                    update: { $pull: { friends: targetObjectId } }
                }),
                this._userRepo.updateOne({
                    filter: { _id: targetObjectId },
                    update: { $pull: { friends: req.user._id } }
                })
            ]);
            return {
                message: "Friend removed successfully",
                statusCode: 200
            };
        }
        await Promise.all([
            this._userRepo.updateOne({
                filter: { _id: req.user._id },
                update: { $addToSet: { friends: targetObjectId } }
            }),
            this._userRepo.updateOne({
                filter: { _id: targetObjectId },
                update: { $addToSet: { friends: req.user._id } }
            })
        ]);
        email_event_1.eventEmitter.emit(event_enum_1.EventEnum.sendNotification, {
            recipient_id: targetUser._id,
            sender_id: req.user._id,
            type: notification_enum_1.NotificationTypeEnum.friend,
            target_id: req.user._id,
            token: targetUser.fcmToken,
            title: "New Friend",
            body: `${req.user.fName} ${req.user.lName} added you as a friend`,
            data: { userId: req.user._id.toString() }
        });
        return {
            message: "Friend added successfully",
            statusCode: 200
        };
    });
    updateProfile = (0, success_response_1.successResponse)(async (req, res, next) => {
        const updateData = { ...req.body };
        if (updateData.phone) {
            updateData.phone = (0, encryption_1.Encrypt)(updateData.phone);
        }
        const user = await this._userRepo.findOneAndUpdate({
            filter: { _id: req.user._id },
            update: updateData,
            options: { new: true }
        });
        return {
            message: "Profile updated successfully",
            statusCode: 200,
            data: { user }
        };
    });
    updatePassword = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { oldPassword, newPassword } = req.body;
        const isMatch = await (0, hash_1.CompareHash)(oldPassword, req.user.password);
        if (!isMatch) {
            throw new globalErrorHandling_1.AppError("Old password is incorrect", 400);
        }
        const hashedPassword = await (0, hash_1.GenerateHash)(newPassword);
        await this._userRepo.updateOne({
            filter: { _id: req.user._id },
            update: {
                password: hashedPassword,
                changeCredentialsAt: new Date()
            }
        });
        return {
            message: "Password updated successfully",
            statusCode: 200
        };
    });
    saveFcmToken = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { fcmToken } = req.body;
        await this._userRepo.updateOne({
            filter: { _id: req.user._id },
            update: { fcmToken }
        });
        return {
            message: "FCM token saved successfully",
            statusCode: 200
        };
    });
    uploadProfileImage = (0, success_response_1.successResponse)(async (req, res, next) => {
        if (!req.file) {
            throw new globalErrorHandling_1.AppError("File is required", 400);
        }
        const oldImage = req.user.profileImage;
        const Key = await (0, s3_service_1.uploadFile)({
            file: req.file,
            path: `users/${req.user._id}`
        });
        await this._userRepo.updateOne({
            filter: { _id: req.user._id },
            update: {
                profileImage: Key,
                ...(oldImage ? { tempProfileImage: oldImage } : {})
            }
        });
        if (oldImage) {
            await (0, s3_service_1.deleteFile)({ Key: oldImage });
        }
        return {
            message: "Profile image uploaded successfully",
            statusCode: 200,
            data: { Key }
        };
    });
    uploadLargeMedia = (0, success_response_1.successResponse)(async (req, res, next) => {
        if (!req.file) {
            throw new globalErrorHandling_1.AppError("File is required", 400);
        }
        const Key = await (0, s3_service_1.uploadLargeFile)({
            file: req.file,
            path: `users/${req.user._id}/large`
        });
        return {
            message: "Large file uploaded successfully",
            statusCode: 200,
            data: { Key }
        };
    });
    uploadProfileImagePresigned = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { originalname, ContentType } = req.body;
        const { url, Key } = await (0, s3_service_1.createUploadFilePresignedUrl)({
            originalname,
            ContentType,
            path: `users/${req.user._id}`
        });
        await this._userRepo.updateOne({
            filter: { _id: req.user._id },
            update: {
                profileImage: Key,
                ...(req.user.profileImage ? { tempProfileImage: req.user.profileImage } : {})
            }
        });
        return {
            message: "Presigned upload URL generated",
            statusCode: 200,
            data: { url, Key }
        };
    });
    uploadCoverImages = (0, success_response_1.successResponse)(async (req, res, next) => {
        const files = req.files;
        if (!files?.length) {
            throw new globalErrorHandling_1.AppError("Cover images are required", 400);
        }
        const urls = await (0, s3_service_1.uploadFiles)({
            files,
            path: `users/${req.user._id}/covers`
        });
        await this._userRepo.updateOne({
            filter: { _id: req.user._id },
            update: { coverImages: urls }
        });
        return {
            message: "Cover images uploaded successfully",
            statusCode: 200,
            data: { urls }
        };
    });
    getFileStream = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { downloadName } = req.query;
        const rawPath = req.params.path;
        const Key = Array.isArray(rawPath) ? rawPath.join("/") : rawPath;
        if (!Key) {
            throw new globalErrorHandling_1.AppError("File key is required", 400);
        }
        const response = await (0, s3_service_1.getFile)({ Key });
        if (!response.Body) {
            throw new globalErrorHandling_1.AppError("File not found", 404);
        }
        res.setHeader("Content-Type", response.ContentType || "application/octet-stream");
        if (downloadName) {
            res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`);
        }
        await (0, promises_1.pipeline)(response.Body, res);
    });
    getFilePresigned = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { Key, downloadName } = req.query;
        if (!Key) {
            throw new globalErrorHandling_1.AppError("Key query parameter is required", 400);
        }
        const url = await (0, s3_service_1.createGetFilePresignedUrl)({
            Key,
            downloadName
        });
        return {
            statusCode: 200,
            data: { url }
        };
    });
    getFilesList = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { path = `users/${req.user._id}` } = req.query;
        const result = await (0, s3_service_1.listFiles)({ path });
        return {
            statusCode: 200,
            data: { files: result.Contents }
        };
    });
    deleteSingleFile = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { Key } = req.query;
        if (!Key) {
            throw new globalErrorHandling_1.AppError("Key query parameter is required", 400);
        }
        await (0, s3_service_1.deleteFile)({ Key });
        return {
            message: "File deleted successfully",
            statusCode: 200
        };
    });
    deleteMultipleFiles = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { urls, Quiet } = req.body;
        await (0, s3_service_1.deleteFiles)({ urls, Quiet });
        return {
            message: "Files deleted successfully",
            statusCode: 200
        };
    });
    deleteFolder = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { path = `users/${req.user._id}` } = req.query;
        await (0, s3_service_1.deleteFolderByPrefix)({ path });
        return {
            message: "Folder deleted successfully",
            statusCode: 200
        };
    });
    freezeAccount = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { userId } = req.params;
        if (userId && userId !== req.user._id.toString() && req.user.role !== user_enum_1.RoleEnum.admin) {
            throw new globalErrorHandling_1.AppError("Not authorized to freeze this account", 403);
        }
        const targetId = userId || req.user._id;
        const user = await this._userRepo.findOneAndUpdate({
            filter: { _id: targetId },
            update: {
                deletedAt: new Date(),
                deletedBy: req.user._id,
                changeCredentialsAt: new Date(),
                $unset: { restoredAt: "", restoredBy: "" }
            }
        });
        if (!user) {
            throw new globalErrorHandling_1.AppError("User not found", 404);
        }
        return {
            message: "Account frozen successfully",
            statusCode: 200
        };
    });
    restoreAccount = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { userId } = req.params;
        const frozenUser = await this._userRepo.findOne({
            filter: {
                _id: userId,
                paranoid: false,
                deletedAt: { $exists: true }
            }
        });
        if (!frozenUser) {
            throw new globalErrorHandling_1.AppError("Frozen account not found", 404);
        }
        if (req.user.role !== user_enum_1.RoleEnum.admin &&
            frozenUser.deletedBy?.toString() !== req.user._id.toString()) {
            throw new globalErrorHandling_1.AppError("Not authorized to restore this account", 403);
        }
        const user = await this._userRepo.findOneAndUpdate({
            filter: {
                _id: userId,
                paranoid: false,
                deletedAt: { $exists: true }
            },
            update: {
                restoredAt: new Date(),
                restoredBy: req.user._id,
                $unset: { deletedAt: "", deletedBy: "" }
            }
        });
        return {
            message: "Account restored successfully",
            statusCode: 200,
            data: { user }
        };
    });
    hardDeleteAccount = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { userId } = req.params;
        if (userId && userId !== req.user._id.toString() && req.user.role !== user_enum_1.RoleEnum.admin) {
            throw new globalErrorHandling_1.AppError("Not authorized to permanently delete this account", 403);
        }
        const targetId = userId || req.user._id;
        const deleted = await this._userRepo.findOneAndDelete({
            filter: {
                _id: targetId,
                paranoid: false
            }
        });
        if (!deleted) {
            throw new globalErrorHandling_1.AppError("User not found", 404);
        }
        return {
            message: "Account permanently deleted",
            statusCode: 200
        };
    });
}
exports.default = new UserService();
