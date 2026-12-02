import { Router } from "express";
import AS from "./auth.service";
import { Validation } from "../../common/middleware/validation";
import * as AV from "./auth.validation";
import { authentication, authenticationRefresh } from "../../common/middleware/authentication";

const authRouter = Router();

authRouter.post("/signup", Validation(AV.signUpSchema), AS.signUp);
authRouter.patch("/confirm-email", Validation(AV.confirmEmailSchema), AS.confirmEmail);
authRouter.post("/resend-otp", Validation(AV.resendOtpSchema), AS.resendOtp);
authRouter.post("/signin", Validation(AV.signInSchema), AS.signIn);
authRouter.post("/refresh-token", authenticationRefresh, AS.refreshToken);
authRouter.patch("/forget-password", Validation(AV.forgetPasswordSchema), AS.forgetPassword);
authRouter.patch("/reset-password", Validation(AV.resetPasswordSchema), AS.resetPassword);
authRouter.post("/logout", authentication, AS.logout);

export default authRouter;
