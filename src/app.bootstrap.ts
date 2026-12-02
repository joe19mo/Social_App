import "./common/utils/request.type";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { envConfig } from "./config/config.service";
import { connectionDB } from "./DB/connectionDB";
import { redisService } from "./common/service/redis.service";
import { AppError, globalErrorHandling } from "./common/utils/globalErrorHandling";
import authRouter from "./modules/auth/auth.controller";
import userRouter from "./modules/users/user.controller";
import postRouter from "./modules/posts/post.controller";
import commentRouter from "./modules/comments/comment.controller";
import notificationRouter from "./modules/notifications/notification.controller";

const app = express();
const port = envConfig.PORT;

const limiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 100,
    message: "Too many requests from this IP, please try again after 5 minutes"
});

const bootstrap = async () => {
    app.use(express.json(), cors(), helmet(), limiter);

    await connectionDB();
    await redisService.connect().catch((err: Error) => {
        console.error("Redis connection skipped:", err.message);
    });

    app.get("/", (req: Request, res: Response) => {
        res.status(200).json({ message: "Welcome to Social App API" });
    });

    app.use("/auth", authRouter);
    app.use("/users", userRouter);
    app.use("/posts", postRouter);
    app.use("/comments", commentRouter);
    app.use("/notifications", notificationRouter);

    app.use("{/*demo}", (req: Request, res: Response, next: NextFunction) => {
        next(new AppError(`Url:${req.originalUrl} with method:${req.method} not found`, 404));
    });

    app.use(globalErrorHandling);

    app.listen(port, () => console.log(`Social app listening on port ${port}!`));
};

export default bootstrap;
