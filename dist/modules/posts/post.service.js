"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = require("mongoose");
const uuid_1 = require("uuid");
const post_repository_1 = require("../../DB/repositories/post.repository");
const user_repository_1 = require("../../DB/repositories/user.repository");
const comment_repository_1 = require("../../DB/repositories/comment.repository");
const notification_repository_1 = require("../../DB/repositories/notification.repository");
const success_response_1 = require("../../common/utils/success.response");
const globalErrorHandling_1 = require("../../common/utils/globalErrorHandling");
const s3_service_1 = require("../../common/service/s3.service");
const post_enum_1 = require("../../common/enum/post.enum");
const post_avaliability_1 = require("./post.avaliability");
const email_event_1 = require("../../common/events/email.event");
const event_enum_1 = require("../../common/enum/event.enum");
const notification_enum_1 = require("../../common/enum/notification.enum");
const user_enum_1 = require("../../common/enum/user.enum");
class POstService {
    _postRepo = new post_repository_1.PostRepository();
    _userRepo = new user_repository_1.UserRepository();
    _commentRepo = new comment_repository_1.CommentRepository();
    _notificationRepo = new notification_repository_1.NotificationRepository();
    createPost = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { content, allowComment, availability, tags } = req.body;
        let taggedRecipientIds = [];
        let taggedUsersTokens = [];
        if (tags?.length) {
            const users = await this._userRepo.find({
                filter: { _id: { $in: tags.map((id) => new mongoose_1.Types.ObjectId(id)) } }
            });
            if (users.length !== tags.length) {
                throw new globalErrorHandling_1.AppError("One or more tagged users do not exist", 404);
            }
            const otherUsers = users.filter((u) => u._id.toString() !== req.user._id.toString());
            taggedRecipientIds = otherUsers.map((u) => u._id);
            taggedUsersTokens = otherUsers
                .filter((u) => Boolean(u.fcmToken))
                .map((u) => u.fcmToken);
        }
        const folderId = (0, uuid_1.v4)();
        const files = req.files || [];
        let attachments = [];
        if (files.length) {
            attachments = await (0, s3_service_1.uploadFiles)({
                files,
                path: `users/${req.user._id}/posts/${folderId}`
            });
        }
        try {
            const post = await this._postRepo.create({
                content,
                attachments,
                folderId,
                createdBy: req.user._id,
                allowComment,
                availability,
                tags: tags?.map((id) => new mongoose_1.Types.ObjectId(id))
            });
            if (taggedRecipientIds.length) {
                email_event_1.eventEmitter.emit(event_enum_1.EventEnum.sendNotification, {
                    recipient_ids: taggedRecipientIds,
                    sender_id: req.user._id,
                    type: notification_enum_1.NotificationTypeEnum.mention,
                    target_id: post._id,
                    tokens: taggedUsersTokens,
                    title: "New Mention",
                    body: `${req.user.fName} ${req.user.lName} tagged you in a post`,
                    data: { postId: post._id.toString() }
                });
            }
            return {
                message: "Post created successfully",
                statusCode: 201,
                data: { post }
            };
        }
        catch (error) {
            if (attachments.length) {
                await (0, s3_service_1.deleteFiles)({ urls: attachments });
            }
            throw error;
        }
    });
    updatePost = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { postId } = req.params;
        const { content, allowComment, availability, removedAttachments = [], tags = [], removedTags = [] } = req.body;
        const post = await this._postRepo.findOne({
            filter: { _id: postId }
        });
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found", 404);
        }
        if (post.createdBy.toString() !== req.user._id.toString()) {
            throw new globalErrorHandling_1.AppError("Only the post owner can update this post", 403);
        }
        if (tags.length) {
            const users = await this._userRepo.find({
                filter: { _id: { $in: tags.map((id) => new mongoose_1.Types.ObjectId(id)) } }
            });
            if (users.length !== tags.length) {
                throw new globalErrorHandling_1.AppError("One or more tagged users do not exist", 404);
            }
        }
        const files = req.files || [];
        let uploadedAttachments = [];
        if (files.length) {
            uploadedAttachments = await (0, s3_service_1.uploadFiles)({
                files,
                path: `users/${req.user._id}/posts/${post.folderId}`
            });
        }
        const currentAttachments = (post.attachments || []).filter((item) => !removedAttachments.includes(item));
        const finalAttachments = [...currentAttachments, ...uploadedAttachments];
        const currentTagIds = (post.tags || [])
            .map((id) => id.toString())
            .filter((id) => !removedTags.includes(id));
        const mergedTagIds = [...new Set([...currentTagIds, ...tags])].map((id) => new mongoose_1.Types.ObjectId(id));
        const nextContent = content !== undefined ? content : post.content;
        if (!nextContent && finalAttachments.length === 0) {
            if (uploadedAttachments.length) {
                await (0, s3_service_1.deleteFiles)({ urls: uploadedAttachments });
            }
            throw new globalErrorHandling_1.AppError("Post cannot be empty without content or attachments", 400);
        }
        const updatedPost = await this._postRepo.findOneAndUpdate({
            filter: { _id: post._id },
            update: {
                ...(content !== undefined ? { content } : {}),
                ...(allowComment !== undefined ? { allowComment } : {}),
                ...(availability !== undefined ? { availability } : {}),
                attachments: finalAttachments,
                tags: mergedTagIds
            },
            options: { new: true }
        });
        if (removedAttachments.length) {
            await (0, s3_service_1.deleteFiles)({ urls: removedAttachments });
        }
        return {
            message: "Post updated successfully",
            statusCode: 200,
            data: { post: updatedPost }
        };
    });
    getPosts = (0, success_response_1.successResponse)(async (req, res, next) => {
        let { page = 1, limit = 2, mine } = req.query;
        const search = mine === "true"
            ? { createdBy: req.user._id }
            : { $or: [...(0, post_avaliability_1.PostAvailability)(req)] };
        const { data, meta } = await this._postRepo.paginate({
            limit,
            page,
            search,
            options: {
                sort: { createdAt: -1 },
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    {
                        path: "comments",
                        match: { onModel: post_enum_1.OnModelEnum.Post },
                        populate: [
                            { path: "createdBy", select: "fName lName userName profileImage" },
                            {
                                path: "replies",
                                match: { onModel: post_enum_1.OnModelEnum.Comment },
                                populate: [{ path: "createdBy", select: "fName lName userName profileImage" }]
                            }
                        ]
                    }
                ]
            }
        });
        return {
            meta,
            data,
            statusCode: 200
        };
    });
    getUserPosts = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { page = 1, limit = 10 } = req.query;
        const { data, meta } = await this._postRepo.paginate({
            limit,
            page,
            search: {
                createdBy: req.user._id
            },
            options: {
                sort: { createdAt: -1 },
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    {
                        path: "comments",
                        match: { onModel: post_enum_1.OnModelEnum.Post },
                        populate: [
                            { path: "createdBy", select: "fName lName userName profileImage" },
                            {
                                path: "replies",
                                match: { onModel: post_enum_1.OnModelEnum.Comment },
                                populate: [{ path: "createdBy", select: "fName lName userName profileImage" }]
                            }
                        ]
                    }
                ]
            }
        });
        return {
            meta,
            data,
            statusCode: 200
        };
    });
    getSinglePost = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { postId } = req.params;
        const post = await this._postRepo.findOne({
            filter: {
                _id: postId,
                $or: [...(0, post_avaliability_1.PostAvailability)(req)]
            },
            options: {
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    {
                        path: "comments",
                        match: { onModel: post_enum_1.OnModelEnum.Post },
                        populate: [
                            { path: "createdBy", select: "fName lName userName profileImage" },
                            {
                                path: "replies",
                                match: { onModel: post_enum_1.OnModelEnum.Comment },
                                populate: [{ path: "createdBy", select: "fName lName userName profileImage" }]
                            }
                        ]
                    }
                ]
            }
        });
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found or unauthorized", 404);
        }
        return {
            statusCode: 200,
            data: { post }
        };
    });
    getFrozenPosts = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { page = 1, limit = 10 } = req.query;
        const { data, meta } = await this._postRepo.paginate({
            limit,
            page,
            search: {
                ...(req.user.role === user_enum_1.RoleEnum.admin ? {} : { createdBy: req.user._id }),
                paranoid: false,
                deletedAt: { $exists: true }
            },
            options: {
                sort: { deletedAt: -1 }
            }
        });
        return {
            meta,
            data,
            statusCode: 200
        };
    });
    freezePost = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { postId } = req.params;
        const post = await this._postRepo.findOne({
            filter: { _id: postId }
        });
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found", 404);
        }
        if (post.createdBy.toString() !== req.user._id.toString() &&
            req.user.role !== user_enum_1.RoleEnum.admin) {
            throw new globalErrorHandling_1.AppError("Only the post owner or admin can freeze this post", 403);
        }
        const frozenPost = await this._postRepo.findOneAndUpdate({
            filter: { _id: post._id },
            update: {
                deletedAt: new Date(),
                deletedBy: req.user._id,
                $unset: { restoredAt: "", restoredBy: "" }
            },
            options: { new: true }
        });
        return {
            message: "Post frozen successfully",
            statusCode: 200,
            data: { post: frozenPost }
        };
    });
    restorePost = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { postId } = req.params;
        const frozenPost = await this._postRepo.findOne({
            filter: {
                _id: postId,
                paranoid: false,
                deletedAt: { $exists: true }
            }
        });
        if (!frozenPost) {
            throw new globalErrorHandling_1.AppError("Frozen post not found", 404);
        }
        const canRestore = req.user.role === user_enum_1.RoleEnum.admin ||
            frozenPost.deletedBy?.toString() === req.user._id.toString() ||
            (!frozenPost.deletedBy && frozenPost.createdBy.toString() === req.user._id.toString());
        if (!canRestore) {
            throw new globalErrorHandling_1.AppError("Not authorized to restore this post", 403);
        }
        const post = await this._postRepo.findOneAndUpdate({
            filter: {
                _id: postId,
                paranoid: false,
                deletedAt: { $exists: true }
            },
            update: {
                restoredAt: new Date(),
                restoredBy: req.user._id,
                $unset: { deletedAt: "", deletedBy: "" }
            },
            options: { new: true }
        });
        return {
            message: "Post restored successfully",
            statusCode: 200,
            data: { post }
        };
    });
    deletePost = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { postId } = req.params;
        const post = await this._postRepo.findOne({
            filter: { _id: postId, paranoid: false }
        });
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found", 404);
        }
        if (post.createdBy.toString() !== req.user._id.toString() &&
            req.user.role !== user_enum_1.RoleEnum.admin) {
            throw new globalErrorHandling_1.AppError("Only the post owner can delete this post", 403);
        }
        await this._postRepo.findOneAndDelete({
            filter: { _id: post._id, paranoid: false }
        });
        return {
            message: "Post deleted successfully",
            statusCode: 200
        };
    });
    likePost = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { postId } = req.params;
        const { flag } = req.query;
        let updateQuery = {
            $addToSet: { likes: req.user._id }
        };
        if (flag == "disLike") {
            updateQuery = {
                $pull: { likes: req.user._id }
            };
        }
        const post = await this._postRepo.findOneAndUpdate({
            filter: {
                _id: postId,
                $or: [...(0, post_avaliability_1.PostAvailability)(req)]
            },
            update: updateQuery,
            options: { new: true }
        });
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found or unauthorized", 404);
        }
        if (flag !== "disLike" && post.createdBy.toString() !== req.user._id.toString()) {
            const owner = await this._userRepo.findById({ id: post.createdBy });
            email_event_1.eventEmitter.emit(event_enum_1.EventEnum.sendNotification, {
                recipient_id: post.createdBy,
                sender_id: req.user._id,
                type: notification_enum_1.NotificationTypeEnum.like,
                target_id: post._id,
                token: owner?.fcmToken,
                title: "New Like",
                body: `${req.user.fName} ${req.user.lName} liked your post`,
                data: { postId: post._id.toString() }
            });
        }
        return {
            statusCode: 200,
            data: { post }
        };
    });
}
exports.default = new POstService();
