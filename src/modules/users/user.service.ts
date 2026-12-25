import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";
import type { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { UserRepository } from "../../DB/repositories/user.repository";
import { PostRepository } from "../../DB/repositories/post.repository";
import { successResponse } from "../../common/utils/success.response";
import { AppError } from "../../common/utils/globalErrorHandling";
import { Decrypt, Encrypt } from "../../common/security/encryption";
import { CompareHash, GenerateHash } from "../../common/security/hash";
import { RoleEnum } from "../../common/enum/user.enum";
import { PostAvailability } from "../posts/post.avaliability";
import { eventEmitter } from "../../common/events/email.event";
import { EventEnum } from "../../common/enum/event.enum";
import { NotificationTypeEnum } from "../../common/enum/notification.enum";
import {
    createGetFilePresignedUrl,
    createUploadFilePresignedUrl,
    deleteFile,
    deleteFiles,
    deleteFolderByPrefix,
    getFile,
    listFiles,
    uploadFile,
    uploadFiles,
    uploadLargeFile
} from "../../common/service/s3.service";

class UserService {
    private _userRepo = new UserRepository();
    private _postRepo = new PostRepository();

    getProfile = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const userObj = req.user.toObject() as unknown as Record<string, unknown>;
        delete userObj.password;
        delete userObj.otp;
        if (typeof userObj.phone === "string") {
            userObj.phone = Decrypt(userObj.phone);
        }

        return {
            statusCode: 200,
            data: { user: userObj }
        };
    });

    getPublicProfile = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { userId } = req.params as { userId: string };

        const user = await this._userRepo.findOne({
            filter: { _id: userId },
            select: "fName lName userName gender profileImage coverImages friends createdAt",
            options: {
                populate: [{ path: "friends", select: "fName lName userName profileImage" }]
            }
        });

        if (!user) {
            throw new AppError("User not found", 404);
        }

        const posts = await this._postRepo.find({
            filter: {
                createdBy: user._id,
                $or: [...PostAvailability(req)]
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

    toggleFriend = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { userId } = req.params as { userId: string };

        if (userId === req.user._id.toString()) {
            throw new AppError("You cannot add yourself as a friend", 400);
        }

        const targetUser = await this._userRepo.findOne({
            filter: { _id: userId }
        });

        if (!targetUser) {
            throw new AppError("Target user not found", 404);
        }

        const isAlreadyFriend = (req.user.friends || []).some(
            (friendId) => friendId.toString() === userId
        );

        const targetObjectId = new Types.ObjectId(userId);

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

        eventEmitter.emit(EventEnum.sendNotification, {
            recipient_id: targetUser._id,
            sender_id: req.user._id,
            type: NotificationTypeEnum.friend,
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

    updateProfile = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const updateData = { ...req.body };
        if (updateData.phone) {
            updateData.phone = Encrypt(updateData.phone);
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

    updatePassword = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { oldPassword, newPassword } = req.body;

        const isMatch = await CompareHash(oldPassword, req.user.password);
        if (!isMatch) {
            throw new AppError("Old password is incorrect", 400);
        }

        const hashedPassword = await GenerateHash(newPassword);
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

    saveFcmToken = successResponse(async (req: Request, res: Response, next: NextFunction) => {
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

    uploadProfileImage = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        if (!req.file) {
            throw new AppError("File is required", 400);
        }

        const oldImage = req.user.profileImage;
        const Key = await uploadFile({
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
            await deleteFile({ Key: oldImage });
        }

        return {
            message: "Profile image uploaded successfully",
            statusCode: 200,
            data: { Key }
        };
    });

    uploadLargeMedia = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        if (!req.file) {
            throw new AppError("File is required", 400);
        }

        const Key = await uploadLargeFile({
            file: req.file,
            path: `users/${req.user._id}/large`
        });

        return {
            message: "Large file uploaded successfully",
            statusCode: 200,
            data: { Key }
        };
    });

    uploadProfileImagePresigned = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { originalname, ContentType } = req.body;

        const { url, Key } = await createUploadFilePresignedUrl({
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

    uploadCoverImages = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const files = req.files as Express.Multer.File[];
        if (!files?.length) {
            throw new AppError("Cover images are required", 400);
        }

        const urls = await uploadFiles({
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

    getFileStream = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { downloadName } = req.query as { downloadName?: string };
        const rawPath = req.params.path;
        const Key = Array.isArray(rawPath) ? rawPath.join("/") : rawPath;

        if (!Key) {
            throw new AppError("File key is required", 400);
        }

        const response = await getFile({ Key });
        if (!response.Body) {
            throw new AppError("File not found", 404);
        }

        res.setHeader("Content-Type", response.ContentType || "application/octet-stream");
        if (downloadName) {
            res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`);
        }

        await pipeline(response.Body as Readable, res);
    });

    getFilePresigned = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { Key, downloadName } = req.query as { Key?: string; downloadName?: string };
        if (!Key) {
            throw new AppError("Key query parameter is required", 400);
        }

        const url = await createGetFilePresignedUrl({
            Key,
            downloadName
        });

        return {
            statusCode: 200,
            data: { url }
        };
    });

    getFilesList = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { path = `users/${req.user._id}` } = req.query as { path?: string };
        const result = await listFiles({ path });

        return {
            statusCode: 200,
            data: { files: result.Contents }
        };
    });

    deleteSingleFile = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { Key } = req.query as { Key?: string };
        if (!Key) {
            throw new AppError("Key query parameter is required", 400);
        }

        await deleteFile({ Key });

        return {
            message: "File deleted successfully",
            statusCode: 200
        };
    });

    deleteMultipleFiles = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { urls, Quiet } = req.body;
        await deleteFiles({ urls, Quiet });

        return {
            message: "Files deleted successfully",
            statusCode: 200
        };
    });

    deleteFolder = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { path = `users/${req.user._id}` } = req.query as { path?: string };
        await deleteFolderByPrefix({ path });

        return {
            message: "Folder deleted successfully",
            statusCode: 200
        };
    });

    freezeAccount = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { userId } = req.params as { userId?: string };

        if (userId && userId !== req.user._id.toString() && req.user.role !== RoleEnum.admin) {
            throw new AppError("Not authorized to freeze this account", 403);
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
            throw new AppError("User not found", 404);
        }

        return {
            message: "Account frozen successfully",
            statusCode: 200
        };
    });

    restoreAccount = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { userId } = req.params as { userId: string };

        const frozenUser = await this._userRepo.findOne({
            filter: {
                _id: userId,
                paranoid: false,
                deletedAt: { $exists: true }
            }
        });

        if (!frozenUser) {
            throw new AppError("Frozen account not found", 404);
        }

        if (
            req.user.role !== RoleEnum.admin &&
            frozenUser.deletedBy?.toString() !== req.user._id.toString()
        ) {
            throw new AppError("Not authorized to restore this account", 403);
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

    hardDeleteAccount = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { userId } = req.params as { userId?: string };

        if (userId && userId !== req.user._id.toString() && req.user.role !== RoleEnum.admin) {
            throw new AppError("Not authorized to permanently delete this account", 403);
        }

        const targetId = userId || req.user._id;
        const deleted = await this._userRepo.findOneAndDelete({
            filter: {
                _id: targetId,
                paranoid: false
            }
        });

        if (!deleted) {
            throw new AppError("User not found", 404);
        }

        return {
            message: "Account permanently deleted",
            statusCode: 200
        };
    });
}

export default new UserService();
