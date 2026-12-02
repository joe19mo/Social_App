"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PostRepository = void 0;
const post_model_1 = __importDefault(require("../models/post.model"));
const db_repository_1 = require("./db.repository");
class PostRepository extends db_repository_1.DBRepository {
    model;
    constructor(model = post_model_1.default) {
        super(model);
        this.model = model;
    }
}
exports.PostRepository = PostRepository;
