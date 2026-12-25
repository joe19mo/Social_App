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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const comment_service_1 = __importDefault(require("./comment.service"));
const authentication_1 = require("../../common/middleware/authentication");
const multer_cloud_1 = require("../../common/middleware/multer.cloud");
const multer_enum_1 = require("../../common/enum/multer.enum");
const post_enum_1 = require("../../common/enum/post.enum");
const validation_1 = require("../../common/middleware/validation");
const CV = __importStar(require("./comment.validation"));
const commentRouter = (0, express_1.Router)({ mergeParams: true });
const normalizeCommentInput = (req, res, next) => {
    if (!req.body)
        req.body = {};
    const bodyPostId = req.body.post_id || req.body.postId;
    if (!req.params.postId && typeof bodyPostId === "string") {
        req.params.postId = bodyPostId;
    }
    const bodyParentId = req.body.parent_id ?? req.body.parentId;
    if (!req.params.commentId && typeof bodyParentId === "string" && bodyParentId.trim() !== "") {
        req.params.commentId = bodyParentId;
    }
    if (req.body.onModel === undefined) {
        req.body.onModel = req.params.commentId ? post_enum_1.OnModelEnum.Comment : post_enum_1.OnModelEnum.Post;
    }
    next();
};
commentRouter.post("/", authentication_1.authentication, (0, multer_cloud_1.multer_cloud)({ storeType: multer_enum_1.Store_Enum.memory }).array("attachments", 5), normalizeCommentInput, (0, validation_1.Validation)(CV.createCommentSchema), comment_service_1.default.createComment);
commentRouter.post("/:commentId/reply", authentication_1.authentication, (0, multer_cloud_1.multer_cloud)({ storeType: multer_enum_1.Store_Enum.memory }).array("attachments", 5), normalizeCommentInput, (0, validation_1.Validation)(CV.createCommentSchema), comment_service_1.default.createComment);
commentRouter.post("/:postId", authentication_1.authentication, (0, multer_cloud_1.multer_cloud)({ storeType: multer_enum_1.Store_Enum.memory }).array("attachments", 5), normalizeCommentInput, (0, validation_1.Validation)(CV.createCommentSchema), comment_service_1.default.createComment);
commentRouter.post("/:postId/:commentId/reply", authentication_1.authentication, (0, multer_cloud_1.multer_cloud)({ storeType: multer_enum_1.Store_Enum.memory }).array("attachments", 5), normalizeCommentInput, (0, validation_1.Validation)(CV.createCommentSchema), comment_service_1.default.createComment);
commentRouter.get("/", authentication_1.authentication, (0, validation_1.Validation)(CV.getPostCommentsSchema), comment_service_1.default.getPostComments);
commentRouter.get("/post/:postId", authentication_1.authentication, (0, validation_1.Validation)(CV.getPostCommentsSchema), comment_service_1.default.getPostComments);
commentRouter.get("/:commentId/replies", authentication_1.authentication, (0, validation_1.Validation)(CV.commentIdSchema), comment_service_1.default.getCommentReplies);
commentRouter.get("/:commentId", authentication_1.authentication, (0, validation_1.Validation)(CV.commentIdSchema), comment_service_1.default.getSingleComment);
commentRouter.patch("/update/:commentId", authentication_1.authentication, (0, multer_cloud_1.multer_cloud)({ storeType: multer_enum_1.Store_Enum.memory }).array("attachments", 5), (0, validation_1.Validation)(CV.updateCommentSchema), comment_service_1.default.updateComment);
commentRouter.patch("/like/:commentId", authentication_1.authentication, (0, validation_1.Validation)(CV.likeCommentSchema), comment_service_1.default.likeComment);
commentRouter.delete("/freeze/:commentId", authentication_1.authentication, (0, validation_1.Validation)(CV.commentIdSchema), comment_service_1.default.freezeComment);
commentRouter.patch("/freeze/:commentId", authentication_1.authentication, (0, validation_1.Validation)(CV.commentIdSchema), comment_service_1.default.freezeComment);
commentRouter.patch("/restore/:commentId", authentication_1.authentication, (0, validation_1.Validation)(CV.commentIdSchema), comment_service_1.default.restoreComment);
commentRouter.patch("/:commentId", authentication_1.authentication, (0, multer_cloud_1.multer_cloud)({ storeType: multer_enum_1.Store_Enum.memory }).array("attachments", 5), (0, validation_1.Validation)(CV.updateCommentSchema), comment_service_1.default.updateComment);
commentRouter.delete("/:commentId", authentication_1.authentication, (0, validation_1.Validation)(CV.commentIdSchema), comment_service_1.default.deleteComment);
exports.default = commentRouter;
