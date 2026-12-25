import mongoose, { type HydratedDocument, Schema, Types } from "mongoose";
import { AllowEnum, AvailabilityEnum, OnModelEnum } from "../../common/enum/post.enum";
import { deleteFiles, deleteFolderByPrefix } from "../../common/service/s3.service";

export interface IPost {
    content?: string;
    attachments?: string[];
    folderId: string;
    createdBy: Types.ObjectId;

    tags?: Types.ObjectId[];
    likes?: Types.ObjectId[];

    allowComment?: AllowEnum;
    availability?: AvailabilityEnum;

    deletedAt?: Date;
    deletedBy?: Types.ObjectId;
    restoredAt?: Date;
    restoredBy?: Types.ObjectId;
}

export type HPostDocument = HydratedDocument<IPost>;

const collectPostCommentTree = async (postId: Types.ObjectId) => {
    const CommentModelRef = mongoose.models.Comment;
    if (!CommentModelRef) return [];

    const topComments = await CommentModelRef.find({
        refId: postId,
        onModel: OnModelEnum.Post,
        paranoid: false
    } as Record<string, unknown>);

    const allComments = [...topComments];
    let frontier = topComments.map((c) => c._id as Types.ObjectId);

    while (frontier.length > 0) {
        const children = await CommentModelRef.find({
            refId: { $in: frontier },
            onModel: OnModelEnum.Comment,
            paranoid: false
        } as Record<string, unknown>);
        if (!children.length) break;
        allComments.push(...children);
        frontier = children.map((c) => c._id as Types.ObjectId);
    }

    return allComments;
};

const PostScheme = new mongoose.Schema<IPost>(
    {
        content: {
            type: String,
            trim: true,
            required: function (this: IPost) {
                return this.attachments?.length ? false : true;
            }
        },
        attachments: [String],
        folderId: { type: String, trim: true, required: true },
        createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },

        tags: [{ type: Schema.Types.ObjectId, ref: "User" }],
        likes: [{ type: Schema.Types.ObjectId, ref: "User" }],

        allowComment: { type: String, enum: AllowEnum, default: AllowEnum.allow },
        availability: { type: String, enum: AvailabilityEnum, default: AvailabilityEnum.public },

        deletedAt: { type: Date },
        deletedBy: { type: Schema.Types.ObjectId, ref: "User" },
        restoredAt: { type: Date },
        restoredBy: { type: Schema.Types.ObjectId, ref: "User" }
    },
    {
        timestamps: true,
        strictQuery: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

PostScheme.virtual("comments", {
    ref: "Comment",
    localField: "_id",
    foreignField: "refId"
});

PostScheme.pre(
    ["find", "findOne", "findOneAndUpdate", "findOneAndDelete", "updateOne", "updateMany", "deleteOne", "deleteMany", "countDocuments"],
    { document: false, query: true },
    function () {
        const query = this.getQuery() as Record<string, unknown>;
        const { paranoid, ...rest } = query;
        if (paranoid === false) {
            this.setQuery({ ...rest });
        } else if (rest.deletedAt === undefined) {
            this.setQuery({ ...rest, deletedAt: { $exists: false } });
        } else {
            this.setQuery({ ...rest });
        }
    }
);

PostScheme.post("findOneAndUpdate", async function (doc: HPostDocument | null, next) {
    if (!doc) return next();

    const update = this.getUpdate() as Record<string, unknown> | null;
    const setObj = (update?.$set as Record<string, unknown> | undefined) || update;
    const isFreezing = Boolean(setObj?.deletedAt);
    const isRestoring = Boolean(setObj?.restoredAt);

    if (!isFreezing && !isRestoring) return next();

    const CommentModelRef = mongoose.models.Comment;
    const NotificationModelRef = mongoose.models.Notification;

    try {
        const allComments = await collectPostCommentTree(doc._id);
        const commentIds = allComments.map((c) => c._id as Types.ObjectId);
        const targetIds = [doc._id, ...commentIds];

        if (isFreezing) {
            const freezePayload = {
                $set: {
                    deletedAt: doc.deletedAt || new Date(),
                    deletedBy: doc.deletedBy || doc.createdBy
                },
                $unset: { restoredAt: "", restoredBy: "" }
            };

            await Promise.all([
                CommentModelRef && commentIds.length
                    ? CommentModelRef.updateMany({ _id: { $in: commentIds } }, freezePayload)
                    : Promise.resolve(),
                NotificationModelRef
                    ? NotificationModelRef.updateMany({ target_id: { $in: targetIds } }, freezePayload)
                    : Promise.resolve()
            ]);
        } else if (isRestoring) {
            const restorePayload = {
                $set: {
                    restoredAt: doc.restoredAt || new Date(),
                    restoredBy: doc.restoredBy || doc.createdBy
                },
                $unset: { deletedAt: "", deletedBy: "" }
            };

            await Promise.all([
                CommentModelRef && commentIds.length
                    ? CommentModelRef.updateMany(
                          { _id: { $in: commentIds }, paranoid: false, deletedAt: { $exists: true } } as Record<string, unknown>,
                          restorePayload
                      )
                    : Promise.resolve(),
                NotificationModelRef
                    ? NotificationModelRef.updateMany(
                          { target_id: { $in: targetIds }, paranoid: false, deletedAt: { $exists: true } } as Record<string, unknown>,
                          restorePayload
                      )
                    : Promise.resolve()
            ]);
        }
    } catch (error) {
        console.error("Failed to cascade post soft-delete state:", error);
    }

    next();
});

PostScheme.post("findOneAndDelete", async function (doc: HPostDocument | null, next) {
    if (!doc) return next();

    const CommentModelRef = mongoose.models.Comment;
    const NotificationModelRef = mongoose.models.Notification;

    try {
        const allComments = await collectPostCommentTree(doc._id);
        const commentIds = allComments.map((c) => c._id as Types.ObjectId);
        const commentAttachments = allComments.flatMap((c) => (c.attachments as string[] | undefined) || []);

        if (commentAttachments.length) {
            await deleteFiles({ urls: commentAttachments }).catch(() => undefined);
        }

        if (CommentModelRef && commentIds.length) {
            await CommentModelRef.deleteMany({ _id: { $in: commentIds }, paranoid: false } as Record<string, unknown>);
        }

        if (NotificationModelRef) {
            await NotificationModelRef.deleteMany({
                target_id: { $in: [doc._id, ...commentIds] },
                paranoid: false
            } as Record<string, unknown>);
        }

        if (doc.attachments?.length && doc.folderId) {
            await deleteFolderByPrefix({
                path: `users/${doc.createdBy.toString()}/posts/${doc.folderId}`
            }).catch(() => undefined);
        }
    } catch (error) {
        console.error("Failed to cleanup deleted post resources:", error);
    }

    next();
});

const PostModel = (mongoose.models.Post as mongoose.Model<IPost>) || mongoose.model<IPost>("Post", PostScheme);
export default PostModel;
