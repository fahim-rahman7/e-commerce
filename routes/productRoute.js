const { Router } = require("express");
const { createProduct, getProduct, getProductDetails, updateProduct } = require("../controllers/productConroller");
const { authMiddleware, roleCheck } = require("../middleware/authMiddleware");
const { handleUploadFields } = require("../middleware/multerMiddleware");
const route = Router();

route.post(
  "/create",
  authMiddleware,
  roleCheck(["admin", "moderator"]),
  handleUploadFields([{ name: 'thumbnail', maxCount: 1 }, { name: 'images', maxCount: 4 }]),
  createProduct,
);

route.get("/allProduct", getProduct)
route.get("/:slug", getProductDetails)
route.put(
  "/update/:slug",
  authMiddleware,
  roleCheck(["admin", "moderator"]), 
  handleUploadFields([{ name: 'thumbnail', maxCount: 1 }, { name: 'images', maxCount: 4 }]), 
  updateProduct
);

module.exports = route;