import { Router, type NextFunction, type Request, type Response } from "express";
import CS from "./comment.service";
import { authentication } from "../../common/middleware/authentication";
import { multer_cloud } from "../../common/middleware/multer.cloud";
import { Store_Enum } from "../../common/enum/multer.enum";
import { OnModelEnum } from "../../common/enum/post.enum";
import { Validation } from "../../common/middleware/validation";
import * as CV from "./comment.validation";

const commentRouter = Router({ mergeParams: true });

const normalizeCommentInput = (req: Request, res: Response, next: NextFunction) => {
    if (!req.body) req.body = {};

    const bodyPostId = req.body.post_id || req.body.postId;
    if (!req.params.postId && typeof bodyPostId === "string") {
        req.params.postId = bodyPostId;
    }

    const bodyParentId = req.body.parent_id ?? req.body.parentId;
    if (!req.params.commentId && typeof bodyParentId === "string" && bodyParentId.trim() !== "") {
        req.params.commentId = bodyParentId;
    }

    if (req.body.onModel === undefined) {
        req.body.onModel = req.params.commentId ? OnModelEnum.Comment : OnModelEnum.Post;
    }

    next();
};

commentRouter.post(
    "/",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory }).array("attachments", 5),
    normalizeCommentInput,
    Validation(CV.createCommentSchema),
    CS.createComment
);

commentRouter.post(
    "/:commentId/reply",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory }).array("attachments", 5),
    normalizeCommentInput,
    Validation(CV.createCommentSchema),
    CS.createComment
);

commentRouter.post(
    "/:postId",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory }).array("attachments", 5),
    normalizeCommentInput,
    Validation(CV.createCommentSchema),
    CS.createComment
);

commentRouter.post(
    "/:postId/:commentId/reply",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory }).array("attachments", 5),
    normalizeCommentInput,
    Validation(CV.createCommentSchema),
    CS.createComment
);

commentRouter.get(
    "/",
    authentication,
    Validation(CV.getPostCommentsSchema),
    CS.getPostComments
);

commentRouter.get(
    "/post/:postId",
    authentication,
    Validation(CV.getPostCommentsSchema),
    CS.getPostComments
);

commentRouter.get(
    "/:commentId/replies",
    authentication,
    Validation(CV.commentIdSchema),
    CS.getCommentReplies
);

commentRouter.get(
    "/:commentId",
    authentication,
    Validation(CV.commentIdSchema),
    CS.getSingleComment
);

commentRouter.patch(
    "/update/:commentId",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory }).array("attachments", 5),
    Validation(CV.updateCommentSchema),
    CS.updateComment
);

commentRouter.patch(
    "/like/:commentId",
    authentication,
    Validation(CV.likeCommentSchema),
    CS.likeComment
);

commentRouter.delete(
    "/freeze/:commentId",
    authentication,
    Validation(CV.commentIdSchema),
    CS.freezeComment
);

commentRouter.patch(
    "/freeze/:commentId",
    authentication,
    Validation(CV.commentIdSchema),
    CS.freezeComment
);

commentRouter.patch(
    "/restore/:commentId",
    authentication,
    Validation(CV.commentIdSchema),
    CS.restoreComment
);

commentRouter.patch(
    "/:commentId",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory }).array("attachments", 5),
    Validation(CV.updateCommentSchema),
    CS.updateComment
);

commentRouter.delete(
    "/:commentId",
    authentication,
    Validation(CV.commentIdSchema),
    CS.deleteComment
);

export default commentRouter;
