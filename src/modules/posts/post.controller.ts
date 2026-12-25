import { Router } from "express";
import AS from "./post.service";
import { Validation } from "../../common/middleware/validation";
import * as PV from "./post.validation";
import { multer_cloud } from "../../common/middleware/multer.cloud";
import { Store_Enum } from "../../common/enum/multer.enum";
import { authentication } from "../../common/middleware/authentication";
import commentRouter from "../comments/comment.controller";

const postRouter = Router();

postRouter.use("/:postId/comments", commentRouter);

postRouter.post(
    "/",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory }).array("attachments", 5),
    Validation(PV.createPostSchema),
    AS.createPost
);

postRouter.get(
    "/",
    authentication,
    AS.getPosts
);

postRouter.get(
    "/my-posts",
    authentication,
    AS.getUserPosts
);

postRouter.get(
    "/frozen",
    authentication,
    AS.getFrozenPosts
);

postRouter.get(
    "/archived",
    authentication,
    AS.getFrozenPosts
);

postRouter.get(
    "/:postId",
    authentication,
    Validation(PV.postIdSchema),
    AS.getSinglePost
);

postRouter.patch(
    "/update/:postId",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory }).array("attachments", 5),
    Validation(PV.updatePostSchema),
    AS.updatePost
);

postRouter.patch(
    "/like/:postId",
    authentication,
    Validation(PV.likePostSchema),
    AS.likePost
);

postRouter.delete(
    "/freeze/:postId",
    authentication,
    Validation(PV.postIdSchema),
    AS.freezePost
);

postRouter.patch(
    "/freeze/:postId",
    authentication,
    Validation(PV.postIdSchema),
    AS.freezePost
);

postRouter.patch(
    "/restore/:postId",
    authentication,
    Validation(PV.postIdSchema),
    AS.restorePost
);

postRouter.patch(
    "/:postId",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory }).array("attachments", 5),
    Validation(PV.updatePostSchema),
    AS.updatePost
);

postRouter.delete(
    "/:postId",
    authentication,
    Validation(PV.postIdSchema),
    AS.deletePost
);

export default postRouter;
