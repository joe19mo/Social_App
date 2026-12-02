"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = require("mongoose");
const uuid_1 = require("uuid");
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
const notification_enum_1 = require("../../common/enum/notification.enum");
class CommentService {
    _commentRepo = new comment_repository_1.CommentRepository();
    _postRepo = new post_repository_1.PostRepository();
    _userRepo = new user_repository_1.UserRepository();
    _notificationRepo = new notification_repository_1.NotificationRepository();
    createComment = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { postId } = req.params;
        const { content, commentId, tags } = req.body;
        const post = await this._postRepo.findOne({
            filter: {
                _id: postId,
                $or: [...(0, post_avaliability_1.PostAvailability)(req)]
            }
        });
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found or unauthorized", 404);
        }
        if (post.allowComment === post_enum_1.AllowEnum.deny) {
            throw new globalErrorHandling_1.AppError("Comments are disabled for this post", 403);
        }
        let parentCommentAuthorId;
        if (commentId) {
            const parentComment = await this._commentRepo.findOne({
                filter: { _id: commentId, postId: post._id }
            });
            if (!parentComment) {
                throw new globalErrorHandling_1.AppError("Parent comment not found on this post", 404);
            }
            parentCommentAuthorId = parentComment.createdBy;
        }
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
                path: `users/${post.createdBy.toString()}/posts/${post.folderId}/comments/${folderId}`
            });
        }
        try {
            const comment = await this._commentRepo.create({
                content,
                attachments,
                folderId,
                createdBy: req.user._id,
                postId: post._id,
                ...(commentId ? { commentId: new mongoose_1.Types.ObjectId(commentId) } : {}),
                tags: tags?.map((id) => new mongoose_1.Types.ObjectId(id))
            });
            if (parentCommentAuthorId && parentCommentAuthorId.toString() !== req.user._id.toString()) {
                const parentAuthor = await this._userRepo.findById({ id: parentCommentAuthorId });
                email_event_1.eventEmitter.emit(event_enum_1.EventEnum.sendNotification, {
                    recipient_id: parentCommentAuthorId,
                    sender_id: req.user._id,
                    type: notification_enum_1.NotificationTypeEnum.reply,
                    target_id: comment._id,
                    token: parentAuthor?.fcmToken,
                    title: "New Reply",
                    body: `${req.user.fName} ${req.user.lName} replied to your comment`,
                    data: { postId: post._id.toString(), commentId: comment._id.toString() }
                });
            }
            else if (post.createdBy.toString() !== req.user._id.toString()) {
                const postOwner = await this._userRepo.findById({ id: post.createdBy });
                email_event_1.eventEmitter.emit(event_enum_1.EventEnum.sendNotification, {
                    recipient_id: post.createdBy,
                    sender_id: req.user._id,
                    type: notification_enum_1.NotificationTypeEnum.comment,
                    target_id: comment._id,
                    token: postOwner?.fcmToken,
                    title: "New Comment",
                    body: `${req.user.fName} ${req.user.lName} commented on your post`,
                    data: { postId: post._id.toString(), commentId: comment._id.toString() }
                });
            }
            if (taggedRecipientIds.length) {
                email_event_1.eventEmitter.emit(event_enum_1.EventEnum.sendNotification, {
                    recipient_ids: taggedRecipientIds,
                    sender_id: req.user._id,
                    type: notification_enum_1.NotificationTypeEnum.mention,
                    target_id: comment._id,
                    tokens: taggedUsersTokens,
                    title: "New Mention in Comment",
                    body: `${req.user.fName} ${req.user.lName} mentioned you in a comment`,
                    data: { postId: post._id.toString(), commentId: comment._id.toString() }
                });
            }
            return {
                message: "Comment created successfully",
                statusCode: 201,
                data: { comment }
            };
        }
        catch (error) {
            if (attachments.length) {
                await (0, s3_service_1.deleteFiles)({ urls: attachments });
            }
            throw error;
        }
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
                postId: post._id
            },
            options: {
                sort: { createdAt: -1 },
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    { path: "replies" }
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
        const { postId, commentId } = req.params;
        const comment = await this._commentRepo.findOne({
            filter: {
                _id: commentId,
                ...(postId ? { postId: new mongoose_1.Types.ObjectId(postId) } : {})
            },
            options: {
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    { path: "replies" }
                ]
            }
        });
        if (!comment) {
            throw new globalErrorHandling_1.AppError("Comment not found", 404);
        }
        const post = await this._postRepo.findOne({
            filter: {
                _id: comment.postId,
                $or: [...(0, post_avaliability_1.PostAvailability)(req)]
            }
        });
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found or unauthorized", 404);
        }
        return {
            statusCode: 200,
            data: { comment }
        };
    });
    updateComment = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { postId, commentId } = req.params;
        const { content, removedAttachments = [], tags = [], removedTags = [] } = req.body;
        const comment = await this._commentRepo.findOne({
            filter: {
                _id: commentId,
                ...(postId ? { postId: new mongoose_1.Types.ObjectId(postId) } : {})
            }
        });
        if (!comment) {
            throw new globalErrorHandling_1.AppError("Comment not found", 404);
        }
        if (comment.createdBy.toString() !== req.user._id.toString()) {
            throw new globalErrorHandling_1.AppError("Only the comment owner can update this comment", 403);
        }
        const post = await this._postRepo.findOne({
            filter: {
                _id: comment.postId,
                $or: [...(0, post_avaliability_1.PostAvailability)(req)]
            }
        });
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
        const folderId = comment.folderId || (0, uuid_1.v4)();
        const files = req.files || [];
        let uploadedAttachments = [];
        if (files.length) {
            uploadedAttachments = await (0, s3_service_1.uploadFiles)({
                files,
                path: `users/${post.createdBy.toString()}/posts/${post.folderId}/comments/${folderId}`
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
                await (0, s3_service_1.deleteFiles)({ urls: uploadedAttachments });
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
            await (0, s3_service_1.deleteFiles)({ urls: removedAttachments });
        }
        return {
            message: "Comment updated successfully",
            statusCode: 200,
            data: { comment: updatedComment }
        };
    });
    deleteComment = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { postId, commentId } = req.params;
        const comment = await this._commentRepo.findOne({
            filter: {
                _id: commentId,
                ...(postId ? { postId: new mongoose_1.Types.ObjectId(postId) } : {})
            }
        });
        if (!comment) {
            throw new globalErrorHandling_1.AppError("Comment not found", 404);
        }
        const post = await this._postRepo.findOne({
            filter: { _id: comment.postId }
        });
        if (!post) {
            throw new globalErrorHandling_1.AppError("Post not found", 404);
        }
        const isCommentOwner = comment.createdBy.toString() === req.user._id.toString();
        const isPostOwner = post.createdBy.toString() === req.user._id.toString();
        if (!isCommentOwner && !isPostOwner) {
            throw new globalErrorHandling_1.AppError("Only the comment owner or the post owner can delete this comment", 403);
        }
        const replies = await this._commentRepo.find({
            filter: { commentId: comment._id }
        });
        const replyAttachmentUrls = replies.flatMap((reply) => reply.attachments || []);
        if (replyAttachmentUrls.length) {
            await (0, s3_service_1.deleteFiles)({ urls: replyAttachmentUrls });
        }
        if (replies.length) {
            await this._commentRepo.deleteMany({
                filter: { commentId: comment._id }
            });
        }
        const replyIds = replies.map((reply) => reply._id);
        await this._notificationRepo.deleteMany({
            filter: { target_id: { $in: [comment._id, ...replyIds] } }
        });
        await this._commentRepo.findOneAndDelete({
            filter: { _id: comment._id }
        });
        return {
            message: "Comment deleted successfully",
            statusCode: 200
        };
    });
    likeComment = (0, success_response_1.successResponse)(async (req, res, next) => {
        const { postId, commentId } = req.params;
        const { flag } = req.query;
        const existingComment = await this._commentRepo.findOne({
            filter: {
                _id: commentId,
                ...(postId ? { postId: new mongoose_1.Types.ObjectId(postId) } : {})
            }
        });
        if (!existingComment) {
            throw new globalErrorHandling_1.AppError("Comment not found", 404);
        }
        const post = await this._postRepo.findOne({
            filter: {
                _id: existingComment.postId,
                $or: [...(0, post_avaliability_1.PostAvailability)(req)]
            }
        });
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
                type: notification_enum_1.NotificationTypeEnum.like,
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
}
exports.default = new CommentService();
