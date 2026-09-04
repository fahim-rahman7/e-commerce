const route = require("express").Router();
const { authMiddleware, roleCheck } = require("../middleware/authMiddleware");
const { handleUploadFields } = require("../middleware/multerMiddleware");
const {
  getDashboardStats,
  createCategory,
  updateCategory,
  deleteCategory,
  createProduct,
  updateProduct,
  deleteProduct,
  getAllCartsAdmin,
  getAllOrdersAdmin,
  updateOrderStatus,
  getAllUsers,
  updateUserRole,
} = require("../controllers/adminController");

// Global Security Middleware for Admin Routes
route.use(authMiddleware, roleCheck(["admin", "moderator"]));

// Dashboard Analytics
route.get("/analytics", getDashboardStats);

// Category Management
route.post("/category/create", handleUploadFields([{ name: "thumbnail", maxCount: 1 }]), createCategory);
route.patch("/category/update/:id", handleUploadFields([{ name: "thumbnail", maxCount: 1 }]), updateCategory);
route.delete("/category/delete/:id", deleteCategory);

// Product Management
route.post(
  "/product/create",
  handleUploadFields([{ name: "thumbnail", maxCount: 1 }, { name: "images", maxCount: 4 }]),
  createProduct
);
route.put(
  "/product/update/:id",
  handleUploadFields([{ name: "thumbnail", maxCount: 1 }, { name: "images", maxCount: 4 }]),
  updateProduct
);
route.delete("/product/delete/:id", deleteProduct);

// Active & Abandoned Cart Monitoring
route.get("/carts", getAllCartsAdmin); 

// Order Management
route.get("/orders", getAllOrdersAdmin);
route.patch("/order/status/:id", updateOrderStatus);

// User Management (Restricted to Admin only)
route.get("/users", roleCheck(["admin"]), getAllUsers);
route.patch("/user/role/:id", roleCheck(["admin"]), updateUserRole);

module.exports = route;