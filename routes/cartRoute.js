const express = require("express");
const { addToCart } = require("../controllers/cartController");
const { authMiddleware } = require("../middleware/authMiddleware");
const route = express.Router();


route.post("/add",authMiddleware, addToCart)

module.exports = route;