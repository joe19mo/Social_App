import admin from "firebase-admin";
import serviceAccount from "../../config/social-app-48-monday-firebase-adminsdk.json";

let isFirebaseInitialized = false;

const initFirebase = () => {
    if (isFirebaseInitialized) return true;
    if (admin.apps.length > 0) {
        isFirebaseInitialized = true;
        return true;
    }

    if (serviceAccount.private_key && serviceAccount.client_email && serviceAccount.project_id) {
        admin.initializeApp({
            credential: admin.credential.cert({
                projectId: serviceAccount.project_id,
                clientEmail: serviceAccount.client_email,
                privateKey: serviceAccount.private_key.replace(/\\n/g, "\n")
            })
        });
        isFirebaseInitialized = true;
        return true;
    }

    return false;
};

export const sendNotification = async ({
    token,
    title,
    body,
    data
}: {
    token: string;
    title: string;
    body: string;
    data?: Record<string, string>;
}) => {
    if (!token || !initFirebase()) return null;

    return admin.messaging().send({
        token,
        notification: {
            title,
            body
        },
        ...(data ? { data } : {})
    });
};

export const sendMulticastNotification = async ({
    tokens,
    title,
    body,
    data
}: {
    tokens: string[];
    title: string;
    body: string;
    data?: Record<string, string>;
}) => {
    if (!tokens?.length || !initFirebase()) return null;

    return admin.messaging().sendEachForMulticast({
        tokens,
        notification: {
            title,
            body
        },
        ...(data ? { data } : {})
    });
};
