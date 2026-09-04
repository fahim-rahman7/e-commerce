const route = require("express").Router();
const { getAllCategories } = require("../controllers/categoryController");

// Public Category Routes
route.get("/all", getAllCategories);

module.exports = route;