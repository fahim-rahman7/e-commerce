const route = require("express").Router();
const {
    createCategory,
    getAllCategories,
    updateCategory,
    deleteCategory,
} = require("../controllers/categoryController");

const {
    authMiddleware,
    roleCheck
} = require("../middleware/authMiddleware");
const { handleUploadFields } = require("../middleware/multerMiddleware");



route.post("/create", authMiddleware, roleCheck(["admin"]), handleUploadFields([{ name: "thumbnail", maxCount: 1 }]), createCategory);
route.get("/all", getAllCategories);
route.patch("/update/:id", handleUploadFields([{ name: "thumbnail", maxCount: 1 }]), authMiddleware, roleCheck(["admin"]), updateCategory);
route.delete("/delete/:id", authMiddleware, roleCheck(["admin"]), deleteCategory);
module.exports = route;