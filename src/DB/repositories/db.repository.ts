import type {
    HydratedDocument,
    Model,
    MongooseUpdateQueryOptions,
    ProjectionType,
    QueryFilter,
    QueryOptions,
    Types,
    UpdateQuery,
    UpdateWriteOpResult
} from "mongoose";

export type FilterWithParanoid<T> = QueryFilter<T> & { paranoid?: boolean };

export abstract class DBRepository<TDocument> {
    constructor(protected readonly model: Model<TDocument>) {}

    async create(data: Partial<TDocument>): Promise<HydratedDocument<TDocument>> {
        return this.model.create(data as TDocument);
    }

    async findOne({
        filter,
        select,
        options
    }: {
        filter: FilterWithParanoid<TDocument>;
        select?: ProjectionType<TDocument>;
        options?: QueryOptions<TDocument>;
    }): Promise<HydratedDocument<TDocument> | null> {
        return this.model.findOne(filter, select, options);
    }

    async findById({
        id,
        select,
        options
    }: {
        id: Types.ObjectId | string;
        select?: ProjectionType<TDocument>;
        options?: QueryOptions<TDocument>;
    }): Promise<HydratedDocument<TDocument> | null> {
        return this.model.findById(id, select, options);
    }

    async find({
        filter = {},
        select,
        options
    }: {
        filter?: FilterWithParanoid<TDocument>;
        select?: ProjectionType<TDocument>;
        options?: QueryOptions<TDocument>;
    } = {}): Promise<HydratedDocument<TDocument>[]> {
        return this.model.find(filter, select, options);
    }

    async paginate({
        search = {},
        page = 1,
        limit = 2,
        select,
        options
    }: {
        search?: FilterWithParanoid<TDocument>;
        page?: number | string;
        limit?: number | string;
        select?: ProjectionType<TDocument>;
        options?: QueryOptions<TDocument>;
    }) {
        let pageNum = Math.floor(Number(page)) || 1;
        if (pageNum < 1) pageNum = 1;

        let limitNum = Math.floor(Number(limit)) || 2;
        if (limitNum < 1) limitNum = 2;
        if (limitNum > 50) limitNum = 50;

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

    async updateOne({
        filter,
        update,
        options
    }: {
        filter: FilterWithParanoid<TDocument>;
        update: UpdateQuery<TDocument>;
        options?: MongooseUpdateQueryOptions<TDocument>;
    }): Promise<UpdateWriteOpResult> {
        return this.model.updateOne(filter, update, options);
    }

    async updateMany({
        filter,
        update,
        options
    }: {
        filter: FilterWithParanoid<TDocument>;
        update: UpdateQuery<TDocument>;
        options?: MongooseUpdateQueryOptions<TDocument>;
    }): Promise<UpdateWriteOpResult> {
        return this.model.updateMany(filter, update, options);
    }

    async findOneAndUpdate({
        filter,
        update,
        options = { new: true }
    }: {
        filter: FilterWithParanoid<TDocument>;
        update: UpdateQuery<TDocument>;
        options?: QueryOptions<TDocument>;
    }): Promise<HydratedDocument<TDocument> | null> {
        return this.model.findOneAndUpdate(filter, update, options);
    }

    async findOneAndDelete({
        filter,
        options
    }: {
        filter: FilterWithParanoid<TDocument>;
        options?: QueryOptions<TDocument>;
    }): Promise<HydratedDocument<TDocument> | null> {
        return this.model.findOneAndDelete(filter, options);
    }

    async deleteOne({ filter }: { filter: FilterWithParanoid<TDocument> }) {
        return this.model.deleteOne(filter);
    }

    async deleteMany({ filter }: { filter: FilterWithParanoid<TDocument> }) {
        return this.model.deleteMany(filter);
    }
}
