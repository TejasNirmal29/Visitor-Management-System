import { validationResult } from "express-validator"
import ApiResponse from "../utils/ApiResponse.js"
import { unlink } from "node:fs/promises";

const validate = async (req, res, next) => {
    const errors = validationResult(req);
    // console.log(errors);
    

    if (!errors.isEmpty()) {
        if (req.file?.path) await unlink(req.file.path).catch(() => {});
         const message = errors.array().map(err => err.msg).join(', ');
        return res.status(400).json(
            new ApiResponse(
                400,
                null,
                message
            )
        )
    }

    next()
}

export default validate
