const route = require("express").Router();
const { getProducts, getProductDetails } = require("../controllers/productConroller");

// Public Product Routes
route.get("/allProduct", getProducts);
route.get("/:slug", getProductDetails);

module.exports = route;