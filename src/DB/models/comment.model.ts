import mongoose, { Types } from "mongoose";
import { OnModelEnum } from "../../common/enum/post.enum.js";

export interface IComment {
    content: string,
    attachments: string[],
    folderId: string,
    createdBy: Types.ObjectId,
    refId: Types.ObjectId,
    onModel: OnModelEnum,

    tags?: Types.ObjectId[],
    likes?: Types.ObjectId[],
}
const CommentScheme = new mongoose.Schema<IComment>({
    content: { type: String, trim: true, required: function () { return !this.attachments?.length } },
    attachments: [String],
    folderId: { type: String, trim: true, required: true },
    createdBy: { type: Types.ObjectId, ref: "User", required: true },
    refId: { type: Types.ObjectId, refPath: "onModel", required: true },
    onModel: { type: String, enum: OnModelEnum, required: true },
    tags: [{ type: Types.ObjectId, ref: "User" }],
    likes: [{ type: Types.ObjectId, ref: "User" }]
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

const CommentModel = mongoose.models.Comment || mongoose.model<IComment>("Comment", CommentScheme)
export default CommentModel
