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
const post_enum_js_1 = require("../../common/enum/post.enum.js");
const s3_service_1 = require("../../common/service/s3.service");
const collectDescendantReplyDocs = async (rootCommentId) => {
    const CommentModelRef = mongoose_1.default.models.Comment;
    if (!CommentModelRef)
        return [];
    const collected = [];
    let frontier = [rootCommentId];
    while (frontier.length > 0) {
        const children = await CommentModelRef.find({
            refId: { $in: frontier },
            onModel: post_enum_js_1.OnModelEnum.Comment,
            paranoid: false
        });
        if (!children.length)
            break;
        collected.push(...children);
        frontier = children.map((c) => c._id);
    }
    return collected;
};
const CommentScheme = new mongoose_1.default.Schema({
    content: { type: String, trim: true, required: function () { return !this.attachments?.length; } },
    attachments: [String],
    folderId: { type: String, trim: true, required: true },
    createdBy: { type: mongoose_1.Types.ObjectId, ref: "User", required: true },
    refId: { type: mongoose_1.Types.ObjectId, refPath: "onModel", required: true },
    onModel: { type: String, enum: post_enum_js_1.OnModelEnum, required: true },
    tags: [{ type: mongoose_1.Types.ObjectId, ref: "User" }],
    likes: [{ type: mongoose_1.Types.ObjectId, ref: "User" }],
    deletedAt: { type: Date },
    deletedBy: { type: mongoose_1.Types.ObjectId, ref: "User" },
    restoredAt: { type: Date },
    restoredBy: { type: mongoose_1.Types.ObjectId, ref: "User" }
}, {
    timestamps: true,
    strictQuery: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});
CommentScheme.virtual("replies", {
    ref: "Comment",
    localField: "_id",
    foreignField: "refId",
});
CommentScheme.pre(["find", "findOne", "findOneAndUpdate", "findOneAndDelete", "updateOne", "updateMany", "deleteOne", "deleteMany", "countDocuments"], { document: false, query: true }, function () {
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
CommentScheme.post("findOneAndUpdate", async function (doc, next) {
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
                CommentModelRef && replyIds.length
                    ? CommentModelRef.updateMany({ _id: { $in: replyIds }, paranoid: false, deletedAt: { $exists: true } }, restorePayload)
                    : Promise.resolve(),
                NotificationModelRef
                    ? NotificationModelRef.updateMany({ target_id: { $in: targetIds }, paranoid: false, deletedAt: { $exists: true } }, restorePayload)
                    : Promise.resolve()
            ]);
        }
    }
    catch (error) {
        console.error("Failed to cascade comment soft-delete state:", error);
    }
    next();
});
CommentScheme.post("findOneAndDelete", async function (doc, next) {
    if (!doc)
        return next();
    const CommentModelRef = mongoose_1.default.models.Comment;
    const NotificationModelRef = mongoose_1.default.models.Notification;
    try {
        const descendants = await collectDescendantReplyDocs(doc._id);
        const replyIds = descendants.map((r) => r._id);
        const allAttachments = [
            ...(doc.attachments || []),
            ...descendants.flatMap((r) => r.attachments || [])
        ];
        if (allAttachments.length) {
            await (0, s3_service_1.deleteFiles)({ urls: allAttachments }).catch(() => undefined);
        }
        if (CommentModelRef && replyIds.length) {
            await CommentModelRef.deleteMany({ _id: { $in: replyIds }, paranoid: false });
        }
        if (NotificationModelRef) {
            await NotificationModelRef.deleteMany({
                target_id: { $in: [doc._id, ...replyIds] },
                paranoid: false
            });
        }
    }
    catch (error) {
        console.error("Failed to cleanup deleted comment resources:", error);
    }
    next();
});
const CommentModel = mongoose_1.default.models.Comment || mongoose_1.default.model("Comment", CommentScheme);
exports.default = CommentModel;
