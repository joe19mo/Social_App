import { Router } from "express";
import AS from "./post.service";
import { Validation } from "../../common/middleware/validation";
import * as PV from "./post.validation";
import { multer_cloud } from "../../common/middleware/multer.cloud";
import { Store_Enum } from "../../common/enum/multer.enum";
import { authentication } from "../../common/middleware/authentication";

const postRouter = Router();

postRouter.post(
    "/",
    authentication,
    multer_cloud({ storeType: Store_Enum.memory }).array("attachments", 5),
    Validation(PV.createPostSchema),
    AS.createPost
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

postRouter.get(
    "/",
    authentication,
    AS.getPosts
);

export default postRouter;
