import type { NextFunction, Request, Response } from "express";
import { Types, type UpdateQuery } from "mongoose";
import { v4 as uuidv4 } from "uuid";
import { CommentRepository } from "../../DB/repositories/comment.repository";
import { PostRepository } from "../../DB/repositories/post.repository";
import { UserRepository } from "../../DB/repositories/user.repository";
import { NotificationRepository } from "../../DB/repositories/notification.repository";
import type { IComment } from "../../DB/models/comment.model";
import { successResponse } from "../../common/utils/success.response";
import { AppError } from "../../common/utils/globalErrorHandling";
import { AllowEnum } from "../../common/enum/post.enum";
import { PostAvailability } from "../posts/post.avaliability";
import { deleteFiles, uploadFiles } from "../../common/service/s3.service";
import { eventEmitter } from "../../common/events/email.event";
import { EventEnum } from "../../common/enum/event.enum";
import { NotificationTypeEnum } from "../../common/enum/notification.enum";

class CommentService {
    private _commentRepo = new CommentRepository();
    private _postRepo = new PostRepository();
    private _userRepo = new UserRepository();
    private _notificationRepo = new NotificationRepository();

    createComment = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { postId } = req.params as { postId: string };
        const { content, commentId, tags } = req.body as {
            content?: string;
            commentId?: string;
            tags?: string[];
        };

        const post = await this._postRepo.findOne({
            filter: {
                _id: postId,
                $or: [...PostAvailability(req)]
            }
        });

        if (!post) {
            throw new AppError("Post not found or unauthorized", 404);
        }

        if (post.allowComment === AllowEnum.deny) {
            throw new AppError("Comments are disabled for this post", 403);
        }

        let parentCommentAuthorId: Types.ObjectId | undefined;
        if (commentId) {
            const parentComment = await this._commentRepo.findOne({
                filter: { _id: commentId, postId: post._id }
            });
            if (!parentComment) {
                throw new AppError("Parent comment not found on this post", 404);
            }
            parentCommentAuthorId = parentComment.createdBy;
        }

        let taggedRecipientIds: Types.ObjectId[] = [];
        let taggedUsersTokens: string[] = [];
        if (tags?.length) {
            const users = await this._userRepo.find({
                filter: { _id: { $in: tags.map((id) => new Types.ObjectId(id)) } }
            });
            if (users.length !== tags.length) {
                throw new AppError("One or more tagged users do not exist", 404);
            }
            const otherUsers = users.filter((u) => u._id.toString() !== req.user._id.toString());
            taggedRecipientIds = otherUsers.map((u) => u._id);
            taggedUsersTokens = otherUsers
                .filter((u) => Boolean(u.fcmToken))
                .map((u) => u.fcmToken as string);
        }

        const folderId = uuidv4();
        const files = (req.files as Express.Multer.File[]) || [];
        let attachments: string[] = [];

