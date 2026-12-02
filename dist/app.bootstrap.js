"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("./common/utils/request.type");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const helmet_1 = __importDefault(require("helmet"));
const config_service_1 = require("./config/config.service");
const connectionDB_1 = require("./DB/connectionDB");
const redis_service_1 = require("./common/service/redis.service");
const globalErrorHandling_1 = require("./common/utils/globalErrorHandling");
const auth_controller_1 = __importDefault(require("./modules/auth/auth.controller"));
const user_controller_1 = __importDefault(require("./modules/users/user.controller"));
const post_controller_1 = __importDefault(require("./modules/posts/post.controller"));
const comment_controller_1 = __importDefault(require("./modules/comments/comment.controller"));
const notification_controller_1 = __importDefault(require("./modules/notifications/notification.controller"));
const app = (0, express_1.default)();
const port = config_service_1.envConfig.PORT;
const limiter = (0, express_rate_limit_1.default)({
    windowMs: 5 * 60 * 1000,
    limit: 100,
    message: "Too many requests from this IP, please try again after 5 minutes"
});
const bootstrap = async () => {
    app.use(express_1.default.json(), (0, cors_1.default)(), (0, helmet_1.default)(), limiter);
    await (0, connectionDB_1.connectionDB)();
    await redis_service_1.redisService.connect().catch((err) => {
        console.error("Redis connection skipped:", err.message);
    });
    app.get("/", (req, res) => {
        res.status(200).json({ message: "Welcome to Social App API" });
    });
    app.use("/auth", auth_controller_1.default);
    app.use("/users", user_controller_1.default);
    app.use("/posts", post_controller_1.default);
    app.use("/comments", comment_controller_1.default);
    app.use("/notifications", notification_controller_1.default);
    app.use("{/*demo}", (req, res, next) => {
        next(new globalErrorHandling_1.AppError(`Url:${req.originalUrl} with method:${req.method} not found`, 404));
    });
    app.use(globalErrorHandling_1.globalErrorHandling);
    app.listen(port, () => console.log(`Social app listening on port ${port}!`));
};
exports.default = bootstrap;
