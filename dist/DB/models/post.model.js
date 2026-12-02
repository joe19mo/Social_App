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
    foreignField: "postId"
});
PostScheme.pre(["find", "findOne", "findOneAndUpdate", "countDocuments"], function () {
    const query = this.getQuery();
    const { paranoid, ...rest } = query;
    if (paranoid === false) {
        this.setQuery({ ...rest });
    }
    else {
        this.setQuery({ ...rest, deletedAt: { $exists: false } });
    }
});
PostScheme.post("findOneAndDelete", async function (doc, next) {
    if (doc?.attachments?.length && doc.folderId) {
        try {
            await (0, s3_service_1.deleteFolderByPrefix)({
                path: `users/${doc.createdBy.toString()}/posts/${doc.folderId}`
            });
        }
        catch (error) {
            console.error("Failed to cleanup post folder:", error);
        }
    }
    next();
});
const PostModel = mongoose_1.default.models.Post || mongoose_1.default.model("Post", PostScheme);
exports.default = PostModel;
