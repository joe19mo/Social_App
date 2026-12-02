import mongoose, { type HydratedDocument, Schema, Types } from "mongoose";
import { AllowEnum, AvailabilityEnum } from "../../common/enum/post.enum";
import { deleteFolderByPrefix } from "../../common/service/s3.service";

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
    foreignField: "postId"
});

PostScheme.pre(["find", "findOne", "findOneAndUpdate", "countDocuments"], function () {
    const query = this.getQuery() as Record<string, unknown>;
    const { paranoid, ...rest } = query;
    if (paranoid === false) {
        this.setQuery({ ...rest });
    } else {
        this.setQuery({ ...rest, deletedAt: { $exists: false } });
    }
});

PostScheme.post("findOneAndDelete", async function (doc: HPostDocument | null, next) {
    if (doc?.attachments?.length && doc.folderId) {
        try {
            await deleteFolderByPrefix({
                path: `users/${doc.createdBy.toString()}/posts/${doc.folderId}`
            });
        } catch (error) {
            console.error("Failed to cleanup post folder:", error);
        }
    }
    next();
});

const PostModel = (mongoose.models.Post as mongoose.Model<IPost>) || mongoose.model<IPost>("Post", PostScheme);
export default PostModel;
