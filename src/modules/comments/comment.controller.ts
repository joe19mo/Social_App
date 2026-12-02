import { Router } from "express";
import CS from "./comment.service";
import { authentication } from "../../common/middleware/authentication";
import { multer_cloud } from "../../common/middleware/multer.cloud";
import { Store_Enum } from "../../common/enum/multer.enum";
import { Validation } from "../../common/middleware/validation";
import * as CV from "./comment.validation";

const commentRouter = Router({ mergeParams: true });

commentRouter.post(
    "/",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory }).array("attachments", 5),
    Validation(CV.createCommentSchema),
    CS.createComment
);

commentRouter.post(
    "/:postId",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory }).array("attachments", 5),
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
