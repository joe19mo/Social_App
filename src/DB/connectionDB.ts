import mongoose from "mongoose";
import { envConfig } from "../config/config.service";

export const connectionDB = async () => {
    try {
        await mongoose.connect(envConfig.DB_URI, {
            serverSelectionTimeoutMS: 5000
        });
        console.log("Database connected successfully");
    } catch (error) {
        console.error("Failed to connect to database:", error);
    }
};