        if (files.length) {
            attachments = await uploadFiles({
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
                ...(commentId ? { commentId: new Types.ObjectId(commentId) } : {}),
                tags: tags?.map((id) => new Types.ObjectId(id))
            });

            if (parentCommentAuthorId && parentCommentAuthorId.toString() !== req.user._id.toString()) {
                const parentAuthor = await this._userRepo.findById({ id: parentCommentAuthorId });
                eventEmitter.emit(EventEnum.sendNotification, {
                    recipient_id: parentCommentAuthorId,
                    sender_id: req.user._id,
                    type: NotificationTypeEnum.reply,
                    target_id: comment._id,
                    token: parentAuthor?.fcmToken,
                    title: "New Reply",
                    body: `${req.user.fName} ${req.user.lName} replied to your comment`,
                    data: { postId: post._id.toString(), commentId: comment._id.toString() }
                });
            } else if (post.createdBy.toString() !== req.user._id.toString()) {
                const postOwner = await this._userRepo.findById({ id: post.createdBy });
                eventEmitter.emit(EventEnum.sendNotification, {
                    recipient_id: post.createdBy,
                    sender_id: req.user._id,
                    type: NotificationTypeEnum.comment,
                    target_id: comment._id,
                    token: postOwner?.fcmToken,
                    title: "New Comment",
                    body: `${req.user.fName} ${req.user.lName} commented on your post`,
                    data: { postId: post._id.toString(), commentId: comment._id.toString() }
                });
            }

            if (taggedRecipientIds.length) {
                eventEmitter.emit(EventEnum.sendNotification, {
                    recipient_ids: taggedRecipientIds,
                    sender_id: req.user._id,
                    type: NotificationTypeEnum.mention,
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
        } catch (error) {
            if (attachments.length) {
                await deleteFiles({ urls: attachments });
            }
            throw error;
        }
    });

    getPostComments = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { postId } = req.params as { postId: string };
        const { page = 1, limit = 10 } = req.query as unknown as { page: string; limit: string };

        const post = await this._postRepo.findOne({
            filter: {
                _id: postId,
                $or: [...PostAvailability(req)]
            }
        });

        if (!post) {
            throw new AppError("Post not found or unauthorized", 404);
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

    getSingleComment = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { postId, commentId } = req.params as { postId?: string; commentId: string };

        const comment = await this._commentRepo.findOne({
            filter: {
                _id: commentId,
                ...(postId ? { postId: new Types.ObjectId(postId) } : {})
            },
            options: {
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    { path: "replies" }
                ]
            }
        });

        if (!comment) {
            throw new AppError("Comment not found", 404);
        }

        const post = await this._postRepo.findOne({
            filter: {
                _id: comment.postId,
                $or: [...PostAvailability(req)]
            }
        });

        if (!post) {
            throw new AppError("Post not found or unauthorized", 404);
        }

        return {
            statusCode: 200,
            data: { comment }
        };
    });

    updateComment = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { postId, commentId } = req.params as { postId?: string; commentId: string };
        const {
            content,
            removedAttachments = [],
            tags = [],
            removedTags = []
        } = req.body as {
            content?: string;
            removedAttachments?: string[];
            tags?: string[];
            removedTags?: string[];
        };

        const comment = await this._commentRepo.findOne({
            filter: {
                _id: commentId,
                ...(postId ? { postId: new Types.ObjectId(postId) } : {})
            }
        });

        if (!comment) {
            throw new AppError("Comment not found", 404);
        }

        if (comment.createdBy.toString() !== req.user._id.toString()) {
            throw new AppError("Only the comment owner can update this comment", 403);
        }

        const post = await this._postRepo.findOne({
            filter: {
                _id: comment.postId,
                $or: [...PostAvailability(req)]
            }
        });

        if (!post) {
            throw new AppError("Post not found or unauthorized", 404);
        }

        if (tags.length) {
            const users = await this._userRepo.find({
                filter: { _id: { $in: tags.map((id) => new Types.ObjectId(id)) } }
            });
            if (users.length !== tags.length) {
                throw new AppError("One or more tagged users do not exist", 404);
            }
        }

        const folderId = comment.folderId || uuidv4();
        const files = (req.files as Express.Multer.File[]) || [];
        let uploadedAttachments: string[] = [];

        if (files.length) {
            uploadedAttachments = await uploadFiles({
                files,
                path: `users/${post.createdBy.toString()}/posts/${post.folderId}/comments/${folderId}`
            });
        }

        const currentAttachments = (comment.attachments || []).filter(
            (item) => !removedAttachments.includes(item)
        );
        const finalAttachments = [...currentAttachments, ...uploadedAttachments];

        const currentTagIds = (comment.tags || [])
            .map((id) => id.toString())
            .filter((id) => !removedTags.includes(id));
        const mergedTagIds = [...new Set([...currentTagIds, ...tags])].map(
            (id) => new Types.ObjectId(id)
        );

        const nextContent = content !== undefined ? content : comment.content;
        if (!nextContent && finalAttachments.length === 0) {
            if (uploadedAttachments.length) {
                await deleteFiles({ urls: uploadedAttachments });
            }
            throw new AppError("Comment cannot be empty without content or attachments", 400);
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
            await deleteFiles({ urls: removedAttachments });
        }

        return {
            message: "Comment updated successfully",
            statusCode: 200,
            data: { comment: updatedComment }
        };
    });

    deleteComment = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { postId, commentId } = req.params as { postId?: string; commentId: string };

        const comment = await this._commentRepo.findOne({
            filter: {
                _id: commentId,
                ...(postId ? { postId: new Types.ObjectId(postId) } : {})
            }
        });

        if (!comment) {
            throw new AppError("Comment not found", 404);
        }

        const post = await this._postRepo.findOne({
            filter: { _id: comment.postId }
        });

        if (!post) {
            throw new AppError("Post not found", 404);
        }

        const isCommentOwner = comment.createdBy.toString() === req.user._id.toString();
        const isPostOwner = post.createdBy.toString() === req.user._id.toString();

        if (!isCommentOwner && !isPostOwner) {
            throw new AppError("Only the comment owner or the post owner can delete this comment", 403);
        }

        const replies = await this._commentRepo.find({
            filter: { commentId: comment._id }
        });
        const replyAttachmentUrls = replies.flatMap((reply) => reply.attachments || []);
        if (replyAttachmentUrls.length) {
            await deleteFiles({ urls: replyAttachmentUrls });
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

    likeComment = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { postId, commentId } = req.params as { postId?: string; commentId: string };
        const { flag } = req.query;

        const existingComment = await this._commentRepo.findOne({
            filter: {
                _id: commentId,
                ...(postId ? { postId: new Types.ObjectId(postId) } : {})
            }
        });

        if (!existingComment) {
            throw new AppError("Comment not found", 404);
        }

        const post = await this._postRepo.findOne({
            filter: {
                _id: existingComment.postId,
                $or: [...PostAvailability(req)]
            }
        });

        if (!post) {
            throw new AppError("Post not found or unauthorized", 404);
        }

        let updateQuery: UpdateQuery<IComment> = {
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
            eventEmitter.emit(EventEnum.sendNotification, {
                recipient_id: existingComment.createdBy,
                sender_id: req.user._id,
                type: NotificationTypeEnum.like,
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

export default new CommentService();
