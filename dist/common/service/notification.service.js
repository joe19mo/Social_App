"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendMulticastNotification = exports.sendNotification = void 0;
const firebase_admin_1 = __importDefault(require("firebase-admin"));
const social_app_48_monday_firebase_adminsdk_json_1 = __importDefault(require("../../config/social-app-48-monday-firebase-adminsdk.json"));
let isFirebaseInitialized = false;
const initFirebase = () => {
    if (isFirebaseInitialized)
        return true;
    if (firebase_admin_1.default.apps.length > 0) {
        isFirebaseInitialized = true;
        return true;
    }
    if (social_app_48_monday_firebase_adminsdk_json_1.default.private_key && social_app_48_monday_firebase_adminsdk_json_1.default.client_email && social_app_48_monday_firebase_adminsdk_json_1.default.project_id) {
        firebase_admin_1.default.initializeApp({
            credential: firebase_admin_1.default.credential.cert({
                projectId: social_app_48_monday_firebase_adminsdk_json_1.default.project_id,
                clientEmail: social_app_48_monday_firebase_adminsdk_json_1.default.client_email,
                privateKey: social_app_48_monday_firebase_adminsdk_json_1.default.private_key.replace(/\\n/g, "\n")
            })
        });
        isFirebaseInitialized = true;
        return true;
    }
    return false;
};
const sendNotification = async ({ token, title, body, data }) => {
    if (!token || !initFirebase())
        return null;
    return firebase_admin_1.default.messaging().send({
        token,
        notification: {
            title,
            body
        },
        ...(data ? { data } : {})
    });
};
exports.sendNotification = sendNotification;
const sendMulticastNotification = async ({ tokens, title, body, data }) => {
    if (!tokens?.length || !initFirebase())
        return null;
    return firebase_admin_1.default.messaging().sendEachForMulticast({
        tokens,
        notification: {
            title,
            body
        },
        ...(data ? { data } : {})
    });
};
exports.sendMulticastNotification = sendMulticastNotification;
