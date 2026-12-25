import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { type HydratedDocument, Types, type UpdateQuery } from "mongoose";
import { CommentRepository } from "../../DB/repositories/comment.repository";
import { PostRepository } from "../../DB/repositories/post.repository";
import { UserRepository } from "../../DB/repositories/user.repository";
import { NotificationRepository } from "../../DB/repositories/notification.repository";
import type { IComment } from "../../DB/models/comment.model";
import type { HPostDocument, IPost } from "../../DB/models/post.model";
import { successResponse } from "../../common/utils/success.response";
import { AppError } from "../../common/utils/globalErrorHandling";
import { AllowEnum, OnModelEnum } from "../../common/enum/post.enum";
import { PostAvailability } from "../posts/post.avaliability";
import { S3Service } from "../../common/service/s3.service";
import { eventEmitter } from "../../common/events/email.event";
import { EventEnum, NotificationTypeEnum } from "../../common/enum/event.enum";
import { RoleEnum } from "../../common/enum/user.enum";

class CommentService {
    private _commentRepo = new CommentRepository();
    private _postRepo = new PostRepository();
    private _userRepo = new UserRepository();
    private _notificationRepo = new NotificationRepository();
    private s3Service = new S3Service();

    constructor() {

    }

    createComment = successResponse(
        async (req: Request, res: Response, next: NextFunction) => {
            const { content, onModel, tags } = req.body
            const { postId, commentId } = req.params as { postId: string, commentId: string }

            let doc: HydratedDocument<IPost | IComment> | null = null
            if (onModel == OnModelEnum.Comment && commentId) {

                const comment = await this._commentRepo.findOne({
                    filter: {
                        _id: commentId,
                        refId: Types.ObjectId.createFromHexString(postId)
                    },
                    options: {
                        populate: [
                            {
                                path: "refId",
                                match: {
                                    $or: [...PostAvailability(req)],
                                    allowComment: AllowEnum.allow
                                }
                            }
                        ]
                    }
                })
                if (!comment?.refId) throw new AppError("comment not found ")
                doc = comment

            }
            else if (onModel == OnModelEnum.Post && !commentId) {
                const post = await this._postRepo.findOne({
                    filter: {
                        _id: postId,
                        $or: [...PostAvailability(req)],
                        allowComment: AllowEnum.allow
                    }
                })
                if (!post) throw new AppError("post not found")
                doc = post
            }
            else {
                throw new AppError("invalid onModel or commentId")
            }

            let fcmTokens: string[] = []
            let mentions: Types.ObjectId[] = []
            if (tags?.length) {
                const users = await this._userRepo.find({
                    filter: {
                        _id: { $in: tags }
                    }
                })
                if (users.length !== tags.length) {
                    throw new AppError("Some mentioned users not found", 404)
                }
                users.forEach((user) => {
                    mentions.push(user._id)
                    if (user.fcmToken) {
                        fcmTokens.push(user.fcmToken)
                    }
                })
            }
            const folderId = randomUUID()
            let keys: string[] = []

            if (req.files?.length) {
                keys = await this.s3Service.uploadFiles({
                    files: req.files as Express.Multer.File[],
                    path: `users/${req.user._id}/posts/${folderId}`
                }) as string[]
            }
            const newComment = await this._commentRepo.create({
                content,
                attachments: keys,
                folderId,
                createdBy: req.user._id,
                refId: doc._id,
                onModel,
                tags: mentions
            })

            if (!newComment) {
                if (keys.length) {
                    await this.s3Service.deleteFiles({ urls: keys })
                }
                throw new AppError("Failed to create comment", 500)
            }

            if (doc.createdBy.toString() !== req.user._id.toString()) {
                const targetOwner = await this._userRepo.findById({ id: doc.createdBy })
                eventEmitter.emit(EventEnum.sendNotification, {
                    recipient_id: doc.createdBy,
                    sender_id: req.user._id,
                    type: onModel == OnModelEnum.Comment ? NotificationTypeEnum.reply : NotificationTypeEnum.comment,
                    target_id: newComment._id,
                    token: targetOwner?.fcmToken,
                    title: onModel == OnModelEnum.Comment ? "New Reply" : "New Comment",
                    body:
                        onModel == OnModelEnum.Comment
                            ? `${req.user.fName} ${req.user.lName} replied to your comment`
                            : `${req.user.fName} ${req.user.lName} commented on your post`,
                    data: { postId, commentId: newComment._id.toString() }
                })
            }

            if (mentions.length) {
                eventEmitter.emit(EventEnum.sendNotification, {
                    recipient_ids: mentions,
                    sender_id: req.user._id,
                    type: NotificationTypeEnum.mention,
                    target_id: newComment._id,
                    tokens: fcmTokens,
                    title: "New Mention in Comment",
                    body: `${req.user.fName} ${req.user.lName} mentioned you in a comment`,
                    data: { postId, commentId: newComment._id.toString() }
                })
            }

            return {
                message: "Comment created successfully",
                statusCode: 201,
                data: { comment: newComment }
            }
        }
    )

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
                refId: post._id,
                onModel: OnModelEnum.Post
            },
            options: {
                sort: { createdAt: -1 },
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    {
                        path: "replies",
                        match: { onModel: OnModelEnum.Comment },
                        populate: [
                            { path: "createdBy", select: "fName lName userName profileImage" },
                            {
                                path: "replies",
                                match: { onModel: OnModelEnum.Comment },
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

    getCommentReplies = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { commentId } = req.params as { commentId: string };
        const { page = 1, limit = 10 } = req.query as unknown as { page: string; limit: string };

        const parentComment = await this._commentRepo.findOne({
            filter: { _id: commentId }
        });

        if (!parentComment) {
            throw new AppError("Comment not found", 404);
        }

        const post = await this.resolveRootPost(parentComment, req);
        if (!post) {
            throw new AppError("Post not found or unauthorized", 404);
        }

        const { data, meta } = await this._commentRepo.paginate({
            page,
            limit,
            search: {
                refId: parentComment._id,
                onModel: OnModelEnum.Comment
            },
            options: {
                sort: { createdAt: 1 },
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    {
                        path: "replies",
                        match: { onModel: OnModelEnum.Comment },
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

    getSingleComment = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { commentId } = req.params as { commentId: string };

        const comment = await this._commentRepo.findOne({
            filter: { _id: commentId },
            options: {
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    {
                        path: "replies",
                        match: { onModel: OnModelEnum.Comment },
                        populate: [{ path: "createdBy", select: "fName lName userName profileImage" }]
                    }
                ]
            }
        });

        if (!comment) {
            throw new AppError("Comment not found", 404);
        }

        const post = await this.resolveRootPost(comment, req);
        if (!post) {
            throw new AppError("Post not found or unauthorized", 404);
        }

        return {
            statusCode: 200,
            data: { comment }
        };
    });

    updateComment = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { commentId } = req.params as { commentId: string };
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
            filter: { _id: commentId }
        });

        if (!comment) {
            throw new AppError("Comment not found", 404);
        }

        if (comment.createdBy.toString() !== req.user._id.toString()) {
            throw new AppError("Only the comment owner can update this comment", 403);
        }

        const post = await this.resolveRootPost(comment, req);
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

        const folderId = comment.folderId || randomUUID();
        const files = (req.files as Express.Multer.File[]) || [];
        let uploadedAttachments: string[] = [];

        if (files.length) {
            uploadedAttachments = await this.s3Service.uploadFiles({
                files,
                path: `users/${req.user._id}/posts/${folderId}`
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
                await this.s3Service.deleteFiles({ urls: uploadedAttachments });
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
            await this.s3Service.deleteFiles({ urls: removedAttachments });
        }

        return {
            message: "Comment updated successfully",
            statusCode: 200,
            data: { comment: updatedComment }
        };
    });

    freezeComment = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { commentId } = req.params as { commentId: string };

        const comment = await this._commentRepo.findOne({
            filter: { _id: commentId }
        });

        if (!comment) {
            throw new AppError("Comment not found", 404);
        }

        const post = await this.resolveRootPost(comment, undefined, true);
        if (!post) {
            throw new AppError("Post not found", 404);
        }

        const isCommentOwner = comment.createdBy.toString() === req.user._id.toString();
        const isPostOwner = post.createdBy.toString() === req.user._id.toString();
        const isAdmin = req.user.role === RoleEnum.admin;

        if (!isCommentOwner && !isPostOwner && !isAdmin) {
            throw new AppError("Only the comment owner or the post owner can freeze this comment", 403);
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

    restoreComment = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { commentId } = req.params as { commentId: string };

        const frozenComment = await this._commentRepo.findOne({
            filter: {
                _id: commentId,
                paranoid: false,
                deletedAt: { $exists: true }
            }
        });

        if (!frozenComment) {
            throw new AppError("Frozen comment not found", 404);
        }

        const post = await this.resolveRootPost(frozenComment, undefined, true);
        if (!post || post.deletedAt) {
            throw new AppError("Parent post is not active or not found", 400);
        }

        const canRestore =
            req.user.role === RoleEnum.admin ||
            frozenComment.deletedBy?.toString() === req.user._id.toString() ||
            (!frozenComment.deletedBy && frozenComment.createdBy.toString() === req.user._id.toString());

        if (!canRestore) {
            throw new AppError("Not authorized to restore this comment", 403);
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

    deleteComment = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { commentId } = req.params as { commentId: string };

        const comment = await this._commentRepo.findOne({
            filter: { _id: commentId, paranoid: false }
        });

        if (!comment) {
            throw new AppError("Comment not found", 404);
        }

        const post = await this.resolveRootPost(comment, undefined, true);
        if (!post) {
            throw new AppError("Post not found", 404);
        }

        const isCommentOwner = comment.createdBy.toString() === req.user._id.toString();
        const isPostOwner = post.createdBy.toString() === req.user._id.toString();
        const isAdmin = req.user.role === RoleEnum.admin;

        if (!isCommentOwner && !isPostOwner && !isAdmin) {
            throw new AppError("Only the comment owner or the post owner can delete this comment", 403);
        }

        await this._commentRepo.findOneAndDelete({
            filter: { _id: comment._id, paranoid: false }
        });

        return {
            message: "Comment deleted successfully",
            statusCode: 200
        };
    });

    likeComment = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { commentId } = req.params as { commentId: string };
        const { flag } = req.query;

        const existingComment = await this._commentRepo.findOne({
            filter: { _id: commentId }
        });

        if (!existingComment) {
            throw new AppError("Comment not found", 404);
        }

        const post = await this.resolveRootPost(existingComment, req);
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

    private collectDescendantReplies = async (rootCommentId: Types.ObjectId): Promise<HydratedDocument<IComment>[]> => {
        const collected: HydratedDocument<IComment>[] = [];
        let frontier: Types.ObjectId[] = [rootCommentId];

        while (frontier.length > 0) {
            const children = await this._commentRepo.find({
                filter: {
                    refId: { $in: frontier },
                    onModel: OnModelEnum.Comment
                }
            });
            if (!children.length) break;
            collected.push(...children);
            frontier = children.map((child) => child._id);
        }

        return collected;
    };

    private resolveRootPost = async (
        comment: HydratedDocument<IComment>,
        req?: Request,
        includeFrozen = false
    ): Promise<HPostDocument | null> => {
        let current: HydratedDocument<IComment> | null = comment;
        let depth = 0;

        while (current && current.onModel === OnModelEnum.Comment && depth < 20) {
            current = await this._commentRepo.findOne({
                filter: {
                    _id: current.refId,
                    ...(includeFrozen ? { paranoid: false } : {})
                }
            });
            depth++;
        }

        const postId = current?.onModel === OnModelEnum.Post ? current.refId : undefined;
        if (!postId) return null;

        return this._postRepo.findOne({
            filter: {
                _id: postId,
                ...(includeFrozen ? { paranoid: false } : {}),
                ...(req ? { $or: [...PostAvailability(req)] } : {})
            }
        });
    };
}

export default new CommentService();
