"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserRepository = void 0;
const user_model_1 = __importDefault(require("../models/user.model"));
const db_repository_1 = require("./db.repository");
const globalErrorHandling_1 = require("../../common/utils/globalErrorHandling");
class UserRepository extends db_repository_1.DBRepository {
    model;
    constructor(model = user_model_1.default) {
        super(model);
        this.model = model;
    }
    async createOneUser(data) {
        const user = await this.model.create(data);
        if (!user) {
            throw new globalErrorHandling_1.AppError("Failed to create user", 500);
        }
        return user;
    }
}
exports.UserRepository = UserRepository;
