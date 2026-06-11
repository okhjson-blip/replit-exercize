import { Router, type IRouter } from "express";
import healthRouter from "./health";
import settingsRouter from "./settings";
import recipientsRouter from "./recipients";
import keywordsRouter from "./keywords";

const router: IRouter = Router();

router.use(healthRouter);
router.use(settingsRouter);
router.use(recipientsRouter);
router.use(keywordsRouter);

export default router;
