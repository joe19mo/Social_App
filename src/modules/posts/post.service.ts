import type { NextFunction, Request, Response } from "express";
import { Types, type UpdateQuery } from "mongoose";
import { v4 as uuidv4 } from "uuid";
import { PostRepository } from "../../DB/repositories/post.repository";
import { UserRepository } from "../../DB/repositories/user.repository";
import { CommentRepository } from "../../DB/repositories/comment.repository";
import { NotificationRepository } from "../../DB/repositories/notification.repository";
import type { IPost } from "../../DB/models/post.model";
import { successResponse } from "../../common/utils/success.response";
import { AppError } from "../../common/utils/globalErrorHandling";
import { deleteFiles, uploadFiles } from "../../common/service/s3.service";
import { OnModelEnum } from "../../common/enum/post.enum";
import { PostAvailability } from "./post.avaliability";
import { eventEmitter } from "../../common/events/email.event";
import { EventEnum } from "../../common/enum/event.enum";
import { NotificationTypeEnum } from "../../common/enum/notification.enum";
import { RoleEnum } from "../../common/enum/user.enum";

class POstService {
    private _postRepo = new PostRepository();
    private _userRepo = new UserRepository();
    private _commentRepo = new CommentRepository();
    private _notificationRepo = new NotificationRepository();

