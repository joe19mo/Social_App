"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importStar(require("mongoose"));
const post_enum_1 = require("../../common/enum/post.enum");
const s3_service_1 = require("../../common/service/s3.service");
const collectPostCommentTree = async (postId) => {
    const CommentModelRef = mongoose_1.default.models.Comment;
    if (!CommentModelRef)
        return [];
    const topComments = await CommentModelRef.find({
        refId: postId,
        onModel: post_enum_1.OnModelEnum.Post,
        paranoid: false
    });
    const allComments = [...topComments];
    let frontier = topComments.map((c) => c._id);
    while (frontier.length > 0) {
        const children = await CommentModelRef.find({
            refId: { $in: frontier },
            onModel: post_enum_1.OnModelEnum.Comment,
            paranoid: false
        });
        if (!children.length)
            break;
        allComments.push(...children);
        frontier = children.map((c) => c._id);
    }
    return allComments;
};
const PostScheme = new mongoose_1.default.Schema({
    content: {
        type: String,
        trim: true,
        required: function () {
            return this.attachments?.length ? false : true;
        }
    },
    attachments: [String],
    folderId: { type: String, trim: true, required: true },
    createdBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
    tags: [{ type: mongoose_1.Schema.Types.ObjectId, ref: "User" }],
    likes: [{ type: mongoose_1.Schema.Types.ObjectId, ref: "User" }],
    allowComment: { type: String, enum: post_enum_1.AllowEnum, default: post_enum_1.AllowEnum.allow },
    availability: { type: String, enum: post_enum_1.AvailabilityEnum, default: post_enum_1.AvailabilityEnum.public },
    deletedAt: { type: Date },
    deletedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
    restoredAt: { type: Date },
    restoredBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" }
}, {
    timestamps: true,
    strictQuery: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});
PostScheme.virtual("comments", {
    ref: "Comment",
    localField: "_id",
    foreignField: "refId"
});
PostScheme.pre(["find", "findOne", "findOneAndUpdate", "findOneAndDelete", "updateOne", "updateMany", "deleteOne", "deleteMany", "countDocuments"], { document: false, query: true }, function () {
    const query = this.getQuery();
    const { paranoid, ...rest } = query;
    if (paranoid === false) {
        this.setQuery({ ...rest });
    }
    else if (rest.deletedAt === undefined) {
        this.setQuery({ ...rest, deletedAt: { $exists: false } });
    }
    else {
        this.setQuery({ ...rest });
    }
});
PostScheme.post("findOneAndUpdate", async function (doc, next) {
    if (!doc)
        return next();
    const update = this.getUpdate();
    const setObj = update?.$set || update;
    const isFreezing = Boolean(setObj?.deletedAt);
    const isRestoring = Boolean(setObj?.restoredAt);
    if (!isFreezing && !isRestoring)
        return next();
    const CommentModelRef = mongoose_1.default.models.Comment;
    const NotificationModelRef = mongoose_1.default.models.Notification;
    try {
        const allComments = await collectPostCommentTree(doc._id);
        const commentIds = allComments.map((c) => c._id);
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
        }
        else if (isRestoring) {
            const restorePayload = {
                $set: {
                    restoredAt: doc.restoredAt || new Date(),
                    restoredBy: doc.restoredBy || doc.createdBy
                },
                $unset: { deletedAt: "", deletedBy: "" }
            };
            await Promise.all([
                CommentModelRef && commentIds.length
                    ? CommentModelRef.updateMany({ _id: { $in: commentIds }, paranoid: false, deletedAt: { $exists: true } }, restorePayload)
                    : Promise.resolve(),
                NotificationModelRef
                    ? NotificationModelRef.updateMany({ target_id: { $in: targetIds }, paranoid: false, deletedAt: { $exists: true } }, restorePayload)
                    : Promise.resolve()
            ]);
        }
    }
    catch (error) {
        console.error("Failed to cascade post soft-delete state:", error);
    }
    next();
});
PostScheme.post("findOneAndDelete", async function (doc, next) {
    if (!doc)
        return next();
    const CommentModelRef = mongoose_1.default.models.Comment;
    const NotificationModelRef = mongoose_1.default.models.Notification;
    try {
        const allComments = await collectPostCommentTree(doc._id);
        const commentIds = allComments.map((c) => c._id);
        const commentAttachments = allComments.flatMap((c) => c.attachments || []);
        if (commentAttachments.length) {
            await (0, s3_service_1.deleteFiles)({ urls: commentAttachments }).catch(() => undefined);
        }
        if (CommentModelRef && commentIds.length) {
            await CommentModelRef.deleteMany({ _id: { $in: commentIds }, paranoid: false });
        }
        if (NotificationModelRef) {
            await NotificationModelRef.deleteMany({
                target_id: { $in: [doc._id, ...commentIds] },
                paranoid: false
            });
        }
        if (doc.attachments?.length && doc.folderId) {
            await (0, s3_service_1.deleteFolderByPrefix)({
                path: `users/${doc.createdBy.toString()}/posts/${doc.folderId}`
            }).catch(() => undefined);
        }
    }
    catch (error) {
        console.error("Failed to cleanup deleted post resources:", error);
    }
    next();
});
const PostModel = mongoose_1.default.models.Post || mongoose_1.default.model("Post", PostScheme);
exports.default = PostModel;
