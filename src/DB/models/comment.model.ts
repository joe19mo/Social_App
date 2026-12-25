import mongoose, { type HydratedDocument, Types } from "mongoose";
import { OnModelEnum } from "../../common/enum/post.enum.js";
import { deleteFiles } from "../../common/service/s3.service";

export interface IComment {
    content: string,
    attachments: string[],
    folderId: string,
    createdBy: Types.ObjectId,
    refId: Types.ObjectId,
    onModel: OnModelEnum,

    tags?: Types.ObjectId[],
    likes?: Types.ObjectId[],

    deletedAt?: Date,
    deletedBy?: Types.ObjectId,
    restoredAt?: Date,
    restoredBy?: Types.ObjectId,
}

export type HCommentDocument = HydratedDocument<IComment>;

const collectDescendantReplyDocs = async (rootCommentId: Types.ObjectId) => {
    const CommentModelRef = mongoose.models.Comment;
    if (!CommentModelRef) return [];

    const collected: Array<HydratedDocument<IComment>> = [];
    let frontier: Types.ObjectId[] = [rootCommentId];

    while (frontier.length > 0) {
        const children = await CommentModelRef.find({
            refId: { $in: frontier },
            onModel: OnModelEnum.Comment,
            paranoid: false
        } as Record<string, unknown>);
        if (!children.length) break;
        collected.push(...(children as Array<HydratedDocument<IComment>>));
        frontier = children.map((c) => c._id as Types.ObjectId);
    }

    return collected;
};

const CommentScheme = new mongoose.Schema<IComment>({
    content: { type: String, trim: true, required: function () { return !this.attachments?.length } },
    attachments: [String],
    folderId: { type: String, trim: true, required: true },
    createdBy: { type: Types.ObjectId, ref: "User", required: true },
    refId: { type: Types.ObjectId, refPath: "onModel", required: true },
    onModel: { type: String, enum: OnModelEnum, required: true },
    tags: [{ type: Types.ObjectId, ref: "User" }],
    likes: [{ type: Types.ObjectId, ref: "User" }],
    deletedAt: { type: Date },
    deletedBy: { type: Types.ObjectId, ref: "User" },
    restoredAt: { type: Date },
    restoredBy: { type: Types.ObjectId, ref: "User" }
}, {
    timestamps: true,
    strictQuery: true,

    toJSON: { virtuals: true },
    toObject: { virtuals: true }
})

CommentScheme.virtual("replies", {
    ref: "Comment",
    localField: "_id",
    foreignField: "refId",
})

CommentScheme.pre(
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
)

CommentScheme.post("findOneAndUpdate", async function (doc: HCommentDocument | null, next) {
    if (!doc) return next();

    const update = this.getUpdate() as Record<string, unknown> | null;
    const setObj = (update?.$set as Record<string, unknown> | undefined) || update;
    const isFreezing = Boolean(setObj?.deletedAt);
    const isRestoring = Boolean(setObj?.restoredAt);

    if (!isFreezing && !isRestoring) return next();

    const CommentModelRef = mongoose.models.Comment;
    const NotificationModelRef = mongoose.models.Notification;

    try {
        const descendants = await collectDescendantReplyDocs(doc._id);
        const replyIds = descendants.map((r) => r._id);
        const targetIds = [doc._id, ...replyIds];

        if (isFreezing) {
            const freezePayload = {
                $set: {
                    deletedAt: doc.deletedAt || new Date(),
                    deletedBy: doc.deletedBy || doc.createdBy
                },
                $unset: { restoredAt: "", restoredBy: "" }
            };

            await Promise.all([
                CommentModelRef && replyIds.length
                    ? CommentModelRef.updateMany({ _id: { $in: replyIds } }, freezePayload)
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
                CommentModelRef && replyIds.length
                    ? CommentModelRef.updateMany(
                          { _id: { $in: replyIds }, paranoid: false, deletedAt: { $exists: true } } as Record<string, unknown>,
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
        console.error("Failed to cascade comment soft-delete state:", error);
    }

    next();
})

CommentScheme.post("findOneAndDelete", async function (doc: HCommentDocument | null, next) {
    if (!doc) return next();

    const CommentModelRef = mongoose.models.Comment;
    const NotificationModelRef = mongoose.models.Notification;

    try {
        const descendants = await collectDescendantReplyDocs(doc._id);
        const replyIds = descendants.map((r) => r._id);
        const allAttachments = [
            ...(doc.attachments || []),
            ...descendants.flatMap((r) => r.attachments || [])
        ];

        if (allAttachments.length) {
            await deleteFiles({ urls: allAttachments }).catch(() => undefined);
        }

        if (CommentModelRef && replyIds.length) {
            await CommentModelRef.deleteMany({ _id: { $in: replyIds }, paranoid: false } as Record<string, unknown>);
        }

        if (NotificationModelRef) {
            await NotificationModelRef.deleteMany({
                target_id: { $in: [doc._id, ...replyIds] },
                paranoid: false
            } as Record<string, unknown>);
        }
    } catch (error) {
        console.error("Failed to cleanup deleted comment resources:", error);
    }

    next();
})

const CommentModel = mongoose.models.Comment || mongoose.model<IComment>("Comment", CommentScheme)
export default CommentModel
