import { z } from "zod";
import { generalRules } from "../../common/middleware/validation";
import { fileValidation } from "../../common/enum/multer.enum";
import { ActionEnum, OnModelEnum } from "../../common/enum/post.enum";

const normalizeStringArray = (val: unknown) => {
    if (val === undefined || val === null || val === "") return undefined;
    if (Array.isArray(val)) return val;
    if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
            try {
                return JSON.parse(trimmed);
            } catch {
                return [val];
            }
        }
        return [val];
    }
    return val;
};

export const createCommentSchema = {
    params: z.strictObject({
        postId: generalRules.id,
        commentId: generalRules.id.optional()
    }),
    body: z
        .strictObject({
            post_id: generalRules.id.optional(),
            postId: generalRules.id.optional(),
            parent_id: generalRules.id.nullable().optional(),
            parentId: generalRules.id.nullable().optional(),
            content: z.string().min(1).max(50000).optional(),
            attachments: z.array(generalRules.file(fileValidation.image)).max(5).optional(),
            onModel: z.nativeEnum(OnModelEnum).default(OnModelEnum.Post),
            tags: z.preprocess(normalizeStringArray, z.array(generalRules.id).max(20).optional())
        })
        .superRefine((data, ctx) => {
            if (!data.content && (!data.attachments || !data.attachments.length)) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ["content"],
                    message: "Either content or attachments is required"
                });
            }

            if (data.tags?.length && data.tags.length !== [...new Set(data.tags)].length) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ["tags"],
                    message: "Duplicate user tags are not allowed"
                });
            }
        })
};

export const getPostCommentsSchema = {
    params: z.strictObject({
        postId: generalRules.id
    })
};

export const commentIdSchema = {
    params: z.strictObject({
        postId: generalRules.id.optional(),
        commentId: generalRules.id
    })
};

export const updateCommentSchema = {
    params: z.strictObject({
        postId: generalRules.id.optional(),
        commentId: generalRules.id
    }),
    body: z
        .strictObject({
            content: z.string().min(1).max(50000).optional(),
            attachments: z.array(generalRules.file(fileValidation.image)).max(5).optional(),
            removedAttachments: z.preprocess(normalizeStringArray, z.array(z.string().min(1)).optional()),
            tags: z.preprocess(normalizeStringArray, z.array(generalRules.id).max(20).optional()),
            removedTags: z.preprocess(normalizeStringArray, z.array(generalRules.id).max(20).optional())
        })
        .superRefine((data, ctx) => {
            if (!Object.values(data).some((v) => v !== undefined)) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: "At least one field must be provided to update the comment"
                });
            }

            if (data.tags?.length && data.tags.length !== [...new Set(data.tags)].length) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ["tags"],
                    message: "Duplicate user tags are not allowed"
                });
            }

            if (data.removedTags?.length && data.removedTags.length !== [...new Set(data.removedTags)].length) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ["removedTags"],
                    message: "Duplicate removedTags are not allowed"
                });
            }
        })
};

export const likeCommentSchema = {
    params: z.strictObject({
        postId: generalRules.id.optional(),
        commentId: generalRules.id
    }),
    query: z.strictObject({
        flag: z.nativeEnum(ActionEnum).default(ActionEnum.like).optional()
    })
};

export type CreateCommentDto = z.infer<typeof createCommentSchema.body>;
export type UpdateCommentDto = z.infer<typeof updateCommentSchema.body>;
