"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.likeCommentSchema = exports.updateCommentSchema = exports.commentIdSchema = exports.getPostCommentsSchema = exports.createCommentSchema = void 0;
const zod_1 = require("zod");
const validation_1 = require("../../common/middleware/validation");
const multer_enum_1 = require("../../common/enum/multer.enum");
const post_enum_1 = require("../../common/enum/post.enum");
const normalizeStringArray = (val) => {
    if (val === undefined || val === null || val === "")
        return undefined;
    if (Array.isArray(val))
        return val;
    if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
            try {
                return JSON.parse(trimmed);
            }
            catch {
                return [val];
            }
        }
        return [val];
    }
    return val;
};
exports.createCommentSchema = {
    params: zod_1.z.strictObject({
        postId: validation_1.generalRules.id,
        commentId: validation_1.generalRules.id.optional()
    }),
    body: zod_1.z
        .strictObject({
        post_id: validation_1.generalRules.id.optional(),
        postId: validation_1.generalRules.id.optional(),
        parent_id: validation_1.generalRules.id.nullable().optional(),
        parentId: validation_1.generalRules.id.nullable().optional(),
        content: zod_1.z.string().min(1).max(50000).optional(),
        attachments: zod_1.z.array(validation_1.generalRules.file(multer_enum_1.fileValidation.image)).max(5).optional(),
        onModel: zod_1.z.nativeEnum(post_enum_1.OnModelEnum).default(post_enum_1.OnModelEnum.Post),
        tags: zod_1.z.preprocess(normalizeStringArray, zod_1.z.array(validation_1.generalRules.id).max(20).optional())
    })
        .superRefine((data, ctx) => {
        if (!data.content && (!data.attachments || !data.attachments.length)) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["content"],
                message: "Either content or attachments is required"
            });
        }
        if (data.tags?.length && data.tags.length !== [...new Set(data.tags)].length) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["tags"],
                message: "Duplicate user tags are not allowed"
            });
        }
    })
};
exports.getPostCommentsSchema = {
    params: zod_1.z.strictObject({
        postId: validation_1.generalRules.id
    })
};
exports.commentIdSchema = {
    params: zod_1.z.strictObject({
        postId: validation_1.generalRules.id.optional(),
        commentId: validation_1.generalRules.id
    })
};
exports.updateCommentSchema = {
    params: zod_1.z.strictObject({
        postId: validation_1.generalRules.id.optional(),
        commentId: validation_1.generalRules.id
    }),
    body: zod_1.z
        .strictObject({
        content: zod_1.z.string().min(1).max(50000).optional(),
        attachments: zod_1.z.array(validation_1.generalRules.file(multer_enum_1.fileValidation.image)).max(5).optional(),
        removedAttachments: zod_1.z.preprocess(normalizeStringArray, zod_1.z.array(zod_1.z.string().min(1)).optional()),
        tags: zod_1.z.preprocess(normalizeStringArray, zod_1.z.array(validation_1.generalRules.id).max(20).optional()),
        removedTags: zod_1.z.preprocess(normalizeStringArray, zod_1.z.array(validation_1.generalRules.id).max(20).optional())
    })
        .superRefine((data, ctx) => {
        if (!Object.values(data).some((v) => v !== undefined)) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                message: "At least one field must be provided to update the comment"
            });
        }
        if (data.tags?.length && data.tags.length !== [...new Set(data.tags)].length) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["tags"],
                message: "Duplicate user tags are not allowed"
            });
        }
        if (data.removedTags?.length && data.removedTags.length !== [...new Set(data.removedTags)].length) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: ["removedTags"],
                message: "Duplicate removedTags are not allowed"
            });
        }
    })
};
exports.likeCommentSchema = {
    params: zod_1.z.strictObject({
        postId: validation_1.generalRules.id.optional(),
        commentId: validation_1.generalRules.id
    }),
    query: zod_1.z.strictObject({
        flag: zod_1.z.nativeEnum(post_enum_1.ActionEnum).default(post_enum_1.ActionEnum.like).optional()
    })
};
