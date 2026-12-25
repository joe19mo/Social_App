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
const post_service_1 = __importDefault(require("./post.service"));
const validation_1 = require("../../common/middleware/validation");
const PV = __importStar(require("./post.validation"));
const multer_cloud_1 = require("../../common/middleware/multer.cloud");
const multer_enum_1 = require("../../common/enum/multer.enum");
const authentication_1 = require("../../common/middleware/authentication");
const comment_controller_1 = __importDefault(require("../comments/comment.controller"));
const postRouter = (0, express_1.Router)();
postRouter.use("/:postId/comments", comment_controller_1.default);
postRouter.post("/", authentication_1.authentication, (0, multer_cloud_1.multer_cloud)({ storeType: multer_enum_1.Store_Enum.memory }).array("attachments", 5), (0, validation_1.Validation)(PV.createPostSchema), post_service_1.default.createPost);
postRouter.get("/", authentication_1.authentication, post_service_1.default.getPosts);
postRouter.get("/my-posts", authentication_1.authentication, post_service_1.default.getUserPosts);
postRouter.get("/frozen", authentication_1.authentication, post_service_1.default.getFrozenPosts);
postRouter.get("/archived", authentication_1.authentication, post_service_1.default.getFrozenPosts);
postRouter.get("/:postId", authentication_1.authentication, (0, validation_1.Validation)(PV.postIdSchema), post_service_1.default.getSinglePost);
postRouter.patch("/update/:postId", authentication_1.authentication, (0, multer_cloud_1.multer_cloud)({ storeType: multer_enum_1.Store_Enum.memory }).array("attachments", 5), (0, validation_1.Validation)(PV.updatePostSchema), post_service_1.default.updatePost);
postRouter.patch("/like/:postId", authentication_1.authentication, (0, validation_1.Validation)(PV.likePostSchema), post_service_1.default.likePost);
postRouter.delete("/freeze/:postId", authentication_1.authentication, (0, validation_1.Validation)(PV.postIdSchema), post_service_1.default.freezePost);
postRouter.patch("/freeze/:postId", authentication_1.authentication, (0, validation_1.Validation)(PV.postIdSchema), post_service_1.default.freezePost);
postRouter.patch("/restore/:postId", authentication_1.authentication, (0, validation_1.Validation)(PV.postIdSchema), post_service_1.default.restorePost);
postRouter.patch("/:postId", authentication_1.authentication, (0, multer_cloud_1.multer_cloud)({ storeType: multer_enum_1.Store_Enum.memory }).array("attachments", 5), (0, validation_1.Validation)(PV.updatePostSchema), post_service_1.default.updatePost);
postRouter.delete("/:postId", authentication_1.authentication, (0, validation_1.Validation)(PV.postIdSchema), post_service_1.default.deletePost);
exports.default = postRouter;