    createPost = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { content, allowComment, availability, tags } = req.body as {
            content?: string;
            allowComment?: IPost["allowComment"];
            availability?: IPost["availability"];
            tags?: string[];
        };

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
                tags: tags?.map((id) => new Types.ObjectId(id))
            });

            if (taggedRecipientIds.length) {
                eventEmitter.emit(EventEnum.sendNotification, {
                    recipient_ids: taggedRecipientIds,
                    sender_id: req.user._id,
                    type: NotificationTypeEnum.mention,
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
        } catch (error) {
            if (attachments.length) {
                await deleteFiles({ urls: attachments });
            }
            throw error;
        }
    });

    updatePost = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { postId } = req.params as { postId: string };
        const {
            content,
            allowComment,
            availability,
            removedAttachments = [],
            tags = [],
            removedTags = []
        } = req.body as {
            content?: string;
            allowComment?: IPost["allowComment"];
            availability?: IPost["availability"];
            removedAttachments?: string[];
            tags?: string[];
            removedTags?: string[];
        };

        const post = await this._postRepo.findOne({
            filter: { _id: postId }
        });

        if (!post) {
            throw new AppError("Post not found", 404);
        }

        if (post.createdBy.toString() !== req.user._id.toString()) {
            throw new AppError("Only the post owner can update this post", 403);
        }

        if (tags.length) {
            const users = await this._userRepo.find({
                filter: { _id: { $in: tags.map((id) => new Types.ObjectId(id)) } }
            });
            if (users.length !== tags.length) {
                throw new AppError("One or more tagged users do not exist", 404);
            }
        }

        const files = (req.files as Express.Multer.File[]) || [];
        let uploadedAttachments: string[] = [];
        if (files.length) {
            uploadedAttachments = await uploadFiles({
                files,
                path: `users/${req.user._id}/posts/${post.folderId}`
            });
        }

        const currentAttachments = (post.attachments || []).filter(
            (item) => !removedAttachments.includes(item)
        );
        const finalAttachments = [...currentAttachments, ...uploadedAttachments];

        const currentTagIds = (post.tags || [])
            .map((id) => id.toString())
            .filter((id) => !removedTags.includes(id));
        const mergedTagIds = [...new Set([...currentTagIds, ...tags])].map(
            (id) => new Types.ObjectId(id)
        );

        const nextContent = content !== undefined ? content : post.content;
        if (!nextContent && finalAttachments.length === 0) {
            if (uploadedAttachments.length) {
                await deleteFiles({ urls: uploadedAttachments });
            }
            throw new AppError("Post cannot be empty without content or attachments", 400);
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
            await deleteFiles({ urls: removedAttachments });
        }

        return {
            message: "Post updated successfully",
            statusCode: 200,
            data: { post: updatedPost }
        };
    });

    getPosts = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        let { page = 1, limit = 2, mine } = req.query as unknown as {
            page: string;
            limit: string;
            mine?: string;
        };

        const search =
            mine === "true"
                ? { createdBy: req.user._id }
                : { $or: [...PostAvailability(req)] };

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
                        match: { onModel: OnModelEnum.Post },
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
            meta,
            data,
            statusCode: 200
        };
    });

    getUserPosts = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { page = 1, limit = 10 } = req.query as unknown as { page: string; limit: string };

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
                        match: { onModel: OnModelEnum.Post },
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
            meta,
            data,
            statusCode: 200
        };
    });

    getSinglePost = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { postId } = req.params as { postId: string };

        const post = await this._postRepo.findOne({
            filter: {
                _id: postId,
                $or: [...PostAvailability(req)]
            },
            options: {
                populate: [
                    { path: "createdBy", select: "fName lName userName profileImage" },
                    {
                        path: "comments",
                        match: { onModel: OnModelEnum.Post },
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

        if (!post) {
            throw new AppError("Post not found or unauthorized", 404);
        }

        return {
            statusCode: 200,
            data: { post }
        };
    });

    getFrozenPosts = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { page = 1, limit = 10 } = req.query as unknown as { page: string; limit: string };

        const { data, meta } = await this._postRepo.paginate({
            limit,
            page,
            search: {
                ...(req.user.role === RoleEnum.admin ? {} : { createdBy: req.user._id }),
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

    freezePost = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { postId } = req.params as { postId: string };

        const post = await this._postRepo.findOne({
            filter: { _id: postId }
        });

        if (!post) {
            throw new AppError("Post not found", 404);
        }

        if (
            post.createdBy.toString() !== req.user._id.toString() &&
            req.user.role !== RoleEnum.admin
        ) {
            throw new AppError("Only the post owner or admin can freeze this post", 403);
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

    restorePost = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { postId } = req.params as { postId: string };

        const frozenPost = await this._postRepo.findOne({
            filter: {
                _id: postId,
                paranoid: false,
                deletedAt: { $exists: true }
            }
        });

        if (!frozenPost) {
            throw new AppError("Frozen post not found", 404);
        }

        const canRestore =
            req.user.role === RoleEnum.admin ||
            frozenPost.deletedBy?.toString() === req.user._id.toString() ||
            (!frozenPost.deletedBy && frozenPost.createdBy.toString() === req.user._id.toString());

        if (!canRestore) {
            throw new AppError("Not authorized to restore this post", 403);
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

    deletePost = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { postId } = req.params as { postId: string };

        const post = await this._postRepo.findOne({
            filter: { _id: postId, paranoid: false }
        });

        if (!post) {
            throw new AppError("Post not found", 404);
        }

        if (
            post.createdBy.toString() !== req.user._id.toString() &&
            req.user.role !== RoleEnum.admin
        ) {
            throw new AppError("Only the post owner can delete this post", 403);
        }

        await this._postRepo.findOneAndDelete({
            filter: { _id: post._id, paranoid: false }
        });

        return {
            message: "Post deleted successfully",
            statusCode: 200
        };
    });

    likePost = successResponse(async (req: Request, res: Response, next: NextFunction) => {
        const { postId } = req.params as { postId: string };
        const { flag } = req.query;

        let updateQuery: UpdateQuery<IPost> = {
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
                $or: [...PostAvailability(req)]
            },
            update: updateQuery,
            options: { new: true }
        });

        if (!post) {
            throw new AppError("Post not found or unauthorized", 404);
        }

        if (flag !== "disLike" && post.createdBy.toString() !== req.user._id.toString()) {
            const owner = await this._userRepo.findById({ id: post.createdBy });
            eventEmitter.emit(EventEnum.sendNotification, {
                recipient_id: post.createdBy,
                sender_id: req.user._id,
                type: NotificationTypeEnum.like,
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

export default new POstService();
