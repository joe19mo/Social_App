import mongoose, { type HydratedDocument, Schema, Types } from "mongoose";
import { deleteFiles } from "../../common/service/s3.service";

export interface IComment {
    content?: string;
    attachments?: string[];
    folderId?: string;
    createdBy: Types.ObjectId;
    postId: Types.ObjectId;
    commentId?: Types.ObjectId;

    tags?: Types.ObjectId[];
    likes?: Types.ObjectId[];

    deletedAt?: Date;
    deletedBy?: Types.ObjectId;
    restoredAt?: Date;
    restoredBy?: Types.ObjectId;
}

export type HCommentDocument = HydratedDocument<IComment>;

const CommentScheme = new mongoose.Schema<IComment>(
    {
        content: {
            type: String,
            trim: true,
            required: function (this: IComment) {
                return this.attachments?.length ? false : true;
            }
        },
        attachments: [String],
        folderId: { type: String, trim: true },
        createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
        postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
        commentId: { type: Schema.Types.ObjectId, ref: "Comment" },

        tags: [{ type: Schema.Types.ObjectId, ref: "User" }],
        likes: [{ type: Schema.Types.ObjectId, ref: "User" }],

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

CommentScheme.virtual("replies", {
    ref: "Comment",
    localField: "_id",
    foreignField: "commentId"
});

CommentScheme.pre(["find", "findOne", "findOneAndUpdate", "countDocuments"], function () {
    const query = this.getQuery() as Record<string, unknown>;
    const { paranoid, ...rest } = query;
    if (paranoid === false) {
        this.setQuery({ ...rest });
    } else {
        this.setQuery({ ...rest, deletedAt: { $exists: false } });
    }
});

CommentScheme.post("findOneAndDelete", async function (doc: HCommentDocument | null, next) {
    if (doc?.attachments?.length) {
        try {
            await deleteFiles({ urls: doc.attachments });
        } catch (error) {
            console.error("Failed to cleanup comment attachments:", error);
        }
    }
    next();
});

const CommentModel =
    (mongoose.models.Comment as mongoose.Model<IComment>) ||
    mongoose.model<IComment>("Comment", CommentScheme);

export default CommentModel;
