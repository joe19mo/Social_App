"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DBRepository = void 0;
class DBRepository {
    model;
    constructor(model) {
        this.model = model;
    }
    async create(data) {
        return this.model.create(data);
    }
    async findOne({ filter, select, options }) {
        return this.model.findOne(filter, select, options);
    }
    async findById({ id, select, options }) {
        return this.model.findById(id, select, options);
    }
    async find({ filter = {}, select, options } = {}) {
        return this.model.find(filter, select, options);
    }
    async paginate({ search = {}, page = 1, limit = 2, select, options }) {
        let pageNum = Math.floor(Number(page)) || 1;
        if (pageNum < 1)
            pageNum = 1;
        let limitNum = Math.floor(Number(limit)) || 2;
        if (limitNum < 1)
            limitNum = 2;
        if (limitNum > 50)
            limitNum = 50;
        const skip = (pageNum - 1) * limitNum;
        const [totalDocs, data] = await Promise.all([
            this.model.countDocuments(search),
            this.model.find(search, select, {
                ...options,
                skip,
                limit: limitNum
            })
        ]);
        const totalPages = Math.ceil(totalDocs / limitNum);
        return {
            data,
            meta: {
                currentPage: pageNum,
                limit: limitNum,
                totalDocs,
                totalPages
            }
        };
    }
    async updateOne({ filter, update, options }) {
        return this.model.updateOne(filter, update, options);
    }
    async updateMany({ filter, update, options }) {
        return this.model.updateMany(filter, update, options);
    }
    async findOneAndUpdate({ filter, update, options = { new: true } }) {
        return this.model.findOneAndUpdate(filter, update, options);
    }
    async findOneAndDelete({ filter, options }) {
        return this.model.findOneAndDelete(filter, options);
    }
    async deleteOne({ filter }) {
        return this.model.deleteOne(filter);
    }
    async deleteMany({ filter }) {
        return this.model.deleteMany(filter);
    }
}
exports.DBRepository = DBRepository;
