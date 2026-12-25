"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_crypto_1 = require("node:crypto");
const mongoose_1 = require("mongoose");
const comment_repository_1 = require("../../DB/repositories/comment.repository");
const post_repository_1 = require("../../DB/repositories/post.repository");
const user_repository_1 = require("../../DB/repositories/user.repository");
const notification_repository_1 = require("../../DB/repositories/notification.repository");
const success_response_1 = require("../../common/utils/success.response");
const globalErrorHandling_1 = require("../../common/utils/globalErrorHandling");
const post_enum_1 = require("../../common/enum/post.enum");
const post_avaliability_1 = require("../posts/post.avaliability");
const s3_service_1 = require("../../common/service/s3.service");
const email_event_1 = require("../../common/events/email.event");
const event_enum_1 = require("../../common/enum/event.enum");
const user_enum_1 = require("../../common/enum/user.enum");
class CommentService {
    _commentRepo = new comment_repository_1.CommentRepository();
    _postRepo = new post_repository_1.PostRepository();
    _userRepo = new user_repository_1.UserRepository();
    _notificationRepo = new notification_repository_1.NotificationRepository();
    s3Service = new s3_service_1.S3Service();
    constructor() {
    }
    createComment = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { content, onModel, tags } = req.body;
        const { postId, commentId } = req.params;
        let doc = null;
        if (onModel == post_enum_1.OnModelEnum.Comment && commentId) {
            const comment = await this._commentRepo.findOne({
                filter: {
                    _id: commentId,
                    refId: mongoose_1.Types.ObjectId.createFromHexString(postId)
                },
                options: {
                    populate: [
                        {
                            path: "refId",
                            match: {
                                $or: [...(0, post_avaliability_1.PostAvailability)(req)],
                                allowComment: post_enum_1.AllowEnum.allow
                            }
                        }
                    ]
                }
            });
            if (!comment?.refId)
                throw new globalErrorHandling_1.AppError("comment not found ");
            doc = comment;
        }
        else if (onModel == post_enum_1.OnModelEnum.Post && !commentId) {
            const post = await this._postRepo.findOne({
                filter: {
                    _id: postId,
                    $or: [...(0, post_avaliability_1.PostAvailability)(req)],
                    allowComment: post_enum_1.AllowEnum.allow
                }
            });
            if (!post)
                throw new globalErrorHandling_1.AppError("post not found");
            doc = post;
        }
        else {
            throw new globalErrorHandling_1.AppError("invalid onModel or commentId");
        }
        let fcmTokens = [];
        let mentions = [];
        if (tags?.length) {
            const users = await this._userRepo.find({
                filter: {
                    _id: { $in: tags }
                }
            });
            if (users.length !== tags.length) {
                throw new globalErrorHandling_1.AppError("Some mentioned users not found", 404);
            }
            users.forEach((user) => {
                mentions.push(user._id);
                if (user.fcmToken) {
                    fcmTokens.push(user.fcmToken);
                }
            });
        }
        const folderId = (0, node_crypto_1.randomUUID)();
        let keys = [];
        if (req.files?.length) {
            keys = await this.s3Service.uploadFiles({
                files: req.files,
                path: `users/${req.user._id}/posts/${folderId}`
            });
        }
        const newComment = await this._commentRepo.create({
            content,
            attachments: keys,
            folderId,
            createdBy: req.user._id,
            refId: doc._id,
            onModel,
            tags: mentions
        });
        if (!newComment) {
            if (keys.length) {
                await this.s3Service.deleteFiles({ urls: keys });
            }
            throw new globalErrorHandling_1.AppError("Failed to create comment", 500);
        }
        if (doc.createdBy.toString() !== req.user._id.toString()) {
            const targetOwner = await this._userRepo.findById({ id: doc.createdBy });
            email_event_1.eventEmitter.emit(event_enum_1.EventEnum.sendNotification, {
                recipient_id: doc.createdBy,
                sender_id: req.user._id,
                type: onModel == post_enum_1.OnModelEnum.Comment ? event_enum_1.NotificationTypeEnum.reply : event_enum_1.NotificationTypeEnum.comment,
                target_id: newComment._id,
                token: targetOwner?.fcmToken,
                title: onModel == post_enum_1.OnModelEnum.Comment ? "New Reply" : "New Comment",
                body: onModel == post_enum_1.OnModelEnum.Comment
                    ? `${req.user.fName} ${req.user.lName} replied to your comment`
                    : `${req.user.fName} ${req.user.lName} commented on your post`,
                data: { postId, commentId: newComment._id.toString() }
            });
        }
        if (mentions.length) {
            email_event_1.eventEmitter.emit(event_enum_1.EventEnum.sendNotification, {
                recipient_ids: mentions,
                sender_id: req.user._id,
                type: event_enum_1.NotificationTypeEnum.mention,
                target_id: newComment._id,
                tokens: fcmTokens,
                title: "New Mention in Comment",
                body: `${req.user.fName} ${req.user.lName} mentioned you in a comment`,
                data: { postId, commentId: newComment._id.toString() }
            });
        }
        return {
            message: "Comment created successfully",
            statusCode: 201,
            data: { comment: newComment }
        };
    });
    getPostComments = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { postId } = req.params;
        const { page = 1, limit = 10 } = req.query;
        const post = await this._postRepo.findOne({
            filter: {
                _id: postId,
                $or: [...(0, post_avaliability_1.PostAvailability)(req)]
            }
        });
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found or unauthorized", 404);
        }
        const { data, meta } = await this._commentRepo.paginate({
            page,
            limit,
            search: {
                refId: post._id,
                onModel: post_enum_1.OnModelEnum.Post
            },
            options: {
                sort: { createdAt: -1 },
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    {
                        path: "replies",
                        match: { onModel: post_enum_1.OnModelEnum.Comment },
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
            statusCode: 200,
            meta,
            data
        };
    });
    getCommentReplies = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { commentId } = req.params;
        const { page = 1, limit = 10 } = req.query;
        const parentComment = await this._commentRepo.findOne({
            filter: { _id: commentId }
        });
        if (!parentComment) {
            throw new globalErrorHandling_1.AppError("Comment not found", 404);
        }
        const post = await this.resolveRootPost(parentComment, req);
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found or unauthorized", 404);
        }
        const { data, meta } = await this._commentRepo.paginate({
            page,
            limit,
            search: {
                refId: parentComment._id,
                onModel: post_enum_1.OnModelEnum.Comment
            },
            options: {
                sort: { createdAt: 1 },
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    {
                        path: "replies",
                        match: { onModel: post_enum_1.OnModelEnum.Comment },
                        populate: [{ path: "createdBy", select: "fName lName userName profileImage" }]
                    }
                ]
            }
        });
        return {
            statusCode: 200,
            meta,
            data
        };
    });
    getSingleComment = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { commentId } = req.params;
        const comment = await this._commentRepo.findOne({
            filter: { _id: commentId },
            options: {
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    {
                        path: "replies",
                        match: { onModel: post_enum_1.OnModelEnum.Comment },
                        populate: [{ path: "createdBy", select: "fName lName userName profileImage" }]
                    }
                ]
            }
        });
        if (!comment) {
            throw new globalErrorHandling_1.AppError("Comment not found", 404);
        }
        const post = await this.resolveRootPost(comment, req);
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found or unauthorized", 404);
        }
        return {
            statusCode: 200,
            data: { comment }
        };
    });
    updateComment = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { commentId } = req.params;
        const { content, removedAttachments = [], tags = [], removedTags = [] } = req.body;
        const comment = await this._commentRepo.findOne({
            filter: { _id: commentId }
        });
        if (!comment) {
            throw new globalErrorHandling_1.AppError("Comment not found", 404);
        }
        if (comment.createdBy.toString() !== req.user._id.toString()) {
            throw new globalErrorHandling_1.AppError("Only the comment owner can update this comment", 403);
        }
        const post = await this.resolveRootPost(comment, req);
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found or unauthorized", 404);
        }
        if (tags.length) {
            const users = await this._userRepo.find({
                filter: { _id: { $in: tags.map((id) => new mongoose_1.Types.ObjectId(id)) } }
            });
            if (users.length !== tags.length) {
                throw new globalErrorHandling_1.AppError("One or more tagged users do not exist", 404);
            }
        }
        const folderId = comment.folderId || (0, node_crypto_1.randomUUID)();
        const files = req.files || [];
        let uploadedAttachments = [];
        if (files.length) {
            uploadedAttachments = await this.s3Service.uploadFiles({
                files,
                path: `users/${req.user._id}/posts/${folderId}`
            });
        }
        const currentAttachments = (comment.attachments || []).filter((item) => !removedAttachments.includes(item));
        const finalAttachments = [...currentAttachments, ...uploadedAttachments];
        const currentTagIds = (comment.tags || [])
            .map((id) => id.toString())
            .filter((id) => !removedTags.includes(id));
        const mergedTagIds = [...new Set([...currentTagIds, ...tags])].map((id) => new mongoose_1.Types.ObjectId(id));
        const nextContent = content !== undefined ? content : comment.content;
        if (!nextContent && finalAttachments.length === 0) {
            if (uploadedAttachments.length) {
                await this.s3Service.deleteFiles({ urls: uploadedAttachments });
            }
            throw new globalErrorHandling_1.AppError("Comment cannot be empty without content or attachments", 400);
        }
        const updatedComment = await this._commentRepo.findOneAndUpdate({
            filter: { _id: comment._id },
            update: {
                ...(content !== undefined ? { content } : {}),
                folderId,
                attachments: finalAttachments,
                tags: mergedTagIds
            },
            options: { new: true }
        });
        if (removedAttachments.length) {
            await this.s3Service.deleteFiles({ urls: removedAttachments });
        }
        return {
            message: "Comment updated successfully",
            statusCode: 200,
            data: { comment: updatedComment }
        };
    });
    freezeComment = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { commentId } = req.params;
        const comment = await this._commentRepo.findOne({
            filter: { _id: commentId }
        });
        if (!comment) {
            throw new globalErrorHandling_1.AppError("Comment not found", 404);
        }
        const post = await this.resolveRootPost(comment, undefined, true);
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found", 404);
        }
        const isCommentOwner = comment.createdBy.toString() === req.user._id.toString();
        const isPostOwner = post.createdBy.toString() === req.user._id.toString();
        const isAdmin = req.user.role === user_enum_1.RoleEnum.admin;
        if (!isCommentOwner && !isPostOwner && !isAdmin) {
            throw new globalErrorHandling_1.AppError("Only the comment owner or the post owner can freeze this comment", 403);
        }
        const frozenComment = await this._commentRepo.findOneAndUpdate({
            filter: { _id: comment._id },
            update: {
                deletedAt: new Date(),
                deletedBy: req.user._id,
                $unset: { restoredAt: "", restoredBy: "" }
            },
            options: { new: true }
        });
        return {
            message: "Comment frozen successfully",
            statusCode: 200,
            data: { comment: frozenComment }
        };
    });
    restoreComment = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { commentId } = req.params;
        const frozenComment = await this._commentRepo.findOne({
            filter: {
                _id: commentId,
                paranoid: false,
                deletedAt: { $exists: true }
            }
        });
        if (!frozenComment) {
            throw new globalErrorHandling_1.AppError("Frozen comment not found", 404);
        }
        const post = await this.resolveRootPost(frozenComment, undefined, true);
        if (!post || post.deletedAt) {
            throw new globalErrorHandling_1.AppError("Parent post is not active or not found", 400);
        }
        const canRestore = req.user.role === user_enum_1.RoleEnum.admin ||
            frozenComment.deletedBy?.toString() === req.user._id.toString() ||
            (!frozenComment.deletedBy && frozenComment.createdBy.toString() === req.user._id.toString());
        if (!canRestore) {
            throw new globalErrorHandling_1.AppError("Not authorized to restore this comment", 403);
        }
        const comment = await this._commentRepo.findOneAndUpdate({
            filter: {
                _id: commentId,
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
            message: "Comment restored successfully",
            statusCode: 200,
            data: { comment }
        };
    });
    deleteComment = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { commentId } = req.params;
        const comment = await this._commentRepo.findOne({
            filter: { _id: commentId, paranoid: false }
        });
        if (!comment) {
            throw new globalErrorHandling_1.AppError("Comment not found", 404);
        }
        const post = await this.resolveRootPost(comment, undefined, true);
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found", 404);
        }
        const isCommentOwner = comment.createdBy.toString() === req.user._id.toString();
        const isPostOwner = post.createdBy.toString() === req.user._id.toString();
        const isAdmin = req.user.role === user_enum_1.RoleEnum.admin;
        if (!isCommentOwner && !isPostOwner && !isAdmin) {
            throw new globalErrorHandling_1.AppError("Only the comment owner or the post owner can delete this comment", 403);
        }
        await this._commentRepo.findOneAndDelete({
            filter: { _id: comment._id, paranoid: false }
        });
        return {
            message: "Comment deleted successfully",
            statusCode: 200
        };
    });
    likeComment = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { commentId } = req.params;
        const { flag } = req.query;
        const existingComment = await this._commentRepo.findOne({
            filter: { _id: commentId }
        });
        if (!existingComment) {
            throw new globalErrorHandling_1.AppError("Comment not found", 404);
        }
        const post = await this.resolveRootPost(existingComment, req);
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found or unauthorized", 404);
        }
        let updateQuery = {
            $addToSet: { likes: req.user._id }
        };
        if (flag == "disLike") {
            updateQuery = {
                $pull: { likes: req.user._id }
            };
        }
        const comment = await this._commentRepo.findOneAndUpdate({
            filter: { _id: existingComment._id },
            update: updateQuery,
            options: { new: true }
        });
        if (flag !== "disLike" && existingComment.createdBy.toString() !== req.user._id.toString()) {
            const commentOwner = await this._userRepo.findById({ id: existingComment.createdBy });
            email_event_1.eventEmitter.emit(event_enum_1.EventEnum.sendNotification, {
                recipient_id: existingComment.createdBy,
                sender_id: req.user._id,
                type: event_enum_1.NotificationTypeEnum.like,
                target_id: existingComment._id,
                token: commentOwner?.fcmToken,
                title: "New Comment Like",
                body: `${req.user.fName} ${req.user.lName} liked your comment`,
                data: { postId: post._id.toString(), commentId: existingComment._id.toString() }
            });
        }
        return {
            statusCode: 200,
            data: { comment }
        };
    });
    collectDescendantReplies = async (rootCommentId) => {
        const collected = [];
        let frontier = [rootCommentId];
        while (frontier.length > 0) {
            const children = await this._commentRepo.find({
                filter: {
                    refId: { $in: frontier },
                    onModel: post_enum_1.OnModelEnum.Comment
                }
            });
            if (!children.length)
                break;
            collected.push(...children);
            frontier = children.map((child) => child._id);
        }
        return collected;
    };
    resolveRootPost = async (comment, req, includeFrozen = false) => {
        let current = comment;
        let depth = 0;
        while (current && current.onModel === post_enum_1.OnModelEnum.Comment && depth < 20) {
            current = await this._commentRepo.findOne({
                filter: {
                    _id: current.refId,
                    ...(includeFrozen ? { paranoid: false } : {})
                }
            });
            depth++;
        }
        const postId = current?.onModel === post_enum_1.OnModelEnum.Post ? current.refId : undefined;
        if (!postId)
            return null;
        return this._postRepo.findOne({
            filter: {
                _id: postId,
                ...(includeFrozen ? { paranoid: false } : {}),
                ...(req ? { $or: [...(0, post_avaliability_1.PostAvailability)(req)] } : {})
            }
        });
    };
}
exports.default = new CommentService();
