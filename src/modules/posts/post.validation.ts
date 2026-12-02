import { z } from "zod";
import { generalRules } from "../../common/middleware/validation";
import { fileValidation } from "../../common/enum/multer.enum";
import { ActionEnum, AllowEnum, AvailabilityEnum } from "../../common/enum/post.enum";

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

export const createPostSchema = {
    body: z
        .strictObject({
            content: z.string().min(2).max(50000).optional(),
            attachments: z.array(generalRules.file(fileValidation.image)).max(5).optional(),
            allowComment: z.nativeEnum(AllowEnum).default(AllowEnum.allow).optional(),
            availability: z.nativeEnum(AvailabilityEnum).default(AvailabilityEnum.public).optional(),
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

export const postIdSchema = {
    params: z.strictObject({
        postId: generalRules.id
    })
};

export const updatePostSchema = {
    params: z.strictObject({
        postId: generalRules.id
    }),
    body: z
        .strictObject({
            content: z.string().min(2).max(50000).optional(),
            attachments: z.array(generalRules.file(fileValidation.image)).max(5).optional(),
            removedAttachments: z.preprocess(normalizeStringArray, z.array(z.string().min(1)).optional()),
            allowComment: z.nativeEnum(AllowEnum).optional(),
            availability: z.nativeEnum(AvailabilityEnum).optional(),
            tags: z.preprocess(normalizeStringArray, z.array(generalRules.id).max(20).optional()),
            removedTags: z.preprocess(normalizeStringArray, z.array(generalRules.id).max(20).optional())
        })
        .superRefine((data, ctx) => {
            if (!Object.values(data).some((v) => v !== undefined)) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: "At least one field must be provided to update the post"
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

export const likePostSchema = {
    params: z.strictObject({
        postId: generalRules.id
    }),
    query: z.strictObject({
        flag: z.nativeEnum(ActionEnum).default(ActionEnum.like).optional()
    })
};

export type CreatePostDto = z.infer<typeof createPostSchema.body>;
export type UpdatePostDto = z.infer<typeof updatePostSchema.body>;
